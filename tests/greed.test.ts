import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isChasing, isDetour, safeLineY } from '../src/game/greed.ts';
import { PICKUPS } from '../src/config/balance.ts';

const { detour, lean } = PICKUPS.greed;
// 2 khe: tâm 300 tại x=100, tâm 200 tại x=300
const pts = [{ x: 100, y: 300 }, { x: 300, y: 200 }];

test('đường bay an toàn: nội suy giữa các tâm khe, ngoài biên lấy tâm gần nhất', () => {
  assert.equal(safeLineY(pts, 100), 300);
  assert.equal(safeLineY(pts, 200), 250);
  assert.equal(safeLineY(pts, 0), 300);
  assert.equal(safeLineY(pts, 999), 200);
  assert.equal(safeLineY([], 50), null);
});

test('vật phẩm nằm trên đường bay tự nhiên không tính là phải đi vòng', () => {
  assert.equal(isDetour(pts, { x: 200, y: 250 + detour - 1 }, detour), false);
  assert.equal(isDetour(pts, { x: 200, y: 250 - detour - 5 }, detour), true);
});

test('chết gần đồng xu nhưng không lệch về phía nó → không phải "lao theo đồ"', () => {
  const coin = { x: 220, y: 240 - 70 }; // xu lệch lên trên 70px
  assert.equal(isChasing(pts, { x: 200, y: 250 + 20 }, coin, detour, lean), false); // chim lệch XUỐNG
  assert.equal(isChasing(pts, { x: 200, y: 250 - (lean - 4) }, coin, detour, lean), false); // lệch lên chút, trong dao động tự nhiên
  assert.equal(isChasing(pts, { x: 200, y: 250 - (lean + 6) }, coin, detour, lean), true); // lệch hẳn về phía xu
});

test('xu nằm ngay trên đường bay: chim ở đâu cũng không tính lao theo', () => {
  assert.equal(isChasing(pts, { x: 200, y: 150 }, { x: 220, y: 245 }, detour, lean), false);
});
