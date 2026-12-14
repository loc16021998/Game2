/**
 * Phase 12: Replay pha thua.
 * ReplayBuffer: bộ đệm vòng ghi khung hình (60 Hz) trong lúc chơi + lúc rơi.
 * ReplayPlayer: phát lại quay chậm, chậm hẳn quanh khoảnh khắc va chạm, giữ khung cuối.
 * Thuần logic (không đụng canvas) → test được bằng node:test.
 */

export const REPLAY = {
  /** số khung / giây được ghi */
  HZ: 60,
  /** tối đa ~3.6 giây (gồm cả đoạn rơi sau va chạm) */
  MAX_FRAMES: 216,
  /** ván quá ngắn (< ~0.5s) → không có gì để xem */
  MIN_FRAMES: 30,
  /** tốc độ phát bình thường */
  SPEED: 0.6,
  /** tốc độ quanh lúc va chạm */
  SLOW_SPEED: 0.25,
  /** vùng quay siêu chậm: từ X giây trước va chạm … tới Y giây sau */
  SLOW_BEFORE: 0.4,
  SLOW_AFTER: 0.2,
  /** giữ khung cuối (giây thật) trước khi tự đóng */
  HOLD: 1.1,
} as const;

export class ReplayBuffer<T> {
  private frames: T[] = [];
  /** khung đã bị đẩy ra / xoá — đem ghi đè cho khung mới thay vì tạo mới */
  private spare: T[] = [];
  private death = -1;
  private acc = 0;

  clear(): void {
    // không giữ tham chiếu ra ngoài: player() tạo bản sao mảng, và Game luôn dừng replay trước khi clear
    for (const f of this.frames) if (this.spare.length <= REPLAY.MAX_FRAMES) this.spare.push(f);
    this.frames.length = 0;
    this.death = -1;
    this.acc = 0;
  }

  /** Một khung cũ để ghi đè (undefined = chưa có, tự tạo mới). */
  recycle(): T | undefined {
    return this.spare.pop();
  }

  /** Gọi mỗi bước mô phỏng; true = tới lúc lấy 1 khung. */
  tick(dt: number): boolean {
    this.acc += dt;
    if (this.acc + 1e-9 < 1 / REPLAY.HZ) return false;
    this.acc -= 1 / REPLAY.HZ;
    if (this.acc > 1 / REPLAY.HZ) this.acc = 0; // không đuổi theo khi bị giật
    return true;
  }

  push(f: T): void {
    this.frames.push(f);
    if (this.frames.length > REPLAY.MAX_FRAMES) {
      this.spare.push(this.frames.shift()!);
      if (this.death >= 0) this.death = Math.max(0, this.death - 1);
    }
  }

  /** Đánh dấu khung vừa ghi là khoảnh khắc va chạm. */
  markDeath(): void {
    this.death = this.frames.length - 1;
  }

  get length(): number {
    return this.frames.length;
  }
  get deathIdx(): number {
    return this.death;
  }
  get ready(): boolean {
    return this.frames.length >= REPLAY.MIN_FRAMES;
  }

  player(): ReplayPlayer<T> {
    return new ReplayPlayer(this.frames.slice(), this.death);
  }
}

export class ReplayPlayer<T> {
  readonly frames: T[];
  readonly deathIdx: number;
  /** vị trí (chỉ số khung, số thực) */
  pos = 0;
  private hold = 0;

  constructor(frames: T[], deathIdx: number) {
    this.frames = frames;
    this.deathIdx = deathIdx;
  }

  get last(): number {
    return Math.max(0, this.frames.length - 1);
  }

  /** Tốc độ phát tại vị trí p. */
  rateAt(p: number): number {
    const d = this.deathIdx;
    if (d < 0) return REPLAY.SPEED;
    const lo = d - REPLAY.SLOW_BEFORE * REPLAY.HZ;
    const hi = d + REPLAY.SLOW_AFTER * REPLAY.HZ;
    return p >= lo && p < hi ? REPLAY.SLOW_SPEED : REPLAY.SPEED;
  }

  /** Tiến dt giây thật. Trả true khi đã phát xong (kể cả thời gian giữ khung cuối). */
  update(dt: number): boolean {
    if (this.pos < this.last) {
      this.pos = Math.min(this.last, this.pos + dt * REPLAY.HZ * this.rateAt(this.pos));
    } else {
      this.hold += dt;
    }
    return this.done;
  }

  get done(): boolean {
    return this.pos >= this.last && this.hold >= REPLAY.HOLD;
  }

  get index(): number {
    return Math.min(this.last, Math.floor(this.pos));
  }

  get frame(): T {
    return this.frames[this.index];
  }

  /** 0..1 */
  get progress(): number {
    return this.last ? this.pos / this.last : 1;
  }

  /** Số giây kể từ va chạm (theo thời gian game); âm = chưa tới. */
  get sinceDeath(): number {
    return this.deathIdx < 0 ? -1 : (this.pos - this.deathIdx) / REPLAY.HZ;
  }

  get slow(): boolean {
    return this.rateAt(this.pos) < REPLAY.SPEED;
  }

  /** Tổng thời lượng phát (giây thật) — để hiện tiến độ quay clip. */
  get duration(): number {
    let t = 0;
    for (let i = 0; i < this.last; i++) t += 1 / (REPLAY.HZ * this.rateAt(i));
    return t + REPLAY.HOLD;
  }
}
