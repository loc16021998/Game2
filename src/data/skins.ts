/**
 * SKIN CHIM — chỉ là dữ liệu, sửa/thêm thoải mái. Skin chỉ đổi hình, KHÔNG đổi hitbox / vật lý.
 *  - unlock: 'free' | { badge: id trong data/badges.ts } | { dailyStreak: N } | { dailyPlays: N } | { level: N } (Phase 8)
 *            | { shop: giá xu } (Phase 13 — mua ở 🛒 Cửa hàng) | { shop, event: id } (Phase 14 — chỉ bán trong sự kiện)
 *  - Đổi `id` sẽ làm người chơi mất skin đang mặc → chỉ đổi tên/màu, giữ id.
 */
export type Accessory = 'none' | 'helmet' | 'shades' | 'crown' | 'halo' | 'bandana' | 'tophat' | 'headphones' | 'flame' | 'santa';

export interface SkinPalette {
  body: string;
  belly: string;
  wing: string;
  beak: string;
  cheek: string;
  outline: string;
  eye: string;
  trail: string;
}

export type SkinUnlock = 'free' | { badge: string } | { dailyStreak: number } | { dailyPlays: number } | { level: number } | { shop: number; event?: string };

export interface Skin {
  id: string;
  name: string;
  desc: string; // cách mở khóa, hiện khi còn khóa
  unlock: SkinUnlock;
  palette: SkinPalette;
  accessory: Accessory;
  /** 0..1 — skin bóng ma hơi trong suốt */
  alpha?: number;
}

const OUT = '#2b1d0e';

export const SKINS: readonly Skin[] = [
  {
    id: 'classic',
    name: 'Vàng Chanh',
    desc: 'Có sẵn',
    unlock: 'free',
    accessory: 'none',
    palette: { body: '#ffd23f', belly: '#fff3c4', wing: '#ffb703', beak: '#ff8c42', cheek: 'rgba(255,120,120,0.55)', outline: OUT, eye: '#2b1d0e', trail: '#fff6d0' },
  },
  {
    id: 'mint',
    name: 'Bạc Hà Né Tạm',
    desc: 'Đạt danh hiệu Né Tạm Ổn (5đ)',
    unlock: { badge: 'rank_netam' },
    accessory: 'none',
    palette: { body: '#7be0a5', belly: '#e3fff0', wing: '#3fbf7f', beak: '#ff8c42', cheek: 'rgba(255,120,150,0.5)', outline: OUT, eye: '#1b2b20', trail: '#d6ffe9' },
  },
  {
    id: 'soldier',
    name: 'Lính Cứng Đầu',
    desc: 'Đạt danh hiệu Cứng Đầu Có Tổ Chức (12đ)',
    unlock: { badge: 'rank_cungdau' },
    accessory: 'helmet',
    palette: { body: '#6fa8ff', belly: '#e1ecff', wing: '#3b6fd1', beak: '#ffb347', cheek: 'rgba(255,120,120,0.45)', outline: '#14233d', eye: '#14233d', trail: '#cfe0ff' },
  },
  {
    id: 'trapmaster',
    name: 'Thầy Bẫy Kính Râm',
    desc: 'Đạt danh hiệu Bậc Thầy Né Bẫy (20đ)',
    unlock: { badge: 'rank_bacthay' },
    accessory: 'shades',
    palette: { body: '#b48cff', belly: '#f1e8ff', wing: '#7f4fd6', beak: '#ffcf4a', cheek: 'rgba(255,140,200,0.5)', outline: '#24113f', eye: '#24113f', trail: '#e6d6ff' },
  },
  {
    id: 'king',
    name: 'Vua Phím Cách',
    desc: 'Đạt danh hiệu Huyền Thoại Phím Cách (35đ)',
    unlock: { badge: 'rank_huyenthoai' },
    accessory: 'crown',
    palette: { body: '#ffb000', belly: '#fff0b8', wing: '#ff7a00', beak: '#ff5a36', cheek: 'rgba(255,90,90,0.55)', outline: '#3d1f00', eye: '#3d1f00', trail: '#ffe08a' },
  },
  {
    id: 'tycoon',
    name: 'Đại Gia Tham',
    desc: 'Huy hiệu Tham Thì Thâm (chết vì tham)',
    unlock: { badge: 'ach_greedy' },
    accessory: 'tophat',
    palette: { body: '#3ecf8e', belly: '#fff7c2', wing: '#ffd23f', beak: '#ff8c42', cheek: 'rgba(255,120,120,0.5)', outline: OUT, eye: '#2b1d0e', trail: '#ffd23f' },
  },
  {
    id: 'ghost',
    name: 'Hồn Ma Đủ Kiểu',
    desc: 'Huy hiệu Chết Đủ Kiểu (thua đủ 6 kiểu)',
    unlock: { badge: 'ach_alldeaths' },
    accessory: 'halo',
    alpha: 0.82,
    palette: { body: '#f4f7ff', belly: '#ffffff', wing: '#d5dcf5', beak: '#b8c2e8', cheek: 'rgba(160,170,255,0.45)', outline: '#5a6185', eye: '#5a6185', trail: '#eef1ff' },
  },
  {
    id: 'daily',
    name: 'Chiến Thần Mỗi Ngày',
    desc: 'Chơi Thử thách ngày 3 ngày liên tiếp',
    unlock: { dailyStreak: 3 },
    accessory: 'bandana',
    palette: { body: '#ff6b6b', belly: '#ffe3e3', wing: '#d63c3c', beak: '#ffc145', cheek: 'rgba(255,200,120,0.55)', outline: '#3a0f0f', eye: '#3a0f0f', trail: '#ffd0d0' },
  },
  // ── Phase 8: mở theo cấp độ (XP từ ván chơi + nhiệm vụ hằng ngày) ──
  {
    id: 'owl',
    name: 'Cú Đêm Cày Rank',
    desc: 'Đạt cấp 3',
    unlock: { level: 3 },
    accessory: 'shades',
    palette: { body: '#7b5cd6', belly: '#d9ccff', wing: '#5a3fb0', beak: '#ffb347', cheek: 'rgba(255,150,220,0.45)', outline: '#211245', eye: '#211245', trail: '#cbb8ff' },
  },
  {
    id: 'dj',
    name: 'DJ Vỗ Cánh',
    desc: 'Đạt cấp 6',
    unlock: { level: 6 },
    accessory: 'headphones',
    palette: { body: '#3fd0c9', belly: '#e0fffb', wing: '#1f9e98', beak: '#ff7aa8', cheek: 'rgba(255,120,170,0.45)', outline: '#0d3533', eye: '#0d3533', trail: '#a5fff7' },
  },
  {
    id: 'phoenix',
    name: 'Phượng Hoàng Lửa',
    desc: 'Đạt cấp 10',
    unlock: { level: 10 },
    accessory: 'flame',
    palette: { body: '#ff7a1a', belly: '#ffe08a', wing: '#e0401b', beak: '#ffd23f', cheek: 'rgba(255,80,40,0.45)', outline: '#3d1203', eye: '#3d1203', trail: '#ffb347' },
  },
  // ── Phase 13: mua bằng xu ở cửa hàng ──
  {
    id: 'melon',
    name: 'Dưa Hấu Giải Nhiệt',
    desc: 'Cửa hàng · 250 xu',
    unlock: { shop: 250 },
    accessory: 'none',
    palette: { body: '#4cc35a', belly: '#ff6f86', wing: '#2e8f3c', beak: '#ffd23f', cheek: 'rgba(40,30,30,0.55)', outline: '#163d1b', eye: '#163d1b', trail: '#ffb3c0' },
  },
  {
    id: 'ninja',
    name: 'Ninja Ống Nước',
    desc: 'Cửa hàng · 500 xu',
    unlock: { shop: 500 },
    accessory: 'bandana',
    palette: { body: '#3a3f55', belly: '#8d93ad', wing: '#23263a', beak: '#ffb347', cheek: 'rgba(255,90,110,0.35)', outline: '#0e1020', eye: '#ffffff', trail: '#9aa2c9' },
  },
  {
    id: 'gold',
    name: 'Đại Gia Mạ Vàng',
    desc: 'Cửa hàng · 1200 xu',
    unlock: { shop: 1200 },
    accessory: 'shades',
    palette: { body: '#ffcc33', belly: '#fff2a8', wing: '#d99a00', beak: '#ff8c42', cheek: 'rgba(255,170,60,0.5)', outline: '#5a3a00', eye: '#5a3a00', trail: '#ffe066' },
  },
  // ── Phase 14: giới hạn theo sự kiện (mua rồi giữ mãi) ──
  {
    id: 'santa',
    name: 'Chim Ông Già Noel',
    desc: 'Sự kiện Giáng Sinh · 600 xu',
    unlock: { shop: 600, event: 'xmas' },
    accessory: 'santa',
    palette: { body: '#f2f4f8', belly: '#ffffff', wing: '#d8dde8', beak: '#ff8c42', cheek: 'rgba(255,90,110,0.6)', outline: '#3a2a2a', eye: '#3a2a2a', trail: '#ffffff' },
  },
  {
    id: 'lixi',
    name: 'Thần Tài Lì Xì',
    desc: 'Sự kiện Tết · 600 xu',
    unlock: { shop: 600, event: 'tet' },
    accessory: 'crown',
    palette: { body: '#e63946', belly: '#ffd23f', wing: '#b51f2c', beak: '#ffd23f', cheek: 'rgba(255,210,63,0.6)', outline: '#4a0b10', eye: '#4a0b10', trail: '#ffd23f' },
  },
];

export const DEFAULT_SKIN = SKINS[0];

export const skinById = (id: string | null | undefined): Skin => SKINS.find((s) => s.id === id) ?? DEFAULT_SKIN;

/** Skin của bóng ma Thử thách ngày (không nằm trong danh sách chọn). */
export const GHOST_SKIN: Skin = {
  id: '_ghost',
  name: 'Bóng ma',
  desc: '',
  unlock: 'free',
  accessory: 'none',
  palette: { body: '#ffffff', belly: '#e8f1ff', wing: '#cfe0ff', beak: '#cfd8f0', cheek: 'rgba(0,0,0,0)', outline: '#3a4a7a', eye: '#3a4a7a', trail: '#ffffff' },
};
