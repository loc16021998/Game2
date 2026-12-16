// Chạy: npm run lb:test   (node:test, không cần cài gì)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLeaderboard, plausible, sanitizeName } from './lb-core.mjs';
import { openSqlite } from './db-sqlite.mjs';
import { COUNTERS, createMetrics } from './metrics.mjs';

const memStore = () => openSqlite();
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
  assert.equal(r.status, 200);
  const b = await lb.handle('GET', '/api/leaderboard', new URLSearchParams('board=all'), null);
  assert.equal(b.body.top[0].name, 'Tên Mới');
});

test('gửi cùng lúc không mất điểm; đổi tên cả bảng ngày lệch múi giờ', async () => {
  const lb = createLeaderboard(memStore());
  const now = Date.now();
  const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10);
  await Promise.all(Array.from({ length: 30 }, (_, i) => lb.submit(run({ player: P(100 + i), score: 12 + i, pipes: 12 }), now)));
  assert.equal((await lb.leaderboard({ board: 'all', limit: 50 })).total, 30);
  await lb.submit(run({ player: P(100), board: `daily:${yesterday}` }), now + 5000);
  await lb.rename({ player: P(100), name: 'Đổi Rồi' });
  assert.equal((await lb.leaderboard({ board: `daily:${yesterday}` })).top[0].name, 'Đổi Rồi');
});

test('thống kê: chỉ cộng số đếm hợp lệ, chặn số phi lý', async () => {
  const db = openSqlite();
  const h = createMetrics(db, { adminKey: 'k' });
  const post = (days) => h('POST', '/api/stats', null, { days }, { ip: '1' });
  await post({ [today]: { visit: 1, run: 7, hack: 5, player: 'x' } });
  await post({ [today]: { visit: 99, run: 3, end_s1: -4, end_s2: 1.5 }, '2001-01-01': { run: 9 } });
  const rows = Object.fromEntries((await db.all('SELECT day, key, n FROM counters')).map((r) => [r.day + r.key, r.n]));
  assert.deepEqual(rows, { [today + 'visit']: 2, [today + 'run']: 10 });
  await assert.rejects(post([1]), /không hợp lệ/);
  assert.ok(Object.keys(COUNTERS).length > 10);
});

test('góp ý + quản trị: cần đúng mã, xoá người chơi', async () => {
  const db = openSqlite();
  const lb = createLeaderboard(db, new Map(), createMetrics(db, { adminKey: 'bí-mật' }));
  const q = new URLSearchParams();
  const ctx = (auth) => ({ ip: '1', auth });
  assert.equal((await lb.handle('POST', '/api/feedback', q, { kind: 'bug', text: '<b>lỗi</b>' }, ctx())).status, 200);
  assert.equal((await lb.handle('POST', '/api/feedback', q, { kind: 'lạ', text: 'a' }, ctx())).status, 400);
  assert.equal((await lb.handle('POST', '/api/feedback', q, { kind: 'bug', text: 'x'.repeat(3001) }, ctx())).status, 400);
  assert.equal((await lb.handle('GET', '/api/admin', q, null, ctx())).status, 401);
  assert.equal((await lb.handle('GET', '/api/admin', q, null, ctx('Bearer sai'))).status, 401);
  await lb.submit(run({ player: P(7) }));
  const r = await lb.handle('GET', '/api/admin', q, null, ctx('Bearer bí-mật'));
  assert.equal(r.body.feedback[0].text, '<b>lỗi</b>');
  assert.equal(r.body.top.length, 1);
  assert.equal((await lb.handle('POST', '/api/admin/remove', q, { player: P(7) }, ctx('Bearer sai'))).status, 401);
  await lb.handle('POST', '/api/admin/remove', q, { player: P(7) }, ctx('Bearer bí-mật'));
  assert.equal((await lb.leaderboard({ board: 'all' })).total, 0);
  const off = createLeaderboard(db, new Map(), createMetrics(db));
  assert.equal((await off.handle('GET', '/api/admin', q, null, ctx('Bearer '))).status, 503);
  let last;
  for (let i = 0; i < 6; i++) last = await lb.handle('POST', '/api/feedback', q, { kind: 'bug', text: 'a' }, { ip: '2' });
  assert.equal(last.status, 429);
});

test('không từ chối nhầm: ăn xu rồi thua trước ống đầu; tên có chữ thường chứa chuỗi cấm', () => {
  assert.equal(plausible({ score: 2, pipes: 0, durationMs: 2600 }), null);
  assert.ok(plausible({ score: 8, pipes: 0, durationMs: 2600 }));
  for (const n of ['Gà Đụng Ống', 'Đĩa Bay', 'Shitake']) assert.equal(sanitizeName(n), n);
  for (const n of ['đụ', 'đ ụ', 'con đĩ', 'shit_99', 'f.u.c.k']) assert.throws(() => sanitizeName(n), n);
});
