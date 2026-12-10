import type { DeathContext, DeathRecord } from '../game/death';

/**
 * HUY HIỆU & DANH HIỆU — chỉ là dữ liệu, sửa/thêm thoải mái.
 *  - RANKS: danh hiệu theo điểm của MỘT ván (min tăng dần). Đạt lần đầu → mở khóa `id`.
 *  - ACHIEVEMENTS: huy hiệu thành tích, `check` nhận ván vừa chơi + thống kê (đã cộng ván này).
 * Đổi `id` sẽ làm người chơi cũ mất huy hiệu đã mở → chỉ đổi tên/màu, giữ nguyên id.
 */
export interface RankTier {
  id: string;
  name: string;
  min: number;
  icon: string;
  color: string; // màu chữ/viền chip
  bg: string; // nền chip
  blurb: string;
}

export const RANKS: readonly RankTier[] = [
  { id: 'rank_tapsu', name: 'Tập Sự Run Tay', min: 0, icon: '🐣', color: '#6b5a3e', bg: '#efe3c2', blurb: 'Ai cũng từng run tay. Bạn thì run cả người.' },
  { id: 'rank_netam', name: 'Né Tạm Ổn', min: 5, icon: '🐥', color: '#1f7a3a', bg: '#c9f5d3', blurb: 'Bắt đầu biết né. Chưa biết né khéo.' },
  { id: 'rank_cungdau', name: 'Cứng Đầu Có Tổ Chức', min: 12, icon: '🪖', color: '#1b4fa0', bg: '#cfe0ff', blurb: 'Thua nhiều nhưng thua có hệ thống.' },
  { id: 'rank_bacthay', name: 'Bậc Thầy Né Bẫy', min: 20, icon: '🦅', color: '#7a1fa0', bg: '#eed2ff', blurb: 'Ống bẫy bắt đầu nói xấu bạn sau lưng.' },
  { id: 'rank_huyenthoai', name: 'Huyền Thoại Phím Cách', min: 35, icon: '👑', color: '#a05a00', bg: '#ffe08a', blurb: 'Phím Space nhà bạn chắc đã mòn.' },
];

export interface StatsView {
  bestScore: number;
  totalRuns: number;
  bestCombo: number;
  totalPickups: number;
  deaths: Partial<Record<DeathContext, number>>;
}

export interface Achievement {
  id: string;
  name: string;
  icon: string;
  desc: string;
  check(run: DeathRecord, stats: StatsView): boolean;
}

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: 'ach_first', name: 'Cất Cánh Lần Đầu', icon: '🪶', desc: 'Chơi ván đầu tiên', check: (_r, s) => s.totalRuns >= 1 },
  { id: 'ach_zero', name: 'Khởi Đầu Nan', icon: '🥚', desc: 'Thua với 0 điểm', check: (r) => r.score === 0 },
  { id: 'ach_greedy', name: 'Tham Thì Thâm', icon: '🤑', desc: 'Chết vì tham vật phẩm', check: (r) => r.context === 'greedy_fail' },
  { id: 'ach_ceiling', name: 'Tìm Chân Lý Trên Trời', icon: '☁️', desc: 'Đụng trần', check: (r) => r.context === 'hit_ceiling' },
  { id: 'ach_combo3', name: 'Chuỗi Ngọt Ngào', icon: '⭐', desc: 'Đạt combo x3', check: (r) => r.maxCombo >= 3 },
  { id: 'ach_collector', name: 'Nhà Sưu Tầm', icon: '🪙', desc: 'Nhặt tổng 30 vật phẩm', check: (_r, s) => s.totalPickups >= 30 },
  { id: 'ach_runs25', name: 'Lì Đòn', icon: '🥊', desc: 'Chơi 25 ván', check: (_r, s) => s.totalRuns >= 25 },
  { id: 'ach_runs100', name: 'Nghiện Nhẹ', icon: '🫠', desc: 'Chơi 100 ván', check: (_r, s) => s.totalRuns >= 100 },
  {
    id: 'ach_alldeaths',
    name: 'Chết Đủ Kiểu',
    icon: '💀',
    desc: 'Thua đủ cả 6 kiểu',
    check: (_r, s) => Object.values(s.deaths).filter((n) => (n ?? 0) > 0).length >= 6,
  },
];

export function rankFor(score: number): RankTier {
  let r = RANKS[0];
  for (const t of RANKS) if (score >= t.min) r = t;
  return r;
}

export function nextRank(score: number): RankTier | null {
  return RANKS.find((t) => t.min > score) ?? null;
}
