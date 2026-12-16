import type { DiffBy } from '../game/Game';
import { storage } from '../utils/storage';
import { gameUrl } from '../config/share';
import { count, finiteNum, isObj, shortStr } from '../utils/validate';
import { cleanTaunt } from './taunt';

/**
 * Phase 9 — Thách đấu bạn bè qua link.
 * Link: <game>/?vs=<seed base36>.<p|s>.<điểm>.<skin>&n=<tên>[&t=<lời thách>]
 *  - seed + cách tính độ khó → người nhận chơi CÙNG CHUỖI ỐNG (loại ống, biến thể, vị trí vật phẩm)
 *  - p = độ khó theo số ống (từ Thử thách ngày → thế giới giống hệt), s = theo điểm (như chế độ thường)
 * Chỉ để chơi vui với bạn bè: link có thể bị sửa tay, không dùng cho bảng xếp hạng.
 */
export interface Challenge {
  seed: number;
  diffBy: DiffBy;
  target: number;
  name: string;
  skin: string;
  /** Phase 19: lời thách tự viết của người gửi ('' = không có) */
  taunt: string;
  /** tiến độ của người nhận */
  attempts: number;
  best: number;
  won: boolean;
  /** khóa để nhận ra cùng 1 thách đấu khi mở lại link */
  key: string;
}

export const CHALLENGE_KEY = 'flapRoast.challenge';
const NAME_MAX = 16;

const keyOf = (seed: number, diffBy: DiffBy, target: number, name: string) => `${seed.toString(36)}.${diffBy[0]}.${target}.${name}`;

export function encodeChallenge(o: { seed: number; diffBy: DiffBy; score: number; skin: string; name: string; taunt?: string }): string {
  const base = gameUrl() ?? location.origin + location.pathname;
  const p = new URLSearchParams({ vs: `${(o.seed >>> 0).toString(36)}.${o.diffBy === 'pipes' ? 'p' : 's'}.${o.score}.${o.skin}`, n: o.name });
  const t = cleanTaunt(o.taunt);
  if (t) p.set('t', t);
  return `${base}${base.includes('?') ? '&' : '?'}${p.toString()}`;
}

/** Đọc thách đấu từ URL; null nếu không có / sai định dạng. */
export function parseChallenge(search: string): Challenge | null {
  const q = new URLSearchParams(search);
  const raw = q.get('vs');
  if (!raw) return null;
  const m = /^([0-9a-z]{1,7})\.([ps])\.(\d{1,4})\.([a-z0-9_-]{1,20})$/i.exec(raw);
  if (!m) return null;
  const seed = parseInt(m[1], 36) >>> 0;
  const diffBy: DiffBy = m[2] === 'p' ? 'pipes' : 'score';
  const target = Math.min(9999, parseInt(m[3], 10));
  // cắt trúng giữa emoji → bỏ nửa còn lại
  const name =
    (q.get('n') ?? '')
      .replace(/[\u0000-\u001f<>]/g, '')
      .trim()
      .slice(0, NAME_MAX)
      .replace(/[\ud800-\udbff]$/, '') || 'Bạn bí ẩn';
  return { seed, diffBy, target, name, skin: m[4], taunt: cleanTaunt(q.get('t')), attempts: 0, best: 0, won: false, key: keyOf(seed, diffBy, target, name) };
}

export function loadChallenge(): Challenge | null {
  const c = storage.getJSON<unknown>(CHALLENGE_KEY);
  if (!isObj(c) || !finiteNum(c.seed) || !finiteNum(c.target)) return null;
  const seed = c.seed >>> 0;
  const diffBy: DiffBy = c.diffBy === 'pipes' ? 'pipes' : 'score';
  const target = count(c.target, 0, 9999);
  const name = shortStr(c.name, 'Bạn bí ẩn', NAME_MAX);
  return {
    seed,
    diffBy,
    target,
    name,
    skin: shortStr(c.skin, 'classic', 20),
    taunt: cleanTaunt(c.taunt),
    attempts: count(c.attempts),
    best: count(c.best),
    won: c.won === true,
    key: shortStr(c.key, keyOf(seed, diffBy, target, name), 80),
  };
}

/** Mở link mới: nếu là cùng thách đấu đang chơi → giữ tiến độ (lời thách lấy theo link mới nhất). */
export function acceptChallenge(c: Challenge): Challenge {
  const cur = loadChallenge();
  const next = cur && cur.key === c.key ? { ...cur, taunt: c.taunt } : c;
  storage.setJSON(CHALLENGE_KEY, next);
  return next;
}

/** Phase 20: chơi lại 1 thách đấu từ Sổ đối thủ (giữ nguyên tiến độ đã có). */
export function activateChallenge(c: Challenge): Challenge {
  storage.setJSON(CHALLENGE_KEY, c);
  return c;
}

export interface ChallengeOutcome {
  state: Challenge;
  win: boolean;
  /** lần đầu thắng thách đấu này */
  firstWin: boolean;
  /** chênh lệch điểm (dương = hơn) */
  diff: number;
}

/** `playing` = thách đấu của ván vừa chơi: tab khác có thể vừa mở link mới, không được ghi điểm sang link đó. */
export function recordChallenge(score: number, playing: Challenge | null = null): ChallengeOutcome | null {
  const stored = loadChallenge();
  const c = playing && stored?.key !== playing.key ? playing : stored;
  if (!c) return null;
  const win = score > c.target;
  const next: Challenge = { ...c, attempts: c.attempts + 1, best: Math.max(c.best, score), won: c.won || win };
  storage.setJSON(CHALLENGE_KEY, next);
  return { state: next, win, firstWin: win && !c.won, diff: score - c.target };
}

export function clearChallenge(): void {
  storage.remove(CHALLENGE_KEY);
}

/** Bỏ ?vs=…&n=… khỏi thanh địa chỉ (reload không mở lại, chia sẻ link game không kèm thách đấu cũ). */
export function stripChallengeParams(): void {
  const u = new URL(location.href);
  if (!u.searchParams.has('vs')) return;
  u.searchParams.delete('vs');
  u.searchParams.delete('n');
  u.searchParams.delete('t');
  history.replaceState(history.state, '', u.pathname + (u.search ? u.search : '') + u.hash);
}
