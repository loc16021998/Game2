import { BIRD, FEEL, PHYSICS } from '../config/balance';
import { WORLD } from './config';
import { DEFAULT_SKIN, type Accessory, type Skin } from '../data/skins';
import type { TrailStyle } from '../data/shop';
import { drawTrail } from './trails';
import { EXPRESSION, MOTION_FX } from '../config/effects';

/**
 * Dáng CHÚ GÀ TRỐNG LÌ ĐÒN (toạ độ logic, gốc = tâm hitbox, R = 16). Chỉ là hình: hitbox vẫn là vòng tròn quanh gốc.
 * Đuôi / mào / chân nằm NGOÀI hitbox → chạm nhẹ bằng đuôi không tính là thua.
 * Path2D dựng 1 lần ở lần vẽ đầu (không cấp phát mỗi khung).
 */
interface Shapes { body: Path2D; comb: Path2D; tail: readonly Path2D[]; legs: Path2D; rim: Path2D; rimNoComb: Path2D }
let shapes: Shapes | null = null;
function roosterShapes(): Shapes {
  if (shapes) return shapes;
  const R = BIRD.RADIUS;
  const body = new Path2D();
  body.ellipse(0, 0, R * 1.12, R * 0.95, 0, 0, Math.PI * 2);
  body.closePath();
  body.moveTo(18, -7);
  body.arc(7, -7, 11, 0, Math.PI * 2); // đầu nhô lên phía trước
  const comb = new Path2D('M-1 -15 C-6 -24 1 -27 3.5 -20.5 C3.5 -30 12 -29.5 11 -20.5 C14.5 -27 20.5 -22 15.5 -13 Z');
  const tail = [
    new Path2D('M-11 4 C-20 0 -29 4 -30 12 C-24 8.5 -17 10 -9 10 Z'),
    new Path2D('M-12 -2 C-21 -12 -34 -11 -36 0 C-29 -4.5 -21 -1 -11 7 Z'),
    new Path2D('M-9 -7 C-15 -23 -29 -27 -35 -16 C-28 -18 -21 -12 -13 2 Z'),
  ];
  const legs = new Path2D('M-3 13 L-8 19 M-8 19 L-14 18 M-8 19 L-12 22 M4 13 L0 19.5 M0 19.5 L-6 19 M0 19.5 L-4 23');
  const rim = new Path2D();
  rim.addPath(body);
  rim.addPath(comb);
  return (shapes = { body, comb, tail, legs, rim, rimNoComb: body });
}
/** Phụ kiện che đỉnh đầu → giấu mào. */
const HIDES_COMB: ReadonlySet<Accessory> = new Set<Accessory>(['helmet', 'crown', 'tophat', 'santa', 'flame']);
const COMB_RED = '#e5383b';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Mood do Game đặt mỗi bước theo tình huống (chỉ hình vẽ, hitbox / vật lý không đổi):
 *  normal — bay thường · focus — sắp vào khe / bẫy đang báo
 *  falling — rơi sâu: mắt nhìn xuống + giọt mồ hôi · panic — sát mép / vừa thoát chết sát nút / lao xuống đất
 *  happy — vừa ăn vật phẩm thường · excited — vật phẩm rủi ro / combo: mắt sao
 */
export type BirdMood = 'normal' | 'focus' | 'falling' | 'panic' | 'happy' | 'excited';
/** Biểu cảm đang HIỆN: mood + 2 trạng thái tức thời — flap (vừa vỗ: co giãn + nheo mắt gắng sức), bonk (va chạm: mắt X → xoáy). */
export type BirdExpression = BirdMood | 'flap' | 'bonk';

export class Bird {
  x: number = BIRD.X;
  y = WORLD.H * 0.42;
  vy = 0;
  rot = 0;
  /** Chỉ đổi hình — hitbox/vật lý giữ nguyên. */
  skin: Skin = DEFAULT_SKIN;
  /** Phase 13: vệt bay mua ở cửa hàng */
  trailStyle: TrailStyle = 'skin';
  private t = 0;
  private wing = 0;
  private flapGlow = 0;
  /** 1 → 0 sau mỗi cú vỗ: co-giãn thân (chỉ hình ảnh). */
  private squash = 0;
  /** Biểu cảm hiện tại — Game đặt mỗi bước theo tình huống. */
  mood: BirdMood = 'normal';
  /** mood vẽ ra thay đổi chậm hơn mood logic một chút → không nháy mặt liên tục */
  private shownMood: BirdMood = 'normal';
  private moodHold = 0;
  /** > 0: vừa va chạm — mắt X (sau đó mắt xoáy). Đếm lùi theo updateVisuals. */
  private bonkT = 0;
  /** 1 → 0: thân bẹp lúc va chạm */
  private impact = 0;
  /** viền sáng quanh thân (tách chim khỏi nền); tắt ở chế độ máy yếu */
  rim = true;
  private trailTimer = 0;
  private trail: { x: number; y: number }[] = [];

  /** Phase 12: bản sao để vẽ lại trong replay. */
  clone(): Bird {
    return this.copyTo(Object.create(Bird.prototype) as Bird);
  }

  /**
   * Chép trạng thái vào `dst` có sẵn (khung replay dùng lại) — không tạo object mới:
   * vệt bay của `dst` là mảng + điểm RIÊNG, chép giá trị (điểm vệt sống được tái sử dụng nên không chia sẻ tham chiếu).
   */
  copyTo(dst: Bird): Bird {
    const own = dst.trail && dst.trail !== this.trail ? dst.trail : [];
    Object.assign(dst, this);
    const src = this.trail;
    for (let i = 0; i < src.length; i++) {
      const p = own[i];
      if (p) {
        p.x = src[i].x;
        p.y = src[i].y;
      } else own[i] = { x: src[i].x, y: src[i].y };
    }
    own.length = src.length;
    dst.trail = own;
    return dst;
  }

  get hitR(): number {
    return BIRD.RADIUS * BIRD.HITBOX_SCALE;
  }

  reset(): void {
    this.y = WORLD.H * 0.42;
    this.vy = 0;
    this.rot = 0;
    this.t = 0;
    this.flapGlow = 0;
    this.squash = 0;
    this.mood = this.shownMood = 'normal';
    this.moodHold = 0;
    this.bonkT = this.impact = 0;
    this.trail.length = 0;
  }

  /** Va chạm: mắt X + thân bẹp (chỉ hình). */
  bonk(): void {
    this.bonkT = EXPRESSION.BONK_TIME;
    this.impact = 1;
  }

  /** Biểu cảm đang hiện trên mặt (debug / test). */
  expression(dead: boolean): BirdExpression {
    if (dead) return 'bonk';
    if (this.squash > 0.35 && (this.shownMood === 'normal' || this.shownMood === 'focus')) return 'flap';
    return this.shownMood;
  }

  flap(): void {
    this.vy = PHYSICS.FLAP_VY;
    this.flapGlow = 1;
    this.squash = 1;
    // kéo sẵn 1 phần góc về phía "ngóc" ngay lúc chạm → khung hình kế tiếp đã thấy cú vỗ (không đợi xoay dần)
    this.rot = Math.min(this.rot, this.rot * (1 - FEEL.TILT_SNAP) + FEEL.TILT_UP * FEEL.TILT_SNAP);
  }

  /** Lơ lửng ở màn hình chờ. */
  idle(dt: number): void {
    this.t += dt;
    this.y = WORLD.H * 0.42 + Math.sin(this.t * 3.2) * 7;
    this.rot = Math.sin(this.t * 3.2 + 1) * 0.08;
    this.wing += dt * 14;
  }

  /**
   * Trọng lực 2 pha: bay lên dùng GRAVITY_UP (gọn, dứt khoát), rơi dùng GRAVITY.
   * Bước nào cắt qua đỉnh (vy đổi dấu) thì tách đúng phần lên / phần xuống.
   * gScale: chỉ dùng cho cú rơi sau khi thua (thuần hình ảnh); lúc chơi luôn = 1.
   */
  physics(dt: number, gScale = 1): void {
    const gUp = PHYSICS.GRAVITY_UP * gScale;
    const gDown = PHYSICS.GRAVITY * gScale;
    const maxFall = PHYSICS.MAX_FALL * gScale;
    const v0 = this.vy;
    if (v0 < 0 && v0 + gUp * dt > 0) {
      const tUp = -v0 / gUp;
      const v = Math.min(gDown * (dt - tUp), maxFall);
      this.y += 0.5 * v0 * tUp + 0.5 * v * (dt - tUp);
      this.vy = v;
      return;
    }
    this.vy = Math.min(v0 + (v0 < 0 ? gUp : gDown) * dt, maxFall);
    this.y += this.vy * dt;
  }

  /**
   * Góc xoay theo vận tốc: ngóc lên gần như tức thì, giữ đầu ~ngang quanh đỉnh cú vỗ,
   * rồi mới chúi dần (ease-in) khi rơi nhanh → nhìn là biết "đang lên / sắp rơi / đang rơi".
   */
  updateVisuals(dt: number, dead: boolean): void {
    let target: number;
    let rate: number;
    if (dead) {
      target = Math.PI / 2;
      rate = 6;
    } else if (this.vy < 0) {
      target = FEEL.TILT_UP;
      rate = FEEL.TILT_RATE_UP;
    } else if (this.vy < FEEL.TILT_HOLD_VY) {
      target = FEEL.TILT_UP * (1 - this.vy / FEEL.TILT_HOLD_VY); // từ ngóc về ngang
      rate = FEEL.TILT_RATE_DOWN;
    } else {
      const k = clamp((this.vy - FEEL.TILT_HOLD_VY) / (PHYSICS.MAX_FALL - FEEL.TILT_HOLD_VY), 0, 1);
      target = FEEL.TILT_DIVE * k * k; // chúi theo k²: bắt đầu êm, về cuối dứt khoát
      rate = FEEL.TILT_RATE_DOWN;
    }
    // lerp theo deltaTime dạng mũ: cùng một cảm giác dù bước thời gian dài / ngắn
    this.rot += (target - this.rot) * (1 - Math.exp(-dt * rate));
    this.squash = Math.max(0, this.squash - dt / FEEL.SQUASH_TIME);
    this.bonkT = Math.max(0, this.bonkT - dt);
    this.impact = Math.max(0, this.impact - dt / 0.18);
    // đổi mặt ngay khi mood "mạnh" hơn (sợ / vui), còn về mặt thường thì giữ thêm 0,25s
    this.moodHold -= dt;
    if (this.mood !== this.shownMood && (this.mood !== 'normal' || this.moodHold <= 0)) {
      this.shownMood = this.mood;
      this.moodHold = 0.25;
    } else if (this.mood === this.shownMood) this.moodHold = Math.max(this.moodHold, 0.25);

    this.flapGlow = Math.max(0, this.flapGlow - dt * 2.8);
    if (!dead) this.wing += dt * (this.flapGlow > 0.4 ? 34 : this.vy < 0 ? 18 : 8);

    this.t += dt;
    this.trailTimer += dt;
    if (this.trailTimer >= 1 / 60) {
      this.trailTimer = 0;
      // điểm cuối bị bỏ được dùng lại làm điểm đầu mới → không cấp phát object mỗi 1/60 s
      const max = this.trailStyle === 'skin' ? BIRD.TRAIL_LEN : BIRD.TRAIL_LEN * 2;
      const p = this.trail.length >= max ? this.trail.pop()! : { x: 0, y: 0 };
      p.x = this.x;
      p.y = this.y;
      this.trail.unshift(p);
      while (this.trail.length > max) this.trail.pop();
    }
  }

  /** Vệt mờ phía sau, đậm lên ngay sau mỗi cú vỗ cánh. */
  renderTrail(c: CanvasRenderingContext2D, speed: number): void {
    drawTrail(c, this.trailStyle, this.trail, this.skin.palette.trail, this.flapGlow, speed, BIRD.RADIUS, this.t);
  }

  /**
   * Bóng mờ (afterimage) phía sau chim khi vào mốc tăng tốc / combo: vài hình elip màu thân,
   * lấy vị trí từ vệt bay sẵn có (không cấp phát gì thêm). strength 0..1; count 2–3.
   */
  renderAfterimages(c: CanvasRenderingContext2D, speed: number, strength: number, count: number): void {
    if (strength <= 0.02) return;
    const R = BIRD.RADIUS;
    const gap = MOTION_FX.AFTERIMAGE_GAP;
    c.save();
    c.fillStyle = this.skin.palette.body;
    for (let i = 1; i <= count; i++) {
      const p = this.trail[i * gap];
      if (!p) break;
      const x = p.x - i * gap * speed * (1 / 60);
      c.globalAlpha = MOTION_FX.AFTERIMAGE_ALPHA * strength * (1 - (i - 1) / count);
      c.beginPath();
      c.ellipse(x, p.y, R * 1.12 * (1 - i * 0.06), R * 0.95 * (1 - i * 0.06), this.rot, 0, Math.PI * 2);
      c.fill();
    }
    c.restore();
  }

  render(c: CanvasRenderingContext2D, dead: boolean): void {
    const R = BIRD.RADIUS;
    const mood0 = dead ? 'normal' : this.shownMood;
    c.save();
    // panic: run nhẹ cả thân (±0,7px, chỉ hình)
    if (mood0 === 'panic') c.translate(Math.sin(this.t * 70) * 0.7, 0);
    c.translate(this.x, this.y);
    c.rotate(this.rot);
    if (this.squash > 0 && !dead) {
      // vỗ cánh: thân vươn dài + thon lại một chút, hồi về trong ~0,14s (hitbox không đổi)
      const s = FEEL.SQUASH * this.squash * this.squash;
      c.scale(1 - s * 0.5, 1 + s);
    } else if (!dead && this.vy > FEEL.TILT_HOLD_VY) {
      // lao xuống nhanh: thân vươn theo hướng lao (trục mỏ) — "stretch" đối ứng với "squash" lúc vỗ
      const k = clamp((this.vy - FEEL.TILT_HOLD_VY) / (PHYSICS.MAX_FALL - FEEL.TILT_HOLD_VY), 0, 1);
      c.scale(1 + EXPRESSION.FALL_STRETCH * k, 1 - EXPRESSION.FALL_STRETCH * 0.6 * k);
    }
    if (this.impact > 0) {
      // va chạm: bẹp ngang rồi bật lại
      const s = EXPRESSION.BONK_SQUASH * this.impact * this.impact;
      c.scale(1 + s, 1 - s);
    }
    const P = this.skin.palette;
    const S = roosterShapes();
    const combed = !HIDES_COMB.has(this.skin.accessory);
    const rim = this.rim && !dead;
    if (this.skin.alpha !== undefined) c.globalAlpha *= this.skin.alpha;
    c.lineJoin = 'round';

    // đuôi: 3 lông cong, phất theo nhịp vỗ và theo hướng bay (lên: cụp xuống, rơi: dựng lên)
    c.save();
    c.translate(-10, 2);
    c.rotate((dead ? 0.15 : Math.sin(this.wing * 0.5) * 0.06 + clamp(this.vy / 900, -0.35, 0.4)) - 0.05);
    c.translate(10, -2);
    if (rim) {
      c.strokeStyle = 'rgba(255,255,255,0.5)';
      c.lineWidth = 5.5;
      for (const f of S.tail) c.stroke(f);
    }
    c.strokeStyle = P.outline;
    c.lineWidth = 2.2;
    const tailColors = P.tail;
    for (let i = 0; i < S.tail.length; i++) {
      c.fillStyle = tailColors ? tailColors[i] : i === 1 ? P.belly : P.wing;
      c.fill(S.tail[i]);
      c.stroke(S.tail[i]);
    }
    c.restore();

    // thân + đầu + mào — viền sáng mờ bên ngoài nét viền ("sticker") để gà luôn tách khỏi nền tối / trùng màu.
    // Nét viền vẽ TRƯỚC (dày gấp đôi) rồi tô đè → đầu và thân liền một khối, không lộ đường giao.
    if (rim) {
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 8;
      c.stroke(combed ? S.rim : S.rimNoComb);
    }
    // chân co ra sau
    c.lineCap = 'round';
    c.strokeStyle = P.outline;
    c.lineWidth = 4.4;
    c.stroke(S.legs);
    c.strokeStyle = P.beak;
    c.lineWidth = 2;
    c.stroke(S.legs);
    c.lineCap = 'butt';
    c.strokeStyle = P.outline;
    if (combed) {
      c.lineWidth = 4.6;
      c.stroke(S.comb);
      c.fillStyle = P.comb ?? COMB_RED;
      c.fill(S.comb);
    }
    c.lineWidth = 5;
    c.stroke(S.body);
    c.fillStyle = P.body;
    c.fill(S.body);
    c.lineWidth = 2.5;

    // bụng
    c.fillStyle = P.belly;
    c.beginPath();
    c.ellipse(-2, 5, R * 0.7, R * 0.45, 0, 0, Math.PI * 2);
    c.fill();

    const mood = mood0;
    const joy = mood === 'happy' || mood === 'excited';
    // má hồng (vui: to + đậm hơn)
    c.fillStyle = P.cheek;
    c.beginPath();
    if (joy) c.ellipse(5, 4, 4.8, 3, 0, 0, Math.PI * 2);
    else c.ellipse(5, 4, 3.5, 2.2, 0, 0, Math.PI * 2);
    c.fill();

    // mỏ — há ra khi vừa vỗ cánh / đang sợ / choáng
    const open = dead ? (this.bonkT > 0 ? 4 : 3) : mood === 'panic' ? 3.5 : mood === 'excited' ? 3 : mood === 'falling' ? 1.6 : this.squash > 0.35 ? 3 * this.squash : 0;
    // yếm đỏ dưới mỏ: đung đưa ngược chiều rơi / bay
    const dangle = dead ? 0 : clamp(this.vy / 260, -1.6, 1.6);
    c.fillStyle = P.comb ?? COMB_RED;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(13, 4);
    c.bezierCurveTo(9.5 - dangle, 9 - dangle, 11 - dangle, 15.5 - dangle, 15 - dangle, 15 - dangle);
    c.bezierCurveTo(19.5 - dangle, 14.5 - dangle, 19 - dangle * 0.5, 8, 18, 4);
    c.closePath();
    c.fill();
    c.stroke();
    // mỏ gà: ngắn, quặp xuống
    c.lineWidth = 2.4;
    c.fillStyle = P.beak;
    if (open > 0.4) {
      c.beginPath();
      c.moveTo(16, 3.5);
      c.lineTo(23.5, 4.5 + open * 0.8);
      c.lineTo(15, 7.5 + open * 0.3);
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.beginPath();
    c.moveTo(16.5, -5.5 - open * 0.3);
    c.quadraticCurveTo(26, -5 - open * 0.7, 27.5, 4 - open * 0.5);
    c.quadraticCurveTo(22, 2.5 - open * 0.3, 16, open > 0.4 ? 3 : 5);
    c.closePath();
    c.fill();
    c.stroke();

    // mắt
    drawEye(c, dead ? (this.bonkT > 0 ? 'x' : 'spiral') : eyeKind(mood, this.squash), P.eye, P.body, this.t);
    if (!dead && (mood === 'panic' || mood === 'falling')) {
      // giọt mồ hôi sau đầu (rơi: lắc lư nhẹ; hoảng: to hơn)
      const big = mood === 'panic';
      const wob = Math.sin(this.t * 9) * 1.2;
      c.save();
      c.translate(-6 + wob, big ? -8.5 : -10);
      if (!big) c.scale(0.8, 0.8);
      c.fillStyle = '#8fd8ff';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(0, -8.5);
      c.quadraticCurveTo(4.5, -1, 0, 0);
      c.quadraticCurveTo(-4.5, -1, 0, -8.5);
      c.fill();
      c.stroke();
      c.restore();
    }

    // cánh
    c.save();
    c.translate(-6, 2);
    c.rotate(dead ? -0.6 : Math.sin(this.wing) * 0.7 - 0.2);
    c.fillStyle = P.wing;
    c.lineWidth = 2.2;
    c.beginPath();
    c.ellipse(-2, 0, 9.5, 5.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.restore();

    drawAccessory(c, this.skin.accessory, R, dead, P.outline);
    c.restore();
    if (dead) this.renderDizzy(c);
  }

  /** Choáng sau va chạm: 3 ngôi sao nhỏ quay quanh đầu (toạ độ màn hình, không xoay theo thân). */
  private renderDizzy(c: CanvasRenderingContext2D): void {
    const cx = this.x;
    const cy = this.y - BIRD.RADIUS - 13;
    c.save();
    c.fillStyle = '#ffd23f';
    c.strokeStyle = '#2b1d0e';
    c.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      const a = this.t * 5 + (i * Math.PI * 2) / 3;
      const x = cx + Math.cos(a) * 17;
      const y = cy + Math.sin(a) * 4.5;
      const s = 4.6 + Math.sin(a) * 1.1; // sao phía trước to hơn → cảm giác vòng tròn 3D
      c.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = (k / 10) * Math.PI * 2 - Math.PI / 2;
        const rr = k % 2 === 0 ? s : s * 0.45;
        c.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr);
      }
      c.closePath();
      c.fill();
      c.stroke();
    }
    c.restore();
  }
}

type EyeKind = 'normal' | 'focus' | 'flap' | 'falling' | 'panic' | 'happy' | 'excited' | 'x' | 'spiral';

function eyeKind(mood: BirdMood, squash: number): EyeKind {
  if (squash > 0.35 && (mood === 'normal' || mood === 'focus')) return 'flap';
  return mood;
}

const EX = 7.5; // tâm mắt (hệ toạ độ chim, đã xoay theo thân)
const EY = -6;

/** Mắt theo biểu cảm. Dùng strokeStyle hiện tại (viền skin). */
function drawEye(c: CanvasRenderingContext2D, k: EyeKind, pupil: string, body: string, t: number): void {
  const TAU = Math.PI * 2;
  const white = (r: number) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(EX, EY, r, 0, TAU);
    c.fill();
    c.lineWidth = 2;
    c.stroke();
  };
  const dot = (x: number, y: number, r: number) => {
    c.fillStyle = pupil;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  };
  const brow = (x1: number, y1: number, x2: number, y2: number) => {
    c.lineWidth = 2.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.lineCap = 'butt';
  };
  switch (k) {
    case 'happy':
      // mắt cười ^
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(3.5, -4.5);
      c.quadraticCurveTo(7.5, -12, 11.5, -4.5);
      c.stroke();
      c.lineCap = 'butt';
      return;
    case 'excited': {
      // mắt sao vàng + tia lấp lánh nhỏ cạnh đầu
      white(6.5);
      c.fillStyle = '#ffd23f';
      c.lineWidth = 1.3;
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const r = i % 2 === 0 ? 5.2 : 2.3;
        c.lineTo(EX + 0.6 + Math.cos(a) * r, EY + Math.sin(a) * r);
      }
      c.closePath();
      c.fill();
      c.stroke();
      const g = 2.5 + Math.sin(t * 14) * 1.2;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(16, -16 - g);
      c.lineTo(16.9, -16);
      c.lineTo(16, -16 + g);
      c.lineTo(15.1, -16);
      c.closePath();
      c.moveTo(16 - g, -16);
      c.lineTo(16, -16.9);
      c.lineTo(16 + g, -16);
      c.lineTo(16, -15.1);
      c.closePath();
      c.fill();
      return;
    }
    case 'x':
      // va chạm: mắt X
      c.lineWidth = 2.8;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(EX - 4.2, EY - 4.2);
      c.lineTo(EX + 4.2, EY + 4.2);
      c.moveTo(EX + 4.2, EY - 4.2);
      c.lineTo(EX - 4.2, EY + 4.2);
      c.stroke();
      c.lineCap = 'butt';
      return;
    case 'spiral': {
      // choáng: mắt xoáy ốc
      white(6);
      c.lineWidth = 1.6;
      c.beginPath();
      for (let i = 0; i <= 22; i++) {
        const a = i * 0.55 + t * 6;
        const rr = 0.4 + i * 0.2;
        c.lineTo(EX + Math.cos(a) * rr, EY + Math.sin(a) * rr);
      }
      c.stroke();
      return;
    }
    case 'panic':
      // hoảng: mắt to, con ngươi co nhỏ, lông mày nhướng cao
      white(7);
      dot(9, -6.5, 1.8);
      brow(3, -16.5, 12, -17.5);
      return;
    case 'falling':
      // rơi sâu: nhìn xuống phía trước, lông mày lo lắng
      white(6);
      dot(9.6, -3.4, 2.6);
      brow(3, -13, 12, -15);
      return;
    case 'flap':
      // gắng sức khi vỗ: mi trên sụp xuống nửa mắt
      white(6);
      dot(9.5, -5, 2.8);
      c.fillStyle = body;
      c.beginPath();
      c.arc(EX, EY, 6, Math.PI * 1.05, Math.PI * 1.95);
      c.closePath();
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      return;
    case 'focus':
      white(6);
      dot(10.5, -6, 2.5);
      brow(2.5, -14, 13, -10.5); // chau xuống phía mỏ = quyết tâm
      return;
    default:
      // mặc định: mi trên hơi sụp = mặt lì, không sợ ai
      white(6);
      dot(9.5, -5.2, 2.8);
      c.fillStyle = body;
      c.beginPath();
      c.arc(EX, EY, 6, Math.PI * 1.14, Math.PI * 1.78);
      c.closePath();
      c.fill();
      c.lineWidth = 2;
      c.stroke();
  }
}

/** Phụ kiện vẽ trong hệ toạ độ của chim (đã xoay theo thân). */
function drawAccessory(c: CanvasRenderingContext2D, a: Accessory, R: number, dead: boolean, ink: string): void {
  if (a === 'none') return;
  c.save();
  c.lineWidth = 2;
  c.strokeStyle = ink;
  c.lineJoin = 'round';
  if (HIDES_COMB.has(a)) c.translate(4, -3.5);
  else if (a === 'halo') c.translate(6, -11);
  else if (a === 'bandana') c.translate(3, -5.5); // đầu gà nhô lên phía trước
  switch (a) {
    case 'bandaid':
      // băng cá nhân sau đầu — dấu hiệu "lì đòn"
      c.translate(-5, -9.5);
      c.rotate(-0.5);
      c.lineWidth = 1.4;
      c.fillStyle = '#f2b27c';
      c.beginPath();
      c.roundRect(-5.5, -2.4, 11, 4.8, 2.4);
      c.fill();
      c.stroke();
      c.fillStyle = '#ffe3c4';
      c.fillRect(-1.8, -1.6, 3.6, 3.2);
      break;
    case 'helmet':
      c.fillStyle = '#5b7a3a';
      c.beginPath();
      c.ellipse(0, -R * 0.62, R * 1.0, R * 0.62, 0, Math.PI, Math.PI * 2);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillRect(-R * 1.08, -R * 0.66, R * 2.2, 3);
      c.strokeRect(-R * 1.08, -R * 0.66, R * 2.2, 3);
      break;
    case 'shades':
      if (dead) break;
      c.fillStyle = '#111';
      c.beginPath();
      c.roundRect(1, -10, 15, 8, 3);
      c.fill();
      c.beginPath();
      c.moveTo(1, -7);
      c.lineTo(-9, -9);
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.6)';
      c.fillRect(4, -9, 4, 2);
      break;
    case 'crown': {
      c.fillStyle = '#ffd700';
      const y = -R * 0.8;
      c.beginPath();
      c.moveTo(-9, y);
      c.lineTo(-10, y - 11);
      c.lineTo(-4, y - 5);
      c.lineTo(1, y - 13);
      c.lineTo(5, y - 5);
      c.lineTo(11, y - 11);
      c.lineTo(10, y);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#ff3b6b';
      c.beginPath();
      c.arc(1, y - 3, 2, 0, Math.PI * 2);
      c.fill();
      break;
    }
    case 'halo':
      c.strokeStyle = '#ffe066';
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(0, -R * 1.25, 10, 3.5, 0, 0, Math.PI * 2);
      c.stroke();
      break;
    case 'bandana':
      c.fillStyle = '#e63946';
      c.beginPath();
      c.ellipse(0, -R * 0.55, R * 1.02, 4.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-R * 0.95, -R * 0.55);
      c.lineTo(-R * 1.6, -R * 0.9);
      c.lineTo(-R * 1.5, -R * 0.25);
      c.closePath();
      c.fill();
      c.stroke();
      break;
    case 'headphones': {
      // vòng chụp qua đầu + 2 bên tai nghe
      c.strokeStyle = '#1d1d1d';
      c.lineWidth = 3;
      c.beginPath();
      c.arc(0, -1, R * 1.02, Math.PI * 1.08, Math.PI * 1.92);
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = ink;
      c.fillStyle = '#ff3b8b';
      for (const sx of [-1, 1]) {
        c.beginPath();
        c.roundRect(sx * R * 0.98 - 4, -R * 0.55, 8, 11, 3);
        c.fill();
        c.stroke();
      }
      break;
    }
    case 'flame': {
      // mào lửa 3 ngọn
      const y = -R * 0.72;
      const tips: [number, number][] = [[-7, -12], [1, -17], [8, -11]];
      c.fillStyle = '#ff3b1f';
      c.beginPath();
      c.moveTo(-11, y);
      for (const [x, h] of tips) {
        c.lineTo(x - 3, y + h * 0.35);
        c.lineTo(x, y + h);
        c.lineTo(x + 3, y + h * 0.35);
      }
      c.lineTo(11, y);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#ffd23f';
      c.beginPath();
      c.moveTo(-4, y);
      c.lineTo(1, y - 10);
      c.lineTo(5, y);
      c.closePath();
      c.fill();
      break;
    }
    case 'santa': {
      // mũ Noel: chóp đỏ cong sang trái, viền + quả bông trắng
      const y = -R * 0.62;
      c.fillStyle = '#e63946';
      c.beginPath();
      c.moveTo(-R * 0.95, y);
      c.quadraticCurveTo(-R * 0.4, y - R * 1.5, -R * 1.45, y - R * 0.95);
      c.quadraticCurveTo(R * 0.3, y - R * 1.75, R * 0.95, y);
      c.closePath();
      c.fill();
      c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.ellipse(0, y, R * 1.02, 4, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.beginPath();
      c.arc(-R * 1.45, y - R * 0.95, 3.6, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      break;
    }
    case 'tophat': {
      const y = -R * 0.78;
      c.fillStyle = '#1d1d1d';
      c.fillRect(-11, y - 2, 22, 4);
      c.strokeRect(-11, y - 2, 22, 4);
      c.fillRect(-7, y - 16, 14, 14);
      c.strokeRect(-7, y - 16, 14, 14);
      c.fillStyle = '#ffd23f';
      c.fillRect(-7, y - 6, 14, 3);
      break;
    }
  }
  c.restore();
}
