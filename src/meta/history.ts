import { DEATH_CONTEXTS, type DeathContext } from '../game/death';
import { storage } from '../utils/storage';
import { count, finiteNum, isDateKey, isObj } from '../utils/validate';

const KEY = 'flapRoast.history';

/** Kỷ lục trên máy: top 10 ván thường + best Thử thách từng ngày (14 ngày gần nhất). */
export interface RunEntry {
  score: number;
  context: DeathContext;
  at: number;
}
export interface History {
  top: RunEntry[];
  daily: Record<string, number>;
}

export function loadHistory(): History {
  const h = storage.getJSON<unknown>(KEY);
  if (!isObj(h)) return { top: [], daily: {} };
  const top: RunEntry[] = Array.isArray(h.top)
    ? h.top
        .filter((e): e is Record<string, unknown> => isObj(e) && finiteNum(e.score) && DEATH_CONTEXTS.includes(e.context as DeathContext))
        .map((e) => ({ score: count(e.score), context: e.context as DeathContext, at: count(e.at) }))
        .slice(0, 10)
    : [];
  const daily: Record<string, number> = {};
  if (isObj(h.daily)) for (const [d, v] of Object.entries(h.daily)) if (isDateKey(d) && finiteNum(v)) daily[d] = count(v);
  return { top, daily };
}

export function recordHistory(entry: RunEntry, dailyDay: string | null): History {
  const h = loadHistory();
  if (dailyDay) {
    h.daily[dailyDay] = Math.max(h.daily[dailyDay] ?? 0, entry.score);
    const days = Object.keys(h.daily).sort();
    for (const d of days.slice(0, Math.max(0, days.length - 14))) delete h.daily[d];
  } else if (entry.score > 0) {
    h.top = [...h.top, entry].sort((a, b) => b.score - a.score || a.at - b.at).slice(0, 10);
  }
  storage.setJSON(KEY, h);
  return h;
}
