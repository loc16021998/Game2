import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPLAY, ReplayBuffer } from '../src/game/Replay.ts';

const STEP = 1 / 120;

test('replay: lấy mẫu 60 Hz từ bước mô phỏng 120 Hz', () => {
  const b = new ReplayBuffer<number>();
  let n = 0;
  for (let i = 0; i < 120; i++) if (b.tick(STEP)) b.push(n++);
  assert.equal(b.length, 60);
});

test('replay: bộ đệm vòng giữ tối đa MAX_FRAMES, vạch va chạm trượt theo', () => {
  const b = new ReplayBuffer<number>();
  for (let i = 0; i < 1000; i++) b.push(i);
  assert.equal(b.length, REPLAY.MAX_FRAMES);
  b.markDeath();
  assert.equal(b.deathIdx, REPLAY.MAX_FRAMES - 1);
  for (let i = 0; i < 40; i++) b.push(2000 + i); // đoạn rơi sau va chạm
  assert.equal(b.deathIdx, REPLAY.MAX_FRAMES - 41);
  const p = b.player();
  assert.equal(p.frames[p.deathIdx], 999, 'vạch va chạm vẫn trỏ đúng khung');
});

test('replay: ván quá ngắn → không cho xem', () => {
  const b = new ReplayBuffer<number>();
  for (let i = 0; i < REPLAY.MIN_FRAMES - 1; i++) b.push(i);
  assert.equal(b.ready, false);
  b.push(0);
  assert.equal(b.ready, true);
  b.clear();
  assert.equal(b.length, 0);
  assert.equal(b.deathIdx, -1);
});

test('replay: phát chậm, siêu chậm quanh va chạm, giữ khung cuối rồi kết thúc', () => {
  const b = new ReplayBuffer<number>();
  for (let i = 0; i < 200; i++) {
    b.push(i);
    if (i === 150) b.markDeath();
  }
  const p = b.player();
  assert.equal(p.rateAt(0), REPLAY.SPEED);
  assert.equal(p.rateAt(150), REPLAY.SLOW_SPEED);
  assert.equal(p.rateAt(150 - REPLAY.SLOW_BEFORE * REPLAY.HZ - 1), REPLAY.SPEED);
  assert.equal(p.rateAt(199), REPLAY.SPEED);
  const expect = p.duration;
  // có đoạn siêu chậm → dài hơn hẳn so với phát đều
  assert.ok(expect > 199 / (REPLAY.HZ * REPLAY.SPEED) + 1);
  let t = 0;
  let mono = -1;
  while (!p.update(STEP)) {
    t += STEP;
    assert.ok(p.index >= mono);
    mono = p.index;
    if (t > 60) assert.fail('không kết thúc');
  }
  assert.ok(Math.abs(t - expect) < 0.1, `thời lượng ${t.toFixed(2)} ≈ ${expect.toFixed(2)}`);
  assert.equal(p.frame, 199);
  assert.equal(p.progress, 1);
});

test('replay: không có va chạm (vd. thoát giữa chừng) → tốc độ đều', () => {
  const b = new ReplayBuffer<number>();
  for (let i = 0; i < 100; i++) b.push(i);
  const p = b.player();
  assert.equal(p.deathIdx, -1);
  assert.equal(p.sinceDeath, -1);
  assert.equal(p.slow, false);
});
