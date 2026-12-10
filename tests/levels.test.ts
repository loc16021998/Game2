import { test } from 'node:test';
import assert from 'node:assert/strict';
import { XP_CURVE, levelInfo, runXp, xpToNext } from '../src/data/levels.ts';
import { RANKS, rankFor } from '../src/data/badges.ts';
import { run } from './helpers.ts';

test('đường cong cấp: 40 XP lên cấp 2, 100 XP lên cấp 3, ~1080 XP cấp 10', () => {
  assert.deepEqual(levelInfo(0), { level: 1, into: 0, need: 40 });
  assert.equal(levelInfo(39).level, 1);
  assert.equal(levelInfo(40).level, 2);
  assert.equal(levelInfo(99).level, 2);
  assert.deepEqual(levelInfo(100), { level: 3, into: 0, need: xpToNext(3) });
  let total = 0;
  for (let l = 1; l < 10; l++) total += xpToNext(l);
  assert.equal(total, 1080);
  assert.equal(levelInfo(total).level, 10);
  assert.equal(levelInfo(total - 1).level, 9);
});

test('cấp có trần, XP âm / lẻ không làm hỏng', () => {
  assert.equal(levelInfo(1e9).level, XP_CURVE.maxLevel);
  assert.equal(levelInfo(-50).level, 1);
  assert.equal(levelInfo(40.9).level, 2);
});

test('XP mỗi ván = 2 + ống + vật phẩm (+3 Thử thách ngày)', () => {
  assert.equal(runXp(run()), 2);
  assert.equal(runXp(run({ pipes: 10, pickups: 4 })), 16);
  assert.equal(runXp(run({ pipes: 10, pickups: 4, mode: 'daily' })), 19);
});

test('danh hiệu theo mốc 0–4 / 5–11 / 12–19 / 20–34 / 35+', () => {
  const at = (s: number) => rankFor(s).id;
  assert.equal(at(0), 'rank_tapsu');
  assert.equal(at(4), 'rank_tapsu');
  assert.equal(at(5), 'rank_netam');
  assert.equal(at(11), 'rank_netam');
  assert.equal(at(12), 'rank_cungdau');
  assert.equal(at(19), 'rank_cungdau');
  assert.equal(at(20), 'rank_bacthay');
  assert.equal(at(34), 'rank_bacthay');
  assert.equal(at(35), 'rank_huyenthoai');
  assert.equal(at(999), 'rank_huyenthoai');
  assert.equal(RANKS.length, 5);
});
