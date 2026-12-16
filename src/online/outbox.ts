import { loadProfile, saveProfile } from '../meta/profile';
import { storage } from '../utils/storage';
import { isObj } from '../utils/validate';
import { api, ApiError, type SubmitBody, type SubmitResponse } from './api';

const KEY = 'flapRoast.lbOutbox';
const CONFIRMED = 'flapRoast.lbConfirmed';
/** Đổi tên lúc mất mạng: { old } = tên máy chủ đang giữ (để trả lại nếu tên mới bị từ chối). */
const RENAME = 'flapRoast.lbRename';

/**
 * Hàng đợi gửi điểm: mỗi bảng chỉ giữ 1 lần gửi (điểm cao nhất). Mất mạng → để lại, gửi khi có mạng / mở game.
 * `confirmed[board]` = điểm máy chủ đã nhận → không gửi trùng.
 */
type Outbox = Record<string, SubmitBody>;

/** Bỏ mục hỏng (dữ liệu cũ / sửa tay) thay vì để lỗi khi gửi. */
const read = (): Outbox => {
  const o = storage.getJSON<unknown>(KEY);
  if (!isObj(o)) return {};
  const out: Outbox = {};
  for (const [k, v] of Object.entries(o)) if (isObj(v) && typeof v.score === 'number' && v.board === k) out[k] = v as unknown as SubmitBody;
  return out;
};
const confirmed = (): Record<string, number> => {
  const c = storage.getJSON<unknown>(CONFIRMED);
  if (!isObj(c)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(c)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  return out;
};

export function alreadyConfirmed(board: string, score: number): boolean {
  return (confirmed()[board] ?? -1) >= score;
}

function confirm(board: string, score: number): void {
  const c = confirmed();
  c[board] = Math.max(c[board] ?? 0, score);
  // dọn bảng ngày cũ (> 30 khóa)
  const keys = Object.keys(c).filter((k) => k.startsWith('daily:')).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - 30))) delete c[k];
  storage.setJSON(CONFIRMED, c);
}

export function enqueue(body: SubmitBody): void {
  const o = read();
  if (!o[body.board] || o[body.board].score < body.score) o[body.board] = body;
  storage.setJSON(KEY, o);
}

export const pendingCount = (): number => Object.keys(read()).length;

/** Gửi 1 điểm ngay; lỗi tạm thời → vào hàng đợi. */
export async function submitNow(body: SubmitBody): Promise<SubmitResponse | { queued: true } | { rejected: string }> {
  try {
    const r = await api.submit(body);
    confirm(body.board, r.best);
    drop(body.board, body.score);
    return r;
  } catch (e) {
    if (e instanceof ApiError && e.retryable) {
      enqueue(body);
      return { queued: true };
    }
    return { rejected: e instanceof Error ? e.message : 'Lỗi' };
  }
}

export function queueRename(old: string): void {
  if (!renamePending()) storage.setJSON(RENAME, { old });
}
export const renamePending = (): boolean => isObj(storage.getJSON<unknown>(RENAME));
export const clearRename = (): void => storage.remove(RENAME);

/** Gửi tên đã đổi lúc mất mạng. 'rejected' = máy chủ không nhận → hồ sơ đã được trả về tên cũ. */
export async function flushRename(): Promise<'none' | 'ok' | 'later' | 'rejected'> {
  const q = storage.getJSON<unknown>(RENAME);
  if (!isObj(q)) return 'none';
  const p = loadProfile();
  try {
    await api.rename(p.id, p.name);
    clearRename();
    return 'ok';
  } catch (e) {
    if (!(e instanceof ApiError) || e.retryable) return 'later';
    clearRename();
    if (typeof q.old === 'string' && q.old) saveProfile({ ...p, name: q.old });
    return 'rejected';
  }
}

let flushing = false;
const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

/** Bỏ 1 mục khỏi hàng đợi — đọc lại storage để không ghi đè mục mới xếp hàng trong lúc đang gửi. */
function drop(board: string, score: number): void {
  const o = read();
  if (o[board] && o[board].score <= score) {
    delete o[board];
    storage.setJSON(KEY, o);
  }
}

/** Gửi lại các điểm đang chờ (gọi khi online lại / mở game). Trả về số điểm gửi thành công. */
export async function flush(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const queued of Object.values(read())) {
      const body = { ...queued, name: loadProfile().name }; // tên có thể đã đổi sau khi điểm vào hàng đợi
      for (let attempt = 0; ; attempt++) {
        try {
          const r = await api.submit(body);
          confirm(body.board, r.best);
          drop(body.board, body.score);
          sent++;
        } catch (e) {
          if (!(e instanceof ApiError) || !e.retryable) drop(body.board, body.score); // bị từ chối hẳn → bỏ
          else if (e.status === 429 && attempt === 0) {
            await wait(3200); // máy chủ giới hạn 1 lần gửi / 3 s mỗi người → chờ rồi thử lại
            continue;
          } else if (e.status !== 429) return sent; // vẫn offline / máy chủ lỗi → để lần sau
        }
        break;
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}
