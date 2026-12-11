/**
 * HIỆU ỨNG MÀN HÌNH — rung / chớp / chuyển cảnh. Chỉ là số liệu, chỉnh thoải mái.
 *
 * shake: mô hình "trauma" 0..1 → độ lệch = MAX_OFFSET · trauma² · nhiễu mượt (không giật từng frame).
 *        trauma giảm tuyến tính theo DECAY/giây → rung luôn tắt dần, không kéo dài gây chóng mặt.
 * flash: lớp màu phủ toàn màn hình, opacity giảm theo easeOut trong `dur` giây.
 */
export interface FlashSpec {
  color: string; // 'r,g,b'
  alpha: number; // opacity đỉnh 0..1
  dur: number; // giây
}

export interface FxPreset {
  shake?: number; // trauma cộng thêm 0..1
  flash?: FlashSpec;
}

export const SCREEN_FX = {
  MAX_OFFSET: 9, // px logic (màn 360×640) khi trauma = 1
  MAX_ANGLE: 0.012, // rad — xoay rất nhẹ cho cảm giác "nặng", = 0 nếu không thích
  DECAY: 1.9, // trauma / giây
  NOISE_HZ: 26, // tần số nhiễu rung
  /** prefers-reduced-motion: nhân biên độ / thời lượng */
  REDUCED: { shake: 0.12, flashAlpha: 0.35, flashDur: 0.6 },
  /** Chuyển cảnh (giây). Over → Playing giữ rất nhanh để "Chơi lại" tức thì. */
  TRANSITION: { titleOut: 0.22, overIn: 0.28, restartIn: 0.18 },
} as const;

const WHITE = '255,255,255';
const RED = '255,64,96';
const GOLD = '255,214,90';
const PINK = '255,140,230';

export const FX_PRESETS = {
  hit_static: { shake: 0.75, flash: { color: WHITE, alpha: 0.7, dur: 0.28 } },
  hit_moving: { shake: 0.75, flash: { color: WHITE, alpha: 0.7, dur: 0.28 } },
  hit_trap: { shake: 0.9, flash: { color: RED, alpha: 0.55, dur: 0.36 } },
  fell_bottom: { shake: 0.6, flash: { color: WHITE, alpha: 0.45, dur: 0.24 } },
  hit_ceiling: { shake: 0.5, flash: { color: WHITE, alpha: 0.45, dur: 0.22 } },
  greedy: { flash: { color: GOLD, alpha: 0.35, dur: 0.4 } }, // cộng thêm khi chết vì tham
  groundThud: { shake: 0.3 },
  coin: { flash: { color: GOLD, alpha: 0.1, dur: 0.14 } },
  star: { shake: 0.12, flash: { color: PINK, alpha: 0.18, dur: 0.2 } },
  fakeoutWarn: { shake: 0.08 },
  stageUp: { shake: 0.22, flash: { color: WHITE, alpha: 0.16, dur: 0.3 } },
  /** mở màn stage cuối (20+ "Hỗn loạn") — "boss" */
  chaosStart: { shake: 0.42, flash: { color: RED, alpha: 0.22, dur: 0.45 } },
  godHit: { flash: { color: RED, alpha: 0.25, dur: 0.2 } },
} satisfies Record<string, FxPreset>;

export type FxName = keyof typeof FX_PRESETS;

/**
 * RUNG CẢM ỨNG (navigator.vibrate — Android Chrome; iOS Safari không hỗ trợ).
 * Số = mili-giây rung, mảng = [rung, nghỉ, rung, …]. Giữ thật ngắn để không khó chịu.
 * Không rung khi vỗ cánh (quá dày, gây mỏi tay).
 */
export const HAPTICS = {
  hit: [35],
  trap: [20, 40, 45],
  coin: [8],
  /** thoát chết sát nút — chỉ một "tích" rất nhẹ */
  nearMiss: [5],
  star: [10, 30, 12],
  stageUp: [14, 60, 14],
  newBest: [20, 40, 20, 40, 60],
  ui: [6],
} as const satisfies Record<string, readonly number[]>;

export type HapticKind = keyof typeof HAPTICS;
