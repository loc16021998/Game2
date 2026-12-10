/**
 * Kiểm tra dữ liệu đọc từ localStorage / mã sao lưu (có thể cũ, sửa tay hoặc hỏng).
 * Dùng chung cho mọi module meta/* — không module nào được tin dữ liệu lưu trữ nguyên trạng.
 */
export const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const finiteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Số đếm (nguyên, ≥ 0, ≤ max); sai kiểu → def. */
export const count = (v: unknown, def = 0, max = 1e9): number => (finiteNum(v) && v >= 0 ? Math.min(max, Math.floor(v)) : def);

/** Chuỗi ngày YYYY-MM-DD. */
export const isDateKey = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Chuỗi ngắn (≤ max ký tự); sai kiểu → def. */
export const shortStr = (v: unknown, def: string, max = 200): string => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : def);

/** Mảng chuỗi (bỏ phần tử lạ, bỏ trùng). */
export const strList = (v: unknown, max = 200): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length <= max))] : [];
