/** Mọi khóa của game bắt đầu bằng tiền tố này (sao lưu / xoá dữ liệu dựa vào nó). */
export const KEY_PREFIX = 'flapRoast.';

/** localStorage có thể bị chặn (Safari private, iframe sandbox) → luôn có fallback. */
export const storage = {
  /** Các khóa đang có, bắt đầu bằng `prefix`. */
  keys(prefix: string = KEY_PREFIX): string[] {
    const out: string[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) out.push(k);
      }
    } catch {
      /* localStorage bị chặn */
    }
    return out;
  },
  getNumber(key: string, fallback: number): number {
    try {
      const v = localStorage.getItem(key);
      const n = v === null ? NaN : Number(v);
      return Number.isFinite(n) ? n : fallback;
    } catch {
      return fallback;
    }
  },
  getBool(key: string, fallback: boolean): boolean {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v === '1';
    } catch {
      return fallback;
    }
  },
  getJSON<T>(key: string): T | null {
    try {
      const v = localStorage.getItem(key);
      return v === null ? null : (JSON.parse(v) as T);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | number | boolean): void {
    try {
      localStorage.setItem(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
    } catch {
      /* bỏ qua */
    }
  },
  setJSON(key: string, value: unknown): void {
    storage.set(key, JSON.stringify(value));
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* bỏ qua */
    }
  },
};
