import { MUSIC } from '../config/music';
import type { Sfx } from './Sfx';

const LOOKAHEAD = 0.12; // giây lên lịch trước
const TICK_MS = 25;

/**
 * Nhạc nền chiptune tự sinh bằng Web Audio — lên lịch trước theo đồng hồ audio (không lệch nhịp khi khung hình giật).
 * Chỉ phát khi đang chơi; tạm dừng / chết → tắt dần.
 */
export class Music {
  private timer = 0;
  private step = 0;
  private nextT = 0;
  private stage = 0;
  private pendingStage = 0;
  private fade: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private ctx: AudioContext | null = null;
  /** muốn phát (đang chơi) — dùng để chờ AudioContext chạy ở lần tap đầu tiên */
  private wanted = false;
  private retry = 0;

  constructor(private readonly sfx: Sfx) {}

  get playing(): boolean {
    return this.timer !== 0;
  }

  /** Bắt đầu từ đầu bài (ván mới). */
  start(stage = 0): void {
    this.stop(0);
    this.wanted = true;
    this.step = 0;
    this.stage = this.pendingStage = Math.max(0, Math.min(MUSIC.STAGES.length - 1, stage));
    this.run();
  }

  /** Tiếp tục sau tạm dừng (giữ vị trí trong bài). */
  resume(): void {
    this.wanted = true;
    if (!this.playing) this.run();
  }

  setStage(i: number): void {
    this.pendingStage = Math.max(0, Math.min(MUSIC.STAGES.length - 1, i));
  }

  stop(fade: number = MUSIC.FADE_OUT): void {
    this.wanted = false;
    clearTimeout(this.retry);
    clearInterval(this.timer);
    this.timer = 0;
    const g = this.fade;
    this.fade = null;
    if (!g || !this.ctx) return;
    const t = this.ctx.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + Math.max(0.01, fade));
    setTimeout(() => g.disconnect(), (fade + 0.3) * 1000);
  }

  private run(): void {
    clearTimeout(this.retry);
    if (!this.wanted || !this.sfx.musicAudible) return; // tắt nhạc → im lặng, không tốn CPU
    const o = this.sfx.musicOutput();
    if (!o) {
      // lần tap đầu: AudioContext vừa tạo, resume() chưa xong → thử lại chút nữa
      this.retry = window.setTimeout(() => this.run(), 120);
      return;
    }
    this.ctx = o.ctx;
    this.fade = o.ctx.createGain();
    this.fade.gain.setValueAtTime(0, o.ctx.currentTime);
    this.fade.gain.linearRampToValueAtTime(1, o.ctx.currentTime + MUSIC.FADE_IN);
    this.fade.connect(o.out);
    this.nextT = o.ctx.currentTime + 0.05;
    this.timer = window.setInterval(() => this.tick(), TICK_MS);
    this.tick();
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || !this.fade) return;
    // tab bị treo lâu → bỏ các nốt đã lỡ, không dồn phát cùng lúc
    if (this.nextT < ctx.currentTime - 0.2) this.nextT = ctx.currentTime + 0.02;
    while (this.nextT < ctx.currentTime + LOOKAHEAD) {
      if (this.step % 16 === 0) this.stage = this.pendingStage;
      this.schedule(this.step, this.nextT);
      this.nextT += 60 / MUSIC.STAGES[this.stage].bpm / 4;
      this.step++;
    }
  }

  private hz(semi: number): number {
    return MUSIC.ROOT_HZ * Math.pow(2, semi / 12);
  }

  private schedule(step: number, t: number): void {
    const S = MUSIC.STAGES[this.stage];
    const s16 = step % 16;
    const chord = MUSIC.CHORDS[Math.floor(step / 16) % MUSIC.CHORDS.length];
    const sixteenth = 60 / S.bpm / 4;

    // bass: móc 8 — nốt gốc, nhấn quãng 8 ở phách lẻ
    if (s16 % 2 === 0) this.note(this.hz(chord[0] + (s16 % 8 === 6 ? 12 : 0)), t, sixteenth * 1.7, 'triangle', S.bass);
    // arpeggio móc 16 ở quãng cao
    if (S.arp > 0) this.note(this.hz(chord[s16 % 3] + 24 + (s16 >= 8 ? 12 : 0)), t, sixteenth * 0.9, 'square', S.arp);
    // hi-hat phách nghịch
    if (S.hat > 0 && s16 % 4 === 2) this.hat(t, S.hat);
    // kick mỗi phách, stage cuối thêm móc 8
    if (S.kick > 0 && (s16 % 4 === 0 || (this.stage >= 3 && s16 % 4 === 2 && s16 !== 2))) this.kick(t, S.kick);
    if (S.snare > 0 && (s16 === 4 || s16 === 12)) this.snare(t, S.snare);
    // giai điệu
    if (S.lead > 0) {
      const n = MUSIC.LEAD[s16];
      if (n !== null) this.note(this.hz(n + chord[0] + 24), t, sixteenth * 1.6, 'sawtooth', S.lead);
    }
  }

  private note(f: number, t: number, dur: number, type: OscillatorType, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.fade!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private kick(t: number, vol: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(this.fade!);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  private noise(t: number, dur: number, vol: number, type: BiquadFilterType, freq: number): void {
    const ctx = this.ctx!;
    if (!this.noiseBuf) {
      const len = Math.floor(ctx.sampleRate * 0.3);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.fade!);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  private hat(t: number, vol: number): void {
    this.noise(t, 0.04, vol, 'highpass', 7000);
  }

  private snare(t: number, vol: number): void {
    this.noise(t, 0.13, vol, 'bandpass', 1800);
  }
}
