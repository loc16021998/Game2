import { BIRD, FEEL, PHYSICS } from '../config/balance';
import { WORLD } from './config';
import { DEFAULT_SKIN, type Accessory, type Skin } from '../data/skins';
import type { TrailStyle } from '../data/shop';
import { drawTrail } from './trails';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * Biểu cảm theo ngữ cảnh (chỉ hình vẽ):
 *  normal — bay thường · focus — tập trung (sắp vào khe / bẫy đang báo) · scared — sát mép / lao xuống đất
 *  happy — vừa ăn vật phẩm · (chết: mắt xoáy + sao quay quanh đầu, vẽ theo cờ dead)
 */
export type BirdMood = 'normal' | 'focus' | 'scared' | 'happy';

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
  /** viền sáng quanh thân (tách chim khỏi nền); tắt ở chế độ máy yếu */
  rim = true;
  private trailTimer = 0;
  private readonly trail: { x: number; y: number }[] = [];

  /** Phase 12: bản sao để vẽ lại trong replay (vệt mờ copy riêng). */
  clone(): Bird {
    const b: Bird = Object.create(Bird.prototype);
    // điểm vệt bay là bất biến (chỉ thêm đầu / bỏ đuôi) → chép mảng tham chiếu là đủ, không tạo lại từng điểm
    Object.assign(b, this, { trail: this.trail.slice() });
    return b;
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
    this.trail.length = 0;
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
      this.trail.unshift({ x: this.x, y: this.y });
      while (this.trail.length > (this.trailStyle === 'skin' ? BIRD.TRAIL_LEN : BIRD.TRAIL_LEN * 2)) this.trail.pop();
    }
  }

  /** Vệt mờ phía sau, đậm lên ngay sau mỗi cú vỗ cánh. */
  renderTrail(c: CanvasRenderingContext2D, speed: number): void {
    drawTrail(c, this.trailStyle, this.trail, this.skin.palette.trail, this.flapGlow, speed, BIRD.RADIUS, this.t);
  }

  render(c: CanvasRenderingContext2D, dead: boolean): void {
    const R = BIRD.RADIUS;
    c.save();
    c.translate(this.x, this.y);
    c.rotate(this.rot);
    if (this.squash > 0 && !dead) {
      // vỗ cánh: thân vươn dài + thon lại một chút, hồi về trong ~0,14s (hitbox không đổi)
      const s = FEEL.SQUASH * this.squash * this.squash;
      c.scale(1 - s * 0.5, 1 + s);
    }
    const P = this.skin.palette;
    if (this.skin.alpha !== undefined) c.globalAlpha *= this.skin.alpha;
    c.lineWidth = 2.5;
    c.strokeStyle = P.outline;

    // thân — viền sáng mờ bên ngoài nét viền ("sticker") để chim luôn tách khỏi nền tối / trùng màu
    c.beginPath();
    c.ellipse(0, 0, R * 1.12, R * 0.95, 0, 0, Math.PI * 2);
    if (this.rim && !dead) {
      c.strokeStyle = 'rgba(255,255,255,0.55)';
      c.lineWidth = 6;
      c.stroke();
      c.strokeStyle = P.outline;
      c.lineWidth = 2.5;
    }
    c.fillStyle = P.body;
    c.fill();
    c.stroke();

    // bụng
    c.fillStyle = P.belly;
    c.beginPath();
    c.ellipse(-2, 5, R * 0.7, R * 0.45, 0, 0, Math.PI * 2);
    c.fill();

    const mood = dead ? 'normal' : this.shownMood;
    // má hồng (vui: to + đậm hơn)
    c.fillStyle = P.cheek;
    c.beginPath();
    if (mood === 'happy') c.ellipse(5, 4, 4.8, 3, 0, 0, Math.PI * 2);
    else c.ellipse(5, 4, 3.5, 2.2, 0, 0, Math.PI * 2);
    c.fill();

    // mỏ — há ra khi vừa vỗ cánh / đang sợ / choáng
    const open = dead ? 3 : mood === 'scared' ? 3.5 : this.squash > 0.35 ? 3 * this.squash : 0;
    c.fillStyle = P.beak;
    if (open > 0.4) {
      c.beginPath();
      c.moveTo(R * 0.85, -2 - open * 0.3);
      c.lineTo(R * 1.6, 2 - open * 0.6);
      c.lineTo(R * 0.85, 3);
      c.closePath();
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(R * 0.85, 3.5);
      c.lineTo(R * 1.45, 4 + open * 0.7);
      c.lineTo(R * 0.85, 7 + open * 0.3);
      c.closePath();
      c.fill();
      c.stroke();
    } else {
      c.beginPath();
      c.moveTo(R * 0.85, -2);
      c.lineTo(R * 1.6, 2.5);
      c.lineTo(R * 0.85, 7);
      c.closePath();
      c.fill();
      c.stroke();
    }

    // mắt
    if (dead) {
      // choáng: mắt xoáy ốc
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(7.5, -6, 6, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.lineWidth = 1.6;
      c.beginPath();
      for (let i = 0; i <= 22; i++) {
        const a = i * 0.55 + this.t * 6;
        const rr = 0.4 + i * 0.2;
        c.lineTo(7.5 + Math.cos(a) * rr, -6 + Math.sin(a) * rr);
      }
      c.stroke();
    } else if (mood === 'happy') {
      // mắt cười ^
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(3.5, -4.5);
      c.quadraticCurveTo(7.5, -12, 11.5, -4.5);
      c.stroke();
      c.lineCap = 'butt';
    } else {
      const big = mood === 'scared';
      c.fillStyle = '#fff';
      c.beginPath();
      c.arc(7.5, -6, big ? 7 : 6, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = P.eye;
      c.beginPath();
      // tập trung: con ngươi nhìn thẳng về trước; sợ: con ngươi co nhỏ
      if (big) c.arc(9, -6.5, 1.8, 0, Math.PI * 2);
      else c.arc(mood === 'focus' ? 10.5 : 9.5, -6, mood === 'focus' ? 2.5 : 2.8, 0, Math.PI * 2);
      c.fill();
      if (mood === 'focus') {
        // lông mày chau xuống phía mỏ = quyết tâm
        c.lineWidth = 2.4;
        c.beginPath();
        c.moveTo(2.5, -14);
        c.lineTo(13, -10.5);
        c.stroke();
      } else if (big) {
        // giọt mồ hôi sau đầu
        c.fillStyle = '#8fd8ff';
        c.lineWidth = 1.4;
        c.beginPath();
        c.moveTo(-6, -17);
        c.quadraticCurveTo(-1.5, -9.5, -6, -8.5);
        c.quadraticCurveTo(-10.5, -9.5, -6, -17);
        c.fill();
        c.stroke();
      }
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
    const cy = this.y - BIRD.RADIUS - 6;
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

/** Phụ kiện vẽ trong hệ toạ độ của chim (đã xoay theo thân). */
function drawAccessory(c: CanvasRenderingContext2D, a: Accessory, R: number, dead: boolean, ink: string): void {
  if (a === 'none') return;
  c.save();
  c.lineWidth = 2;
  c.strokeStyle = ink;
  c.lineJoin = 'round';
  switch (a) {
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
