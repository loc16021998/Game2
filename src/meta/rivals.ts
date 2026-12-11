import { storage } from '../utils/storage';
import { count, finiteNum, isObj, shortStr } from '../utils/validate';
import { CHALLENGE_KEY, type Challenge } from './challenge';
import { cleanTaunt } from './taunt';

/**
 * Phase 20 — SỔ ĐỐI THỦ: nhớ mọi thách đấu đã nhận (trước đây mở link mới là mất thách đấu cũ).
 * Mỗi mục = 1 link thách đấu (cùng khóa với Challenge.key), kèm tiến độ của mình.
 * Chỉ để chơi vui: link có thể bị sửa tay nên không dùng cho bảng xếp hạng / thưởng xu.
 */
export const RIVALS_KEY = 'flapRoast.rivals';
export const RIVALS_MAX = 30;

export interface Rival extends Challenge {
  /** lần đầu nhận / lần chơi gần nhất (ms) */
  firstAt: number;
  lastAt: number;
}

function cleanRival(raw: unknown): Rival | null {
  if (!isObj(raw) || !finiteNum(raw.seed) || !finiteNum(raw.target) || typeof raw.key !== 'string' || !raw.key || raw.key.length > 80) return null;
  const firstAt = count(raw.firstAt, 0, 1e14);
  return {
    seed: raw.seed >>> 0,
    diffBy: raw.diffBy === 'pipes' ? 'pipes' : 'score',
    target: count(raw.target, 0, 9999),
    name: shortStr(raw.name, 'Bạn bí ẩn', 16),
    skin: shortStr(raw.skin, 'classic', 20),
    taunt: cleanTaunt(raw.taunt),
    attempts: count(raw.attempts),
    best: count(raw.best, 0, 1e5),
    won: raw.won === true,
    key: raw.key,
    firstAt,
    lastAt: Math.max(firstAt, count(raw.lastAt, 0, 1e14)),
  };
}

const sortRecent = (list: Rival[]) => [...list].sort((a, b) => b.lastAt - a.lastAt || b.firstAt - a.firstAt);

/** Đọc sổ; lần đầu có tính năng thì nhận luôn thách đấu đang chơi. */
export function loadRivals(nowMs = Date.now()): Rival[] {
  const raw = storage.getJSON<unknown>(RIVALS_KEY);
  if (raw === null) {
    const cur = storage.getJSON<unknown>(CHALLENGE_KEY);
    const seed = cleanRival(isObj(cur) ? { ...cur, firstAt: nowMs, lastAt: nowMs } : null);
    const list = seed ? [seed] : [];
    storage.setJSON(RIVALS_KEY, list);
    return list;
  }
  if (!Array.isArray(raw)) return [];
  const list = raw.map(cleanRival).filter((r): r is Rival => r !== null);
  return sortRecent(list.filter((r, i) => list.findIndex((x) => x.key === r.key) === i)).slice(0, RIVALS_MAX);
}

/** Ghép trạng thái thách đấu mới nhất vào sổ (thuần — có test). */
export function upsertRival(list: readonly Rival[], c: Challenge, nowMs: number): Rival[] {
  const old = list.find((r) => r.key === c.key);
  const next: Rival = {
    ...c,
    // tiến độ chỉ tăng (mở lại link cũ không xoá kết quả đã có)
    attempts: Math.max(c.attempts, old?.attempts ?? 0),
    best: Math.max(c.best, old?.best ?? 0),
    won: c.won || !!old?.won,
    firstAt: old?.firstAt ?? nowMs,
    lastAt: nowMs,
  };
  return sortRecent([next, ...list.filter((r) => r.key !== c.key)]).slice(0, RIVALS_MAX);
}

export function syncRival(c: Challenge, nowMs = Date.now()): Rival[] {
  const list = upsertRival(loadRivals(nowMs), c, nowMs);
  storage.setJSON(RIVALS_KEY, list);
  return list;
}

export function removeRival(key: string): Rival[] {
  const list = loadRivals().filter((r) => r.key !== key);
  storage.setJSON(RIVALS_KEY, list);
  return list;
}

/** Chơi lại 1 thách đấu trong sổ: thành thách đấu hiện tại, giữ tiến độ. */
export function toChallenge(r: Rival): Challenge {
  const { firstAt: _f, lastAt: _l, ...c } = r;
  return c;
}

export interface RivalPerson {
  name: string;
  /** số link thách đấu từ người này */
  links: number;
  won: number;
  attempts: number;
  /** mục gần nhất */
  latest: Rival;
}

export interface RivalSummary {
  links: number;
  won: number;
  open: number;
  people: RivalPerson[];
}

/** Gom theo tên người gửi (thuần — có test). */
export function summarize(list: readonly Rival[]): RivalSummary {
  const map = new Map<string, RivalPerson>();
  for (const r of sortRecent([...list])) {
    const p = map.get(r.name);
    if (p) {
      p.links++;
      p.won += r.won ? 1 : 0;
      p.attempts += r.attempts;
    } else map.set(r.name, { name: r.name, links: 1, won: r.won ? 1 : 0, attempts: r.attempts, latest: r });
  }
  const won = list.filter((r) => r.won).length;
  return { links: list.length, won, open: list.length - won, people: [...map.values()] };
}
