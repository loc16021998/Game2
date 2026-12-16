import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadStats, recordRun } from '../src/meta/stats.ts';
import { generateRoast, RECENT_SIZE } from '../src/ui/roasts.ts';
import { DEATH_CONTEXTS } from '../src/game/death.ts';
import { addXp } from '../src/meta/progress.ts';
import { BACKUP_PREFIX, BackupError, backupToCode, createBackup, parseBackup, restoreBackup, summarize } from '../src/meta/backup.ts';
import { dailySeed, loadDaily, recordDaily, setTodayOverride } from '../src/meta/daily.ts';
import { run, resetStorage } from './helpers.ts';

beforeEach(() => {
  resetStorage();
  setTodayOverride(null);
});

test('thống kê: best, số ván, kiểu thua, danh hiệu mở 1 lần', () => {
  let s = loadStats();
  let r = recordRun(s, run({ score: 6 }), true);
  assert.equal(r.isNewBest, true);
  assert.deepEqual(r.newRanks.map((x) => x.id), ['rank_netam'], '"Tập Sự" có sẵn từ đầu');
  s = r.stats;
  r = recordRun(s, run({ score: 3, context: 'greedy_fail' }), true);
  assert.equal(r.isNewBest, false);
  assert.equal(r.newRanks.length, 0);
  assert.equal(r.stats.totalRuns, 2);
  assert.equal(r.stats.bestScore, 6);
  assert.equal(r.stats.deaths.greedy_fail, 1);
  // ván debug gian lận: không ghi
  const c = recordRun(r.stats, run({ score: 99 }), false);
  assert.equal(c.stats.bestScore, 6);
  assert.equal(loadStats().totalRuns, 2, 'đã lưu localStorage');
});

test(`câu cà khịa: không lặp trong ${RECENT_SIZE} câu gần nhất (mọi kiểu thua)`, () => {
  for (const context of DEATH_CONTEXTS) {
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      const r = generateRoast({ record: run({ context, score: 3 + (i % 5), greed: context === 'greedy_fail' ? 'took_bait' : null }), best: 10, isNewBest: false, rankName: 'X' });
      assert.ok(r.text.length > 0);
      assert.ok(!seen.slice(-RECENT_SIZE).includes(r.key), `${context}: lặp "${r.key}" sau ${seen.length} câu`);
      seen.push(r.key);
    }
  }
});

test('Thử thách ngày: seed theo ngày, chuỗi ngày liên tiếp', () => {
  assert.equal(dailySeed('2026-12-09'), dailySeed('2026-12-09'));
  assert.notEqual(dailySeed('2026-12-09'), dailySeed('2026-12-10'));
  setTodayOverride('2026-12-09');
  let d = recordDaily(loadDaily(), 5).state;
  setTodayOverride('2026-12-10');
  d = recordDaily(loadDaily(), 3).state;
  assert.equal(d.streak, 2);
  assert.equal(d.best, 3, 'best là của hôm nay');
  setTodayOverride('2026-12-12');
  d = recordDaily(loadDaily(), 1).state;
  assert.equal(d.streak, 1, 'bỏ 1 ngày → chuỗi về 1');
  assert.equal(d.bestStreak, 2);
});

test('sao lưu → khôi phục giữ nguyên dữ liệu (kể cả tiếng Việt), bỏ dữ liệu theo máy', () => {
  recordRun(loadStats(), run({ score: 23 }), true);
  addXp(150);
  localStorage.setItem('flapRoast.profile', JSON.stringify({ id: 'u-1', name: 'Gà Mờ Ơi' }));
  localStorage.setItem('flapRoast.dailyGhost', '[1,2,3]');
  localStorage.setItem('flapRoast.muted', '1');
  localStorage.setItem('otherApp.key', 'giữ nguyên');
  const code = backupToCode(createBackup(1_700_000_000_000));
  assert.ok(code.startsWith(BACKUP_PREFIX));
  assert.match(code, /^FR1\.[A-Za-z0-9_-]+$/, 'chỉ ký tự an toàn để copy/dán');

  resetStorage();
  localStorage.setItem('flapRoast.stats', '{"bestScore":1}');
  localStorage.setItem('otherApp.key', 'giữ nguyên');
  assert.equal(summarize(parseBackup(`Mã của tôi: ${code}`)).best, summarize(parseBackup(code)).best);
  const b = parseBackup(`  ${code}\n`);
  assert.deepEqual(summarize(b), { keys: b ? Object.keys(b.data).length : 0, best: 23, runs: 1, level: 3, at: 1_700_000_000_000 });
  restoreBackup(b);
  assert.equal(JSON.parse(localStorage.getItem('flapRoast.profile')!).name, 'Gà Mờ Ơi');
  assert.equal(JSON.parse(localStorage.getItem('flapRoast.stats')!).bestScore, 23);
  assert.equal(localStorage.getItem('flapRoast.dailyGhost'), null);
  assert.equal(localStorage.getItem('otherApp.key'), 'giữ nguyên', 'không đụng dữ liệu trang khác');
  // file .json cũng đọc được
  assert.equal(summarize(parseBackup(JSON.stringify(createBackup()))).best, 23);
});

test('mã sao lưu sai → báo lỗi dễ hiểu, không ghi gì', () => {
  for (const bad of ['', 'FR1.@@@', 'FR1.' + btoa('{"app":"khac","v":1,"data":{}}'), '{"app":"flap-roast","v":1,"data":{"x":"1"}}', 'hello']) {
    assert.throws(() => parseBackup(bad), BackupError, JSON.stringify(bad));
  }
  assert.equal(localStorage.length, 0, 'không ghi gì vào bộ nhớ');
});

test('luyện tập: mặc định tắt, giá trị lạ trong bộ nhớ bị bỏ qua', async () => {
  const { loadPractice, PRACTICE_KEY } = await import('../src/meta/practice.ts');
  assert.deepEqual(loadPractice(), { on: false, speed: 0.75, stage: 0 });
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ on: true, speed: 0.6, stage: 3 }));
  assert.deepEqual(loadPractice(), { on: true, speed: 0.6, stage: 3 });
  localStorage.setItem(PRACTICE_KEY, JSON.stringify({ on: 'yes', speed: 0.01, stage: 9 }));
  assert.deepEqual(loadPractice(), { on: false, speed: 0.75, stage: 0 });
});
