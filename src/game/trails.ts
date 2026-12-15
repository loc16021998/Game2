import type { TrailStyle } from '../data/shop';

/** Phase 13: vẽ vệt bay. Dùng chung cho chim trong game, replay và ô xem trước ở cửa hàng. */
export interface TrailPoint {
  x: number;
  y: number;
}

const TAU = Math.PI * 2;

function heart(c: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  c.beginPath();
  c.moveTo(x, y + s * 0.35);
  c.bezierCurveTo(x - s, y - s * 0.35, x - s * 0.45, y - s * 1.05, x, y - s * 0.45);
  c.bezierCurveTo(x + s * 0.45, y - s * 1.05, x + s, y - s * 0.35, x, y + s * 0.35);
  c.fill();
}

function star(c: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? s * 0.38 : s;
    const a = rot + (i * Math.PI) / 4;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
  c.fill();
}

/**
 * @param pts   điểm mới nhất trước (pts[0] = vị trí chim)
 * @param glow  0..1 — độ đậm sau cú vỗ cánh (vệt mặc định chỉ hiện khi vừa vỗ)
 * @param speed tốc độ cuộn thế giới (dời điểm cũ sang trái)
 */
/** Vệt bắt đầu phía sau thân (px) — nếu không, phần đậm nhất của vệt bị đuôi gà che mất. */
const TAIL_CLEAR = 22;

export function drawTrail(
  c: CanvasRenderingContext2D,
  style: TrailStyle,
  pts: readonly TrailPoint[],
  color: string,
  glow: number,
  speed: number,
  radius: number,
  time: number,
): void {
  const n = pts.length;
  if (n < 2) return;
  const vis = style === 'skin' ? glow : Math.max(0.6, glow);
  if (vis <= 0.02) return;
  c.save();
  for (let i = 1; i < n; i++) {
    const p = pts[i];
    const k = 1 - i / n;
    const x = p.x - TAIL_CLEAR - i * speed * (1 / 60);
    const y = p.y;
    switch (style) {
      case 'skin':
        c.globalAlpha = 0.35 * k * vis;
        c.fillStyle = color;
        c.beginPath();
        c.arc(x, y, radius * (0.35 + 0.55 * k), 0, TAU);
        c.fill();
        break;
      case 'bubble': {
        if (i % 2) break;
        const r = radius * (0.22 + 0.4 * (1 - k));
        const yy = y + Math.sin(i * 1.3 + time * 6) * 2.5 - (1 - k) * 6;
        c.globalAlpha = 0.85 * k * vis;
        c.strokeStyle = '#9fd8ff';
        c.lineWidth = 1.6;
        c.beginPath();
        c.arc(x, yy, r, 0, TAU);
        c.stroke();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(x - r * 0.35, yy - r * 0.35, Math.max(1, r * 0.22), 0, TAU);
        c.fill();
        break;
      }
      case 'pixel': {
        const s = Math.max(2, Math.round((radius * (0.35 + 0.6 * k)) / 2) * 2);
        c.globalAlpha = 0.7 * k * vis;
        c.fillStyle = i % 4 < 2 ? color : '#2b1d0e';
        c.fillRect(Math.round(x / 4) * 4 - s / 2, Math.round(y / 4) * 4 - s / 2, s, s);
        break;
      }
      case 'heart':
        if (i % 3) break;
        c.globalAlpha = 0.9 * k * vis;
        c.fillStyle = i % 6 ? '#ff5d8f' : '#ff9ec0';
        heart(c, x, y + Math.sin(i + time * 5) * 2, radius * 0.5 * (0.55 + 0.45 * k));
        break;
      case 'spark':
        if (i % 2) break;
        c.globalAlpha = k * vis;
        c.fillStyle = i % 4 ? '#fff38a' : '#ffffff';
        star(c, x, y + Math.sin(i * 2.1) * 4, radius * 0.45 * k + 1.5, time * 4 + i);
        break;
      case 'fire': {
        const g = Math.min(1, i / (n * 0.7));
        c.globalAlpha = 0.65 * k * vis;
        c.fillStyle = g < 0.25 ? '#fff3a0' : g < 0.55 ? '#ffb02e' : g < 0.8 ? '#ff6a1f' : '#d8322a';
        c.beginPath();
        c.arc(x, y - (1 - k) * 8, radius * (0.3 + 0.6 * k) * (0.85 + 0.25 * Math.sin(time * 30 + i * 1.7)), 0, TAU);
        c.fill();
        break;
      }
      case 'snow':
        if (i % 2) break;
        c.globalAlpha = 0.95 * k * vis;
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.5;
        {
          const s = radius * 0.42 * (0.5 + 0.5 * k) + 1.5;
          const yy = y + Math.sin(i * 1.7 + time * 3) * 3;
          c.beginPath();
          for (let a = 0; a < 3; a++) {
            const ang = time * 1.5 + i + (a * Math.PI) / 3;
            c.moveTo(x - Math.cos(ang) * s, yy - Math.sin(ang) * s);
            c.lineTo(x + Math.cos(ang) * s, yy + Math.sin(ang) * s);
          }
          c.stroke();
        }
        break;
      case 'mai':
        if (i % 2) break;
        c.globalAlpha = k * vis;
        {
          const s = radius * 0.32 * (0.6 + 0.4 * k) + 1;
          const yy = y + Math.sin(i * 1.3 + time * 4) * 3 + (1 - k) * 5;
          c.save();
          c.translate(x, yy);
          c.rotate(time * 2 + i);
          c.fillStyle = '#ffd23f';
          for (let p = 0; p < 5; p++) {
            c.rotate(TAU / 5);
            c.beginPath();
            c.ellipse(0, -s * 0.6, s * 0.42, s * 0.62, 0, 0, TAU);
            c.fill();
          }
          c.fillStyle = '#ff8c42';
          c.beginPath();
          c.arc(0, 0, s * 0.28, 0, TAU);
          c.fill();
          c.restore();
        }
        break;
      case 'rainbow':
        c.globalAlpha = 0.6 * k * vis;
        c.fillStyle = `hsl(${(i * 26 + time * 140) % 360} 95% 62%)`;
        c.beginPath();
        c.arc(x, y, radius * (0.35 + 0.5 * k), 0, TAU);
        c.fill();
        break;
    }
  }
  c.restore();
}
