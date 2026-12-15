import { LEADERBOARD, leaderboardUrl } from '../config/leaderboard';

/** Client cho API trong server/lb-core.mjs. Mọi lỗi được chuẩn hoá thành ApiError. */
export interface BoardEntry {
  rank: number;
  name: string;
  score: number;
  skin: string;
  me: boolean;
}
export interface BoardResponse {
  board: string;
  total: number;
  top: BoardEntry[];
  me: { rank: number; score: number } | null;
}
export interface SubmitBody {
  player: string;
  name: string;
  score: number;
  pipes: number;
  durationMs: number;
  board: string;
  skin: string;
  v: string;
}
export interface SubmitResponse {
  ok: true;
  rank: number;
  total: number;
  best: number;
  improved: boolean;
}

export class ApiError extends Error {
  /** offline / timeout / máy chủ sập → nên xếp hàng gửi lại; còn lại (400/422/429) là từ chối thật */
  readonly status: number;
  readonly retryable: boolean;

  constructor(message: string, status: number, retryable: boolean) {
    super(message);
    this.status = status;
    this.retryable = retryable;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const base = leaderboardUrl();
  if (!base) throw new ApiError('Chưa cấu hình máy chủ', 0, false);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new ApiError('Đang offline', 0, true);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), LEADERBOARD.TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(base + path, { ...init, signal: ctrl.signal, headers: { 'Content-Type': 'application/json' } });
  } catch {
    throw new ApiError('Không kết nối được máy chủ', 0, true);
  } finally {
    clearTimeout(timer);
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  if (!res.ok) {
    const msg = (data as { error?: string } | null)?.error ?? `Lỗi ${res.status}`;
    throw new ApiError(msg, res.status, res.status >= 500 || res.status === 429);
  }
  return data as T;
}

export const api = {
  board: (board: string, player: string, limit: number = LEADERBOARD.TOP_LIMIT) =>
    call<BoardResponse>(`/api/leaderboard?board=${encodeURIComponent(board)}&limit=${limit}&player=${encodeURIComponent(player)}`),
  submit: (body: SubmitBody) => call<SubmitResponse>('/api/scores', { method: 'POST', body: JSON.stringify(body) }),
  feedback: (kind: string, text: string) => call<{ ok: true }>('/api/feedback', { method: 'POST', body: JSON.stringify({ kind, text }) }),
  rename: (player: string, name: string) => call<{ ok: true; name: string }>('/api/name', { method: 'POST', body: JSON.stringify({ player, name }) }),
};
