import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { INSIGHTS, analyze, stageFor } from '../src/meta/insights.ts';
import { RUNLOG_KEY, RUNLOG_MAX, appendRun, loadRunLog, type RunEntry } from '../src/meta/runlog.ts';
import { STAGES } from '../src/config/balance.ts';
import { run } from './helpers.ts';

beforeEach(() => localStorage.clear());

const E = (s: number, c: RunEntry['c'] = 'hit_static', st = 'warmup', d = 8000): RunEntry => ({ at: 1_700_000_000_000 + s, s, p: s, c, st, m: 'normal', d, k: 0 });

test('nhật ký: ghi gọn, giữ tối đa 200 ván, bỏ dòng hỏng', () => {
  for (let i = 0; i < RUNLOG_MAX + 15; i++) appendRun(run({ score: i, context: 'hit_trap', cause: 'hit_trap' }));
  const log = loadRunLog();
  assert.equal(log.length, RUNLOG_MAX);
  assert.equal(log.at(-1)!.s, RUNLOG_MAX + 14);
  assert.equal(log[0].c, 'hit_trap');
  localStorage.setItem(RUNLOG_KEY, JSON.stringify([E(3), { s: -1 }, { ...E(4), c: 'bị hack' }, null, E(5)]));
  assert.deepEqual(loadRunLog().map((r) => r.s), [3, 5]);
  localStorage.setItem(RUNLOG_KEY, '"không phải mảng"');
  assert.deepEqual(loadRunLog(), []);
});

test('phân tích: ít ván → không khuyên; số liệu cơ bản đúng', () => {
  const a = analyze([E(2), E(4), E(9)]);
  assert.equal(a.runs, 3);
  assert.equal(a.best, 9);
  assert.equal(a.median, 4);
  assert.equal(a.tips.length, 0);
  assert.equal(a.trend, null);
  assert.equal(a.totalMs, 24000);
  assert.deepEqual(analyze([]).causes, []);
});

test('phân tích: nguyên nhân nổi trội → lời khuyên + luyện đúng stage có bẫy', () => {
  const log = [...Array(7)].map((_, i) => E(10 + i, 'hit_trap', 'mindgames')).concat([E(3), E(4), E(5)]);
  const a = analyze(log);
  assert.equal(a.causes[0].key, 'hit_trap');
  assert.equal(a.causes[0].n, 7);
  assert.ok(Math.abs(a.causes.reduce((s, c) => s + c.pct, 0) - 1) < 1e-9);
  const tip = a.tips.find((t) => t.id === 'trap');
  assert.ok(tip);
  assert.deepEqual(tip!.action, { kind: 'practice', stage: stageFor('fakeout_gap'), speed: 0.75 });
  assert.ok(STAGES[stageFor('fakeout_gap')].weights.fakeout_gap > 0);
});

test('phân tích: bức tường stage + xu hướng lên / xuống', () => {
  const W = INSIGHTS.WINDOW;
  const old = [...Array(W)].map((_, i) => E(3 + (i % 3), 'fell_bottom', 'warmup'));
  const better = [...Array(W)].map((_, i) => E(8 + (i % 4), i % 2 ? 'hit_static' : 'hit_moving', 'speedup'));
  const up = analyze([...old, ...better]);
  assert.equal(up.trend, 'up');
  assert.ok(up.tips.some((t) => t.id === 'up'));
  assert.ok(up.tips.some((t) => t.id === 'wall' && t.action?.kind === 'practice' && t.action.stage === 1));
  assert.ok(up.tips.length <= 3);
  const down = analyze([...better, ...old]);
  assert.equal(down.trend, 'down');
  assert.deepEqual(down.tips.find((t) => t.id === 'down')?.action, { kind: 'daily' });
  const flat = analyze([...old, ...old]);
  assert.equal(flat.trend, 'flat');
});

test('phân tích: biểu đồ chỉ lấy 40 ván gần nhất; stage lạ tính vào stage 1', () => {
  const log = [...Array(60)].map((_, i) => E(i, 'hit_static', i === 59 ? 'stage-cu' : 'warmup'));
  const a = analyze(log);
  assert.equal(a.recent.length, INSIGHTS.CHART_RUNS);
  assert.equal(a.recent.at(-1)!.s, 59);
  assert.equal(a.stages[0].n, 60);
});

test('phân tích: 2 lời khuyên cùng 1 nút luyện → không lặp nút', () => {
  const log = [...Array(20)].map((_, i) => E(12 + (i % 3), 'hit_trap', 'mindgames'));
  const a = analyze(log);
  const keys = a.tips.filter((t) => t.action).map((t) => JSON.stringify(t.action));
  assert.equal(new Set(keys).size, keys.length);
  assert.ok(a.tips.some((t) => t.id === 'wall'), 'lời khuyên vẫn còn, chỉ bỏ nút trùng');
});
