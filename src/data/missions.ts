/**
 * NHIỆM VỤ HẰNG NGÀY — chỉ là dữ liệu, sửa/thêm thoải mái.
 * Mỗi ngày chọn 1 nhiệm vụ mỗi độ khó (dễ / vừa / khó) theo seed của ngày → mọi người cùng bộ nhiệm vụ.
 *
 *  - mode 'sum'  : cộng dồn qua mọi ván trong ngày (vd. tổng số ống)
 *  - mode 'best' : chỉ tính ván tốt nhất (vd. đạt 12 điểm TRONG 1 ván)
 *  - value(run)  : đóng góp của 1 ván
 *  - Đổi `id` khi đang có người chơi → nhiệm vụ hôm nay của họ bị chọn lại (không mất XP đã nhận).
 */
import type { DeathRecord } from '../game/death';

export type MissionTier = 'easy' | 'medium' | 'hard';

export interface MissionDef {
  id: string;
  tier: MissionTier;
  icon: string;
  /** `{n}` = mục tiêu */
  text: string;
  target: number;
  mode: 'sum' | 'best';
  value(run: DeathRecord): number;
}

export const MISSION_XP: Record<MissionTier, number> = { easy: 40, medium: 80, hard: 150 };
/** Thưởng thêm khi xong cả 3 nhiệm vụ trong ngày. */
export const ALL_DONE_XP = 100;
export const TIER_LABEL: Record<MissionTier, string> = { easy: 'Dễ', medium: 'Vừa', hard: 'Khó' };

const ctx = (c: DeathRecord['context']) => (r: DeathRecord) => (r.context === c ? 1 : 0);

export const MISSIONS: readonly MissionDef[] = [
  // ── Dễ ──
  { id: 'e_runs', tier: 'easy', icon: '🔁', text: 'Chơi {n} ván', target: 5, mode: 'sum', value: () => 1 },
  { id: 'e_pipes', tier: 'easy', icon: '🚧', text: 'Vượt tổng cộng {n} ống', target: 25, mode: 'sum', value: (r) => r.pipes },
  { id: 'e_pickups', tier: 'easy', icon: '🪙', text: 'Nhặt {n} vật phẩm', target: 8, mode: 'sum', value: (r) => r.pickups },
  { id: 'e_ceiling', tier: 'easy', icon: '⬆️', text: 'Đụng trần {n} lần (cố tình cũng tính)', target: 1, mode: 'sum', value: ctx('hit_ceiling') },
  { id: 'e_ground', tier: 'easy', icon: '⬇️', text: 'Rơi xuống đất {n} lần', target: 2, mode: 'sum', value: ctx('fell_bottom') },
  { id: 'e_score', tier: 'easy', icon: '🎯', text: 'Đạt {n} điểm trong 1 ván', target: 6, mode: 'best', value: (r) => r.score },

  // ── Vừa ──
  { id: 'm_score', tier: 'medium', icon: '🎯', text: 'Đạt {n} điểm trong 1 ván', target: 12, mode: 'best', value: (r) => r.score },
  { id: 'm_combo', tier: 'medium', icon: '🔥', text: 'Đạt combo x{n}', target: 3, mode: 'best', value: (r) => r.maxCombo },
  { id: 'm_stars', tier: 'medium', icon: '⭐', text: 'Nhặt {n} ngôi sao combo', target: 3, mode: 'sum', value: (r) => r.stars ?? 0 },
  { id: 'm_traps', tier: 'medium', icon: '🪤', text: 'Vượt {n} ống bẫy (nhấp nháy / mồi nhử)', target: 6, mode: 'sum', value: (r) => r.trapsPassed ?? 0 },
  { id: 'm_greedy', tier: 'medium', icon: '🤑', text: 'Chết vì tham {n} lần', target: 2, mode: 'sum', value: ctx('greedy_fail') },
  { id: 'm_daily', tier: 'medium', icon: '📅', text: 'Chơi {n} lượt Thử thách ngày', target: 3, mode: 'sum', value: (r) => (r.mode === 'daily' ? 1 : 0) },
  { id: 'm_pipes', tier: 'medium', icon: '🚧', text: 'Vượt {n} ống trong 1 ván', target: 10, mode: 'best', value: (r) => r.pipes },

  // ── Khó ──
  { id: 'h_score', tier: 'hard', icon: '🏆', text: 'Đạt {n} điểm trong 1 ván', target: 22, mode: 'best', value: (r) => r.score },
  { id: 'h_pipes', tier: 'hard', icon: '🚧', text: 'Vượt {n} ống trong 1 ván', target: 18, mode: 'best', value: (r) => r.pipes },
  { id: 'h_combo', tier: 'hard', icon: '🔥', text: 'Đạt combo x{n} trong 1 ván', target: 5, mode: 'best', value: (r) => r.maxCombo },
  { id: 'h_clean', tier: 'hard', icon: '😇', text: 'Đạt {n} điểm mà không nhặt món nào', target: 10, mode: 'best', value: (r) => (r.pickups === 0 ? r.score : 0) },
  { id: 'h_traps', tier: 'hard', icon: '🪤', text: 'Vượt {n} ống bẫy trong 1 ván', target: 4, mode: 'best', value: (r) => r.trapsPassed ?? 0 },
  { id: 'h_hoard', tier: 'hard', icon: '💰', text: 'Nhặt {n} vật phẩm trong 1 ván', target: 7, mode: 'best', value: (r) => r.pickups },
];

export const missionById = (id: string): MissionDef | undefined => MISSIONS.find((m) => m.id === id);
export const missionText = (m: MissionDef): string => m.text.replace('{n}', String(m.target));
