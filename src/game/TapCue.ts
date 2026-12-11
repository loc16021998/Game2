import { FONT } from './config';

/**
 * Gợi ý chạm trực quan ở màn chờ (Show, Don't Tell): vòng sóng lan ra quanh chim + ngón tay
 * “gõ” theo nhịp + nhãn ngắn TAP. Không chữ dài, không hộp che màn hình.
 * Chạm lần đầu → gợi ý phóng nhẹ rồi tan trong ~0,3 s tại chỗ, ván chạy ngay (không chờ hiệu ứng).
 */
export const TAP_CUE = {
  PERIOD: 1.15, // s giữa 2 lần “gõ”
  RING_FROM: 22, // bán kính vòng sóng lúc bắt đầu (px logic) — vừa ôm chim
  RING_TO: 50,
  FADE: 0.3, // s tan khi bắt đầu ván
  FINGER_DX: 36, // ngón tay: chéo dưới-phải chim, chỉ lên chim
  FINGER_DY: 40,
} as const;

export class TapCue {
  /** 0..1 — 1 ở màn chờ, giảm dần về 0 sau khi bắt đầu ván */
  alpha = 0;
  private t = 0;
  private x = 0;
  private y = 0;
  /** chuột / bàn phím (không có màn cảm ứng) → nhãn “CLICK · SPACE” thay vì “TAP” */
  desktop = false;

  update(dt: number, showing: boolean, x: number, y: number): void {
    if (showing) {
      // hiện mượt lúc mới vào màn chờ (không bật “phụt” giữa lúc màn thua đang mờ đi)
      this.alpha = Math.min(1, this.alpha + dt / 0.25);
      this.t += dt;
      this.x = x;
      this.y = y;
    } else if (this.alpha > 0) {
      this.alpha = Math.max(0, this.alpha - dt / TAP_CUE.FADE);
    } else {
      this.t = 0; // lần hiện sau bắt đầu lại từ nhịp gõ đầu
    }
  }

  /** Bỏ ngay (replay, reset vào trạng thái khác) */
  clear(): void {
    this.alpha = 0;
    this.t = 0;
  }

  render(c: CanvasRenderingContext2D, reduced: boolean, leaving: boolean): void {
    const a = this.alpha;
    if (a <= 0.01) return;
    const { x, y } = this;
    // khi rời đi: phóng nhẹ + tan (ease-out), chim đã bay khỏi điểm này nên không che gì
    const out = leaving ? 1 - a : 0;
    const grow = 1 + out * 0.35;
    const P = TAP_CUE.PERIOD;
    const ph = reduced ? 0.5 : (this.t % P) / P; // 0..1 trong 1 nhịp gõ
    c.save();
    c.lineCap = 'round';

    // ── vòng sóng: 2 vòng lệch nửa nhịp, nở từ quanh chim ra ngoài rồi tắt ──
    const rings = reduced ? [0.45] : [ph, (ph + 0.5) % 1];
    for (const k of rings) {
      const r = (TAP_CUE.RING_FROM + (TAP_CUE.RING_TO - TAP_CUE.RING_FROM) * easeOut(k)) * grow;
      c.globalAlpha = a * (reduced ? 0.5 : 0.75 * (1 - k));
      c.strokeStyle = '#ffffff';
      c.lineWidth = 3 * (1 - k * 0.5);
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.stroke();
    }

    // ── ngón tay: nhấn vào (0–14% nhịp) rồi nhấc ra — đúng lúc vòng sóng mới bắt đầu nở ──
    const press = reduced ? 0 : ph < 0.14 ? Math.sin((ph / 0.14) * Math.PI) : 0;
    const fx = x + TAP_CUE.FINGER_DX - press * 5 + out * 10;
    const fy = y + TAP_CUE.FINGER_DY - press * 6 + out * 10;
    c.globalAlpha = a;
    c.translate(fx, fy);
    c.rotate(-0.42); // nghiêng chỉ về phía chim
    c.scale(1 - press * 0.1, 1 - press * 0.1);
    drawHand(c);
    c.restore();

    // ── nhãn ngắn: TAP (cảm ứng) / CLICK · SPACE (máy tính) ──
    c.save();
    const label = this.desktop ? 'CLICK · SPACE' : 'TAP';
    const lx = x + TAP_CUE.FINGER_DX + 4;
    const ly = y + TAP_CUE.FINGER_DY + 30 + out * 8;
    c.globalAlpha = a * (reduced ? 1 : 0.85 + 0.15 * Math.cos(ph * Math.PI * 2));
    c.font = `900 ${this.desktop ? 12 : 16}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#2b1d0e';
    c.strokeText(label, lx, ly);
    c.fillStyle = '#ffffff';
    c.fillText(label, lx, ly);
    c.restore();
  }
}

/**
 * Bàn tay găng trắng kiểu sticker (vẽ bằng path, không dùng emoji → giống nhau trên mọi máy).
 * Gốc toạ độ ≈ giữa ngón trỏ, ngón trỏ chỉ lên trên.
 */
function drawHand(c: CanvasRenderingContext2D): void {
  const shapes = (): void => {
    c.beginPath();
    c.roundRect(-5, -17, 10, 24, 5); // ngón trỏ
    c.roundRect(-8, 1, 23, 17, 7); // nắm tay
    c.roundRect(-12, 5, 9, 8, 4); // ngón cái
  };
  // bóng đổ → nổi trên mọi nền stage (trời sáng / đêm / tuyết)
  c.save();
  c.translate(2, 3);
  c.fillStyle = 'rgba(14,16,36,0.3)';
  shapes();
  c.fill();
  c.restore();
  // viền ngoài dày (gộp các hình) rồi tô trắng đè lên → một khối liền
  c.lineJoin = 'round';
  c.strokeStyle = '#2b1d0e';
  c.lineWidth = 5;
  shapes();
  c.stroke();
  c.fillStyle = '#ffffff';
  c.fill();
  // nếp đốt ngón trên nắm tay
  c.strokeStyle = 'rgba(43,29,14,0.45)';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(5, 3);
  c.lineTo(5, 9);
  c.moveTo(10, 3);
  c.lineTo(10, 9);
  c.stroke();
}

function easeOut(k: number): number {
  return 1 - (1 - k) * (1 - k);
}
