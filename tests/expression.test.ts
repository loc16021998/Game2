import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OBSTACLE, PHYSICS } from '../src/config/balance.ts';
import { EXPRESSION, MOTION_FX, TRAP_CUE } from '../src/config/effects.ts';
import { Bird } from '../src/game/Bird.ts';
import { Obstacle } from '../src/game/obstacles/Obstacle.ts';

const STEP = PHYSICS.STEP;

test('biểu cảm: vừa vỗ cánh → "flap", hết co giãn → về mood', () => {
  const b = new Bird();
  b.flap();
  b.updateVisuals(STEP, false);
  assert.equal(b.expression(false), 'flap');
  for (let i = 0; i < 60; i++) b.updateVisuals(STEP, false);
  assert.equal(b.expression(false), 'normal');
});

test('biểu cảm: mood mạnh (panic / excited / falling) hiện ngay, không bị "flap" che', () => {
  for (const m of ['panic', 'excited', 'falling', 'happy'] as const) {
    const b = new Bird();
    b.mood = m;
    b.flap();
    b.updateVisuals(STEP, false);
    assert.equal(b.expression(false), m);
  }
});

test('biểu cảm: va chạm → "bonk"; bonk() không đổi vật lý / hitbox', () => {
  const b = new Bird();
  b.y = 300;
  b.vy = 123;
  const r = b.hitR;
  b.bonk();
  assert.equal(b.expression(true), 'bonk');
  assert.equal(b.y, 300);
  assert.equal(b.vy, 123);
  assert.equal(b.hitR, r);
});

test('cảnh báo bẫy: pha báo động ~250–350ms nằm TRONG pha cảnh báo cũ (thời gian phản ứng không đổi)', () => {
  assert.ok(TRAP_CUE.ALERT >= 0.25 && TRAP_CUE.ALERT <= 0.35, `ALERT ${TRAP_CUE.ALERT}`);
  assert.ok(TRAP_CUE.ALERT <= OBSTACLE.fakeout.warnTime);
  assert.equal(OBSTACLE.fakeout.warnTime, 0.42);
  assert.ok(TRAP_CUE.BLINK_HZ_TO >= TRAP_CUE.BLINK_HZ_FROM);
  assert.ok(TRAP_CUE.TREMBLE_PX <= 3, 'rung nhẹ, không lẫn với chuyển động thật của khe');
});

test('cảnh báo bẫy: rung chỉ là hình — va chạm theo mép thật suốt pha cảnh báo', () => {
  const o = new Obstacle({ kind: 'fakeout_gap', x: 200, top: 200, bottom: 380, toTop: 240, toBottom: 380, env: { lo: 290, hi: 310 } });
  const before = [o.topY, o.botY];
  // kích hoạt cảnh báo: chim ngay trước ống
  o.update(STEP, 160, 150, () => {});
  for (let i = 0; i < Math.floor((OBSTACLE.fakeout.warnTime - 0.02) / STEP); i++) o.update(STEP, 0, 150, () => {});
  assert.ok(o.isWarning);
  assert.deepEqual([o.topY, o.botY], before, 'khe chưa dịch trong pha cảnh báo / báo động');
  assert.equal(o.shardColors().length, 3);
});

test('config hiệu ứng hợp lệ', () => {
  assert.ok(EXPRESSION.BONK_TIME > 0 && EXPRESSION.FALL_HOLD > 0);
  assert.ok(MOTION_FX.AFTERIMAGES >= 1 && MOTION_FX.AFTERIMAGES <= 4);
  assert.ok(MOTION_FX.AFTERIMAGE_ALPHA > 0 && MOTION_FX.AFTERIMAGE_ALPHA <= 0.6);
});
