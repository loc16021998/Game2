/**
 * Thống kê ẩn danh + góp ý + quản trị (gắn vào createLeaderboard qua `extra`).
 *   POST /api/stats    { days: { 'YYYY-MM-DD': { <số đếm>: n } } }   → chỉ CỘNG vào số đếm chung của ngày
 *   POST /api/feedback { kind, text }
 *   GET  /admin        trang xem số liệu (cần mã quản trị)
 *   GET  /api/admin?days=14 · POST /api/admin/remove { player }   — header Authorization: Bearer <ADMIN_KEY>
 * Không nhận, không lưu mã người chơi trong thống kê / góp ý. IP chỉ nằm trong bộ nhớ tạm để chặn gửi dồn, không ghi xuống đĩa.
 */
import { LbError, prune } from './lb-core.mjs';
import { ADMIN_PAGE } from './admin-page.mjs';

/** Số đếm được nhận → tối đa mỗi lần gửi cho 1 ngày. Trùng METRIC_KEYS trong src/online/metrics.ts (có test so khớp). */
export const COUNTERS = {
  visit: 1, new: 1, back: 1, back_d1: 1, back_d7: 1, app: 1, from_vs: 1,
  run: 500, run_daily: 500, run_vs: 500, run_quest: 500, run_practice: 500,
  end_s1: 500, end_s2: 500, end_s3: 500, end_s4: 500,
  runs_1: 1, runs_3: 1, runs_10: 1,
  share_vs: 50, share_card: 50, share_clip: 50, vs_start: 20, install: 1,
};
const KINDS = ['control', 'hard', 'bug', 'idea', 'lines'];
const FEEDBACK_TEXT_MAX = 3000;
const FEEDBACK_PER_DAY = 300;
const DAY = 86_400_000;

async function sameKey(a, b) {
  const h = (t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  const [x, y] = (await Promise.all([h(a), h(b)])).map((v) => new Uint8Array(v));
  return x.reduce((d, v, i) => d | (v ^ y[i]), 0) === 0;
}

/** hits: Map<string, { t, n }> — cửa sổ đếm theo IP (best-effort) */
export function createMetrics(db, { adminKey = '', hits = new Map() } = {}) {
  function limit(tag, ip, max, windowMs, now) {
    const k = `${tag}:${ip ?? '?'}`;
    const h = hits.get(k);
    if (!h || now - h.t > windowMs) {
      hits.delete(k);
      hits.set(k, { t: now, n: 1 });
      prune(hits);
    } else if (++h.n > max) throw new LbError(429, 'Gửi quá nhanh, thử lại sau ít phút');
  }

  async function stats(body, now = Date.now()) {
    const days = body?.days;
    if (!days || typeof days !== 'object' || Array.isArray(days)) throw new LbError(400, 'Dữ liệu không hợp lệ');
    const ops = [];
    for (const [day, counts] of Object.entries(days).slice(0, 4)) {
      const t = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(`${day}T00:00:00Z`) : NaN;
      if (!(Math.abs(t - now) <= 3 * DAY) || !counts || typeof counts !== 'object') continue;
      for (const [key, max] of Object.entries(COUNTERS)) {
        const n = Object.hasOwn(counts, key) ? counts[key] : 0;
        if (Number.isInteger(n) && n > 0) ops.push(['INSERT INTO counters (day, key, n) VALUES (?, ?, ?) ON CONFLICT (day, key) DO UPDATE SET n = n + excluded.n', day, key, Math.min(n, max)]);
      }
    }
    if (ops.length) await db.batch(ops);
    return { ok: true };
  }

  async function feedback(body, now = Date.now()) {
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text || text.length > FEEDBACK_TEXT_MAX || !KINDS.includes(body.kind)) throw new LbError(400, 'Góp ý không hợp lệ');
    const [{ n }] = await db.all('SELECT COUNT(*) AS n FROM feedback WHERE at > ?', now - DAY);
    if (n >= FEEDBACK_PER_DAY) throw new LbError(429, 'Hôm nay hộp góp ý đã đầy, mai gửi lại giúp nhé');
    await db.run('INSERT INTO feedback (at, kind, text) VALUES (?, ?, ?)', now, body.kind, text);
    return { ok: true };
  }

  async function report(days, now = Date.now()) {
    const n = Math.max(1, Math.min(90, Math.floor(Number(days)) || 14));
    // +1 ngày: múi giờ người chơi có thể đi trước UTC
    const since = new Date(now - n * DAY).toISOString().slice(0, 10);
    const byDay = {};
    for (const r of await db.all('SELECT day, key, n FROM counters WHERE day > ? ORDER BY day DESC', since)) (byDay[r.day] ??= {})[r.key] = r.n;
    return {
      days: byDay,
      feedback: await db.all('SELECT id, at, kind, text FROM feedback ORDER BY at DESC LIMIT 100'),
      top: await db.all("SELECT player, name, score, at FROM scores WHERE board = 'all' ORDER BY score DESC, at LIMIT 50"),
    };
  }

  return async function handle(method, path, params, body, { ip, auth } = {}) {
    const now = Date.now();
    if (method === 'POST' && path === '/api/stats') {
      limit('s', ip, 120, 60_000, now); // nhiều người sau cùng 1 IP nhà mạng
      return { status: 200, body: await stats(body, now) };
    }
    if (method === 'POST' && path === '/api/feedback') {
      limit('f', ip, 5, 600_000, now);
      return { status: 200, body: await feedback(body, now) };
    }
    if (method === 'GET' && path === '/admin') return { status: 200, html: ADMIN_PAGE };
    if (path === '/api/admin' || path.startsWith('/api/admin/')) {
      if (!adminKey) throw new LbError(503, 'Chưa đặt ADMIN_KEY trên máy chủ');
      limit('a', ip, 60, 60_000, now);
      if (!(await sameKey(String(auth ?? ''), `Bearer ${adminKey}`))) throw new LbError(401, 'Sai mã quản trị');
      if (method === 'GET' && path === '/api/admin') return { status: 200, body: await report(params.get('days'), now) };
      if (method === 'POST' && path === '/api/admin/remove') {
        if (typeof body?.player !== 'string') throw new LbError(400, 'Thiếu mã người chơi');
        await db.run('DELETE FROM scores WHERE player = ?', body.player);
        return { status: 200, body: { ok: true } };
      }
    }
    return null;
  };
}
