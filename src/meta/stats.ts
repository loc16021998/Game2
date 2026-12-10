import { ACHIEVEMENTS, RANKS, rankFor, type Achievement, type RankTier, type StatsView } from '../data/badges';
import { STORAGE_KEYS } from '../game/config';
import { DEATH_CONTEXTS, type DeathRecord } from '../game/death';
import { KEY_PREFIX, storage } from '../utils/storage';
import { count, isObj, strList } from '../utils/validate';
import { resetProgress } from './progress';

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
  const stored = storage.getJSON<unknown>(STORAGE_KEYS.STATS);
  const raw = isObj(stored) ? stored : null;
  const s: PlayerStats = empty();
  if (raw) {
    // dữ liệu cũ / sửa tay / khôi phục từ mã sao lưu → chỉ nhận đúng kiểu
    s.bestScore = count(raw.bestScore, 0, 1e5);
    s.totalRuns = count(raw.totalRuns);
    s.bestCombo = count(raw.bestCombo, 0, 1e5);
    s.totalPickups = count(raw.totalPickups);
    s.unlockedBadges = strList(raw.unlockedBadges, 40);
    if (isObj(raw.deaths)) for (const c of DEATH_CONTEXTS) if (raw.deaths[c] !== undefined) s.deaths[c] = count(raw.deaths[c]);
  }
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

/** Giữ lại khi xoá dữ liệu: lựa chọn theo máy, không phải tiến độ chơi. */
const KEEP_ON_RESET: ReadonlySet<string> = new Set([STORAGE_KEYS.MUTED, 'flapRoast.installSnoozeUntil', 'flapRoast.eventSeen']);

export function resetStats(): void {
  // xoá theo tiền tố → khóa của tính năng mới tự được xoá, không phải nhớ thêm vào danh sách
  for (const k of storage.keys(KEY_PREFIX)) if (!KEEP_ON_RESET.has(k)) storage.remove(k);
  resetProgress(); // XP có bộ nhớ đệm trong module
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
