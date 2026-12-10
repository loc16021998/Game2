import { GROUND_Y, WORLD } from './config';
import type { StageConfig } from '../config/balance';

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
/** Nội suy màu; đủ gần (< 0.5/255) thì chốt luôn vào đích → màu ngừng đổi, gradient / chuỗi màu dùng lại được. Trả về: có đổi không. */
const lerpInto = (a: RGB, b: RGB, k: number): boolean => {
  let changed = false;
  for (let i = 0; i < 3; i++) {
    const d = b[i] - a[i];
    if (d === 0) continue;
    a[i] = Math.abs(d) < 0.5 ? b[i] : a[i] + d * k;
    changed = true;
  }
  return changed;
};

interface Palette { skyTop: RGB; skyBot: RGB; hillFar: RGB; hillNear: RGB; accent: RGB }

/** Phase 12: trạng thái nền đủ để vẽ lại 1 khung replay */
export interface BgSnap {
  cur: Palette;
  night: number;
  scroll: number;
  clouds: { x: number; y: number; s: number }[];
}
const copyPal = (p: Palette): Palette => ({
  skyTop: [...p.skyTop],
  skyBot: [...p.skyBot],
  hillFar: [...p.hillFar],
  hillNear: [...p.hillNear],
  accent: [...p.accent],
});

const sameRgb = (a: RGB, b: RGB) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const samePal = (a: Palette, b: Palette) =>
  sameRgb(a.skyTop, b.skyTop) && sameRgb(a.skyBot, b.skyBot) && sameRgb(a.hillFar, b.hillFar) && sameRgb(a.hillNear, b.hillNear) && sameRgb(a.accent, b.accent);

const paletteOf = (t: StageConfig): Palette => ({
  accent: hex(t.accent),
  skyTop: hex(t.sky[0]),
  skyBot: hex(t.sky[1]),
  hillFar: hex(t.hills[0]),
  hillNear: hex(t.hills[1]),
});

export class Background {
  private cur!: Palette;
  private tgt!: Palette;
  private night = 0;
  private nightTgt = 0;
  private scroll = 0;
  private readonly clouds = Array.from({ length: 5 }, (_, i) => ({
    x: i * 90 + Math.random() * 60,
    y: 50 + Math.random() * 220,
    s: 0.6 + Math.random() * 0.7,
  }));
  private readonly stars = Array.from({ length: 45 }, () => ({
    x: Math.random() * WORLD.W,
    y: Math.random() * GROUND_Y * 0.65,
    r: Math.random() * 1.3 + 0.4,
    p: Math.random() * 6,
  }));

  setStage(t: StageConfig, instant = false): void {
    this.tgt = paletteOf(t);
    this.nightTgt = t.night;
    if (instant || !this.cur) {
      this.cur = paletteOf(t);
      this.night = t.night;
      this.paint = null;
    }
  }

  update(dt: number, speed: number): void {
    const k = 1 - Math.exp(-dt * 1.6);
    // | (không phải ||) → luôn nội suy đủ 5 màu
    const changed =
      +lerpInto(this.cur.skyTop, this.tgt.skyTop, k) |
      +lerpInto(this.cur.skyBot, this.tgt.skyBot, k) |
      +lerpInto(this.cur.hillFar, this.tgt.hillFar, k) |
      +lerpInto(this.cur.hillNear, this.tgt.hillNear, k) |
      +lerpInto(this.cur.accent, this.tgt.accent, k);
    if (changed) this.paint = null;
    this.night += (this.nightTgt - this.night) * k;

    this.scroll += speed * dt;
    for (const cl of this.clouds) {
      cl.x -= (speed * 0.08 + 8) * dt * cl.s;
      if (cl.x < -80) {
        cl.x = WORLD.W + 40 + Math.random() * 60;
        cl.y = 50 + Math.random() * 220;
      }
    }
  }

  /** pulse: 0..1 theo nhịp bpm của stage — nền "thở" nhẹ theo nhịp. */
  /** Gradient trời + màu đồi dựng sẵn cho bảng màu hiện tại (null = cần dựng lại). Theo từng canvas (màn chơi / canvas clip). */
  private paint: { c: CanvasRenderingContext2D; sky: CanvasGradient; hillFar: string; hillNear: string } | null = null;

  private paintFor(c: CanvasRenderingContext2D) {
    if (this.paint?.c === c) return this.paint;
    const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, css(this.cur.skyTop));
    sky.addColorStop(1, css(this.cur.skyBot));
    return (this.paint = { c, sky, hillFar: css(this.cur.hillFar), hillNear: css(this.cur.hillNear) });
  }

  renderBack(c: CanvasRenderingContext2D, time: number, pulse = 0): void {
    const paint = this.paintFor(c);
    c.fillStyle = paint.sky;
    c.fillRect(0, 0, WORLD.W, GROUND_Y);
    if (pulse > 0.01) {
      const a = this.cur.accent;
      const rgb = `${a[0] | 0},${a[1] | 0},${a[2] | 0}`;
      const pg = c.createLinearGradient(0, GROUND_Y * 0.4, 0, GROUND_Y);
      pg.addColorStop(0, `rgba(${rgb},0)`);
      pg.addColorStop(1, `rgba(${rgb},${0.14 * pulse})`);
      c.fillStyle = pg;
      c.fillRect(0, 0, WORLD.W, GROUND_Y);
    }

    if (this.night > 0.02) {
      c.fillStyle = '#ffffff';
      for (const s of this.stars) {
        c.globalAlpha = this.night * (0.45 + 0.55 * Math.sin(time * 2 + s.p));
        c.fillRect(s.x, s.y, s.r, s.r);
      }
      c.globalAlpha = 1;
    }

    c.fillStyle = '#ffffff';
    for (const cl of this.clouds) {
      c.globalAlpha = 0.85 - this.night * 0.65;
      c.beginPath();
      c.arc(cl.x, cl.y, 18 * cl.s, 0, Math.PI * 2);
      c.arc(cl.x + 20 * cl.s, cl.y - 9 * cl.s, 22 * cl.s, 0, Math.PI * 2);
      c.arc(cl.x + 44 * cl.s, cl.y, 17 * cl.s, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    this.drawHills(c, paint.hillFar, GROUND_Y - 78 - pulse * 3, 16, 0.012, this.scroll * 0.12);
    this.drawHills(c, paint.hillNear, GROUND_Y - 34 - pulse * 1.5, 12, 0.022, this.scroll * 0.3);
  }

  private drawHills(c: CanvasRenderingContext2D, color: string, base: number, amp: number, f: number, off: number): void {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, GROUND_Y);
    for (let x = 0; x <= WORLD.W; x += 8) {
      const u = x + off;
      c.lineTo(x, base + Math.sin(u * f) * amp + Math.sin(u * f * 2.3 + 1.7) * amp * 0.45);
    }
    c.lineTo(WORLD.W, GROUND_Y);
    c.closePath();
    c.fill();
  }

  /** bảng màu của lần chụp trước — dùng lại nếu màu không đổi (đa số thời gian) */
  private snapPal: Palette | null = null;

  snapshot(): BgSnap {
    if (!this.snapPal || !samePal(this.snapPal, this.cur)) this.snapPal = copyPal(this.cur);
    return { cur: this.snapPal, night: this.night, scroll: this.scroll, clouds: this.clouds.map((cl) => ({ x: cl.x, y: cl.y, s: cl.s })) };
  }

  restore(s: BgSnap): void {
    if (!this.cur || !samePal(this.cur, s.cur)) {
      this.cur = copyPal(s.cur);
      this.paint = null;
    }
    this.night = s.night;
    this.scroll = s.scroll;
    s.clouds.forEach((cl, i) => {
      const d = this.clouds[i];
      if (d) Object.assign(d, cl);
    });
  }

  renderGround(c: CanvasRenderingContext2D): void {
    const y = GROUND_Y;
    c.fillStyle = '#ded895';
    c.fillRect(0, y, WORLD.W, WORLD.GROUND_H);

    // dải cỏ có sọc chéo cuộn theo tốc độ
    c.fillStyle = '#73bf2e';
    c.fillRect(0, y, WORLD.W, 16);
    c.save();
    c.beginPath();
    c.rect(0, y, WORLD.W, 16);
    c.clip();
    c.fillStyle = '#9ce659';
    const off = this.scroll % 24;
    for (let x = -24 - off; x < WORLD.W + 24; x += 24) {
      c.beginPath();
      c.moveTo(x, y + 16);
      c.lineTo(x + 12, y);
      c.lineTo(x + 22, y);
      c.lineTo(x + 10, y + 16);
      c.fill();
    }
    c.restore();

    c.fillStyle = '#558c22';
    c.fillRect(0, y + 16, WORLD.W, 3);
    c.fillStyle = '#2b1d0e';
    c.fillRect(0, y - 1, WORLD.W, 2);

    // đốm đất
    c.fillStyle = 'rgba(160,130,70,0.35)';
    const off2 = this.scroll % 40;
    for (let x = -off2; x < WORLD.W + 40; x += 40) {
      c.fillRect(x + 6, y + 34, 10, 4);
      c.fillRect(x + 26, y + 56, 8, 4);
    }
  }
}
