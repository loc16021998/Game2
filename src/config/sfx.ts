/**
 * BẢNG THÔNG SỐ ÂM THANH — mọi tiếng đều tổng hợp bằng Web Audio API (không có file âm thanh).
 * Chỉnh số ở đây rồi F5 là nghe thấy ngay. Đơn vị: tần số Hz, thời gian giây, âm lượng 0..1 (trước master).
 *
 * Sơ đồ:  voice ─┐
 *         voice ─┼─ sfxBus (âm lượng hiệu ứng) ─┐
 *         …     ─┘                              ├─ masterGain (tắt tiếng = 0) ─ limiter ─ loa
 *         nhạc nền ─ musicBus (âm lượng nhạc) ──┘
 */
export const AUDIO_MIX = {
  SFX_VOLUME: 0.5, // trần âm lượng hiệu ứng (nhân với thanh trượt người chơi 0..1)
  MUSIC_VOLUME: 0.32, // trần âm lượng nhạc nền
  MUTE_FADE: 0.02, // s — tắt / bật tiếng mượt (không "bụp")
  // bộ giới hạn cuối đường ra: nhiều tiếng chồng nhau không vượt ngưỡng → không rè / méo
  LIMITER: { threshold: -6, knee: 6, ratio: 12, attack: 0.003, release: 0.12 },
  MAX_VOICES: 24, // tổng số nguồn phát cùng lúc; vượt → cắt nhanh tiếng cũ nhất (fade 5ms)
} as const;

/**
 * Chống tràn node khi tap / va chạm liên tục, theo từng nhóm tiếng:
 *  gap   — khoảng cách tối thiểu giữa 2 lần phát (s); gọi dày hơn → bỏ qua lần mới
 *  voices — số lần phát cùng nhóm được kêu chồng nhau; vượt → cắt lần cũ nhất của nhóm
 */
export const SFX_LIMITS: Record<string, { gap: number; voices: number }> = {
  flap: { gap: 0.035, voices: 3 },
  trap_telegraph: { gap: 0.25, voices: 1 },
  near_miss: { gap: 0.12, voices: 2 },
  coin: { gap: 0.03, voices: 3 },
  risk_pickup: { gap: 0.05, voices: 2 },
  bonk: { gap: 0.2, voices: 1 },
  fail: { gap: 0.3, voices: 1 },
};

/** Tham số từng tiếng. */
export const SFX = {
  /** 1. Vỗ cánh: luồng gió ngắn (noise qua bandpass quét xuống) + "phụp" thân mềm — không còn sóng vuông chói. */
  flap: {
    airFreq: [2600, 900] as const, // tâm bandpass quét từ → tới
    airQ: 1.2,
    airVol: 0.4,
    airDur: 0.075,
    bodyFreq: [300, 520] as const, // "phụp" sine trượt lên nhẹ
    bodyVol: 0.14,
    bodyDur: 0.06,
    jitterCents: 45, // biến thiên cao độ ngẫu nhiên ±45 cent mỗi lần (tap nhanh không lặp y hệt)
    rapidDuck: 0.65, // tap dồn (< 0,12s từ lần trước) → nhỏ lại còn 65%
  },
  /** 2. Báo động bẫy: 2 nốt "ti-TING" kim loại đi lên, rõ nhưng ngắn (~0,2s), phát 1 lần đầu pha báo động. */
  trap_telegraph: {
    notes: [1046.5, 1568] as const, // C6 → G6
    step: 0.075, // s giữa 2 nốt
    noteDur: 0.11,
    vol: 0.13,
    wave: 'triangle' as OscillatorType,
    shimmerRatio: 2.76, // bồi âm kim loại (tỉ lệ không nguyên)
    shimmerVol: 0.04,
    clickVol: 0.08, // tiếng "tạch" mở đầu cho dễ nghe trên loa điện thoại
  },
  /** 3. Sát nút: "vút" gió quét cao → thấp (doppler) + ánh kim rất nhỏ. */
  near_miss: {
    sweep: [5200, 1400] as const,
    q: 2.2,
    dur: 0.16,
    vol: 0.26,
    glint: 2349, // D7
    glintVol: 0.07,
    streakSemis: 1, // mỗi lần sát nút liên tiếp nâng 1 bán cung…
    streakCap: 4, // …tối đa 4 bán cung
  },
  /** Xu thường: 2 nốt ngắn, cao độ theo combo. */
  coin: {
    notes: [987.8, 1318.5] as const, // B5 → E6
    step: 0.055,
    dur: [0.06, 0.16] as const,
    vol: 0.1,
    wave: 'triangle' as OscillatorType,
  },
  /** 4. Vật phẩm rủi ro / combo: arpeggio trưởng đi lên sáng + nốt "đuôi" lấp lánh. */
  risk_pickup: {
    notes: [783.99, 987.77, 1174.66, 1567.98] as const, // G5 B5 D6 G6
    step: 0.045,
    noteDur: 0.12,
    vol: 0.12,
    wave: 'triangle' as OscillatorType,
    sparkleVol: 0.05, // sine quãng 8 phía trên mỗi nốt
  },
  /** Cao độ theo combo (xu, sao, đồ rủi ro): +semisPerCombo bán cung mỗi bậc, trần capSemis. */
  combo: {
    semisPerCombo: 1,
    capSemis: 7, // tối đa +7 bán cung (quãng 5) — không lên tới mức chói
  },
  /** 5a. Va chạm: "bộp" trầm gọn (sine quét xuống) + tiếng nứt ngắn (noise lowpass). */
  bonk: {
    body: [190, 58] as const,
    bodyDur: 0.16,
    bodyVol: 0.34,
    crackCutoff: 1800,
    crackDur: 0.07,
    crackVol: 0.42,
    wobbleHz: 22, // rung "boing" hoạt hình trên thân tiếng
    wobbleDepth: 0.06,
  },
  /** 5b. Thua: "huýt sáo rơi" hài hước ngắn, phát ngay sau va chạm — tắt hẳn trước khi được chơi lại. */
  fail: {
    delay: 0.12, // s sau bonk
    notes: [622.25, 587.33, 554.37] as const, // Eb5 → D5 → Db5: "rớt nhịp" nửa cung
    step: 0.1,
    noteDur: 0.11,
    slideTo: 0.55, // nốt cuối trượt xuống còn 55% tần số
    slideDur: 0.24,
    vol: 0.1,
    wave: 'square' as OscillatorType,
    lowpass: 1600, // làm tròn sóng vuông → giọng "kèn đồ chơi", không chói
    vibratoHz: 7,
    vibratoCents: 35,
  },
} as const;

/** Hệ số cao độ theo combo (combo 0/1 → 1). */
export function comboPitch(combo: number): number {
  const s = Math.min(Math.max(0, combo - 1) * SFX.combo.semisPerCombo, SFX.combo.capSemis);
  return Math.pow(2, s / 12);
}
