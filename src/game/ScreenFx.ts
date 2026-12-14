import { FX_PRESETS, SCREEN_FX, type FlashSpec, type FxName } from '../config/effects';
import { WORLD } from './config';
import { keepWhere } from '../utils/array';

const flashAlive = (f: ActiveFlash): boolean => f.t < f.dur;
/** độ đậm hiện tại của lớp chớp (easeOut nhanh) */
const flashAlpha = (f: ActiveFlash): number => {
  const p = f.t / f.dur;
  return f.alpha * (1 - p) * (1 - p);
};

interface ActiveFlash extends FlashSpec {
  t: number;
  /** 'rgb(r,g,b)' dựng sẵn 1 lần — mỗi khung chỉ đổi globalAlpha, không tạo chuỗi màu mới */
  fill: string;
}

/** Tối đa số lớp chớp chồng nhau (lớp thứ 4+ gần như không thấy khác, chỉ tốn thêm 1 lần tô kín màn). */
const MAX_FLASHES = 3;

/**
 * Rung + chớp màn hình có kiểm soát.
 *  - Rung dùng nhiễu sin nhiều tần số (mượt, không nhảy lung tung mỗi frame) và tắt dần theo trauma.
 *  - Tôn trọng prefers-reduced-motion (tự cập nhật khi người dùng đổi cài đặt).
 */
export class ScreenFx {
  private trauma = 0;
  private t = 0;
  private flashes: ActiveFlash[] = [];
  /** lớp fade chuyển cảnh: màu + opacity giảm từ 1 → 0 trong `dur` */
  private fade: { fill: string; t: number; dur: number } | null = null;
  reduced = false;
  /** debug: ép chế độ giảm chuyển động */
  forceReduced = false;
  /** cài đặt người chơi: auto = theo hệ điều hành */
  pref: 'auto' | 'reduce' | 'full' = 'auto';
  /**
   * Máy yếu (main.ts tự phát hiện khung hình chậm kéo dài): rung chỉ lệch vị trí, bỏ góc xoay.
   * Xoay làm cả cảnh không còn thẳng hàng pixel → mọi lớp vẽ phải lấy mẫu lại, là phần tốn nhất của rung.
   */
  lite = false;

  constructor() {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq) {
      this.reduced = mq.matches;
      mq.addEventListener?.('change', (e) => (this.reduced = e.matches));
    }
  }

  get isReduced(): boolean {
    if (this.forceReduced || this.pref === 'reduce') return true;
    if (this.pref === 'full') return false;
    return this.reduced;
  }

  play(name: FxName, scale = 1): void {
    const p: { shake?: number; flash?: FlashSpec } = FX_PRESETS[name];
    if (p.shake) this.shake(p.shake * scale);
    if (p.flash) this.flash(p.flash);
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  flash(f: FlashSpec): void {
    const R = SCREEN_FX.REDUCED;
    const k = this.isReduced;
    if (this.flashes.length >= MAX_FLASHES) this.flashes.shift();
    this.flashes.push({ ...f, alpha: f.alpha * (k ? R.flashAlpha : 1), dur: f.dur * (k ? R.flashDur : 1), t: 0, fill: `rgb(${f.color})` });
  }

  /** Mở cảnh bằng lớp màu mờ dần (chuyển cảnh mượt, không chặn input). */
  fadeIn(dur: number, color = '14,16,36'): void {
    this.fade = { fill: `rgb(${color})`, t: 0, dur: this.isReduced ? dur * 0.5 : dur };
  }

  clear(): void {
    this.trauma = 0;
    this.flashes.length = 0;
  }

  update(dt: number): void {
    this.t += dt;
    this.trauma = Math.max(0, this.trauma - SCREEN_FX.DECAY * dt);
    if (this.flashes.length) {
      for (const f of this.flashes) f.t += dt;
      keepWhere(this.flashes, flashAlive);
    }
    if (this.fade && (this.fade.t += dt) >= this.fade.dur) this.fade = null;
  }

  /** Áp transform rung cho lớp thế giới (gọi trong c.save()). */
  applyShake(c: CanvasRenderingContext2D): void {
    if (this.trauma <= 0) return;
    const k = this.trauma * this.trauma * (this.isReduced ? SCREEN_FX.REDUCED.shake : 1);
    // lệch < 0.05px logic: mắt không thấy → bỏ hẳn transform (vẽ thẳng hàng pixel, rẻ hơn)
    if (k * SCREEN_FX.MAX_OFFSET < 0.05) return;
    const w = this.t * SCREEN_FX.NOISE_HZ;
    const nx = Math.sin(w * 1.0) * 0.6 + Math.sin(w * 2.3 + 1.7) * 0.4;
    const ny = Math.sin(w * 1.3 + 4.1) * 0.6 + Math.sin(w * 2.9 + 0.3) * 0.4;
    const na = Math.sin(w * 0.9 + 2.2);
    const cx = WORLD.W / 2;
    const cy = WORLD.H / 2;
    c.translate(cx + nx * SCREEN_FX.MAX_OFFSET * k, cy + ny * SCREEN_FX.MAX_OFFSET * k);
    if (!this.lite) c.rotate(na * SCREEN_FX.MAX_ANGLE * k);
    // phóng nhẹ để mép màn không lộ nền khi rung
    const z = 1 + 0.03 * k;
    c.scale(z, z);
    c.translate(-cx, -cy);
  }

  /** Vẽ flash + fade lên trên cùng. */
  renderOverlay(c: CanvasRenderingContext2D): void {
    if (!this.flashes.length && !this.fade) return;
    // máy yếu: chỉ tô 1 lớp chớp mạnh nhất (mỗi lớp = 1 lần tô kín màn — đắt nhất đúng lúc va chạm)
    let only: ActiveFlash | null = null;
    if (this.lite) {
      let best = 0;
      for (const f of this.flashes) {
        const a = flashAlpha(f);
        if (a > best) {
          best = a;
          only = f;
        }
      }
    }
    for (const f of this.flashes) {
      if (only && f !== only) continue;
      const a = flashAlpha(f);
      if (a <= 0.005) continue;
      c.globalAlpha = a;
      c.fillStyle = f.fill;
      c.fillRect(0, 0, WORLD.W, WORLD.H);
    }
    if (this.fade) {
      const a = 1 - this.fade.t / this.fade.dur;
      c.globalAlpha = a * a;
      c.fillStyle = this.fade.fill;
      c.fillRect(0, 0, WORLD.W, WORLD.H);
    }
    c.globalAlpha = 1;
  }

  get debugInfo(): string {
    return `fx trauma ${this.trauma.toFixed(2)} · flash ${this.flashes.length}${this.isReduced ? ' · REDUCED' : ''}`;
  }
}
