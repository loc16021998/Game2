import { OBSTACLE, PICKUPS, type PickupKind, type PickupPlacement } from '../../config/balance';
import { FONT } from '../config';
import type { Obstacle } from '../obstacles/Obstacle';
import { A11Y } from '../a11y';

/** Vật phẩm "lip" bám theo mép ống (kể cả ống di chuyển). */
export interface PickupAnchor {
  obstacle: Obstacle;
  edge: 'top' | 'bottom';
  offset: number;
}

export interface PickupInit {
  kind: PickupKind;
  placement: PickupPlacement;
  x: number;
  y: number;
  anchor?: PickupAnchor;
}

export class Pickup {
  readonly kind: PickupKind;
  readonly placement: PickupPlacement;
  readonly value: number;
  readonly anchor: PickupAnchor | null;
  x: number;
  y: number;
  collected = false;
  missed = false;
  private t = Math.random() * 6;

  /** Phase 12: bản sao để vẽ replay (anchor trỏ ống thật nhưng render chỉ dùng x/y). */
  clone(): Pickup {
    return Object.assign(Object.create(Pickup.prototype), this) as Pickup;
  }

  /** Chép trạng thái vào object có sẵn (khung replay dùng lại, không cấp phát). */
  copyTo(dst: Pickup): Pickup {
    return Object.assign(dst, this);
  }

  constructor(o: PickupInit) {
    this.kind = o.kind;
    this.placement = o.placement;
    this.value = PICKUPS.kinds[o.kind].value;
    this.anchor = o.anchor ?? null;
    this.x = o.x;
    this.y = o.y;
    this.follow();
  }

  get isBait(): boolean {
    return this.placement === 'bait';
  }
  get active(): boolean {
    return !this.collected && !this.missed;
  }

  update(dt: number, speed: number): void {
    this.t += dt;
    if (this.anchor) this.follow();
    else this.x -= speed * dt;
  }

  private follow(): void {
    if (!this.anchor) return;
    const o = this.anchor.obstacle;
    this.x = o.x + OBSTACLE.WIDTH / 2;
    this.y = this.anchor.edge === 'top' ? o.topY + this.anchor.offset : o.botY - this.anchor.offset;
  }

  render(c: CanvasRenderingContext2D): void {
    if (this.collected) return;
    const R = PICKUPS.RADIUS;
    const y = this.y + Math.sin(this.t * 4) * 1.5; // nhún nhẹ, chỉ là hình ảnh
    c.save();
    if (this.missed) c.globalAlpha = 0.35;

    if (this.isBait) this.renderLure(c, y);

    // hào quang
    const glow = c.createRadialGradient(this.x, y, 2, this.x, y, R * 2.4);
    const glowColor = this.kind === 'combo_star' ? '255,110,220' : '255,215,64';
    glow.addColorStop(0, `rgba(${glowColor},${0.55 + Math.sin(this.t * 6) * 0.15})`);
    glow.addColorStop(1, `rgba(${glowColor},0)`);
    c.fillStyle = glow;
    c.beginPath();
    c.arc(this.x, y, R * 2.4, 0, Math.PI * 2);
    c.fill();

    c.translate(this.x, y);
    c.lineWidth = A11Y.clear ? 3.5 : 2.2;
    c.strokeStyle = A11Y.clear ? '#000000' : '#2b1d0e';
    if (this.kind === 'risk_coin') {
      const sx = Math.max(0.18, Math.abs(Math.cos(this.t * 4)));
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.ellipse(0, 0, R * sx, R, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffb703';
      c.beginPath();
      c.ellipse(0, 0, R * sx * 0.6, R * 0.6, 0, 0, Math.PI * 2);
      c.fill();
      if (sx > 0.6) {
        c.fillStyle = '#7a4b00';
        c.font = `900 11px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(String(this.value), 0, 1);
      }
    } else {
      c.rotate(this.t * 2.2);
      c.fillStyle = '#ff6ad5';
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = i % 2 === 0 ? R + 3 : R * 0.48;
        c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(-2, -2, 2.2, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  /** "Làn gió" hấp dẫn dẫn về phía mồi nhử. */
  private renderLure(c: CanvasRenderingContext2D, y: number): void {
    c.save();
    // dây câu + lưỡi câu móc vào đồng xu: ký hiệu "mồi nhử" nhất quán (đung đưa nhẹ theo nhịp nhún)
    const R = PICKUPS.RADIUS;
    const sway = Math.sin(this.t * 2) * 3;
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 1.5;
    c.beginPath();
    c.moveTo(this.x + sway, y - R - 46);
    c.lineTo(this.x, y - R - 3);
    c.stroke();
    c.strokeStyle = '#2b1d0e';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(this.x - 3.5, y - R - 3, 3.5, 0, Math.PI, false); // móc câu ⌣
    c.stroke();
    c.fillStyle = '#ff4d6d';
    c.beginPath();
    c.arc(this.x + sway, y - R - 46, 3.5, 0, Math.PI * 2); // phao đỏ nhỏ ở đầu dây
    c.fill();
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.55)';
    c.lineWidth = 2;
    c.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const lane = (i - 1.5) * 9;
      const off = ((this.t * 90 + i * 23) % 70) - 70;
      c.globalAlpha = 0.25 + 0.5 * (1 - Math.abs(off + 35) / 35);
      c.beginPath();
      c.moveTo(this.x + off - 26, y + lane);
      c.lineTo(this.x + off - 10, y + lane * 0.6);
      c.stroke();
    }
    c.restore();
  }
}
