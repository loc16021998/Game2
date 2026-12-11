import { storage } from '../utils/storage';
import { isObj } from '../utils/validate';

/**
 * Phase 19 — LỜI THÁCH TỰ VIẾT: câu cà khịa riêng đi kèm link thách đấu (?t=…).
 * Người nhận thấy ở chip thách đấu, toast khi mở link và ở màn thua (xen kẽ với câu có sẵn).
 * Chỉ là chữ thuần (textContent) — không HTML, không link.
 */
export const TAUNT_KEY = 'flapRoast.taunt';
/** số ký tự tối đa (tính theo ký tự hiển thị, emoji = 1) */
export const TAUNT_MAX = 60;

export const TAUNT_SUGGESTIONS: readonly string[] = [
  'Qua được điểm này thì mình bao trà sữa 🧋',
  'Ống dễ lắm, tại tay bạn thôi 😏',
  'Thua thì đổi avatar thành con gà nhé 🐔',
  'Mình chơi bằng một tay đó nha',
  'Đừng khóc khi thấy điểm của mình 😭',
  'Chim của mình bay, chim của bạn rơi 🪂',
];

export interface TauntState {
  text: string;
  /** đã hỏi lần đầu khi bấm "Thách bạn" */
  asked: boolean;
}

// link / tên miền → bỏ cả câu (link thách đấu không được dùng để rải link lạ)
const LINKY = /(https?:|\bwww\.|[a-z0-9-]+\.(com|net|org|vn|io|me|xyz|top|info|link|ly|gg)\b|\/\/)/i;
// ký tự điều khiển, ký tự vô hình / đảo chiều chữ, dấu < >
const JUNK = /[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩<>]/g;

/** Làm sạch lời thách; trả về '' nếu không hợp lệ (có thể dùng cả cho dữ liệu từ URL). */
export function cleanTaunt(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const s = raw
    .normalize('NFC')
    .replace(/\s+/g, ' ') // xuống dòng / tab → khoảng trắng trước khi bỏ ký tự điều khiển
    .replace(JUNK, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || LINKY.test(s)) return '';
  const chars = [...s];
  return chars.length > TAUNT_MAX ? chars.slice(0, TAUNT_MAX).join('').trim() : s;
}

export const tauntLength = (s: string): number => [...s].length;

export function loadTaunt(): TauntState {
  const raw = storage.getJSON<unknown>(TAUNT_KEY);
  if (!isObj(raw)) return { text: '', asked: false };
  return { text: cleanTaunt(raw.text), asked: raw.asked === true };
}

export function saveTaunt(st: TauntState): TauntState {
  const next = { text: cleanTaunt(st.text), asked: st.asked };
  storage.setJSON(TAUNT_KEY, next);
  return next;
}

/** Thua thách đấu ở lượt thứ n (1, 2, …): lượt lẻ hiện lời thách của bạn bè, lượt chẵn câu có sẵn. */
export const tauntTurn = (attempt: number): boolean => attempt % 2 === 1;
