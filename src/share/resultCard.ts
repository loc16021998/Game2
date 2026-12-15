import { SHARE, displayUrl } from '../config/share';
import { FONT } from '../game/config';
import { Bird } from '../game/Bird';
import { drawStrip } from '../game/scenery';
import { quoted, type ShareResult } from './share';

const INK = '#2b1d0e';
const PAPER = '#fff8e1';

/** Vẽ thẻ kết quả 1080×1350 (4:5) — gửi qua Zalo / Messenger / Facebook đều đẹp. */
export function renderResultCard(d: ShareResult): HTMLCanvasElement {
  const W = SHARE.CARD_W;
  const H = SHARE.CARD_H;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const font = (w: number, px: number) => `${w} ${px}px ${FONT}`;

  // ── nền: trời + làng / phố theo stage ──
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, d.stageColors[0]);
  sky.addColorStop(1, d.stageColors[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  sceneBase(c, W, H, d.scene);
  c.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 397) % W;
    const y = 40 + ((i * 211) % 220);
    c.beginPath();
    c.arc(x, y, 3 + (i % 3) * 2, 0, Math.PI * 2);
    c.fill();
  }

  // ── tiêu đề + gà ──
  c.save();
  c.translate(110, 150);
  c.rotate(-0.06);
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  outlined(c, 'FLAP', 0, 0, font(900, 120), '#ffffff', 16);
  outlined(c, 'ROAST', 0, 112, font(900, 120), '#ffd23f', 16);
  c.restore();

  const bird = new Bird();
  bird.skin = d.skin;
  bird.x = 0;
  bird.y = 0;
  bird.rot = -0.35;
  c.save();
  c.translate(870, 170);
  c.scale(5.2, 5.2);
  bird.render(c, false);
  c.restore();

  if (d.dailyLabel) {
    c.save();
    c.translate(W - 250, 290);
    c.rotate(-0.05);
    pill(c, -200, -34, 400, 68, '#ff6b6b', INK, `📅 ${d.dailyLabel.toUpperCase()}`, font(900, 32), '#ffffff');
    c.restore();
  }

  // ── thẻ giấy ──
  const cx = 70;
  const cy = 330;
  const cw = W - 140;
  const ch = 870;
  c.fillStyle = INK;
  rr(c, cx, cy + 18, cw, ch, 56);
  c.fill();
  c.fillStyle = PAPER;
  c.strokeStyle = INK;
  c.lineWidth = 10;
  rr(c, cx, cy, cw, ch, 56);
  c.fill();
  c.stroke();

  // điểm + best
  const boxW = (cw - 60 * 2 - 30) / 2;
  scoreBox(c, cx + 60, cy + 50, boxW, 'ĐIỂM VÁN NÀY', String(d.score), '#ff4d6d');
  scoreBox(c, cx + 60 + boxW + 30, cy + 50, boxW, d.dailyLabel ? 'BEST HÔM NAY' : 'BEST', String(d.best), INK);
  if (d.isNewBest) {
    c.save();
    c.translate(cx + 60 + boxW * 2 + 10, cy + 50);
    c.rotate(0.12);
    pill(c, -120, -26, 240, 60, '#ffd23f', INK, '🏆 KỶ LỤC!', font(900, 34), INK);
    c.restore();
  }

  // danh hiệu
  let y = cy + 330;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font(900, 52);
  const rankText = `${d.rank.icon}  ${d.rank.name}`;
  const rw = Math.min(cw - 80, c.measureText(rankText).width + 90);
  pill(c, W / 2 - rw / 2, y - 48, rw, 96, d.rank.bg, d.rank.color, rankText, font(900, 52), d.rank.color);

  // kiểu thua
  y += 92;
  c.font = font(800, 36);
  c.fillStyle = INK;
  c.globalAlpha = 0.75;
  c.fillText(d.greedLabel ? `${d.deathLabel} · ${d.greedLabel}` : d.deathLabel, W / 2, y, cw - 80);
  c.globalAlpha = 1;

  // câu thoại
  y += 50;
  c.setLineDash([18, 12]);
  c.strokeStyle = 'rgba(43,29,14,0.35)';
  c.lineWidth = 5;
  rr(c, cx + 50, y, cw - 100, 300, 30);
  c.stroke();
  c.setLineDash([]);
  const tag = d.lineTag || (d.lineKind === 'excuse' ? '🛡️ LÝ DO CHÍNH ĐÁNG' : '🔥 CÀ KHỊA');
  // nhãn dài (tên người thách 16 ký tự…) → thu nhỏ chữ cho vừa khung câu thoại
  let tagPx = 30;
  c.font = font(900, tagPx);
  while (tagPx > 20 && c.measureText(tag).width + 48 > cw - 140) c.font = font(900, (tagPx -= 2));
  const tw = Math.min(cw - 140, c.measureText(tag).width + 48);
  pill(c, W / 2 - tw / 2, y - 26, tw, 52, d.lineRare ? '#9b4dff' : d.lineKind === 'excuse' ? '#4d7cff' : '#ff6b35', null, tag, font(900, tagPx), '#ffffff');

  c.font = font(800, 46);
  const lines = wrap(c, quoted(d.line), cw - 180).slice(0, 4);
  const lh = 60;
  const ty = y + 150 - ((lines.length - 1) * lh) / 2;
  c.fillStyle = INK;
  lines.forEach((ln, i) => c.fillText(ln, W / 2, ty + i * lh));

  // ── chân thẻ ──
  c.font = font(800, 34);
  c.fillStyle = INK;
  c.globalAlpha = 0.7;
  c.fillText(d.maxCombo >= 2 ? `Combo max x${d.maxCombo} · Ai vượt được không?` : 'Ai vượt được không?', W / 2, cy + ch - 46);
  c.globalAlpha = 1;

  c.font = font(900, 40);
  c.lineWidth = 8;
  c.strokeStyle = INK;
  c.fillStyle = '#ffffff';
  const foot = `👉 ${displayUrl()}`;
  c.strokeText(foot, W / 2, H - 96);
  c.fillText(foot, W / 2, H - 96);
  c.font = font(700, 26);
  c.fillStyle = INK;
  c.fillText(`${SHARE.GAME_NAME} · ${new Date().toLocaleDateString("vi-VN")}`, W / 2, H - 32);

  return cv;
}

export function canvasToBlob(cv: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((res) => {
    try {
      cv.toBlob((b) => res(b), 'image/png');
    } catch {
      res(null);
    }
  });
}

// ───────── helpers ─────────

export function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

export function outlined(c: CanvasRenderingContext2D, t: string, x: number, y: number, f: string, fill: string, stroke: number): void {
  c.font = f;
  c.lineJoin = 'round';
  c.lineWidth = stroke;
  c.strokeStyle = INK;
  c.fillStyle = INK;
  c.fillText(t, x, y + 14);
  c.strokeText(t, x, y);
  c.fillStyle = fill;
  c.fillText(t, x, y);
}

function scoreBox(c: CanvasRenderingContext2D, x: number, y: number, w: number, label: string, value: string, color: string): void {
  c.fillStyle = '#f1e3b5';
  rr(c, x, y, w, 220, 34);
  c.fill();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = INK;
  c.globalAlpha = 0.6;
  c.font = `800 32px ${FONT}`;
  c.fillText(label, x + w / 2, y + 44);
  c.globalAlpha = 1;
  c.font = `900 130px ${FONT}`;
  c.fillStyle = color;
  c.fillText(value, x + w / 2, y + 142, w - 30);
}

function pill(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  bg: string,
  border: string | null,
  text: string,
  f: string,
  color: string,
): void {
  c.fillStyle = bg;
  rr(c, x, y, w, h, h / 2);
  c.fill();
  if (border) {
    c.lineWidth = 6;
    c.strokeStyle = border;
    c.stroke();
  }
  c.font = f;
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, x + w / 2, y + h / 2 + 2, w - 30);
}

/** Làng / phố của stage + mặt đường gạch ở đáy thẻ. */
export function sceneBase(c: CanvasRenderingContext2D, W: number, H: number, scene: number): void {
  drawStrip(c, scene, 'far', W, H - 80, 0, 1.9);
  drawStrip(c, scene, 'near', W, H - 78, 60, 1.6);
  c.fillStyle = '#d9b389';
  c.fillRect(0, H - 80, W, 80);
  c.fillStyle = '#b4532f';
  c.fillRect(0, H - 80, W, 30);
  c.fillStyle = '#cc6a41';
  for (let x = 4; x < W; x += 72) c.fillRect(x, H - 70, 66, 16);
  c.fillStyle = '#f0cfa0';
  c.fillRect(0, H - 80, W, 7);
}

export function wrap(c: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (c.measureText(t).width > maxW && cur) {
      out.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
