import { ALL_DONE_XP, MISSION_XP, MISSIONS, missionById, type MissionDef, type MissionTier } from '../data/missions';
import type { DeathRecord } from '../game/death';
import { createRng } from '../utils/rng';
import { storage } from '../utils/storage';
import { count, isObj } from '../utils/validate';
import { dateKey, hashSeed } from './daily';

/**
 * Phase 8: 3 nhiệm vụ mỗi ngày (dễ / vừa / khó), chọn theo seed ngày → mọi người cùng bộ.
 * localStorage['flapRoast.missions'] = { date, ids, prog, done, rerolled, allDone }
 */
export const MISSIONS_KEY = 'flapRoast.missions';
const TIERS: readonly MissionTier[] = ['easy', 'medium', 'hard'];

export interface MissionState {
  date: string;
  ids: string[];
  prog: number[];
  done: boolean[];
  /** đã dùng lượt đổi nhiệm vụ hôm nay */
  rerolled: boolean;
  /** đã nhận thưởng xong cả 3 */
  allDone: boolean;
}

export interface MissionSlot {
  def: MissionDef;
  prog: number;
  done: boolean;
  xp: number;
}

function pickForDay(date: string): string[] {
  const rng = createRng(hashSeed(`flap-roast:missions:${date}`));
  return TIERS.map((t) => {
    const pool = MISSIONS.filter((m) => m.tier === t);
    return pool[Math.floor(rng() * pool.length)].id;
  });
}

const fresh = (date: string): MissionState => ({
  date,
  ids: pickForDay(date),
  prog: [0, 0, 0],
  done: [false, false, false],
  rerolled: false,
  allDone: false,
});

export function loadMissions(): MissionState {
  const today = dateKey();
  const raw = storage.getJSON<unknown>(MISSIONS_KEY);
  const ids = isObj(raw) && Array.isArray(raw.ids) ? raw.ids : null;
  if (!isObj(raw) || raw.date !== today || !ids || ids.length !== 3 || ids.some((id) => typeof id !== 'string' || !missionById(id))) {
    const f = fresh(today);
    storage.setJSON(MISSIONS_KEY, f);
    return f;
  }
  // tiến độ hỏng / thiếu → về 0 thay vì làm văng lỗi lúc cộng tiến độ
  const arr = (v: unknown) => (Array.isArray(v) && v.length === 3 ? v : [0, 0, 0]);
  return {
    date: today,
    ids: ids as string[],
    prog: arr(raw.prog).map((n) => count(n)),
    done: arr(raw.done).map((d) => d === true),
    rerolled: raw.rerolled === true,
    allDone: raw.allDone === true,
  };
}

const save = (s: MissionState) => storage.setJSON(MISSIONS_KEY, s);

export const slots = (s: MissionState): MissionSlot[] =>
  s.ids.map((id, i) => {
    const def = missionById(id)!;
    return { def, prog: Math.min(s.prog[i], def.target), done: s.done[i], xp: MISSION_XP[def.tier] };
  });

export const doneCount = (s: MissionState): number => s.done.filter(Boolean).length;

export interface MissionResult {
  state: MissionState;
  /** nhiệm vụ vừa hoàn thành ở ván này */
  completed: MissionSlot[];
  /** vừa xong cả 3 → nhận ALL_DONE_XP */
  allDoneNow: boolean;
  xp: number;
}

/** Cập nhật tiến độ sau 1 ván (ván hợp lệ, không gian lận). */
export function applyRun(run: DeathRecord): MissionResult {
  const s = loadMissions();
  const next: MissionState = { ...s, prog: [...s.prog], done: [...s.done] };
  const completed: MissionSlot[] = [];
  next.ids.forEach((id, i) => {
    if (next.done[i]) return;
    const def = missionById(id)!;
    const v = Math.max(0, def.value(run));
    next.prog[i] = def.mode === 'sum' ? next.prog[i] + v : Math.max(next.prog[i], v);
    if (next.prog[i] >= def.target) {
      next.done[i] = true;
      completed.push({ def, prog: def.target, done: true, xp: MISSION_XP[def.tier] });
    }
  });
  const allDoneNow = !next.allDone && next.done.every(Boolean);
  if (allDoneNow) next.allDone = true;
  save(next);
  const xp = completed.reduce((a, c) => a + c.xp, 0) + (allDoneNow ? ALL_DONE_XP : 0);
  return { state: next, completed, allDoneNow, xp };
}

/** Đổi 1 nhiệm vụ chưa xong sang nhiệm vụ khác cùng độ khó (1 lần / ngày). Trả về null nếu không được. */
export function rerollMission(index: number, rng: () => number = Math.random): MissionState | null {
  const s = loadMissions();
  if (s.rerolled || s.done[index]) return null;
  const def = missionById(s.ids[index])!;
  const pool = MISSIONS.filter((m) => m.tier === def.tier && !s.ids.includes(m.id));
  if (!pool.length) return null;
  const pick = pool[Math.floor(rng() * pool.length)];
  const next: MissionState = { ...s, ids: [...s.ids], prog: [...s.prog], rerolled: true };
  next.ids[index] = pick.id;
  next.prog[index] = 0;
  save(next);
  return next;
}

/** Thời gian (ms) tới khi đổi bộ nhiệm vụ (nửa đêm giờ máy). */
export function msUntilReset(now = new Date()): number {
  const t = new Date(now);
  t.setHours(24, 0, 0, 0);
  return t.getTime() - now.getTime();
}
