import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Spawner } from '../src/game/obstacles/Spawner.ts';
import { stageParams } from '../src/game/stages.ts';
import { SAFE_MIN_GAP } from '../src/game/safety.ts';
import { createRng } from '../src/utils/rng.ts';
import type { DebugState } from '../src/debug/debug.ts';

const DBG = {
  enabled: false, panel: false, info: false, hitbox: false, god: false, forceKind: null, forceVariant: null,
  forcePickups: false, timeScale: 1, startScore: 0, seed: null, killAs: null, shareFallback: false, countRuns: false, reducedMotion: false,
} as unknown as DebugState;

const mixSeed = (seed: number, i: number) => (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;

/** Sinh n ống như Game (độ khó theo số ống), trả về chữ ký + spawner để soi số liệu an toàn. */
function world(seed: number, n = 60) {
  const sp = new Spawner(createRng(seed), DBG);
  sp.setSeeded((i) => createRng(mixSeed(seed, i)), createRng(seed));
  sp.reset(300);
  const sig: string[] = [];
  const gaps: number[] = [];
  let x = 400;
  for (let i = 0; i < n; i++) {
    const p = stageParams(i);
    const { obstacle: o, pickups } = sp.next(x, p);
    sig.push(`${o.kind}:${o.variant ?? '-'}@${o.top0.toFixed(1)}/${o.bot0.toFixed(1)}+${pickups.map((k) => `${k.kind}${k.y.toFixed(0)}`).join(',')}`);
    gaps.push(o.bot0 - o.top0);
    x += p.spacing;
  }
  return { sig, gaps, sp };
}

test('cùng seed → cùng chuỗi ống (Thử thách ngày / link thách đấu)', () => {
  for (const seed of [1, 42, 0xdeadbeef, 2 ** 32 - 1]) assert.deepEqual(world(seed).sig, world(seed).sig);
});

test('seed khác → chuỗi ống khác', () => {
  const a = world(1).sig.join('|');
  const b = world(2).sig.join('|');
  assert.notEqual(a, b);
});

test('an toàn: 300 thế giới × 60 ống — khe luôn ≥ mức tối thiểu, không phải dùng phương án dự phòng', () => {
  let fallbacks = 0;
  let minGap = Infinity;
  for (let seed = 1; seed <= 300; seed++) {
    const w = world(seed * 7919);
    fallbacks += w.sp.fallbacks;
    minGap = Math.min(minGap, ...w.gaps);
  }
  assert.ok(minGap >= SAFE_MIN_GAP - 0.01, `khe nhỏ nhất ${minGap.toFixed(1)} < ${SAFE_MIN_GAP.toFixed(1)}`);
  assert.equal(fallbacks, 0);
});

test('nhịp làm quen: 3 ống đầu mỗi ván là ống thường, tâm khe lệch ≤ introMaxStep so với ống trước / chỗ chim', async () => {
  const { RULES } = await import('../src/config/balance.ts');
  let maxStep = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const sp = new Spawner(createRng(seed), DBG);
    sp.reset(269);
    let prev = 269;
    let x = 400;
    for (let i = 0; i < RULES.introPipes; i++) {
      const p = stageParams(0);
      const { obstacle: o } = sp.next(x, p);
      if (i < RULES.openingStatics) assert.equal(o.kind, 'static');
      const c = (o.top0 + o.bot0) / 2;
      maxStep = Math.max(maxStep, Math.abs(c - prev));
      prev = c;
      x += p.spacing;
    }
    assert.equal(sp.fallbacks, 0);
  }
  assert.ok(maxStep <= RULES.introMaxStep + 1e-6, `lệch lớn nhất ${maxStep.toFixed(1)}`);
});
