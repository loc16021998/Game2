import { levelInfo, runXp, type LevelInfo } from '../data/levels';
import type { DeathRecord } from '../game/death';
import { storage } from '../utils/storage';

/** Phase 8: tổng XP tích lũy — localStorage['flapRoast.progress'] = { xp } */
export const PROGRESS_KEY = 'flapRoast.progress';

let xpCache: number | null = null;

export function totalXp(): number {
  if (xpCache === null) {
    const raw = storage.getJSON<{ xp?: number }>(PROGRESS_KEY);
    xpCache = Math.max(0, Math.floor(Number(raw?.xp) || 0));
  }
  return xpCache;
}

export const currentLevel = (): number => levelInfo(totalXp()).level;
export const currentLevelInfo = (): LevelInfo => levelInfo(totalXp());

export interface XpGain {
  before: LevelInfo;
  after: LevelInfo;
  gained: number;
  /** các cấp vừa đạt (vd. [4, 5] nếu nhảy 2 cấp) */
  levelUps: number[];
}

export function addXp(amount: number): XpGain {
  const before = levelInfo(totalXp());
  xpCache = totalXp() + Math.max(0, Math.floor(amount));
  storage.setJSON(PROGRESS_KEY, { xp: xpCache });
  const after = levelInfo(xpCache);
  const levelUps: number[] = [];
  for (let l = before.level + 1; l <= after.level; l++) levelUps.push(l);
  return { before, after, gained: Math.floor(amount), levelUps };
}

export const xpForRun = (r: DeathRecord): number => runXp(r);

/** Tab khác vừa đổi XP → bỏ bộ nhớ đệm, lần đọc sau lấy từ localStorage. */
export function forgetXpCache(): void {
  xpCache = null;
}

export function resetProgress(): void {
  storage.remove(PROGRESS_KEY);
  xpCache = null;
}
