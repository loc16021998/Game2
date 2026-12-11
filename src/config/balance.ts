/**
 * BẢNG CÂN BẰNG — mọi con số ảnh hưởng tới cảm giác chơi đều nằm ở đây.
 * Sửa file này rồi lưu: Vite HMR reload ngay, không cần chạm vào logic.
 */

export type Range = readonly [number, number];

export type ObstacleKind = 'static' | 'moving_vertical' | 'fakeout_gap' | 'decoy_bait';
export type FakeoutVariant = 'squeeze' | 'jaw' | 'shift';
export type PickupKind = 'risk_coin' | 'combo_star';
export type PickupPlacement = 'lip' | 'offpath' | 'trap' | 'bait';
export type StageId = 'warmup' | 'speedup' | 'mindgames' | 'chaos';

export const OBSTACLE_KINDS: readonly ObstacleKind[] = ['static', 'moving_vertical', 'fakeout_gap', 'decoy_bait'];
export const FAKEOUT_VARIANTS: readonly FakeoutVariant[] = ['squeeze', 'jaw', 'shift'];

// ───────────────────────── Nhân vật & vật lý ─────────────────────────

export const PHYSICS = {
  GRAVITY: 1500, // px/s² — lúc RƠI (vy ≥ 0)
  /**
   * Trọng lực lúc ĐANG BAY LÊN (vy < 0). Lớn hơn lúc rơi + cú vỗ mạnh hơn một chút
   * → bật lên nhanh, gọn ("nảy"), nhưng độ cao 1 cú vỗ gần như cũ (445²/3200 ≈ 61,9px, cũ 61,6px)
   * → độ khó / vùng an toàn của khe giữ nguyên. Đỉnh cú vỗ tới sau 0,278s (cũ 0,287s).
   */
  GRAVITY_UP: 1600,
  FLAP_VY: -445, // vận tốc tức thời khi vỗ cánh
  MAX_FALL: 620,
  STEP: 1 / 120, // fixed timestep
  /**
   * Khung hình dài nhất được "chạy bù" (giây). Khung bị khựng lâu hơn (GC, kéo thanh thông báo, máy yếu)
   * thì game chậm lại một nhịp thay vì chạy dồn nhiều bước trong 1 khung → chim không tụt / ống không lao tới đột ngột.
   * 0.05s = đúng tốc độ thật ở 20+ fps (tối đa 6 bước vật lý / khung, máy yếu không bị "dồn bước" làm khung sau còn chậm hơn).
   */
  MAX_FRAME_DT: 0.05,
} as const;

/**
 * CẢM GIÁC ĐIỀU KHIỂN (game feel) — chỉ là phản hồi / hình ảnh, KHÔNG đổi luật, điểm hay hitbox.
 */
export const FEEL = {
  /** Góc ngóc đầu khi bay lên (rad, âm = ngóc). */
  TILT_UP: -0.42,
  /** Góc chúi tối đa khi rơi hết tốc (rad). */
  TILT_DIVE: 1.4,
  /** Rơi chậm hơn mức này (px/s) vẫn giữ đầu ngang → quanh đỉnh cú vỗ không bị "gục đầu" sớm. */
  TILT_HOLD_VY: 140,
  /** Tốc độ xoay về góc đích (1/s): ngóc lên gần như tức thì, chúi xuống mượt. */
  TILT_RATE_UP: 24,
  TILT_RATE_DOWN: 7.5,
  /** Co-giãn thân khi vỗ cánh (tỉ lệ) và thời gian hồi (giây). */
  SQUASH: 0.12,
  SQUASH_TIME: 0.14,
  /**
   * Chạm trong khoảng này (giây) trước khi đếm ngược "tiếp tục" hết → giữ lại, vỗ cánh đúng lúc chơi tiếp
   * (trước đây cú chạm đó bị nuốt → chim rơi).
   */
  RESUME_BUFFER: 0.25,
  /** Thoát chết sát nút: khoảng hở nhỏ nhất giữa hitbox và ống (px) để tính là "sát nút". */
  NEAR_MISS_PX: 5,
  /** Ống di chuyển lên xuống: dễ "sát" hơn nên nới nhẹ. */
  NEAR_MISS_MOVING_PX: 6,
  /** Bẫy vừa đổi khe (fakeout): lách qua được đã là pha xử lý → ngưỡng rộng hơn. */
  NEAR_MISS_TRAP_PX: 9,
  /** Giây tối thiểu giữa 2 lần báo sát nút (không spam). */
  NEAR_MISS_COOLDOWN: 0.5,
} as const;

export const BIRD = {
  X: 96,
  RADIUS: 16, // bán kính hình vẽ
  HITBOX_SCALE: 0.75, // hitbox va chạm = 75% hình vẽ
  PICKUP_REACH: 1.0, // bán kính nhặt đồ = RADIUS * hệ số này (rộng rãi hơn hitbox)
  CEILING_KILLS: true, // đụng trần = thua (ghi nhận hit_ceiling)
  TRAIL_LEN: 9,
} as const;

// ───────────────────────── Chướng ngại vật ─────────────────────────

export const OBSTACLE = {
  WIDTH: 62,
  CAP_H: 24,
  CAP_OVERHANG: 4,
  EDGE_MARGIN: 56, // khe không bao giờ sát trần/đất hơn mức này

  moving: {
    freq: [1.1, 2.0] as Range, // rad/s — tốc độ dao động sin (biên độ nằm trong từng stage)
    /** Dấu hiệu chuyển động (chỉ hình vẽ): thanh hành trình cách mép nắp ống railGap px, độ mờ; cỡ mũi tên trên nắp */
    cue: { railGap: 7, railAlpha: 0.45, arrow: 6 },
  },

  fakeout: {
    warnTime: 0.42, // rung + nhấp nháy + tia sáng TRƯỚC khi dịch chuyển
    moveTime: 0.28, // thời gian khe dịch chuyển (ease in-out, không bao giờ tức thời)
    reactTime: 0.35, // thời gian tối thiểu còn lại để người chơi phản ứng sau khi khe dừng
    wideExtra: [38, 58] as Range, // squeeze/jaw: khe ban đầu rộng hơn khe thật bấy nhiêu px
    shift: [48, 76] as Range, // shift: khe trượt lên/xuống bấy nhiêu px
    initialEdgeMargin: 28, // khe "giả" rộng được phép sát biên hơn khe thật
  },

  decoy: {
    baitLead: 0.62, // mồi nằm ở 62% quãng giữa 2 ống, tính lùi từ ống bẫy
    extremeBand: 0.22, // khe thật nằm trong 22% vùng cao nhất / thấp nhất
    baitOffset: [80, 150] as Range, // độ lệch mong muốn giữa mồi và tâm khe thật
    baitKind: 'risk_coin' as PickupKind,
  },
};

// ───────────────────────── Giai đoạn (stage) ─────────────────────────

export interface StageConfig {
  id: StageId;
  label: string;
  tagline: string;
  minScore: number;
  accent: string;
  sky: readonly [string, string];
  hills: readonly [string, string];
  night: number; // 0..1 độ hiện sao
  /** [đầu stage, cuối stage] — nội suy tuyến tính theo điểm trong stage */
  speed: Range;
  gap: Range;
  moveAmp: Range;
  spacing: number; // khoảng cách ngang tối thiểu mong muốn (safety có thể nới thêm)
  weights: Readonly<Record<ObstacleKind, number>>;
  fakeoutVariants: Readonly<Record<FakeoutVariant, number>>;
  pickupChance: number; // xác suất có vật phẩm rủi ro ở mỗi ống
  bpm: number; // nhịp nền (pulse hình + beat âm thanh)
  beatVolume: number; // 0 = tắt beat âm thanh
}

export const STAGES: readonly StageConfig[] = [
  {
    id: 'warmup',
    label: 'KHỞI ĐỘNG NHẸ',
    tagline: 'Làm nóng ngón tay',
    minScore: 0,
    accent: '#8dff9e',
    sky: ['#3fb6ff', '#c9f3ff'],
    hills: ['#8fd6a8', '#5fbf6e'],
    night: 0,
    speed: [145, 160],
    gap: [178, 170],
    moveAmp: [0, 0],
    spacing: 215,
    weights: { static: 1, moving_vertical: 0, fakeout_gap: 0, decoy_bait: 0 },
    fakeoutVariants: { squeeze: 1, jaw: 0, shift: 0 },
    pickupChance: 0.3,
    bpm: 84,
    beatVolume: 0,
  },
  {
    id: 'speedup',
    label: '⚡ TĂNG TỐC',
    tagline: 'Nhanh hơn rồi đó',
    minScore: 5,
    accent: '#ffb347',
    sky: ['#ff7b54', '#ffd59e'],
    hills: ['#d98a6a', '#b5654f'],
    night: 0.1,
    speed: [165, 192],
    gap: [168, 154],
    moveAmp: [18, 32],
    spacing: 215,
    weights: { static: 0.5, moving_vertical: 0.4, fakeout_gap: 0.1, decoy_bait: 0 },
    fakeoutVariants: { squeeze: 1, jaw: 0, shift: 0 },
    pickupChance: 0.35,
    bpm: 104,
    beatVolume: 0,
  },
  {
    id: 'mindgames',
    label: '🧠 BẪY TÂM LÝ',
    tagline: 'Đừng tin vào mắt mình',
    minScore: 12,
    accent: '#c58bff',
    sky: ['#4b3a8f', '#c78bd6'],
    hills: ['#6b4f9e', '#4e3a7a'],
    night: 0.45,
    speed: [195, 210],
    gap: [152, 142],
    moveAmp: [28, 40],
    spacing: 220,
    weights: { static: 0.3, moving_vertical: 0.25, fakeout_gap: 0.3, decoy_bait: 0.15 },
    fakeoutVariants: { squeeze: 0.4, jaw: 0.35, shift: 0.25 },
    pickupChance: 0.45,
    bpm: 120,
    beatVolume: 0.05,
  },
  {
    id: 'chaos',
    label: '🌀 HỖN LOẠN CÓ KIỂM SOÁT',
    tagline: 'Loạn thật — nhưng luôn có đường',
    minScore: 20,
    accent: '#ff4d6d',
    sky: ['#1b1446', '#5a2a7a'],
    hills: ['#3a2a63', '#2a1d4a'],
    night: 1,
    speed: [212, 235],
    gap: [142, 134],
    moveAmp: [36, 48],
    spacing: 225,
    weights: { static: 0.18, moving_vertical: 0.3, fakeout_gap: 0.34, decoy_bait: 0.18 },
    fakeoutVariants: { squeeze: 0.3, jaw: 0.35, shift: 0.35 },
    pickupChance: 0.5,
    bpm: 140,
    beatVolume: 0.07,
  },
];

export const RULES = {
  openingStatics: 2, // 2 ống đầu mỗi ván luôn là static
  noBackToBackTraps: true, // không 2 bẫy (fakeout/decoy) liền nhau
  lastStageRampScore: 12, // stage cuối tăng dần trong 12 điểm rồi giữ nguyên
};

// ───────────────────────── Vật phẩm rủi ro ─────────────────────────

export const PICKUPS = {
  RADIUS: 10,
  kinds: {
    risk_coin: { value: 2, weight: 3 },
    combo_star: { value: 3, weight: 1 },
  } satisfies Record<PickupKind, { value: number; weight: number }>,
  placement: { lip: 0.5, offpath: 0.5 }, // cho ống thường; ống fakeout dùng 'trap'
  lipClearance: 4, // vật phẩm "lip" cách mép ống chừng này px
  offpathOffset: [55, 100] as Range, // lệch khỏi đường bay tự nhiên
  trapLead: 70, // vật phẩm "trap" đặt trước ống fakeout chừng này px
  combo: {
    bonusPerStep: 1, // mỗi lần ăn liên tiếp +1 điểm thưởng
    maxBonus: 3,
    baitMissBreaksCombo: false, // né mồi nhử thì không mất combo (công bằng)
  },
  greed: {
    window: 0.8, // chết trong 0.8s sau khi nhặt vật phẩm PHẢI ĐI VÒNG → "tham ăn"
    radius: 72, // chết khi đang lao về vật phẩm chưa nhặt trong bán kính này → "lao theo đồ"
    streakWindow: 1.5, // chết trong 1.5s sau khi đứt combo (≥2, có ≥1 lần đi vòng) → "lost_streak"
    detour: 40, // vật phẩm cách đường bay an toàn (tâm khe thật) > 40px = phải đi vòng mới lấy được
    lean: 24, // chim lệch khỏi đường bay ≥ 24px về phía vật phẩm = đang lao theo
  },
};

// ───────────────────────── An toàn / công bằng ─────────────────────────

export const SAFETY = {
  comfortableTapsPerSec: 4, // tốc độ tap "thoải mái" dùng để tính tốc độ leo tối đa
  margin: 0.8, // chỉ dùng 80% khả năng lý thuyết
  minTimeBetween: 0.8, // giây tối thiểu giữa 2 ống → spacing tự nới theo tốc độ
  minGapExtra: 22, // khe tối thiểu = biên độ 1 cú vỗ + đường kính hitbox + chừng này
  maxCenterDelta: 175, // chênh lệch tâm khe tối đa giữa 2 ống liên tiếp (cảm giác)
};
