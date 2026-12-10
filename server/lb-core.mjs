/**
 * Lõi bảng xếp hạng Flap Roast — KHÔNG phụ thuộc nền tảng.
 * Dùng chung cho server/dev-server.mjs (Node + file JSON) và server/worker.js (Cloudflare Worker + KV).
 *
 * API (JSON, CORS mở):
 *   GET  /api/health
 *   GET  /api/leaderboard?board=all|daily:YYYY-MM-DD&limit=20&player=<id>
 *        → { board, total, top: [{ rank, name, score, skin, me }], me: { rank, score } | null }
 *   POST /api/scores  { player, name, score, pipes, durationMs, board, skin, v }
 *        → { ok, rank, total, best, improved }
 *   POST /api/name    { player, name }  → đổi tên trên bảng "all" + bảng ngày hôm nay
 *
 * Lưu trữ: mỗi bảng là 1 khóa `board:<id>` = { entries: { [player]: { name, score, skin, at } } }.
 * Chỉ giữ điểm CAO NHẤT của mỗi người trên mỗi bảng.
 *
 * ⚠️ Game chạy ở client nên không thể chống gian lận tuyệt đối. Lõi này chỉ chặn điểm phi lý
 *    (so với thời gian chơi & số ống, theo vật lý game), tên xấu, và gửi quá dày.
 */

export const LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 16,
  TOP_MAX: 50,
  MAX_PLAYERS_PER_BOARD: 5000,
  /** ống đầu tiên tới chim sau ≥ ~2.4s, các ống cách nhau ≥ ~1.06s (safety.ts) → nới rộng một chút */
  FIRST_PIPE_S: 2.0,
  PIPE_INTERVAL_S: 0.95,
  /** mỗi ống: +1, vật phẩm tối đa +3 và thưởng combo tối đa +3 → ≤ 7đ/ống */
  MAX_POINTS_PER_PIPE: 7,
  RATE_MS: 3000,
};

const BAD_WORDS = ['địt', 'đụ', 'lồn', 'cặc', 'buồi', 'đéo', 'đĩ', 'fuck', 'shit', 'bitch', 'dick'];

export class LbError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sanitizeName(raw) {
  const name = String(raw ?? '')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _.\-#]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (name.length < LIMITS.NAME_MIN || name.length > LIMITS.NAME_MAX) throw new LbError(400, `Tên dài ${LIMITS.NAME_MIN}–${LIMITS.NAME_MAX} ký tự`);
  const flat = name.toLowerCase().replace(/[\s_.\-#]/g, '');
  if (BAD_WORDS.some((w) => flat.includes(w))) throw new LbError(400, 'Tên không phù hợp');
  return name;
}

const isPlayerId = (p) => typeof p === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(p);
const isSkin = (s) => typeof s === 'string' && /^[a-z0-9_]{1,24}$/.test(s);

/** Ngày UTC ±1 (múi giờ người chơi lệch so với server) */
function dayOk(day, now) {
  const t = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(t)) return false;
  return Math.abs(t - now) <= 2 * 86_400_000;
}

export function parseBoard(board, now = Date.now()) {
  if (board === 'all') return 'all';
  const m = /^daily:(\d{4}-\d{2}-\d{2})$/.exec(String(board));
  if (m && dayOk(m[1], now)) return board;
  throw new LbError(400, 'Bảng không hợp lệ');
}

/** Điểm có hợp lý với thời gian chơi & số ống không? */
export function plausible({ score, pipes, durationMs }) {
  if (![score, pipes, durationMs].every((n) => Number.isInteger(n) && n >= 0)) return 'Dữ liệu không hợp lệ';
  if (score > 100000 || durationMs > 6 * 3600_000) return 'Dữ liệu không hợp lệ';
  const s = durationMs / 1000;
  const maxPipes = s < LIMITS.FIRST_PIPE_S ? 0 : Math.floor((s - LIMITS.FIRST_PIPE_S) / LIMITS.PIPE_INTERVAL_S) + 1;
  if (pipes > maxPipes) return 'Số ống vượt quá thời gian chơi';
  if (score < pipes) return 'Điểm thấp hơn số ống';
  if (score > pipes * LIMITS.MAX_POINTS_PER_PIPE) return 'Điểm quá cao so với số ống';
  return null;
}

function ranked(board) {
  return Object.entries(board.entries)
    .map(([player, e]) => ({ player, ...e }))
    .sort((a, b) => b.score - a.score || a.at - b.at);
}

const emptyBoard = () => ({ entries: {} });

/**
 * store: { get(key): Promise<object|null>, put(key, obj): Promise<void> }
 * rate:  Map<string, number> (bộ nhớ tạm, best-effort)
 */
export function createLeaderboard(store, rate = new Map()) {
  const load = async (id) => (await store.get(`board:${id}`)) ?? emptyBoard();
  const save = (id, b) => store.put(`board:${id}`, b);

  async function leaderboard({ board, limit = 20, player = null }) {
    const id = parseBoard(board);
    const n = Math.max(1, Math.min(LIMITS.TOP_MAX, Number(limit) || 20));
    const list = ranked(await load(id));
    const top = list.slice(0, n).map((e, i) => ({ rank: i + 1, name: e.name, score: e.score, skin: e.skin, me: e.player === player }));
    const idx = player ? list.findIndex((e) => e.player === player) : -1;
    return { board: id, total: list.length, top, me: idx >= 0 ? { rank: idx + 1, score: list[idx].score } : null };
  }

  async function submit(body, now = Date.now()) {
    const { player, score, pipes, durationMs } = body ?? {};
    if (!isPlayerId(player)) throw new LbError(400, 'Thiếu mã người chơi');
    const name = sanitizeName(body.name);
    const id = parseBoard(body.board, now);
    const why = plausible({ score, pipes, durationMs });
    if (why) throw new LbError(422, why);
    const last = rate.get(player) ?? 0;
    if (now - last < LIMITS.RATE_MS) throw new LbError(429, 'Gửi quá nhanh, thử lại sau vài giây');
    rate.set(player, now);

    const b = await load(id);
    const prev = b.entries[player];
    const improved = !prev || score > prev.score;
    if (improved) {
      if (!prev && Object.keys(b.entries).length >= LIMITS.MAX_PLAYERS_PER_BOARD) {
        // bảng đầy: chỉ nhận nếu cao hơn người thấp nhất (thay thế người đó)
        const worst = ranked(b).at(-1);
        if (!worst || score <= worst.score) throw new LbError(409, 'Bảng đã đầy');
        delete b.entries[worst.player];
      }
      b.entries[player] = { name, score, skin: isSkin(body.skin) ? body.skin : 'classic', at: now };
    } else if (prev.name !== name) {
      prev.name = name;
    }
    await save(id, b);
    const list = ranked(b);
    const rank = list.findIndex((e) => e.player === player) + 1;
    return { ok: true, rank, total: list.length, best: b.entries[player].score, improved };
  }

  async function rename(body, now = Date.now()) {
    if (!isPlayerId(body?.player)) throw new LbError(400, 'Thiếu mã người chơi');
    const name = sanitizeName(body.name);
    const today = new Date(now).toISOString().slice(0, 10);
    let changed = 0;
    for (const id of ['all', `daily:${today}`]) {
      const b = await load(id);
      if (b.entries[body.player]) {
        b.entries[body.player].name = name;
        await save(id, b);
        changed++;
      }
    }
    return { ok: true, name, changed };
  }

  /** Router dùng chung: nhận (method, pathname, searchParams, jsonBody) → { status, body } */
  async function handle(method, path, params, body) {
    try {
      if (method === 'OPTIONS') return { status: 204, body: null };
      if (method === 'GET' && path === '/api/health') return { status: 200, body: { ok: true } };
      if (method === 'GET' && path === '/api/leaderboard')
        return { status: 200, body: await leaderboard({ board: params.get('board') ?? 'all', limit: params.get('limit'), player: params.get('player') }) };
      if (method === 'POST' && path === '/api/scores') return { status: 200, body: await submit(body) };
      if (method === 'POST' && path === '/api/name') return { status: 200, body: await rename(body) };
      return { status: 404, body: { error: 'Không tìm thấy' } };
    } catch (e) {
      if (e instanceof LbError) return { status: e.status, body: { error: e.message } };
      return { status: 500, body: { error: 'Lỗi máy chủ' } };
    }
  }

  return { leaderboard, submit, rename, handle };
}

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
