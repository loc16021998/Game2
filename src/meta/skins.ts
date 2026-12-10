import { SKINS, skinById, type Skin } from '../data/skins';
import { STORAGE_KEYS } from '../game/config';
import { storage } from '../utils/storage';
import type { DailyState } from './daily';
import type { PlayerStats } from './stats';
import { currentLevel } from './progress';
import { loadWallet, owns } from './wallet';
import { itemId } from '../data/shop';

export function isSkinUnlocked(skin: Skin, stats: PlayerStats, daily: DailyState): boolean {
  const u = skin.unlock;
  if (u === 'free') return true;
  if ('badge' in u) return stats.unlockedBadges.includes(u.badge);
  if ('dailyStreak' in u) return daily.bestStreak >= u.dailyStreak;
  if ('level' in u) return currentLevel() >= u.level;
  if ('shop' in u) return owns(loadWallet(), itemId('skin', skin.id));
  return daily.totalDays >= u.dailyPlays;
}

export const unlockedSkins = (stats: PlayerStats, daily: DailyState): Skin[] => SKINS.filter((s) => isSkinUnlocked(s, stats, daily));

/** Skin đang mặc; nếu đã bị khóa lại (xoá dữ liệu) → về mặc định. */
export function equippedSkin(stats: PlayerStats, daily: DailyState): Skin {
  const s = skinById(storage.getJSON<string>(STORAGE_KEYS.SKIN));
  return isSkinUnlocked(s, stats, daily) ? s : skinById(null);
}

export function equipSkin(id: string): void {
  storage.setJSON(STORAGE_KEYS.SKIN, id);
}
