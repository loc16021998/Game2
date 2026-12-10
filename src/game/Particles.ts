import { FONT } from './config';

type Shape = 'dot' | 'feather' | 'spark';

interface Popup {
  x: number; y: number; text: string; color: string; size: number; life: number; max: number;
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number;
  color: string; g: number; rot: number; vr: number; shape: Shape;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T>(arr: readonly T[]): T => arr[(Math.random() * arr.length) | 0];
const MAX_PARTICLES = 300;

const FEATHER_COLORS = ['#fff3c4', '#ffd23f', '#ffffff'] as const;

export class Particles {
  private list: Particle[] = [];
  private pops: Popup[] = [];

  clear(): void {
    this.list.length = 0;
    this.pops.length = 0;
  }

  /** Chữ nổi (+3, COMBO x2...). */
  text(x: number, y: number, text: string, color: string, size = 20, life = 0.9): void {
    this.pops.push({ x, y, text, color, size, life, max: life });
  }

  /** Bùng nổ nhiều màu khi ăn vật phẩm. */
  burst(x: number, y: number, colors: readonly string[], n = 18, speed = 240): void {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2);
      const s = rand(speed * 0.4, speed);
      this.add({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.35, 0.7), size: rand(2, 4),
        color: pick(colors), g: 260, rot: rand(0, 6), vr: rand(-14, 14), shape: i % 2 ? 'spark' : 'dot',
      });
    }
  }

  private add(p: Omit<Particle, 'max'>): void {
    // p luôn là object mới tạo ở nơi gọi → gắn thêm max, không cần sao chép
    if (this.list.length < MAX_PARTICLES) this.list.push(Object.assign(p, { max: p.life }) as Particle);
  }

  /** Lông vũ + bụi khí nhỏ bay ra sau lưng khi vỗ cánh. */
  flap(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      this.add({
        x, y, vx: rand(-140, -50), vy: rand(-20, 90), life: rand(0.45, 0.75), size: rand(2.5, 4.5),
        color: pick(FEATHER_COLORS), g: 220, rot: rand(0, 6), vr: rand(-9, 9), shape: 'feather',
      });
    }
    for (let i = 0; i < 3; i++) {
      this.add({
        x: x + rand(-4, 4), y: y + rand(-4, 6), vx: rand(-90, -30), vy: rand(10, 60), life: rand(0.25, 0.4),
        size: rand(2, 3.5), color: 'rgba(255,255,255,0.9)', g: 0, rot: 0, vr: 0, shape: 'dot',
      });
    }
  }

  hit(x: number, y: number): void {
    for (let i = 0; i < 22; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(120, 340);
      this.add({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.4, 0.8), size: rand(2, 4.5),
        color: pick(['#ffffff', '#ffd23f', '#ff6b6b', '#ffb703']), g: 600, rot: rand(0, 6), vr: rand(-12, 12),
        shape: i % 3 === 0 ? 'feather' : 'spark',
      });
    }
  }

  score(x: number, y: number, color: string): void {
    for (let i = 0; i < 7; i++) {
      this.add({
        x: x + rand(-6, 6), y: y + rand(-10, 10), vx: rand(-40, 40), vy: rand(-160, -60), life: rand(0.35, 0.6),
        size: rand(1.8, 3), color, g: 120, rot: 0, vr: 0, shape: 'dot',
      });
    }
  }

  update(dt: number): void {
    const l = this.list;
    for (let i = l.length - 1; i >= 0; i--) {
      const p = l[i];
      p.life -= dt;
      if (p.life <= 0) {
        l[i] = l[l.length - 1];
        l.pop();
        continue;
      }
      p.vx *= 1 - 1.6 * dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
    for (let i = this.pops.length - 1; i >= 0; i--) {
      const p = this.pops[i];
      p.life -= dt;
      p.y -= 38 * dt;
      if (p.life <= 0) this.pops.splice(i, 1);
    }
  }

  render(c: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      c.fillStyle = p.color;
      if (p.shape === 'dot') {
        c.beginPath();
        c.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        c.fill();
      } else {
        c.save();
        c.translate(p.x, p.y);
        c.rotate(p.rot);
        c.beginPath();
        if (p.shape === 'feather') c.ellipse(0, 0, p.size * 1.7, p.size * 0.65, 0, 0, Math.PI * 2);
        else c.rect(-p.size / 2, -p.size / 2, p.size, p.size);
        c.fill();
        c.restore();
      }
    }
    c.globalAlpha = 1;

    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    for (const p of this.pops) {
      const age = p.max - p.life;
      const scale = age < 0.12 ? 0.6 + (age / 0.12) * 0.5 : 1.1 - Math.min(0.1, (age - 0.12) * 0.4);
      c.save();
      c.globalAlpha = Math.min(1, p.life / (p.max * 0.4));
      c.translate(p.x, p.y);
      c.scale(scale, scale);
      c.font = `900 ${p.size}px ${FONT}`;
      c.lineWidth = p.size * 0.18;
      c.strokeStyle = '#2b1d0e';
      c.strokeText(p.text, 0, 0);
      c.fillStyle = p.color;
      c.fillText(p.text, 0, 0);
      c.restore();
    }
  }
}
