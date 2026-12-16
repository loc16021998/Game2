import { ALBUM_COINS, CHAPTERS, LINE_INDEX, RARE_LINES, RENAMED_LINES, TOTAL_LINES, lineId, type Chapter } from '../data/album';
import { STORAGE_KEYS } from '../game/config';
import { storage } from '../utils/storage';
import { isObj, strList } from '../utils/validate';

/** Phase 17 — tiến độ Sổ tay cà khịa (localStorage['flapRoast.album']). */
export const ALBUM_KEY = 'flapRoast.album';
const MAX_IDS = 2000;

export interface AlbumState {
  /** id các câu đã sưu tầm (thứ tự gặp) */
  seen: string[];
  /** id câu yêu thích (mới nhất trước) */
  fav: string[];
  /** id chương đã nhận thưởng (+ 'all' khi đủ cả sổ) */
  claimed: string[];
}

const known = (ids: string[]) => [...new Set(ids.map((id) => (Object.prototype.hasOwnProperty.call(RENAMED_LINES, id) ? RENAMED_LINES[id] : id)))].filter((id) => LINE_INDEX.has(id));

export function loadAlbum(): AlbumState {
  const raw = storage.getJSON<unknown>(ALBUM_KEY);
  if (!isObj(raw)) return seedFromRecent();
  return {
    seen: known(strList(raw.seen, 12)).slice(0, MAX_IDS),
    fav: known(strList(raw.fav, 12)).slice(0, MAX_IDS),
    claimed: strList(raw.claimed, 40).filter((id) => id === 'all' || CHAPTERS.some((c) => c.id === id)),
  };
}

/** Lần đầu có sổ tay: nhận luôn các câu gần đây người chơi đã gặp (không phát thưởng). */
function seedFromRecent(): AlbumState {
  const recent = strList(storage.getJSON<unknown>(STORAGE_KEYS.RECENT_LINES), 1000);
  return { seen: known([...new Set(recent.map(lineId))]), fav: [], claimed: [] };
}

export function saveAlbum(st: AlbumState): void {
  storage.setJSON(ALBUM_KEY, st);
}

export const hasLine = (st: AlbumState, raw: string): boolean => st.seen.includes(lineId(raw));
export const isFav = (st: AlbumState, raw: string): boolean => st.fav.includes(lineId(raw));

export function chapterProgress(st: AlbumState, c: Chapter): { got: number; total: number } {
  const seen = new Set(st.seen);
  return { got: c.lines.reduce((n, raw) => n + (seen.has(lineId(raw)) ? 1 : 0), 0), total: c.lines.length };
}

export const totalSeen = (st: AlbumState): number => st.seen.length;

export interface CollectResult {
  state: AlbumState;
  /** câu này lần đầu vào sổ */
  isNew: boolean;
  chapter: Chapter | null;
  /** chương vừa đủ câu (thưởng xu) */
  completed: Chapter | null;
  /** vừa đủ cả sổ */
  allNow: boolean;
  coins: number;
}

/** Ghi câu vừa hiện vào sổ. Câu ngoài sổ (vd. đã bị sửa nội dung) → bỏ qua. */
export function collectLine(st: AlbumState, raw: string): CollectResult {
  const id = lineId(raw);
  const entry = LINE_INDEX.get(id);
  const none: CollectResult = { state: st, isNew: false, chapter: entry?.chapter ?? null, completed: null, allNow: false, coins: 0 };
  if (!entry || st.seen.includes(id)) return none;
  let state: AlbumState = { ...st, seen: [...st.seen, id].slice(-MAX_IDS) };
  let coins = 0;
  let completed: Chapter | null = null;
  let allNow = false;
  const p = chapterProgress(state, entry.chapter);
  if (p.got >= p.total && !state.claimed.includes(entry.chapter.id)) {
    completed = entry.chapter;
    coins += entry.chapter.coins;
    state = { ...state, claimed: [...state.claimed, entry.chapter.id] };
  }
  if (state.seen.length >= TOTAL_LINES && !state.claimed.includes('all')) {
    allNow = true;
    coins += ALBUM_COINS.all;
    state = { ...state, claimed: [...state.claimed, 'all'] };
  }
  return { state, isNew: true, chapter: entry.chapter, completed, allNow, coins };
}

export function toggleFav(st: AlbumState, raw: string): AlbumState {
  const id = lineId(raw);
  if (!LINE_INDEX.has(id)) return st;
  return { ...st, fav: st.fav.includes(id) ? st.fav.filter((x) => x !== id) : [id, ...st.fav] };
}

/** Câu hiếm chưa sưu tầm (hết thì trả cả bộ để vẫn có câu hiếm hiện ra). */
export function rarePool(st: AlbumState): readonly string[] {
  const left = RARE_LINES.filter((raw) => !hasLine(st, raw));
  return left.length ? left : RARE_LINES;
}
