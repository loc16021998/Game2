import { GREED_LINES, LINES, SITUATION_LINES, TRAP_LINES, type LinePool } from '../data/excuses';
import { STORAGE_KEYS } from '../game/config';
import type { DeathRecord } from '../game/death';
import { storage } from '../utils/storage';
import { strList } from '../utils/validate';

/**
 * Context-Aware Excuse / Roast Generator.
 *  - Chọn kho câu theo ngữ cảnh thua (6 kiểu, xem DeathContext) + chi tiết (loại bẫy, kiểu tham).
 *  - Chống lặp: nhớ RECENT_SIZE câu gần nhất (lưu localStorage, giữ qua reload),
 *    luôn ưu tiên câu chưa xuất hiện; nếu hết câu mới thì lấy câu "cũ nhất".
 */
export const RECENT_SIZE = 10;
/** Xác suất dùng câu theo tình huống điểm (0đ / gần Best / điểm cao) thay vì câu theo kiểu thua. */
const SITUATION_CHANCE = 0.2;

export interface RoastInput {
  record: DeathRecord;
  best: number;
  isNewBest: boolean;
  rankName: string;
}

export interface Roast {
  kind: 'roast' | 'excuse';
  text: string;
  /** câu gốc (chưa thay placeholder) — dùng làm khóa chống lặp */
  key: string;
  /** nhãn riêng (câu từ bộ câu thoại thưởng) — không có thì dùng nhãn theo kind */
  tag?: string;
}

let recent: string[] = strList(storage.getJSON<unknown>(STORAGE_KEYS.RECENT_LINES), 1000);

export function recentLines(): readonly string[] {
  return recent;
}

export function clearRecentLines(): void {
  recent = [];
  storage.remove(STORAGE_KEYS.RECENT_LINES);
}

function remember(key: string): void {
  recent = [key, ...recent.filter((k) => k !== key)].slice(0, RECENT_SIZE);
  storage.setJSON(STORAGE_KEYS.RECENT_LINES, recent);
}

/**
 * Bốc 1 câu: ưu tiên câu không nằm trong `recent` của pool chính; pool chính hết câu mới
 * thì mượn pool dự phòng (cùng ngữ cảnh, kiểu còn lại); vẫn hết thì lấy câu ít gần đây nhất.
 */
function pickFresh(pool: readonly string[], backup: readonly string[]): string {
  const rnd = (a: string[]) => a[(Math.random() * a.length) | 0];
  for (const p of [pool, backup]) {
    const fresh = [...new Set(p)].filter((t) => !recent.includes(t));
    if (fresh.length) return rnd(fresh);
  }
  const all = [...new Set([...pool, ...backup])];
  return all.reduce((a, b) => (recent.indexOf(a) > recent.indexOf(b) ? a : b));
}

function contextPool(r: DeathRecord, kind: Roast['kind']): string[] {
  const take = (p: LinePool | undefined) => (p ? [...p[kind]] : []);
  const pool = take(LINES[r.context]);
  if (r.context === 'greedy_fail' && r.greed) pool.push(...take(GREED_LINES[r.greed]));
  if (r.cause === 'hit_trap' && kind === 'roast') {
    const key = r.obstacleKind === 'decoy_bait' ? 'decoy_bait' : r.fakeoutVariant;
    if (key) pool.push(...(TRAP_LINES[key] ?? []));
  }
  return pool;
}

export function generateRoast({ record: r, best, isNewBest, rankName }: RoastInput): Roast {
  const kind: Roast['kind'] = !isNewBest && Math.random() < 0.35 ? 'excuse' : 'roast';

  // Câu theo tình huống điểm chỉ thỉnh thoảng xuất hiện — ngữ cảnh thua luôn là chính
  const situation: string[] = [];
  if (kind === 'roast') {
    if (r.score === 0) situation.push(...SITUATION_LINES.zero);
    else if (r.score >= 20) situation.push(...SITUATION_LINES.high);
    if (!isNewBest && best > r.score && best - r.score <= 5 && r.score > 0) situation.push(...SITUATION_LINES.nearBest);
  }

  let pool: string[];
  if (kind === 'roast' && isNewBest && r.score > 0 && Math.random() < 0.7) pool = [...SITUATION_LINES.newBest];
  else if (situation.length && Math.random() < SITUATION_CHANCE) pool = situation;
  else pool = contextPool(r, kind);

  const raw = pickFresh(pool, [...contextPool(r, 'roast'), ...contextPool(r, 'excuse')]);
  remember(raw);
  // câu có thể được mượn từ pool kiểu còn lại → nhãn theo câu thực tế
  const finalKind: Roast['kind'] = contextPool(r, 'excuse').includes(raw) ? 'excuse' : 'roast';

  return { kind: finalKind, text: fill(raw, r, best, rankName), key: raw };
}

function fill(raw: string, r: DeathRecord, best: number, rankName: string): string {
  return raw
    .replaceAll('{score}', String(r.score))
    .replaceAll('{best}', String(best))
    .replaceAll('{pickups}', String(r.pickups))
    .replaceAll('{combo}', String(Math.max(2, r.maxCombo)))
    .replaceAll('{rank}', rankName)
    .replaceAll('{gap}', String(Math.max(0, best - r.score)));
}

/** Câu từ bộ câu thoại thưởng (dùng chung cơ chế chống lặp với kho chính). */
export function packRoast({ record: r, best, rankName }: RoastInput, lines: readonly string[], tag: string): Roast {
  const raw = pickFresh(lines, []);
  remember(raw);
  return { kind: 'roast', text: fill(raw, r, best, rankName), key: raw, tag };
}
