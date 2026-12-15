import { BIRD, FEEL, OBSTACLE, PHYSICS, PICKUPS, STAGES } from '../config/balance';
import { FONT, GROUND_Y, WORLD } from './config';
import { Bird, type BirdMood } from './Bird';
import { Obstacle } from './obstacles/Obstacle';
import { Spawner } from './obstacles/Spawner';
import { Pickup } from './pickups/Pickup';
import { Particles } from './Particles';
import { Background } from './Background';
import { stageIndexFor, stageParams, type StageParams } from './stages';
import { causeForObstacle, contextOf, DEATH_CONTEXTS, type DeathCause, type DeathContext, type DeathRecord, type GreedTag } from './death';
import type { Sfx } from '../audio/Sfx';
import type { DebugControls, DebugState } from '../debug/debug';
import { createRng } from '../utils/rng';
import { ScreenFx } from './ScreenFx';
import { HINTS, type HintId } from '../data/hints';
import type { Skin } from '../data/skins';
import type { HapticKind } from '../config/effects';
import { GHOST_SKIN } from '../data/skins';
import { EXPRESSION, MOTION_FX, SCREEN_FX } from '../config/effects';
import { A11Y } from './a11y';
import { QUALITY } from './quality';
import type { TrailStyle } from '../data/shop';
import type { SeasonEvent } from '../data/events';
import { Weather } from './Weather';
import { DECOR } from './decor';
import { REPLAY, ReplayBuffer, type ReplayPlayer } from './Replay';
import type { BgSnap } from './Background';
import { CAUSE_LABEL } from './death';
import { keepWhere } from '../utils/array';
import { isChasing, isDetour, type SafePoint } from './greed';
import { TapCue } from './TapCue';

export type GameState = 'ready' | 'playing' | 'dying' | 'over';

export interface GameHooks {
  onStateChange(state: GameState): void;
  onGameOver(record: DeathRecord): void;
  /** tạm dừng / tiếp tục (để UI ẩn-hiện nút) */
  onPauseChange?(paused: boolean): void;
  /** rung cảm ứng theo sự kiện (main quyết định có rung hay không) */
  haptic?(kind: HapticKind): void;
  /** Phase 9: stage đổi (0..3) — nhạc nền đổi nhịp */
  onStage?(idx: number): void;
  /** Phase 9: vừa vượt điểm mục tiêu thách đấu */
  onBeatTarget?(): void;
  /** Phase 16: vừa đạt sao thứ n (1..3) trong ải */
  onQuestStar?(n: number): void;
  /** Phase 12: replay bắt đầu / kết thúc (finished = phát hết, false = bị đóng giữa chừng) */
  onReplay?(on: boolean, finished: boolean): void;
}

/** Phase 12: 1 khung replay */
interface ReplayFrame {
  bird: Bird;
  obstacles: Obstacle[];
  pickups: Pickup[];
  bg: BgSnap;
  score: number;
  speed: number;
  time: number;
  /** kho object riêng của khung (không bị cắt khi số ống / vật phẩm giảm) → dùng lại ở lần ghi sau */
  op?: Obstacle[];
  pp?: Pickup[];
}

/** Phase 12: đích vẽ phụ khi quay clip (canvas riêng, kích thước khác) */
export interface ReplayOutput {
  ctx: CanvasRenderingContext2D;
  scale: number;
  /** vẽ chú thích lên trên (toạ độ logic 360×640) */
  overlay?(c: CanvasRenderingContext2D): void;
}

/** Bóng ma: đường bay (y theo thời gian) của ván Thử thách ngày tốt nhất hôm nay. */
export interface GhostTrace {
  hz: number;
  ys: number[];
  score: number;
}

/** Tần số ghi đường bay (mẫu/giây) và giới hạn độ dài (≈ 6 phút). */
const TRACE_HZ = 30;
const TRACE_MAX = TRACE_HZ * 360;

export type GameMode = 'normal' | 'daily' | 'challenge' | 'quest';

/** Phase 16: ải thử thách — độ khó bắt đầu + mốc sao (số ống) */
export interface QuestRun {
  diff: number;
  stars: readonly number[];
}
/** Độ khó tính theo điểm (thường) hay số ống (Thử thách ngày — mọi người cùng thế giới). */
export type DiffBy = 'score' | 'pipes';

/** Phase 9: mục tiêu thách đấu hiển thị trên HUD */
export interface ChallengeTarget {
  score: number;
  name: string;
}

/** Lưu/đọc trạng thái "đã xem gợi ý" — main.ts cung cấp (localStorage). */
export interface HintStore {
  seen(id: HintId): boolean;
  mark(id: HintId): void;
}

/** Điều kiện giữ ống / vật phẩm (hàm cố định → không tạo closure mỗi bước). */
const isOnScreen = (o: Obstacle): boolean => o.x + OW + OBSTACLE.CAP_OVERHANG > -4;
const isLivePickup = (k: Pickup): boolean => !k.collected && k.x > -30;

/** Trộn seed ngày với số thứ tự ống → RNG riêng cho từng ống. */
const mixSeed = (seed: number, i: number) => (seed ^ Math.imul(i + 1, 0x9e3779b1)) >>> 0;

// Nhịp input / thua / chơi lại: chỉnh trong config/controls.ts (FEEL)
const RESUME_COUNTDOWN = FEEL.RESUME_COUNTDOWN;


export const RETRY_LOCK = FEEL.RETRY_LOCK;
const RETRY_MASH_GAP = FEEL.RETRY_MASH_GAP;
const DEATH_REST = FEEL.DEATH_REST;
const DEATH_FALL_G = FEEL.DEATH_FALL_G;
const OW = OBSTACLE.WIDTH;
/** Số vệt gió tối đa cùng lúc (rẻ: mỗi vệt 1 đoạn thẳng). */
const WIND_MAX = 10;
const HIT_STOP = FEEL.HIT_STOP;
const COIN_FX =['#ffd23f', '#fff3c4', '#ffb703', '#ffffff'] as const;
const STAR_FX = ['#ff6ad5', '#7af0ff', '#ffffff'] as const;
/** mảnh vỡ khi đâm đất / trần */
const IMPACT_GROUND = ['#d9b389', '#cc6a41', '#ffffff'] as const;
/** màu nhãn combo x2 → x5+: nóng dần */
const COMBO_COLORS = ['#ffffff', '#ffe37a', '#ffb347', '#ff7a59'] as const;
/** Tâm khe THẬT của ống (ống đổi khe → khe đích) — dùng cho đường bay an toàn khi xét "tham". */
const safeCenter = (o: Obstacle): number => (o.kind === 'fakeout_gap' ? (o.toTop + o.toBot) / 2 : o.centerY);
/** chip stage nằm bên phải nút ⏸ (nút ≥ 44px ở góc trái) */
const HUD_CHIP_X = 66;
/** độ mờ thêm của chip stage khi chim bay sát (0 = không mờ, 0.7 = còn 30%) */
const HUD_NEAR_FADE = 0.7;

export class Game implements DebugControls {
  state: GameState = 'ready';
  score = 0;

  private scale = 1;
  private readonly bird = new Bird();
  private obstacles: Obstacle[] = [];
  private pickups: Pickup[] = [];
  private readonly spawner: Spawner;
  private readonly fx = new Particles();
  /** gợi ý chạm ở màn chờ (vòng sóng + ngón tay + TAP) — main.ts đặt .desktop */
  readonly tapCue = new TapCue();
  private readonly bg = new Background();
  /** Phase 14: tuyết / cánh mai */
  private readonly weather = new Weather();

  private params: StageParams = stageParams(0);
  private time = 0;
  private stateTime = 0;

  // combo / vật phẩm
  private combo = 0;
  private maxCombo = 0;
  private pickupsTaken = 0;
  /** Phase 8: đếm cho nhiệm vụ */
  private starsTaken = 0;
  private trapsPassed = 0;
  private lastPickupT = -99;
  private lastBaitT = -99;
  private lastComboLostT = -99;
  /** vật phẩm nhặt gần nhất có phải đi vòng không (xem game/greed.ts) */
  private lastGrabDetour = false;
  /** combo hiện tại có ≥1 vật phẩm phải đi vòng */
  private comboDetour = false;
  private debugKillIdx = 0;
  private vignetteGrad: CanvasGradient | null = null;

  // juice
  readonly screen = new ScreenFx();
  mode: GameMode = 'normal';
  private modeSeed = 0;
  private quest: QuestRun | null = null;
  private questStars = 0;
  private diffBy: DiffBy = 'score';
  /** seed của ván hiện tại (thường: ngẫu nhiên mỗi ván) → dùng để tạo link thách đấu cùng chuỗi ống */
  runSeed = 0;
  private target: ChallengeTarget | null = null;
  /** Phase 11: luyện tập — điểm bắt đầu (= mốc stage chọn), null = không luyện tập */
  private practiceStart: number | null = null;
  private targetBeaten = false;
  hints: HintStore | null = null;
  private hint: { id: HintId; t: number } | null = null;
  /** số ống đã vượt — Thử thách ngày dùng làm thước đo độ khó (không phụ thuộc vật phẩm) */
  private passed = 0;
  /** thời gian chơi của ván (giây, không tính lúc tạm dừng) */
  private runT = 0;
  private traceT = 0;
  private trace: number[] = [];
  private ghost: GhostTrace | null = null;
  private readonly ghostBird = new Bird();
  private slowT = 0;
  paused = false;
  private resumeT = 0;
  /** chạm ngay trước khi đếm ngược "tiếp tục" hết → vỗ cánh đúng lúc chơi tiếp */
  private resumeFlap = false;
  /** lúc (this.time) của lần chạm bị bỏ qua gần nhất khi đang chết / khóa chơi lại — chống bấm dồn */
  private lastIgnoredTap = -99;
  /** true trong lúc restart() → main.ts bỏ qua việc dựng màn chờ (chỉ thoáng qua 0 khung hình) */
  restarting = false;
  /** Thoát chết sát nút trong ván (chỉ phản hồi, không cộng điểm) */
  nearMisses = 0;
  private nearStreak = 0;
  private lastNearT = -99;
  /** còn bao lâu giữ mặt vui sau khi ăn vật phẩm */
  private happyT = 0;
  /** ảnh chụp nền "thật" giữ trong lúc vẽ replay (dùng lại mỗi khung) */
  private liveBg: BgSnap | null = null;
  /** debug: dòng đo khung hình (main.ts cập nhật 2 lần / giây khi ?debug=1) */
  perfLine = '';
  /** mắt sao sau vật phẩm rủi ro / combo */
  private excitedT = 0;
  /** mặt hoảng còn lại sau pha thoát chết sát nút */
  private panicT = 0;
  /** thời gian đang rơi nhanh liên tục (cho mặt "falling") */
  private fallT = 0;
  /** 1 → 0: bóng mờ sau mốc 10 điểm / lên stage */
  private boostT = 0;
  /** Vệt gió ngang (pool cố định): thưa → dày theo tốc độ game; dồn dập 1 đợt khi lên stage. */
  private readonly wind = Array.from({ length: WIND_MAX }, () => ({ x: 0, y: 0, len: 0, v: 0, a: 0, live: false }));
  private windAcc = 0;
  /** viền sáng màu stage ở mép trên / dưới khi chuyển nhịp: 1 → 0 */
  private stageGlow = 0;
  /** mốc điểm (mỗi 10 điểm): số điểm đổi màu + phóng to: 1 → 0 */
  private milestoneT = 0;
  /** đóng băng khung hình ngắn lúc va chạm (hit-stop) cho cú thua "dứt khoát" */
  private hitStop = 0;
  /** vệt gió sau lưng chim sau pha sát nút: 1 → 0 */
  private nearFx = 0;
  private nearDir = 0;
  private warnPulse = 0;
  private scorePop = 0;
  private beatPhase = 0;
  private pulse = 0;
  private toast: { title: string; sub: string; color: string; t: number } | null = null;
  private invuln = 0;

  // Phase 12: replay
  private readonly rec = new ReplayBuffer<ReplayFrame>();
  private player: ReplayPlayer<ReplayFrame> | null = null;
  private replayOut: ReplayOutput | null = null;
  private hitId: number | null = null;

  private pendingDeath: DeathRecord | null = null;
  private lastDeath: DeathRecord | null = null;
  private groundT = -1;

  constructor(
    private readonly ctx: CanvasRenderingContext2D,
    private readonly sfx: Sfx,
    private readonly hooks: GameHooks,
    private readonly dbg: DebugState,
  ) {
    this.spawner = new Spawner(createRng(dbg.seed), dbg);
    this.reset();
  }

  setScale(s: number): void {
    this.scale = s;
  }

  get canRetry(): boolean {
    return this.state === 'over' && this.stateTime > RETRY_LOCK;
  }

  // ───────────────────────── state ─────────────────────────

  reset(): void {
    this.score = this.dbg.enabled && this.dbg.startScore > 0 ? this.dbg.startScore : (this.practiceStart ?? 0);
    this.passed = this.score;
    this.runT = this.traceT = 0;
    this.trace = [];
    this.params = stageParams(this.diffScore);
    this.obstacles = [];
    this.pickups = [];
    this.bird.reset();
    // Mọi ván đều có seed: ống thứ i dùng RNG riêng sinh từ (seed, i) → tái tạo được cho thách đấu
    const seed = this.mode === 'normal' ? (this.dbg.seed ?? Math.floor(Math.random() * 2 ** 32)) >>> 0 : this.modeSeed;
    this.runSeed = seed;
    this.spawner.setSeeded((i) => createRng(mixSeed(seed, i)), createRng(seed));
    this.targetBeaten = false;
    this.questStars = 0;
    this.spawner.reset(this.bird.y);
    this.hint = null;
    this.slowT = 0;
    this.fx.clear();
    this.bg.setStage(this.params.stage, true);
    this.combo = this.maxCombo = this.pickupsTaken = this.starsTaken = this.trapsPassed = 0;
    this.lastPickupT = this.lastBaitT = this.lastComboLostT = -99;
    this.lastGrabDetour = this.comboDetour = false;
    this.toast = null;
    this.warnPulse = this.scorePop = this.invuln = 0;
    this.screen.clear();
    this.paused = false;
    this.resumeT = 0;
    this.resumeFlap = false;
    this.nearMisses = this.nearStreak = this.nearFx = this.happyT = 0;
    this.excitedT = this.panicT = this.fallT = this.boostT = 0;
    this.stageGlow = this.milestoneT = this.hitStop = this.windAcc = 0;
    for (const w of this.wind) w.live = false;
    this.lastNearT = -99;
    this.groundT = -1;
    this.pendingDeath = null;
    this.stopReplay();
    this.rec.clear();
    this.hitId = null;
    this.setState('ready');
  }

  /** Một hành động duy nhất cho tap / click / Space. */
  input(): void {
    if (this.player) {
      this.stopReplay();
      return;
    }
    if (this.paused) {
      // đang đếm ngược: chạm sát lúc hết đếm → giữ lại, vỗ cánh ngay khi chơi tiếp (không bị nuốt)
      if (this.resumeT > 0) {
        if (this.resumeT <= FEEL.RESUME_BUFFER) this.resumeFlap = true;
      } else this.resume();
      return;
    }
    switch (this.state) {
      case 'ready':
        this.setState('playing');
        this.showHint('tap');
        this.flap();
        if (this.params.idx > 0) this.showStageToast();
        break;
      case 'playing':
        this.flap();
        break;
      case 'over': {
        // vẫn đang tap dồn từ lúc chết → chưa tính là Chơi lại (mỗi lần chạm dồn lại đẩy mốc này)
        const mashing = this.time - this.lastIgnoredTap < RETRY_MASH_GAP;
        if (this.canRetry && !mashing) this.restart();
        else this.lastIgnoredTap = this.time;
        break;
      }
      case 'dying':
        this.lastIgnoredTap = this.time;
        break;
    }
  }

  restart(): void {
    this.restarting = true;
    try {
      this.reset();
    } finally {
      this.restarting = false;
    }
    this.screen.fadeIn(SCREEN_FX.TRANSITION.restartIn);
    this.sfx.cancelFail(); // chơi lại ngay: tiếng thua (nếu còn) không đè lên ván mới
    this.input();
  }

  // ───────────────────────── mode / skin / gợi ý ─────────────────────────

  /** Đổi chế độ. Ở màn chờ: dựng lại ngay; lúc khác: áp dụng từ lần reset kế tiếp (Chơi lại). */
  setMode(mode: GameMode, seed = 0, diffBy: DiffBy = mode === 'daily' ? 'pipes' : 'score'): void {
    this.mode = mode;
    this.modeSeed = seed >>> 0;
    this.diffBy = mode === 'normal' ? 'score' : diffBy;
    if (this.state === 'ready') this.reset();
  }

  /** Phase 16: thông số ải (chỉ dùng khi mode = 'quest'). Áp dụng ngay nếu đang ở màn chờ. */
  setQuest(q: QuestRun | null): void {
    this.quest = q;
    if (this.state === 'ready') this.reset();
  }

  /** Phase 16: số sao đã đạt trong ván ải hiện tại */
  get questStarCount(): number {
    return this.questStars;
  }

  /** Phase 9: điểm cần vượt (thách đấu); null = không có */
  setTarget(t: ChallengeTarget | null): void {
    this.target = t;
    this.targetBeaten = false;
  }

  /** Phase 11: bật/tắt luyện tập (bắt đầu từ stage idx). Áp dụng ngay nếu đang ở màn chờ. */
  setPractice(stageIdx: number | null): void {
    this.practiceStart = stageIdx === null ? null : (STAGES[stageIdx]?.minScore ?? 0);
    if (this.state === 'ready') this.reset();
  }

  get isPractice(): boolean {
    return this.practiceStart !== null;
  }

  get difficultyBasis(): DiffBy {
    return this.diffBy;
  }

  setSkin(skin: Skin): void {
    this.bird.skin = skin;
  }

  /** Phase 14: sự kiện mùa → thời tiết + trang trí ống (null = tắt) */
  setSeason(e: SeasonEvent | null, reduced: boolean): void {
    this.weather.set(e?.weather ?? null, reduced);
    DECOR.pipes = e?.pipeDecor ?? null;
  }

  /** Phase 13: vệt bay */
  setTrail(style: TrailStyle): void {
    this.bird.trailStyle = style;
  }

  private showHint(id: HintId): void {
    // gợi ý "tap" chỉ là mở màn → nhường chỗ ngay cho gợi ý quan trọng hơn
    if (!this.hints || (this.hint && this.hint.id !== 'tap') || this.hints.seen(id)) return;
    this.hints.mark(id);
    this.hint = { id, t: 0 };
    this.slowT = HINTS[id].slowmo;
  }

  private checkHints(): void {
    if (!this.hints || (this.hint && this.hint.id !== 'tap')) return;
    const near = WORLD.W - 30;
    for (const o of this.obstacles) {
      if (o.kind === 'fakeout_gap' && o.isWarning) return this.showHint('fakeout');
      if (o.kind === 'decoy_bait' && o.x < near) return this.showHint('decoy');
    }
    for (const k of this.pickups) if (k.active && !k.isBait && k.x < near) return this.showHint('pickup');
  }

  private renderHint(c: CanvasRenderingContext2D): void {
    if (!this.hint) return;
    const h = HINTS[this.hint.id];
    const t = this.hint.t;
    const a = Math.min(1, t / 0.2, (2.6 - t) / 0.4);
    if (a <= 0) return;
    // nằm trên mặt đất: giữa ván không che gà, khe hay bẫy đang được nhắc tới
    const y = GROUND_Y + 40 + (1 - Math.min(1, t / 0.25)) * 10;
    c.save();
    c.globalAlpha = a;
    c.font = `900 15px ${FONT}`;
    const title = `${h.icon} ${h.text}`;
    c.font = `900 15px ${FONT}`;
    const w1 = c.measureText(title).width;
    c.font = `700 11px ${FONT}`;
    const w = Math.min(WORLD.W - 24, Math.max(w1, h.sub ? c.measureText(h.sub).width : 0) + 32);
    c.fillStyle = 'rgba(14,16,36,0.86)';
    c.beginPath();
    c.roundRect(WORLD.W / 2 - w / 2, y - 20, w, h.sub ? 46 : 32, 14);
    c.fill();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `900 15px ${FONT}`;
    c.fillStyle = '#ffd23f';
    c.fillText(title, WORLD.W / 2, y - 4, w - 16);
    if (h.sub) {
      c.font = `700 11px ${FONT}`;
      c.fillStyle = '#ffffff';
      c.fillText(h.sub, WORLD.W / 2, y + 14, w - 16);
    }
    c.restore();
  }

  // ───────────────────────── bóng ma ─────────────────────────

  /** Đường bay của ván vừa chơi (main lưu nếu là best Thử thách ngày). */
  get lastTrace(): GhostTrace {
    return { hz: TRACE_HZ, ys: this.trace, score: this.score };
  }

  setGhost(g: GhostTrace | null): void {
    this.ghost = g && g.ys.length > 1 ? g : null;
    this.ghostBird.skin = GHOST_SKIN;
    this.ghostBird.rim = false;
  }

  /** Bóng ma chỉ có nghĩa ở Thử thách ngày (thế giới giống hệt nhau theo thời gian). */
  private renderGhost(c: CanvasRenderingContext2D): void {
    const g = this.ghost;
    if (!g || this.mode !== 'daily' || (this.state !== 'playing' && this.state !== 'dying')) return;
    const f = this.runT * g.hz;
    const i = Math.floor(f);
    const n = g.ys.length;
    const gb = this.ghostBird;
    const ended = i >= n - 1;
    const endAge = ended ? this.runT - (n - 1) / g.hz : 0;
    if (endAge > 1.2) return;
    const y = ended ? g.ys[n - 1] : g.ys[i] + (g.ys[i + 1] - g.ys[i]) * (f - i);
    const vy = ended ? 0 : (g.ys[Math.min(n - 1, i + 1)] - g.ys[i]) * g.hz;
    gb.x = BIRD.X;
    gb.y = y;
    gb.rot = Math.max(-0.45, Math.min(1.2, vy / 600));
    c.save();
    c.globalAlpha = ended ? 0.4 * (1 - endAge / 1.2) : 0.4;
    gb.render(c, ended);
    c.globalAlpha = ended ? 1 - endAge / 1.2 : 0.85;
    c.font = `800 11px ${FONT}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    c.lineWidth = 3;
    c.strokeStyle = 'rgba(43,29,14,0.75)';
    const label = ended ? `👻 dừng ở ${g.score}` : `👻 ${g.score}`;
    c.strokeText(label, BIRD.X, y - 24);
    c.fillStyle = '#ffffff';
    c.fillText(label, BIRD.X, y - 24);
    c.restore();
  }

  // ───────────────────────── pause ─────────────────────────

  /** Tự gọi khi tab ẩn / chuyển app / mất focus, hoặc nút ⏸ / phím P. */
  pause(): void {
    if (this.state !== 'playing' || (this.paused && this.resumeT === 0)) return;
    this.paused = true;
    this.resumeT = 0;
    this.hooks.onPauseChange?.(true);
  }

  /** Tiếp tục sau đếm ngược ngắn — chim đứng yên trong lúc đếm, không rơi mất kiểm soát. */
  resume(): void {
    if (!this.paused || this.resumeT > 0) return;
    this.resumeT = RESUME_COUNTDOWN;
  }

  togglePause(): void {
    if (this.paused) this.resume();
    else this.pause();
  }

  private setState(s: GameState): void {
    this.state = s;
    this.stateTime = 0;
    this.hooks.onStateChange(s);
  }

  private flap(): void {
    this.bird.flap();
    this.sfx.flap();
    this.fx.flap(this.bird.x - 12, this.bird.y + 4);
  }

  // ───────────────────────── update ─────────────────────────

  update(dt: number): void {
    this.screen.update(dt);
    if (this.player) {
      this.time += dt; // cho nhãn nhấp nháy
      if (this.player.update(dt)) this.stopReplay(true);
      return; // thế giới thật đứng yên trong lúc xem lại
    }
    if (this.paused) {
      if (this.resumeT > 0 && (this.resumeT -= dt) <= 0) {
        this.paused = false;
        this.resumeT = 0;
        this.bird.vy = Math.min(this.bird.vy, 0); // không lao xuống ngay khi vừa tiếp tục
        this.hooks.onPauseChange?.(false);
        if (this.resumeFlap) {
          this.resumeFlap = false;
          if (this.state === 'playing') this.flap();
        }
      }
      return; // thế giới đứng yên hoàn toàn
    }
    // hit-stop: thế giới khựng lại ~0,07s đúng lúc va chạm (chớp + rung vẫn chạy → cú đâm "đanh")
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }
    // gợi ý lần đầu: làm chậm 50% trong chốc lát để kịp đọc
    if (this.slowT > 0 && this.state === 'playing') {
      this.slowT -= dt;
      dt *= 0.5;
    }
    if (this.hint && (this.hint.t += dt) > 2.6) this.hint = null;
    this.time += dt;
    this.stateTime += dt;
    this.warnPulse = Math.max(0, this.warnPulse - dt * 1.8);
    this.scorePop = Math.max(0, this.scorePop - dt * 5);
    this.nearFx = Math.max(0, this.nearFx - dt * 3.2);
    this.stageGlow = Math.max(0, this.stageGlow - dt * 1.4);
    this.milestoneT = Math.max(0, this.milestoneT - dt * 1.6);
    this.boostT = Math.max(0, this.boostT - dt / MOTION_FX.BOOST_TIME);
    this.updateWind(dt);
    this.invuln = Math.max(0, this.invuln - dt);
    if (this.toast && (this.toast.t += dt) > 2.2) this.toast = null;
    this.updateBeat(dt);
    this.tapCue.update(dt, this.state === 'ready' && !this.paused, this.bird.x, this.bird.y);

    const scrolling = this.state === 'ready' || this.state === 'playing';
    this.bg.update(dt, scrolling ? this.params.speed : 0);
    this.weather.update(dt, scrolling ? this.params.speed : 0);
    this.fx.update(dt);

    switch (this.state) {
      case 'ready':
        this.bird.idle(dt);
        break;
      case 'playing':
        this.updatePlaying(dt);
        break;
      case 'dying':
        this.updateDying(dt);
        break;
      case 'over':
        break;
    }
    if ((this.state === 'playing' || this.state === 'dying') && this.rec.tick(dt)) this.rec.push(this.snap());
  }

  /**
   * Vệt gió: số vệt / giây tăng theo tốc độ cuộn (từ ~185px/s, stage 3 trở đi gần như luôn có),
   * nên game "nóng lên" thấy được mà không cần chữ. Vẽ SAU nền, TRƯỚC ống → không che khe bay.
   */
  private updateWind(dt: number): void {
    const playing = this.state === 'playing' && !this.paused;
    const speed = this.params.speed;
    if (playing && !this.screen.isReduced) {
      const heat = Math.max(0, Math.min(1, (speed - 185) / 45));
      this.windAcc += dt * heat * 5;
      while (this.windAcc >= 1) {
        this.windAcc -= 1;
        this.spawnWind(0.16 + heat * 0.08);
      }
    }
    for (const w of this.wind) {
      if (!w.live) continue;
      w.x -= w.v * dt;
      if (w.x + w.len < 0) w.live = false;
    }
  }

  private spawnWind(alpha: number): void {
    const w = this.wind.find((l) => !l.live);
    if (!w) return;
    w.live = true;
    w.x = WORLD.W + Math.random() * 40;
    w.y = 30 + Math.random() * (GROUND_Y - 80);
    w.len = 28 + Math.random() * 46;
    w.v = this.params.speed * (2 + Math.random() * 0.8);
    w.a = alpha;
  }

  private renderWind(c: CanvasRenderingContext2D): void {
    c.strokeStyle = '#ffffff';
    c.lineWidth = 1.5;
    c.lineCap = 'round';
    c.beginPath();
    let any = false;
    for (const w of this.wind) {
      if (!w.live) continue;
      any = true;
      c.moveTo(w.x, w.y);
      c.lineTo(w.x + w.len, w.y);
    }
    if (!any) return;
    c.globalAlpha = 0.22;
    c.stroke(); // mọi vệt 1 lần vẽ
    c.globalAlpha = 1;
  }

  /** Viền sáng màu stage ở mép trên + mép dưới (khe bay luôn ở giữa → không bị che). */
  private renderStageGlow(c: CanvasRenderingContext2D): void {
    const a = this.params.stage.accent;
    const k = this.stageGlow * this.stageGlow;
    const H = 90;
    c.save();
    c.globalAlpha = 0.5 * k;
    const top = c.createLinearGradient(0, 0, 0, H);
    top.addColorStop(0, a);
    top.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = top;
    c.fillRect(0, 0, WORLD.W, H);
    const bot = c.createLinearGradient(0, GROUND_Y, 0, GROUND_Y - H);
    bot.addColorStop(0, a);
    bot.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = bot;
    c.fillRect(0, GROUND_Y - H, WORLD.W, H);
    c.restore();
  }

  /** Nhịp nền theo bpm của stage: pulse hình ảnh + beat âm thanh rất nhỏ. */
  private updateBeat(dt: number): void {
    const st = this.params.stage;
    const before = Math.floor(this.beatPhase);
    this.beatPhase += (dt * st.bpm) / 60;
    this.pulse = Math.max(0, this.pulse - dt * 5);
    if (Math.floor(this.beatPhase) !== before && this.state === 'playing') {
      this.pulse = 1;
      // nhạc nền đã có trống → chỉ dùng beat cũ khi tắt nhạc
      if (st.beatVolume > 0 && !this.sfx.musicAudible) this.sfx.beat(st.beatVolume);
    }
  }

  private updatePlaying(dt: number): void {
    this.checkHints();
    const b = this.bird;
    this.runT += dt;
    while (this.traceT <= this.runT && this.trace.length < TRACE_MAX) {
      this.trace.push(Math.round(b.y));
      this.traceT += 1 / TRACE_HZ;
    }
    const speed = this.params.speed;
    b.physics(dt);
    b.updateVisuals(dt, false);

    for (const o of this.obstacles) {
      o.update(dt, speed, b.x, this.onFakeoutWarn);
      // âm báo động: đúng 1 lần mỗi bẫy, lúc bước vào pha báo động (cùng lúc đầu ống bắt đầu rung)
      if (!o.telegraphed && o.alertK >= 0) {
        o.telegraphed = true;
        this.sfx.trapTelegraph();
      }
    }
    for (const k of this.pickups) k.update(dt, speed);
    // lọc tại chỗ (120 lần/giây) — không tạo mảng mới mỗi bước
    keepWhere(this.obstacles, isOnScreen);
    keepWhere(this.pickups, isLivePickup);
    this.spawnIfNeeded();

    // ghi điểm khi vượt qua ống
    for (const o of this.obstacles) {
      if (!o.scored && o.x + OW < b.x - b.hitR) {
        o.scored = true;
        if (o.kind === 'fakeout_gap' || o.kind === 'decoy_bait') this.trapsPassed++;
        this.addScore(1, true);
        this.sfx.score();
        this.fx.score(WORLD.W / 2, 92, this.params.stage.accent);
        this.checkNearMiss(o);
      }
    }

    // vật phẩm
    const reach = BIRD.RADIUS * BIRD.PICKUP_REACH + PICKUPS.RADIUS;
    for (const k of this.pickups) {
      if (!k.active) continue;
      if (Math.hypot(k.x - b.x, k.y - b.y) < reach) this.collect(k);
      else if (k.x + PICKUPS.RADIUS < b.x - BIRD.RADIUS) this.miss(k);
    }

    this.updateMood(dt);

    // va chạm
    const r = b.hitR;
    if (b.y - r <= 0) {
      if (BIRD.CEILING_KILLS) return this.hit('hit_ceiling', null);
      b.y = r;
      b.vy = Math.max(b.vy, 0);
    }
    if (b.y + BIRD.RADIUS * 0.85 >= GROUND_Y) return this.hit('fell_bottom', null);
    if (this.invuln > 0) return;
    for (const o of this.obstacles) {
      if (o.collides(b.x, b.y, r)) return this.hit(causeForObstacle(o.kind), o);
      // còn sống: ghi lại khoảng hở nhỏ nhất khi đang đi qua ống (để báo "sát nút" lúc vượt xong)
      if (!o.scored) {
        const cl = o.clearance(b.x, b.y, r);
        if (cl < o.minClear) {
          o.minClear = cl;
          this.nearDir = b.y < o.centerY ? -1 : 1;
        }
      }
    }
  }

  /**
   * Biểu cảm chim theo tình huống (chỉ hình vẽ):
   *  happy  — 0,55s sau khi ăn vật phẩm (trừ lúc đang nguy hiểm)
   *  scared — đang trong / sắp vào ống mà sát mép (< 10px hở), hoặc lao nhanh sát đất
   *  focus  — ống kế tiếp đã gần (≤ 70px) hoặc có bẫy đang báo động
   */
  /**
   * Chọn biểu cảm theo ưu tiên: panic > excited > happy > falling > focus > normal.
   * (flap / bonk là trạng thái tức thời do Bird tự vẽ: vừa vỗ cánh / vừa va chạm)
   */
  private updateMood(dt: number): void {
    const b = this.bird;
    const E = EXPRESSION;
    this.happyT = Math.max(0, this.happyT - dt);
    this.excitedT = Math.max(0, this.excitedT - dt);
    this.panicT = Math.max(0, this.panicT - dt);
    this.fallT = b.vy > E.FALL_VY ? this.fallT + dt : 0;
    let mood: BirdMood = 'normal';
    let trapAlert = false;
    for (const o of this.obstacles) {
      if (o.isWarning) trapAlert = true;
      if (o.x + OW < b.x - b.hitR) continue; // đã qua
      const ahead = o.x - (b.x + b.hitR);
      if (ahead > 70) continue;
      const margin = Math.min(b.y - o.topY, o.botY - b.y) - b.hitR;
      if (margin < E.PANIC_MARGIN) mood = 'panic';
      else if (mood === 'normal') mood = 'focus';
    }
    if (mood === 'normal' && trapAlert) mood = 'focus';
    if (b.vy > 420 && b.y > GROUND_Y - 90) mood = 'panic';
    if (this.panicT > 0) mood = 'panic';
    if (mood !== 'panic') {
      if (this.excitedT > 0) mood = 'excited';
      else if (this.happyT > 0) mood = 'happy';
      else if (this.fallT >= E.FALL_HOLD) mood = 'falling';
    }
    b.mood = mood;
  }

  /**
   * Thoát chết sát nút — gọi đúng lúc vừa vượt ống. Chỉ phản hồi (tia sáng, vệt gió, tiếng "vút", rung nhẹ),
   * không cộng điểm, không đổi luật. Ngưỡng theo loại ống; bẫy đổi khe (đã kích hoạt) có ngưỡng rộng hơn.
   */
  private checkNearMiss(o: Obstacle): void {
    const trap = o.kind === 'fakeout_gap' && o.fakePhase !== 'idle';
    const limit = trap ? FEEL.NEAR_MISS_TRAP_PX : o.kind === 'moving_vertical' ? FEEL.NEAR_MISS_MOVING_PX : FEEL.NEAR_MISS_PX;
    if (!(o.minClear < limit)) {
      this.nearStreak = 0;
      return;
    }
    this.nearMisses++;
    this.nearStreak++;
    if (this.time - this.lastNearT < FEEL.NEAR_MISS_COOLDOWN) return;
    this.lastNearT = this.time;
    const b = this.bird;
    const dir = this.nearDir; // -1: lướt sát mép trên, +1: sát mép dưới
    const edgeY = dir < 0 ? b.y - b.hitR : b.y + b.hitR;
    this.fx.nearMiss(b.x - 6, edgeY, dir, this.params.stage.accent);
    this.panicT = EXPRESSION.PANIC_AFTER_NEAR;
    this.fx.sweat(b.x - 8, b.y - BIRD.RADIUS);
    this.nearFx = 1;
    const label = trap ? 'LÁCH BẪY!' : this.nearStreak >= 2 ? `SÁT NÚT x${this.nearStreak}` : 'SÁT NÚT!';
    this.fx.text(b.x + 34, b.y + (dir < 0 ? 26 : -26), label, '#ffffff', 12, 0.65);
    this.sfx.nearMiss(this.nearStreak);
    this.hooks.haptic?.('nearMiss');
  }

  private updateDying(dt: number): void {
    const b = this.bird;
    this.runT += dt; // bóng ma vẫn bay tiếp khi mình đã thua
    if (this.groundT < 0) {
      b.physics(dt, DEATH_FALL_G);
      if (b.y + BIRD.RADIUS * 0.85 >= GROUND_Y) {
        b.y = GROUND_Y - BIRD.RADIUS * 0.85;
        b.vy = 0;
        this.groundT = 0;
        this.screen.play('groundThud');
        this.fx.dust(b.x, GROUND_Y);
        this.sfx.thud();
      }
    } else {
      this.groundT += dt;
    }
    b.updateVisuals(dt, true);

    if (this.groundT > DEATH_REST && this.pendingDeath) {
      this.sfx.gameOver();
      this.lastDeath = this.pendingDeath;
      this.hooks.onGameOver(this.pendingDeath);
      this.setState('over');
    }
  }

  private readonly onFakeoutWarn = (): void => {
    this.warnPulse = 1;
    this.screen.play('fakeoutWarn');
  };

  // ───────────────────────── điểm / vật phẩm ─────────────────────────

  /**
   * Điểm dùng để tính độ khó (stage, tốc độ, khe):
   *  - Thường: điểm thật (nhặt đồ → lên stage nhanh hơn, thưởng cho liều).
   *  - Thử thách ngày: số ống đã vượt → thế giới diễn ra Y HỆT nhau theo thời gian với mọi người.
   */
  private get diffScore(): number {
    if (this.diffBy !== 'pipes') return this.score;
    return this.passed + (this.mode === 'quest' && this.quest ? this.quest.diff : 0);
  }

  private addScore(n: number, pipe = false): void {
    const before = this.diffScore;
    this.score += n;
    if (pipe) this.passed++;
    this.scorePop = 1;
    if (this.target && !this.targetBeaten && this.score > this.target.score) this.onTargetBeaten();
    if (pipe && this.mode === 'quest' && this.quest) {
      const s = this.quest.stars.filter((n) => this.passed >= n).length;
      if (s > this.questStars) this.onQuestStar(s);
    }
    this.params = stageParams(this.diffScore);
    const stageUp = this.params.idx !== stageIndexFor(before);
    if (stageUp) this.onStageChanged();
    else if (Math.floor(this.score / 10) > Math.floor((this.score - n) / 10)) this.onMilestone();
  }

  /** Mốc mỗi 10 điểm (không trùng lúc lên stage): số điểm sáng màu stage + vòng loang quanh số, tiếng chuông nhỏ. */
  private onMilestone(): void {
    this.milestoneT = 1;
    this.boostT = 1;
    this.fx.ring(WORLD.W / 2, 78, this.params.stage.accent, 22, 64, 0.45, 3);
    this.sfx.milestone();
    for (let i = 0; i < 3; i++) if (!this.screen.isReduced) this.spawnWind(0.3);
  }

  private onQuestStar(n: number): void {
    this.questStars = n;
    const b = this.bird;
    // y thấp hơn toast stage (cao ~140–185) → không đè khi sao trùng lúc lên stage
    this.fx.text(WORLD.W / 2, 222, n === 3 ? '⭐⭐⭐ HOÀN HẢO!' : `⭐ ${n} SAO!`, '#ffd23f', n === 3 ? 19 : 17, 1.4);
    this.fx.burst(b.x, b.y, ['#ffd23f', '#ffffff', '#ffb347'], n === 3 ? 30 : 16);
    this.sfx.badge();
    this.hooks.haptic?.(n === 3 ? 'newBest' : 'star');
    this.hooks.onQuestStar?.(n);
  }

  private onTargetBeaten(): void {
    this.targetBeaten = true;
    const b = this.bird;
    this.fx.text(WORLD.W / 2, 170, `⚔️ VƯỢT MẶT ${this.target!.name}!`, '#7dffb0', 17, 1.6);
    this.fx.burst(b.x, b.y, ['#7dffb0', '#ffffff', '#ffd23f'], 22);
    this.sfx.badge();
    this.hooks.haptic?.('newBest');
    this.hooks.onBeatTarget?.();
  }

  /** Màu đỉnh trời của stage hiện tại — để tô phần màn hình thừa phía trên khung game. */
  get skyTop(): string {
    return this.params.stage.sky[0];
  }

  private onStageChanged(): void {
    this.boostT = 1;
    this.hooks.onStage?.(this.params.idx);
    this.bg.setStage(this.params.stage);
    this.sfx.stageUp();
    this.screen.play(this.params.idx === STAGES.length - 1 ? 'chaosStart' : 'stageUp');
    this.hooks.haptic?.('stageUp');
    this.showStageToast();
    // chuyển nhịp: viền sáng màu stage mới ở mép trên/dưới + một đợt gió lùa ngang
    this.stageGlow = 1;
    this.milestoneT = 1;
    if (!this.screen.isReduced) for (let i = 0; i < 7; i++) this.spawnWind(0.35);
  }

  private showStageToast(): void {
    const st = this.params.stage;
    this.toast = { title: st.label, sub: st.tagline, color: st.accent, t: 0 };
  }

  private collect(k: Pickup): void {
    k.collected = true;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.pickupsTaken++;
    this.lastPickupT = this.time;
    if (k.isBait) this.lastBaitT = this.time;
    this.lastGrabDetour = isDetour(this.safePoints(), k, PICKUPS.greed.detour);
    this.comboDetour = (this.combo > 1 && this.comboDetour) || this.lastGrabDetour;

    const c = PICKUPS.combo;
    const bonus = Math.min((this.combo - 1) * c.bonusPerStep, c.maxBonus);
    const pts = k.value + bonus;
    this.addScore(pts);

    const star = k.kind === 'combo_star';
    if (star) this.starsTaken++;
    const riskyGrab = k.placement === 'lip' || k.placement === 'trap' || k.isBait;
    if (star) this.sfx.star(this.combo);
    else if (riskyGrab) this.sfx.riskPickup(this.combo);
    else this.sfx.coin(this.combo);
    this.screen.play(star ? 'star' : 'coin');
    this.hooks.haptic?.(star ? 'star' : 'coin');
    const colors = star ? STAR_FX : COIN_FX;
    const b = this.bird;
    // tia CÓ HƯỚNG theo đà bay của chim (ngang theo tốc độ cuộn, dọc theo vy) — nhiều hơn khi combo cao
    const ang = Math.atan2(b.vy * 0.35, this.params.speed);
    const n = Math.min(10 + this.combo * 2, 18);
    this.fx.burstDir(k.x, k.y, ang, 1.1, colors, n, 280 + Math.min(this.combo, 5) * 20);
    this.fx.burst(k.x, k.y, colors, 6, 120); // vài hạt nhỏ tại chỗ cho "đặc" điểm ăn
    // vòng sóng: vật phẩm sát mép ống (rủi ro cao) hoặc từ combo x2
    const risky = k.placement === 'lip' || k.placement === 'trap';
    if (risky || this.combo >= 2 || k.isBait) this.excitedT = EXPRESSION.EXCITED_TIME;
    else this.happyT = EXPRESSION.HAPPY_TIME;
    if (risky || this.combo >= 2) this.fx.ring(k.x, k.y, star ? '#ff9be8' : '#ffd23f', 8, 26 + Math.min(this.combo, 5) * 3, 0.26);
    // chữ nổi gọn: "+3" bay nhanh, tắt sau ~0,55s; combo chỉ là nhãn ngắn "x3" bên cạnh
    this.fx.text(k.x, k.y - 20, `+${pts}`, star ? '#ff9be8' : '#ffd23f', risky ? 22 : 20, 0.55, 75);
    if (this.combo >= 2) this.fx.text(k.x + 30, k.y - 30, `x${this.combo}`, COMBO_COLORS[Math.min(this.combo, 5) - 2], 14, 0.55, 75);
  }

  private miss(k: Pickup): void {
    k.missed = true;
    if (k.isBait && !PICKUPS.combo.baitMissBreaksCombo) return;
    if (this.combo >= 2) {
      this.fx.text(this.bird.x + 30, this.bird.y - 30, 'mất combo', '#cfcfcf', 13);
      this.sfx.comboLost();
      // combo gom toàn đồ nằm sẵn trên đường bay → đứt combo không tính là "tham"
      if (this.comboDetour) this.lastComboLostT = this.time;
    }
    this.combo = 0;
  }

  // ───────────────────────── chết ─────────────────────────

  private hit(cause: DeathCause, o: Obstacle | null): void {
    const b = this.bird;
    if (this.dbg.god) {
      // bất tử: chỉ báo nguyên nhân rồi bay tiếp
      if (this.invuln > 0 && cause !== 'fell_bottom' && cause !== 'hit_ceiling') return;
      this.invuln = 0.5;
      this.screen.play('godHit');
      this.fx.text(b.x + 20, b.y - 34, `💀 ${cause}`, '#ff4d6d', 13);
      if (cause === 'fell_bottom') {
        b.y = GROUND_Y - BIRD.RADIUS;
        b.vy = PHYSICS.FLAP_VY;
      } else if (cause === 'hit_ceiling') {
        b.y = b.hitR + 1;
        b.vy = 0;
      }
      return;
    }
    this.die(cause, o);
  }

  private die(cause: DeathCause, o: Obstacle | null, forcedGreed?: GreedTag | null): void {
    const b = this.bird;
    // replay: chụp đúng khoảnh khắc va chạm (trước khi chim bị hất lên / ghim xuống đất)
    this.rec.push(this.snap());
    this.rec.markDeath();
    this.hitId = o?.id ?? null;
    const greed = forcedGreed !== undefined ? forcedGreed : this.greedTag(o);
    this.pendingDeath = {
      cause,
      greed,
      context: contextOf(cause, greed),
      obstacleKind: o?.kind ?? null,
      fakeoutVariant: o?.variant ?? null,
      score: this.score,
      stage: this.params.stage.id,
      combo: this.combo,
      maxCombo: this.maxCombo,
      pickups: this.pickupsTaken,
      stars: this.starsTaken,
      trapsPassed: this.trapsPassed,
      durationMs: Math.round(this.runT * 1000),
      pipes: this.passed,
      mode: this.mode,
      seed: this.runSeed,
      practice: this.practiceStart !== null || undefined,
      diffBy: this.diffBy,
      at: Date.now(),
    };
    this.sfx.hit();
    this.screen.play(cause);
    this.hooks.haptic?.(cause === 'hit_trap' ? 'trap' : 'hit');
    if (this.pendingDeath.greed) this.screen.play('greedy');
    b.bonk();
    this.impactFx(cause, o);
    if (this.pendingDeath.greed) this.fx.text(b.x + 24, b.y - 36, '🤑 THAM!', '#ffd23f', 18, 1.2);
    if (cause === 'fell_bottom') {
      b.y = GROUND_Y - BIRD.RADIUS * 0.85;
      b.vy = 0;
      this.groundT = 0;
    } else {
      b.vy = cause === 'hit_ceiling' ? 60 : -180;
    }
    if (cause === 'fell_bottom') this.fx.dust(b.x, GROUND_Y);
    this.hitStop = HIT_STOP; // khựng đúng khung va chạm: chớp + rung + tiếng đâm cùng một nhịp
    this.setState('dying');
  }

  /**
   * Va chạm: vòng sóng + mảnh vỡ màu ống tại ĐÚNG điểm chạm (điểm gần tâm chim nhất trên thân ống / mặt đất / trần),
   * mảnh bắn ngược về phía chim; lông vũ toé quanh chim. Chỉ hình ảnh.
   */
  private impactFx(cause: DeathCause, o: Obstacle | null): void {
    const b = this.bird;
    let px = b.x;
    let py = b.y;
    let colors: readonly string[] = IMPACT_GROUND;
    if (cause === 'fell_bottom') py = GROUND_Y;
    else if (cause === 'hit_ceiling') py = Math.max(0, b.y - b.hitR);
    else if (o) {
      px = Math.max(o.x, Math.min(b.x, o.x + OW));
      if (b.y > o.topY && b.y < o.botY) py = b.y - o.topY < o.botY - b.y ? o.topY : o.botY;
      colors = o.shardColors();
    }
    let nx = b.x - px;
    let ny = b.y - py;
    const len = Math.hypot(nx, ny);
    if (len < 0.5) {
      nx = -1; // chim đâm thẳng vào thành ống → mảnh bắn ngược về sau
      ny = 0;
    } else {
      nx /= len;
      ny /= len;
    }
    const lite = QUALITY.lite;
    this.fx.ring(px, py, '#ffffff', 4, MOTION_FX.IMPACT_RING, 0.3, 3.5);
    if (!lite) this.fx.ring(px, py, '#ffd23f', 2, MOTION_FX.IMPACT_RING * 0.6, 0.22, 2.5);
    this.fx.shards(px, py, Math.atan2(ny, nx), colors, lite ? 6 : MOTION_FX.IMPACT_SHARDS);
    this.fx.hit(b.x, b.y, lite ? 10 : 16);
  }

  /** Tâm các khe thật theo x tăng dần (đường bay an toàn). */
  private safePoints(): SafePoint[] {
    return this.obstacles.map((o) => ({ x: o.x + OW / 2, y: safeCenter(o) }));
  }

  /** Thua vì "tham ăn / mạo hiểm"? */
  private greedTag(o: Obstacle | null): GreedTag | null {
    const g = PICKUPS.greed;
    if (o?.kind === 'decoy_bait' && this.time - this.lastBaitT < g.window * 1.6) return 'took_bait';
    if (this.time - this.lastPickupT < g.window && this.lastGrabDetour) return 'after_grab';
    const b = this.bird;
    const pts = this.safePoints();
    const chasing = this.pickups.some(
      (k) => k.active && k.x >= b.x - 4 && Math.hypot(k.x - b.x, k.y - b.y) < g.radius && isChasing(pts, b, k, g.detour, g.lean),
    );
    if (chasing) return 'chasing';
    return this.time - this.lastComboLostT < g.streakWindow ? 'lost_streak' : null;
  }

  // ───────────────────────── spawn ─────────────────────────

  private spawnIfNeeded(): void {
    const last = this.obstacles[this.obstacles.length - 1];
    const p = this.params;
    if (last && last.x > WORLD.W - p.spacing) return;
    const x = last ? last.x + p.spacing : WORLD.W + 40;
    const res = this.spawner.next(x, p);
    this.obstacles.push(res.obstacle);
    this.pickups.push(...res.pickups);
  }

  // ───────────────────────── debug API ─────────────────────────

  debugJumpStage(idx: number): void {
    const st = STAGES[idx];
    if (!st) return;
    this.dbg.startScore = st.minScore;
    if (this.state !== 'playing') {
      this.reset();
      return;
    }
    this.score = this.passed = st.minScore;
    this.params = stageParams(this.diffScore);
    this.onStageChanged();
    this.debugClearAhead();
  }

  /** Xóa các ống phía trước để cấu hình debug mới có hiệu lực ngay. */
  debugClearAhead(): void {
    const cut = this.bird.x + 70;
    this.obstacles = this.obstacles.filter((o) => o.x <= cut);
    this.pickups = this.pickups.filter((k) => k.x <= cut);
    this.spawner.rebase(this.obstacles[this.obstacles.length - 1] ?? null, this.bird.y);
  }

  /** Bật/tắt giả lập prefers-reduced-motion. */
  debugToggleReduced(): boolean {
    this.screen.forceReduced = !this.screen.forceReduced;
    return this.screen.isReduced;
  }

  /**
   * Giết ngay với 1 trong 6 ngữ cảnh thua. Không truyền → lần lượt xoay vòng
   * hit_static → hit_moving → hit_trap → fell_bottom → hit_ceiling → greedy_fail.
   * Trả về ngữ cảnh đã dùng (null nếu không đang chơi).
   */
  debugKill(ctx?: DeathContext): DeathContext | null {
    if (this.state !== 'playing') return null;
    const c = ctx ?? DEATH_CONTEXTS[this.debugKillIdx++ % DEATH_CONTEXTS.length];
    const o = this.obstacles.find((ob) => ob.x + OW > this.bird.x) ?? null;
    if (c === 'greedy_fail') {
      const tags: GreedTag[] = ['after_grab', 'took_bait', 'chasing', 'lost_streak'];
      this.die('hit_static', null, tags[(Math.random() * tags.length) | 0]);
    } else if (c === 'fell_bottom' || c === 'hit_ceiling') {
      this.die(c, null, null);
    } else {
      const kind = c === 'hit_static' ? 'static' : c === 'hit_moving' ? 'moving_vertical' : o?.kind === 'decoy_bait' ? 'decoy_bait' : 'fakeout_gap';
      this.die(c, null, null);
      if (this.pendingDeath) {
        this.pendingDeath.obstacleKind = kind;
        this.pendingDeath.fakeoutVariant = kind === 'fakeout_gap' ? (o?.variant ?? 'jaw') : null;
      }
    }
    this.fx.text(this.bird.x + 20, this.bird.y - 60, `DEBUG: ${c}`, '#ffffff', 12, 1.4);
    return c;
  }

  // ───────────────────────── render ─────────────────────────

  /**
   * lead: thời gian (giây, < 1 bước vật lý) đã trôi qua kể từ bước vật lý cuối — main.ts truyền phần dư của bộ tích luỹ.
   * Ống / vật phẩm / đất / chim được vẽ bù đúng lượng đó → cuộn mượt ở mọi tần số màn hình (60 / 90 / 120 / 144 Hz).
   * Chỉ là vị trí VẼ; va chạm, điểm, replay vẫn dùng trạng thái vật lý thật.
   */
  render(lead = 0): void {
    const c = this.ctx;
    c.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (this.player) {
      this.renderReplay(c, this.player);
      return;
    }

    QUALITY.lite = this.screen.lite;
    this.bird.rim = !QUALITY.lite;
    c.save();
    this.screen.applyShake(c);
    this.bg.renderBack(c, this.time, this.pulse);
    this.renderClearFilter(c);
    this.renderWind(c); // sau nền, trước ống → không che khe
    const live = PHYSICS.RENDER_LEAD && this.state === 'playing' && !this.paused && this.hitStop <= 0;
    const t = live ? Math.min(Math.max(0, lead), PHYSICS.STEP) * (this.slowT > 0 ? 0.5 : 1) : 0;
    const dx = this.params.speed * t;
    if (dx > 0) {
      c.save();
      c.translate(-dx, 0);
    }
    for (const o of this.obstacles) o.render(c);
    for (const k of this.pickups) k.render(c);
    if (dx > 0) c.restore();
    this.bg.renderGround(c, dx);
    // chim: vẽ tại y + vy·t (vật lý thật không đổi; trả lại ngay sau khi vẽ)
    const b = this.bird;
    const realY = b.y;
    b.y += b.vy * t;
    if (!A11Y.clear) this.weather.render(c); // tương phản cao: bỏ hạt rơi cho đỡ rối mắt

    if (this.state === 'playing') this.renderTrapCue(c);
    this.renderGhost(c);
    this.bird.renderTrail(c, this.state === 'playing' ? this.params.speed : 0);
    if (this.state === 'playing') {
      const s = Math.max(this.boostT, this.combo >= MOTION_FX.BOOST_COMBO ? 0.6 : 0);
      if (s > 0) this.bird.renderAfterimages(c, this.params.speed, s, QUALITY.lite || this.screen.isReduced ? 2 : MOTION_FX.AFTERIMAGES);
    }
    if (this.nearFx > 0 && this.state === 'playing') this.renderNearStreak(c);
    this.fx.render(c);
    if (this.invuln > 0 && Math.floor(this.time * 20) % 2 === 0) c.globalAlpha = 0.4;
    this.bird.render(c, this.state === 'dying' || this.state === 'over');
    c.globalAlpha = 1;
    b.y = realY;

    if (this.dbg.hitbox) this.renderHitboxes(c);
    c.restore();

    this.renderVignette(c);
    if (this.stageGlow > 0.01) this.renderStageGlow(c);
    this.renderHud(c);
    // tạm dừng / đếm ngược: ẩn gợi ý (khỏi đè chữ TẠM DỪNG / số đếm); đồng hồ gợi ý cũng đứng → chơi tiếp hiện nốt
    if (this.state === 'playing' && !this.paused) this.renderHint(c);
    if (!this.paused) this.tapCue.render(c, this.screen.isReduced, this.state !== 'ready');
    if (this.dbg.info) this.renderDebugInfo(c);

    if (this.paused) this.renderPause(c);
    this.screen.renderOverlay(c);
  }

  /**
   * Cảnh báo bẫy NGAY CẠNH NHÂN VẬT (mắt người chơi luôn nhìn chim, không nhìn ống phía xa):
   *  - tia đứt nét đỏ / trắng nhấp nháy từ mỏ chim tới khe ĐÍCH của bẫy (cùng thông tin với vạch đứt trên ống)
   *  - bong bóng "!" nhỏ trên đầu chim
   * Chỉ trong pha cảnh báo (trước khi khe dịch), không thêm thông tin mới → không đổi độ khó.
   */
  private renderTrapCue(c: CanvasRenderingContext2D): void {
    let o: Obstacle | null = null;
    for (const ob of this.obstacles) if (ob.isWarning && ob.x > this.bird.x) { o = ob; break; }
    if (!o) return;
    const b = this.bird;
    const blink = Math.floor(o.warnT * 16) % 2 === 0;
    const ty = (o.toTop + o.toBot) / 2;
    const x0 = b.x + 26;
    const x1 = Math.min(o.x - 8, WORLD.W - 30);
    c.save();
    if (x1 > x0 + 20) {
      c.globalAlpha = 0.8;
      c.strokeStyle = blink ? '#ffffff' : '#ff4d6d';
      c.lineWidth = 2.5;
      c.lineCap = 'round';
      c.setLineDash([5, 7]);
      c.lineDashOffset = -o.warnT * 60; // nét đứt chạy về phía khe đích
      c.beginPath();
      c.moveTo(x0, b.y);
      c.lineTo(x1, ty);
      c.stroke();
      c.setLineDash([]);
      // đầu mũi tên tại khe đích
      const a = Math.atan2(ty - b.y, x1 - x0);
      c.fillStyle = c.strokeStyle;
      c.beginPath();
      c.moveTo(x1 + Math.cos(a) * 4, ty + Math.sin(a) * 4);
      c.lineTo(x1 + Math.cos(a + 2.5) * 9, ty + Math.sin(a + 2.5) * 9);
      c.lineTo(x1 + Math.cos(a - 2.5) * 9, ty + Math.sin(a - 2.5) * 9);
      c.closePath();
      c.fill();
    }
    // bong bóng "!" trên đầu chim
    const by = b.y - BIRD.RADIUS - 18;
    const s = 1 + Math.sin(o.warnT * 30) * 0.1;
    c.globalAlpha = 1;
    c.translate(b.x + 4, by);
    c.scale(s, s);
    c.fillStyle = blink ? '#ffffff' : '#ff4d6d';
    c.strokeStyle = '#2b1d0e';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, 9, 0, Math.PI * 2);
    c.moveTo(-3, 7);
    c.lineTo(-6, 13);
    c.lineTo(2, 8.5);
    c.fill();
    c.stroke();
    c.fillStyle = blink ? '#ff4d6d' : '#ffffff';
    c.font = `900 13px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('!', 0, 1);
    c.restore();
  }

  /** Vệt gió mảnh sau lưng chim sau pha sát nút (~0,3s). Giảm chuyển động: chỉ còn 1 vệt mờ. */
  private renderNearStreak(c: CanvasRenderingContext2D): void {
    const b = this.bird;
    const k = this.nearFx;
    const lines = this.screen.isReduced ? 1 : 3;
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = '#ffffff';
    for (let i = 0; i < lines; i++) {
      const off = (i - (lines - 1) / 2) * 7 + this.nearDir * 4;
      const len = (34 - Math.abs(i - 1) * 10) * (0.5 + k * 0.5);
      const x0 = b.x - 18 - (1 - k) * 22;
      c.globalAlpha = 0.55 * k * (i === 1 || lines === 1 ? 1 : 0.6);
      c.lineWidth = i === 1 || lines === 1 ? 2 : 1.4;
      c.beginPath();
      c.moveTo(x0, b.y + off);
      c.lineTo(x0 - len, b.y + off);
      c.stroke();
    }
    c.restore();
  }

  /** Tương phản cao: nền nhạt màu → ống / vật phẩm / chim nổi bật */
  private renderClearFilter(c: CanvasRenderingContext2D): void {
    if (!A11Y.clear) return;
    c.save();
    c.globalCompositeOperation = 'saturation';
    c.globalAlpha = 0.7;
    c.fillStyle = '#808080';
    c.fillRect(0, 0, WORLD.W, WORLD.H);
    c.restore();
  }

  // ───────────────────────── Phase 12: replay ─────────────────────────

  /**
   * Khung replay. Khung cũ bị đẩy ra khỏi bộ đệm được TÁI SỬ DỤNG (rec.recycle): chép giá trị vào object có sẵn
   * → ghi 60 khung / giây trong lúc chơi mà gần như không tạo rác cho GC (trước đây ~65 KB/s).
   */
  private snap(): ReplayFrame {
    const f = this.rec.recycle();
    if (!f) {
      return {
        bird: this.bird.clone(),
        obstacles: this.obstacles.map((o) => o.clone()),
        pickups: this.pickups.filter((k) => !k.collected).map((k) => k.clone()),
        bg: this.bg.snapshot(),
        score: this.score,
        speed: this.params.speed,
        time: this.time,
      };
    }
    this.bird.copyTo(f.bird);
    const op = (f.op ??= f.obstacles.slice());
    const os = f.obstacles;
    for (let i = 0; i < this.obstacles.length; i++) os[i] = this.obstacles[i].copyTo(op[i] ?? (op[i] = Object.create(Obstacle.prototype) as Obstacle));
    os.length = this.obstacles.length;
    const pp = (f.pp ??= f.pickups.slice());
    const ps = f.pickups;
    let n = 0;
    for (const k of this.pickups) {
      if (k.collected) continue;
      ps[n] = k.copyTo(pp[n] ?? (pp[n] = Object.create(Pickup.prototype) as Pickup));
      n++;
    }
    ps.length = n;
    this.bg.snapshot(f.bg);
    f.score = this.score;
    f.speed = this.params.speed;
    f.time = this.time;
    return f;
  }

  /** Có đủ khung để xem lại pha vừa thua không */
  get canReplay(): boolean {
    return this.state === 'over' && this.rec.ready && !this.player;
  }

  get replaying(): boolean {
    return this.player !== null;
  }

  /** 0..1 */
  get replayProgress(): number {
    return this.player?.progress ?? 0;
  }

  /** Thời lượng phát (giây thật) của replay hiện có */
  get replaySeconds(): number {
    return this.rec.ready ? this.rec.player().duration : 0;
  }

  /** Bắt đầu xem lại pha thua (từ đầu). out: vẽ thêm vào canvas khác (quay clip). */
  startReplay(out?: ReplayOutput): boolean {
    if (this.state !== 'over' || !this.rec.ready) return false;
    this.player = this.rec.player();
    this.replayOut = out ?? null;
    this.screen.clear();
    this.hooks.onReplay?.(true, false);
    return true;
  }

  stopReplay(finished = false): void {
    if (!this.player) return;
    this.player = null;
    this.replayOut = null;
    this.hooks.onReplay?.(false, finished);
  }

  private renderReplay(c: CanvasRenderingContext2D, p: ReplayPlayer<ReplayFrame>): void {
    const live = (this.liveBg = this.bg.snapshot(this.liveBg ?? undefined));
    this.drawReplayWorld(c, p);
    this.renderReplayHud(c, p);
    const out = this.replayOut;
    if (out) {
      out.ctx.setTransform(out.scale, 0, 0, out.scale, 0, 0);
      this.drawReplayWorld(out.ctx, p);
      if (p.slow) this.slowMoLabel(out.ctx, 112);
      out.overlay?.(out.ctx);
    }
    this.bg.restore(live);
  }

  private drawReplayWorld(c: CanvasRenderingContext2D, p: ReplayPlayer<ReplayFrame>): void {
    const f = p.frame;
    const sd = p.sinceDeath;
    this.bg.restore(f.bg);
    this.bg.renderBack(c, f.time, 0);
    this.renderClearFilter(c);
    for (const o of f.obstacles) o.render(c);
    if (this.hitId !== null && p.deathIdx >= 0 && sd > -REPLAY.SLOW_BEFORE) {
      const o = f.obstacles.find((ob) => ob.id === this.hitId);
      if (o) this.markObstacle(c, o, sd);
    }
    for (const k of f.pickups) k.render(c);
    this.bg.renderGround(c);
    f.bird.renderTrail(c, f.speed);
    const dead = p.deathIdx >= 0 && p.index >= p.deathIdx;
    f.bird.render(c, dead);
    if (sd >= 0) {
      const hit = p.frames[p.deathIdx].bird;
      const k = Math.min(1, sd / 0.6);
      c.save();
      c.globalAlpha = 1 - k;
      c.strokeStyle = '#ff2d55';
      c.lineWidth = 4;
      c.beginPath();
      c.arc(hit.x, hit.y, 16 + k * 46, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      const cause = this.lastDeath?.cause;
      if (cause) {
        c.save();
        c.globalAlpha = Math.min(1, sd / 0.15);
        const y = Math.max(40, Math.min(GROUND_Y - 30, hit.y - 46));
        this.text(c, '💥 ' + CAUSE_LABEL[cause].replace(/^\S+\s/, ''), Math.max(110, Math.min(WORLD.W - 110, hit.x + 40)), y, 15, '#ffffff');
        c.restore();
      }
    }
  }

  /** Viền đỏ nhấp nháy quanh cái ống đã "xử" mình */
  private markObstacle(c: CanvasRenderingContext2D, o: Obstacle, sd: number): void {
    const x = o.x - OBSTACLE.CAP_OVERHANG - 4;
    const w = OW + OBSTACLE.CAP_OVERHANG * 2 + 8;
    c.save();
    c.globalAlpha = sd >= 0 ? 1 : 0.55 + 0.45 * Math.sin(this.time * 18);
    c.strokeStyle = '#ff2d55';
    c.lineWidth = 3;
    c.setLineDash([7, 5]);
    c.strokeRect(x, -6, w, o.topY + 10);
    c.strokeRect(x, o.botY - 4, w, GROUND_Y - o.botY + 10);
    c.restore();
  }

  private slowMoLabel(c: CanvasRenderingContext2D, y: number): void {
    c.save();
    c.globalAlpha = 0.6 + 0.4 * Math.sin(this.time * 8);
    this.text(c, 'QUAY CHẬM', WORLD.W / 2, y, 14, '#ffd23f');
    c.restore();
  }

  private renderReplayHud(c: CanvasRenderingContext2D, p: ReplayPlayer<ReplayFrame>): void {
    const f = p.frame;
    // điểm của khung đang phát
    this.text(c, String(f.score), WORLD.W / 2, 58, 44, '#ffffff');
    // nhãn REPLAY
    c.save();
    c.fillStyle = 'rgba(10,8,30,0.6)';
    c.beginPath();
    c.roundRect(12, 14, 96, 26, 13);
    c.fill();
    c.fillStyle = Math.floor(this.time * 2) % 2 ? '#ff2d55' : 'rgba(255,45,85,0.35)';
    c.beginPath();
    c.arc(27, 27, 5, 0, Math.PI * 2);
    c.fill();
    c.font = `900 12px ${FONT}`;
    c.fillStyle = '#ffffff';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillText(this.replayOut ? 'ĐANG QUAY' : 'REPLAY', 38, 28);
    c.textAlign = 'right';
    c.fillStyle = 'rgba(10,8,30,0.6)';
    c.beginPath();
    c.roundRect(WORLD.W - 62, 14, 50, 26, 13);
    c.fill();
    c.fillStyle = p.slow ? '#ffd23f' : '#ffffff';
    c.fillText((p.slow ? REPLAY.SLOW_SPEED : REPLAY.SPEED) + '×', WORLD.W - 22, 28);
    c.restore();
    if (p.slow) this.slowMoLabel(c, 104);
    // thanh tiến độ + vạch va chạm (trên mặt đất)
    const bx = 24;
    const bw = WORLD.W - 48;
    const by = GROUND_Y + 12;
    c.save();
    c.fillStyle = 'rgba(10,8,30,0.55)';
    c.beginPath();
    c.roundRect(bx, by, bw, 8, 4);
    c.fill();
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.roundRect(bx, by, Math.max(8, bw * p.progress), 8, 4);
    c.fill();
    if (p.deathIdx >= 0 && p.last > 0) {
      c.fillStyle = '#ff2d55';
      c.fillRect(bx + (bw * p.deathIdx) / p.last - 1.5, by - 4, 3, 16);
    }
    c.restore();
  }

  private renderPause(c: CanvasRenderingContext2D): void {
    c.fillStyle = 'rgba(10,8,30,0.45)';
    c.fillRect(0, 0, WORLD.W, WORLD.H);
    if (this.resumeT > 0) {
      const n = Math.ceil((this.resumeT / RESUME_COUNTDOWN) * 3);
      const k = 1 + (((this.resumeT / RESUME_COUNTDOWN) * 3) % 1) * 0.35;
      c.save();
      c.translate(WORLD.W / 2, WORLD.H * 0.42);
      c.scale(k, k);
      this.text(c, String(n), 0, 0, 72, '#ffd23f');
      c.restore();
    } else {
      this.text(c, '⏸ TẠM DỪNG', WORLD.W / 2, WORLD.H * 0.4, 34, '#ffffff');
      this.text(c, this.tapCue.desktop ? 'Click / Space để tiếp tục' : 'Chạm màn hình để tiếp tục', WORLD.W / 2, WORLD.H * 0.4 + 40, 15, '#ffd23f');
    }
  }

  private renderVignette(c: CanvasRenderingContext2D): void {
    const late = this.params.idx >= 2 && this.state === 'playing';
    const a = (late ? 0.08 + this.pulse * (this.params.idx === 3 ? 0.12 : 0.06) : 0) + this.warnPulse * 0.35;
    if (a <= 0.01) return;
    // gradient tạo 1 lần (đỉnh alpha = 1), độ đậm điều khiển bằng globalAlpha → không dựng gradient + chuỗi màu mỗi khung
    let g = this.vignetteGrad;
    if (!g) {
      g = this.vignetteGrad = c.createRadialGradient(WORLD.W / 2, WORLD.H / 2, WORLD.H * 0.3, WORLD.W / 2, WORLD.H / 2, WORLD.H * 0.62);
      g.addColorStop(0, 'rgba(255,40,80,0)');
      g.addColorStop(1, 'rgba(255,40,80,1)');
    }
    c.globalAlpha = Math.min(1, a);
    c.fillStyle = g;
    c.fillRect(0, 0, WORLD.W, WORLD.H);
    c.globalAlpha = 1;
  }

  /** Phase 16: "★★☆ · 3 ống nữa" dưới chip stage */
  private renderQuestChip(c: CanvasRenderingContext2D): void {
    const q = this.quest!;
    const n = this.questStars;
    const next = q.stars[n];
    const label = `${'★'.repeat(n)}${'☆'.repeat(3 - n)}  ${next === undefined ? 'Đủ 3 sao!' : `còn ${next - this.passed} ống`}`;
    c.font = `800 10px ${FONT}`;
    const w = c.measureText(label).width + 18;
    c.fillStyle = n === 3 ? 'rgba(170,120,0,0.8)' : 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.roundRect(HUD_CHIP_X, 40, w, 19, 9.5);
    c.fill();
    c.fillStyle = '#ffe58a';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(label, HUD_CHIP_X + 9, 50);
  }

  /** "⚔️ còn 3" dưới chip stage (ngắn để không đè số điểm ở giữa); xanh khi đã vượt */
  private renderTargetChip(c: CanvasRenderingContext2D): void {
    const t = this.target!;
    const done = this.targetBeaten;
    const label = done ? '✓ Đã vượt' : `⚔️ còn ${t.score + 1 - this.score}`;
    c.font = `800 10px ${FONT}`;
    const w = c.measureText(label).width + 18;
    c.fillStyle = done ? 'rgba(30,140,80,0.75)' : 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.roundRect(HUD_CHIP_X, 40, w, 19, 9.5);
    c.fill();
    c.fillStyle = done ? '#eafff1' : '#ffd6e0';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillText(label, HUD_CHIP_X + 9, 50);
  }

  private renderHud(c: CanvasRenderingContext2D): void {
    if (this.state === 'ready') return;

    if (this.state !== 'over') {
      const s = 1 + this.scorePop * 0.25 + this.milestoneT * 0.12;
      c.save();
      c.translate(WORLD.W / 2, 78);
      c.scale(s, s);
      // mốc điểm / lên stage: số điểm mang màu stage trong ~0,6s rồi về trắng
      this.text(c, String(this.score), 0, 0, 56, this.milestoneT > 0.35 ? this.params.stage.accent : '#ffffff');
      c.restore();
      if (this.combo >= 2) this.text(c, `🔥 COMBO x${this.combo}`, WORLD.W / 2, 116, 14, '#ffd23f');
    }

    // chip stage, chấm nháy theo nhịp
    if (this.state === 'playing') {
      const st = this.params.stage;
      c.font = `800 11px ${FONT}`;
      const label = this.practiceStart !== null ? `🐢 ${st.label}` : this.mode === 'daily' ? `📅 ${st.label}` : this.mode === 'challenge' ? `⚔️ ${st.label}` : this.mode === 'quest' ? `🗺️ ${st.label}` : st.label;
      const w = c.measureText(label).width + 30;
      // chim bay sát trần (x = 96 nằm ngay dưới chip) → chip mờ dần, không che chim đúng lúc nguy hiểm nhất
      const chipBottom = this.target || (this.mode === 'quest' && this.quest) ? 59 : 36;
      const near = Math.min(1, Math.max(0, (chipBottom + 18 - (this.bird.y - BIRD.RADIUS)) / 24));
      c.save();
      c.globalAlpha = 1 - HUD_NEAR_FADE * near;
      c.fillStyle = 'rgba(0,0,0,0.35)';
      c.beginPath();
      c.roundRect(HUD_CHIP_X, 14, w, 22, 11);
      c.fill();
      c.fillStyle = st.accent;
      c.beginPath();
      c.arc(HUD_CHIP_X + 12, 25, 3.5 + this.pulse * 1.5, 0, Math.PI * 2);
      c.fill();
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillText(label, HUD_CHIP_X + 21, 25.5);
      if (this.target) this.renderTargetChip(c);
      else if (this.mode === 'quest' && this.quest) this.renderQuestChip(c);
      c.restore();
    }

    // toast stage mới — nhỏ, ở trên cao, không chặn gì
    if (this.toast) {
      const { t, title, sub, color } = this.toast;
      const inK = Math.min(1, t / 0.3);
      const out = t > 1.8 ? (t - 1.8) / 0.4 : 0;
      // nằm sát dưới điểm số, nửa trong suốt → không che đường bay
      const y = 150 - (1 - (1 - Math.pow(1 - inK, 3))) * 24 - out * 16;
      c.save();
      c.globalAlpha = Math.max(0, Math.min(inK, 1 - out));
      c.font = `900 14px ${FONT}`;
      const w = Math.max(c.measureText(title).width, 130) + 28;
      c.fillStyle = 'rgba(20,12,40,0.5)';
      c.beginPath();
      c.roundRect(WORLD.W / 2 - w / 2, y - 18, w, 37, 12);
      c.fill();
      c.strokeStyle = color;
      c.lineWidth = 1.5;
      c.stroke();
      this.text(c, title, WORLD.W / 2, y - 5, 14, color);
      c.font = `700 10px ${FONT}`;
      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.textAlign = 'center';
      c.fillText(sub, WORLD.W / 2, y + 10);
      c.restore();
    }
  }

  private renderHitboxes(c: CanvasRenderingContext2D): void {
    c.lineWidth = 1;
    c.strokeStyle = '#ff00ff';
    c.beginPath();
    c.arc(this.bird.x, this.bird.y, this.bird.hitR, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,0,0.7)';
    c.beginPath();
    c.arc(this.bird.x, this.bird.y, BIRD.RADIUS * BIRD.PICKUP_REACH + PICKUPS.RADIUS, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#ff00ff';
    for (const o of this.obstacles) {
      c.strokeRect(o.x, 0, OW, o.topY);
      c.strokeRect(o.x, o.botY, OW, GROUND_Y - o.botY);
      c.fillStyle = '#ff00ff';
      c.font = `700 9px ${FONT}`;
      c.textAlign = 'center';
      c.fillText(o.variant ?? o.kind, o.x + OW / 2, GROUND_Y - 6);
    }
  }

  /** Bảng thông số debug — vẽ trong vùng đất để không che đường bay. */
  private renderDebugInfo(c: CanvasRenderingContext2D): void {
    const p = this.params;
    const d = this.dbg;
    const lines = [
      `S${p.idx + 1} ${p.stage.id} · spd ${p.speed.toFixed(0)} · gap ${p.gap.toFixed(0)} · spc ${p.spacing.toFixed(0)}`,
      `force ${d.forceKind ?? 'auto'}${d.forceVariant ? '/' + d.forceVariant : ''} · đồ ${d.forcePickups ? 'ON' : 'off'} · god ${d.god ? 'ON' : 'off'} · x${d.timeScale}`,
      `combo ${this.combo} (max ${this.maxCombo}) · safety ${this.spawner.constrained}/${this.spawner.fallbacks}`,
      this.screen.debugInfo + ` · hạt ${this.fx.active}`,
      this.perfLine,
      `last: ${this.lastDeath ? this.lastDeath.cause + (this.lastDeath.greed ? ' +' + this.lastDeath.greed : '') : '—'}`,
    ];
    // bảng debug mở thì che vùng đất → chuyển info lên trên
    const y0 = d.panel ? 52 : GROUND_Y + 8;
    c.fillStyle = 'rgba(0,0,0,0.6)';
    c.fillRect(0, y0, WORLD.W, lines.length * 13 + 8);
    c.font = `600 10px ui-monospace, Consolas, monospace`;
    c.fillStyle = '#9fffb0';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    lines.forEach((l, i) => c.fillText(l, 6, y0 + 4 + i * 13));
  }

  private text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fill: string): void {
    c.font = `900 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.lineWidth = size * 0.16;
    c.strokeStyle = '#2b1d0e';
    c.strokeText(s, x, y);
    c.fillStyle = fill;
    c.fillText(s, x, y);
  }
}
