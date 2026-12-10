import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { ALL_DONE_XP, MISSION_XP, MISSIONS, missionById } from '../src/data/missions.ts';
import { applyRun, doneCount, loadMissions, rerollMission, slots, MISSIONS_KEY } from '../src/meta/missions.ts';
import { setTodayOverride } from '../src/meta/daily.ts';
import { run, resetStorage } from './helpers.ts';

const force = (ids: string[], prog = [0, 0, 0], done = [false, false, false]) => {
  localStorage.setItem(MISSIONS_KEY, JSON.stringify({ date: '2026-12-09', ids, prog, done, rerolled: false, allDone: false }));
};

beforeEach(() => {
  resetStorage();
  setTodayOverride('2026-12-09');
});

test('mỗi ngày 3 nhiệm vụ: đúng 1 Dễ / 1 Vừa / 1 Khó, giống nhau cho mọi người', () => {
  const a = loadMissions();
  assert.deepEqual(slots(a).map((s) => s.def.tier), ['easy', 'medium', 'hard']);
  resetStorage();
  assert.deepEqual(loadMissions().ids, a.ids, 'cùng ngày → cùng bộ');
  // qua nhiều ngày phải ra nhiều bộ khác nhau
  const sets = new Set<string>();
  for (let d = 1; d <= 20; d++) {
    resetStorage();
    setTodayOverride(`2027-01-${String(d).padStart(2, '0')}`);
    sets.add(loadMissions().ids.join());
  }
  assert.ok(sets.size >= 10, `chỉ có ${sets.size} bộ khác nhau trong 20 ngày`);
});

test('mọi nhiệm vụ có id duy nhất, mục tiêu > 0, chữ có {n}', () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length);
  for (const m of MISSIONS) {
    assert.ok(m.target > 0, m.id);
    assert.ok(m.text.includes('{n}'), m.id);
  }
});

test("'sum' cộng dồn qua các ván, 'best' chỉ lấy ván tốt nhất", () => {
  force(['e_pipes', 'm_score', 'h_combo']);
  applyRun(run({ pipes: 10, score: 8 }));
  applyRun(run({ pipes: 9, score: 5 }));
  const s = loadMissions();
  assert.equal(s.prog[0], 19); // cộng dồn
  assert.equal(s.prog[1], 8); // ván tốt nhất
  assert.equal(doneCount(s), 0);
});

test('hoàn thành → nhận XP đúng mức, chỉ 1 lần; xong cả 3 → thưởng thêm 1 lần', () => {
  force(['e_runs', 'm_combo', 'h_score'], [4, 0, 0]);
  const r1 = applyRun(run({ maxCombo: 3 }));
  assert.deepEqual(r1.completed.map((c) => c.def.id), ['e_runs', 'm_combo']);
  assert.equal(r1.xp, MISSION_XP.easy + MISSION_XP.medium);
  assert.equal(r1.allDoneNow, false);
  const r2 = applyRun(run({ maxCombo: 9 }));
  assert.equal(r2.xp, 0, 'không nhận lại');
  const r3 = applyRun(run({ score: 30 }));
  assert.equal(r3.allDoneNow, true);
  assert.equal(r3.xp, MISSION_XP.hard + ALL_DONE_XP);
  assert.equal(applyRun(run({ score: 40 })).xp, 0);
});

test('nhiệm vụ đặc biệt: chết vì tham, không nhặt món nào, Thử thách ngày', () => {
  force(['e_ceiling', 'm_greedy', 'h_clean']);
  applyRun(run({ context: 'greedy_fail', score: 15, pickups: 2 }));
  let s = loadMissions();
  assert.deepEqual(s.prog, [0, 1, 0], 'có nhặt đồ → h_clean không tính');
  applyRun(run({ context: 'hit_ceiling', score: 11, pickups: 0 }));
  s = loadMissions();
  assert.deepEqual(s.done, [true, false, true]);
  assert.equal(missionById('m_daily')!.value(run({ mode: 'daily' })), 1);
  assert.equal(missionById('m_daily')!.value(run({ mode: 'challenge' })), 0);
});

test('đổi nhiệm vụ: 1 lần/ngày, cùng độ khó, không đổi nhiệm vụ đã xong', () => {
  force(['e_runs', 'm_combo', 'h_score'], [0, 0, 0], [true, false, false]);
  assert.equal(rerollMission(0), null, 'đã xong thì không đổi');
  const s = rerollMission(1, () => 0)!;
  assert.ok(s);
  assert.notEqual(s.ids[1], 'm_combo');
  assert.equal(missionById(s.ids[1])!.tier, 'medium');
  assert.equal(s.prog[1], 0);
  assert.equal(rerollMission(2), null, 'hết lượt đổi');
});

test('sang ngày mới → bộ mới, tiến độ về 0', () => {
  force(['e_runs', 'm_combo', 'h_score'], [3, 1, 5]);
  setTodayOverride('2026-12-10');
  const s = loadMissions();
  assert.equal(s.date, '2026-12-10');
  assert.deepEqual(s.prog, [0, 0, 0]);
});
