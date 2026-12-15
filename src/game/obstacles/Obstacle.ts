import { OBSTACLE, type FakeoutVariant, type ObstacleKind } from '../../config/balance';
import { FONT, GROUND_Y, WORLD } from '../config';
import { fakeoutLeadTime, type Envelope } from '../safety';
import { A11Y } from '../a11y';
import { DECOR } from '../decor';
import { QUALITY } from '../quality';
import { TRAP_CUE } from '../../config/effects';

type FakePhase = 'idle' | 'warning' | 'moving' | 'done';

export interface ObstacleInit {
  kind: ObstacleKind;
  x: number;
  /** Mép khe ban đầu (y của mép dưới ống trên / mép trên ống dưới). */
  top: number;
  bottom: number;
  /** fakeout_gap: mép khe đích sau khi dịch. */
  toTop?: number;
  toBottom?: number;
  variant?: FakeoutVariant;
  amp?: number;
  freq?: number;
  phase?: number;
  /** Vùng tâm khe "thật" (sau dịch / theo biên độ) — dùng cho kiểm tra an toàn. */
  env: Envelope;
}

interface Palette {
  light: string; base: string; dark: string; line: string;
  /** màu dây lạt buộc ở miệng ống + màu lá (không có = không vẽ lá) */
  rope: string; leaf?: string;
}
/** Tre già vàng: ống đứng yên — và bẫy CHƯA lộ (cố ý giống hệt). */
const TRE: Palette = { light: '#f6dc93', base: '#dcae55', dark: '#a3742c', line: '#4a2f10', rope: '#8a4b22', leaf: '#5d9a3c' };
/** Tre ngọc: ống lên xuống. */
const TEAL: Palette = { light: '#7fe0c4', base: '#34b89a', dark: '#1f7f6b', line: '#10443a', rope: '#f3e3b0', leaf: '#1f7f6b' };
/** Đỏ: bẫy đã lộ. */
const RED: Palette = { light: '#ff9a9a', base: '#ff4d6d', dark: '#b3203f', line: '#5c0d1f', rope: '#ffd9a0' };

const W = OBSTACLE.WIDTH;
const OH = OBSTACLE.CAP_OVERHANG;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

function circleRect(cx: number, cy: number, r: number, x1: number, y1: number, x2: number, y2: number): boolean {
  const nx = Math.max(x1, Math.min(cx, x2));
  const ny = Math.max(y1, Math.min(cy, y2));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

let nextId = 1;

export class Obstacle {
  readonly id = nextId++;
  readonly kind: ObstacleKind;
  readonly variant: FakeoutVariant | null;
  readonly env: Envelope;
  readonly top0: number;
  readonly bot0: number;
  readonly toTop: number;
  readonly toBot: number;

  x: number;
  topY: number;
  botY: number;
  scored = false;
  /** Khoảng hở nhỏ nhất (px) giữa hitbox chim và ống trong lúc chim đi qua — cho phản hồi "sát nút". */
  minClear = Infinity;

  private readonly amp: number;
  private readonly freq: number;
  private readonly phase: number;
  private t = 0;
  private fake: FakePhase = 'idle';
  private fakeT = 0;
  private shakeX = 0;

  /** Phase 12: bản sao nông (mọi trường là số / chuỗi; env dùng chung, chỉ đọc). */
  clone(): Obstacle {
    return Object.assign(Object.create(Obstacle.prototype), this) as Obstacle;
  }

  /** Chép trạng thái vào object có sẵn (khung replay dùng lại, không cấp phát). */
  copyTo(dst: Obstacle): Obstacle {
    return Object.assign(dst, this);
  }

  constructor(o: ObstacleInit) {
    this.kind = o.kind;
    this.variant = o.variant ?? null;
    this.env = o.env;
    this.x = o.x;
    this.top0 = this.topY = o.top;
    this.bot0 = this.botY = o.bottom;
    this.toTop = o.toTop ?? o.top;
    this.toBot = o.toBottom ?? o.bottom;
    this.amp = o.amp ?? 0;
    this.freq = o.freq ?? 0;
    this.phase = o.phase ?? 0;
    if (this.kind === 'moving_vertical') this.applyWave();
  }

  get centerY(): number {
    return (this.topY + this.botY) / 2;
  }
  get isWarning(): boolean {
    return this.fake === 'warning';
  }
  get fakePhase(): FakePhase {
    return this.fake;
  }
  /** Thời gian đã ở pha hiện tại của bẫy (giây) — cho hiệu ứng nhấp nháy đồng bộ ngoài ống. */
  get warnT(): number {
    return this.fakeT;
  }

  update(dt: number, speed: number, birdX: number, onWarn: (o: Obstacle) => void): void {
    this.x -= speed * dt;
    this.t += dt;
    if (this.kind === 'moving_vertical') this.applyWave();
    else if (this.kind === 'fakeout_gap') this.updateFakeout(dt, speed, birdX, onWarn);
  }

  private applyWave(): void {
    const off = Math.sin(this.t * this.freq + this.phase) * this.amp;
    this.topY = this.top0 + off;
    this.botY = this.bot0 + off;
  }

  /**
   * idle → warning (rung + nhấp nháy + tia sáng + bóng mép đích) → moving (ease) → done.
   * Kích hoạt theo THỜI GIAN tới chim, nên tốc độ cao vẫn đủ thời gian phản ứng.
   */
  private updateFakeout(dt: number, speed: number, birdX: number, onWarn: (o: Obstacle) => void): void {
    const f = OBSTACLE.fakeout;
    switch (this.fake) {
      case 'idle':
        if (this.x > birdX && (this.x - birdX) / speed <= fakeoutLeadTime()) {
          this.fake = 'warning';
          this.fakeT = 0;
          onWarn(this);
        }
        break;
      case 'warning':
        this.fakeT += dt;
        // (rung giờ chỉ ở ĐẦU ỐNG sắp dịch, trong pha báo động — xem render; thân ống đứng yên dễ đọc hơn)
        if (this.fakeT >= f.warnTime) {
          this.fake = 'moving';
          this.fakeT = 0;
          this.shakeX = 0;
        }
        break;
      case 'moving': {
        this.fakeT += dt;
        const k = Math.min(1, this.fakeT / f.moveTime);
        const e = easeInOut(k);
        this.topY = lerp(this.top0, this.toTop, e);
        this.botY = lerp(this.bot0, this.toBot, e);
        if (k >= 1) this.fake = 'done';
        break;
      }
      case 'done':
        break;
    }
  }

  /**
   * Khoảng hở (px) từ mép hitbox tròn tới thân ống gần nhất; < 0 = đang chạm.
   * Cùng hình học với collides() → "sát nút" luôn khớp đúng thứ quyết định thua.
   * Chỉ đo khi chim đang nằm trong bề ngang ống, ngoài ra trả về Infinity.
   */
  clearance(cx: number, cy: number, r: number): number {
    if (cx + r < this.x || cx - r > this.x + W) return Infinity;
    const nx = Math.max(this.x, Math.min(cx, this.x + W));
    const dx = cx - nx;
    const dTop = cy > this.topY ? Math.hypot(dx, cy - this.topY) : Math.abs(dx);
    const dBot = cy < this.botY ? Math.hypot(dx, this.botY - cy) : Math.abs(dx);
    return Math.min(dTop, dBot) - r;
  }

  collides(cx: number, cy: number, r: number): boolean {
    if (cx + r < this.x || cx - r > this.x + W) return false;
    return (
      circleRect(cx, cy, r, this.x, -1000, this.x + W, this.topY) ||
      circleRect(cx, cy, r, this.x, this.botY, this.x + W, GROUND_Y)
    );
  }

  // ───────────────────────── render ─────────────────────────

  /** Màu mảnh vỡ khi chim đâm vào ống này (theo màu đang hiện). */
  shardColors(): readonly string[] {
    const p = this.kind === 'moving_vertical' ? TEAL : this.fake !== 'idle' ? RED : TRE;
    return [p.light, p.base, p.dark];
  }

  /** Game đã phát âm báo động cho bẫy này chưa (1 lần / bẫy). */
  telegraphed = false;

  /** 0..1 trong pha báo động (cuối pha cảnh báo), −1 nếu chưa tới / không cảnh báo. */
  get alertK(): number {
    if (this.fake !== 'warning') return -1;
    const wt = OBSTACLE.fakeout.warnTime;
    const A = Math.min(TRAP_CUE.ALERT, wt);
    const t = this.fakeT - (wt - A);
    return t < 0 ? -1 : Math.min(1, t / A);
  }

  render(c: CanvasRenderingContext2D): void {
    const x = this.x + this.shakeX;
    const warn = this.isWarning;
    const ak = this.alertK;
    let blink = warn && Math.floor(this.fakeT * 16) % 2 === 0;
    if (ak >= 0) {
      // báo động: nhấp nháy nhanh dần BLINK_HZ_FROM → BLINK_HZ_TO (pha = ∫f dt)
      const A = Math.min(TRAP_CUE.ALERT, OBSTACLE.fakeout.warnTime);
      const tau = ak * A;
      const ph = TRAP_CUE.BLINK_HZ_FROM * tau + ((TRAP_CUE.BLINK_HZ_TO - TRAP_CUE.BLINK_HZ_FROM) * tau * tau) / (2 * A);
      blink = Math.floor(ph * 2) % 2 === 0;
    }
    // fakeout & decoy trông y hệt ống thường cho tới lúc cảnh báo — đó là cú lừa (giữ nguyên luật chơi).
    // Từ lúc bẫy LỘ (cảnh báo) trở đi: phần ống dịch chuyển mang "nhận diện bẫy" nhất quán —
    // đỏ (cảnh báo: đỏ ↔ màu cũ nhấp nháy; đang dịch / đã dịch: đỏ cố định) + sọc chéo + ký hiệu ⚠ trên nắp.
    const pal = this.kind === 'moving_vertical' ? TEAL : TRE;
    const topMoves = this.toTop !== this.top0;
    const botMoves = this.toBot !== this.bot0;
    const revealed = this.fake !== 'idle';
    const trapPal = (moves: boolean) => (!moves || !revealed ? pal : warn ? (blink ? RED : pal) : RED);

    // báo động: đầu ống sắp dịch rung theo chiều sẽ dịch (chỉ hình — va chạm vẫn theo topY / botY thật)
    const tr = ak >= 0 ? Math.sin(this.fakeT * Math.PI * 2 * TRAP_CUE.TREMBLE_HZ) * TRAP_CUE.TREMBLE_PX * (0.5 + 0.5 * ak) : 0;
    const topY = this.topY + (topMoves ? tr : 0);
    const botY = this.botY + (botMoves ? tr : 0);
    drawSegment(c, x, -4, topY, true, trapPal(topMoves));
    drawSegment(c, x, botY, GROUND_Y + 2, false, trapPal(botMoves));
    if (this.fake === 'idle' && this.kind === 'fakeout_gap' && TRAP_CUE.TELL_ALPHA > 0) {
      // dấu hiệu nhận biết nhẹ: dây lạt ở miệng ống bẫy bị tuột nút — để ý mới thấy, không lộ đích dịch
      const a = A11Y.clear ? Math.min(1, TRAP_CUE.TELL_ALPHA * 1.8) : TRAP_CUE.TELL_ALPHA;
      if (topMoves) drawLooseRope(c, x, this.topY - OBSTACLE.CAP_H / 2, a);
      if (botMoves) drawLooseRope(c, x, this.botY + OBSTACLE.CAP_H / 2, a);
    }
    if (DECOR.pipes) drawDecor(c, x, this.topY, this.botY, DECOR.pipes);
    if (this.kind === 'moving_vertical' && this.amp > 4) this.renderMotionCue(c, x);
    if (A11Y.clear && this.kind === 'moving_vertical') {
      // phân biệt bằng HÌNH, không chỉ bằng màu (mù màu đỏ-lục)
      drawChevrons(c, x, -4, this.topY - OBSTACLE.CAP_H);
      drawChevrons(c, x, this.botY + OBSTACLE.CAP_H, GROUND_Y);
    }
    if (revealed) {
      // sọc chéo trên đoạn ống là bẫy: mờ khi chơi thường, đậm ở chế độ tương phản cao
      const a = A11Y.clear ? 0.55 : warn ? 0.3 : 0.2;
      if (topMoves) drawHazard(c, x, -4, topY - OBSTACLE.CAP_H, a);
      if (botMoves) drawHazard(c, x, botY + OBSTACLE.CAP_H, GROUND_Y + 2, a);
      if (topMoves) drawTrapBadge(c, x + W / 2, topY - OBSTACLE.CAP_H / 2);
      if (botMoves) drawTrapBadge(c, x + W / 2, botY + OBSTACLE.CAP_H / 2);
    }
    if (ak >= 0) {
      // viền nắp ống sắp dịch nhấp nháy trắng / đỏ
      c.save();
      c.lineWidth = 3;
      c.strokeStyle = blink ? '#ffffff' : '#ff4d6d';
      c.globalAlpha = 0.95;
      const CH = OBSTACLE.CAP_H;
      if (topMoves) c.strokeRect(x - OH - 2.5, topY - CH - 2.5, W + OH * 2 + 5, CH + 5);
      if (botMoves) c.strokeRect(x - OH - 2.5, botY - 2.5, W + OH * 2 + 5, CH + 5);
      c.restore();
    }

    if (warn) this.renderWarning(c, x, blink, topMoves, botMoves, ak);
  }

/**
   * Dấu hiệu chuyển động cho ống di động (chỉ là hình vẽ, không đổi vật lý):
   *  - thanh hành trình phía trước ống: tâm khe sẽ chạy trong đoạn này, chấm = vị trí hiện tại
   *  - mũi tên trên 2 nắp ống: hướng khe đang chạy, mờ dần lúc sắp đổi chiều
   * (bot mô phỏng: ống di động là loại chết nhiều nhất và gần như không dễ hơn khi chơi giỏi lên)
   */
  private renderMotionCue(c: CanvasRenderingContext2D, x: number): void {
    const M = OBSTACLE.moving.cue;
    const c0 = (this.top0 + this.bot0) / 2;
    const cy = this.centerY;
    const rx = x - OH - M.railGap;
    const v = Math.cos(this.t * this.freq + this.phase); // vận tốc chuẩn hoá −1..1
    c.save();
    c.lineCap = 'round';
    // thanh hành trình
    c.globalAlpha = M.railAlpha;
    c.strokeStyle = '#ffffff';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(rx, c0 - this.amp);
    c.lineTo(rx, c0 + this.amp);
    c.moveTo(rx - 4, c0 - this.amp);
    c.lineTo(rx + 4, c0 - this.amp);
    c.moveTo(rx - 4, c0 + this.amp);
    c.lineTo(rx + 4, c0 + this.amp);
    c.stroke();
    c.globalAlpha = 0.95;
    c.fillStyle = '#ffffff';
    c.strokeStyle = TEAL.line;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(rx, cy, 4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // mũi tên hướng trên nắp ống
    const a = Math.abs(v);
    if (a > 0.15) {
      const dir = Math.sign(v);
      const ax = x + W / 2;
      c.globalAlpha = Math.min(1, a * 1.2);
      c.fillStyle = '#ffffff';
      c.strokeStyle = TEAL.line;
      c.lineWidth = 1.5;
      for (const ay of [this.topY - OBSTACLE.CAP_H / 2, this.botY + OBSTACLE.CAP_H / 2]) {
        c.beginPath();
        c.moveTo(ax, ay + dir * M.arrow);
        c.lineTo(ax + M.arrow * 1.3, ay - dir * M.arrow * 0.6);
        c.lineTo(ax - M.arrow * 1.3, ay - dir * M.arrow * 0.6);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }
    c.restore();
  }

  private renderWarning(c: CanvasRenderingContext2D, x: number, blink: boolean, topMoves: boolean, botMoves: boolean, ak: number): void {
    const k = this.fakeT / OBSTACLE.fakeout.warnTime;

    // tia sáng quét ngang qua thân ống
    c.save();
    c.beginPath();
    c.rect(x - OH, -4, W + OH * 2, this.topY + 4);
    c.rect(x - OH, this.botY, W + OH * 2, GROUND_Y - this.botY);
    c.clip();
    const bx = x - 30 + k * (W + 60);
    const g = c.createLinearGradient(bx - 18, 0, bx + 18, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(bx - 18, -4, 36, GROUND_Y + 8);
    c.restore();

    // bóng mép đích (vạch đứt) + mũi tên — báo trước chính xác khe sẽ đi đâu
    c.save();
    c.strokeStyle = blink ? '#ffffff' : '#ff4d6d';
    c.fillStyle = c.strokeStyle;
    c.lineWidth = 3;
    c.setLineDash([6, 5]);
    const drawGhost = (from: number, to: number) => {
      c.beginPath();
      c.moveTo(x - OH - 2, to);
      c.lineTo(x + W + OH + 2, to);
      c.stroke();
      const dir = Math.sign(to - from);
      if (dir === 0) return;
      const ax = x + W / 2;
      c.setLineDash([]);
      c.beginPath();
      c.moveTo(ax, from + dir * 4);
      c.lineTo(ax, to - dir * 8);
      c.stroke();
      c.beginPath();
      c.moveTo(ax - 7, to - dir * 10);
      c.lineTo(ax + 7, to - dir * 10);
      c.lineTo(ax, to - dir * 2);
      c.closePath();
      c.fill();
      if (ak >= 0) {
        // báo động: mũi tên nhỏ "chạy" từ mép hiện tại tới mép đích, lặp lại — hướng dịch đọc được trong nháy mắt
        const m = (this.fakeT * 3.2) % 1;
        const y = from + (to - from) * m;
        c.globalAlpha = 1 - m * 0.6;
        c.beginPath();
        c.moveTo(ax - 5, y - dir * 5);
        c.lineTo(ax, y);
        c.lineTo(ax + 5, y - dir * 5);
        c.lineWidth = 2.5;
        c.stroke();
        c.lineWidth = 3;
        c.globalAlpha = 1;
      }
      c.setLineDash([6, 5]);
    };
    if (topMoves) drawGhost(this.topY, this.toTop);
    if (botMoves) drawGhost(this.botY, this.toBot);
    c.restore();

    // icon "!" — kẹp trong màn hình khi ống mới lộ một phần
    const cx = Math.min(x + W / 2, WORLD.W - 22);
    const cy = (this.toTop + this.toBot) / 2;
    const pulse = 1 + Math.sin(this.fakeT * 30) * (ak >= 0 ? 0.2 : 0.12);
    c.save();
    c.translate(cx, cy);
    c.scale(pulse, pulse);
    c.fillStyle = blink ? '#ffffff' : '#ff4d6d';
    c.strokeStyle = '#2b1d0e';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, 0, 14, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = blink ? '#ff4d6d' : '#ffffff';
    c.font = `900 20px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('!', 0, 1);
    c.restore();
  }
}

/** Mũi tên ⇕ trắng dọc thân ống di động (chế độ tương phản cao). */
function drawChevrons(c: CanvasRenderingContext2D, x: number, y1: number, y2: number): void {
  if (y2 - y1 < 34) return;
  const cx = x + W / 2;
  c.save();
  c.fillStyle = '#ffffff';
  c.strokeStyle = '#0b1f1c';
  c.lineWidth = 2;
  for (let y = y1 + 26; y < y2 - 8; y += 64) {
    c.beginPath();
    c.moveTo(cx, y - 14);
    c.lineTo(cx + 9, y - 4);
    c.lineTo(cx + 3.5, y - 4);
    c.lineTo(cx + 3.5, y + 4);
    c.lineTo(cx + 9, y + 4);
    c.lineTo(cx, y + 14);
    c.lineTo(cx - 9, y + 4);
    c.lineTo(cx - 3.5, y + 4);
    c.lineTo(cx - 3.5, y - 4);
    c.lineTo(cx - 9, y - 4);
    c.closePath();
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** Dấu hiệu bẫy chưa lộ: nút lạt ở miệng ống bị tuột, thả 2 đầu dây. Chỉ là gợi ý nhẹ. */
function drawLooseRope(c: CanvasRenderingContext2D, x: number, cy: number, alpha: number): void {
  const kx = x + W + OH - 13;
  c.save();
  c.globalAlpha = alpha;
  c.lineCap = 'round';
  for (const [color, w] of [[TRE.line, 4.2], ['#f3e3b0', 2]] as const) {
    c.strokeStyle = color;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(kx, cy);
    c.quadraticCurveTo(kx - 7, cy + 2, kx - 5, cy + 9);
    c.moveTo(kx, cy);
    c.quadraticCurveTo(kx + 7, cy + 1, kx + 7, cy + 8);
    c.stroke();
  }
  c.fillStyle = '#f3e3b0';
  c.strokeStyle = TRE.line;
  c.lineWidth = 1.2;
  c.beginPath();
  c.arc(kx, cy, 2.8, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}

/** Ký hiệu bẫy nhất quán: tam giác ⚠ nhỏ trên nắp ống thuộc bẫy (đã lộ). */
function drawTrapBadge(c: CanvasRenderingContext2D, cx: number, cy: number): void {
  c.save();
  c.fillStyle = '#ffd23f';
  c.strokeStyle = '#2b1d0e';
  c.lineWidth = 2;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(cx, cy - 8);
  c.lineTo(cx + 9, cy + 7);
  c.lineTo(cx - 9, cy + 7);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#2b1d0e';
  c.fillRect(cx - 1.2, cy - 3, 2.4, 5.5);
  c.fillRect(cx - 1.2, cy + 3.6, 2.4, 2);
  c.restore();
}

/** Sọc chéo đen kiểu biển báo trên đoạn ống thuộc bẫy (alpha: mờ khi chơi thường, đậm ở tương phản cao). */
function drawHazard(c: CanvasRenderingContext2D, x: number, y1: number, y2: number, alpha = 0.55): void {
  if (y2 - y1 < 4) return;
  c.save();
  c.beginPath();
  c.rect(x, y1, W, y2 - y1);
  c.clip();
  c.globalAlpha = alpha;
  c.fillStyle = '#111';
  // mọi sọc trong 1 path → 1 lần tô (rẻ hơn nhiều so với tô từng sọc trên máy yếu)
  c.beginPath();
  for (let y = y1 - 54; y < y2; y += 28) {
    c.moveTo(x - OH, y);
    c.lineTo(x + W + OH, y + 40);
    c.lineTo(x + W + OH, y + 54);
    c.lineTo(x - OH, y + 14);
    c.closePath();
  }
  c.fill();
  c.restore();
}

/**
 * Phase 14: trang trí sự kiện. Tuyết chỉ nhô ≤3px trên nắp ống dưới (không "lấn" khe một cách đánh lừa);
 * dải ruy băng vàng nằm trên thân ống — tránh màu đỏ để không lẫn với cảnh báo bẫy.
 */
function drawDecor(c: CanvasRenderingContext2D, x: number, topY: number, botY: number, kind: 'snow' | 'ribbon'): void {
  const CH = OBSTACLE.CAP_H;
  c.save();
  if (kind === 'snow') {
    const x0 = x - OH + 1;
    const w = W + OH * 2 - 2;
    c.fillStyle = '#ffffff';
    c.strokeStyle = 'rgba(120,160,200,0.55)';
    c.lineWidth = 1;
    // lớp tuyết trên nắp ống dưới
    c.beginPath();
    c.moveTo(x0, botY + 4);
    c.lineTo(x0, botY);
    const bumps = 5;
    for (let i = 0; i < bumps; i++) {
      const bx = x0 + (w / bumps) * (i + 0.5);
      c.quadraticCurveTo(bx, botY - 3 - (i % 2), x0 + (w / bumps) * (i + 1), botY);
    }
    c.lineTo(x0 + w, botY + 4);
    // tuyết chảy xuống mép nắp
    c.quadraticCurveTo(x0 + w * 0.8, botY + 7, x0 + w * 0.62, botY + 4);
    c.quadraticCurveTo(x0 + w * 0.4, botY + 9, x0 + w * 0.2, botY + 4);
    c.closePath();
    c.fill();
    c.stroke();
    // sương giá trên nắp ống trên
    c.globalAlpha = 0.75;
    c.fillRect(x0, topY - CH + 2, w, 3);
  } else {
    const band = (y: number) => {
      c.fillStyle = '#ffd23f';
      c.fillRect(x + 1, y, W - 2, 9);
      c.fillStyle = '#e8a400';
      c.fillRect(x + 1, y, W - 2, 2);
      c.fillRect(x + 1, y + 7, W - 2, 2);
      // nơ nhỏ ở giữa
      c.fillStyle = '#ffe680';
      c.beginPath();
      c.arc(x + W / 2, y + 4.5, 3, 0, Math.PI * 2);
      c.fill();
    };
    if (topY - CH - 22 > 0) band(topY - CH - 22);
    if (botY + CH + 13 < GROUND_Y - 10) band(botY + CH + 13);
  }
  c.restore();
}

/** Khoảng cách giữa 2 đốt tre (px), đếm từ miệng ống → đốt đi theo ống khi ống dịch. */
const NODE_GAP = 52;

/** Chiều dài ống dựng sẵn: dài hơn mọi đoạn ống trên màn (phần thừa nằm ngoài khung / dưới mặt đất vẽ sau). */
const TUBE_H = GROUND_Y + 24;
const TUBE_PAD = OH + 4;
const tubes = new Map<string, HTMLCanvasElement>();
/** Bỏ ảnh ống dựng sẵn → lần vẽ sau tự dựng lại (điện thoại có thể xoá trắng ảnh khi app nằm nền). */
export const dropTubes = (): void => tubes.clear();

/**
 * Mọi chi tiết của ống neo theo MIỆNG ống → mỗi loại (màu × trên / dưới) chỉ cần vẽ 1 lần thành ảnh đúng độ nét
 * của canvas, mỗi khung dán 1 ảnh thay cho ~30 lệnh tô / viền.
 */
function drawSegment(c: CanvasRenderingContext2D, x: number, y1: number, y2: number, capAtEnd: boolean, pal: Palette): void {
  if (y2 - y1 <= 0) return;
  const scale = Math.max(1, Math.min(4, c.canvas.width / WORLD.W));
  const key = `${pal.base}${capAtEnd ? 't' : 'b'}${A11Y.clear ? 'c' : ''}${QUALITY.lite ? 'l' : ''}${scale.toFixed(3)}`;
  let img = tubes.get(key);
  if (!img) {
    if (tubes.size >= 24) tubes.clear(); // đổi cỡ cửa sổ nhiều lần → không giữ ảnh cỡ cũ mãi
    img = document.createElement('canvas');
    img.width = Math.ceil((W + TUBE_PAD * 2) * scale);
    img.height = Math.ceil((TUBE_H + 4) * scale);
    const g = img.getContext('2d')!;
    g.scale(scale, scale);
    paintTube(g, TUBE_PAD, capAtEnd ? -4 : 2, capAtEnd ? TUBE_H + 2 : TUBE_H + 8, capAtEnd, pal);
    tubes.set(key, img);
  }
  // toạ độ miệng ống trong ảnh: TUBE_H + 2 (ống trên) hoặc 2 (ống dưới)
  c.drawImage(img, x - TUBE_PAD, capAtEnd ? y2 - TUBE_H - 2 : y1 - 2, img.width / scale, img.height / scale);
}

/**
 * Ống tre: thân có đốt, miệng ống buộc dây lạt. capAtEnd = true → miệng ở đáy đoạn (ống trên); false → ở đỉnh (ống dưới).
 * Kích thước thân / miệng giữ đúng WIDTH, CAP_H, CAP_OVERHANG (khớp hitbox); lá chỉ nằm trong bề ngang thân.
 */
function paintTube(c: CanvasRenderingContext2D, x: number, y1: number, y2: number, capAtEnd: boolean, pal: Palette): void {
  const h = y2 - y1;
  if (h <= 0) return;
  c.save();
  c.translate(x, 0);
  const grad = c.createLinearGradient(-OH, 0, W + OH, 0);
  grad.addColorStop(0, pal.light);
  grad.addColorStop(0.45, pal.base);
  grad.addColorStop(1, pal.dark);

  const line = A11Y.clear ? '#000000' : pal.line;
  c.lineWidth = A11Y.clear ? 4 : 2.5;
  c.strokeStyle = line;
  c.fillStyle = grad;
  c.fillRect(0, y1, W, h);
  c.strokeRect(0, y1, W, h);
  // khối tròn: vệt sáng + mép phải tối + vài thớ tre dọc
  c.fillStyle = 'rgba(255,255,255,0.3)';
  c.fillRect(8, y1, 5, h);
  c.fillStyle = 'rgba(0,0,0,0.12)';
  c.fillRect(W - 10, y1, 7, h);
  c.fillStyle = 'rgba(0,0,0,0.07)';
  c.fillRect(24, y1, 1.5, h);
  c.fillRect(38, y1, 1.5, h);

  const CH = OBSTACLE.CAP_H;
  const capY = capAtEnd ? y2 - CH : y1;
  const dir = capAtEnd ? -1 : 1;
  const from = capAtEnd ? capY : capY + CH;
  const room = h - CH;

  // đốt tre: gờ phồng ra 2px mỗi bên, vạch tối dưới gờ, vạch sáng trên gờ (gộp mỗi màu 1 path)
  const n = Math.floor((room - 10) / NODE_GAP);
  if (n > 0) {
    c.beginPath();
    for (let i = 1; i <= n; i++) c.roundRect(-2, from + dir * i * NODE_GAP - 4, W + 4, 8, 4);
    c.fillStyle = grad;
    c.fill();
    c.lineWidth = A11Y.clear ? 3 : 1.8;
    c.stroke();
    c.beginPath();
    for (let i = 1; i <= n; i++) c.rect(1, from + dir * i * NODE_GAP - 2.5, W - 2, 2);
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.fill();
    c.beginPath();
    for (let i = 1; i <= n; i++) c.rect(1, from + dir * i * NODE_GAP + 5, W - 2, 3.5);
    c.fillStyle = 'rgba(0,0,0,0.16)';
    c.fill();
    if (pal.leaf && !QUALITY.lite) {
      // nhánh lá mọc ở đốt 2, 5, 8… nằm gọn trong bề ngang thân
      c.beginPath();
      for (let i = 2; i <= n; i += 3) {
        const ly = from + dir * i * NODE_GAP - 3;
        const s = i % 2 ? 1 : -1;
        const lx = W / 2 + s * 9;
        leaf(c, lx, ly, -s * 21, -15);
        leaf(c, lx, ly, -s * 25, -1);
        leaf(c, lx, ly, -s * 13, -24);
      }
      c.fillStyle = pal.leaf;
      c.fill();
      c.lineWidth = 1.2;
      c.stroke();
    }
  }

  // bóng miệng ống đổ lên thân
  c.fillStyle = 'rgba(0,0,0,0.2)';
  if (capAtEnd) c.fillRect(1, Math.max(y1, capY - 5), W - 2, Math.min(5, capY - y1));
  else c.fillRect(1, capY + CH, W - 2, Math.min(5, y2 - capY - CH));

  // miệng ống: khúc tre to hơn, vành cắt sáng sát khe, buộc 3 vòng lạt
  const cw = W + OH * 2;
  c.lineWidth = A11Y.clear ? 4 : 2.5;
  c.beginPath();
  c.roundRect(-OH, capY, cw, CH, 4);
  c.fillStyle = grad;
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.3)';
  c.fillRect(-OH + 7, capY + 2, 6, CH - 4);
  c.fillStyle = 'rgba(0,0,0,0.14)';
  c.fillRect(W + OH - 10, capY + 2, 8, CH - 4);
  c.fillStyle = 'rgba(255,250,225,0.75)';
  c.fillRect(-OH + 2, capAtEnd ? y2 - 5 : y1 + 1.5, cw - 4, 3.5);
  const ry = capAtEnd ? capY + 3 : capY + 9;
  c.fillStyle = pal.rope;
  c.fillRect(-OH, ry, cw, 12);
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(-OH, ry + 3.4, cw, 1.2);
  c.fillRect(-OH, ry + 7.4, cw, 1.2);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.fillRect(-OH + 6, ry, 8, 12);
  c.beginPath();
  c.roundRect(-OH, capY, cw, CH, 4);
  c.stroke();
  c.restore();
}

/** Một lá tre thon từ (x, y) tới (x+dx, y+dy) — thêm vào path hiện tại. */
function leaf(c: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number): void {
  const px = -dy * 0.2;
  const py = dx * 0.2;
  c.moveTo(x, y);
  c.quadraticCurveTo(x + dx * 0.4 + px, y + dy * 0.4 + py, x + dx, y + dy);
  c.quadraticCurveTo(x + dx * 0.4 - px, y + dy * 0.4 - py, x, y);
}
