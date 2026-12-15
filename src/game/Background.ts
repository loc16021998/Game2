import { GROUND_Y, WORLD } from './config';
import type { StageConfig } from '../config/balance';
import { QUALITY } from './quality';
import { drawStrip, sceneIndex } from './scenery';

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
/** Màu đất ở đáy khung — phải trùng màu nền trang (styles.css, màn dài) để nối liền. */
export const GROUND_BOTTOM = '#d9b389';
/** vị trí mặt trời / mặt trăng (chỉ trang trí) */
const SUN = { x: 282, y: 112, r: 26 };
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

interface Palette { skyTop: RGB; skyBot: RGB; accent: RGB }

/** Phase 12: trạng thái nền đủ để vẽ lại 1 khung replay */
export interface BgSnap {
  cur: Palette;
  night: number;
  scroll: number;
  /** cảnh đang hiện + cảnh cũ đang tan dần (fade 1 → 0) */
  scene: number;
  prev: number;
  fade: number;
  clouds: { x: number; y: number; s: number }[];
}
const copyPal = (p: Palette): Palette => ({
  skyTop: [...p.skyTop],
  skyBot: [...p.skyBot],
  accent: [...p.accent],
});

const sameRgb = (a: RGB, b: RGB) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const samePal = (a: Palette, b: Palette) =>
  sameRgb(a.skyTop, b.skyTop) && sameRgb(a.skyBot, b.skyBot) && sameRgb(a.accent, b.accent);

const paletteOf = (t: StageConfig): Palette => ({
  accent: hex(t.accent),
  skyTop: hex(t.sky[0]),
  skyBot: hex(t.sky[1]),
});

export class Background {
  private cur!: Palette;
  private tgt!: Palette;
  private night = 0;
  private nightTgt = 0;
  private scroll = 0;
  private scene = 0;
  private prev = 0;
  /** 1 → 0: cảnh cũ tan vào cảnh mới khi lên stage */
  private fade = 0;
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
    const sc = sceneIndex(t);
    if (sc !== this.scene) {
      this.prev = this.scene;
      this.scene = sc;
      this.fade = 1;
    }
    if (instant || !this.cur) {
      this.cur = paletteOf(t);
      this.night = t.night;
      this.fade = 0;
      this.paint = null;
    }
  }

  update(dt: number, speed: number): void {
    const k = 1 - Math.exp(-dt * 1.6);
    // | (không phải ||) → luôn nội suy đủ 3 màu
    const changed =
      +lerpInto(this.cur.skyTop, this.tgt.skyTop, k) |
      +lerpInto(this.cur.skyBot, this.tgt.skyBot, k) |
      +lerpInto(this.cur.accent, this.tgt.accent, k);
    if (changed) this.paint = null;
    this.night += (this.nightTgt - this.night) * k;

    if (this.fade > 0) this.fade = Math.max(0, this.fade - dt / 1.4);

    this.scroll += speed * dt;
    for (const cl of this.clouds) {
      cl.x -= (speed * 0.08 + 8) * dt * cl.s;
      if (cl.x < -80) {
        cl.x = WORLD.W + 40 + Math.random() * 60;
        cl.y = 50 + Math.random() * 220;
      }
    }
  }

  /** Gradient trời + sương dựng sẵn cho bảng màu hiện tại (null = cần dựng lại). Theo từng canvas (màn chơi / canvas clip). */
  private paint: { c: CanvasRenderingContext2D; sky: CanvasGradient; haze: CanvasGradient; } | null = null;

  private paintFor(c: CanvasRenderingContext2D) {
    if (this.paint?.c === c) return this.paint;
    const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, css(this.cur.skyTop));
    sky.addColorStop(1, css(this.cur.skyBot));
    // sương: trong suốt ở trên → 35% màu chân trời ở dưới (dựng lại chỉ khi bảng màu đổi)
    const sb = this.cur.skyBot;
    const rgb = `${sb[0] | 0},${sb[1] | 0},${sb[2] | 0}`;
    const haze = c.createLinearGradient(0, GROUND_Y - 175, 0, GROUND_Y);
    haze.addColorStop(0, `rgba(${rgb},0)`);
    haze.addColorStop(0.75, `rgba(${rgb},0.32)`);
    haze.addColorStop(1, `rgba(${rgb},0.38)`);
    return (this.paint = { c, sky, haze });
  }

  private halo: { c: CanvasRenderingContext2D; g: CanvasGradient } | null = null;

  /** Mặt trời (ngày) ↔ mặt trăng (đêm), có quầng sáng. Chỉ trang trí. */
  private drawSun(c: CanvasRenderingContext2D, time: number): void {
    const n = this.night;
    const day = 1 - n;
    const { x, y, r } = SUN;
    // quầng sáng mờ dần (gradient dựng 1 lần / canvas), "thở" rất nhẹ
    if (this.halo?.c !== c) {
      const g = c.createRadialGradient(x, y, r * 0.6, x, y, r * 2.8);
      g.addColorStop(0, 'rgba(255,246,205,0.55)');
      g.addColorStop(0.45, 'rgba(255,246,205,0.18)');
      g.addColorStop(1, 'rgba(255,246,205,0)');
      this.halo = { c, g };
    }
    c.globalAlpha = 0.85 + Math.sin(time * 1.3) * 0.15;
    c.fillStyle = this.halo.g;
    c.fillRect(x - r * 2.8, y - r * 2.8, r * 5.6, r * 5.6);
    c.globalAlpha = 1;
    if (day > 0.02) {
      c.globalAlpha = day;
      c.fillStyle = '#ffe066';
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#fff6c2';
      c.beginPath();
      c.arc(x - r * 0.28, y - r * 0.28, r * 0.5, 0, Math.PI * 2);
      c.fill();
    }
    if (n > 0.02) {
      c.globalAlpha = n;
      c.fillStyle = '#f4f1e1';
      c.beginPath();
      c.arc(x, y, r * 0.85, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = 'rgba(170,160,140,0.45)';
      c.beginPath();
      c.arc(x - 7, y - 4, 5, 0, Math.PI * 2);
      c.arc(x + 6, y + 7, 3.5, 0, Math.PI * 2);
      c.arc(x + 8, y - 8, 2.5, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Một lớp cảnh (dải ảnh dựng sẵn); đang chuyển stage: cảnh mới hiện dần đè lên cảnh cũ. */
  private drawLayer(c: CanvasRenderingContext2D, layer: 'far' | 'near', y: number, off: number): void {
    if (this.fade > 0) {
      drawStrip(c, this.prev, layer, WORLD.W, y, off);
      c.globalAlpha = 1 - this.fade;
    }
    drawStrip(c, this.scene, layer, WORLD.W, y, off);
    c.globalAlpha = 1;
  }

  /** pulse: 0..1 theo nhịp bpm của stage — nền "thở" nhẹ theo nhịp. */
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

    this.drawSun(c, time);

    c.fillStyle = '#ffffff';
    const cloudA = 0.85 - this.night * 0.65;
    for (const cl of this.clouds) {
      // mây nhỏ = xa: trôi chậm hơn (đã có trong update) + mờ hơn → 2 tầng mây rõ chiều sâu
      c.globalAlpha = cloudA * (QUALITY.lite ? 1 : 0.5 + 0.5 * Math.min(1, (cl.s - 0.6) / 0.7));
      c.beginPath();
      c.arc(cl.x, cl.y, 18 * cl.s, 0, Math.PI * 2);
      c.arc(cl.x + 20 * cl.s, cl.y - 9 * cl.s, 22 * cl.s, 0, Math.PI * 2);
      c.arc(cl.x + 44 * cl.s, cl.y, 17 * cl.s, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;

    // parallax: cảnh xa (0,08) → [sương] → làng / phố gần (0,3) → ống / gà / đất (1,0)
    this.drawLayer(c, 'far', GROUND_Y - 12 - pulse * 3 + 4, this.scroll * 0.08);
    if (!QUALITY.lite) {
      // sương phối cảnh: phủ màu trời mờ lên cảnh xa → lùi hẳn về sau, làng / phố và tiền cảnh nổi lên
      c.fillStyle = paint.haze;
      c.fillRect(0, GROUND_Y - 175, WORLD.W, 175);
    }
    this.drawLayer(c, 'near', GROUND_Y + 2 - pulse * 1.5, this.scroll * 0.3);
  }

  /** bảng màu của lần chụp trước — dùng lại nếu màu không đổi (đa số thời gian) */
  private snapPal: Palette | null = null;

  /** Ảnh chụp nền; truyền `into` để ghi đè vào ảnh chụp cũ (khung replay / vẽ replay dùng lại, không cấp phát). */
  snapshot(into?: BgSnap): BgSnap {
    if (!this.snapPal || !samePal(this.snapPal, this.cur)) this.snapPal = copyPal(this.cur);
    const s = into ?? { cur: this.snapPal, night: 0, scroll: 0, scene: 0, prev: 0, fade: 0, clouds: [] };
    s.cur = this.snapPal;
    s.night = this.night;
    s.scroll = this.scroll;
    s.scene = this.scene;
    s.prev = this.prev;
    s.fade = this.fade;
    const out = s.clouds;
    for (let i = 0; i < this.clouds.length; i++) {
      const cl = this.clouds[i];
      const d = out[i];
      if (d) {
        d.x = cl.x;
        d.y = cl.y;
        d.s = cl.s;
      } else out[i] = { x: cl.x, y: cl.y, s: cl.s };
    }
    out.length = this.clouds.length;
    return s;
  }

  restore(s: BgSnap): void {
    if (!this.cur || !samePal(this.cur, s.cur)) {
      this.cur = copyPal(s.cur);
      this.paint = null;
    }
    this.night = s.night;
    this.scroll = s.scroll;
    this.scene = s.scene;
    this.prev = s.prev;
    this.fade = s.fade;
    s.clouds.forEach((cl, i) => {
      const d = this.clouds[i];
      if (d) Object.assign(d, cl);
    });
  }

  /** gradient đất theo canvas (đậm dưới lối gạch → nhạt dần về đáy = GROUND_BOTTOM) */
  private dirt: { c: CanvasRenderingContext2D; g: CanvasGradient } | null = null;

  /** ahead: px cuộn thêm để vẽ bù phần thời gian lẻ giữa 2 bước vật lý (xem PHYSICS.RENDER_LEAD). */
  renderGround(c: CanvasRenderingContext2D, ahead = 0): void {
    const y = GROUND_Y;
    const sc = this.scroll + ahead;
    if (this.dirt?.c !== c) {
      const g = c.createLinearGradient(0, y + 16, 0, WORLD.H);
      g.addColorStop(0, '#b98657');
      g.addColorStop(0.35, '#cb9f72');
      g.addColorStop(1, GROUND_BOTTOM);
      this.dirt = { c, g };
    }
    c.fillStyle = this.dirt.g;
    c.fillRect(0, y, WORLD.W, WORLD.GROUND_H);

    // đường làng lát gạch đỏ: 2 hàng gạch so le, hàng bó vỉa sáng phía trên
    c.fillStyle = '#b4532f';
    c.fillRect(0, y, WORLD.W, 22);
    c.fillStyle = '#cc6a41';
    c.beginPath();
    const off = sc % 30;
    for (let x = -30 - off; x < WORLD.W + 30; x += 30) {
      c.rect(x + 1, y + 5, 28, 7.5);
      c.rect(x + 16, y + 14, 28, 7.5);
    }
    c.fill();
    // vài viên cháy già hơn cho bớt đều
    c.fillStyle = 'rgba(90,30,20,0.25)';
    const offB = sc % 150;
    for (let x = -150 - offB; x < WORLD.W + 150; x += 150) {
      c.fillRect(x + 31, y + 5, 28, 7.5);
      c.fillRect(x + 106, y + 14, 28, 7.5);
    }
    c.fillStyle = '#f0cfa0';
    c.fillRect(0, y, WORLD.W, 4);
    c.fillStyle = '#7a3a22';
    c.fillRect(0, y + 22, WORLD.W, 2.5);
    c.fillStyle = 'rgba(80,40,20,0.22)';
    c.fillRect(0, y + 24.5, WORLD.W, 4);
    c.fillStyle = '#2b1d0e';
    c.fillRect(0, y - 1, WORLD.W, 2);

    // sỏi + vệt đất
    c.fillStyle = 'rgba(95,55,30,0.28)';
    const off4 = sc % 64;
    for (let x = -off4; x < WORLD.W + 64; x += 64) {
      c.fillRect(x + 40, y + 44, 4, 3);
      c.fillRect(x + 14, y + 68, 5, 3);
    }
    c.fillStyle = 'rgba(130,85,50,0.28)';
    const off2 = sc % 40;
    for (let x = -off2; x < WORLD.W + 40; x += 40) {
      c.fillRect(x + 6, y + 36, 10, 4);
      c.fillRect(x + 26, y + 57, 8, 4);
    }
  }
}
