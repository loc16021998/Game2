import { storage } from '../utils/storage';
import { isObj, shortStr } from '../utils/validate';

export const PROFILE_KEY = 'flapRoast.profile';
const KEY = PROFILE_KEY;

/** Hồ sơ người chơi: mã ngẫu nhiên (không định danh cá nhân) + biệt danh hiển thị trên bảng xếp hạng. */
export interface Profile {
  id: string;
  name: string;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'p-' + Array.from({ length: 4 }, () => Math.random().toString(36).slice(2, 10)).join('');
}

const ADJ = ['Chim', 'Gà', 'Vịt', 'Cò', 'Sẻ', 'Cú'];
const randomName = () => `${ADJ[(Math.random() * ADJ.length) | 0]}#${String(1000 + ((Math.random() * 9000) | 0))}`;

export function loadProfile(): Profile {
  const raw = storage.getJSON<unknown>(KEY);
  const p = isObj(raw) ? raw : {};
  const id = shortStr(p.id, '', 80);
  const name = shortStr(p.name, '', 40);
  if (id && name) return { id, name };
  const fresh = { id: id || newId(), name: name || randomName() };
  storage.setJSON(KEY, fresh);
  return fresh;
}

export function saveProfile(p: Profile): void {
  storage.setJSON(KEY, p);
}

/** Kiểm tra nhanh phía client (máy chủ kiểm tra lại). */
export function cleanName(raw: string): string | null {
  const n = raw
    .normalize('NFC')
    .replace(/[^\p{L}\p{N} _.\-#]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  return n.length >= 2 && n.length <= 16 ? n : null;
}
