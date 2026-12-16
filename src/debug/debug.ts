import { FAKEOUT_VARIANTS, OBSTACLE_KINDS, STAGES, type FakeoutVariant, type ObstacleKind } from '../config/balance';
import { DEATH_CONTEXTS, type DeathContext } from '../game/death';

/**
 * Chế độ debug/test nhẹ.
 *  - Bật: luôn bật khi `npm run dev`. Bản phát hành (`npm run build`) KHÔNG có debug — `?debug=1` bị bỏ qua.
 *    Cần test trên máy thật: `npm run build:debug` (ra thư mục dist-debug, không bao giờ được deploy) rồi thêm `?debug=1`.
 *  - Query: ?stage=1..4 | ?score=N | ?force=fakeout_gap | ?variant=jaw | ?pickups=1 | ?god=1 | ?seed=42 | ?slow=0.5 | ?panel=1
 *           ?rm=1 (giả lập prefers-reduced-motion, phím R)
 *           ?day=2026-12-10 (giả lập "hôm nay" cho Thử thách ngày) | ?hints=1 (xem lại gợi ý lần đầu)
 *           ?die=hit_trap (phím K luôn chết kiểu này) | ?share=copy (ép fallback clipboard) | ?count=1 (ván debug vẫn lưu thống kê)
 *  - Phím (desktop) và bảng 🐞 (mobile): xem installDebugUI.
 */
export interface DebugState {
  enabled: boolean;
  panel: boolean;
  info: boolean;
  hitbox: boolean;
  god: boolean;
  forceKind: ObstacleKind | null;
  forceVariant: FakeoutVariant | null;
  forcePickups: boolean;
  timeScale: number;
  startScore: number;
  seed: number | null;
  /** K / 💀 chết theo kiểu này; null = xoay vòng 6 kiểu */
  killAs: DeathContext | null;
  /** Bỏ qua navigator.share để test fallback copy */
  shareFallback: boolean;
  /** Ván debug (nhảy stage / god) vẫn được ghi thống kê / huy hiệu */
  countRuns: boolean;
  /** Giả lập prefers-reduced-motion (?rm=1 / phím R) */
  reducedMotion: boolean;
}

/** Những gì debug UI cần từ Game (tránh phụ thuộc vòng). */
export interface DebugControls {
  readonly state: string;
  debugJumpStage(idx: number): void;
  debugClearAhead(): void;
  debugKill(ctx?: DeathContext): DeathContext | null;
  debugToggleReduced(): boolean;
}

/** Hằng lúc build: bản phát hành = false → mọi nhánh debug thành code chết, người chơi không thể bật. */
export const DEBUG_ALLOWED: boolean = import.meta.env.DEV || import.meta.env.MODE === 'debug';

export function createDebugState(): DebugState {
  const q = new URLSearchParams(location.search);
  const enabled = DEBUG_ALLOWED && (import.meta.env.DEV || q.has('debug'));
  const s: DebugState = {
    enabled,
    panel: false,
    info: false,
    hitbox: false,
    god: false,
    forceKind: null,
    forceVariant: null,
    forcePickups: false,
    timeScale: 1,
    startScore: 0,
    seed: null,
    killAs: null,
    shareFallback: false,
    countRuns: false,
    reducedMotion: false,
  };
  if (!enabled) return s;

  const num = (k: string) => (q.has(k) && Number.isFinite(Number(q.get(k))) ? Number(q.get(k)) : null);
  const stage = q.get('stage');
  if (stage) {
    const idx = Number.isFinite(Number(stage)) ? Number(stage) - 1 : STAGES.findIndex((st) => st.id === stage);
    if (STAGES[idx]) s.startScore = STAGES[idx].minScore;
  }
  s.startScore = num('score') ?? s.startScore;
  const force = q.get('force') as ObstacleKind | null;
  if (force && OBSTACLE_KINDS.includes(force)) s.forceKind = force;
  const variant = q.get('variant') as FakeoutVariant | null;
  if (variant && FAKEOUT_VARIANTS.includes(variant)) {
    s.forceVariant = variant;
    s.forceKind ??= 'fakeout_gap';
  }
  s.forcePickups = q.get('pickups') === '1';
  s.god = q.get('god') === '1';
  s.seed = num('seed');
  s.timeScale = num('slow') ?? 1;
  s.panel = q.get('panel') === '1';
  const die = q.get('die') as DeathContext | null;
  if (die && DEATH_CONTEXTS.includes(die)) s.killAs = die;
  s.shareFallback = q.get('share') === 'copy';
  s.countRuns = q.get('count') === '1';
  s.reducedMotion = q.get('rm') === '1';
  s.info = q.has('debug') || s.panel;
  return s;
}

const cycle = <T>(list: readonly T[], cur: T | null): T | null => {
  const i = cur === null ? -1 : list.indexOf(cur);
  return i + 1 >= list.length ? null : list[i + 1];
};

const SHORT: Record<ObstacleKind, string> = {
  static: 'static',
  moving_vertical: 'moving',
  fakeout_gap: 'fakeout',
  decoy_bait: 'decoy',
};

export function installDebugUI(app: HTMLElement, game: DebugControls, s: DebugState, notify: (msg: string) => void = () => {}): void {
  if (!s.enabled) return;

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'icon-btn debug-toggle';
  toggleBtn.textContent = '🐞';
  toggleBtn.setAttribute('aria-label', 'Bảng debug');

  const panel = document.createElement('div');
  panel.className = 'debug-panel';
  panel.innerHTML = `
    <div class="row">
      ${STAGES.map((st, i) => `<button data-a="stage" data-i="${i}" title="${st.label}">S${i + 1}</button>`).join('')}
      <button data-a="kind"></button>
      <button data-a="variant"></button>
    </div>
    <div class="row">
      <button data-a="pickups"></button>
      <button data-a="god"></button>
      <button data-a="hitbox"></button>
      <button data-a="slow"></button>
      <button data-a="info"></button>
      <button data-a="kill">💀</button>
    </div>`;
  app.append(toggleBtn, panel);

  const btn = (a: string) => panel.querySelector<HTMLButtonElement>(`[data-a="${a}"]`)!;
  const on = (b: boolean) => (b ? 'on' : '');

  function render(): void {
    panel.hidden = !s.panel;
    toggleBtn.classList.toggle('on', s.panel);
    btn('kind').textContent = `F: ${s.forceKind ? SHORT[s.forceKind] : 'auto'}`;
    btn('variant').textContent = `V: ${s.forceVariant ?? 'auto'}`;
    btn('pickups').textContent = '🪙 đồ';
    btn('pickups').className = on(s.forcePickups);
    btn('god').textContent = '🛡 god';
    btn('god').className = on(s.god);
    btn('hitbox').textContent = '⬚ box';
    btn('hitbox').className = on(s.hitbox);
    btn('slow').textContent = '🐢 x0.4';
    btn('slow').className = on(s.timeScale < 1);
    btn('info').textContent = 'ℹ info';
    btn('info').className = on(s.info);
  }

  function act(a: string, i = 0): void {
    switch (a) {
      case 'stage':
        game.debugJumpStage(i);
        break;
      case 'kind':
        s.forceKind = cycle(OBSTACLE_KINDS, s.forceKind);
        if (s.forceKind !== 'fakeout_gap') s.forceVariant = null;
        game.debugClearAhead();
        break;
      case 'variant':
        s.forceVariant = cycle(FAKEOUT_VARIANTS, s.forceVariant);
        if (s.forceVariant) s.forceKind = 'fakeout_gap';
        game.debugClearAhead();
        break;
      case 'pickups':
        s.forcePickups = !s.forcePickups;
        game.debugClearAhead();
        break;
      case 'god':
        s.god = !s.god;
        break;
      case 'hitbox':
        s.hitbox = !s.hitbox;
        break;
      case 'slow':
        s.timeScale = s.timeScale < 1 ? 1 : 0.4;
        break;
      case 'info':
        s.info = !s.info;
        break;
      case 'kill': {
        const c = game.debugKill(s.killAs ?? undefined);
        if (c) notify(`💀 debug: ${c}`);
        break;
      }
      case 'reduced':
        s.reducedMotion = game.debugToggleReduced();
        notify(`🎞 reduced-motion: ${s.reducedMotion ? 'ON' : 'off'}`);
        break;
      case 'panel':
        s.panel = !s.panel;
        break;
    }
    render();
  }

  toggleBtn.addEventListener('click', () => act('panel'));
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
    if (b) act(b.dataset.a!, Number(b.dataset.i ?? 0));
  });

  const KEYS: Record<string, () => void> = {
    Digit1: () => act('stage', 0),
    Digit2: () => act('stage', 1),
    Digit3: () => act('stage', 2),
    Digit4: () => act('stage', 3),
    KeyF: () => act('kind'),
    KeyV: () => act('variant'),
    KeyC: () => act('pickups'),
    KeyG: () => act('god'),
    KeyH: () => act('hitbox'),
    KeyT: () => act('slow'),
    KeyI: () => act('info'),
    KeyK: () => act('kill'),
    KeyR: () => act('reduced'),
    Backquote: () => act('panel'),
  };
  window.addEventListener('keydown', (e) => {
    if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+R… là của trình duyệt
    const fn = KEYS[e.code];
    if (fn && !e.repeat) {
      e.preventDefault();
      fn();
    }
  });

  if (s.reducedMotion) game.debugToggleReduced();
  render();
}
