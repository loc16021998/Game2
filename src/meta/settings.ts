import { STORAGE_KEYS } from '../game/config';
import { storage } from '../utils/storage';

export type MotionPref = 'auto' | 'reduce' | 'full';

/** Cài đặt người chơi — lưu localStorage['flapRoast.settings']. (Tắt tiếng vẫn dùng key cũ flapRoast.muted.) */
export interface Settings {
  volume: number; // 0..1
  /** Phase 9: âm lượng nhạc nền 0..1 (0 = tắt nhạc) */
  music: number;
  haptics: boolean;
  motion: MotionPref;
  ghost: boolean;
  /** Phase 11: tương phản cao */
  clear: boolean;
  /** v1.7: gửi thống kê ẩn danh (online/metrics.ts) */
  stats: boolean;
}

export const DEFAULT_SETTINGS: Settings = { volume: 0.8, music: 0.6, haptics: true, motion: 'auto', ghost: true, clear: false, stats: true };

export function loadSettings(): Settings {
  const raw = storage.getJSON<Partial<Settings>>(STORAGE_KEYS.SETTINGS) ?? {};
  const s = { ...DEFAULT_SETTINGS, ...raw };
  s.volume = Math.max(0, Math.min(1, Number(s.volume) || 0));
  s.music = Math.max(0, Math.min(1, Number.isFinite(Number(s.music)) ? Number(s.music) : DEFAULT_SETTINGS.music));
  if (!['auto', 'reduce', 'full'].includes(s.motion)) s.motion = 'auto';
  s.clear = s.clear === true;
  s.stats = s.stats !== false;
  return s;
}

export function saveSettings(s: Settings): void {
  storage.setJSON(STORAGE_KEYS.SETTINGS, s);
}
