// Chạy: npm run lb:test   (node:test, không cần cài gì)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLeaderboard, plausible, sanitizeName } from './lb-core.mjs';

const memStore = () => {
  const m = new Map();
  return { get: async (k) => (m.has(k) ? structuredClone(m.get(k)) : null), put: async (k, v) => void m.set(k, structuredClone(v)) };
};
const today = new Date().toISOString().slice(0, 10);
const P = (n) => `player-${String(n).padStart(4, '0')}`;
const run = (o) => ({ name: 'Chim Test', board: 'all', skin: 'classic', score: 10, pipes: 10, durationMs: 20_000, ...o });

test('tên: chuẩn hoá, độ dài, từ xấu', () => {
  assert.equal(sanitizeName('  Gà   Con#12  '), 'Gà Con#12');
  assert.equal(sanitizeName('Né<script>Bẫy'), 'NéscriptBẫy');
  assert.throws(() => sanitizeName('a'), /2–16/);
  assert.throws(() => sanitizeName('x'.repeat(17)), /2–16/);
  assert.throws(() => sanitizeName('đ.ụ má'), /không phù hợp/);
});

test('kiểm tra điểm hợp lý theo vật lý game', () => {
  assert.equal(plausible({ score: 10, pipes: 10, durationMs: 20_000 }), null);
  assert.equal(plausible({ score: 30, pipes: 10, durationMs: 20_000 }), null); // có vật phẩm + combo
  assert.match(plausible({ score: 80, pipes: 10, durationMs: 20_000 }), /quá cao/);
  assert.match(plausible({ score: 50, pipes: 50, durationMs: 20_000 }), /thời gian/);
  assert.match(plausible({ score: 1, pipes: 1, durationMs: 1000 }), /thời gian/);
  assert.match(plausible({ score: 1.5, pipes: 1, durationMs: 9000 }), /không hợp lệ/);
});

test('chỉ giữ điểm cao nhất, xếp hạng & hoà điểm theo thời gian', async () => {
  const lb = createLeaderboard(memStore());
  let now = Date.now();
  assert.equal((await lb.submit(run({ player: P(1), score: 10 }), now)).rank, 1);
  now += 5000;
  const r2 = await lb.submit(run({ player: P(2), score: 15, pipes: 12 }), now);
  assert.deepEqual([r2.rank, r2.total, r2.improved], [1, 2, true]);
  now += 5000;
  const worse = await lb.submit(run({ player: P(2), score: 11 }), now);
  assert.deepEqual([worse.improved, worse.best], [false, 15]);
  now += 5000;
  await lb.submit(run({ player: P(3), score: 10 }), now); // hoà P1 nhưng đến sau
  const board = await lb.leaderboard({ board: 'all', player: P(3) });
  assert.deepEqual(board.top.map((e) => e.score), [15, 10, 10]);
  assert.equal(board.top[1].me, false);
  assert.deepEqual(board.me, { rank: 3, score: 10 });
});

test('giới hạn tần suất & bảng ngày', async () => {
  const lb = createLeaderboard(memStore());
  const now = Date.now();
  await lb.submit(run({ player: P(9), board: `daily:${today}` }), now);
  await assert.rejects(lb.submit(run({ player: P(9), board: `daily:${today}` }), now + 500), /quá nhanh/);
  await assert.rejects(lb.submit(run({ player: P(8), board: 'daily:2000-01-01' }), now), /không hợp lệ/);
  const d = await lb.leaderboard({ board: `daily:${today}` });
  assert.equal(d.total, 1);
});

test('router: lỗi trả mã HTTP đúng, đổi tên', async () => {
  const lb = createLeaderboard(memStore());
  const q = new URLSearchParams();
  assert.equal((await lb.handle('POST', '/api/scores', q, run({ player: 'x' }))).status, 400);
  assert.equal((await lb.handle('POST', '/api/scores', q, run({ player: P(5), score: 99 }))).status, 422);
  assert.equal((await lb.handle('GET', '/api/nope', q, null)).status, 404);
  assert.equal((await lb.handle('POST', '/api/scores', q, run({ player: P(5) }))).status, 200);
  const r = await lb.handle('POST', '/api/name', q, { player: P(5), name: 'Tên Mới' });
  assert.equal(r.body.changed, 1);
  const b = await lb.handle('GET', '/api/leaderboard', new URLSearchParams('board=all'), null);
  assert.equal(b.body.top[0].name, 'Tên Mới');
});
