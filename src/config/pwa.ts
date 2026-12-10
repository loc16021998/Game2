/** Cấu hình PWA phía client (banner cài đặt, cập nhật). */
export const PWA = {
  /** Chỉ gợi ý cài khi người chơi đã chơi ≥ N ván (người quay lại), không làm phiền lần đầu. */
  INSTALL_MIN_RUNS: 3,
  /** Bấm ✕ → ẩn gợi ý trong N ngày. */
  INSTALL_SNOOZE_DAYS: 7,
  STORAGE_SNOOZE: 'flapRoast.installSnoozeUntil',
  /** Kiểm tra bản mới khi quay lại tab, tối đa mỗi N phút. */
  UPDATE_CHECK_MIN: 10,
} as const;
