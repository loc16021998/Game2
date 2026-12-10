import { VOICE_PACKS, voicePackById, type VoicePack } from '../data/voicePacks';
import { storage } from '../utils/storage';

/**
 * Phần thưởng câu thoại: đếm số ngày làm xong cả 3 nhiệm vụ → mở bộ câu thoại.
 * localStorage['flapRoast.voice'] = { fullDays, lastFullDate, off }
 */
export const VOICE_KEY = 'flapRoast.voice';

export interface VoiceState {
  /** số ngày (khác nhau) đã xong cả 3 nhiệm vụ */
  fullDays: number;
  /** ngày gần nhất được tính (chống đếm 2 lần trong 1 ngày) */
  lastFullDate: string | null;
  /** id các bộ đã mở nhưng người chơi tắt */
  off: string[];
}

const fresh = (): VoiceState => ({ fullDays: 0, lastFullDate: null, off: [] });

export function loadVoice(): VoiceState {
  const raw = storage.getJSON<Partial<VoiceState>>(VOICE_KEY);
  if (!raw || typeof raw !== 'object') return fresh();
  const n = raw.fullDays;
  return {
    fullDays: typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.min(100000, Math.floor(n)) : 0,
    lastFullDate: typeof raw.lastFullDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastFullDate) ? raw.lastFullDate : null,
    off: Array.isArray(raw.off) ? [...new Set(raw.off.filter((id): id is string => typeof id === 'string' && !!voicePackById(id)))] : [],
  };
}

export function saveVoice(st: VoiceState): void {
  storage.setJSON(VOICE_KEY, st);
}

export const isPackUnlocked = (st: VoiceState, p: VoicePack): boolean => st.fullDays >= p.need;

export interface FullDayResult {
  state: VoiceState;
  /** bộ vừa mở nhờ ngày này */
  unlocked: VoicePack[];
}

/** Ghi nhận 1 ngày xong cả 3 nhiệm vụ (gọi nhiều lần trong cùng ngày chỉ tính 1). */
export function recordFullDay(st: VoiceState, date: string): FullDayResult {
  if (st.lastFullDate === date) return { state: st, unlocked: [] };
  const next: VoiceState = { ...st, fullDays: st.fullDays + 1, lastFullDate: date };
  const unlocked = VOICE_PACKS.filter((p) => !isPackUnlocked(st, p) && isPackUnlocked(next, p));
  return { state: next, unlocked };
}

/** Bật / tắt 1 bộ đã mở. Bộ chưa mở → giữ nguyên. */
export function togglePack(st: VoiceState, id: string): VoiceState {
  const p = voicePackById(id);
  if (!p || !isPackUnlocked(st, p)) return st;
  const off = st.off.includes(id) ? st.off.filter((x) => x !== id) : [...st.off, id];
  return { ...st, off };
}

/** Các bộ đang dùng (đã mở và không bị tắt). */
export const activePacks = (st: VoiceState): VoicePack[] => VOICE_PACKS.filter((p) => isPackUnlocked(st, p) && !st.off.includes(p.id));

/** Bộ tiếp theo chưa mở (để hiện "còn N ngày"). */
export const nextPack = (st: VoiceState): VoicePack | null => VOICE_PACKS.find((p) => !isPackUnlocked(st, p)) ?? null;
