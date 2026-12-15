import { STORAGE_KEYS } from '../game/config';
import { storage } from '../utils/storage';
import { count, isDateKey, isObj } from '../utils/validate';

/**
 * Thử thách ngày: mọi người chơi cùng một "bộ đề" (seed theo ngày, giờ máy người chơi).
 * Lưu: best hôm nay, số lượt, chuỗi ngày liên tiếp có chơi.
 */
export interface DailyState {
  date: string; // YYYY-MM-DD của best/attempts hiện tại
  best: number;
  attempts: number;
  streak: number; // số ngày liên tiếp (tính tới lastDate)
  bestStreak: number;
  lastDate: string | null; // ngày gần nhất có chơi
  totalDays: number;
}

/** debug: giả lập "hôm nay" (?day=2026-12-10) để test chuỗi ngày */
let todayOverride: string | null = null;
export function setTodayOverride(key: string | null): void {
  todayOverride = key && /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}
const now = (): Date => (todayOverride ? new Date(`${todayOverride}T12:00:00`) : new Date());

const pad = (n: number) => String(n).padStart(2, '0');
export const dateKey = (d = now()): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Ngày liền trước `day` (tính từ giữa trưa → không lệch ở vùng có đổi giờ mùa). */
const dayBefore = (day: string): string => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return dateKey(d);
};
/** "09/12" */
export const dateLabel = (key = dateKey()): string => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

/** FNV-1a 32-bit — seed ổn định cho một chuỗi. */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export const dailySeed = (key = dateKey()): number => hashSeed(`flap-roast:${key}`);

export function loadDaily(): DailyState {
  const stored = storage.getJSON<unknown>(STORAGE_KEYS.DAILY);
  const raw = isObj(stored) ? stored : {};
  const s: DailyState = {
    date: isDateKey(raw.date) ? raw.date : dateKey(),
    best: count(raw.best, 0, 1e5),
    attempts: count(raw.attempts),
    streak: count(raw.streak),
    bestStreak: count(raw.bestStreak),
    lastDate: isDateKey(raw.lastDate) ? raw.lastDate : null,
    totalDays: count(raw.totalDays),
  };
  const today = dateKey();
  if (s.date !== today) {
    s.date = today;
    s.best = 0;
    s.attempts = 0;
  }
  return s;
}

/** Chuỗi còn sống? (chơi hôm nay hoặc hôm qua) */
export function liveStreak(s: DailyState): number {
  return s.lastDate === dateKey() || s.lastDate === dayBefore(dateKey()) ? s.streak : 0;
}

export interface DailyResult {
  state: DailyState;
  isNewDailyBest: boolean;
  /** lần đầu chơi hôm nay → chuỗi vừa tăng */
  streakUp: boolean;
}

/** `day` = ngày của BỘ ĐỀ vừa chơi: ván vắt qua nửa đêm vẫn tính cho ngày bắt đầu. */
export function recordDaily(prev: DailyState, score: number, day = dateKey()): DailyResult {
  const today = day;
  const s: DailyState = prev.date === today ? { ...prev } : { ...prev, date: today, best: 0, attempts: 0 };
  const isNewDailyBest = score > s.best;
  const streakUp = s.lastDate !== today;
  if (streakUp) {
    s.streak = s.lastDate === dayBefore(today) ? s.streak + 1 : 1;
    s.bestStreak = Math.max(s.bestStreak, s.streak);
    s.totalDays += 1;
    s.lastDate = today;
  }
  s.attempts += 1;
  s.best = Math.max(s.best, score);
  storage.setJSON(STORAGE_KEYS.DAILY, s);
  return { state: s, isNewDailyBest, streakUp };
}
