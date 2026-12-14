import { AUDIO_MIX, SFX, comboPitch } from '../config/sfx';
import { SynthEngine, type AudioCtxFactory } from './SynthEngine';

const cents = (c: number) => Math.pow(2, c / 1200);
const rand = (a: number, b: number) => a + Math.random() * (b - a);

const browserCtx: AudioCtxFactory = () => {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AC ? new AC() : null;
};

/**
 * Hiệu ứng âm thanh tổng hợp bằng Web Audio API — không cần file âm thanh.
 * Công thức từng tiếng ở đây, thông số ở src/config/sfx.ts, lõi phát / chống tràn node ở SynthEngine.ts.
 * AudioContext chỉ được tạo / resume sau thao tác người dùng (chính sách autoplay iOS / Android).
 */
export class Sfx {
  private readonly eng: SynthEngine;
  /** âm lượng hiệu ứng người chơi chọn 0..1 */
  private volume = 0.8;
  private musicVolume = 0.6;
  private suspendedByApp = false;
  /** đang chờ resume() xong (ngay trong lần chạm đầu) */
  private resuming = false;
  private lastFlapT = -1;

  private _muted: boolean;

  constructor(muted: boolean, factory: AudioCtxFactory = browserCtx) {
    this._muted = muted;
    this.eng = new SynthEngine(factory);
  }

  get muted(): boolean {
    return this._muted;
  }

  // ───────────────────────── mở khoá / vòng đời ─────────────────────────

  /** Gọi trong mọi handler input. An toàn khi gọi nhiều lần. */
  unlock(): void {
    const e = this.eng;
    if (!e.ctx) {
      if (!e.create(this.masterGain, this.sfxGain, this.musicGain)) return;
      const ctx = e.ctx!;
      // iOS: phát 1 mẫu im lặng ngay trong thao tác đầu tiên → "mở khoá" đường ra loa
      const silent = ctx.createBufferSource();
      silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      silent.connect(ctx.destination);
      silent.start(0);
    }
    const ctx = e.ctx!;
    // iOS Safari: sau khi chuyển app / có cuộc gọi, state = 'interrupted' → resume mọi trạng thái khác running
    if (ctx.state !== 'running' && !this.suspendedByApp && !this.resuming) {
      this.resuming = true;
      void ctx
        .resume()
        .catch(() => undefined)
        .finally(() => (this.resuming = false));
    }
  }

  /**
   * Tự mở âm thanh ở MỌI thao tác người dùng (capture, passive: chạy trước mọi handler, không chặn gì).
   * iOS chỉ chấp nhận touchend / click; Android / desktop nhận pointerdown / keydown.
   * Âm thanh chạy rồi thì vẫn để listener (rất rẻ) — để tự mở lại khi iOS "interrupted" sau cuộc gọi / chuyển app.
   */
  installAutoUnlock(target: Document = document): void {
    const h = (): void => {
      if (!this.running) this.unlock();
    };
    for (const t of ['pointerdown', 'touchend', 'click', 'keydown'] as const) target.addEventListener(t, h, { capture: true, passive: true });
  }

  /** Âm thanh đã chạy thật. */
  get running(): boolean {
    return this.eng.ctx?.state === 'running';
  }

  /** Tab ẩn / chuyển app: tắt hẳn audio để không kêu nền và tiết kiệm pin. */
  suspend(): void {
    const ctx = this.eng.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.suspendedByApp = true;
    void ctx.suspend().catch(() => undefined);
  }

  /** Quay lại: cho phép resume ở lần input tiếp theo (iOS cần thao tác người dùng). */
  allowResume(): void {
    this.suspendedByApp = false;
  }

  // ───────────────────────── âm lượng / tắt tiếng ─────────────────────────

  private get masterGain(): number {
    return this._muted ? 0 : 1;
  }
  private get sfxGain(): number {
    return AUDIO_MIX.SFX_VOLUME * this.volume;
  }
  private get musicGain(): number {
    return AUDIO_MIX.MUSIC_VOLUME * this.musicVolume;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.eng.ramp(this.eng.sfxBus, this.sfxGain);
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    this.eng.ramp(this.eng.musicBus, this.musicGain, 0.05);
  }

  /** Tắt tiếng = masterGain về 0 → hiệu ứng + nhạc cùng tắt / bật, đồng bộ với nút 🔊. */
  setMuted(m: boolean): void {
    this._muted = m;
    this.eng.ramp(this.eng.master, this.masterGain);
  }

  /** Nhạc nền có kêu không (không tắt tiếng, âm lượng nhạc > 0). */
  get musicAudible(): boolean {
    return !this._muted && this.musicVolume > 0;
  }

  /** Cho Music: context đang chạy + đầu ra kênh nhạc; null nếu chưa sẵn sàng. */
  musicOutput(): { ctx: AudioContext; out: GainNode } | null {
    const e = this.eng;
    if (!e.ctx || !e.musicBus || e.ctx.state !== 'running') return null;
    return { ctx: e.ctx, out: e.musicBus };
  }

  /** Số voice hiệu ứng đang kêu (debug / test). */
  get activeVoices(): number {
    return this.eng.activeVoices;
  }

  // ───────────────────────── 5 nhóm tiếng chính ─────────────────────────

  /** 1. Vỗ cánh: gió ngắn + "phụp" mềm, lệch cao độ ngẫu nhiên nhỏ; tap dồn thì nhỏ lại. */
  flap(): void {
    const v = this.voice('flap');
    if (!v) return;
    const P = SFX.flap;
    const now = this.eng.ctx!.currentTime;
    const duck = now - this.lastFlapT < 0.12 ? P.rapidDuck : 1;
    this.lastFlapT = now;
    const j = cents(rand(-P.jitterCents, P.jitterCents));
    this.eng.noise(v, { filter: 'bandpass', f0: P.airFreq[0] * j, f1: P.airFreq[1] * j, q: P.airQ, dur: P.airDur, vol: P.airVol * duck });
    this.eng.tone(v, { f0: P.bodyFreq[0] * j, f1: P.bodyFreq[1] * j, dur: P.bodyDur, vol: P.bodyVol * duck, type: 'sine' });
  }

  /** 2. Báo động bẫy: "tạch" + 2 nốt kim loại đi lên. Phát 1 lần ở đầu pha báo động. */
  trapTelegraph(): void {
    const v = this.voice('trap_telegraph');
    if (!v) return;
    const P = SFX.trap_telegraph;
    this.eng.noise(v, { filter: 'highpass', f0: 3000, dur: 0.025, vol: P.clickVol });
    P.notes.forEach((f, i) => {
      const delay = i * P.step;
      this.eng.tone(v, { f0: f, dur: P.noteDur, vol: P.vol, type: P.wave, delay });
      this.eng.tone(v, { f0: f * P.shimmerRatio, dur: P.noteDur * 0.6, vol: P.shimmerVol, type: 'sine', delay });
    });
  }

  /** @deprecated giữ tên cũ — dùng trapTelegraph() */
  warn(): void {
    this.trapTelegraph();
  }

  /** 3. Sát nút: "vút" gió doppler + ánh kim nhỏ; chuỗi sát nút nâng cao độ có trần. */
  nearMiss(streak = 1): void {
    const v = this.voice('near_miss');
    if (!v) return;
    const P = SFX.near_miss;
    const m = Math.pow(2, (Math.min(Math.max(0, streak - 1), P.streakCap) * P.streakSemis) / 12);
    this.eng.noise(v, { filter: 'bandpass', f0: P.sweep[0] * m, f1: P.sweep[1] * m, q: P.q, dur: P.dur, vol: P.vol, attack: 0.02 });
    this.eng.tone(v, { f0: P.glint * m, dur: 0.09, vol: P.glintVol, type: 'sine', delay: 0.03 });
  }

  /** Xu thường: 2 nốt, cao dần theo combo (trần SFX.combo.capSemis). */
  coin(combo: number): void {
    const v = this.voice('coin');
    if (!v) return;
    const P = SFX.coin;
    const m = comboPitch(combo);
    this.eng.tone(v, { f0: P.notes[0] * m, dur: P.dur[0], vol: P.vol, type: P.wave });
    this.eng.tone(v, { f0: P.notes[1] * m, dur: P.dur[1], vol: P.vol, type: P.wave, delay: P.step });
  }

  /** 4. Vật phẩm rủi ro cao / combo: arpeggio trưởng đi lên + lấp lánh, cao dần theo combo (có trần). */
  riskPickup(combo: number): void {
    const v = this.voice('risk_pickup');
    if (!v) return;
    const P = SFX.risk_pickup;
    const m = comboPitch(combo);
    P.notes.forEach((f, i) => {
      const delay = i * P.step;
      const last = i === P.notes.length - 1;
      this.eng.tone(v, { f0: f * m, dur: last ? P.noteDur * 2 : P.noteDur, vol: P.vol, type: P.wave, delay });
      this.eng.tone(v, { f0: f * m * 2, dur: P.noteDur * 0.7, vol: P.sparkleVol, type: 'sine', delay });
    });
  }

  /** Ngôi sao combo: cùng arpeggio sáng như đồ rủi ro. */
  star(combo: number): void {
    this.riskPickup(combo);
  }

  /** 5a. Va chạm: "bộp" trầm có rung hoạt hình + tiếng nứt ngắn. */
  hit(): void {
    this.bonk();
  }

  bonk(): void {
    const v = this.voice('bonk');
    if (!v) return;
    const P = SFX.bonk;
    this.eng.noise(v, { filter: 'lowpass', f0: P.crackCutoff, dur: P.crackDur, vol: P.crackVol });
    this.eng.tone(v, {
      f0: P.body[0],
      f1: P.body[1],
      dur: P.bodyDur,
      vol: P.bodyVol,
      type: 'sine',
      attack: 0.003,
      vibrato: { hz: P.wobbleHz, cents: P.wobbleDepth * 1200 },
    });
    this.fail();
  }

  /** 5b. Thua: 3 nốt "rớt nhịp" + trượt xuống (kèn đồ chơi), tắt trước khi được chơi lại. */
  fail(): void {
    const v = this.voice('fail');
    if (!v) return;
    const P = SFX.fail;
    P.notes.forEach((f, i) => {
      const last = i === P.notes.length - 1;
      this.eng.tone(v, {
        f0: f,
        f1: last ? f * P.slideTo : undefined,
        glide: last ? P.slideDur : undefined,
        dur: last ? P.slideDur + 0.04 : P.noteDur,
        vol: P.vol,
        type: P.wave,
        lowpass: P.lowpass,
        delay: P.delay + i * P.step,
        vibrato: last ? { hz: P.vibratoHz, cents: P.vibratoCents } : undefined,
      });
    });
  }

  /** Chơi lại ngay: cắt tiếng thua còn đang kêu (không đè lên ván mới). */
  cancelFail(): void {
    this.eng.cancel('fail');
  }

  /** Tiếng thua đã gộp vào bonk() (phát ngay lúc va chạm) — giữ hàm cho tương thích, không kêu thêm. */
  gameOver(): void {}

  // ───────────────────────── các tiếng phụ (giữ như trước) ─────────────────────────

  score(): void {
    this.tones('score', [[880, 880, 0.07, 'sine', 0.28], [1320, 1320, 0.14, 'sine', 0.28, 0.07]]);
  }

  /** Chuyển nhịp nhẹ khi sang stage mới — mềm, không giật mình. */
  stageUp(): void {
    this.tones('stage', [[523, 523, 0.22, 'sine', 0.16, 0.08], [784, 784, 0.32, 'sine', 0.14, 0.2], [1047, 1047, 0.4, 'sine', 0.1, 0.32]]);
  }

  comboLost(): void {
    this.tones('combo_lost', [[520, 260, 0.18, 'triangle', 0.12]]);
  }

  /** Beat nền rất nhỏ ở các stage sau. */
  beat(vol: number): void {
    this.tones('beat', [[95, 45, 0.14, 'sine', vol]]);
  }

  /** Mở khóa danh hiệu / huy hiệu: chuông nhẹ. */
  badge(): void {
    this.tones('badge', [[659, 659, 0.22, 'triangle', 0.14], [880, 880, 0.22, 'triangle', 0.14, 0.09], [1319, 1319, 0.22, 'triangle', 0.14, 0.18], [1760, 1760, 0.35, 'sine', 0.06, 0.3]]);
  }

  /** Xác nhận copy / chia sẻ. */
  pop(): void {
    this.tones('pop', [[660, 990, 0.08, 'sine', 0.12]]);
  }

  /** Mốc mỗi 10 điểm: 2 nốt chuông ngắn, nhỏ hơn tiếng lên stage. */
  milestone(): void {
    this.tones('milestone', [[1047, 1047, 0.1, 'triangle', 0.1], [1568, 1568, 0.18, 'triangle', 0.08, 0.07]]);
  }

  /** Chim rơi chạm đất sau khi thua: tiếng "bịch" trầm, ngắn. */
  thud(): void {
    const v = this.voice('thud');
    if (!v) return;
    this.eng.noise(v, { filter: 'lowpass', f0: 500, dur: 0.1, vol: 0.25 });
    this.eng.tone(v, { f0: 120, f1: 60, dur: 0.12, vol: 0.22 });
  }

  /** Câu cà khịa "đóng dấu" lên thẻ thua: cộp + nháy hài. */
  stamp(): void {
    const v = this.voice('stamp');
    if (!v) return;
    this.eng.noise(v, { filter: 'lowpass', f0: 900, dur: 0.06, vol: 0.3 });
    this.eng.tone(v, { f0: 330, f1: 220, dur: 0.08, vol: 0.08, type: 'square' });
    this.eng.tone(v, { f0: 880, f1: 1320, dur: 0.07, vol: 0.07, delay: 0.09 });
  }

  // ───────────────────────── primitives ─────────────────────────

  /** Voice mới nếu âm thanh sẵn sàng (không tắt tiếng, context đang chạy / đang resume ở lần chạm đầu). */
  private voice(key: string) {
    const ctx = this.eng.ctx;
    if (this._muted || !ctx) return null;
    // lần chạm đầu: context vừa tạo, resume() chưa xong → vẫn lên lịch (kêu ngay khi chạy) thay vì nuốt mất tiếng vỗ cánh đầu
    if (ctx.state !== 'running' && !this.resuming) return null;
    return this.eng.begin(key);
  }

  /** [f0, f1, dur, type, vol, delay?] */
  private tones(key: string, list: [number, number, number, OscillatorType, number, number?][]): void {
    const v = this.voice(key);
    if (!v) return;
    for (const [f0, f1, dur, type, vol, delay] of list) this.eng.tone(v, { f0, f1, dur, type, vol, delay });
  }
}
