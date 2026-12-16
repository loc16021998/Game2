import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { keepWhere } from '../src/utils/array.ts';
import { loadStats, resetStats } from '../src/meta/stats.ts';
import { loadDaily, setTodayOverride } from '../src/meta/daily.ts';
import { MISSIONS_KEY, applyRun, loadMissions } from '../src/meta/missions.ts';
import { loadProfile } from '../src/meta/profile.ts';
import { loadWallet } from '../src/meta/wallet.ts';
import { STORAGE_KEYS } from '../src/game/config.ts';
import { run } from './helpers.ts';

beforeEach(() => localStorage.clear());
afterEach(() => setTodayOverride(null));

test('keepWhere: lọc tại chỗ, giữ thứ tự, giữ nguyên mảng', () => {
  const a = [1, 2, 3, 4, 5, 6];
  const ref = a;
  keepWhere(a, (n) => n % 2 === 0);
  assert.equal(a, ref);
  assert.deepEqual(a, [2, 4, 6]);
  keepWhere(a, () => false);
  assert.deepEqual(a, []);
});

test('thống kê hỏng / sai kiểu → về giá trị an toàn, không NaN', () => {
  localStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify({ bestScore: 'abc', totalRuns: -4, bestCombo: 3.7, unlockedBadges: ['r1', 5, 'r1'], deaths: { hit_static: 2, fake: 9, hit_trap: 'x' } }));
  const s = loadStats();
  assert.equal(s.bestScore, 0);
  assert.equal(s.totalRuns, 0);
  assert.equal(s.bestCombo, 3);
  assert.deepEqual(s.unlockedBadges, ['r1']);
  assert.deepEqual(s.deaths, { hit_static: 2, hit_trap: 0 });
  localStorage.setItem(STORAGE_KEYS.STATS, '[1,2]');
  assert.equal(loadStats().bestScore, 0);
});

test('Thử thách ngày hỏng → số hợp lệ', () => {
  setTodayOverride('2026-12-10');
  localStorage.setItem(STORAGE_KEYS.DAILY, JSON.stringify({ date: '2026-12-10', best: '9', attempts: null, streak: 3, lastDate: 'hôm qua' }));
  const d = loadDaily();
  assert.deepEqual([d.best, d.attempts, d.streak, d.lastDate], [0, 0, 3, null]);
});

test('nhiệm vụ thiếu tiến độ không làm văng lỗi khi cộng ván', () => {
  const today = loadMissions();
  localStorage.setItem(MISSIONS_KEY, JSON.stringify({ date: today.date, ids: today.ids }));
  const m = loadMissions();
  assert.deepEqual(m.prog, [0, 0, 0]);
  assert.deepEqual(m.done, [false, false, false]);
  assert.doesNotThrow(() => applyRun(run({ score: 3, pipes: 3 })));
});

test('hồ sơ / ví sai kiểu → tự sửa', () => {
  localStorage.setItem('flapRoast.profile', JSON.stringify({ id: 42, name: { a: 1 } }));
  const p = loadProfile();
  assert.equal(typeof p.id, 'string');
  assert.equal(typeof p.name, 'string');
  localStorage.setItem('flapRoast.wallet', JSON.stringify({ coins: 'nhiều', owned: 'x', trail: 7 }));
  assert.deepEqual(loadWallet(), { coins: 0, earned: 0, owned: [], trail: 'skin' });
});

test('xoá dữ liệu: xoá mọi khóa flapRoast.* (kể cả tính năng mới), giữ tắt tiếng / gợi ý cài / sự kiện đã chào', () => {
  for (const k of ['stats', 'campaign', 'voice', 'tuongLai', 'muted', 'installSnoozeUntil', 'eventSeen']) localStorage.setItem(`flapRoast.${k}`, '1');
  localStorage.setItem('otherApp.data', 'giữ');
  resetStats();
  const keys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)!);
  assert.deepEqual(keys.sort(), ['flapRoast.eventSeen', 'flapRoast.installSnoozeUntil', 'flapRoast.muted', 'otherApp.data']);
});

test('máy cũ: CSS cqw / cqh / @container được viết lại đúng', async () => {
  const { rewriteContainerCss } = await import('../src/compat.ts');
  const r = (css: string) => rewriteContainerCss(css, 320, 568);
  assert.equal(r('a{width:2.4cqw;margin:-.8cqh 0}'), 'a{width:calc(2.4 * var(--cqw));margin:calc(-.8 * var(--cqh)) 0}');
  assert.equal(r('a{top:calc(1px + 3cqw)}'), 'a{top:calc(1px + calc(3 * var(--cqw)))}');
  assert.equal(r('@container (width<=340px){a{b:c}}'), '@media all{a{b:c}}');
  assert.equal(r('@container (max-height: 520px) {a{b:c}}'), '@media not all {a{b:c}}');
});
