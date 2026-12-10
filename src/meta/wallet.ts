import { COIN_RULES, TRAILS, itemId, trailById, type TrailDef } from '../data/shop';
import type { MissionTier } from '../data/missions';
import { storage } from '../utils/storage';

/** Phase 13: ví xu + đồ đã mua + vệt bay đang dùng */
export const WALLET_KEY = 'flapRoast.wallet';
const MAX_COINS = 9_999_999;

export interface WalletState {
  coins: number;
  /** tổng đã kiếm (thống kê) */
  earned: number;
  owned: string[];
  trail: string;
}

const fresh = (): WalletState => ({ coins: 0, earned: 0, owned: [], trail: 'skin' });

const okNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function loadWallet(): WalletState {
  const raw = storage.getJSON<Partial<WalletState>>(WALLET_KEY);
  if (!raw || typeof raw !== 'object') return fresh();
  const owned = Array.isArray(raw.owned) ? [...new Set(raw.owned.filter((x): x is string => typeof x === 'string' && x.length < 40))] : [];
  const st: WalletState = {
    coins: okNum(raw.coins) ? Math.min(MAX_COINS, Math.floor(raw.coins)) : 0,
    earned: okNum(raw.earned) ? Math.floor(raw.earned) : 0,
    owned,
    trail: typeof raw.trail === 'string' ? raw.trail : 'skin',
  };
  // vệt bay chưa mua (sửa tay / dữ liệu cũ) → về mặc định
  if (!ownsTrail(st, st.trail)) st.trail = 'skin';
  return st;
}

export function saveWallet(st: WalletState): void {
  storage.setJSON(WALLET_KEY, st);
}

export interface CoinPart {
  label: string;
  n: number;
}

export interface RunCoinInput {
  pipes: number;
  pickups: number;
  daily: boolean;
  challengeWin: boolean;
  missions: MissionTier[];
  allMissions: boolean;
  /** Phase 14: hệ số sự kiện (1 = không có) */
  mult?: number;
}

/** Xu nhận được sau 1 ván (đã được tính). */
export function coinsForRun(r: RunCoinInput): { total: number; parts: CoinPart[] } {
  const parts: CoinPart[] = [];
  const add = (label: string, n: number) => {
    if (n > 0) parts.push({ label, n });
  };
  add('ống', Math.max(0, Math.floor(r.pipes)) * COIN_RULES.perPipe);
  add('vật phẩm', Math.max(0, Math.floor(r.pickups)) * COIN_RULES.perPickup);
  if (r.daily) add('thử thách ngày', COIN_RULES.daily);
  if (r.challengeWin) add('thắng thách đấu', COIN_RULES.challengeWin);
  add('nhiệm vụ', r.missions.reduce((s, t) => s + COIN_RULES.mission[t], 0));
  if (r.allMissions) add('xong cả 3 nhiệm vụ', COIN_RULES.allMissions);
  const base = parts.reduce((s, p) => s + p.n, 0);
  const mult = r.mult && Number.isFinite(r.mult) && r.mult > 1 ? Math.min(r.mult, 5) : 1;
  add('sự kiện', Math.round(base * (mult - 1)));
  return { total: parts.reduce((s, p) => s + p.n, 0), parts };
}

export function earn(st: WalletState, n: number): WalletState {
  const k = Math.max(0, Math.floor(n));
  return { ...st, coins: Math.min(MAX_COINS, st.coins + k), earned: st.earned + k };
}

export const owns = (st: WalletState, id: string): boolean => st.owned.includes(id);

export function ownsTrail(st: WalletState, trail: string): boolean {
  const t = TRAILS.find((x) => x.id === trail);
  return !!t && (t.price === 0 || owns(st, itemId('trail', t.id)));
}

export type BuyResult = { ok: true; state: WalletState } | { ok: false; reason: 'owned' | 'poor' | 'bad'; need?: number };

/** Mua 1 món (id dạng "trail:fire" / "skin:gold") với giá cho trước. */
export function buy(st: WalletState, id: string, price: number): BuyResult {
  if (!Number.isFinite(price) || price < 0 || !/^(trail|skin):[a-z0-9_-]+$/.test(id)) return { ok: false, reason: 'bad' };
  if (owns(st, id)) return { ok: false, reason: 'owned' };
  if (st.coins < price) return { ok: false, reason: 'poor', need: price - st.coins };
  return { ok: true, state: { ...st, coins: st.coins - price, owned: [...st.owned, id] } };
}

export function equipTrail(st: WalletState, trail: string): WalletState {
  return ownsTrail(st, trail) ? { ...st, trail } : st;
}

export const currentTrail = (st: WalletState): TrailDef => trailById(st.trail);
