/**
 * ĐIỀU KHIỂN & CẢM GIÁC — mọi thông số vật lý, góc xoay, input và nhịp thua / chơi lại ở MỘT chỗ.
 * Hướng dẫn chỉnh + các mốc cần test trên điện thoại: docs/tinh-chinh-dieu-khien.md
 *
 * Đơn vị: px là pixel logic của khung 360×640 (không phụ thuộc độ phân giải máy), giây, rad.
 * Hitbox KHÔNG nằm ở đây (BIRD.HITBOX_SCALE trong balance.ts): góc xoay / co giãn chỉ là hình vẽ,
 * va chạm luôn là hình tròn bán kính RADIUS × HITBOX_SCALE quanh tâm chim → công bằng ở mọi góc nghiêng.
 *
 * ⚠ PHYSICS ảnh hưởng độ khó: safety.ts suy ra khe nhỏ nhất / tốc độ leo từ đây. Đổi PHYSICS → chạy lại bot mô phỏng.
 *   FEEL chỉ đổi cảm nhận (hình, tiếng, nhịp UI) — chỉnh thoải mái.
 */

export const PHYSICS = {
  /** Trọng lực lúc RƠI (vy ≥ 0), px/s². Lớn hơn = rơi "nặng", phải tap dày hơn. */
  GRAVITY: 1500,
  /**
   * Trọng lực lúc ĐANG BAY LÊN (vy < 0), px/s². Lớn hơn GRAVITY → cú bật lên nhanh, dứt khoát rồi "treo" ngắn ở đỉnh.
   * Độ cao 1 cú vỗ = FLAP_VY² / (2·GRAVITY_UP) = 445²/3200 ≈ 61,9px; lên đỉnh sau 445/1600 ≈ 0,278s.
   */
  GRAVITY_UP: 1600,
  /**
   * Vận tốc dọc NGAY SAU mỗi cú tap (px/s, âm = lên).
   * Tap lúc đang rơi: vận tốc được ĐẶT LẠI bằng giá trị này (không cộng dồn) → mọi cú tap cho cùng một đường bay,
   * dù đang rơi nhanh hay chậm, đang lên hay xuống → dễ đoán, dễ kiểm soát. Tap dồn dập = leo đều, không "phóng tên lửa".
   */
  FLAP_VY: -445,
  /** Vận tốc rơi tối đa (maxFallSpeed), px/s. Thấp hơn = rơi "bồng bềnh", cao hơn = rơi cắm. Đạt sau 620/1500 ≈ 0,41s rơi tự do. */
  MAX_FALL: 620,
  /** Bước vật lý cố định (giây). Giữ nguyên: thử thách ngày / thách đấu / replay dựa vào nó để giống hệt nhau trên mọi máy. */
  STEP: 1 / 120,
  /**
   * Khung hình dài nhất được "chạy bù" (giây). Khung bị khựng lâu hơn (GC, kéo thanh thông báo, máy yếu)
   * thì game chậm lại một nhịp thay vì chạy dồn nhiều bước → chim không tụt / ống không lao tới đột ngột.
   */
  MAX_FRAME_DT: 0.05,
  /**
   * Vẽ bù phần thời gian lẻ chưa đủ 1 bước vật lý (≤ 1/120s): ống, đất, chim được vẽ đúng vị trí "lúc này"
   * → màn 90 Hz / 144 Hz và khung hình lệch nhịp không bị giật lăn tăn. Chỉ ảnh hưởng hình vẽ, không đụng va chạm.
   */
  RENDER_LEAD: true,
} as const;

export const FEEL = {
  // ── Góc xoay theo vận tốc dọc (lerp theo deltaTime: rot += (đích − rot)·(1 − e^(−rate·dt))) ──
  /** Góc ngẩng khi đang bay lên (rad, âm = ngẩng). −0,42 ≈ 24°. */
  TILT_UP: -0.42,
  /** Góc chúc tối đa khi rơi hết tốc (rad). 1,4 ≈ 80°. */
  TILT_DIVE: 1.4,
  /** Rơi chậm hơn mức này (px/s) đầu vẫn ~ngang → quanh đỉnh cú vỗ chưa chúc, đọc rõ "sắp rơi". */
  TILT_HOLD_VY: 140,
  /** Tốc độ xoay về góc đích khi bay lên (1/s): 24 → ~90% góc sau 0,1s (gần như tức thì). */
  TILT_RATE_UP: 24,
  /** Tốc độ xoay khi rơi (1/s): 7,5 → chúc dần, mượt. Từ HOLD_VY tới MAX_FALL chúc theo k² (đầu êm, cuối dứt khoát). */
  TILT_RATE_DOWN: 7.5,
  /** Lúc chạm: kéo ngay phần này của góc về phía ngẩng (0..1) → khung hình kế tiếp đã thấy cú vỗ. */
  TILT_SNAP: 0.55,
  /** Co giãn thân khi vỗ (tỉ lệ) và thời gian hồi (giây) — chỉ hình vẽ. */
  SQUASH: 0.12,
  SQUASH_TIME: 0.14,

  // ── Input ──
  /** Đếm ngược "tiếp tục" sau tạm dừng (giây). */
  RESUME_COUNTDOWN: 0.9,
  /** Chạm trong khoảng này (giây) trước khi đếm ngược hết → giữ lại, vỗ cánh đúng lúc chơi tiếp. */
  RESUME_BUFFER: 0.25,

  // ── Nhịp thua → chơi lại ──
  /** Khựng khung hình lúc va chạm (giây). */
  HIT_STOP: 0.07,
  /** Cú rơi sau khi chết nhanh hơn × lần (chỉ hình ảnh) → bảng thua hiện sớm. */
  DEATH_FALL_G: 1.45,
  /** Chim nằm đất bao lâu (giây) trước khi hiện bảng thua. */
  DEATH_REST: 0.3,
  /** Khóa chạm sau khi bảng thua hiện (giây) — chống chơi lại nhầm. Thanh khóa trên nút Chơi lại chạy đúng thời gian này. */
  RETRY_LOCK: 0.35,
  /** Đang tap dồn (2 lần chạm cách nhau < chừng này giây) thì chưa tính là Chơi lại. */
  RETRY_MASH_GAP: 0.13,

  // ── Thoát chết sát nút (chỉ phản hồi, không cộng điểm) ──
  /** Khoảng hở nhỏ nhất hitbox ↔ ống (px) để tính là "sát nút". */
  NEAR_MISS_PX: 5,
  /** Ống di chuyển lên xuống. */
  NEAR_MISS_MOVING_PX: 6,
  /** Bẫy vừa đổi khe (fakeout). */
  NEAR_MISS_TRAP_PX: 9,
  /** Giây tối thiểu giữa 2 lần báo sát nút. */
  NEAR_MISS_COOLDOWN: 0.5,
} as const;
