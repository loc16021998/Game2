import type { DeathContext, DeathRecord } from '../game/death';
import { DEATH_CONTEXTS } from '../game/death';
import { storage } from '../utils/storage';

/**
 * Phase 15: nhật ký ván (chỉ ván được tính) để phân tích lối chơi.
 * Gọn: ~60 byte / ván, giữ 200 ván gần nhất.
 */
export const RUNLOG_KEY = 'flapRoast.runlog';
export const RUNLOG_MAX = 200;

export interface RunEntry {
  /** thời điểm (ms) */
  at: number;
  /** điểm */
  s: number;
  /** số ống */
  p: number;
  /** ngữ cảnh thua (6 kiểu) */
  c: DeathContext;
  /** id stage lúc thua */
  st: string;
  /** chế độ */
  m: 'normal' | 'daily' | 'challenge' | 'quest';
  /** thời gian bay (ms) */
  d: number;
  /** vật phẩm */
  k: number;
}

const MODES = ['normal', 'daily', 'challenge', 'quest'] as const;
const num = (v: unknown, max = 1e9): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null);

function clean(raw: unknown): RunEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const at = num(r.at, 1e14);
  const s = num(r.s, 1e5);
  const p = num(r.p, 1e5);
  const d = num(r.d, 1e8);
  const k = num(r.k, 1e5);
  if (at === null || s === null || p === null || d === null || k === null) return null;
  if (!DEATH_CONTEXTS.includes(r.c as DeathContext)) return null;
  if (typeof r.st !== 'string' || r.st.length > 24) return null;
  if (!MODES.includes(r.m as (typeof MODES)[number])) return null;
  return { at, s, p, c: r.c as DeathContext, st: r.st, m: r.m as RunEntry['m'], d, k };
}

export function loadRunLog(): RunEntry[] {
  const raw = storage.getJSON<unknown>(RUNLOG_KEY);
  if (!Array.isArray(raw)) return [];
  return raw.map(clean).filter((x): x is RunEntry => x !== null).slice(-RUNLOG_MAX);
}

export function entryOf(rec: DeathRecord): RunEntry {
  return { at: rec.at, s: rec.score, p: rec.pipes, c: rec.context, st: rec.stage, m: rec.mode, d: rec.durationMs, k: rec.pickups };
}

/** Thêm 1 ván (đã được tính) vào nhật ký. */
export function appendRun(rec: DeathRecord): RunEntry[] {
  const log = [...loadRunLog(), entryOf(rec)].slice(-RUNLOG_MAX);
  storage.setJSON(RUNLOG_KEY, log);
  return log;
}
