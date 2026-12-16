/**
 * Lõi bảng xếp hạng Flap Roast — KHÔNG phụ thuộc nền tảng.
 * Dùng chung cho server/dev-server.mjs (Node + SQLite) và server/worker.js (Cloudflare Worker + D1).
 *
 * API (JSON, CORS mở):
 *   GET  /api/health
 *   GET  /api/leaderboard?board=all|daily:YYYY-MM-DD&limit=20&player=<id>
 *        → { board, total, top: [{ rank, name, score, skin, me }], me: { rank, score } | null }
 *   POST /api/scores  { player, name, score, pipes, durationMs, board, skin, v }
 *        → { ok, rank, total, best, improved }
 *   POST /api/name    { player, name }  → đổi tên trên mọi bảng
 *
 * Lưu trữ: bảng SQL `scores` (server/schema.sql), mỗi người 1 dòng / bảng.
 * Thống kê ẩn danh, góp ý, trang quản trị: server/metrics.mjs.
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
  /** bảng ngày cũ hơn N ngày → xoá */
  KEEP_DAILY_DAYS: 14,
};

const BAD_WORDS = ['địt', 'lồn', 'cặc', 'buồi', 'đéo', 'fuck', 'bitch'];
/** Chỉ chặn khi đứng riêng thành một từ: nằm trong chữ bình thường thì không sao (Đụng Ống, Đĩa Bay, Shitake). */
const BAD_ALONE = new Set(['đụ', 'đĩ', 'shit', 'dick']);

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
  // Tách từ theo hai cách (dấu câu là chỗ ngắt / dấu câu bị bỏ) để bắt cả "shit_99" lẫn "đ.ụ má"
  const low = name.toLowerCase();
  const words = [...low.split(/[\s_.\-#\d]+/), ...low.split(/\s+/).map((w) => w.replace(/[_.\-#\d]/g, ''))];
  if (BAD_ALONE.has(flat) || words.some((w) => BAD_ALONE.has(w)) || BAD_WORDS.some((w) => flat.includes(w))) throw new LbError(400, 'Tên không phù hợp');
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
  // +1: có thể ăn vật phẩm của ống sắp tới rồi thua trước khi vượt qua nó
  if (score > (pipes + 1) * LIMITS.MAX_POINTS_PER_PIPE) return 'Điểm quá cao so với số ống';
  return null;
}

/** Bộ nhớ tạm giới hạn tần suất: không để phình mãi khi máy chủ sống lâu. */
export function prune(map, max = 5000) {
  for (const k of map.keys()) {
    if (map.size <= max) break;
    map.delete(k);
  }
}

/**
 * db:   { all(sql, ...args): Promise<row[]>, run(sql, ...args): Promise<void>, batch([[sql, ...args], …]): Promise<void> }
 * rate: Map<string, number> (bộ nhớ tạm, best-effort)
 * extra(method, path, params, body, ctx): các API khác (metrics.mjs); trả null nếu không phải của nó
 */
export function createLeaderboard(db, rate = new Map(), extra = null) {
  const one = async (sql, ...args) => (await db.all(sql, ...args))[0] ?? null;
  const total = async (id) => (await one('SELECT COUNT(*) AS n FROM scores WHERE board = ?', id)).n;
  /** { rank, score } của 1 người; hoà điểm → ai đạt trước đứng trên */
  async function standing(id, player) {
    const e = await one('SELECT score, at FROM scores WHERE board = ? AND player = ?', id, player);
    if (!e) return null;
    const above = await one('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND (score > ? OR (score = ? AND (at < ? OR (at = ? AND player < ?))))', id, e.score, e.score, e.at, e.at, player);
    return { rank: above.n + 1, score: e.score };
  }

  async function leaderboard({ board, limit = 20, player = null }) {
    const id = parseBoard(board);
    const n = Math.max(1, Math.min(LIMITS.TOP_MAX, Math.floor(Number(limit)) || 20));
    const rows = await db.all('SELECT player, name, score, skin FROM scores WHERE board = ? ORDER BY score DESC, at, player LIMIT ?', id, n);
    const top = rows.map((e, i) => ({ rank: i + 1, name: e.name, score: e.score, skin: e.skin, me: e.player === player }));
    const me = isPlayerId(player) ? await standing(id, player) : null;
    return { board: id, total: await total(id), top, me };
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
    prune(rate);

    const prev = await standing(id, player);
    if (!prev) {
      const count = await total(id);
      if (count === 0 && id !== 'all') {
        // người đầu tiên của bảng ngày mới → dọn bảng ngày cũ
        const cutoff = new Date(now - LIMITS.KEEP_DAILY_DAYS * 86_400_000).toISOString().slice(0, 10);
        await db.run("DELETE FROM scores WHERE board >= 'daily:' AND board < ?", `daily:${cutoff}`);
      }
      if (count >= LIMITS.MAX_PLAYERS_PER_BOARD) {
        // bảng đầy: chỉ nhận nếu cao hơn người thấp nhất (thay thế người đó)
        const worst = await one('SELECT player, score FROM scores WHERE board = ? ORDER BY score, at DESC LIMIT 1', id);
        if (score <= worst.score) throw new LbError(409, 'Bảng đã đầy');
        await db.run('DELETE FROM scores WHERE board = ? AND player = ?', id, worst.player);
      }
    }
    // 1 câu lệnh duy nhất: giữ điểm cao nhất kể cả khi 2 lần gửi tới cùng lúc
    await db.run(
      `INSERT INTO scores (board, player, name, score, skin, at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (board, player) DO UPDATE SET name = excluded.name,
         skin = CASE WHEN excluded.score > scores.score THEN excluded.skin ELSE scores.skin END,
         at = CASE WHEN excluded.score > scores.score THEN excluded.at ELSE scores.at END,
         score = MAX(scores.score, excluded.score)`,
      id, player, name, score, isSkin(body.skin) ? body.skin : 'classic', now,
    );
    const me = await standing(id, player);
    return { ok: true, rank: me.rank, total: await total(id), best: me.score, improved: !prev || score > prev.score };
  }

  async function rename(body) {
    if (!isPlayerId(body?.player)) throw new LbError(400, 'Thiếu mã người chơi');
    const name = sanitizeName(body.name);
    await db.run('UPDATE scores SET name = ? WHERE player = ?', name, body.player);
    return { ok: true, name };
  }

  /** Router dùng chung: (method, pathname, searchParams, jsonBody, ctx) → { status, body } hoặc { status, html } */
  async function handle(method, path, params, body, ctx = {}) {
    try {
      if (method === 'OPTIONS') return { status: 204, body: null };
      if (method === 'GET' && path === '/api/health') return { status: 200, body: { ok: true } };
      if (method === 'GET' && path === '/api/leaderboard')
        return { status: 200, body: await leaderboard({ board: params.get('board') ?? 'all', limit: params.get('limit'), player: params.get('player') }) };
      if (method === 'POST' && path === '/api/scores') return { status: 200, body: await submit(body) };
      if (method === 'POST' && path === '/api/name') return { status: 200, body: await rename(body) };
      return (await extra?.(method, path, params, body, ctx)) ?? { status: 404, body: { error: 'Không tìm thấy' } };
    } catch (e) {
      if (e instanceof LbError) return { status: e.status, body: { error: e.message } };
      console.error(e);
      return { status: 500, body: { error: 'Lỗi máy chủ' } };
    }
  }

  return { leaderboard, submit, rename, handle };
}

/** Giới hạn cỡ thân yêu cầu (góp ý ≤ 3000 ký tự) */
export const MAX_BODY = 8192;
export function parseBody(raw) {
  if (raw.length > MAX_BODY) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};
