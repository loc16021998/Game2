import { ACHIEVEMENTS, RANKS, rankFor, type Achievement, type RankTier, type StatsView } from '../data/badges';
import { STORAGE_KEYS } from '../game/config';
import type { DeathRecord } from '../game/death';
import { storage } from '../utils/storage';
import { resetProgress } from './progress';
import { MISSIONS_KEY } from './missions';
import { CHALLENGE_KEY } from './challenge';

/** Thống kê lưu trong localStorage['flapRoast.stats']. */
export interface PlayerStats extends StatsView {
  unlockedBadges: string[];
}

export interface RunResult {
  stats: PlayerStats;
  isNewBest: boolean;
  isNewBestCombo: boolean;
  /** Danh hiệu / huy hiệu mở khóa LẦN ĐẦU ở ván này. */
  newRanks: RankTier[];
  newAchievements: Achievement[];
  counted: boolean;
}

const empty = (): PlayerStats => ({
  bestScore: 0,
  totalRuns: 0,
  bestCombo: 0,
  totalPickups: 0,
  deaths: {},
  unlockedBadges: [],
});

export function loadStats(): PlayerStats {
  const raw = storage.getJSON<Partial<PlayerStats>>(STORAGE_KEYS.STATS);
  const s: PlayerStats = { ...empty(), ...(raw ?? {}) };
  if (!Array.isArray(s.unlockedBadges)) s.unlockedBadges = [];
  if (typeof s.deaths !== 'object' || !s.deaths) s.deaths = {};
  if (!raw) {
    // migrate Best của Phase 1–2
    s.bestScore = Math.max(s.bestScore, storage.getNumber(STORAGE_KEYS.BEST, 0));
    for (const t of RANKS) if (s.bestScore >= t.min) s.unlockedBadges.push(t.id);
    // ván cũ không lưu "đã chơi" → không mở huy hiệu thành tích hồi tố
    if (s.bestScore > 0) saveStats(s);
  }
  return s;
}

export function saveStats(s: PlayerStats): void {
  storage.setJSON(STORAGE_KEYS.STATS, s);
}

export function resetStats(): void {
  storage.remove(STORAGE_KEYS.STATS);
  storage.remove(STORAGE_KEYS.BEST);
  storage.remove(STORAGE_KEYS.RECENT_LINES);
  storage.remove(STORAGE_KEYS.LAST_DEATH);
  storage.remove(STORAGE_KEYS.DAILY);
  storage.remove(STORAGE_KEYS.SKIN);
  storage.remove(STORAGE_KEYS.HINTS);
  storage.remove(STORAGE_KEYS.MODE);
  storage.remove(STORAGE_KEYS.GHOST);
  storage.remove(STORAGE_KEYS.SETTINGS);
  for (const k of ['flapRoast.history', 'flapRoast.lbOutbox', 'flapRoast.lbConfirmed', 'flapRoast.profile', 'flapRoast.practice', 'flapRoast.wallet', 'flapRoast.runlog', 'flapRoast.campaign', 'flapRoast.voice', MISSIONS_KEY, CHALLENGE_KEY]) storage.remove(k);
  resetProgress();
}

/**
 * Cập nhật thống kê sau một ván.
 * `counted = false` (ván debug gian lận): không ghi gì, chỉ tính danh hiệu để hiển thị.
 */
export function recordRun(prev: PlayerStats, run: DeathRecord, counted: boolean): RunResult {
  if (!counted) {
    return { stats: prev, isNewBest: false, isNewBestCombo: false, newRanks: [], newAchievements: [], counted };
  }
  const s: PlayerStats = {
    ...prev,
    deaths: { ...prev.deaths },
    unlockedBadges: [...prev.unlockedBadges],
  };
  const isNewBest = run.score > s.bestScore;
  const isNewBestCombo = run.maxCombo > s.bestCombo;
  s.totalRuns += 1;
  s.bestScore = Math.max(s.bestScore, run.score);
  s.bestCombo = Math.max(s.bestCombo, run.maxCombo);
  s.totalPickups += run.pickups;
  s.deaths[run.context] = (s.deaths[run.context] ?? 0) + 1;

  const has = new Set(s.unlockedBadges);
  const newRanks = RANKS.filter((t) => run.score >= t.min && !has.has(t.id));
  const newAchievements = ACHIEVEMENTS.filter((a) => !has.has(a.id) && a.check(run, s));
  for (const b of [...newRanks, ...newAchievements]) s.unlockedBadges.push(b.id);

  saveStats(s);
  storage.set(STORAGE_KEYS.BEST, s.bestScore); // giữ tương thích key cũ
  return { stats: s, isNewBest, isNewBestCombo, newRanks, newAchievements, counted };
}

/** Danh hiệu cao nhất từng đạt (theo bestScore). */
export const topRank = (s: PlayerStats): RankTier => rankFor(s.bestScore);
