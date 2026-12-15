import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { dailySeed, dateKey, liveStreak, loadDaily, recordDaily, setTodayOverride } from '../src/meta/daily.ts';
import { createRng } from '../src/utils/rng.ts';
import { loadMissions } from '../src/meta/missions.ts';

afterEach(() => {
  setTodayOverride(null);
  localStorage.clear();
});

test('dateKey: YYYY-MM-DD theo giờ máy, có số 0 đứng trước', () => {
  assert.equal(dateKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
  assert.equal(dateKey(new Date(2026, 11, 31, 0, 1)), '2026-12-31');
  setTodayOverride('2026-12-10');
  assert.equal(dateKey(), '2026-12-10');
  setTodayOverride('sai-dinh-dang');
  assert.match(dateKey(), /^\d{4}-\d{2}-\d{2}$/);
});

test('PRNG theo seed ngày: cùng ngày → cùng dãy số, khác ngày → khác', () => {
  const take = (seed: number) => {
    const r = createRng(seed);
    return Array.from({ length: 8 }, r);
  };
  assert.deepEqual(take(dailySeed('2026-12-10')), take(dailySeed('2026-12-10')));
  assert.notDeepEqual(take(dailySeed('2026-12-10')), take(dailySeed('2026-12-11')));
  for (const v of take(dailySeed('2026-12-10'))) assert.ok(v >= 0 && v < 1);
});

test('nhiệm vụ đổi đúng lúc sang ngày (giả lập ngày bằng ?day=)', () => {
  setTodayOverride('2026-12-10');
  const a = loadMissions();
  assert.equal(a.date, '2026-12-10');
  assert.deepEqual(loadMissions().ids, a.ids, 'trong ngày giữ nguyên');
  setTodayOverride('2026-12-11');
  const b = loadMissions();
  assert.equal(b.date, '2026-12-11');
  assert.deepEqual(b.prog, [0, 0, 0]);
});

test('ván vắt qua nửa đêm: tính cho ngày của bộ đề, chuỗi không gãy', () => {
  setTodayOverride('2026-12-31');
  const start = loadDaily();
  setTodayOverride('2027-01-01'); // sang ngày (và năm) mới trong lúc đang bay
  const a = recordDaily(start, 7, '2026-12-31').state;
  assert.equal(a.date, '2026-12-31');
  assert.equal(a.lastDate, '2026-12-31');
  assert.equal(liveStreak(a), 1, 'hôm qua có chơi → chuỗi còn sống');
  const today = loadDaily();
  assert.equal(today.best, 0, 'điểm đề hôm qua không thành best hôm nay');
  assert.equal(today.attempts, 0);
  const b = recordDaily(today, 3).state;
  assert.equal(b.streak, 2);
  assert.equal(b.best, 3);
});
