import {
  BIRD,
  OBSTACLE,
  PICKUPS,
  RULES,
  SAFETY,
  type FakeoutVariant,
  type ObstacleKind,
  type PickupKind,
  type Range,
} from '../../config/balance';
import { GROUND_Y } from '../config';
import { Obstacle } from './Obstacle';
import { Pickup } from '../pickups/Pickup';
import { SAFE_MIN_GAP, canReachFrom, maxDrop, maxRise, reachableBand, type Envelope } from '../safety';
import type { StageParams } from '../stages';
import type { Rng } from '../../utils/rng';
import type { DebugState } from '../../debug/debug';

export interface SpawnResult {
  obstacle: Obstacle;
  pickups: Pickup[];
}

const W = OBSTACLE.WIDTH;
const TRAPS: ReadonlySet<ObstacleKind> = new Set<ObstacleKind>(['fakeout_gap', 'decoy_bait']);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mid = (e: Envelope) => (e.lo + e.hi) / 2;

/**
 * Sinh chướng ngại vật + vật phẩm. Mọi vị trí đều được kẹp theo giới hạn vật lý
 * (safety.ts) so với ống/mồi trước đó → luôn tồn tại đường bay vượt qua được.
 */
export class Spawner {
  /** Số lần vùng ngẫu nhiên bị thu hẹp bởi kiểm tra an toàn (debug). */
  constrained = 0;
  /** Số lần vùng hợp lệ rỗng và phải dùng phương án dự phòng (lý tưởng = 0). */
  fallbacks = 0;

  private count = 0;
  private lastKind: ObstacleKind | null = null;
  /** Ống trước — đọc x HIỆN TẠI (nó đã trôi sang trái kể từ lúc sinh). */
  private prev: Obstacle | null = null;
  private prevEnv: Envelope = { lo: 270, hi: 270 };

  private get prevX(): number {
    return this.prev ? this.prev.x : BIRD.X;
  }

  /**
   * Chế độ “bộ đề cố định” (Thử thách ngày): ống thứ i luôn dùng RNG riêng sinh từ (seed, i)
   * → loại ống / biến thể / vật phẩm của ống thứ i giống nhau với mọi người chơi trong ngày.
   */
  private rngFor: ((i: number) => Rng) | null = null;

  setSeeded(factory: ((i: number) => Rng) | null, fallback: Rng): void {
    this.rngFor = factory;
    this.rng = fallback;
  }

  // khai báo trường tường minh (không dùng parameter property) → test chạy thẳng bằng Node
  private rng: Rng;
  private readonly dbg: DebugState;

  constructor(rng: Rng, dbg: DebugState) {
    this.rng = rng;
    this.dbg = dbg;
  }

  reset(birdY: number): void {
    this.count = 0;
    this.constrained = 0;
    this.fallbacks = 0;
    this.lastKind = null;
    this.rebase(null, birdY);
  }

  /** Neo lại "ống trước" (dùng khi debug xóa các ống phía trước). */
  rebase(last: Obstacle | null, birdY: number): void {
    this.prev = last;
    if (last) {
      this.prevEnv = last.env;
      this.lastKind = last.kind;
    } else {
      this.prevEnv = { lo: birdY, hi: birdY };
    }
  }

  next(x: number, p: StageParams): SpawnResult {
    if (this.rngFor) this.rng = this.rngFor(this.count);
    const kind = this.pickKind(p);
    const gap = Math.max(p.gap, SAFE_MIN_GAP);
    const dt = (x - this.prevX) / p.speed;

    let res: SpawnResult;
    switch (kind) {
      case 'static':
        res = { obstacle: this.makeStatic(x, gap, dt), pickups: [] };
        break;
      case 'moving_vertical':
        res = { obstacle: this.makeMoving(x, gap, dt, p), pickups: [] };
        break;
      case 'fakeout_gap':
        res = { obstacle: this.makeFakeout(x, gap, dt, p), pickups: [] };
        break;
      case 'decoy_bait':
        res = this.makeDecoy(x, gap, dt, p);
        break;
    }

    if (kind !== 'decoy_bait' && (this.dbg.forcePickups || this.rng() < p.stage.pickupChance)) {
      res.pickups.push(this.makePickup(res.obstacle, gap, p));
    }

    this.count++;
    this.lastKind = kind;
    this.prev = res.obstacle;
    this.prevEnv = res.obstacle.env;
    return res;
  }

  // ───────────────────────── chọn loại ─────────────────────────

  private pickKind(p: StageParams): ObstacleKind {
    if (this.dbg.forceKind) return this.dbg.forceKind;
    if (this.count < RULES.openingStatics) return 'static';
    let k = this.weighted(p.stage.weights);
    if (RULES.noBackToBackTraps && TRAPS.has(k) && this.lastKind && TRAPS.has(this.lastKind)) {
      k = p.stage.weights.moving_vertical > 0 ? 'moving_vertical' : 'static';
    }
    return k;
  }

  // ───────────────────────── các loại ống ─────────────────────────

  private makeStatic(x: number, gap: number, dt: number): Obstacle {
    const [lo, hi] = this.bounds(gap);
    const c = this.pickCenter(lo, hi, dt);
    return new Obstacle({ kind: 'static', x, top: c - gap / 2, bottom: c + gap / 2, env: { lo: c, hi: c } });
  }

  private makeMoving(x: number, gap: number, dt: number, p: StageParams): Obstacle {
    const [lo0, hi0] = this.bounds(gap);
    const amp = Math.max(0, Math.min(p.moveAmp, (hi0 - lo0) / 2 - 2));
    const [lo, hi] = this.bounds(gap, amp);
    const c = this.pickCenter(lo, hi, dt, amp);
    return new Obstacle({
      kind: 'moving_vertical',
      x,
      top: c - gap / 2,
      bottom: c + gap / 2,
      amp,
      freq: this.range(OBSTACLE.moving.freq),
      phase: this.rng() * Math.PI * 2,
      env: { lo: c - amp, hi: c + amp },
    });
  }

  private makeFakeout(x: number, gap: number, dt: number, p: StageParams): Obstacle {
    const f = OBSTACLE.fakeout;
    const variant: FakeoutVariant = this.dbg.forceVariant ?? this.weighted(p.stage.fakeoutVariants);
    // quãng mà người chơi phải chỉnh lại sau cảnh báo không vượt quá khả năng leo
    const budget = maxRise(f.moveTime + f.reactTime);
    const looseTop = f.initialEdgeMargin;
    const looseBot = GROUND_Y - f.initialEdgeMargin;
    const half = gap / 2;
    const [lo, hi] = this.bounds(gap);

    let top0: number, bot0: number, fc: number;
    switch (variant) {
      case 'squeeze': {
        // khe rộng "dễ" → hai mép cùng khép vào
        const extra = Math.min(this.range(f.wideExtra), budget * 2);
        fc = this.pickCenter(Math.max(lo, looseTop + half + extra / 2), Math.min(hi, looseBot - half - extra / 2), dt);
        top0 = fc - half - extra / 2;
        bot0 = fc + half + extra / 2;
        break;
      }
      case 'jaw': {
        // chỉ MỘT mép bất ngờ đổi chiều, đớp vào
        const extra = Math.min(this.range(f.wideExtra), budget);
        const topCloses = this.rng() < 0.5;
        const l = topCloses ? Math.max(lo, looseTop + half + extra) : lo;
        const h = topCloses ? hi : Math.min(hi, looseBot - half - extra);
        fc = this.pickCenter(l, h, dt);
        top0 = topCloses ? fc - half - extra : fc - half;
        bot0 = topCloses ? fc + half : fc + half + extra;
        break;
      }
      case 'shift': {
        // cả khe trượt lên/xuống
        const amt = Math.min(this.range(f.shift), budget);
        fc = this.pickCenter(lo, hi, dt);
        let dir = this.rng() < 0.5 ? -1 : 1;
        if (fc + dir * amt < lo || fc + dir * amt > hi) dir = -dir;
        const ic = clamp(fc + dir * amt, lo, hi);
        top0 = ic - half;
        bot0 = ic + half;
        break;
      }
    }

    return new Obstacle({
      kind: 'fakeout_gap',
      variant,
      x,
      top: top0,
      bottom: bot0,
      toTop: fc - half,
      toBottom: fc + half,
      env: { lo: fc, hi: fc },
    });
  }

  /** Mồi nhử nằm ở chỗ "dễ chịu", còn khe thật nằm sát trần hoặc sát đất. */
  private makeDecoy(x: number, gap: number, dt: number, p: StageParams): SpawnResult {
    const d = OBSTACLE.decoy;
    const [lo, hi] = this.bounds(gap);
    const goHigh = this.rng() < 0.5;
    const k = this.range([0, d.extremeBand]);
    let c = goHigh ? lo + (hi - lo) * k : hi - (hi - lo) * k;
    c = this.clampCenter(c, lo, hi, dt);

    const baitX = x + W / 2 - (x - this.prevX) * d.baitLead;
    const tLead = (x - baitX) / p.speed; // mồi → mép ống bẫy
    const tPrev = Math.max(0.05, (baitX - this.prevX - W) / p.speed); // ống trước → mồi

    const want = this.range(d.baitOffset);
    let baitY = goHigh ? c + Math.min(want, maxRise(tLead)) : c - Math.min(want, maxDrop(tLead));
    baitY = clamp(baitY, OBSTACLE.EDGE_MARGIN, GROUND_Y - OBSTACLE.EDGE_MARGIN);
    const [pl, ph] = reachableBand(this.prevEnv, tPrev);
    baitY = this.clampTracked(baitY, pl, ph);

    // chắc chắn từ mồi vẫn tới kịp khe thật
    const [rl, rh] = [baitY - maxRise(tLead), baitY + maxDrop(tLead)];
    c = this.clampTracked(c, Math.max(lo, rl), Math.min(hi, rh));

    const obstacle = new Obstacle({ kind: 'decoy_bait', x, top: c - gap / 2, bottom: c + gap / 2, env: { lo: c, hi: c } });
    const bait = new Pickup({ kind: d.baitKind, placement: 'bait', x: baitX, y: baitY });
    return { obstacle, pickups: [bait] };
  }

  // ───────────────────────── vật phẩm rủi ro ─────────────────────────

  private makePickup(o: Obstacle, gap: number, p: StageParams): Pickup {
    const kind = this.weighted(
      Object.fromEntries(Object.entries(PICKUPS.kinds).map(([k, v]) => [k, v.weight])) as Record<PickupKind, number>,
    );
    const R = PICKUPS.RADIUS;
    const hitR = BIRD.RADIUS * BIRD.HITBOX_SCALE;

    if (o.kind === 'fakeout_gap') {
      // "trap": đặt ngay trước ống, đúng vào vùng sắp bị khép / bỏ lại
      const px = o.x + W / 2 - PICKUPS.trapLead;
      let y: number;
      if (o.variant === 'shift') y = (o.top0 + o.bot0) / 2;
      else if (o.toTop !== o.top0 && (o.toBot === o.bot0 || this.rng() < 0.5)) y = o.top0 + R + 4;
      else y = o.bot0 - R - 4;
      const t = (o.x - px) / p.speed;
      const tol = gap / 2 - hitR; // không cần chạm tâm khe, chỉ cần vào trong khe
      const [l, h] = canReachFrom(o.env, t, tol);
      return new Pickup({ kind, placement: 'trap', x: px, y: this.clampTracked(y, l, h) });
    }

    const placement = this.weighted(PICKUPS.placement);
    // sát mép ống, bám theo ống nếu ống di chuyển — luôn với tới được vì nằm trong khe
    const lip = () =>
      new Pickup({
        kind,
        placement: 'lip',
        x: o.x + W / 2,
        y: 0,
        anchor: { obstacle: o, edge: this.rng() < 0.5 ? 'top' : 'bottom', offset: R + PICKUPS.lipClearance },
      });
    if (placement === 'lip') return lip();

    // offpath: giữa hai ống, lệch khỏi đường thẳng nối hai khe
    const px = (this.prevX + o.x) / 2 + W / 2;
    const tPrev = Math.max(0.05, (px - this.prevX - W) / p.speed);
    const tNext = Math.max(0.05, (o.x - px) / p.speed);
    const dir = this.rng() < 0.5 ? -1 : 1;
    let y = (mid(this.prevEnv) + mid(o.env)) / 2 + dir * this.range(PICKUPS.offpathOffset);
    y = clamp(y, 40, GROUND_Y - 40);
    const [pl, ph] = reachableBand(this.prevEnv, tPrev);
    const [nl, nh] = canReachFrom(o.env, tNext, gap / 2 - hitR);
    const lo = Math.max(pl, nl);
    const hi = Math.min(ph, nh);
    // ống trước dao động mạnh + ống sau lệch xa (stage cuối) → không có chỗ giữa 2 ống vừa với tới vừa kịp vào khe
    // → đặt sát mép ống thay vì đặt vào chỗ không với được (phát hiện bởi tests/spawner.test.ts)
    if (lo > hi) return lip();
    y = this.clampTracked(y, lo, hi);
    return new Pickup({ kind, placement: 'offpath', x: px, y });
  }

  // ───────────────────────── helpers ─────────────────────────

  /** Vùng tâm khe hợp lệ về mặt hình học (cách trần/đất EDGE_MARGIN). */
  private bounds(gap: number, pad = 0): [number, number] {
    const half = gap / 2;
    return [OBSTACLE.EDGE_MARGIN + half + pad, GROUND_Y - OBSTACLE.EDGE_MARGIN - half - pad];
  }

  /** Vùng với tới được từ ống trước, có giới hạn chênh lệch "cảm giác". */
  private reachFromPrev(dt: number, amp = 0): [number, number] {
    const [rl, rh] = reachableBand(this.prevEnv, dt, amp);
    const pc = mid(this.prevEnv);
    return [Math.max(rl, pc - SAFETY.maxCenterDelta), Math.min(rh, pc + SAFETY.maxCenterDelta)];
  }

  /** Chọn ngẫu nhiên tâm khe trong [lo,hi] ∩ vùng với tới được. */
  private pickCenter(lo: number, hi: number, dt: number, amp = 0): number {
    const [rl, rh] = this.reachFromPrev(dt, amp);
    let a = Math.max(lo, rl);
    let b = Math.min(hi, rh);
    // nhịp làm quen đầu ván: thu hẹp thêm quanh ống trước (chỉ khi còn khoảng hợp lệ → không bao giờ kém an toàn hơn)
    if (this.count < RULES.introPipes) {
      const m = mid(this.prevEnv);
      const ia = Math.max(a, m - RULES.introMaxStep);
      const ib = Math.min(b, m + RULES.introMaxStep);
      if (ia <= ib) {
        a = ia;
        b = ib;
      }
    }
    if (a > lo || b < hi) this.constrained++;
    if (a <= b) return a + this.rng() * (b - a);
    this.fallbacks++;
    return clamp(mid(this.prevEnv), lo, hi);
  }

  private clampCenter(c: number, lo: number, hi: number, dt: number): number {
    const [rl, rh] = this.reachFromPrev(dt);
    return this.clampTracked(c, Math.max(lo, rl), Math.min(hi, rh));
  }

  private clampTracked(v: number, lo: number, hi: number): number {
    if (lo > hi) {
      this.fallbacks++;
      return (lo + hi) / 2;
    }
    const r = clamp(v, lo, hi);
    if (r !== v) this.constrained++;
    return r;
  }

  private range(r: Range): number {
    return r[0] + this.rng() * (r[1] - r[0]);
  }

  private weighted<K extends string>(w: Readonly<Record<K, number>>): K {
    const entries = Object.entries(w) as [K, number][];
    const total = entries.reduce((s, [, v]) => s + Math.max(0, v), 0);
    let roll = this.rng() * total;
    for (const [k, v] of entries) {
      roll -= Math.max(0, v);
      if (roll <= 0 && v > 0) return k;
    }
    return entries.find(([, v]) => v > 0)?.[0] ?? entries[0][0];
  }
}
