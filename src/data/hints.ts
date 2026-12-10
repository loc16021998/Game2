/**
 * GỢI Ý LẦN ĐẦU — mỗi gợi ý chỉ hiện 1 lần (lưu localStorage 'flapRoast.hintsSeen').
 * Chỉ là chữ, sửa thoải mái. `slowmo` = thời gian (giây) làm chậm game 50% để kịp đọc.
 */
export type HintId = 'tap' | 'fakeout' | 'decoy' | 'pickup' | 'daily';

export interface HintSpec {
  icon: string;
  text: string;
  sub?: string;
  slowmo: number;
}

export const HINTS: Record<HintId, HintSpec> = {
  tap: { icon: '👆', text: 'Tap nhẹ, đều tay', sub: 'Mỗi lần chạm = 1 cú vỗ cánh', slowmo: 0 },
  fakeout: { icon: '⚠️', text: 'Ống nhấp nháy = khe sắp đổi!', sub: 'Bay theo vạch đứt nét', slowmo: 0.7 },
  decoy: { icon: '🎣', text: 'Mồi nhử! Khe thật nằm sát mép', sub: 'Đồng xu giữa đường là bẫy', slowmo: 0.6 },
  pickup: { icon: '🪙', text: 'Đồ xịn = điểm thưởng + combo', sub: 'Nhưng toàn nằm ở chỗ hiểm…', slowmo: 0 },
  daily: { icon: '📅', text: 'Thử thách ngày', sub: 'Cùng bộ đề với mọi người hôm nay', slowmo: 0 },
};
