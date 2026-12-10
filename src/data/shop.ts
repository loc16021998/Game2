/**
 * Phase 13 — CỬA HÀNG (chỉ đồ trang trí, KHÔNG ảnh hưởng gameplay / hitbox).
 * Sửa giá / thêm vệt bay thoải mái. Giữ nguyên `id` (người chơi đã mua theo id).
 * Skin bán bằng xu nằm trong data/skins.ts với unlock { shop: giá }.
 */

export type TrailStyle = 'skin' | 'bubble' | 'pixel' | 'heart' | 'spark' | 'fire' | 'rainbow' | 'snow' | 'mai';

export interface TrailDef {
  id: string;
  name: string;
  price: number;
  style: TrailStyle;
  /** Phase 14: đồ giới hạn — chỉ bán khi sự kiện này đang diễn ra (data/events.ts) */
  event?: string;
}

export const TRAILS: readonly TrailDef[] = [
  { id: 'skin', name: 'Mặc định', price: 0, style: 'skin' },
  { id: 'bubble', name: 'Bong Bóng Xà Phòng', price: 150, style: 'bubble' },
  { id: 'pixel', name: 'Pixel Hoài Cổ', price: 220, style: 'pixel' },
  { id: 'heart', name: 'Thả Tim Ống Nước', price: 320, style: 'heart' },
  { id: 'spark', name: 'Sao Lấp Lánh', price: 450, style: 'spark' },
  { id: 'fire', name: 'Đuôi Lửa Cháy Túi', price: 650, style: 'fire' },
  { id: 'rainbow', name: 'Cầu Vồng Khoe Mẽ', price: 900, style: 'rainbow' },
  // ── Phase 14: giới hạn theo sự kiện ──
  { id: 'snowflake', name: 'Bông Tuyết Lạnh Gáy', price: 300, style: 'snow', event: 'xmas' },
  { id: 'mai', name: 'Cánh Mai Phú Quý', price: 300, style: 'mai', event: 'tet' },
];

export const DEFAULT_TRAIL = TRAILS[0];
export const trailById = (id: string | null | undefined): TrailDef => TRAILS.find((t) => t.id === id) ?? DEFAULT_TRAIL;

/** Mã món hàng trong ví: "trail:fire", "skin:gold" */
export const itemId = (kind: 'trail' | 'skin', id: string): string => `${kind}:${id}`;

/** Cách kiếm xu (chỉ ván được tính — không tính luyện tập / debug). */
export const COIN_RULES = {
  perPipe: 1,
  perPickup: 2,
  daily: 5,
  challengeWin: 20,
  mission: { easy: 10, medium: 20, hard: 40 },
  allMissions: 30,
} as const;
