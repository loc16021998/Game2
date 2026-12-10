/**
 * NHẠC NỀN TỰ SINH (Phase 9) — chỉ là dữ liệu, chỉnh thoải mái. Không cần file âm thanh.
 *  - Vòng 4 ô nhịp, mỗi ô 1 hợp âm (số = nửa cung so với nốt gốc ROOT_HZ).
 *  - Mỗi stage (0..3) nhanh hơn và thêm lớp nhạc: bass → arpeggio → trống → giai điệu.
 *  - Đổi stage áp dụng ở đầu ô nhịp kế tiếp để không bị lệch phách.
 */
export const MUSIC = {
  /** A2 */
  ROOT_HZ: 110,
  /** Am – F – C – G */
  CHORDS: [
    [0, 3, 7],
    [-4, 0, 3],
    [3, 7, 10],
    [-2, 2, 5],
  ] as readonly (readonly number[])[],
  /** Giai điệu 16 bước / ô nhịp cho stage cuối (null = nghỉ), nửa cung so với ROOT + 24 */
  LEAD: [0, null, 3, null, 7, null, 10, 7, 12, null, 10, null, 7, null, 3, 5] as readonly (number | null)[],
  STAGES: [
    { bpm: 104, bass: 0.16, arp: 0, hat: 0.035, kick: 0, snare: 0, lead: 0 },
    { bpm: 114, bass: 0.16, arp: 0.045, hat: 0.04, kick: 0, snare: 0, lead: 0 },
    { bpm: 126, bass: 0.17, arp: 0.05, hat: 0.045, kick: 0.5, snare: 0.12, lead: 0 },
    { bpm: 140, bass: 0.18, arp: 0.05, hat: 0.05, kick: 0.55, snare: 0.14, lead: 0.05 },
  ],
  /** giây lên tiếng / tắt dần */
  FADE_IN: 0.6,
  FADE_OUT: 0.35,
} as const;
