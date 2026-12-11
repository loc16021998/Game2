import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEL, PHYSICS } from '../src/config/balance.ts';
import { Bird } from '../src/game/Bird.ts';
import { Obstacle } from '../src/game/obstacles/Obstacle.ts';
import { CLIMB_RATE, FLAP_APEX } from '../src/game/safety.ts';

const STEP = PHYSICS.STEP;

/** Vỗ 1 lần từ đứng yên, chạy vật lý tới đỉnh → độ cao + thời gian. */
function flapArc(dt: number = STEP): { rise: number; tApex: number } {
  const b = new Bird();
  b.y = 300;
  b.vy = 0;
  b.flap();
  let top = b.y;
  let t = 0;
  let tApex = 0;
  for (let i = 0; i < 200; i++) {
    b.physics(dt);
    t += dt;
    if (b.y < top) {
      top = b.y;
      tApex = t;
    }
  }
  return { rise: 300 - top, tApex };
}

test('cú vỗ: cao gần như cũ (≈61,6px), lên đỉnh nhanh hơn — độ khó khe giữ nguyên', () => {
  const { rise, tApex } = flapArc();
  assert.ok(Math.abs(rise - FLAP_APEX) < 2, `rise ${rise} vs apex ${FLAP_APEX}`);
  assert.ok(Math.abs(FLAP_APEX - 61.6) < 1, `FLAP_APEX ${FLAP_APEX}`);
  assert.ok(tApex < 0.287, `tApex ${tApex}`);
  // tốc độ leo dùng cho kiểm tra an toàn khe gần như cũ (cũ ≈ 242 px/s)
  assert.ok(Math.abs(CLIMB_RATE - 242) < 8, `CLIMB_RATE ${CLIMB_RATE}`);
});

test('rơi: vẫn giới hạn MAX_FALL; cú rơi sau khi chết (gScale) nhanh hơn', () => {
  const b = new Bird();
  b.vy = 0;
  for (let i = 0; i < 240; i++) b.physics(STEP);
  assert.equal(b.vy, PHYSICS.MAX_FALL);
  const d = new Bird();
  d.vy = 0;
  d.y = 0;
  const n = new Bird();
  n.vy = 0;
  n.y = 0;
  for (let i = 0; i < 60; i++) {
    d.physics(STEP, 1.45);
    n.physics(STEP);
  }
  assert.ok(d.y > n.y * 1.3);
});

test('góc nghiêng: vỗ là ngóc ngay; quanh đỉnh giữ ngang; rơi nhanh mới chúi', () => {
  const b = new Bird();
  b.rot = 0.8; // đang chúi
  b.flap();
  assert.ok(b.rot < 0.8 * 0.5, 'ngóc một phần ngay lúc chạm');
  for (let i = 0; i < 12; i++) b.updateVisuals(STEP, false);
  assert.ok(b.rot < 0, 'sau 0,1s đã ngóc');
  b.vy = 60; // vừa qua đỉnh
  for (let i = 0; i < 60; i++) b.updateVisuals(STEP, false);
  assert.ok(Math.abs(b.rot) < 0.25, `quanh đỉnh ~ngang: ${b.rot}`);
  b.vy = PHYSICS.MAX_FALL;
  for (let i = 0; i < 240; i++) b.updateVisuals(STEP, false);
  assert.ok(Math.abs(b.rot - FEEL.TILT_DIVE) < 0.02, `chúi hết cỡ: ${b.rot}`);
});

test('clearance khớp collides: < 0 đúng khi va chạm, Infinity ngoài bề ngang ống', () => {
  const o = new Obstacle({ kind: 'static', x: 100, top: 200, bottom: 360, env: { lo: 280, hi: 280 } });
  const r = 12;
  for (let cy = 150; cy <= 420; cy += 3) {
    for (let cx = 80; cx <= 190; cx += 5) {
      const cl = o.clearance(cx, cy, r);
      assert.equal(cl < 0, o.collides(cx, cy, r), `cx ${cx} cy ${cy} cl ${cl}`);
    }
  }
  assert.equal(o.clearance(40, 280, r), Infinity);
  // giữa khe, chim cách mép trên 80px → hở = 80 - r
  assert.equal(o.clearance(130, 280, r), 80 - r);
  // lướt sát mép dưới 4px
  assert.equal(o.clearance(130, 360 - r - 4, r), 4);
});

test('góc xoay lerp theo deltaTime: cùng kết quả ở 60 / 120 / 240 bước mỗi giây', () => {
  const run = (hz: number) => {
    const b = new Bird();
    b.rot = 0;
    b.vy = PHYSICS.MAX_FALL;
    for (let i = 0; i < hz * 0.25; i++) b.updateVisuals(1 / hz, false);
    return b.rot;
  };
  const a = run(60);
  const c = run(120);
  const d = run(240);
  assert.ok(Math.abs(a - c) < 1e-6 && Math.abs(c - d) < 1e-6, `${a} ${c} ${d}`);
});

test('config điều khiển nhất quán', () => {
  assert.ok(PHYSICS.GRAVITY_UP >= PHYSICS.GRAVITY, 'bay lên dứt khoát hơn rơi');
  assert.ok(PHYSICS.FLAP_VY < 0 && PHYSICS.MAX_FALL > 0);
  assert.ok(FEEL.TILT_UP < 0 && FEEL.TILT_DIVE > 0 && FEEL.TILT_DIVE < Math.PI / 2 + 0.01);
  assert.ok(FEEL.TILT_SNAP >= 0 && FEEL.TILT_SNAP <= 1);
  assert.ok(FEEL.RESUME_BUFFER < FEEL.RESUME_COUNTDOWN);
  assert.ok(FEEL.RETRY_MASH_GAP < FEEL.RETRY_LOCK);
});
