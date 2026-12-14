import { AUDIO_MIX, SFX_LIMITS } from '../config/sfx';

/**
 * Lõi tổng hợp âm thanh Web Audio — không có file âm thanh nào.
 *
 *  - Một "voice" = một lần phát của một tiếng (vd. 1 cú vỗ cánh), gồm vài nguồn (oscillator / noise)
 *    đổ chung vào 1 GainNode riêng → cắt được cả cụm trong 5ms khi cần.
 *  - Chống tràn node: mỗi nhóm có khoảng cách tối thiểu + số voice chồng nhau tối đa (SFX_LIMITS),
 *    toàn cục tối đa AUDIO_MIX.MAX_VOICES; vượt → cắt nhanh voice cũ nhất (không nuốt tiếng mới nhất).
 *  - Voice hết hạn được dọn lười mỗi lần phát (không timer, không cấp phát định kỳ).
 *  - Đường ra: sfxBus + musicBus → masterGain (tắt tiếng) → limiter → loa.
 */

export type AudioCtxFactory = () => AudioContext | null;

interface Voice {
  key: string;
  out: GainNode;
  srcs: AudioScheduledSourceNode[];
  end: number;
}

export interface ToneSpec {
  f0: number;
  f1?: number; // trượt tới (exponential); bỏ trống = giữ nguyên
  dur: number;
  vol: number;
  type?: OscillatorType;
  delay?: number;
  attack?: number; // s, mặc định 6ms
  /** trượt tần số trong bấy nhiêu giây (mặc định = dur) */
  glide?: number;
  vibrato?: { hz: number; cents: number };
  lowpass?: number;
}

export interface NoiseSpec {
  dur: number;
  vol: number;
  filter: BiquadFilterType;
  f0: number;
  f1?: number;
  q?: number;
  delay?: number;
  attack?: number;
}

const DEFAULT_LIMIT = { gap: 0, voices: 8 };

export class SynthEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  sfxBus: GainNode | null = null;
  musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private readonly voices: Voice[] = [];
  private readonly lastAt = new Map<string, number>();

  // khai báo trường tường minh (không dùng parameter property) → test chạy thẳng bằng Node
  private readonly factory: AudioCtxFactory;

  constructor(factory: AudioCtxFactory) {
    this.factory = factory;
  }

  /** Tạo context + đồ thị bus (1 lần). Trả về false nếu trình duyệt không có Web Audio. */
  create(masterGain: number, sfxGain: number, musicGain: number): boolean {
    if (this.ctx) return true;
    const ctx = this.factory();
    if (!ctx) return false;
    this.ctx = ctx;
    const L = AUDIO_MIX.LIMITER;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = L.threshold;
    limiter.knee.value = L.knee;
    limiter.ratio.value = L.ratio;
    limiter.attack.value = L.attack;
    limiter.release.value = L.release;
    limiter.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = masterGain;
    this.master.connect(limiter);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = sfxGain;
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = musicGain;
    this.musicBus.connect(this.master);
    return true;
  }

  /** Đổi gain mượt (không "bụp"). */
  ramp(node: GainNode | null, v: number, tc: number = AUDIO_MIX.MUTE_FADE): void {
    if (!this.ctx || !node) return;
    node.gain.setTargetAtTime(v, this.ctx.currentTime, tc);
  }

  /** Số voice đang kêu (test / debug). */
  get activeVoices(): number {
    this.purge();
    return this.voices.length;
  }

  /**
   * Bắt đầu 1 voice của nhóm `key`. null = bỏ qua (gọi quá dày theo SFX_LIMITS).
   * Gọi tone() / noise() với voice trả về để thêm nguồn.
   */
  begin(key: string): Voice | null {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus) return null;
    const now = ctx.currentTime;
    const lim = SFX_LIMITS[key] ?? DEFAULT_LIMIT;
    const last = this.lastAt.get(key);
    if (lim.gap > 0 && last !== undefined && now - last < lim.gap) return null;
    this.lastAt.set(key, now);
    this.purge();
    // trần theo nhóm rồi trần toàn cục: cắt voice cũ nhất
    let same = 0;
    for (const v of this.voices) if (v.key === key) same++;
    while (same >= lim.voices) {
      const i = this.voices.findIndex((v) => v.key === key);
      this.kill(this.voices[i]);
      this.voices.splice(i, 1);
      same--;
    }
    while (this.voices.length >= AUDIO_MIX.MAX_VOICES) this.kill(this.voices.shift()!);
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(this.sfxBus);
    const v: Voice = { key, out, srcs: [], end: now };
    this.voices.push(v);
    return v;
  }

  /** Dừng mọi voice của nhóm (vd. tiếng thua khi người chơi bấm chơi lại ngay). */
  cancel(key: string): void {
    for (let i = this.voices.length - 1; i >= 0; i--) {
      if (this.voices[i].key !== key) continue;
      this.kill(this.voices[i]);
      this.voices.splice(i, 1);
    }
  }

  tone(v: Voice, s: ToneSpec): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (s.delay ?? 0);
    const osc = ctx.createOscillator();
    osc.type = s.type ?? 'sine';
    osc.frequency.setValueAtTime(s.f0, t);
    if (s.f1 !== undefined && s.f1 !== s.f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, s.f1), t + (s.glide ?? s.dur));
    let head: AudioNode = osc;
    const extra: AudioScheduledSourceNode[] = [];
    if (s.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = s.vibrato.hz;
      depth.gain.value = s.vibrato.cents; // detune tính bằng cent
      lfo.connect(depth).connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + s.dur + 0.03);
      extra.push(lfo);
    }
    if (s.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = s.lowpass;
      head.connect(f);
      head = f;
    }
    const g = ctx.createGain();
    env(g, t, s.vol, s.attack ?? 0.006, s.dur);
    head.connect(g).connect(v.out);
    osc.start(t);
    osc.stop(t + s.dur + 0.03);
    v.srcs.push(osc, ...extra);
    v.end = Math.max(v.end, t + s.dur + 0.03);
  }

  noise(v: Voice, s: NoiseSpec): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + (s.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer();
    // đọc từ vị trí ngẫu nhiên → mỗi lần "gió" hơi khác nhau
    const off = Math.random() * 0.3;
    const f = ctx.createBiquadFilter();
    f.type = s.filter;
    f.frequency.setValueAtTime(s.f0, t);
    if (s.f1 !== undefined && s.f1 !== s.f0) f.frequency.exponentialRampToValueAtTime(Math.max(1, s.f1), t + s.dur);
    if (s.q !== undefined) f.Q.value = s.q;
    const g = ctx.createGain();
    env(g, t, s.vol, s.attack ?? 0.003, s.dur);
    src.connect(f).connect(g).connect(v.out);
    src.start(t, off);
    src.stop(t + s.dur + 0.03);
    v.srcs.push(src);
    v.end = Math.max(v.end, t + s.dur + 0.03);
  }

  private noiseBuffer(): AudioBuffer {
    if (!this.noiseBuf) {
      const ctx = this.ctx!;
      const len = Math.floor(ctx.sampleRate * 0.5);
      this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return this.noiseBuf;
  }

  /** Bỏ voice đã kêu xong khỏi danh sách (node tự được GC sau khi stop). */
  private purge(): void {
    const now = this.ctx?.currentTime ?? 0;
    let n = 0;
    for (const v of this.voices) {
      if (v.end > now) this.voices[n++] = v;
      else v.out.disconnect();
    }
    this.voices.length = n;
  }

  /** Cắt voice trong ~5ms (fade, không click) rồi dừng các nguồn. */
  private kill(v: Voice): void {
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    v.out.gain.cancelScheduledValues(now);
    v.out.gain.setTargetAtTime(0, now, 0.004);
    for (const s of v.srcs) {
      try {
        s.stop(now + 0.03);
      } catch {
        /* đã dừng */
      }
    }
    v.end = now;
  }
}

/** Đường bao âm lượng: lên nhanh (attack) rồi tắt dần theo hàm mũ — không click đầu / cuối. */
function env(g: GainNode, t: number, vol: number, attack: number, dur: number): void {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + Math.min(attack, dur * 0.5));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}
