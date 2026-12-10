import { SHARE, displayUrl, gameUrl } from '../config/share';
import { STAGES } from '../config/balance';
import { FONT } from '../game/config';
import { Bird } from '../game/Bird';
import { CONTEXT_LABEL } from '../game/death';
import type { Skin } from '../data/skins';
import type { Recap } from '../meta/weekly';
import { hills, outlined, rr, wrap } from './resultCard';

const INK = '#2b1d0e';
const PAPER = '#fff8e1';

export const WEEKLY_FILENAME = 'flap-roast-ban-tin-tuan.png';

const sign = (n: number, digits = 0) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n).toFixed(digits);
const strip = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, '');

export function fmtMinutes(ms: number): string {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}g ${m % 60}p` : m >= 1 ? `${m} phút` : `${Math.round(ms / 1000)} giây`;
}

/** Dòng so sánh với tuần trước, null nếu tuần trước không chơi. */
export function vsLine(r: Recap): string | null {
  if (!r.vs) return null;
  return `So với tuần trước: best ${sign(r.vs.best)} · TB ${sign(r.vs.avg, 1)} ống/ván · ${sign(r.vs.runs)} ván`;
}

/** Văn bản chia sẻ (thuần — có test). */
export function buildWeeklyText(r: Recap, withUrl = true): string {
  const lines = [
    `📰 ${SHARE.GAME_NAME} — Bản tin tuần ${r.range}${r.live ? ' (đến hôm nay)' : ''}`,
    `${r.title.icon} Danh hiệu tuần: ${r.title.name}`,
    `🏆 Best ${r.best} · 🎮 ${r.runs} ván · 🚧 ${r.pipes} ống · 📆 ${r.daysActive}/7 ngày`,
  ];
  if (r.pb > 0) lines.push(`🚀 Phá kỷ lục ${r.pb} lần`);
  if (r.topCause) lines.push(`💀 Hay thua vì: ${strip(CONTEXT_LABEL[r.topCause.key])} (${Math.round(r.topCause.pct * 100)}%)`);
  const vs = vsLine(r);
  if (vs) lines.push(`📊 ${vs}`);
  lines.push(`“${r.title.text}”`);
  const url = gameUrl();
  lines.push(withUrl && url ? `👉 Bay thử đi: ${url}` : SHARE.HASHTAGS);
  return lines.join('\n');
}

/** Thẻ ảnh 1080×1350 (cùng khổ thẻ kết quả). */
export function renderWeeklyCard(r: Recap, skin: Skin): HTMLCanvasElement {
  const W = SHARE.CARD_W;
  const H = SHARE.CARD_H;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d')!;
  const font = (w: number, px: number) => `${w} ${px}px ${FONT}`;
  const st = STAGES[2] ?? STAGES[0];

  // nền
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, st.sky[0]);
  sky.addColorStop(1, st.sky[1]);
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  hills(c, W, H - 150, 70, 0.006, st.hills[0], 0);
  hills(c, W, H - 110, 50, 0.009, st.hills[1], 2);
  c.fillStyle = '#e9c46a';
  c.fillRect(0, H - 80, W, 80);
  c.fillStyle = '#d4a843';
  c.fillRect(0, H - 80, W, 12);

  // tiêu đề
  c.save();
  c.translate(90, 140);
  c.rotate(-0.05);
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  outlined(c, 'BẢN TIN', 0, 0, font(900, 104), '#ffffff', 14);
  outlined(c, 'TUẦN', 0, 104, font(900, 104), '#ffd23f', 14);
  c.restore();
  c.textAlign = 'left';
  c.font = font(800, 38);
  c.lineWidth = 8;
  c.strokeStyle = INK;
  c.fillStyle = '#ffffff';
  const sub = `${r.range}${r.live ? ' · đến hôm nay' : ''}`;
  c.strokeText(sub, 96, 320);
  c.fillText(sub, 96, 320);

  const bird = new Bird();
  bird.skin = skin;
  bird.x = 0;
  bird.y = 0;
  bird.rot = -0.3;
  c.save();
  c.translate(880, 190);
  c.scale(4.8, 4.8);
  bird.render(c, false);
  c.restore();

  // thẻ giấy
  const px = 70;
  const pw = W - px * 2;
  const py = 370;
  const ph = 780;
  c.fillStyle = 'rgba(43,29,14,0.25)';
  rr(c, px + 8, py + 14, pw, ph, 44);
  c.fill();
  c.fillStyle = PAPER;
  rr(c, px, py, pw, ph, 44);
  c.fill();
  c.lineWidth = 8;
  c.strokeStyle = INK;
  c.stroke();

  // danh hiệu tuần
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = font(900, 96);
  c.fillStyle = INK;
  c.fillText(r.title.icon, W / 2, py + 90);
  c.font = font(900, 62);
  c.fillText(r.title.name, W / 2, py + 185, pw - 60);
  c.font = font(700, 34);
  c.globalAlpha = 0.8;
  wrap(c, `“${r.title.text}”`, pw - 120)
    .slice(0, 3)
    .forEach((ln, i) => c.fillText(ln, W / 2, py + 250 + i * 46));
  c.globalAlpha = 1;

  // 4 ô số
  const gx = px + 40;
  const gy = py + 380;
  const gw = (pw - 80 - 30) / 2;
  const gh = 135;
  const tiles: [string, string, string][] = [
    ['BEST TUẦN', String(r.best), '#e63946'],
    ['SỐ VÁN', String(r.runs), INK],
    ['ỐNG ĐÃ QUA', String(r.pipes), INK],
    ['NGÀY CHƠI', `${r.daysActive}/7`, '#2a9d8f'],
  ];
  tiles.forEach(([label, value, color], i) => {
    const x = gx + (i % 2) * (gw + 30);
    const y = gy + Math.floor(i / 2) * (gh + 24);
    c.fillStyle = '#f1e3b5';
    rr(c, x, y, gw, gh, 28);
    c.fill();
    c.fillStyle = INK;
    c.globalAlpha = 0.6;
    c.font = font(800, 28);
    c.fillText(label, x + gw / 2, y + 36);
    c.globalAlpha = 1;
    c.fillStyle = color;
    c.font = font(900, 76);
    c.fillText(value, x + gw / 2, y + 90, gw - 30);
  });

  // dòng cuối thẻ
  const foot: string[] = [];
  if (r.pb > 0) foot.push(`🚀 Phá kỷ lục ${r.pb} lần`);
  if (r.topCause) foot.push(`💀 ${strip(CONTEXT_LABEL[r.topCause.key])} ${Math.round(r.topCause.pct * 100)}%`);
  c.fillStyle = INK;
  c.font = font(800, 32);
  if (foot.length) c.fillText(foot.join('  ·  '), W / 2, py + ph - 50, pw - 60);

  // link
  c.font = font(900, 40);
  c.lineWidth = 8;
  c.strokeStyle = INK;
  c.fillStyle = '#ffffff';
  const url = `👉 ${displayUrl()}`;
  c.strokeText(url, W / 2, H - 120);
  c.fillText(url, W / 2, H - 120);
  c.font = font(700, 26);
  c.fillStyle = INK;
  c.fillText(`${SHARE.GAME_NAME} · #BanTinTuan`, W / 2, H - 38);
  return cv;
}
