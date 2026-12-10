import type { DeathContext } from '../game/death';
import { storage } from '../utils/storage';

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
  const h = storage.getJSON<Partial<History>>(KEY);
  return { top: Array.isArray(h?.top) ? h.top : [], daily: h?.daily && typeof h.daily === 'object' ? h.daily : {} };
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
