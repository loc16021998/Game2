import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Particles } from '../src/game/Particles.ts';

test('particle pool: không vượt trần, hạt mới vẫn được thêm khi đầy, chết hết thì về 0', () => {
  const p = new Particles();
  for (let i = 0; i < 40; i++) p.hit(100, 100); // 880 hạt yêu cầu
  assert.equal(p.active, 160);
  p.update(0.2);
  assert.ok(p.active > 0 && p.active <= 160);
  for (let i = 0; i < 20; i++) p.update(0.1);
  assert.equal(p.active, 0);
  p.flap(10, 10);
  assert.equal(p.active, 7);
  p.clear();
  assert.equal(p.active, 0);
});

test('particle pool: tái sử dụng object, không cấp phát thêm', () => {
  const p = new Particles();
  const pool = (p as unknown as { pool: object[] }).pool;
  const first = new Set(pool);
  for (let round = 0; round < 50; round++) {
    p.burst(50, 50, ['#fff'], 30);
    p.update(1);
  }
  assert.equal(pool.length, 160);
  assert.ok(pool.every((o) => first.has(o)));
});

test('chữ nổi giới hạn 10, tự hết hạn', () => {
  const p = new Particles();
  for (let i = 0; i < 25; i++) p.text(0, 0, `+${i}`, '#fff');
  const pops = (p as unknown as { pops: unknown[] }).pops;
  assert.equal(pops.length, 10);
  p.update(1);
  assert.equal(pops.length, 0);
});
