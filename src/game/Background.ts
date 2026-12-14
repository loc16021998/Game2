import { GROUND_Y, WORLD } from './config';
import type { StageConfig } from '../config/balance';
import { QUALITY } from './quality';

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const css = (c: RGB) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
/** trộn a → b theo t (0..1) */
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Màu đất ở đáy khung — phải trùng màu nền trang (styles.css, màn dài) để nối liền. */
export const GROUND_BOTTOM = '#ded895';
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
  private paint: { c: CanvasRenderingContext2D; sky: CanvasGradient; haze: CanvasGradient; hillFar: string; hillNear: string; mountain: string } | null = null;

  private paintFor(c: CanvasRenderingContext2D) {
    if (this.paint?.c === c) return this.paint;
    const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, css(this.cur.skyTop));
    sky.addColorStop(1, css(this.cur.skyBot));
    // núi xa: màu đồi xa hoà vào trời (phối cảnh không khí)
    const mountain = css(mix(this.cur.hillFar, this.cur.skyBot, 0.55));
    // sương: trong suốt ở trên → 35% màu chân trời ở dưới (dựng lại chỉ khi bảng màu đổi)
    const sb = this.cur.skyBot;
    const rgb = `${sb[0] | 0},${sb[1] | 0},${sb[2] | 0}`;
    const haze = c.createLinearGradient(0, GROUND_Y - 175, 0, GROUND_Y);
    haze.addColorStop(0, `rgba(${rgb},0)`);
    haze.addColorStop(0.75, `rgba(${rgb},0.32)`);
    haze.addColorStop(1, `rgba(${rgb},0.38)`);
    return (this.paint = { c, sky, haze, hillFar: css(this.cur.hillFar), hillNear: css(this.cur.hillNear), mountain });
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

  /** Dãy núi xa (đỉnh nhọn, cuộn rất chậm). */
  private drawMountains(c: CanvasRenderingContext2D, color: string): void {
    const base = GROUND_Y - 70;
    const off = this.scroll * 0.05;
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(0, GROUND_Y);
    for (let x = 0; x <= WORLD.W; x += 12) {
      const u = (x + off) * 0.011;
      // sóng tam giác chồng → đỉnh núi nhọn
      const tri = Math.abs(((u % 2) + 2) % 2 - 1);
      const tri2 = Math.abs((((u * 1.9 + 0.6) % 2) + 2) % 2 - 1);
      c.lineTo(x, base - 46 + tri * 52 + tri2 * 18);
    }
    c.lineTo(WORLD.W, GROUND_Y);
    c.closePath();
    c.fill();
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

    // 4 tầng parallax: núi (0,05) → đồi xa (0,12) → [sương] → đồi gần (0,3) → ống / chim / đất (1,0)
    this.drawMountains(c, paint.mountain);
    this.drawHills(c, paint.hillFar, GROUND_Y - 78 - pulse * 3, 16, 0.012, this.scroll * 0.12);
    if (!QUALITY.lite) {
      // sương phối cảnh: phủ màu trời mờ lên núi + đồi xa → lùi hẳn về sau, đồi gần và tiền cảnh nổi lên
      c.fillStyle = paint.haze;
      c.fillRect(0, GROUND_Y - 175, WORLD.W, 175);
    }
    this.drawHills(c, paint.hillNear, GROUND_Y - 34 - pulse * 1.5, 12, 0.022, this.scroll * 0.3);
  }

  private drawHills(c: CanvasRenderingContext2D, color: string, base: number, amp: number, f: number, off: number): void {
    c.fillStyle = color;
    c.beginPath();
    // mép trái / phải nằm ngoài khung → viền sáng chỉ hiện trên sườn đồi
    c.moveTo(-8, GROUND_Y + 4);
    for (let x = -8; x <= WORLD.W + 8; x += 8) {
      const u = x + off;
      c.lineTo(x, base + Math.sin(u * f) * amp + Math.sin(u * f * 2.3 + 1.7) * amp * 0.45);
    }
    c.lineTo(WORLD.W + 8, GROUND_Y + 4);
    c.closePath();
    c.fill();
    // viền sáng trên sườn đồi (ánh trời)
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.lineWidth = 2;
    c.stroke();
  }

  /** bảng màu của lần chụp trước — dùng lại nếu màu không đổi (đa số thời gian) */
  private snapPal: Palette | null = null;

  /** Ảnh chụp nền; truyền `into` để ghi đè vào ảnh chụp cũ (khung replay / vẽ replay dùng lại, không cấp phát). */
  snapshot(into?: BgSnap): BgSnap {
    if (!this.snapPal || !samePal(this.snapPal, this.cur)) this.snapPal = copyPal(this.cur);
    const s = into ?? { cur: this.snapPal, night: 0, scroll: 0, clouds: [] };
    s.cur = this.snapPal;
    s.night = this.night;
    s.scroll = this.scroll;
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
    s.clouds.forEach((cl, i) => {
      const d = this.clouds[i];
      if (d) Object.assign(d, cl);
    });
  }

  /** gradient đất theo canvas (đậm dưới cỏ → nhạt dần về đáy = GROUND_BOTTOM) */
  private dirt: { c: CanvasRenderingContext2D; g: CanvasGradient } | null = null;

  /** ahead: px cuộn thêm để vẽ bù phần thời gian lẻ giữa 2 bước vật lý (xem PHYSICS.RENDER_LEAD). */
  renderGround(c: CanvasRenderingContext2D, ahead = 0): void {
    const y = GROUND_Y;
    const sc = this.scroll + ahead;
    if (this.dirt?.c !== c) {
      const g = c.createLinearGradient(0, y + 16, 0, WORLD.H);
      g.addColorStop(0, '#c9b46a');
      g.addColorStop(0.35, '#d8cd88');
      g.addColorStop(1, GROUND_BOTTOM);
      this.dirt = { c, g };
    }
    c.fillStyle = this.dirt.g;
    c.fillRect(0, y, WORLD.W, WORLD.GROUND_H);

    // dải cỏ có sọc chéo cuộn theo tốc độ
    c.fillStyle = '#73bf2e';
    c.fillRect(0, y, WORLD.W, 16);
    c.save();
    c.beginPath();
    c.rect(0, y, WORLD.W, 16);
    c.clip();
    c.fillStyle = '#9ce659';
    const off = sc % 24;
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
    c.fillStyle = 'rgba(85,140,34,0.35)';
    c.fillRect(0, y + 19, WORLD.W, 3);
    c.fillStyle = '#2b1d0e';
    c.fillRect(0, y - 1, WORLD.W, 2);

    // ngọn cỏ nhô lên trên mép (cuộn cùng mặt đất)
    c.fillStyle = '#73bf2e';
    const off3 = sc % 18;
    c.beginPath();
    for (let x = -off3; x < WORLD.W + 18; x += 18) {
      c.moveTo(x, y);
      c.lineTo(x + 3, y - 5);
      c.lineTo(x + 6, y);
      c.moveTo(x + 8, y);
      c.lineTo(x + 10, y - 3.5);
      c.lineTo(x + 12, y);
    }
    c.fill();

    // sỏi nhỏ trong đất
    c.fillStyle = 'rgba(120,95,45,0.28)';
    const off4 = sc % 64;
    for (let x = -off4; x < WORLD.W + 64; x += 64) {
      c.fillRect(x + 40, y + 44, 4, 3);
      c.fillRect(x + 14, y + 68, 5, 3);
    }

    // đốm đất
    c.fillStyle = 'rgba(160,130,70,0.35)';
    const off2 = sc % 40;
    for (let x = -off2; x < WORLD.W + 40; x += 40) {
      c.fillRect(x + 6, y + 34, 10, 4);
      c.fillRect(x + 26, y + 56, 8, 4);
    }
  }
}
