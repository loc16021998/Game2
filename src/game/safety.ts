import { BIRD, OBSTACLE, PHYSICS, SAFETY } from '../config/balance';

/**
 * Giới hạn "có thể vượt qua" suy ra từ vật lý thật của nhân vật.
 * Spawner dùng các hàm này để kẹp vị trí khe / vật phẩm vào vùng an toàn.
 */

/** Trọng lực lúc rơi. */
const G = PHYSICS.GRAVITY;
/** Trọng lực lúc bay lên (sau cú vỗ). */
const GU = PHYSICS.GRAVITY_UP;
const V = -PHYSICS.FLAP_VY;
const T = 1 / SAFETY.comfortableTapsPerSec;

/** Độ cao 1 cú vỗ cánh từ trạng thái đứng yên. */
export const FLAP_APEX = (V * V) / (2 * GU);

/** Quãng lên (px, dương = lên) sau t giây kể từ cú vỗ — lên với GU tới đỉnh rồi rơi với G. */
function riseAfter(t: number): number {
  const tUp = V / GU;
  if (t <= tUp) return V * t - 0.5 * GU * t * t;
  const d = t - tUp;
  return FLAP_APEX - 0.5 * G * d * d;
}

/** Tốc độ leo trung bình (px/s) khi tap đều ở nhịp thoải mái. */
export const CLIMB_RATE = riseAfter(T) / T;

/** Khe nhỏ nhất vẫn chơi được: biên độ 1 cú vỗ + đường kính hitbox + đệm. */
export const SAFE_MIN_GAP = FLAP_APEX + 2 * BIRD.RADIUS * BIRD.HITBOX_SCALE + SAFETY.minGapExtra;

/** Quãng leo tối đa an toàn trong t giây. */
export function maxRise(t: number): number {
  return Math.max(0, CLIMB_RATE * t * SAFETY.margin);
}

/** Quãng rơi tối đa an toàn trong t giây (rơi tự do, có giới hạn vận tốc). */
export function maxDrop(t: number): number {
  const tc = PHYSICS.MAX_FALL / G;
  const d = t <= tc ? 0.5 * G * t * t : 0.5 * G * tc * tc + PHYSICS.MAX_FALL * (t - tc);
  return Math.max(0, d * SAFETY.margin);
}

/** Spacing tối thiểu theo tốc độ ngang → luôn có ≥ minTimeBetween giây giữa 2 ống. */
export function minSpacing(speed: number): number {
  return speed * SAFETY.minTimeBetween + OBSTACLE.WIDTH;
}

/** Tổng thời gian ống fakeout cần trước khi chạm chim: cảnh báo + dịch + phản ứng. */
export function fakeoutLeadTime(): number {
  const f = OBSTACLE.fakeout;
  return f.warnTime + f.moveTime + f.reactTime;
}

/** Khoảng tâm khe có thể có của một ống (ống di chuyển có biên độ). */
export interface Envelope {
  lo: number;
  hi: number;
}

/**
 * Vùng tâm khe kế tiếp đi tới được từ MỌI điểm trong envelope trước, sau dt giây.
 * nextAmp: biên độ của ống kế tiếp (ống di chuyển) — tính trường hợp xấu nhất.
 */
export function reachableBand(prev: Envelope, dt: number, nextAmp = 0): [number, number] {
  return [prev.hi - maxRise(dt) + nextAmp, prev.lo + maxDrop(dt) - nextAmp];
}

/** Vùng y mà chim có thể đứng ở đó và vẫn tới kịp envelope sau dt giây. */
export function canReachFrom(target: Envelope, dt: number, slack = 0): [number, number] {
  return [target.hi - maxDrop(dt) - slack, target.lo + maxRise(dt) + slack];
}
