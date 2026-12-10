/**
 * CẤP ĐỘ (XP) — chỉ là dữ liệu.
 *  - XP mỗi ván: XP_RUN.base + số ống + số vật phẩm (+ thưởng Thử thách ngày)
 *  - XP cần để lên cấp L → L+1: XP_CURVE.first + XP_CURVE.step × (L − 1)
 *  - Phần thưởng theo cấp: skin trong data/skins.ts có unlock { level: N }
 */
import type { DeathRecord } from '../game/death';

export const XP_RUN = {
  base: 2,
  perPipe: 1,
  perPickup: 1,
  dailyBonus: 3,
} as const;

export const XP_CURVE = {
  first: 40,
  step: 20,
  maxLevel: 99,
} as const;

export const runXp = (r: DeathRecord): number =>
  XP_RUN.base + r.pipes * XP_RUN.perPipe + r.pickups * XP_RUN.perPickup + (r.mode === 'daily' ? XP_RUN.dailyBonus : 0);

export const xpToNext = (level: number): number => XP_CURVE.first + XP_CURVE.step * (level - 1);

export interface LevelInfo {
  level: number;
  /** XP đã có trong cấp hiện tại */
  into: number;
  /** XP cần cho cả cấp hiện tại */
  need: number;
}

export function levelInfo(totalXp: number): LevelInfo {
  let level = 1;
  let rest = Math.max(0, Math.floor(totalXp));
  while (level < XP_CURVE.maxLevel && rest >= xpToNext(level)) {
    rest -= xpToNext(level);
    level++;
  }
  return { level, into: rest, need: xpToNext(level) };
}
