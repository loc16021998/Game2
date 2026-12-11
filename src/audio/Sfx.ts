/**
 * Hiệu ứng âm thanh tổng hợp bằng Web Audio API — không cần file âm thanh.
 * AudioContext chỉ được tạo/resume sau thao tác người dùng (chính sách autoplay của iOS/Chrome).
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private static readonly VOLUME = 0.5;
  /** âm lượng người chơi chọn 0..1 (nhân với VOLUME) */
  private volume = 0.8;
  /** Phase 9: kênh nhạc nền riêng (âm lượng riêng, vẫn theo nút tắt tiếng) */
  private musicBus: GainNode | null = null;
  private static readonly MUSIC_VOLUME = 0.32;
  private musicVolume = 0.6;

  constructor(private _muted: boolean) {}

  get muted(): boolean {
    return this._muted;
  }

  /** Gọi trong mọi handler input. An toàn khi gọi nhiều lần. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      // bộ giới hạn chung: nhiều tiếng chồng nhau (tap liên tục + nhạc + va chạm) không vượt ngưỡng → không rè
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.12;
      limiter.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = this.gainTarget;
      this.master.connect(limiter);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.musicGain;
      this.musicBus.connect(limiter);
      // iOS: phát 1 mẫu im lặng ngay trong thao tác đầu tiên → "mở khoá" đường ra loa
      const silent = this.ctx.createBufferSource();
      silent.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
      silent.connect(this.ctx.destination);
      silent.start(0);
    }
    // iOS Safari: sau khi chuyển app, state = 'interrupted' (không phải 'suspended') → resume mọi trạng thái khác running
    if (this.ctx.state !== 'running' && !this.suspendedByApp && !this.resuming) {
      this.resuming = true;
      void this.ctx
        .resume()
        .catch(() => undefined)
        .finally(() => (this.resuming = false));
    }
  }

  private suspendedByApp = false;
  /** đang chờ resume() xong (ngay trong lần chạm đầu) */
  private resuming = false;

  /** Âm thanh đã chạy thật (để gỡ các listener mở khoá). */
  get running(): boolean {
    return this.ctx?.state === 'running';
  }

  /** Tab ẩn / chuyển app: tắt hẳn audio để không kêu nền và tiết kiệm pin. */
  suspend(): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    this.suspendedByApp = true;
    void this.ctx.suspend().catch(() => undefined);
  }

  /** Quay lại: cho phép resume ở lần input tiếp theo (iOS cần thao tác người dùng). */
  allowResume(): void {
    this.suspendedByApp = false;
  }

  private get gainTarget(): number {
    return this._muted ? 0 : Sfx.VOLUME * this.volume;
  }

  private get musicGain(): number {
    return this._muted ? 0 : Sfx.MUSIC_VOLUME * this.musicVolume;
  }

  setMusicVolume(v: number): void {
    this.musicVolume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(this.musicGain, this.ctx.currentTime, 0.05);
  }

  /** Nhạc nền có kêu không (đã mở audio, không tắt tiếng, âm lượng nhạc > 0). */
  get musicAudible(): boolean {
    return !this._muted && this.musicVolume > 0;
  }

  /** Cho Music: context đang chạy + đầu ra kênh nhạc; null nếu chưa sẵn sàng. */
  musicOutput(): { ctx: AudioContext; out: GainNode } | null {
    if (!this.ctx || !this.musicBus || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.musicBus };
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(this.gainTarget, this.ctx.currentTime, 0.02);
  }

  setMuted(m: boolean): void {
    this._muted = m;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.gainTarget, this.ctx.currentTime, 0.02);
      this.musicBus?.gain.setTargetAtTime(this.musicGain, this.ctx.currentTime, 0.02);
    }
  }

  flap(): void {
    this.tone(380, 720, 0.09, 'square', 0.1);
  }

  score(): void {
    this.tone(880, 880, 0.07, 'sine', 0.28);
    this.tone(1320, 1320, 0.14, 'sine', 0.28, 0.07);
  }

  hit(): void {
    this.noise(0.22, 0.55, 1400);
    this.tone(200, 45, 0.32, 'sawtooth', 0.32);
  }

  /**
   * Thoát chết sát nút: tiếng gió "vút" rất ngắn + ánh kim nhỏ, nhỏ hơn tiếng ghi điểm (không lấn).
   * streak (số lần sát nút liên tiếp trong ván) nâng cao độ nhẹ → chuỗi pha đỉnh nghe "lên tay".
   */
  nearMiss(streak = 1): void {
    const m = 1 + Math.min(streak - 1, 4) * 0.05;
    this.noise(0.12, 0.09, 3200);
    this.tone(1568 * m, 2349 * m, 0.09, 'sine', 0.07, 0.03);
  }

  warn(): void {
    this.tone(1180, 1180, 0.06, 'square', 0.12);
    this.tone(1180, 1180, 0.06, 'square', 0.12, 0.11);
  }

  /** Chuyển nhịp nhẹ khi sang stage mới — mềm, không giật mình. */
  stageUp(): void {
    this.tone(523, 523, 0.22, 'sine', 0.16, 0.08);
    this.tone(784, 784, 0.32, 'sine', 0.14, 0.2);
    this.tone(1047, 1047, 0.4, 'sine', 0.1, 0.32);
  }

  /** Nhặt đồng xu: cao dần theo combo. */
  coin(combo: number): void {
    const m = 1 + Math.min(combo, 6) * 0.06;
    this.tone(988 * m, 988 * m, 0.06, 'square', 0.11);
    this.tone(1319 * m, 1319 * m, 0.18, 'square', 0.11, 0.06);
  }

  /** Nhặt ngôi sao: arpeggio lấp lánh. */
  star(combo: number): void {
    const m = 1 + Math.min(combo, 6) * 0.06;
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f * m, f * m, 0.1, 'triangle', 0.2, i * 0.045));
  }

  comboLost(): void {
    this.tone(520, 260, 0.18, 'triangle', 0.12);
  }

  /** Beat nền rất nhỏ ở các stage sau. */
  beat(vol: number): void {
    this.tone(95, 45, 0.14, 'sine', vol);
  }

  /** Mở khóa danh hiệu / huy hiệu: chuông nhẹ hai nốt. */
  badge(): void {
    [659, 880, 1319].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.14, i * 0.09));
    this.tone(1760, 1760, 0.35, 'sine', 0.06, 0.3);
  }

  /** Xác nhận copy / chia sẻ. */
  pop(): void {
    this.tone(660, 990, 0.08, 'sine', 0.12);
  }

  /** Mốc mỗi 10 điểm: 2 nốt chuông ngắn, nhỏ hơn tiếng lên stage. */
  milestone(): void {
    this.tone(1047, 1047, 0.1, 'triangle', 0.1);
    this.tone(1568, 1568, 0.18, 'triangle', 0.08, 0.07);
  }

  /** Chim rơi chạm đất sau khi thua: tiếng "bịch" trầm, ngắn. */
  thud(): void {
    this.noise(0.1, 0.25, 500);
    this.tone(120, 60, 0.12, 'sine', 0.22);
  }

  /** Câu cà khịa "đóng dấu" lên thẻ thua: cộp + nháy hài. */
  stamp(): void {
    this.noise(0.06, 0.3, 900);
    this.tone(330, 220, 0.08, 'square', 0.08);
    this.tone(880, 1320, 0.07, 'sine', 0.07, 0.09);
  }

  gameOver(): void {
    this.tone(440, 110, 0.55, 'triangle', 0.25);
  }

  // ───────── primitives ─────────

  private ready(): AudioContext | null {
    if (this._muted || !this.ctx || !this.master) return null;
    // lần chạm đầu: context vừa tạo, resume() chưa xong → vẫn lên lịch (kêu ngay khi context chạy) thay vì nuốt mất tiếng vỗ cánh đầu
    if (this.ctx.state !== 'running' && !this.resuming) return null;
    return this.ctx;
  }

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, delay = 0): void {
    const ctx = this.ready();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, vol: number, cutoff: number): void {
    const ctx = this.ready();
    if (!ctx) return;
    if (!this.noiseBuf) {
      const len = ctx.sampleRate * 0.5;
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.master!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
