import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  RECAP_MIN_RUNS, WEEKLY_KEY, WEEKS_KEPT, addRun, buildRecap, loadWeekly, markRecapShown, prevWeekKey, recapToShow, recaps,
  recordWeekRun, seedFromLog, weekKey, weekRange, weekTitle, type WeekAgg,
} from '../src/meta/weekly.ts';
import { RUNLOG_KEY, type RunEntry } from '../src/meta/runlog.ts';
import { buildWeeklyText, vsLine } from '../src/share/weeklyCard.ts';

beforeEach(() => localStorage.clear());

/** giờ địa phương: '2026-12-09T20:00' */
const T = (s: string) => new Date(s).getTime();
const E = (at: string, s: number, c: RunEntry['c'] = 'hit_static', d = 10_000, k = 1): RunEntry => ({ at: T(at), s, p: s, c, st: 'warmup', m: 'normal', d, k });

test('tuần bắt đầu thứ Hai, kết thúc Chủ nhật (giờ máy)', () => {
  // 07/12/2026 là thứ Hai
  assert.equal(weekKey(T('2026-12-07T00:05')), '2026-12-07');
  assert.equal(weekKey(T('2026-12-10T15:00')), '2026-12-07');
  assert.equal(weekKey(T('2026-12-13T23:59')), '2026-12-07');
  assert.equal(weekKey(T('2026-12-14T00:01')), '2026-12-14');
  // qua năm mới
  assert.equal(weekKey(T('2027-01-01T10:00')), '2026-12-28');
  assert.equal(prevWeekKey(T('2026-12-10T10:00')), '2026-11-30');
  assert.equal(weekRange('2026-12-28'), '28/12 – 03/01');
});

test('gộp ván theo tuần: best, ống, ngày chơi, nguyên nhân, phá kỷ lục', () => {
  let w: WeekAgg[] = [];
  w = addRun(w, E('2026-12-07T09:00', 5), true);
  w = addRun(w, E('2026-12-07T21:00', 12, 'greedy_fail'), true);
  w = addRun(w, E('2026-12-09T08:00', 3, 'greedy_fail'));
  w = addRun(w, E('2026-12-14T08:00', 7)); // tuần sau
  assert.equal(w.length, 2);
  const a = w[0];
  assert.equal(a.wk, '2026-12-07');
  assert.equal(a.runs, 3);
  assert.equal(a.best, 12);
  assert.equal(a.pipes, 20);
  assert.equal(a.ms, 30_000);
  assert.equal(a.picks, 3);
  assert.equal(a.pb, 2);
  assert.deepEqual(a.days, ['2026-12-07', '2026-12-09']);
  assert.deepEqual(a.causes, { hit_static: 1, greedy_fail: 2 });
  assert.equal(w[1].runs, 1);
});

test(`chỉ giữ ${WEEKS_KEPT} tuần gần nhất; ván ghi trễ của tuần đã bỏ thì bỏ qua`, () => {
  let w: WeekAgg[] = [];
  for (const d of ['2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07']) w = addRun(w, E(`${d}T10:00`, 4));
  assert.deepEqual(w.map((x) => x.wk), ['2026-11-23', '2026-11-30', '2026-12-07']);
  const same = addRun(w, E('2026-11-17T10:00', 99));
  assert.deepEqual(same.map((x) => x.wk), ['2026-11-23', '2026-11-30', '2026-12-07']);
  assert.equal(same.find((x) => x.best === 99), undefined);
  // không sửa mảng gốc
  assert.equal(w[0].runs, 1);
});

test('lần đầu: dựng lại tuần này + tuần trước từ nhật ký ván, lưu lại', () => {
  localStorage.setItem(RUNLOG_KEY, JSON.stringify([E('2026-11-20T10:00', 50), E('2026-12-01T10:00', 8), E('2026-12-08T10:00', 6)]));
  const now = T('2026-12-10T12:00');
  const st = loadWeekly(() => JSON.parse(localStorage.getItem(RUNLOG_KEY)!), now);
  assert.deepEqual(st.weeks.map((w) => [w.wk, w.best]), [['2026-11-30', 8], ['2026-12-07', 6]]);
  assert.ok(localStorage.getItem(WEEKLY_KEY));
  // lần sau không dựng lại (đã có khóa)
  const again = loadWeekly(() => [E('2026-12-08T10:00', 77)], now);
  assert.equal(again.weeks.at(-1)!.best, 6);
  assert.deepEqual(seedFromLog([], now), []);
});

test('dữ liệu hỏng / sửa tay → bỏ phần hỏng, không ném lỗi', () => {
  localStorage.setItem(
    WEEKLY_KEY,
    JSON.stringify({
      weeks: [null, { wk: 'x' }, { wk: '2026-12-07', runs: -3, best: 'a', days: ['2026-12-07', 'bad', '2026-12-07'], causes: { hit_trap: 2, hack: 9 } }, { wk: '2026-12-07', runs: 50 }],
      shown: 42,
    }),
  );
  const st = loadWeekly();
  assert.equal(st.weeks.length, 1);
  assert.deepEqual(st.weeks[0], { wk: '2026-12-07', runs: 0, best: 0, pipes: 0, ms: 0, picks: 0, pb: 0, days: ['2026-12-07'], causes: { hit_trap: 2 } });
  assert.equal(st.shown, null);
});

test('tự bật bản tin tuần trước: đủ ván, đúng 1 lần', () => {
  const now = T('2026-12-14T09:00'); // thứ Hai tuần mới
  for (let i = 0; i < RECAP_MIN_RUNS - 1; i++) recordWeekRun(E('2026-12-10T10:00', 5), false);
  assert.equal(recapToShow(loadWeekly(), now), null, 'chưa đủ ván');
  recordWeekRun(E('2026-12-12T10:00', 9), false);
  assert.equal(recapToShow(loadWeekly(), now), '2026-12-07');
  assert.equal(recapToShow(loadWeekly(), T('2026-12-10T09:00')), null, 'tuần đang chạy thì chưa bật');
  markRecapShown('2026-12-07');
  assert.equal(recapToShow(loadWeekly(), now), null);
  // bỏ chơi lâu: tuần trước không có ván → không bật bản tin cũ
  assert.equal(recapToShow(loadWeekly(), T('2026-12-28T09:00')), null);
});

test('bản tin: tuần trước + tuần này, so sánh với tuần liền trước', () => {
  for (const s of [4, 6, 8]) recordWeekRun(E('2026-12-02T10:00', s), false);
  for (const s of [10, 12, 14, 20]) recordWeekRun(E('2026-12-09T10:00', s), s === 20);
  const { last, current } = recaps(loadWeekly(), T('2026-12-16T10:00'));
  assert.equal(current, null);
  assert.ok(last);
  assert.equal(last.range, '07/12 – 13/12');
  assert.equal(last.live, false);
  assert.deepEqual(last.vs, { best: 12, runs: 1, avg: 14 - 6 });
  assert.equal(last.title.id, 'up');
  const r2 = recaps(loadWeekly(), T('2026-12-10T10:00'));
  assert.equal(r2.current!.live, true);
  assert.equal(r2.last!.vs, null, 'tuần trước nữa không chơi → không so');
});

test('danh hiệu tuần: thứ tự ưu tiên', () => {
  const base = (p: Partial<WeekAgg>): WeekAgg => ({ wk: '2026-12-07', runs: 10, best: 10, pipes: 50, ms: 1, picks: 0, pb: 0, days: ['2026-12-07'], causes: { hit_static: 2, hit_moving: 2, fell_bottom: 2, hit_ceiling: 2, hit_trap: 2 }, ...p });
  const days7 = ['07', '08', '09', '10', '11', '12', '13'].map((d) => `2026-12-${d}`);
  assert.equal(weekTitle(base({ pb: 2, days: days7 }), null).id, 'pb');
  assert.equal(weekTitle(base({ days: days7 }), null).id, 'everyday');
  assert.equal(weekTitle(base({}), base({ pipes: 30 })).id, 'up');
  assert.equal(weekTitle(base({ causes: { greedy_fail: 4, hit_static: 6 } }), null).id, 'static');
  assert.equal(weekTitle(base({ causes: { greedy_fail: 6, hit_static: 4 } }), null).id, 'greedy');
  assert.equal(weekTitle(base({ runs: 4, causes: { hit_trap: 4 } }), null).id, 'flyer', 'ít ván → không gán theo nguyên nhân');
  assert.equal(weekTitle(base({ runs: 120, pipes: 600 }), null).id, 'grind');
  assert.equal(weekTitle(base({}), null).id, 'flyer');
});

test('văn bản chia sẻ: đủ dòng, không có số âm kiểu "+-"', () => {
  let w: WeekAgg[] = [];
  for (const s of [9, 9, 9]) w = addRun(w, E('2026-12-02T10:00', s));
  for (const s of [3, 5]) w = addRun(w, E('2026-12-09T10:00', s, 'hit_trap'), s === 5);
  const r = buildRecap(w[1], w[0], true);
  const t = buildWeeklyText(r);
  assert.match(t, /Bản tin tuần 07\/12 – 13\/12 \(đến hôm nay\)/);
  assert.match(t, /Best 5 · 🎮 2 ván · 🚧 8 ống · 📆 1\/7 ngày/);
  assert.match(t, /Phá kỷ lục 1 lần/);
  assert.match(t, /Hay thua vì: Dính bẫy đánh lừa \(100%\)/);
  assert.equal(vsLine(r), 'So với tuần trước: best −4 · TB −5.0 ống/ván · −1 ván');
  assert.doesNotMatch(t, /\+-|--/);
  assert.match(t, /loc16021998\.github\.io\/Game2/);
});
