import { FONT } from './config';

/** 0 = chấm tròn, 1 = lông vũ (ellipse xoay), 2 = tia (vuông xoay), 3 = mảnh vỡ (tam giác xoay), 4 = tia sáng 4 cánh, 5 = giọt mồ hôi */
type Shape = 0 | 1 | 2 | 3 | 4 | 5;
const DOT: Shape = 0;
const FEATHER: Shape = 1;
const SPARK: Shape = 2;
const SHARD: Shape = 3;
const GLINT: Shape = 4;
const DROP: Shape = 5;

interface Popup {
  x: number; y: number; text: string; color: string; size: number; life: number; max: number; font: string;
  /** tốc độ bay lên (px/s) */
  rise: number;
}

/** Vòng sóng loang (combo / vật phẩm rủi ro / mốc điểm) — pool nhỏ cố định, không cấp phát. */
interface Ring { x: number; y: number; r0: number; r1: number; life: number; max: number; color: string; w: number }
const MAX_RINGS = 4;

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  color: string; g: number; rot: number; vr: number; shape: Shape;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];
const TAU = Math.PI * 2;

/**
 * Trần số hạt. Chơi bình thường chỉ ~30–50 hạt cùng lúc; lúc dày nhất (chết + nổ vật phẩm liên tiếp) ~150.
 * Đầy thì hạt mới GHI ĐÈ hạt cũ nhất (hiệu ứng mới — vd. lúc chết — luôn hiện đủ, không bị bỏ).
 */
const MAX_PARTICLES = 160;
/** Trần chữ nổi cùng lúc (+3, COMBO…) — quá số này thì bỏ chữ cũ nhất. */
const MAX_POPUPS = 10;

const FEATHER_COLORS = ['#fff3c4', '#ffd23f', '#ffffff'] as const;
const HIT_COLORS = ['#ffffff', '#ffd23f', '#ff6b6b', '#ffb703'] as const;
const PUFF_COLOR = 'rgba(255,255,255,0.9)';

/** Chuỗi font theo cỡ chữ — tạo 1 lần, tránh dựng chuỗi + parse font mỗi khung. */
const fontCache = new Map<number, string>();
const fontFor = (size: number): string => {
  let f = fontCache.get(size);
  if (!f) fontCache.set(size, (f = `900 ${size}px ${FONT}`));
  return f;
};

/**
 * Hạt hiệu ứng dùng POOL CỐ ĐỊNH: MAX_PARTICLES object tạo sẵn 1 lần, tái sử dụng mãi
 * → không cấp phát object nào trong vòng lặp, không sinh rác cho GC (nguyên nhân giật trên máy yếu).
 * `pool[0..count)` là hạt đang sống; hạt chết được đổi chỗ với hạt cuối (O(1), không dịch mảng).
 */
export class Particles {
  private readonly pool: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 0, color: '', g: 0, rot: 0, vr: 0, shape: DOT,
  }));
  private count = 0;
  /** vị trí ghi đè kế tiếp khi pool đầy (xoay vòng) */
  private overwrite = 0;
  private pops: Popup[] = [];
  private readonly rings: Ring[] = Array.from({ length: MAX_RINGS }, () => ({ x: 0, y: 0, r0: 0, r1: 0, life: 0, max: 1, color: '', w: 2 }));

  /** Số hạt đang sống (debug / đo hiệu năng). */
  get active(): number {
    return this.count;
  }

  clear(): void {
    this.count = 0;
    this.pops.length = 0;
    for (const r of this.rings) r.life = 0;
  }

  /** Chữ nổi (+3, COMBO x2...). */
  text(x: number, y: number, text: string, color: string, size = 20, life = 0.9, rise = 38): void {
    if (this.pops.length >= MAX_POPUPS) this.pops.shift();
    this.pops.push({ x, y, text, color, size, life, max: life, font: fontFor(size), rise });
  }

  /** Vòng sóng loang r0 → r1 trong `life` giây (đầy thì dùng lại vòng sắp tắt nhất). */
  ring(x: number, y: number, color: string, r0: number, r1: number, life = 0.28, w = 2.5): void {
    let slot = this.rings[0];
    for (const r of this.rings) {
      if (r.life <= 0) {
        slot = r;
        break;
      }
      if (r.life < slot.life) slot = r;
    }
    slot.x = x; slot.y = y; slot.r0 = r0; slot.r1 = r1; slot.life = slot.max = life; slot.color = color; slot.w = w;
  }

  /**
   * Cụm tia CÓ HƯỚNG: toả hình nón quanh góc `angle` (rad, 0 = sang phải), độ mở `spread`.
   * Ăn vật phẩm: bắn về phía trước theo đà bay → cảm giác "lao qua, hốt luôn" thay vì nổ tròn tại chỗ.
   */
  burstDir(x: number, y: number, angle: number, spread: number, colors: readonly string[], n = 14, speed = 300): void {
    for (let i = 0; i < n; i++) {
      const a = angle + (i / Math.max(1, n - 1) - 0.5) * spread + rand(-0.08, 0.08);
      const s = rand(speed * 0.45, speed);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.22, 0.42), rand(1.6, 3.2), pick(colors), 180, rand(0, 6), rand(-16, 16), i % 3 === 0 ? DOT : SPARK);
    }
  }

  /** Bụi đất khi chim rơi chạm đất. */
  dust(x: number, y: number): void {
    for (let i = 0; i < 8; i++) {
      const dir = i % 2 ? 1 : -1;
      this.add(x + rand(-6, 6), y, dir * rand(40, 130), rand(-70, -20), rand(0.3, 0.5), rand(2.5, 4.5), i % 3 ? 'rgba(222,200,140,0.9)' : PUFF_COLOR, 160, 0, 0, DOT);
    }
  }

  private add(x: number, y: number, vx: number, vy: number, life: number, size: number, color: string, g: number, rot: number, vr: number, shape: Shape): void {
    let p: Particle;
    if (this.count < MAX_PARTICLES) p = this.pool[this.count++];
    else {
      p = this.pool[this.overwrite];
      this.overwrite = (this.overwrite + 1) % MAX_PARTICLES;
    }
    p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = life; p.max = life; p.size = size;
    p.color = color; p.g = g; p.rot = rot; p.vr = vr; p.shape = shape;
  }

  /** Bùng nổ nhiều màu khi ăn vật phẩm. */
  burst(x: number, y: number, colors: readonly string[], n = 18, speed = 240): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.2, 0.2);
      const s = rand(speed * 0.4, speed);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.35, 0.7), rand(2, 4), pick(colors), 260, rand(0, 6), rand(-14, 14), i % 2 ? SPARK : DOT);
    }
  }

  /** Lông vũ + bụi khí nhỏ bay ra sau lưng khi vỗ cánh. */
  flap(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      this.add(x, y, rand(-140, -50), rand(-20, 90), rand(0.45, 0.75), rand(2.5, 4.5), pick(FEATHER_COLORS), 220, rand(0, 6), rand(-9, 9), FEATHER);
    }
    for (let i = 0; i < 3; i++) {
      this.add(x + rand(-4, 4), y + rand(-4, 6), rand(-90, -30), rand(10, 60), rand(0.25, 0.4), rand(2, 3.5), PUFF_COLOR, 0, 0, 0, DOT);
    }
  }

  hit(x: number, y: number, n = 22): void {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const s = rand(120, 340);
      this.add(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.4, 0.8), rand(2, 4.5), pick(HIT_COLORS), 600, rand(0, 6), rand(-12, 12), i % 3 === 0 ? FEATHER : SPARK);
    }
  }

  /**
   * Thoát chết sát nút: vài tia sáng nhỏ toé ra phía SAU từ điểm lướt sát mép ống
   * (dir = -1: mép ở trên chim, +1: mép ở dưới) — nhỏ, ngắn, không che tầm nhìn.
   */
  nearMiss(x: number, y: number, dir: number, color: string): void {
    for (let i = 0; i < 6; i++) {
      this.add(x + rand(-4, 4), y, rand(-260, -120), dir * rand(20, 90), rand(0.18, 0.32), rand(1.6, 2.6), i % 2 ? color : '#ffffff', 0, rand(0, 6), rand(-20, 20), SPARK);
    }
    // tia sáng 4 cánh ngay tại mép vừa lướt qua — trôi theo ống, xoay nhẹ, tắt nhanh
    this.add(x + 4, y, -150, 0, 0.3, 7, '#ffffff', 0, 0, 3, GLINT);
  }

  /**
   * Mảnh vỡ tại điểm va chạm: bắn theo hình nón quanh pháp tuyến `angle` (hướng từ điểm chạm về phía chim),
   * rơi nhanh theo trọng lực, xoay — màu theo ống bị đâm.
   */
  shards(x: number, y: number, angle: number, colors: readonly string[], n = 10): void {
    for (let i = 0; i < n; i++) {
      const a = angle + (i / Math.max(1, n - 1) - 0.5) * 2.2 + rand(-0.15, 0.15);
      const sp = rand(110, 280);
      this.add(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 60, rand(0.4, 0.7), rand(2.6, 4.6), pick(colors), 900, rand(0, 6), rand(-18, 18), SHARD);
    }
  }

  /** Giọt mồ hôi văng ra sau đầu (thoát chết sát nút). */
  sweat(x: number, y: number): void {
    for (let i = 0; i < 2; i++) this.add(x - i * 4, y + i * 3, rand(-120, -70), rand(-110, -60), rand(0.35, 0.5), rand(2.6, 3.4), '#8fd8ff', 520, 0, 0, DROP);
  }

  score(x: number, y: number, color: string): void {
    for (let i = 0; i < 7; i++) {
      this.add(x + rand(-6, 6), y + rand(-10, 10), rand(-40, 40), rand(-160, -60), rand(0.35, 0.6), rand(1.8, 3), color, 120, 0, 0, DOT);
    }
  }

  update(dt: number): void {
    const l = this.pool;
    const drag = 1 - 1.6 * dt;
    for (let i = this.count - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) {
        // đổi chỗ với hạt sống cuối cùng — object chết quay về cuối pool để dùng lại
        const last = --this.count;
        l[i] = l[last];
        l[last] = p;
        continue;
      }
      p.vx *= drag;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    if (this.overwrite >= this.count) this.overwrite = 0;
    for (const r of this.rings) if (r.life > 0) r.life -= dt;
    const pops = this.pops;
    let n = 0;
    for (let i = 0; i < pops.length; i++) {
      const p = pops[i];
      p.life -= dt;
      p.y -= p.rise * dt;
      if (p.life > 0) pops[n++] = p;
    }
    pops.length = n;
  }

  /**
   * Hạt xoay vẽ bằng setTransform tính sẵn (ma trận nền × dịch × xoay) thay cho save/translate/rotate/restore
   * từng hạt — save/restore sao chép toàn bộ trạng thái canvas, đắt khi có hàng trăm hạt.
   */
  render(c: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      const k = 1 - r.life / r.max; // 0 → 1
      c.globalAlpha = (1 - k) * 0.9;
      c.strokeStyle = r.color;
      c.lineWidth = r.w * (1 - k * 0.6);
      c.beginPath();
      c.arc(r.x, r.y, r.r0 + (r.r1 - r.r0) * (1 - (1 - k) * (1 - k)), 0, TAU);
      c.stroke();
    }
    c.globalAlpha = 1;
    if (!this.count && !this.pops.length) return;
    // ma trận nền (scale màn hình + rung) — lấy 1 lần mỗi khung
    const { a, b, c: mc, d, e, f } = c.getTransform();
    if (this.count) {
      for (let i = 0; i < this.count; i++) {
        const p = this.pool[i];
        c.globalAlpha = p.life > 0 ? p.life / p.max : 0;
        c.fillStyle = p.color;
        c.beginPath();
        if (p.shape === DOT) {
          c.arc(p.x, p.y, p.size, 0, TAU);
        } else {
          const cos = Math.cos(p.rot);
          const sin = Math.sin(p.rot);
          c.setTransform(a * cos + mc * sin, b * cos + d * sin, mc * cos - a * sin, d * cos - b * sin, a * p.x + mc * p.y + e, b * p.x + d * p.y + f);
          const z = p.size;
          if (p.shape === FEATHER) c.ellipse(0, 0, z * 1.7, z * 0.65, 0, 0, TAU);
          else if (p.shape === SHARD) {
            c.moveTo(-z, -z * 0.6);
            c.lineTo(z, -z * 0.2);
            c.lineTo(-z * 0.2, z * 0.8);
            c.closePath();
          } else if (p.shape === GLINT) {
            // ngôi sao 4 cánh mảnh; phóng to rồi thu lại theo tuổi hạt
            const k = p.life / p.max;
            const r = z * Math.sin(k * Math.PI);
            const w = r * 0.22;
            c.moveTo(0, -r);
            c.lineTo(w, -w);
            c.lineTo(r, 0);
            c.lineTo(w, w);
            c.lineTo(0, r);
            c.lineTo(-w, w);
            c.lineTo(-r, 0);
            c.lineTo(-w, -w);
            c.closePath();
          } else if (p.shape === DROP) {
            c.moveTo(0, -z * 1.6);
            c.quadraticCurveTo(z * 1.2, 0, 0, z);
            c.quadraticCurveTo(-z * 1.2, 0, 0, -z * 1.6);
          } else c.rect(-z / 2, -z / 2, z, z);
          c.setTransform(a, b, mc, d, e, f);
        }
        c.fill();
      }
      c.globalAlpha = 1;
    }

    if (!this.pops.length) return;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.strokeStyle = '#2b1d0e';
    for (const p of this.pops) {
      const age = p.max - p.life;
      const s = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1.1 - Math.min(0.1, (age - 0.12) * 0.4);
      c.globalAlpha = Math.min(1, p.life / (p.max * 0.4));
      c.setTransform(a * s, b * s, mc * s, d * s, a * p.x + mc * p.y + e, b * p.x + d * p.y + f);
      c.font = p.font;
      c.lineWidth = p.size * 0.18;
      c.strokeText(p.text, 0, 0);
      c.fillStyle = p.color;
      c.fillText(p.text, 0, 0);
    }
    c.setTransform(a, b, mc, d, e, f);
    c.globalAlpha = 1;
  }
}
