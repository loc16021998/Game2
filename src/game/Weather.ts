import type { Weather as WeatherKind } from '../data/events';
import { GROUND_Y, WORLD } from './config';

/** Phase 14: tuyết / cánh mai rơi — thuần trang trí, vẽ sau ống, trước chim. */
interface Flake {
  x: number;
  y: number;
  r: number;
  vy: number;
  sway: number;
  ph: number;
  rot: number;
}

const TAU = Math.PI * 2;

export class Weather {
  private kind: WeatherKind | null = null;
  private flakes: Flake[] = [];
  private t = 0;

  set(kind: WeatherKind | null, reduced: boolean): void {
    const n = kind ? (reduced ? 14 : kind === 'snow' ? 46 : 24) : 0;
    if (kind === this.kind && n === this.flakes.length) return;
    this.kind = kind;
    this.flakes = Array.from({ length: n }, () => this.spawn(true));
  }

  private spawn(anywhere: boolean): Flake {
    const petal = this.kind === 'petals';
    return {
      x: Math.random() * (WORLD.W + 40) - 20,
      y: anywhere ? Math.random() * GROUND_Y : -10 - Math.random() * 40,
      r: petal ? 3 + Math.random() * 2.5 : 1.2 + Math.random() * 2.4,
      vy: petal ? 26 + Math.random() * 22 : 18 + Math.random() * 34,
      sway: petal ? 18 : 10 + Math.random() * 10,
      ph: Math.random() * TAU,
      rot: Math.random() * TAU,
    };
  }

  update(dt: number, speed: number): void {
    if (!this.kind) return;
    this.t += dt;
    for (let i = 0; i < this.flakes.length; i++) {
      const f = this.flakes[i];
      f.y += f.vy * dt;
      f.x -= (speed * 0.12 + 6) * dt;
      f.rot += dt * 1.5;
      if (f.y > GROUND_Y + 8 || f.x < -24) this.flakes[i] = this.spawn(false);
    }
  }

  render(c: CanvasRenderingContext2D): void {
    if (!this.kind || !this.flakes.length) return;
    c.save();
    for (const f of this.flakes) {
      const x = f.x + Math.sin(this.t * 1.3 + f.ph) * f.sway * 0.3;
      if (this.kind === 'snow') {
        c.globalAlpha = 0.55 + f.r * 0.12;
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(x, f.y, f.r, 0, TAU);
        c.fill();
      } else {
        // cánh mai: 5 cánh vàng, nhuỵ cam
        c.globalAlpha = 0.9;
        c.save();
        c.translate(x, f.y);
        c.rotate(f.rot);
        c.fillStyle = '#ffd23f';
        for (let k = 0; k < 5; k++) {
          c.rotate(TAU / 5);
          c.beginPath();
          c.ellipse(0, -f.r * 0.6, f.r * 0.42, f.r * 0.62, 0, 0, TAU);
          c.fill();
        }
        c.fillStyle = '#ff8c42';
        c.beginPath();
        c.arc(0, 0, f.r * 0.28, 0, TAU);
        c.fill();
        c.restore();
      }
    }
    c.restore();
  }
}
