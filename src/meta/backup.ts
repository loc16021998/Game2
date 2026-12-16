import { levelInfo } from '../data/levels';
import { KEY_PREFIX, storage } from '../utils/storage';

/**
 * Phase 10 — Sao lưu / khôi phục dữ liệu chơi (mọi tiến độ chỉ nằm trong localStorage của máy).
 * Mã sao lưu: "FR1." + base64url(UTF-8 JSON { app, v, at, data: { khóa: chuỗi gốc } }).
 * Dùng để chuyển sang điện thoại mới, hoặc phòng khi trình duyệt xoá dữ liệu (iOS xoá sau ~7 ngày không mở web).
 */
export const BACKUP_PREFIX = 'FR1.';
const APP = 'flap-roast';
/** Không sao lưu: dữ liệu theo máy / tạm thời / quá lớn */
const SKIP = new Set([
  'flapRoast.dailyGhost', // đường bay bóng ma (lớn, chỉ có giá trị trong ngày)
  'flapRoast.installSnoozeUntil',
  'flapRoast.lbOutbox', // điểm đang chờ gửi — tránh gửi trùng từ 2 máy
  'flapRoast.lastDeath',
  'flapRoast.metrics', // thống kê ẩn danh: theo từng máy
  'flapRoast.muted',
]);
const MAX_VALUE = 64 * 1024;
const MAX_TOTAL = 512 * 1024;

export interface BackupFile {
  app: typeof APP;
  v: 1;
  at: number;
  data: Record<string, string>;
}

export interface BackupSummary {
  keys: number;
  best: number;
  runs: number;
  level: number;
  at: number;
}

function listKeys(): string[] {
  const out = storage.keys(KEY_PREFIX).filter((k) => !SKIP.has(k));
  return out.sort();
}

// base64url cho chuỗi Unicode (tiếng Việt trong tên / câu thoại)
function toB64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64Url(b64: string): string {
  const s = b64.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function createBackup(now = Date.now()): BackupFile {
  const data: Record<string, string> = {};
  for (const k of listKeys()) {
    const v = localStorage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return { app: APP, v: 1, at: now, data };
}

export const backupToCode = (b: BackupFile): string => BACKUP_PREFIX + toB64Url(JSON.stringify(b));

/** Mã dài hơn mức này dễ bị app nhắn tin cắt bớt (mất một đoạn là không đọc lại được) → khuyên tải file. */
export const CODE_LONG = 2000;

export class BackupError extends Error {}

/** Đọc mã (hoặc nội dung file .json). Ném BackupError với lời nhắn dễ hiểu nếu sai. */
export function parseBackup(input: string): BackupFile {
  const text = input.trim();
  if (!text) throw new BackupError('Chưa dán mã sao lưu');
  let raw: unknown;
  try {
    raw = JSON.parse(text.startsWith('{') ? text : fromB64Url(text.replace(/^[\s\S]*?FR1\./, '').replace(/\s+/g, '')));
  } catch {
    throw new BackupError('Mã không đọc được — hãy copy lại đầy đủ (bắt đầu bằng FR1.)');
  }
  const b = raw as Partial<BackupFile>;
  if (!b || b.app !== APP || b.v !== 1 || typeof b.data !== 'object' || b.data === null) throw new BackupError('Đây không phải mã sao lưu Flap Roast');
  let total = 0;
  const data: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.data)) {
    if (!k.startsWith(KEY_PREFIX) || SKIP.has(k)) continue; // bỏ qua khóa lạ, không báo lỗi
    if (typeof v !== 'string' || v.length > MAX_VALUE) throw new BackupError('Mã sao lưu bị hỏng');
    total += v.length;
    data[k] = v;
  }
  if (total > MAX_TOTAL) throw new BackupError('Mã sao lưu quá lớn');
  if (!Object.keys(data).length) throw new BackupError('Mã sao lưu không có dữ liệu');
  return { app: APP, v: 1, at: Number(b.at) || 0, data };
}

const json = <T>(s: string | undefined): T | null => {
  try {
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
};

export function summarize(b: BackupFile): BackupSummary {
  const st = json<{ bestScore?: number; totalRuns?: number }>(b.data['flapRoast.stats']);
  const pr = json<{ xp?: number }>(b.data['flapRoast.progress']);
  return {
    keys: Object.keys(b.data).length,
    best: Number(st?.bestScore) || 0,
    runs: Number(st?.totalRuns) || 0,
    level: levelInfo(Number(pr?.xp) || 0).level,
    at: b.at,
  };
}

/** Ghi đè dữ liệu hiện tại bằng bản sao lưu (giữ cài đặt theo máy như tắt tiếng). Gọi xong nên tải lại trang. */
export function restoreBackup(b: BackupFile): boolean {
  const before = createBackup();
  try {
    for (const k of listKeys()) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(b.data)) localStorage.setItem(k, v);
    return true;
  } catch {
    // hết dung lượng / bị chặn giữa chừng → trả lại dữ liệu cũ, không để nửa nọ nửa kia
    try {
      for (const k of listKeys()) localStorage.removeItem(k);
      for (const [k, v] of Object.entries(before.data)) localStorage.setItem(k, v);
    } catch {
      /* bỏ qua */
    }
    return false;
  }
}
