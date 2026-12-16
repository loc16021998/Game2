import './styles.css';
import { installContainerUnits } from './compat';
import { Game, RETRY_LOCK, type GameState } from './game/Game';
import { STORAGE_KEYS, WORLD } from './game/config';
import { PHYSICS, STAGES } from './config/balance';
import { CAUSE_LABEL, CONTEXT_LABEL, DEATH_CONTEXTS, GREED_LABEL, type DeathRecord } from './game/death';
import { ACHIEVEMENTS, RANKS, nextRank, rankFor } from './data/badges';
import { LINE_TAG } from './data/excuses';
import { SHARE } from './config/share';
import { Sfx } from './audio/Sfx';
import { generateRoast, clearRecentLines, packRoast, recentLines, type Roast } from './ui/roasts';
import { VOICE_CHANCE, VOICE_PACKS, type VoicePack } from './data/voicePacks';
import { CHAPTERS, LINE_INDEX, RARE_CHANCE, RARE_TAG, TOTAL_LINES, albumText, lineId } from './data/album';
import { ALBUM_KEY, chapterProgress, collectLine, isFav, loadAlbum, rarePool, saveAlbum, toggleFav, totalSeen, type AlbumState } from './meta/album';
import { VOICE_KEY, activePacks, isPackUnlocked, loadVoice, nextPack, recordFullDay, saveVoice, togglePack } from './meta/voice';
import { loadStats, recordRun, resetStats, topRank, type PlayerStats, type RunResult } from './meta/stats';
import { canShareFile, copyText, downloadBlob, shareFile, shareText, buildShareText, type ShareResult } from './share/share';
import { CODE_LONG, BackupError, backupToCode, createBackup, parseBackup, restoreBackup, summarize, type BackupFile } from './meta/backup';
import { dropScenery, warmScenery } from './game/scenery';
import { dropTubes } from './game/obstacles/Obstacle';
import { canvasToBlob, renderResultCard } from './share/resultCard';
import { KEY_PREFIX, storage } from './utils/storage';
import { strList } from './utils/validate';
import { createDebugState, DEBUG_ALLOWED, installDebugUI } from './debug/debug';
import { registerServiceWorker } from './pwa/register';
import { InstallPrompt } from './pwa/install';
import { dailySeed, dateKey, dateLabel, liveStreak, loadDaily, recordDaily, setTodayOverride, type DailyResult } from './meta/daily';
import { equipSkin, equippedSkin, isSkinUnlocked, unlockedSkins } from './meta/skins';
import { SKINS, type Skin } from './data/skins';
import type { HintId } from './data/hints';
import { Bird } from './game/Bird';
import type { GameMode, HintStore } from './game/Game';
import { loadSettings, saveSettings, type MotionPref } from './meta/settings';
import { haptic, hapticsSupported, setHapticsEnabled } from './utils/haptics';
import { loadGhost, offerGhost } from './meta/ghost';
import { isIOS, isInAppBrowser, isStandalone } from './pwa/platform';
import { FEEDBACK_KINDS, FEEDBACK_MAX, buildFeedback, describeDevice, type FeedbackKind } from './meta/feedback';
import { leaderboardEnabled } from './config/leaderboard';
import { api, ApiError, type BoardResponse } from './online/api';
import { clearRename, flushRename, queueRename, alreadyConfirmed, flush, pendingCount, submitNow } from './online/outbox';
import { flushMetrics, privacySignal, setMetricsEnabled, track, trackRun, trackVisit } from './online/metrics';
import { PROFILE_KEY, cleanName, loadProfile, saveProfile } from './meta/profile';
import { loadHistory, recordHistory } from './meta/history';
import { skinById } from './data/skins';
import { PROGRESS_KEY, addXp, currentLevelInfo, forgetXpCache, xpForRun, type XpGain } from './meta/progress';
import { applyRun, doneCount, loadMissions, msUntilReset, rerollMission, slots, type MissionResult } from './meta/missions';
import { ALL_DONE_XP, TIER_LABEL, missionText } from './data/missions';
import type { LevelInfo } from './data/levels';
import { Music } from './audio/Music';
import { A11Y } from './game/a11y';
import { CLIP, clipExt, clipMime, drawClipCaption, startClip, type ClipRecording } from './share/clip';
import { FONT, GROUND_Y } from './game/config';
import { displayUrl } from './config/share';
import { TRAILS, itemId, type TrailDef } from './data/shop';
import { WALLET_KEY, buy, coinsForRun, currentTrail, earn, equipTrail, loadWallet, owns, ownsTrail, saveWallet, type WalletState } from './meta/wallet';
import { drawTrail } from './game/trails';
import { appendRun, entryOf, loadRunLog } from './meta/runlog';
import { RIVALS_MAX, loadRivals, removeRival, summarize as summarizeRivals, syncRival, toChallenge } from './meta/rivals';
import { TAUNT_KEY, TAUNT_MAX, TAUNT_SUGGESTIONS, cleanTaunt, loadTaunt, saveTaunt, tauntLength, tauntTurn, type TauntState } from './meta/taunt';
import { loadWeekly, markRecapShown, recapToShow, recaps, recordWeekRun, type Recap } from './meta/weekly';
import { WEEKLY_FILENAME, buildWeeklyText, fmtMinutes, renderWeeklyCard, vsLine } from './share/weeklyCard';
import { INSIGHTS, analyze, stageIndexOf, type TipAction } from './meta/insights';
import { activeEvent, eventOpen, setEventOverride, type ActiveEvent } from './meta/events';
import { BIRD } from './config/balance';
import { PRACTICE_SPEEDS, loadPractice, practiceLabel, savePractice } from './meta/practice';
import { CHALLENGE_LINES } from './data/excuses';
import { MAX_STARS, QUESTS, questById, questIndex, type QuestDef } from './data/campaign';
import { CAMPAIGN_KEY, isUnlocked, loadCampaign, nextQuest, recordQuest, saveCampaign, selectQuest, starText, starsFor, suggestQuest, totalStars, type QuestResult } from './meta/campaign';
import {
  CHALLENGE_KEY,
  acceptChallenge,
  activateChallenge,
  clearChallenge,
  encodeChallenge,
  loadChallenge,
  parseChallenge,
  recordChallenge,
  stripChallengeParams,
  type Challenge,
  type ChallengeOutcome,
} from './meta/challenge';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const app = $('app');
installContainerUnits(app); // máy cũ (iOS 15, WebView cũ): trước mọi phép đo khung
const canvas = $<HTMLCanvasElement>('game');
const btnMute = $<HTMLButtonElement>('btn-mute');
const btnBadges = $<HTMLButtonElement>('btn-badges');
const btnPause = $<HTMLButtonElement>('btn-pause');
const btnMode = $<HTMLButtonElement>('btn-mode');
const btnSettings = $<HTMLButtonElement>('btn-settings');
const sheetSettings = $('sheet-settings');
const btnLb = $<HTMLButtonElement>('btn-lb');
const sheetLb = $('sheet-lb');
const sheetMissions = $('sheet-missions');
const sheetBackup = $('sheet-backup');
const sheetPractice = $('sheet-practice');
const sheetQuest = $('sheet-quest');
const qEl = {
  btn: $<HTMLButtonElement>('btn-quest'),
  chip: $('quest-chip'),
  num: $('quest-num'),
  name: $('quest-name'),
  sub: $('quest-sub'),
  edit: $<HTMLButtonElement>('btn-quest-edit'),
  off: $<HTMLButtonElement>('btn-quest-off'),
  grid: $('quest-grid'),
  total: $('quest-total'),
};
const srLive = $('sr-live');
const pr = {
  btn: $<HTMLButtonElement>('btn-practice'),
  chip: $('practice-chip'),
  label: $('practice-label'),
  edit: $<HTMLButtonElement>('btn-practice-edit'),
  off: $<HTMLButtonElement>('btn-practice-off'),
  speed: $('practice-speed'),
  stage: $('practice-stage'),
  stageNote: $('practice-stage-note'),
  go: $<HTMLButtonElement>('practice-go'),
  stop: $<HTMLButtonElement>('practice-stop'),
};
const bk = {
  open: $<HTMLButtonElement>('set-backup'),
  code: $<HTMLTextAreaElement>('backup-code'),
  info: $('backup-info'),
  copy: $<HTMLButtonElement>('backup-copy'),
  file: $<HTMLButtonElement>('backup-file'),
  input: $<HTMLTextAreaElement>('restore-code'),
  fileInput: $<HTMLInputElement>('restore-file'),
  preview: $('restore-preview'),
  pick: $<HTMLButtonElement>('restore-pick'),
  go: $<HTMLButtonElement>('restore-go'),
};
const vsEl = {
  chip: $('vs-chip'),
  name: $('vs-name'),
  target: $('vs-target'),
  sub: $('vs-sub'),
  quit: $<HTMLButtonElement>('btn-vs-quit'),
  taunt: $('vs-taunt'),
};
const misEl = {
  readyProg: $<HTMLButtonElement>('ready-prog'),
  overProg: $<HTMLButtonElement>('over-prog'),
  lvCard: $('lv-card'),
  list: $('mission-list'),
  foot: $('mission-foot'),
  rewards: $('lv-rewards'),
  voiceNote: $('voice-note'),
  voicePacks: $('voice-packs'),
};
const lbEl = {
  tabs: $('lb-tabs'),
  body: $('lb-body'),
  form: $<HTMLFormElement>('lb-name-form'),
  name: $<HTMLInputElement>('lb-name'),
  note: $('lb-note'),
};
const set = {
  volume: $<HTMLInputElement>('set-volume'),
  volumeVal: $('set-volume-val'),
  music: $<HTMLInputElement>('set-music'),
  clear: $<HTMLButtonElement>('set-clear'),
  statsRow: $('set-stats-row'),
  stats: $<HTMLButtonElement>('set-stats'),
  statsNote: $('set-stats-note'),
  musicVal: $('set-music-val'),
  mute: $<HTMLButtonElement>('set-mute'),
  hapticsRow: $('set-haptics-row'),
  haptics: $<HTMLButtonElement>('set-haptics'),
  hapticsNote: $('set-haptics-note'),
  motion: $('set-motion'),
  motionNote: $('set-motion-note'),
  ghost: $<HTMLButtonElement>('set-ghost'),
  hints: $<HTMLButtonElement>('set-hints'),
  wipe: $<HTMLButtonElement>('set-wipe'),
  version: $('set-version'),
};
const pwaEl = {
  installBanner: $('install-banner'),
  installText: $('install-text'),
  btnInstall: $<HTMLButtonElement>('btn-install'),
  btnInstallClose: $<HTMLButtonElement>('btn-install-close'),
  installRow: $('install-row'),
  installRowText: $('install-row-text'),
  btnInstall2: $<HTMLButtonElement>('btn-install-2'),
  updateBanner: $('update-banner'),
  btnUpdate: $<HTMLButtonElement>('btn-update'),
  btnUpdateClose: $<HTMLButtonElement>('btn-update-close'),
};
const btnRetry = $<HTMLButtonElement>('btn-retry');
const btnReroll = $<HTMLButtonElement>('btn-reroll');
const btnShare = $<HTMLButtonElement>('btn-share');
const btnCard = $<HTMLButtonElement>('btn-card');
const btnCardShare = $<HTMLButtonElement>('btn-card-share');
const btnCardDl = $<HTMLButtonElement>('btn-card-dl');
const btnResetStats = $<HTMLButtonElement>('btn-reset-stats');
const screenReady = $('screen-ready');
const screenOver = $('screen-over');
const sheetBadges = $('sheet-badges');
const sheetCard = $('sheet-card');
const sheetClip = $('sheet-clip');
const sheetShop = $('sheet-shop');
const sheetAnalysis = $('sheet-analysis');
const anBody = $('an-body');
const btnAnalysis = $<HTMLButtonElement>('btn-analysis');
// Phase 17: Sổ tay cà khịa
const btnAlbum = $<HTMLButtonElement>('btn-album');
const btnFav = $<HTMLButtonElement>('btn-fav');
const roastNew = $<HTMLButtonElement>('roast-new');
const sheetAlbum = $('sheet-album');
const evEl = {
  chip: $<HTMLButtonElement>('event-chip'),
  icon: $('event-icon'),
  name: $('event-name'),
  sub: $('event-sub'),
  tab: $<HTMLButtonElement>('shop-tab-event'),
};
const shopEl = {
  pill: $<HTMLButtonElement>('btn-shop'),
  count: $('coin-count'),
  bal: $('shop-coins'),
  tabs: $('shop-tabs'),
  grid: $('shop-grid'),
};
const btnReplay = $<HTMLButtonElement>('btn-replay');
const replayBar = $('replay-bar');
const btnClip = $<HTMLButtonElement>('btn-clip');
const btnReplayClose = $<HTMLButtonElement>('btn-replay-close');
const clipEl = {
  video: $<HTMLVideoElement>('clip-video'),
  note: $('clip-note'),
  share: $<HTMLButtonElement>('btn-clip-share'),
  dl: $<HTMLButtonElement>('btn-clip-dl'),
};
const toastEl = $('toast');
const el = {
  readyBest: $('ready-best'),
  readyRank: $('ready-rank'),
  overScore: $('over-score'),
  overBest: $('over-best'),
  newBest: $('new-best'),
  rankChip: $('rank-chip'),
  rankIcon: $('rank-icon'),
  rankName: $('rank-name'),
  rankNext: $('rank-next'),
  rankLabel: $('rank-label'),
  unlocks: $('unlocks'),
  roastTag: $('roast-tag'),
  roastText: $('roast-text'),
  deathCause: $('death-cause'),
  deathGreed: $('death-greed'),
  deathNet: $('death-net'),
  runStats: $('run-stats'),
  cardImg: $<HTMLImageElement>('card-img'),
  manualCopy: $<HTMLDetailsElement>('manual-copy'),
  manualText: $<HTMLTextAreaElement>('manual-text'),
  statsGrid: $('stats-grid'),
  rankList: $('rank-list'),
  achList: $('ach-list'),
  deathGrid: $('death-grid'),
  overBestLabel: $('over-best-label'),
  dailyChip: $('daily-chip'),
  dailyBadge: $('daily-badge'),
  dailyDate: $('daily-date'),
  dailySub: $('daily-sub'),
  skinGrid: $('skin-grid'),
  skinCount: $('skin-count'),
  dailyGrid: $('daily-grid'),
};

const debug = createDebugState();
let stats: PlayerStats = loadStats();
let last: { record: DeathRecord; result: RunResult; roast: Roast; mode: GameMode; daily: DailyResult | null; vs: ChallengeOutcome | null; quest: QuestResult | null } | null = null;

// ───────── Phase 5: chế độ ngày · skin · gợi ý ─────────
const query = new URLSearchParams(location.search);
if (debug.enabled) setTodayOverride(query.get('day'));
let daily = loadDaily();
// Phase 9: mở link thách đấu (?vs=…) → vào chế độ thách đấu
let challenge: Challenge | null = loadChallenge();
const incomingVs = parseChallenge(location.search);
if (incomingVs) {
  challenge = acceptChallenge(incomingVs);
  syncRival(challenge); // Phase 20: ghi vào Sổ đối thủ
  stripChallengeParams();
}
const storedMode = storage.getJSON<string>(STORAGE_KEYS.MODE);
// Phase 16: ải thử thách đang chọn
let campaign = loadCampaign();
let mode: GameMode = incomingVs
  ? 'challenge'
  : storedMode === 'daily'
    ? 'daily'
    : storedMode === 'challenge' && challenge
      ? 'challenge'
      : storedMode === 'quest' && campaign.current
        ? 'quest'
        : 'normal';
const currentQuest = (): QuestDef | null => (campaign.current ? (questById(campaign.current) ?? null) : null);

const hintsSeen = new Set<string>(debug.enabled && query.get('hints') === '1' ? [] : strList(storage.getJSON<unknown>(STORAGE_KEYS.HINTS), 40));
const hintStore: HintStore = {
  seen: (id: HintId) => hintsSeen.has(id),
  mark: (id: HintId) => {
    hintsSeen.add(id);
    storage.setJSON(STORAGE_KEYS.HINTS, [...hintsSeen]);
  },
};
const sfx = new Sfx(storage.getBool(STORAGE_KEYS.MUTED, false));
let settings = loadSettings();
let practice = loadPractice();
// luyện tập chỉ ở chế độ thường
if (practice.on && mode !== 'normal') practice = { ...practice, on: false };
const music = new Music(sfx);
let profile = loadProfile();
// Bộ câu thoại thưởng: tính cả ngày hôm nay nếu đã xong 3 nhiệm vụ từ trước khi có tính năng này
let voice = loadVoice();
{
  const m = loadMissions();
  if (m.allDone) {
    const r = recordFullDay(voice, m.date);
    if (r.state !== voice) saveVoice((voice = r.state));
  }
}
/** bộ vừa mở ở ván này → câu thoại Game Over lấy luôn từ bộ đó */
let freshPack: VoicePack | null = null;

// ───────── Toast ─────────

let toastTimer = 0;
/**
 * Thông báo tự bật trễ (lời chào sự kiện / thách đấu lúc mở game; lên cấp, đủ xu, bóng ma mới, đủ chương sổ tay sau ván): nếu người chơi đang mở bảng thì ĐỢI đóng bảng
 * rồi mới hiện (khỏi đè nội dung bảng); đã vào ván thì bỏ (lúc chơi toast vốn bị ẩn, chip sự kiện vẫn ở màn chờ).
 */
function ambientToast(
  msg: string | (() => string | null),
  ms: number,
  opts: { keep?: boolean; onShow?: () => void } = {},
  waitedMs = 0,
): void {
  const again = (w: number): void => void window.setTimeout(() => ambientToast(msg, ms, opts, w), 400);
  if (game.state === 'playing' || game.state === 'dying') {
    // keep: thông báo phần thưởng (đủ chương sổ tay) không được mất → đợi hết ván, hiện ở màn thua
    if (opts.keep) again(waitedMs);
    return;
  }
  if (isSheetOpen() && waitedMs < 60_000) {
    again(waitedMs + 400);
    return;
  }
  // nội dung soạn ĐÚNG LÚC hiện (vd lời chào thách đấu: người chơi có thể đã bấm ✕ Bỏ trong lúc chờ → không hiện)
  const text = typeof msg === 'function' ? msg() : msg;
  if (!text) return;
  toast(text, ms);
  opts.onShow?.();
}

function toast(msg: string, ms = 2200): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  // khởi động lại animation
  toastEl.style.animation = 'none';
  void toastEl.offsetWidth;
  toastEl.style.animation = '';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), ms);
}

// ───────── Game Over UI ─────────

// Phase 17: chỉ câu ĐẦU TIÊN của ván được tính mới vào sổ tay (đổi câu không cày được)
let collectNext = false;
/** câu vừa vào sổ ở ván này (để hiện nhãn MỚI khi đổi qua đổi lại) */
let newLineKey = '';
let album: AlbumState = loadAlbum();

function showRoast(): void {
  if (!last) return;
  const first = collectNext;
  collectNext = false;
  if (last.vs && challenge) showChallengeRoast(last.vs, challenge.name, first);
  else {
    const rank = rankFor(last.record.score);
    const input = { record: last.record, best: stats.bestScore, isNewBest: last.result.isNewBest, rankName: rank.name };
    const packs = activePacks(voice);
    const pack = freshPack ?? (packs.length && Math.random() < VOICE_CHANCE ? packs[Math.floor(Math.random() * packs.length)] : null);
    freshPack = null;
    const rare = first && !pack && Math.random() < RARE_CHANCE;
    last.roast = pack ? packRoast(input, pack.lines, pack.tag) : rare ? packRoast(input, rarePool(album), RARE_TAG) : generateRoast(input);
    el.roastTag.textContent = last.roast.tag ?? LINE_TAG[last.roast.kind];
    el.roastTag.dataset.kind = rare ? 'rare' : last.roast.kind;
    el.roastText.textContent = last.roast.text;
  }
  if (first) collect(last.roast.key);
  renderRoastExtras();
}

function collect(raw: string): void {
  const res = collectLine(album, raw);
  if (!res.isNew) return;
  album = res.state;
  saveAlbum(album);
  newLineKey = raw;
  if (res.coins > 0) {
    wallet = earn(wallet, res.coins);
    saveWallet(wallet);
    renderCoins(true);
    const msg = res.allNow ? `📖 ĐỦ CẢ SỔ TAY! +${res.coins} xu` : `📖 Đủ chương “${res.completed?.name}”! +${res.coins} xu`;
    setTimeout(
      () =>
        ambientToast(msg, 2800, {
          keep: true,
          onShow: () => {
            sfx.badge();
            haptic('star');
          },
        }),
      1300,
    );
  }
}

function renderRoastExtras(): void {
  const key = last?.roast.key ?? '';
  const inAlbum = LINE_INDEX.has(lineId(key));
  roastNew.hidden = !key || key !== newLineKey;
  roastNew.textContent = `📖 MỚI · ${totalSeen(album)}/${TOTAL_LINES}`;
  btnFav.hidden = !inAlbum;
  const fav = inAlbum && isFav(album, key);
  btnFav.textContent = fav ? '♥' : '♡';
  btnFav.setAttribute('aria-pressed', String(fav));
  btnFav.classList.toggle('on', fav);
}

function renderAlbum(): void {
  const total = totalSeen(album);
  $('album-total').textContent = `Đã sưu tầm ${total}/${TOTAL_LINES} câu · ♥ ${album.fav.length}`;
  const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
  const favSet = new Set(album.fav);
  const line = (raw: string) => {
    const id = lineId(raw);
    const on = favSet.has(id);
    return `<li><span>${esc(albumText(raw))}</span><button type="button" class="fav-btn${on ? ' on' : ''}" data-fav="${id}" aria-pressed="${on}" aria-label="Yêu thích">${on ? '♥' : '♡'}</button></li>`;
  };
  const favs = album.fav.map((id) => LINE_INDEX.get(id)?.raw).filter((x): x is string => !!x);
  const seen = new Set(album.seen);
  const parts: string[] = [];
  if (favs.length) parts.push(`<details class="album-ch fav" data-ch="fav" open><summary><span class="ic">♥</span><b>Yêu thích</b><span class="pr">${favs.length}</span></summary><ul>${favs.map(line).join('')}</ul></details>`);
  for (const ch of CHAPTERS) {
    const p = chapterProgress(album, ch);
    const pack = ch.pack ? VOICE_PACKS.find((v) => v.id === ch.pack) : undefined;
    const locked = !!pack && !isPackUnlocked(voice, pack) && p.got === 0;
    const done = album.claimed.includes(ch.id);
    const got = ch.lines.filter((raw) => seen.has(lineId(raw)));
    const reward = done ? '✓' : `🪙${ch.coins}`;
    const more = p.total - p.got;
    const body = locked
      ? `<p class="more">🔒 Mở bộ câu thoại thưởng “${pack!.name}” (xong 3 nhiệm vụ trong ${pack!.need} ngày) để gặp các câu này.</p>`
      : (got.length ? `<ul>${got.map(line).join('')}</ul>` : '') + (more ? `<p class="more">${ch.id === 'rare' ? '✨' : '❔'} Còn ${more} câu chưa gặp</p>` : '');
    parts.push(
      `<details class="album-ch${done ? ' done' : ''}${locked ? ' locked' : ''}" data-ch="${ch.id}"><summary><span class="ic">${locked ? '🔒' : ch.icon}</span><b>${esc(ch.name)}</b><span class="pr">${p.got}/${p.total} · ${reward}</span><span class="xpbar"><i style="--p:${Math.round((p.got / p.total) * 100)}%"></i></span></summary>${body}</details>`,
    );
  }
  $('album-list').innerHTML = parts.join('');
}

// ───────── v1.2: Góp ý (copy; có máy chủ thì gửi thẳng khi người chơi bấm Gửi) ─────────

const fb = {
  sheet: $('sheet-feedback'),
  kinds: $('fb-kinds'),
  text: $<HTMLTextAreaElement>('fb-text'),
  count: $('fb-count'),
  ctx: $<HTMLInputElement>('fb-ctx'),
  preview: $('fb-preview'),
  intro: $('fb-intro'),
  send: $<HTMLButtonElement>('fb-send'),
  copy: $<HTMLButtonElement>('fb-copy'),
  manual: $<HTMLTextAreaElement>('fb-manual'),
};
let fbKind: FeedbackKind = 'control';

function feedbackText(): string {
  const on = (cond: boolean, label: string) => (cond ? [label] : []);
  return buildFeedback({
    version: __APP_VERSION__,
    kind: fbKind,
    text: fb.text.value,
    context: fb.ctx.checked
      ? {
          device: describeDevice(navigator.userAgent, isStandalone(), isInAppBrowser, innerWidth, innerHeight, devicePixelRatio || 1),
          totalRuns: stats.totalRuns,
          best: stats.bestScore,
          level: currentLevelInfo().level,
          insights: analyze(loadRunLog()),
          settings: [
            ...on(sfx.muted, 'tắt tiếng'),
            ...on(settings.motion !== 'auto', `chuyển động: ${settings.motion === 'reduce' ? 'giảm' : 'đầy đủ'}`),
            ...on(settings.clear, 'tương phản cao'),
            ...on(!settings.haptics, 'tắt rung'),
            ...on(!settings.ghost, 'tắt bóng ma'),
            ...on(practice.on, 'đang bật luyện tập'),
            ...on(perf.lite, 'máy yếu: rung nhẹ'),
          ],
        }
      : null,
  });
}

function renderFeedback(): void {
  fb.kinds.innerHTML = FEEDBACK_KINDS.map(
    (k) => `<button type="button" role="radio" class="fb-kind${k.id === fbKind ? ' on' : ''}" aria-checked="${k.id === fbKind}" data-kind="${k.id}">${k.label}</button>`,
  ).join('');
  fb.count.textContent = `${fb.text.value.length}/${FEEDBACK_MAX}`;
  fb.preview.textContent = feedbackText();
}

function openFeedback(kind?: FeedbackKind): void {
  if (kind) fbKind = kind;
  fb.manual.hidden = true;
  renderFeedback();
  openSheet(fb.sheet);
}

if (leaderboardEnabled()) {
  fb.intro.textContent = 'Viết vài chữ rồi bấm Gửi — tới thẳng người phát triển. Chỉ gửi đúng nội dung trong ô xem trước, và chỉ khi bạn bấm.';
  fb.send.hidden = false;
  fb.copy.className = 'secondary-btn wide';
}
fb.send.addEventListener('click', async () => {
  sfx.unlock();
  if (!fb.text.value.trim()) {
    toast('✍️ Viết vài chữ trước đã nhé');
    fb.text.focus();
    return;
  }
  fb.send.disabled = true;
  fb.send.textContent = '⏳ Đang gửi…';
  try {
    await api.feedback(fbKind, feedbackText());
    sfx.pop();
    fb.text.value = '';
    renderFeedback();
    if (!fb.sheet.hidden) closeSheets();
    ambientToast('💌 Đã nhận góp ý — cảm ơn bạn nhiều!', 3000);
  } catch (e) {
    const offline = e instanceof ApiError && e.status === 0;
    toast(offline ? '📡 Chưa gửi được — kiểm tra mạng rồi bấm lại (nội dung vẫn còn)' : `⚠️ ${(e as Error).message}`, 3200);
  } finally {
    fb.send.disabled = false;
    fb.send.textContent = '📨 Gửi góp ý';
  }
});
fb.kinds.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-kind]');
  if (!b) return;
  fbKind = b.dataset.kind as FeedbackKind;
  renderFeedback();
});
fb.text.addEventListener('input', renderFeedback);
fb.ctx.addEventListener('change', renderFeedback);
fb.copy.addEventListener('click', async () => {
  sfx.unlock();
  const text = feedbackText();
  if (await copyText(text)) {
    sfx.pop();
    fb.manual.hidden = true;
    toast('📋 Đã copy góp ý — dán gửi cho người phát triển nhé. Cảm ơn bạn!', 3000);
  } else {
    // không copy tự động được (WebView cũ…) → hiện ô chữ để người chơi tự chọn & copy
    fb.manual.value = text;
    fb.manual.hidden = false;
    fb.manual.focus();
    fb.manual.select();
    toast('⚠️ Không copy tự động được — giữ vào ô bên dưới để copy', 3000);
  }
});
$('set-feedback').addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openFeedback();
});

// ───────── Phase 20: Sổ đối thủ ─────────

const btnRivals = $<HTMLButtonElement>('btn-rivals');
const rvEl = { sheet: $('sheet-rivals'), total: $('rivals-total'), list: $('rivals-list') };
/** nút xoá cần bấm 2 lần (tránh xoá nhầm) */
let rivalArmed = '';
loadRivals(); // lần đầu: nhận thách đấu đang chơi vào sổ

const fmtDay = (t: number) => {
  const d = new Date(t);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function renderRivals(): void {
  const list = loadRivals();
  const sum = summarizeRivals(list);
  rvEl.total.textContent = list.length
    ? `${sum.links} thách đấu từ ${sum.people.length} người · ✅ thắng ${sum.won} · ⏳ chưa thắng ${sum.open}`
    : '';
  if (!list.length) {
    rvEl.list.replaceChildren(h('li', 'an-empty', '📭 Chưa có ai thách bạn. Gửi ⚔️ Thách bạn sau một ván — khi bạn bè gửi link phục thù, họ sẽ hiện ở đây.'));
    return;
  }
  const curKey = mode === 'challenge' && challenge ? challenge.key : '';
  rvEl.list.replaceChildren(
    ...list.map((r) => {
      const li = h('li', 'rival' + (r.won ? ' won' : '') + (r.key === curKey ? ' cur' : ''));
      const info = h('div', 'rival-info');
      const head = h('b', '', `${r.name} `);
      head.append(h('span', 'rival-target', `vượt ${r.target}`));
      const status = r.won
        ? `✅ Đã thắng · best ${r.best} · ${r.attempts} lượt`
        : r.attempts
          ? `⏳ best ${r.best}/${r.target} · ${r.attempts} lượt`
          : '🆕 Chưa đấu';
      info.append(head, h('small', '', `${status} · ${fmtDay(r.lastAt)}`));
      if (r.taunt) info.append(h('q', 'rival-taunt', r.taunt));
      const acts = h('div', 'rival-acts');
      if (r.key === curKey) acts.append(h('span', 'rival-cur', 'Đang đấu'));
      else {
        const play = h('button', 'rival-play', r.won ? '↻ Đấu lại' : '⚔️ Đấu');
        play.type = 'button';
        play.dataset.play = r.key;
        play.setAttribute('aria-label', `Đấu với ${r.name}, vượt ${r.target} điểm`);
        const del = h('button', 'rival-del' + (rivalArmed === r.key ? ' armed' : ''), rivalArmed === r.key ? 'Xoá?' : '✕');
        del.type = 'button';
        del.dataset.del = r.key;
        del.setAttribute('aria-label', rivalArmed === r.key ? `Bấm lần nữa để xoá thách đấu của ${r.name}` : `Xoá thách đấu của ${r.name}`);
        acts.append(play, del);
      }
      li.append(info, acts);
      return li;
    }),
  );
  if (list.length >= RIVALS_MAX) rvEl.list.append(h('li', 'rival-note', `Sổ giữ ${RIVALS_MAX} thách đấu gần nhất.`));
}

function openRivals(): void {
  rivalArmed = '';
  renderRivals();
  openSheet(rvEl.sheet);
}

rvEl.list.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
  if (!b) return;
  sfx.unlock();
  const r = loadRivals().find((x) => x.key === (b.dataset.play ?? b.dataset.del));
  if (!r) return;
  if (b.dataset.del) {
    if (rivalArmed !== r.key) {
      rivalArmed = r.key;
      renderRivals();
      rvEl.list.querySelector<HTMLButtonElement>('.rival-del.armed')?.focus();
      return;
    }
    rivalArmed = '';
    removeRival(r.key);
    sfx.pop();
    renderRivals();
    toast(`Đã xoá thách đấu của ${r.name}`);
    return;
  }
  // chơi lại: thành thách đấu hiện tại (giữ tiến độ), về màn chờ
  challenge = activateChallenge(toChallenge(r));
  syncRival(challenge);
  closeSheets(false);
  if (game.state === 'over') game.reset();
  setMode('challenge');
});
btnRivals.addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openRivals();
});

// ───────── Phase 19: Lời thách tự viết ─────────

let tauntState: TauntState = loadTaunt();
/** "Gửi không kèm lời thách": chỉ cho lần gửi này */
let noTauntOnce = false;
const tn = {
  sheet: $('sheet-taunt'),
  input: $<HTMLInputElement>('taunt-text'),
  count: $('taunt-count'),
  ideas: $('taunt-ideas'),
  preview: $('taunt-preview'),
  warn: $('taunt-warn'),
  send: $<HTMLButtonElement>('taunt-send'),
  save: $<HTMLButtonElement>('taunt-save'),
  clear: $<HTMLButtonElement>('taunt-clear'),
};
for (const idea of TAUNT_SUGGESTIONS) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = idea;
  b.addEventListener('click', () => {
    tn.input.value = idea;
    renderTaunt();
  });
  tn.ideas.append(b);
}

/** Có ván vừa chơi gửi được thách đấu không (màn thua, không phải ải). */
const canSendChallenge = () => game.state === 'over' && !!shareData()?.challengeUrl;

function renderTaunt(): void {
  const raw = tn.input.value;
  const clean = cleanTaunt(raw);
  const n = tauntLength(raw.trim());
  tn.count.textContent = `${Math.min(n, 999)}/${TAUNT_MAX}`;
  tn.count.classList.toggle('over', n > TAUNT_MAX);
  tn.warn.hidden = !raw.trim() || !!clean;
  const name = profile.name;
  tn.preview.textContent = clean ? `⚔️ ${name}: “${clean}”` : `⚔️ ${name} thách bạn vượt … điểm (không kèm lời)`;
  for (const b of tn.ideas.querySelectorAll('button')) b.classList.toggle('on', b.textContent === clean);
  const sendable = canSendChallenge();
  tn.send.hidden = !sendable;
  tn.clear.hidden = !sendable;
}

function openTaunt(fromShare = false): void {
  if (fromShare && !tauntState.asked) tauntState = saveTaunt({ ...tauntState, asked: true }); // chỉ hỏi 1 lần
  tn.input.value = tauntState.text;
  renderTaunt();
  openSheet(tn.sheet);
}

function commitTaunt(text: string): void {
  tauntState = saveTaunt({ text, asked: true });
}

tn.input.addEventListener('input', renderTaunt);
tn.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    (canSendChallenge() ? tn.send : tn.save).click();
  }
});
tn.save.addEventListener('click', () => {
  commitTaunt(tn.input.value);
  sfx.unlock();
  sfx.pop();
  closeSheets();
  toast(tauntState.text ? '✍️ Đã lưu lời thách — kèm theo mọi link ⚔️ Thách bạn' : 'Đã bỏ lời thách', 2400);
});
tn.send.addEventListener('click', () => {
  commitTaunt(tn.input.value);
  closeSheets(false);
  void onShare(true);
});
tn.clear.addEventListener('click', () => {
  closeSheets(false);
  noTauntOnce = true; // gửi lần này không kèm lời, giữ nguyên lời đã lưu (nếu có)
  void onShare(true).finally(() => (noTauntOnce = false));
});
$('set-taunt').addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openTaunt();
});

// ───────── Phase 18: Bản tin tuần ─────────

const wk = {
  sheet: $('sheet-weekly'),
  tabs: $('wk-tabs'),
  body: $('wk-body'),
  actions: $('wk-actions'),
  card: $<HTMLButtonElement>('wk-card'),
  copy: $<HTMLButtonElement>('wk-copy'),
  cardBox: $('wk-cardbox'),
  img: $<HTMLImageElement>('wk-img'),
  share: $<HTMLButtonElement>('wk-share'),
  dl: $<HTMLButtonElement>('wk-dl'),
  manual: $<HTMLTextAreaElement>('wk-manual'),
  which: 'last' as 'last' | 'current',
  file: null as File | null,
  url: '',
};
// lần đầu có tính năng: dựng lại 2 tuần gần nhất từ nhật ký ván
loadWeekly(loadRunLog);

function weeklyNow(): { last: Recap | null; current: Recap | null } {
  return recaps(loadWeekly());
}

function shownRecap(): Recap | null {
  const r = weeklyNow();
  return wk.which === 'last' ? r.last : r.current;
}

function renderWeekly(): void {
  const r = weeklyNow();
  if (wk.which === 'last' && !r.last && r.current) wk.which = 'current';
  for (const b of wk.tabs.querySelectorAll<HTMLButtonElement>('button[data-wk]')) {
    const on = b.dataset.wk === wk.which;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
  }
  const rc = wk.which === 'last' ? r.last : r.current;
  resetWeeklyCard();
  wk.actions.hidden = !rc;
  if (!rc) {
    wk.body.replaceChildren(
      h('p', 'an-empty', wk.which === 'last' ? '📭 Tuần trước bạn chưa bay ván nào được tính. Xem “Tuần này” nhé!' : '📭 Tuần này chưa có ván nào. Bay một ván rồi quay lại!'),
    );
    return;
  }
  const head = h('div', 'wk-head');
  head.append(h('small', '', `${rc.range}${rc.live ? ' · đến hôm nay' : ''}`), h('span', 'wk-icon', rc.title.icon), h('b', '', rc.title.name), h('p', '', `“${rc.title.text}”`));
  const kpis = h('div', 'an-kpis');
  const tile = (label: string, value: string) => {
    const d = h('div');
    d.append(h('small', '', label), h('b', '', value));
    return d;
  };
  kpis.append(
    tile('Best tuần', String(rc.best)),
    tile('Số ván', String(rc.runs)),
    tile('Ống đã qua', String(rc.pipes)),
    tile('Ngày chơi', `${rc.daysActive}/7`),
  );
  const facts = h('ul', 'wk-facts');
  const li = (t: string) => facts.append(h('li', '', t));
  li(`⏱️ Bay tổng ${fmtMinutes(rc.ms)} · 🎁 ${rc.picks} vật phẩm`);
  if (rc.pb > 0) li(`🚀 Phá kỷ lục cá nhân ${rc.pb} lần`);
  if (rc.topCause) li(`💀 Hay thua vì: ${CONTEXT_LABEL[rc.topCause.key]} (${Math.round(rc.topCause.pct * 100)}%)`);
  li(vsLine(rc) ? `📊 ${vsLine(rc)}` : '📊 Tuần trước đó chưa chơi — chưa có gì để so.');
  wk.body.replaceChildren(head, kpis, facts);
}

function resetWeeklyCard(): void {
  wk.cardBox.hidden = true;
  wk.manual.hidden = true;
  wk.file = null;
  if (wk.url) URL.revokeObjectURL(wk.url);
  wk.url = '';
}

function openWeekly(which?: 'last' | 'current'): void {
  if (which) wk.which = which;
  renderWeekly();
  openSheet(wk.sheet);
}

wk.tabs.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-wk]');
  if (!b) return;
  wk.which = b.dataset.wk === 'current' ? 'current' : 'last';
  renderWeekly();
});
wk.copy.addEventListener('click', async () => {
  const rc = shownRecap();
  if (!rc) return;
  sfx.unlock();
  const text = buildWeeklyText(rc);
  if (await copyText(text)) {
    sfx.pop();
    toast('📋 Đã copy bản tin — dán vào Zalo / Messenger nhé', 2600);
  } else {
    wk.manual.value = text;
    wk.manual.hidden = false;
    wk.manual.focus();
    wk.manual.select();
    toast('⚠️ Không copy tự động được — giữ vào ô bên dưới để copy', 3000);
  }
});
wk.card.addEventListener('click', async () => {
  const rc = shownRecap();
  if (!rc) return;
  sfx.unlock();
  wk.card.disabled = true;
  try {
    const blob = await canvasToBlob(renderWeeklyCard(rc, equippedSkin(stats, daily)));
    resetWeeklyCard();
    if (!blob) return toast('⚠️ Máy này không tạo được ảnh — dùng “Copy chữ” nhé');
    wk.url = URL.createObjectURL(blob);
    wk.file = new File([blob], WEEKLY_FILENAME, { type: 'image/png' });
    wk.img.src = wk.url;
    wk.share.hidden = debug.shareFallback || !canShareFile(wk.file);
    wk.cardBox.hidden = false;
    wk.cardBox.scrollIntoView({ block: 'nearest' });
  } finally {
    wk.card.disabled = false;
  }
});
wk.share.addEventListener('click', async () => {
  const rc = shownRecap();
  if (!wk.file || !rc) return;
  try {
    await navigator.share({ files: [wk.file], title: SHARE.GAME_NAME, text: buildWeeklyText(rc) });
    toast('✅ Đã gửi bản tin!');
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) toast('⚠️ Không gửi được — thử “Tải PNG” hoặc nhấn giữ ảnh');
  }
});
wk.dl.addEventListener('click', () => {
  if (!wk.file) return;
  downloadBlob(wk.file, WEEKLY_FILENAME);
  toast('⬇️ Đang tải ảnh… (WebView: nhấn giữ ảnh để lưu)', 2600);
});
$('btn-weekly').addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openWeekly('last');
});

/** Sang tuần mới: tự bật bản tin tuần trước 1 lần (chỉ ở màn chờ, không chen bảng khác). */
function maybeGreetWeekly(): void {
  const wkKey = recapToShow(loadWeekly());
  if (!wkKey) return;
  setTimeout(() => {
    if (game.state !== 'ready' || isSheetOpen()) return; // để lần mở sau
    markRecapShown(wkKey);
    openWeekly('last');
  }, 1500);
}

function openAlbum(): void {
  renderAlbum();
  openSheet(sheetAlbum);
}

/** Câu cà khịa riêng cho thách đấu (không lặp câu vừa hiện khi bấm đổi câu). */
function showChallengeRoast(v: ChallengeOutcome, name: string, first = false): void {
  // Phase 19: thua ở lượt lẻ → câu đầu tiên là lời thách của bạn bè (đổi câu thì về câu có sẵn)
  const t = challenge?.taunt ?? '';
  if (first && t && !v.win && tauntTurn(v.state.attempts)) {
    last!.roast = { kind: 'roast', text: `“${t}”`, key: `taunt:${t}` };
    el.roastTag.textContent = `⚔️ ${name.toUpperCase()} NHẮN`;
    el.roastTag.dataset.kind = 'roast';
    el.roastText.textContent = last!.roast.text;
    return;
  }
  const kind = v.win ? 'win' : v.diff >= -2 ? 'close' : 'lose';
  const gap = Math.max(1, Math.abs(v.diff)); // thắng: hơn bao nhiêu · thua: kém bao nhiêu (hòa = kém 1 để thắng)
  const pool = CHALLENGE_LINES[kind].filter((t) => t !== last!.roast.key);
  const key = pool[Math.floor(Math.random() * pool.length)];
  const text = key.replace(/\{name\}/g, name).replace(/\{gap\}/g, String(gap)).replace(/\{target\}/g, String(v.state.target));
  last!.roast = { kind: 'roast', text, key };
  el.roastTag.textContent = v.win ? '⚔️ THẮNG THÁCH ĐẤU' : '⚔️ THÁCH ĐẤU';
  el.roastTag.dataset.kind = 'roast';
  el.roastText.textContent = text;
}

function renderRank(score: number, isNew: boolean): void {
  const r = rankFor(score);
  const next = nextRank(score);
  const top = topRank(stats);
  el.rankChip.style.setProperty('--rank-color', r.color);
  el.rankChip.style.setProperty('--rank-bg', r.bg);
  el.rankIcon.textContent = r.icon;
  el.rankName.textContent = r.name;
  el.rankLabel.textContent = isNew ? '🎖️ DANH HIỆU MỚI MỞ KHÓA!' : 'DANH HIỆU VÁN NÀY';
  el.rankNext.textContent =
    top.min > r.min
      ? `Cao nhất từng đạt: ${top.icon} ${top.name}`
      : next
        ? `Còn ${next.min - score}đ nữa lên ${next.icon} ${next.name}`
        : 'Đỉnh cao rồi. Phím Space xin nghỉ hưu.';
  el.rankChip.classList.toggle('new', isNew);
  el.rankChip.classList.remove('up');
  if (isNew) {
    void el.rankChip.offsetWidth;
    el.rankChip.classList.add('up');
  }
}

/** Thông báo nhẹ khi mở khóa lần đầu: danh hiệu hiện trong rank-chip, huy hiệu thành tích hiện thành chip (tối đa 2 + "+n"). */
function renderUnlocks(res: RunResult, rankIsNew: boolean, newSkins: Skin[], extra: string[] = []): void {
  const items = [...extra, ...newSkins.map((k) => `🎨 Skin mới: ${k.name}`), ...res.newAchievements.map((a) => `${a.icon} ${a.name}`)];
  // luôn gọn 1 dòng (iPhone SE): 2 chip nếu ngắn, không thì 1 chip + "+n"
  const MAX = items.length >= 2 && [...items[0]].length + [...items[1]].length <= 34 ? 2 : 1;
  el.unlocks.hidden = items.length === 0;
  el.unlocks.replaceChildren(
    ...items.slice(0, MAX).map((t) => Object.assign(document.createElement('span'), { textContent: t })),
    ...(items.length > MAX ? [Object.assign(document.createElement('span'), { textContent: `+${items.length - MAX}` })] : []),
  );
  if (items.length || rankIsNew) setTimeout(() => sfx.badge(), 450);
}

let lockTimer = 0;

/**
 * Câu cà khịa "đóng dấu" lên thẻ thua (CSS .roast, trễ --stamp-delay): phát tiếng cộp + rung rất nhẹ
 * đúng khung dấu chạm thẻ (≈ trễ + 55% thời lượng hoạt ảnh 0,3s) → hình, tiếng, rung cùng một nhịp.
 */
const STAMP_DELAY_MS = 300;
let stampTimer = 0;
function syncStamp(): void {
  screenOver.style.setProperty('--stamp-delay', `${STAMP_DELAY_MS}ms`);
  el.roastText.classList.remove('restamp');
  clearTimeout(stampTimer);
  stampTimer = window.setTimeout(() => {
    if (game.state !== 'over' || game.replaying) return;
    sfx.stamp();
    game.screen.shake(0.12);
    haptic('ui');
  }, STAMP_DELAY_MS + 165);
}
function lockRetry(): void {
  const ms = Math.round((RETRY_LOCK / debug.timeScale) * 1000);
  btnRetry.style.setProperty('--lock-ms', `${ms}ms`);
  btnRetry.classList.add('locked');
  clearTimeout(lockTimer);
  // cả thẻ thua khoá theo: tap dồn lúc chết không được bấm nhầm Xem lại / Thách bạn / Thẻ ảnh / Đổi câu…
  screenOver.classList.add('guard');
  clearTimeout(guardTimer);
  lockTimer = window.setTimeout(() => {
    btnRetry.classList.remove('locked');
    if (!isSheetOpen()) btnRetry.focus({ preventScroll: true });
  }, ms);
  guardUntil = performance.now() + ms;
  guardTimer = window.setTimeout(() => screenOver.classList.remove('guard'), ms);
}
/** còn đang tap dồn khi hết khoá → nút phụ của thẻ thua mở thêm một nhịp sau lần chạm cuối */
const GUARD_MASH_MS = 220;
let guardTimer = 0;
let guardUntil = 0;
screenOver.addEventListener(
  'pointerdown',
  () => {
    if (!screenOver.classList.contains('guard')) return;
    clearTimeout(guardTimer);
    const wait = Math.max(GUARD_MASH_MS, guardUntil - performance.now());
    guardTimer = window.setTimeout(() => screenOver.classList.remove('guard'), wait);
  },
  { capture: true, passive: true },
);

let prevState: GameState = 'ready';
/** Tô phần màn hình thừa phía trên theo màu trời của stage (CSS --sky-top) + màu thanh trạng thái Android. */
let skyShown = '';
function syncSky(): void {
  if (!booted) return; // gọi lại ngay sau khi khởi tạo xong
  const c = game.skyTop;
  if (c === skyShown) return;
  skyShown = c;
  document.documentElement.style.setProperty('--sky-top', c);
  if (window.matchMedia('(max-aspect-ratio: 9/16)').matches) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c);
}

/** Phần thừa ngoài khung tối theo khung game: màn thua (lớp phủ 0.4) / tạm dừng (0.45); xem lại thì không. */
function syncDim(): void {
  const d = app.dataset.replay === '1' ? '' : app.dataset.state === 'over' ? 'over' : app.dataset.paused === '1' ? 'pause' : '';
  document.documentElement.dataset.dim = d;
}

function onStateChange(s: GameState): void {
  app.dataset.state = s;
  syncSky();
  if (booted) syncDim();
  // nhạc nền: chỉ khi đang chơi
  if (s === 'playing' && prevState === 'ready') music.start(0);
  else if (s !== 'playing') music.stop(s === 'dying' ? 0.35 : 0.15);
  prevState = s;
  screenReady.classList.toggle('show', s === 'ready');
  screenOver.classList.toggle('show', s === 'over');
  // Chơi lại: 'ready' chỉ thoáng qua trong cùng 1 lần chạm (→ 'playing' ngay) → không dựng lại màn chờ cho đỡ khựng
  if (s === 'ready' && !(booted && game.restarting)) renderReady();
  if (s === 'over') {
    lockRetry();
    syncStamp();
    btnReplay.disabled = !game.canReplay;
  }
  if (s === 'playing') {
    closeSheets();
    pwaEl.installBanner.hidden = true;
    pwaEl.updateBanner.hidden = true; // không bao giờ che gameplay
  } else if (updateReady && (s === 'over' || s === 'ready')) {
    pwaEl.updateBanner.hidden = false;
  }
}

function onPauseChange(paused: boolean): void {
  app.dataset.paused = paused ? '1' : '';
  syncDim();
  if (paused) music.stop(0.15);
  else if (game.state === 'playing') music.resume();
  btnPause.textContent = paused ? '▶' : '⏸';
  announce(paused ? 'Đã tạm dừng. Chạm để tiếp tục.' : 'Tiếp tục.');
  btnPause.setAttribute('aria-pressed', String(paused));
  btnPause.setAttribute('aria-label', paused ? 'Tiếp tục' : 'Tạm dừng');
}

function renderReady(): void {
  renderReadyProg();
  renderCoins();
  renderEventChip();
  el.readyBest.textContent = String(stats.bestScore);
  const t = topRank(stats);
  el.readyRank.textContent = `${t.icon} ${t.name}`;
  renderModeUI();
}

function renderModeUI(): void {
  const isDaily = mode === 'daily';
  app.dataset.mode = mode;
  app.dataset.practice = practice.on ? '1' : '';
  pr.chip.hidden = !practice.on;
  pr.label.textContent = practiceLabel(practice);
  pr.btn.setAttribute('aria-pressed', String(practice.on));
  btnMode.setAttribute('aria-pressed', String(isDaily));
  // điểm cao nhất hôm nay ngay trên nút 📅 (chưa chơi hôm nay → “MỚI”)
  const today = loadDaily();
  el.dailyBadge.textContent = today.attempts > 0 ? String(today.best) : 'MỚI';
  el.dailyBadge.classList.toggle('fresh', today.attempts === 0);
  btnMode.setAttribute('aria-label', (isDaily ? 'Về chế độ thường' : 'Thử thách ngày') + (today.attempts > 0 ? `, best hôm nay ${today.best}` : ', hôm nay chưa chơi'));
  el.dailyChip.hidden = !isDaily;
  const q = mode === 'quest' ? currentQuest() : null;
  qEl.chip.hidden = !q;
  qEl.btn.setAttribute('aria-pressed', String(!!q));
  if (q) {
    const got = campaign.stars[q.id] ?? 0;
    qEl.num.textContent = String(questIndex(q.id) + 1);
    qEl.name.textContent = q.name;
    qEl.sub.textContent = `${starText(got)} · ⭐ ở ${q.stars.join(' / ')} ống${campaign.best[q.id] ? ` · best ${campaign.best[q.id]}` : ''}`;
  }
  const vs = mode === 'challenge' && challenge ? challenge : null;
  vsEl.chip.hidden = !vs;
  if (vs) {
    vsEl.name.textContent = vs.name;
    vsEl.target.textContent = String(vs.target);
    vsEl.taunt.hidden = !vs.taunt;
    vsEl.taunt.textContent = vs.taunt;
    vsEl.sub.textContent = vs.attempts ? `${vs.won ? '✅ Đã thắng · ' : ''}lượt ${vs.attempts} · best ${vs.best}` : 'Cùng chuỗi ống với bạn ấy';
  }
  if (isDaily) {
    daily = loadDaily();
    const st = liveStreak(daily);
    el.dailyDate.textContent = dateLabel(daily.date);
    el.dailySub.textContent =
      daily.attempts > 0
        ? `Best hôm nay ${daily.best} · ${daily.attempts} lượt${st > 0 ? ` · 🔥 ${st} ngày` : ''}`
        : `Cùng bộ đề với mọi người hôm nay${st > 0 ? ` · 🔥 chuỗi ${st} ngày` : ''}`;
  }
}

/** Toast khi vào thách đấu: kèm lời thách của người gửi (Phase 19). */
function vsGreeting(vs: Challenge): string {
  return vs.taunt ? `⚔️ ${vs.name} thách vượt ${vs.target} điểm: “${vs.taunt}”` : `⚔️ ${vs.name} thách bạn vượt ${vs.target} điểm — cùng chuỗi ống!`;
}

/** Ngày (YYYY-MM-DD) của bộ đề Thử thách ngày đang nạp trong game. */
let dailyDay = dateKey();
/** Nạp bộ đề của hôm nay (ở màn chờ: dựng lại ngay; màn thua: từ ván kế tiếp). */
function loadDailyCourse(): void {
  dailyDay = dateKey();
  game.setMode('daily', dailySeed(dailyDay));
}

/**
 * Sang ngày mới khi game vẫn mở (để máy qua đêm, quay lại từ nền): đổi bộ đề, bóng ma, nhiệm vụ, sự kiện, best hôm nay.
 * Gọi trước mỗi lần chạm / phím, khi quay lại tab và mỗi 5 giây. Đang chơi dở thì để nguyên — ván đó tính cho ngày bắt đầu.
 */
let shownDay = dateKey();
function syncDay(): void {
  if (!booted || game.state === 'playing' || game.state === 'dying') return;
  const today = dateKey();
  if (today === shownDay) return;
  shownDay = today;
  daily = loadDaily();
  game.setGhost(settings.ghost ? loadGhost() : null);
  if (mode === 'daily') loadDailyCourse();
  if (game.state === 'ready') renderReady();
  else {
    renderEventChip();
    renderModeUI();
  }
  if (!sheetMissions.hidden) renderMissionsSheet(); // bảng nhiệm vụ đang mở → đổi sang bộ của hôm nay
  greetSeason();
  trackVisit(stats.totalRuns > 0, isStandalone());
}

function setMode(m: GameMode, announce = true): void {
  const q = m === 'quest' ? currentQuest() : null;
  if (m === 'quest' && !q) m = 'normal'; // chưa chọn ải → chế độ thường
  mode = m;
  game.setQuest(q ? { diff: q.diff, stars: q.stars } : null);
  if (m !== 'normal' && practice.on) setPractice(false, false); // Thử thách ngày / thách đấu luôn chơi thật
  storage.setJSON(STORAGE_KEYS.MODE, m);
  const vs = m === 'challenge' ? challenge : null;
  if (m === 'daily') loadDailyCourse();
  else game.setMode(m, q ? q.seed : (vs?.seed ?? 0), q ? 'pipes' : vs?.diffBy);
  game.setTarget(vs ? { score: vs.target, name: vs.name } : null);
  renderModeUI();
  if (!announce) return;
  sfx.unlock();
  sfx.pop();
  if (vs) return toast(vsGreeting(vs), vs.taunt ? 3800 : 2800);
  if (q) return toast(`🗺️ Ải ${questIndex(q.id) + 1}: ${q.name} — ⭐ ở ${q.stars.join(' / ')} ống`, 2600);
  toast(m === 'daily' ? `📅 Thử thách ngày ${dateLabel()} — cùng bộ đề cho mọi người` : '🎮 Chế độ thường — ống ngẫu nhiên', 2400);
}

function onGameOver(record: DeathRecord): void {
  // Ván debug "gian lận" (nhảy stage / bất tử) không ghi thống kê, trừ khi ?count=1
  // Ván debug "gian lận" hoặc ván luyện tập (Phase 11) → không tính gì
  const practiceRun = record.practice === true;
  const cheated = practiceRun || (debug.enabled && (debug.startScore > 0 || debug.god) && !debug.countRuns);
  storage.setJSON(STORAGE_KEYS.LAST_DEATH, record);
  const skinsBefore = new Set(unlockedSkins(stats, daily).map((k) => k.id));
  const result = recordRun(stats, record, !cheated);
  stats = result.stats;
  const runMode = game.mode;
  if (practiceRun || !cheated) trackRun({ mode: runMode, stage: STAGES.findIndex((s) => s.id === record.stage) + 1, practice: practiceRun, total: stats.totalRuns });
  const dres = runMode === 'daily' && !cheated ? recordDaily(daily, record.score, dailyDay) : null;
  const vres = runMode === 'challenge' && !cheated ? recordChallenge(record.score, challenge) : null;
  if (vres) {
    challenge = vres.state;
    if (vres.state.attempts === 1) track('vs_start');
    syncRival(vres.state);
  }
  // Phase 16: ải thử thách
  const runQuest = runMode === 'quest' ? currentQuest() : null;
  const qres = runQuest && !cheated ? recordQuest(campaign, runQuest.id, record.pipes) : null;
  if (qres) {
    campaign = qres.state;
    saveCampaign(campaign);
  }
  if (dres) {
    daily = dres.state;
    const replaced = offerGhost(game.lastTrace, dailyDay);
    if (replaced && dres.state.attempts > 1) setTimeout(() => ambientToast('👻 Bóng ma mới: ván này thành mốc để đua tiếp!', 2400), 2700);
  }
  game.setGhost(settings.ghost ? loadGhost() : null);
  if (runMode === 'daily') loadDailyCourse(); // qua ngày mới giữa chừng → ván sau dùng đề mới
  // Phase 8: nhiệm vụ + XP (trước khi so skin → skin mở theo cấp hiện ngay ván này)
  const mres = cheated ? null : applyRun(record);
  // xong cả 3 nhiệm vụ hôm nay → +1 ngày, có thể mở bộ câu thoại mới
  const vres2 = mres?.allDoneNow ? recordFullDay(voice, mres.state.date) : null;
  if (vres2) {
    voice = vres2.state;
    saveVoice(voice);
    freshPack = vres2.unlocked[0] ?? null;
  }
  const gain = cheated ? null : addXp(xpForRun(record) + (mres?.xp ?? 0));
  // Phase 13: xu
  const coinGain = cheated
    ? null
    : coinsForRun({
        pipes: record.pipes,
        pickups: record.pickups,
        daily: runMode === 'daily' && dres?.state.attempts === 1,
        challengeWin: !!vres?.firstWin,
        missions: mres?.completed.map((c) => c.def.tier) ?? [],
        allMissions: !!mres?.allDoneNow,
        mult: season?.event.coinMult,
      });
  const coinTotal = (coinGain?.total ?? 0) + (qres?.coins ?? 0);
  if (coinTotal > 0) {
    const before = wallet.coins;
    wallet = earn(wallet, coinTotal);
    saveWallet(wallet);
    const afford = cheapestNewlyAffordable(before, wallet.coins);
    if (afford) setTimeout(() => ambientToast(`🛒 Đủ xu mua “${afford}” rồi đó!`, 2600), 1700);
  }
  const newSkins = cheated ? [] : unlockedSkins(stats, daily).filter((k) => !skinsBefore.has(k.id));
  last = { record, result, roast: { kind: 'roast', text: '', key: '' }, mode: runMode, daily: dres, vs: vres, quest: qres };

  el.overScore.textContent = String(record.score);
  const isDaily = runMode === 'daily';
  el.overBestLabel.textContent = isDaily ? 'BEST HÔM NAY' : 'BEST';
  el.overBest.textContent = String(isDaily ? daily.best : stats.bestScore);
  el.newBest.hidden = !(isDaily ? dres?.isNewDailyBest && record.score > 0 : result.isNewBest);
  el.newBest.textContent = '🏆 KỶ LỤC!';
  el.newBest.classList.remove('vs');
  if (runMode === 'challenge' && challenge) {
    // ô bên phải = điểm của người thách
    el.overBestLabel.textContent = `⚔️ ${challenge.name.length > 10 ? challenge.name.slice(0, 9) + '…' : challenge.name}`;
    el.overBest.textContent = String(challenge.target);
    el.newBest.hidden = !vres?.win;
    el.newBest.textContent = '⚔️ THẮNG!';
    el.newBest.classList.add('vs');
  }
  if (runQuest) {
    const got = qres?.stars ?? starsFor(runQuest, record.pipes);
    el.overBestLabel.textContent = `ẢI ${questIndex(runQuest.id) + 1}`;
    el.overBest.textContent = starText(got);
    el.newBest.hidden = !qres?.newStars;
    el.newBest.textContent = `⭐ +${qres?.newStars ?? 0} SAO`;
    el.newBest.classList.add('quest');
  } else el.newBest.classList.remove('quest');
  // thua thách đấu → nút đổi thành "Phục thù"
  btnRetry.firstChild!.textContent = vres && !vres.win ? '↻ PHỤC THÙ' : runQuest ? '↻ CHƠI LẠI ẢI' : '↻ CHƠI LẠI';
  renderShareBtn(runQuest);
  el.deathCause.textContent = CAUSE_LABEL[record.cause];
  el.deathGreed.hidden = !record.greed;
  el.deathNet.hidden = true;
  el.deathGreed.textContent = record.greed ? GREED_LABEL[record.greed] : '';
  const stage = STAGES.find((s) => s.id === record.stage);
  el.runStats.textContent =
    (isDaily
      ? `📅 ${dateLabel(daily.date)} · lượt ${daily.attempts}${liveStreak(daily) > 1 ? ` · 🔥 ${liveStreak(daily)} ngày` : ''}`
      : vres
        ? `⚔️ lượt ${vres.state.attempts} · best ${vres.state.best}/${vres.state.target}`
        : runQuest
          ? `🗺️ ${record.pipes} ống · best ${campaign.best[runQuest.id] ?? record.pipes} · mốc ${runQuest.stars.join('/')}`
          : `${stage?.label ?? ''} · ván #${stats.totalRuns}`) +
    ` · 🎁 ${record.pickups} · combo x${record.maxCombo}` +
    (practiceRun ? ` · 🐢 luyện tập ${Math.round(practice.speed * 100)}%` : cheated ? ' · (debug: không lưu)' : '');
  // danh hiệu của ván này vừa mở khóa lần đầu (bỏ qua "Tập Sự" — ai cũng có)
  const rankIsNew = result.newRanks.some((t) => t.min > 0 && t.id === rankFor(record.score).id);
  renderRank(record.score, rankIsNew);
  const questChips = [
    ...(qres?.allStarsNow ? [`👑 Đủ ${MAX_STARS} sao!`] : []),
    ...(qres?.unlocked ? [`🔓 Mở ải ${questIndex(qres.unlocked.id) + 1}`] : []),
    ...(vres2?.unlocked ?? []).map((p) => `${p.icon} Mở câu thoại: ${p.name}`),
  ];
  renderUnlocks(result, rankIsNew, newSkins, [...questChips, ...(vres?.firstWin ? [`⚔️ Thắng ${vres.state.name}!`] : []), ...progressChips(mres, gain)]);
  renderOverProg(gain, practiceRun ? '🐢 luyện tập: không tính' : 'debug: không tính XP', coinTotal);
  if (mres?.completed.length) setTimeout(() => sfx.badge(), 700);
  if (isDaily ? dres?.isNewDailyBest && record.score > 0 : result.isNewBest) setTimeout(() => haptic('newBest'), 500);
  // thách đấu: không vào kỷ lục / bảng xếp hạng (link có thể bị sửa tay)
  // Phase 16: ải bắt đầu ở độ khó riêng → không đưa vào phân tích / lịch sử / bảng xếp hạng
  if (!cheated && runMode !== 'quest') {
    appendRun(record); // Phase 15: nhật ký phân tích (cả thách đấu)
    recordWeekRun(entryOf(record), result.isNewBest); // Phase 18: bản tin tuần
  }
  if (!cheated && runMode !== 'challenge' && runMode !== 'quest') recordHistory({ score: record.score, context: record.context, at: record.at }, isDaily ? daily.date : null);
  if (!cheated && runMode !== 'challenge' && runMode !== 'quest') maybeSubmit(record, isDaily);
  if (qres?.allStarsNow) setTimeout(() => haptic('newBest'), 500);
  if (vres?.firstWin) setTimeout(() => haptic('newBest'), 500);
  if (dres?.streakUp && dres.state.streak > 1) toast(`🔥 Chuỗi ${dres.state.streak} ngày Thử thách liên tiếp!`, 2600);
  collectNext = !cheated;
  newLineKey = '';
  showRoast();
  renderModeUI(); // cập nhật best hôm nay trên nút 📅
  fitOverCard();
  announce(`Thua: ${CAUSE_LABEL[record.cause].replace(/^\S+\s/, '')}. ${record.score} điểm. ${el.roastText.textContent ?? ''}`);
}

/** Thẻ thua dài hơn màn (chữ hệ thống lớn, nhiều huy hiệu) → bỏ dòng phụ, ưu tiên câu cà khịa. Lệch vài px thì để nguyên. */
function fitOverCard(): void {
  const card = screenOver.querySelector<HTMLElement>('.card')!;
  card.classList.remove('tight');
  card.scrollTop = 0;
  card.classList.toggle('tight', card.scrollHeight - card.clientHeight > 24);
}

// ───────── Cấp độ & nhiệm vụ (Phase 8) ─────────

const pct = (i: LevelInfo) => `${Math.round((i.into / i.need) * 100)}%`;
const xpBar = (p: string, cls = '') => `<span class="xpbar"><i class="${cls}" style="--p:${p}"></i></span>`;

function misSummary(): string {
  const m = loadMissions();
  const n = doneCount(m);
  return `<span class="mis${n === 3 ? ' all' : ''}">🎯 ${n}/3</span>`;
}

function renderReadyProg(): void {
  const i = currentLevelInfo();
  misEl.readyProg.innerHTML = `<b class="lv">Lv ${i.level}</b>${xpBar(pct(i))}${misSummary()}`;
}

/** Chip ở Game Over: lên cấp + nhiệm vụ vừa xong (ưu tiên trước skin / huy hiệu). */
function progressChips(m: MissionResult | null, g: XpGain | null): string[] {
  const out: string[] = [];
  if (g?.levelUps.length) out.push(`⬆️ Lên cấp ${g.after.level}!`);
  if (m?.allDoneNow) out.push(`🎯 Xong cả 3 nhiệm vụ!`);
  else for (const c of m?.completed ?? []) out.push(`🎯 Nhiệm vụ ${TIER_LABEL[c.def.tier]} ✓`);
  return out;
}

/** Dòng XP ở Game Over: thanh chạy từ mức cũ lên mức mới. Chạm → mở bảng nhiệm vụ. */
function renderOverProg(g: XpGain | null, why = 'debug: không tính XP', coins = 0): void {
  const row = misEl.overProg;
  row.classList.remove('lvup');
  if (!g) {
    const i = currentLevelInfo();
    row.innerHTML = `<b class="lv">Lv ${i.level}</b>${xpBar(pct(i))}<span class="mis">${why}</span>`;
    return;
  }
  const up = g.levelUps.length > 0;
  const startPct = up ? '0%' : pct(g.before);
  row.innerHTML = `<b class="lv">Lv ${g.after.level}</b>${xpBar(startPct, 'gain')}<span class="gain-txt">+${g.gained} XP</span>${coins > 0 ? `<span class="coin-txt">+${coins}🪙</span>` : ''}${misSummary()}`;
  const bar = row.querySelector<HTMLElement>('.xpbar > i')!;
  requestAnimationFrame(() => requestAnimationFrame(() => bar.style.setProperty('--p', pct(g.after))));
  if (up) {
    void row.offsetWidth;
    row.classList.add('lvup');
    setTimeout(() => ambientToast(`⬆️ Lên cấp ${g.after.level}!${g.levelUps.map(rewardFor).join("")}`, 2600), 900);
  }
}

function rewardFor(level: number): string {
  const k = SKINS.find((s) => s.unlock !== 'free' && 'level' in s.unlock && s.unlock.level === level);
  return k ? ` Mở skin “${k.name}”` : '';
}

const fmtLeft = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60000));
  return m >= 60 ? `${Math.floor(m / 60)} giờ ${m % 60} phút` : `${m} phút`;
};

function renderMissionsSheet(): void {
  const i = currentLevelInfo();
  misEl.lvCard.innerHTML = `<div class="lv-num"><span><small>CẤP</small>${i.level}</span></div>${xpBar(pct(i))}<p>${i.into}/${i.need} XP tới cấp ${i.level + 1}</p>`;
  const st = loadMissions();
  misEl.list.replaceChildren(
    ...slots(st).map((sl, idx) => {
      const li = document.createElement('li');
      li.className = sl.done ? 'done' : '';
      const canReroll = !st.rerolled && !sl.done;
      li.innerHTML =
        `<span class="mi">${sl.done ? '✅' : sl.def.icon}</span>` +
        `<span class="mt"><small>${TIER_LABEL[sl.def.tier].toUpperCase()}</small>${esc(missionText(sl.def))}</span>` +
        `<span class="mx">+${sl.xp} XP</span>` +
        `<span class="mp">${xpBar(`${Math.round((sl.prog / sl.def.target) * 100)}%`)}<span>${sl.prog}/${sl.def.target}</span>${canReroll ? `<button class="reroll" type="button" data-reroll="${idx}" aria-label="Đổi nhiệm vụ này">🎲 Đổi</button>` : ''}</span>`;
      return li;
    }),
  );
  const n = doneCount(st);
  misEl.foot.textContent =
    (n === 3 ? `🎉 Xong cả 3 — đã nhận thêm +${ALL_DONE_XP} XP. ` : `Xong cả 3 nhận thêm +${ALL_DONE_XP} XP. `) +
    (st.rerolled ? 'Đã dùng lượt đổi hôm nay. ' : 'Được đổi 1 nhiệm vụ mỗi ngày. ') +
    `Bộ mới sau ${fmtLeft(msUntilReset())}.`;
  const lvSkins = SKINS.filter((k) => k.unlock !== 'free' && 'level' in k.unlock);
  renderVoicePacks();
  misEl.rewards.replaceChildren(
    ...lvSkins.map((k) => {
      const need = (k.unlock as { level: number }).level;
      const d = document.createElement('div');
      d.className = i.level >= need ? '' : 'locked';
      d.append(skinPreview(k), Object.assign(document.createElement('b'), { textContent: `${i.level >= need ? '✓' : '🔒'} Cấp ${need}` }), Object.assign(document.createElement('span'), { textContent: k.name }));
      return d;
    }),
  );
}

function openMissions(): void {
  renderMissionsSheet();
  openSheet(sheetMissions);
}

/** Bộ câu thoại thưởng trong bảng nhiệm vụ: đã mở → chạm để bật/tắt. */
function renderVoicePacks(): void {
  const nx = nextPack(voice);
  misEl.voiceNote.textContent =
    `Xong cả 3 nhiệm vụ trong ngày = +1 ngày (đã có ${voice.fullDays}). ` +
    (nx ? `Còn ${nx.need - voice.fullDays} ngày nữa mở “${nx.name}”.` : 'Đã mở hết — chạm để bật / tắt từng bộ.');
  misEl.voicePacks.replaceChildren(
    ...VOICE_PACKS.map((p) => {
      const open = isPackUnlocked(voice, p);
      const on = open && !voice.off.includes(p.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `voice-pack${open ? '' : ' locked'}${on ? ' on' : ''}`;
      b.dataset.pack = p.id;
      b.disabled = !open;
      if (open) b.setAttribute('aria-pressed', String(on));
      b.innerHTML =
        `<span class="vp-icon" aria-hidden="true">${open ? p.icon : '🔒'}</span>` +
        `<span class="vp-text"><b>${esc(p.name)}</b><small>${open ? `“${esc(p.lines[0].replace(/{w+}/g, '…'))}”` : `Xong 3 nhiệm vụ trong ${p.need} ngày`}</small></span>` +
        `<span class="vp-state">${open ? (on ? 'Bật' : 'Tắt') : `${Math.min(voice.fullDays, p.need)}/${p.need}`}</span>`;
      return b;
    }),
  );
}

function onReroll(e: Event): void {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-reroll]');
  if (!b) return;
  if (!rerollMission(Number(b.dataset.reroll))) return toast('🎲 Hôm nay đã đổi rồi');
  sfx.unlock();
  sfx.pop();
  renderMissionsSheet();
  renderReadyProg();
  toast('🎲 Đã đổi nhiệm vụ');
}

// ───────── Bảng xếp hạng ─────────

/** Kết quả gửi điểm: chip nhỏ cạnh "nguyên nhân thua" (không thêm dòng → vẫn vừa iPhone SE). */
function showNetChip(text: string, title: string): void {
  el.deathNet.textContent = text;
  el.deathNet.title = title;
  el.deathNet.hidden = false;
}

/** Gửi điểm khi ván này bằng/vượt best trên máy của bảng tương ứng (mỗi bảng giữ điểm cao nhất). */
function maybeSubmit(record: DeathRecord, isDaily: boolean): void {
  if (!leaderboardEnabled() || record.score <= 0) return;
  const board = isDaily ? `daily:${daily.date}` : 'all';
  const localBest = isDaily ? daily.best : stats.bestScore;
  if (record.score < localBest || alreadyConfirmed(board, record.score)) return;
  const body = {
    player: profile.id,
    name: profile.name,
    score: record.score,
    pipes: record.pipes,
    durationMs: record.durationMs,
    board,
    skin: equippedSkin(stats, daily).id,
    v: __APP_VERSION__,
  };
  void submitNow(body).then((r) => {
    if ('queued' in r && navigator.onLine !== false) setTimeout(() => void tryFlush(), 5000); // máy chủ bận / gửi dồn → tự thử lại, không đợi mở lại game
    if (last?.record !== record || game.state !== 'over') return;
    if ('queued' in r) showNetChip('📡 Chờ mạng', 'Mất kết nối — điểm sẽ tự gửi khi có mạng');
    else if ('rejected' in r) showNetChip('🌐 Không gửi được', r.rejected);
    else showNetChip(`🌐 Hạng ${r.rank}/${r.total}`, `Hạng ${r.rank}/${r.total} trên bảng ${isDaily ? 'Thử thách hôm nay' : 'Mọi lúc'}`);
  });
}

type LbTab = 'daily' | 'all' | 'mine';
let lbTab: LbTab = 'daily';
let lbReq = 0;

function openLeaderboard(): void {
  lbTab = leaderboardEnabled() ? (mode === 'daily' ? 'daily' : 'all') : 'mine';
  lbEl.name.value = profile.name;
  openSheet(sheetLb);
  void renderLb();
}

const esc = (t: string) => t.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

function lbState(icon: string, text: string, retry = false): void {
  lbEl.body.innerHTML = `<div class="lb-state"><span class="big">${icon}</span><p>${text}</p>${retry ? '<button class="secondary-btn" type="button" data-retry>↻ Thử lại</button>' : ''}</div>`;
}

function lbRow(rank: number | string, skin: string, name: string, score: number, me: boolean, sub = ''): HTMLLIElement {
  const li = document.createElement('li');
  if (me) li.className = 'me';
  li.innerHTML = `<span class="rk">${rank}</span><span class="sk"></span><span class="nm">${esc(name)}${me ? ' (bạn)' : ''}${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="sc">${score}</span>`;
  const cv = skinPreview(skinById(skin));
  li.querySelector('.sk')!.replaceWith(cv);
  return li;
}

async function renderLb(): Promise<void> {
  const online = leaderboardEnabled();
  lbEl.tabs.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
    b.hidden = !online && b.dataset.tab !== 'mine';
    b.setAttribute('aria-checked', String(b.dataset.tab === lbTab));
  });
  lbEl.tabs.hidden = !online;
  lbEl.form.hidden = !online;
  const pending = pendingCount();
  lbEl.note.textContent = !online
    ? 'Bảng xếp hạng online chưa được bật — đây là kỷ lục trên máy của bạn.'
    : pending
      ? `⏳ ${pending} điểm đang chờ gửi (khi có mạng)`
      : lbTab === 'mine'
        ? 'Lưu trên máy này · không cần mạng'
        : lbTab === 'daily'
        ? `Thử thách ngày ${dateLabel()} · mọi người cùng bộ đề`
        : 'Chỉ tính điểm cao nhất của mỗi người';

  if (lbTab === 'mine') return renderLbMine();

  const req = ++lbReq;
  lbEl.body.innerHTML = '<div class="lb-state"><span class="spin"></span><p>Đang tải…</p></div>';
  const board = lbTab === 'daily' ? `daily:${dateKey()}` : 'all';
  let r: BoardResponse;
  try {
    r = await api.board(board, profile.id);
  } catch (e) {
    if (req !== lbReq) return;
    const offline = e instanceof ApiError && e.status === 0;
    return lbState(offline ? '📡' : '⚠️', offline ? 'Không kết nối được bảng xếp hạng. Kiểm tra mạng rồi thử lại.' : esc((e as Error).message), true);
  }
  if (req !== lbReq) return;
  if (!r.top.length) return lbState('🐣', lbTab === 'daily' ? 'Hôm nay chưa ai ghi điểm — vào chơi và đứng hạng 1 đi!' : 'Chưa có ai trên bảng. Bạn sẽ là người đầu tiên!');
  const ul = document.createElement('ul');
  ul.className = 'lb-list';
  for (const e of r.top) ul.append(lbRow(e.rank, e.skin, e.name, e.score, e.me));
  if (r.me && !r.top.some((e) => e.me)) {
    ul.append(Object.assign(document.createElement('li'), { className: 'gap', textContent: '⋯' }));
    ul.append(lbRow(r.me.rank, equippedSkin(stats, daily).id, profile.name, r.me.score, true));
  }
  lbEl.body.replaceChildren(ul);
  if (!r.me) lbEl.note.textContent = `${r.total} người chơi · bạn chưa có điểm trên bảng này`;
  else lbEl.note.textContent = `Bạn hạng ${r.me.rank}/${r.total}`;
}

function renderLbMine(): void {
  const h = loadHistory();
  const frag = document.createDocumentFragment();
  const skin = equippedSkin(stats, daily).id;
  const fmt = (t: number) => dateLabel(dateKey(new Date(t)));
  const h4 = (t: string) => Object.assign(document.createElement('h4'), { textContent: t });
  frag.append(h4('🏅 Top 10 ván thường'));
  if (h.top.length) {
    const ul = document.createElement('ul');
    ul.className = 'lb-list';
    h.top.forEach((e, i) => ul.append(lbRow(i + 1, skin, CONTEXT_LABEL[e.context], e.score, false, fmt(e.at))));
    frag.append(ul);
  } else frag.append(Object.assign(document.createElement('p'), { className: 'set-note', textContent: 'Chưa có ván nào có điểm.' }));
  const days = Object.entries(h.daily).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
  frag.append(h4('📅 Thử thách 7 ngày gần nhất'));
  if (days.length) {
    const ul = document.createElement('ul');
    ul.className = 'lb-list';
    for (const [d, sc] of days) ul.append(lbRow('📅', skin, d === dateKey() ? `Hôm nay (${dateLabel(d)})` : `Ngày ${dateLabel(d)}`, sc, false));
    frag.append(ul);
  } else frag.append(Object.assign(document.createElement('p'), { className: 'set-note', textContent: 'Chưa chơi Thử thách ngày nào.' }));
  lbEl.body.replaceChildren(frag);
}

async function onRename(e: Event): Promise<void> {
  e.preventDefault();
  const n = cleanName(lbEl.name.value);
  if (!n) return toast('✏️ Tên dài 2–16 ký tự (chữ, số, khoảng trắng, _ . - #)');
  lbEl.name.blur();
  if (n === profile.name) return;
  let offline = false;
  try {
    await api.rename(profile.id, n);
    clearRename();
  } catch (err) {
    if (!(err instanceof ApiError) || !err.retryable) return toast(`⚠️ ${(err as Error).message}`);
    offline = true;
    queueRename(profile.name); // gửi lại khi có mạng
  }
  profile = { ...profile, name: n };
  saveProfile(profile);
  lbEl.name.value = n;
  toast(offline ? `✅ Tên mới: ${n} — sẽ lên bảng khi có mạng` : `✅ Tên mới: ${n}`);
  if (lbTab !== 'mine') void renderLb();
}

// ───────── Share ─────────

function shareData(): ShareResult | null {
  if (!last) return null;
  const r = last.record;
  const stage = STAGES.find((s) => s.id === r.stage) ?? STAGES[0];
  return {
    score: r.score,
    best: last.mode === 'daily' ? daily.best : stats.bestScore,
    isNewBest: last.mode === 'daily' ? !!last.daily?.isNewDailyBest : last.result.isNewBest,
    rank: rankFor(r.score),
    deathLabel: CAUSE_LABEL[r.cause],
    greedLabel: r.greed ? GREED_LABEL[r.greed] : null,
    line: last.roast.text,
    lineKind: last.roast.kind,
    lineTag: el.roastTag.textContent?.trim() || null,
    lineRare: el.roastTag.dataset.kind === 'rare',
    maxCombo: r.maxCombo,
    stageColors: stage.sky,
    scene: STAGES.indexOf(stage),
    dailyLabel: last.mode === 'daily' ? `Thử thách ngày ${dateLabel(last.daily?.state.date ?? daily.date)}` : null,
    skin: equippedSkin(stats, daily),
    challengeUrl:
      r.seed !== undefined && last.mode !== 'quest'
        ? encodeChallenge({ seed: r.seed, diffBy: r.diffBy ?? 'score', score: r.score, skin: equippedSkin(stats, daily).id, name: profile.name, taunt: noTauntOnce ? '' : tauntState.text })
        : null,
    vs: last.vs && challenge ? { name: challenge.name, target: challenge.target, win: last.vs.state.won } : null,
    taunt: r.seed !== undefined && last.mode !== 'quest' && !noTauntOnce ? tauntState.text || null : null,
  };
}

async function onShare(fromTaunt = false): Promise<void> {
  const d = shareData();
  if (!d) return;
  // Phase 19: lần đầu bấm "Thách bạn" → mời viết lời thách (1 lần, sau đó gửi thẳng)
  if (!fromTaunt && !tauntState.asked && d.challengeUrl) return openTaunt(true);
  sfx.unlock();
  const out = await shareText(d, debug.shareFallback);
  if ((out === 'shared' || out === 'copied') && d.challengeUrl) track('share_vs');
  if (out === 'shared') toast('✅ Đã mở chia sẻ — khoe đi!');
  else if (out === 'copied') {
    sfx.pop();
    toast('📋 Đã copy kết quả! Dán vào Zalo / Messenger nhé', 2800);
  } else if (out === 'manual') {
    await openCard(true);
    toast('⚠️ Không copy tự động được — copy tay bên dưới', 3200);
  }
}

let cardFile: File | null = null;
let cardUrl = '';

async function openCard(manual = false): Promise<void> {
  const d = shareData();
  if (!d) return;
  btnCard.disabled = true;
  try {
    const blob = await canvasToBlob(renderResultCard(d));
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    cardUrl = blob ? URL.createObjectURL(blob) : '';
    cardFile = blob ? new File([blob], SHARE.CARD_FILENAME, { type: 'image/png' }) : null;
    el.cardImg.src = cardUrl;
    btnCardShare.hidden = !cardFile || debug.shareFallback || !canShareFile(cardFile);
    btnCardDl.disabled = !blob;
    el.manualCopy.hidden = !manual;
    el.manualCopy.open = manual;
    el.manualText.value = buildShareText(d, true);
    openSheet(sheetCard);
  } finally {
    btnCard.disabled = false;
  }
}

async function onCardShare(): Promise<void> {
  const d = shareData();
  if (!cardFile || !d) return;
  const out = await shareFile(cardFile, d);
  if (out === 'shared') track('share_card');
  if (out === 'shared') toast('✅ Đã gửi thẻ ảnh!');
  else if (out === 'manual') toast('⚠️ Không gửi được — thử "Tải PNG" hoặc nhấn giữ ảnh');
}

function onCardDownload(): void {
  if (!cardFile) return;
  downloadBlob(cardFile, SHARE.CARD_FILENAME);
  toast('⬇️ Đang tải ảnh… (WebView: nhấn giữ ảnh để lưu)', 2600);
}

// ───────── Phase 13: ví xu & cửa hàng ─────────

let wallet: WalletState = loadWallet();
type ShopTab = 'trail' | 'skin' | 'event';
let shopTab: ShopTab = 'trail';
// Phase 14: sự kiện mùa (debug: ?event=xmas | tet | none)
if (debug.enabled) {
  const ev = new URLSearchParams(location.search).get('event');
  if (ev) setEventOverride(ev);
}
let season: ActiveEvent | null = activeEvent();
/** đã khởi tạo xong game (tránh gọi game trước khi tạo) */
let booted = false;
const EVENT_SEEN_KEY = 'flapRoast.eventSeen';
const itemEvent = (k: Skin): string | undefined => (k.unlock !== 'free' && 'shop' in k.unlock ? k.unlock.event : undefined);

/** Chip ở màn chờ + tab Sự kiện trong cửa hàng; qua nửa đêm thì cập nhật */
function renderEventChip(): void {
  const now = activeEvent();
  if ((now?.event.id ?? null) !== (season?.event.id ?? null)) {
    season = now;
    if (booted) applySeason();
  } else season = now;
  evEl.chip.hidden = !season;
  evEl.tab.hidden = !season;
  if (!season) return;
  const e = season.event;
  evEl.chip.dataset.ev = e.id;
  evEl.icon.textContent = e.icon;
  evEl.name.textContent = e.name;
  evEl.sub.textContent = `xu ×${e.coinMult} · đồ giới hạn 🎁 · còn ${season.daysLeft} ngày`;
  evEl.chip.setAttribute('aria-label', `Sự kiện ${e.name}: xu nhân ${e.coinMult}, còn ${season.daysLeft} ngày. Mở đồ giới hạn`);
}

function applySeason(): void {
  game.setSeason(season?.event ?? null, game.screen.isReduced);
}

function greetSeason(): void {
  if (!season) return;
  const tag = `${season.event.id}:${season.endsAt.getFullYear()}`;
  if (storage.getJSON<string>(EVENT_SEEN_KEY) === tag) return;
  storage.setJSON(EVENT_SEEN_KEY, tag);
  // mở từ link thách đấu: để toast thách đấu (có thể kèm lời thách) hiện xong trước
  const delay = incomingVs ? (incomingVs.taunt ? 4800 : 3800) : 900;
  const e = season.event; // giữ lại: sự kiện có thể hết trong lúc chờ
  setTimeout(() => ambientToast(`${e.icon} ${e.name} bắt đầu! Xu ×${e.coinMult} + đồ giới hạn trong 🛒`, 3400), delay);
}
let armed: { id: string; t: number } | null = null;
const shopSkins = () => SKINS.filter((k) => k.unlock !== 'free' && 'shop' in k.unlock);
const shopEventId = (it: { event?: string }) => it.event;
const priceOfSkin = (k: Skin) => (k.unlock !== 'free' && 'shop' in k.unlock ? k.unlock.shop : 0);
const fmtCoins = (n: number) => n.toLocaleString('vi-VN');

function renderCoins(bump = false): void {
  shopEl.count.textContent = wallet.coins >= 100_000 ? new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(wallet.coins) : fmtCoins(wallet.coins);
  shopEl.pill.setAttribute('aria-label', `Cửa hàng — có ${wallet.coins} xu`);
  shopEl.bal.textContent = `🪙 ${fmtCoins(wallet.coins)}`;
  if (bump) {
    shopEl.pill.classList.remove('bump');
    void shopEl.pill.offsetWidth;
    shopEl.pill.classList.add('bump');
  }
}

/** Món rẻ nhất chưa có mà ván này vừa đủ tiền mua */
function cheapestNewlyAffordable(before: number, after: number): string | null {
  const items: { name: string; price: number; id: string }[] = [
    ...TRAILS.filter((t) => t.price > 0).map((t) => ({ name: t.name, price: t.price, id: itemId('trail', t.id) })),
    ...shopSkins().map((k) => ({ name: k.name, price: priceOfSkin(k), id: itemId('skin', k.id) })),
  ];
  const open = (id: string) => {
    const [kind, key] = id.split(':');
    return eventOpen(kind === 'trail' ? TRAILS.find((t) => t.id === key)?.event : itemEvent(SKINS.find((k) => k.id === key)!));
  };
  const hit = items.filter((i) => !owns(wallet, i.id) && open(i.id) && i.price > before && i.price <= after).sort((a, b) => a.price - b.price)[0];
  return hit?.name ?? null;
}

/** Ô xem trước: chim + vệt bay uốn lượn */
function shopPreview(skin: Skin, trail: TrailDef): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 160;
  cv.height = 100;
  const c = cv.getContext('2d')!;
  const s = 1;
  c.scale(s, s);
  const bx = 122;
  const by = 52;
  const n = BIRD.TRAIL_LEN * 2;
  const pts = Array.from({ length: n }, (_, i) => ({ x: bx - i * 4.2, y: by + Math.sin(i * 0.32) * 9 - i * 0.3 }));
  drawTrail(c, trail.style, pts, skin.palette.trail, 1, 0, BIRD.RADIUS, 0.4);
  const b = new Bird();
  b.skin = skin;
  b.x = bx;
  b.y = by;
  b.rot = -0.2;
  b.render(c, false);
  return cv;
}

function openShop(tab: ShopTab = shopTab): void {
  shopTab = tab === 'event' && !season ? 'trail' : tab;
  armed = null;
  renderShop();
  openSheet(sheetShop);
}

function renderShop(): void {
  renderCoins();
  for (const b of shopEl.tabs.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-checked', String(b.dataset.tab === shopTab));
  const skin = equippedSkin(stats, daily);
  const trail = currentTrail(wallet);
  if (shopTab === 'event' && !season) shopTab = 'trail';
  const trailItem = (t: TrailDef) => ({
    id: itemId('trail', t.id),
    name: t.name,
    price: t.price,
    event: shopEventId(t),
    owned: ownsTrail(wallet, t.id),
    using: t.id === trail.id,
    preview: () => shopPreview(skin, t),
    use: () => {
      wallet = equipTrail(wallet, t.id);
      saveWallet(wallet);
      game.setTrail(t.style);
    },
  });
  const skinItem = (k: Skin) => ({
    id: itemId('skin', k.id),
    name: k.name,
    price: priceOfSkin(k),
    event: itemEvent(k),
    owned: owns(wallet, itemId('skin', k.id)),
    using: k.id === skin.id,
    preview: () => shopPreview(k, trail),
    use: () => {
      equipSkin(k.id);
      game.setSkin(k);
    },
  });
  const evId = season?.event.id;
  // đồ sự kiện: tab riêng khi đang diễn ra; hết sự kiện thì chỉ hiện nếu đã mua
  const items =
    shopTab === 'event'
      ? [...TRAILS.filter((t) => t.event === evId).map(trailItem), ...shopSkins().filter((k) => itemEvent(k) === evId).map(skinItem)]
      : shopTab === 'trail'
        ? TRAILS.filter((t) => !t.event || ownsTrail(wallet, t.id)).map(trailItem)
        : shopSkins()
            .filter((k) => !itemEvent(k) || owns(wallet, itemId('skin', k.id)))
            .map(skinItem);
  shopEl.grid.replaceChildren(
    ...items.map((it) => {
      const card = document.createElement('div');
      card.className = 'shop-item' + (it.using ? ' on' : '');
      if (it.event && !it.owned && season) {
        const tag = document.createElement('span');
        tag.className = 'limited';
        tag.textContent = `⏳ còn ${season.daysLeft} ngày`;
        card.append(tag);
      }
      const name = document.createElement('b');
      name.textContent = it.name;
      const btn = document.createElement('button');
      btn.type = 'button';
      const isArmed = armed?.id === it.id && performance.now() - armed.t < 3000;
      if (it.using) {
        btn.textContent = '✓ Đang dùng';
        btn.disabled = true;
      } else if (it.owned) {
        btn.textContent = 'Dùng';
        btn.setAttribute('aria-label', `Dùng ${it.name}`);
      } else if (isArmed) {
        btn.textContent = `Mua? −${fmtCoins(it.price)}🪙`;
        btn.className = 'armed';
        btn.setAttribute('aria-label', `Chạm lần nữa để mua ${it.name} giá ${it.price} xu`);
      } else {
        const poor = wallet.coins < it.price;
        btn.textContent = `🪙 ${fmtCoins(it.price)}`;
        btn.className = poor ? 'poor' : 'buy';
        btn.setAttribute('aria-label', `${it.name}: ${it.price} xu${poor ? `, còn thiếu ${it.price - wallet.coins}` : ''}`);
      }
      btn.addEventListener('click', () => {
        sfx.unlock();
        if (it.owned) {
          it.use();
          sfx.pop();
          renderShop();
          if (!sheetBadges.hidden) renderSkins();
          return;
        }
        if (!eventOpen(it.event)) {
          toast('⏳ Sự kiện đã kết thúc — món này hẹn mùa sau!');
          return;
        }
        if (wallet.coins < it.price) {
          toast(`Thiếu ${fmtCoins(it.price - wallet.coins)} xu — bay thêm vài ván nữa!`);
          return;
        }
        if (!isArmed) {
          armed = { id: it.id, t: performance.now() };
          sfx.pop();
          renderShop();
          // hết 3 giây không xác nhận → nút trở về giá (lần chạm sau phải xác nhận lại)
          const id = it.id;
          setTimeout(() => {
            if (armed?.id === id && !sheetShop.hidden) {
              armed = null;
              renderShop();
            }
          }, 3050);
          shopEl.grid.querySelector<HTMLButtonElement>('button.armed')?.focus({ preventScroll: true });
          return;
        }
        const r = buy(wallet, it.id, it.price);
        armed = null;
        if (!r.ok) {
          toast(r.reason === 'poor' ? 'Không đủ xu' : 'Không mua được');
          renderShop();
          return;
        }
        wallet = r.state;
        saveWallet(wallet);
        it.use();
        sfx.coin(0);
        haptic('newBest');
        toast(`🛍️ Đã mua “${it.name}” — đang dùng luôn!`, 2400);
        announce(`Đã mua ${it.name}. Còn ${wallet.coins} xu.`);
        renderShop();
        renderCoins(true);
      });
      card.append(it.preview(), name, btn);
      return card;
    }),
  );
}

evEl.chip.addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openShop('event');
});
shopEl.pill.addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openShop();
});
shopEl.tabs.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]');
  if (!b) return;
  shopTab = b.dataset.tab === 'skin' ? 'skin' : b.dataset.tab === 'event' ? 'event' : 'trail';
  armed = null;
  renderShop();
});

// ───────── Phase 15: phân tích lối chơi ─────────

const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};
const SVGNS = 'http://www.w3.org/2000/svg';
const svgEl = (tag: string, attrs: Record<string, string | number>): SVGElement => {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const fmtDur = (ms: number) => {
  const m = Math.round(ms / 60000);
  return m >= 60 ? `${Math.floor(m / 60)}g ${m % 60}p` : m >= 1 ? `${m} phút` : `${Math.round(ms / 1000)} giây`;
};
const fmtWhen = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}/${d.getMonth() + 1} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

function openAnalysis(): void {
  renderAnalysis();
  openSheet(sheetAnalysis);
}

function renderAnalysis(): void {
  const log = loadRunLog();
  const a = analyze(log);
  if (a.runs < INSIGHTS.MIN_RUNS) {
    const p = h('p', 'an-empty');
    p.textContent = a.runs === 0
      ? '📭 Chưa có dữ liệu. Phân tích bắt đầu ghi từ bản này — chơi vài ván (không tính ván luyện tập) rồi quay lại nhé!'
      : `📈 Đã ghi ${a.runs} ván. Chơi thêm ${INSIGHTS.MIN_RUNS - a.runs} ván nữa để mở phân tích.`;
    anBody.replaceChildren(p);
    return;
  }
  const parts: HTMLElement[] = [];

  // KPI
  const kpis = h('div', 'an-kpis');
  const tile = (label: string, value: string, note = '') => {
    const d = h('div');
    d.append(h('small', '', label), h('b', '', value));
    if (note) d.append(h('em', '', note));
    return d;
  };
  const W = INSIGHTS.WINDOW;
  const delta = a.avgPrev === null ? 'chưa đủ để so sánh' : a.trend === 'up' ? `▲ cao hơn ${W} ván trước` : a.trend === 'down' ? `▼ thấp hơn ${W} ván trước` : '≈ ngang trước đó';
  kpis.append(
    tile('Ván đã ghi', String(a.runs)),
    tile(`TB ${Math.min(W, a.runs)} ván gần nhất`, a.avgRecent.toFixed(1), delta),
    tile('Trung vị · Best', `${a.median} · ${a.best}`),
    tile('Tổng thời gian bay', fmtDur(a.totalMs)),
  );
  parts.push(kpis);

  // Lời khuyên
  if (a.tips.length) {
    const sec = h('section', 'an-sec');
    sec.append(h('h4', '', '💡 Gợi ý cho bạn'));
    const list = h('div', 'an-tips');
    for (const t of a.tips) {
      const card = h('div', 'an-tipcard');
      card.append(h('span', '', t.icon), h('b', '', t.title), h('p', '', t.text));
      if (t.action) {
        const act = t.action;
        const b = h('button', '', act.kind === 'daily' ? '📅 Chơi Thử thách ngày' : `🐢 Luyện stage ${act.stage + 1} · ${Math.round(act.speed * 100)}%`);
        b.type = 'button';
        b.addEventListener('click', () => runTipAction(act));
        card.append(b);
      }
      list.append(card);
    }
    sec.append(list);
    parts.push(sec);
  }

  // Biểu đồ điểm
  const sec = h('section', 'an-sec');
  const head = h('h4', '', '📈 Điểm các ván gần đây ');
  head.append(h('small', '', `(${a.recent.length} ván)`));
  sec.append(head, scoreChart(a.recent, a.best));
  parts.push(sec);

  // Nguyên nhân thua
  const sc = h('section', 'an-sec');
  sc.append(h('h4', '', '💀 Thua vì đâu'));
  sc.append(barList(a.causes.map((c) => ({ label: CONTEXT_LABEL[c.key], n: c.n, pct: c.pct }))));
  parts.push(sc);

  // Stage dừng lại
  const ss = h('section', 'an-sec');
  ss.append(h('h4', '', '🚩 Hay dừng ở stage'));
  ss.append(barList(a.stages.map((s) => ({ label: `${s.key + 1}. ${STAGES[s.key].label}`, n: s.n, pct: s.pct }))));
  parts.push(ss);

  // bảng (cho trình đọc màn hình / ai thích số)
  const det = h('details', 'an-table');
  det.append(h('summary', '', '📋 Xem 10 ván gần nhất dạng bảng'));
  const tb = h('table');
  const thead = h('tr');
  for (const t of ['Lúc', 'Điểm', 'Thua vì', 'Stage']) thead.append(h('th', '', t));
  tb.append(thead);
  for (const r of log.slice(-10).reverse()) {
    const tr = h('tr');
    tr.append(h('td', '', fmtWhen(r.at)), h('td', '', String(r.s)), h('td', '', CONTEXT_LABEL[r.c]), h('td', '', String(stageIndexOf(r.st) + 1)));
    tb.append(tr);
  }
  det.append(tb);
  parts.push(det);

  anBody.replaceChildren(...parts);
}

function barList(rows: { label: string; n: number; pct: number }[]): HTMLElement {
  const box = h('div', 'an-bars');
  const max = Math.max(...rows.map((r) => r.n), 1);
  rows.forEach((r, i) => {
    const row = h('div', 'an-row' + (i === 0 && r.n > 0 && rows.length > 1 && r.n === max ? ' top' : ''));
    const track = h('span', 'an-track');
    const fill = h('i');
    fill.style.width = `${(r.n / max) * 100}%`;
    if (!r.n) fill.style.minWidth = '0';
    track.append(fill);
    row.append(h('span', '', r.label), track, h('b', '', `${Math.round(r.pct * 100)}% · ${r.n}`));
    row.setAttribute('aria-label', `${r.label}: ${r.n} ván, ${Math.round(r.pct * 100)} phần trăm`);
    box.append(row);
  });
  return box;
}

/** Cột điểm từng ván (cũ → mới), vạch Best nét đứt, chạm/di chuột để xem chi tiết. */
function scoreChart(runs: { s: number; at: number; c: keyof typeof CONTEXT_LABEL; st: string }[], best: number): HTMLElement {
  const wrap = h('div', 'an-chart');
  const Wd = 320;
  const Ht = 120;
  const top = 14;
  const max = Math.max(best, 5);
  const n = Math.max(runs.length, 1);
  const slot = Wd / n;
  const bw = Math.max(2, slot - 2); // khe 2px giữa các cột
  const y = (v: number) => top + (Ht - top) * (1 - v / max);
  const svg = svgEl('svg', { viewBox: `0 0 ${Wd} ${Ht + 2}`, role: 'img', 'aria-label': `Điểm ${runs.length} ván gần đây, cao nhất ${best}` });
  svg.append(svgEl('line', { class: 'grid', x1: 0, x2: Wd, y1: y(max / 2), y2: y(max / 2) }));
  svg.append(svgEl('line', { class: 'grid', x1: 0, x2: Wd, y1: Ht, y2: Ht }));
  const half = svgEl('text', { x: 0, y: y(max / 2) - 3 });
  half.textContent = String(Math.round(max / 2));
  svg.append(half);
  const tip = h('div', 'an-tip');
  tip.hidden = true;
  const bars: SVGElement[] = [];
  runs.forEach((r, i) => {
    const x = i * slot + (slot - bw) / 2;
    const hgt = Math.max(1.5, Ht - y(r.s));
    const rad = Math.min(4, bw / 2, hgt);
    // cột bo 4px ở đầu, đáy vuông bám trục
    const d = `M${x},${Ht} V${Ht - hgt + rad} Q${x},${Ht - hgt} ${x + rad},${Ht - hgt} H${x + bw - rad} Q${x + bw},${Ht - hgt} ${x + bw},${Ht - hgt + rad} V${Ht} Z`;
    const bar = svgEl('path', { class: 'bar', d });
    bars.push(bar);
    svg.append(bar);
  });
  // vạch best
  svg.append(svgEl('line', { class: 'best', x1: 0, x2: Wd, y1: y(best), y2: y(best) }));
  const bt = svgEl('text', { class: 'best-t', x: Wd, y: y(best) - 4, 'text-anchor': 'end' });
  bt.textContent = `Best ${best}`;
  svg.append(bt);
  // vùng chạm cao hết cỡ, rộng cả ô
  const show = (i: number) => {
    const r = runs[i];
    bars.forEach((b, k) => b.classList.toggle('on', k === i));
    tip.textContent = `${fmtWhen(r.at)} · ${r.s} điểm · ${CONTEXT_LABEL[r.c]}`;
    tip.hidden = false;
    const px = ((i + 0.5) * slot) / Wd;
    const rect = svg.getBoundingClientRect();
    const wr = wrap.getBoundingClientRect();
    const half = Math.min(tip.offsetWidth, wr.width) / 2;
    const cx = px * rect.width + (rect.left - wr.left);
    tip.style.left = `${Math.min(Math.max(cx, half), wr.width - half)}px`;
    tip.style.top = `${(y(r.s) / (Ht + 2)) * rect.height + (rect.top - wrap.getBoundingClientRect().top)}px`;
  };
  const hide = () => {
    tip.hidden = true;
    bars.forEach((b) => b.classList.remove('on'));
  };
  runs.forEach((_, i) => {
    const hit = svgEl('rect', { class: 'hit', x: i * slot, y: 0, width: slot, height: Ht });
    hit.addEventListener('pointerenter', () => show(i));
    hit.addEventListener('pointerdown', () => show(i));
    svg.append(hit);
  });
  svg.addEventListener('pointerleave', hide);
  const axis = h('div', 'an-axis');
  axis.append(h('span', '', '← cũ hơn'), h('span', '', 'mới nhất →'));
  wrap.append(svg, axis, tip);
  return wrap;
}

function runTipAction(a: TipAction): void {
  closeSheets(false);
  if (a.kind === 'daily') {
    if (game.state === 'ready' || game.state === 'over') setMode('daily');
    if (game.state === 'over') game.reset();
    return;
  }
  practice = { on: true, speed: a.speed, stage: a.stage };
  setPractice(true);
  if (game.state === 'over') game.reset();
}

btnAnalysis.addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openAnalysis();
});

btnAlbum.addEventListener('click', () => {
  sfx.unlock();
  sfx.pop();
  openAlbum();
});
roastNew.addEventListener('click', () => {
  sfx.unlock();
  openAlbum();
});
btnFav.addEventListener('click', () => {
  const key = last?.roast.key;
  if (!key) return;
  sfx.unlock();
  album = toggleFav(album, key);
  saveAlbum(album);
  const on = isFav(album, key);
  if (on) {
    sfx.pop();
    haptic('ui');
  }
  renderRoastExtras();
  toast(on ? '♥ Đã lưu vào Sổ tay cà khịa' : 'Đã bỏ khỏi mục yêu thích', 1400);
});
$('album-list').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-fav]');
  const raw = b ? LINE_INDEX.get(b.dataset.fav!)?.raw : undefined;
  if (!raw) return;
  album = toggleFav(album, raw);
  saveAlbum(album);
  // vẽ lại nhưng giữ nguyên các chương đang mở
  const open = new Set([...document.querySelectorAll<HTMLDetailsElement>('#album-list details[open]')].map((d) => d.dataset.ch));
  renderAlbum();
  for (const d of document.querySelectorAll<HTMLDetailsElement>('#album-list details')) d.open = d.dataset.ch === 'fav' || open.has(d.dataset.ch);
  if (last?.roast.key === raw) renderRoastExtras();
});

// ───────── Phase 12: replay pha thua + clip ─────────

const CLIP_MIME = clipMime();
let clipRec: ClipRecording | null = null;
let clipFile: File | null = null;
let clipUrl = '';
let clipTimer = 0;
if (!CLIP_MIME) btnClip.hidden = true;
replayBar.classList.toggle('solo', !CLIP_MIME);

function openReplay(): void {
  if (!game.canReplay) return;
  sfx.unlock();
  sfx.pop();
  game.startReplay();
}

function onReplay(on: boolean, finished: boolean): void {
  app.dataset.replay = on ? '1' : '';
  syncDim();
  replayBar.hidden = !on;
  if (on) {
    announce(clipRec ? 'Đang quay clip pha thua.' : 'Đang xem lại pha thua, quay chậm. Chạm để đóng.');
    if (!clipRec) btnReplayClose.focus({ preventScroll: true }); // Space / Enter = đóng (không vô tình quay clip)
    return;
  }
  if (clipRec) void endClip(finished);
  resetClipBtn();
  if (game.state === 'over' && !isSheetOpen()) btnReplay.focus({ preventScroll: true });
}

function resetClipBtn(): void {
  clearInterval(clipTimer);
  btnClip.disabled = false;
  btnClip.removeAttribute('aria-busy');
  btnClip.textContent = '🎬 Lưu clip';
  btnReplayClose.textContent = '✕ Đóng';
}

function clipCaption(): (c: CanvasRenderingContext2D) => void {
  const rec = last?.record;
  const cap = {
    score: rec?.score ?? game.score,
    cause: rec ? CAUSE_LABEL[rec.cause] : '',
    line: el.roastText.textContent ?? '',
    footer: `Chơi thử: ${displayUrl()}`,
  };
  return (c) => drawClipCaption(c, cap, FONT, GROUND_Y, WORLD.W, WORLD.H);
}

function startClipRecording(): void {
  if (!CLIP_MIME || clipRec) return;
  const cv = document.createElement('canvas');
  cv.width = CLIP.W;
  cv.height = CLIP.H;
  const cx = cv.getContext('2d', { alpha: false });
  if (!cx) return;
  // vẽ khung đầu trước khi bắt đầu ghi (tránh khung đen)
  cx.fillStyle = '#000';
  cx.fillRect(0, 0, CLIP.W, CLIP.H);
  const rec = startClip(cv, CLIP_MIME);
  if (!rec) {
    toast('⚠️ Máy này không quay được clip');
    return;
  }
  game.stopReplay(); // phát lại từ đầu (onReplay(false) chạy khi clipRec còn null → không huỷ gì)
  clipRec = rec;
  if (!game.startReplay({ ctx: cx, scale: CLIP.W / WORLD.W, overlay: clipCaption() })) {
    rec.cancel();
    clipRec = null;
    return;
  }
  btnClip.disabled = true;
  btnClip.setAttribute('aria-busy', 'true');
  btnReplayClose.textContent = '✕ Huỷ';
  const tick = () => (btnClip.textContent = `⏺ Đang quay… ${Math.round(game.replayProgress * 100)}%`);
  tick();
  clipTimer = window.setInterval(tick, 200);
}

async function endClip(finished: boolean): Promise<void> {
  const rec = clipRec;
  clipRec = null;
  if (!rec) return;
  if (!finished) {
    rec.cancel();
    toast('Đã huỷ quay clip');
    return;
  }
  const blob = await rec.stop();
  if (!blob || !CLIP_MIME) {
    toast('⚠️ Quay clip không thành công');
    return;
  }
  const ext = clipExt(CLIP_MIME);
  clipFile = new File([blob], `flap-roast-replay.${ext}`, { type: blob.type });
  if (clipUrl) URL.revokeObjectURL(clipUrl);
  clipUrl = URL.createObjectURL(blob);
  clipEl.video.src = clipUrl;
  clipEl.share.hidden = debug.shareFallback || !canShareFile(clipFile);
  clipEl.note.textContent = `${ext.toUpperCase()} · ${(blob.size / 1024 / 1024).toFixed(1)} MB · không có tiếng` + (ext === 'webm' ? ' · nếu app không nhận .webm, gửi qua “Tải video”' : '');
  openSheet(sheetClip);
  void clipEl.video.play().catch(() => {});
  sfx.coin(0);
}

btnReplay.addEventListener('click', openReplay);
btnClip.addEventListener('click', () => {
  sfx.unlock();
  startClipRecording();
});
btnReplayClose.addEventListener('click', () => game.stopReplay());
clipEl.share.addEventListener('click', async () => {
  const d = shareData();
  if (!clipFile || !d) return;
  const out = await shareFile(clipFile, d);
  if (out === 'shared') track('share_clip');
  if (out === 'shared') toast('✅ Đã gửi clip!');
  else if (out === 'manual') toast('⚠️ Không gửi được — thử “Tải video”');
});
clipEl.dl.addEventListener('click', () => {
  if (!clipFile) return;
  downloadBlob(clipFile, clipFile.name);
  toast('⬇️ Đang tải video…', 2200);
});

// ───────── Sheets ─────────

let sheetReturnFocus: HTMLElement | null = null;
/** Mọi bảng (section.sheet) — lấy từ DOM để bảng mới thêm sau không bị sót khi đóng / kiểm tra. */
const ALL_SHEETS = [...document.querySelectorAll<HTMLElement>('#app > .sheet')];
const isSheetOpen = () => ALL_SHEETS.some((s) => !s.hidden);

/** Nút Back (Android / vuốt) đóng bảng đang mở thay vì thoát game: mỗi lần mở bảng đẩy 1 mục lịch sử. */
let sheetInHistory = false;
let closingFromPop = false;

function openSheet(s: HTMLElement): void {
  const fromSheet = isSheetOpen();
  // mở bảng từ trong bảng khác (Cài đặt → Sao lưu): giữ nút để quay về ban đầu
  if (!fromSheet) sheetReturnFocus = document.activeElement as HTMLElement | null;
  hideSheets();
  // thông báo đang hiện (vd lời chào sự kiện lúc mở game) không được đè lên nội dung bảng vừa mở;
  // thông báo do chính thao tác trong bảng gọi ra (copy, lưu…) đến SAU lệnh này nên vẫn hiện bình thường
  clearTimeout(toastTimer);
  toastEl.hidden = true;
  s.hidden = false;
  s.querySelector<HTMLButtonElement>('[data-close]')?.focus({ preventScroll: true });
  if (!sheetInHistory) {
    try {
      history.pushState({ ...(history.state ?? {}), frSheet: 1 }, '');
      sheetInHistory = true;
    } catch {
      /* WebView chặn history */
    }
  }
}

window.addEventListener('popstate', () => {
  if (!sheetInHistory) return;
  sheetInHistory = false;
  closingFromPop = true;
  closeSheets();
  closingFromPop = false;
});

function closeSheets(restoreFocus = true): void {
  const wasOpen = isSheetOpen();
  hideSheets();
  if (restoreFocus && wasOpen) sheetReturnFocus?.focus({ preventScroll: true });
  if (sheetInHistory && !closingFromPop) {
    sheetInHistory = false;
    history.back();
  }
}

function hideSheets(): void {
  for (const s of ALL_SHEETS) s.hidden = true;
  // video clip lặp vô hạn → dừng khi bảng đóng (không chạy ngầm tốn pin)
  if (!clipEl.video.paused) clipEl.video.pause();
}

function renderBadgesSheet(): void {
  const has = new Set(stats.unlockedBadges);
  const cell = (v: number | string, label: string) => `<div><b>${v}</b><small>${label}</small></div>`;
  el.statsGrid.innerHTML =
    cell(stats.bestScore, 'Best') + cell(stats.totalRuns, 'Số ván') + cell(`x${stats.bestCombo}`, 'Combo max') + cell(stats.totalPickups, 'Vật phẩm');
  el.rankList.innerHTML = RANKS.map((t, i) => {
    const max = RANKS[i + 1] ? `${t.min}–${RANKS[i + 1].min - 1}đ` : `${t.min}đ+`;
    const lock = has.has(t.id) ? '' : 'locked';
    return `<li class="${lock}" style="--bg-item:${t.bg};--bd-item:${t.color};--fg-item:${t.color}"><span>${t.icon}</span><div><b>${t.name}</b><small>${max} · ${t.blurb}</small></div></li>`;
  }).join('');
  el.achList.innerHTML = ACHIEVEMENTS.map(
    (a) => `<li class="${has.has(a.id) ? '' : 'locked'}"><span>${a.icon}</span><div><b>${a.name}</b><small>${a.desc}</small></div></li>`,
  ).join('');
  el.deathGrid.innerHTML = DEATH_CONTEXTS.map((c) => `<span>${CONTEXT_LABEL[c]}<b>${stats.deaths[c] ?? 0}</b></span>`).join('');
  btnResetStats.hidden = !debug.enabled;
  btnAlbum.textContent = `📖 Sổ tay cà khịa · ${totalSeen(album)}/${TOTAL_LINES}`;
  const rv = loadRivals();
  btnRivals.textContent = rv.length ? `⚔️ Sổ đối thủ · thắng ${rv.filter((r) => r.won).length}/${rv.length}` : '⚔️ Sổ đối thủ';
  renderInstallRow();
  renderSkins();
  const st = liveStreak(daily);
  el.dailyGrid.innerHTML =
    cell(daily.best, 'Best hôm nay') + cell(daily.attempts, 'Lượt hôm nay') + cell(`🔥${st}`, 'Chuỗi ngày') + cell(daily.bestStreak, 'Chuỗi dài nhất');
}

/** Ảnh xem trước skin (vẽ bằng chính Bird của game). */
function skinPreview(skin: Skin): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 120;
  const c = cv.getContext('2d')!;
  const b = new Bird();
  b.skin = skin;
  b.x = 0;
  b.y = 0;
  b.rot = -0.15;
  // canh giữa cả đuôi + mào + chân (dáng gà lệch về sau so với tâm hitbox)
  c.translate(68, 67);
  c.scale(1.68, 1.68);
  b.render(c, false);
  return cv;
}

function renderSkins(): void {
  const cur = equippedSkin(stats, daily);
  const owned = SKINS.filter((k) => isSkinUnlocked(k, stats, daily));
  el.skinCount.textContent = `(${owned.length}/${SKINS.length})`;
  el.skinGrid.replaceChildren(
    ...SKINS.map((k) => {
      const unlocked = isSkinUnlocked(k, stats, daily);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = (k.id === cur.id ? 'on' : '') + (unlocked ? '' : ' locked');
      b.setAttribute('aria-pressed', String(k.id === cur.id));
      b.setAttribute('aria-label', unlocked ? `Mặc skin ${k.name}` : `${k.name} — khóa: ${k.desc}`);
      const name = Object.assign(document.createElement('b'), { textContent: unlocked ? k.name : '🔒 ' + k.name });
      const sub = Object.assign(document.createElement('small'), { textContent: k.id === cur.id ? '✓ đang mặc' : unlocked ? 'chạm để mặc' : k.desc });
      b.append(skinPreview(k), name, sub);
      b.addEventListener('click', () => {
        if (!unlocked) {
          if (k.unlock !== 'free' && 'shop' in k.unlock) {
            const ev = k.unlock.event;
            if (!ev) return openShop('skin');
            if (eventOpen(ev)) return openShop('event');
            toast(`⏳ ${k.name}: đồ sự kiện đã hết hạn — hẹn mùa sau!`);
            return;
          }
          toast(`🔒 ${k.desc}`);
          return;
        }
        equipSkin(k.id);
        game.setSkin(k);
        sfx.unlock();
        sfx.pop();
        renderSkins();
      });
      return b;
    }),
  );
}

// ───────── PWA: cài đặt & cập nhật ─────────

const install = new InstallPrompt();
const forceInstallUI = debug.enabled && new URLSearchParams(location.search).get('install') === '1';
let updateReady = false;

function renderInstallBanner(): void {
  const show = game.state === 'ready' && install.shouldNudge(stats.totalRuns, forceInstallUI);
  pwaEl.installBanner.hidden = !show;
  pwaEl.installText.textContent = install.hint;
  pwaEl.btnInstall.hidden = install.mode !== 'prompt';
}

function renderInstallRow(): void {
  const m = install.mode;
  pwaEl.installRowText.textContent = install.hint;
  pwaEl.btnInstall2.hidden = m !== 'prompt';
}

async function doInstall(): Promise<void> {
  const ok = await install.install();
  if (ok) track('install');
  if (ok) toast('🎉 Đã cài! Mở Flap Roast từ màn hình chính nhé');
  renderInstallBanner();
  renderInstallRow();
}

install.onChange(() => {
  renderInstallBanner();
  renderInstallRow();
});
pwaEl.btnInstall.addEventListener('click', () => void doInstall());
pwaEl.btnInstall2.addEventListener('click', () => void doInstall());
pwaEl.btnInstallClose.addEventListener('click', () => {
  install.snooze();
  pwaEl.installBanner.hidden = true;
});
pwaEl.btnUpdate.addEventListener('click', () => location.reload());
pwaEl.btnUpdateClose.addEventListener('click', () => (pwaEl.updateBanner.hidden = true));

registerServiceWorker(() => {
  updateReady = true;
  // đang chơi thì đợi tới lúc thua / màn chờ mới hiện, không cắt ngang ván
  if (game.state === 'ready' || game.state === 'over') pwaEl.updateBanner.hidden = false;
});

// ───────── Mute ─────────

function renderMute(): void {
  btnMute.textContent = sfx.muted ? '🔇' : '🔊';
  btnMute.setAttribute('aria-pressed', String(sfx.muted));
  btnMute.setAttribute('aria-label', sfx.muted ? 'Bật âm thanh' : 'Tắt âm thanh');
}

function toggleMute(): void {
  sfx.unlock();
  sfx.setMuted(!sfx.muted);
  storage.set(STORAGE_KEYS.MUTED, sfx.muted);
  renderMute();
  if (!sheetSettings.hidden) renderSettings();
  if (sfx.muted) music.stop(0.1); // tắt tiếng → ngừng lên lịch nốt nhạc (đỡ tốn CPU), giữ "muốn phát" qua resume
  else if (game.state === 'playing' && !game.paused && !music.playing) music.resume();
}

// ───────── Cài đặt ─────────

function applySettings(): void {
  sfx.setVolume(settings.volume);
  sfx.setMusicVolume(settings.music);
  if (settings.music === 0) music.stop(0.1);
  else if (game.state === 'playing' && !game.paused && !music.playing) music.resume();
  setHapticsEnabled(settings.haptics);
  setMetricsEnabled(settings.stats);
  game.screen.pref = settings.motion;
  applySeason();
  A11Y.clear = settings.clear;
  // "Giảm" ép giảm cả animation giao diện; "Tự động" để CSS @media prefers-reduced-motion lo
  app.classList.toggle('reduce-motion', settings.motion === 'reduce');
}

function updateSettings(patch: Partial<typeof settings>): void {
  settings = { ...settings, ...patch };
  saveSettings(settings);
  applySettings();
  renderSettings();
}

const sw = (b: HTMLButtonElement, on: boolean) => b.setAttribute('aria-checked', String(on));

function renderSettings(): void {
  const pct = Math.round(settings.volume * 100);
  set.volume.value = String(pct);
  set.volumeVal.textContent = `${pct}%`;
  const mp = Math.round(settings.music * 100);
  set.music.value = String(mp);
  set.musicVal.textContent = mp ? `${mp}%` : 'Tắt';
  sw(set.mute, sfx.muted);
  sw(set.haptics, settings.haptics && hapticsSupported);
  set.haptics.disabled = !hapticsSupported;
  set.hapticsNote.textContent = hapticsSupported ? '' : isIOS ? '(iPhone chưa hỗ trợ rung từ trình duyệt)' : '(thiết bị này không hỗ trợ)';
  set.motion.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === settings.motion)));
  set.motionNote.textContent =
    settings.motion === 'auto'
      ? game.screen.isReduced
        ? 'Đang giảm theo cài đặt hệ thống (Giảm chuyển động).'
        : 'Theo cài đặt "Giảm chuyển động" của máy.'
      : settings.motion === 'reduce'
        ? 'Rung còn ~12%, chớp mờ hơn, tắt animation giao diện.'
        : 'Luôn đầy đủ hiệu ứng (bỏ qua cài đặt hệ thống).';
  sw(set.ghost, settings.ghost);
  sw(set.clear, settings.clear);
  set.statsRow.hidden = !leaderboardEnabled();
  const blocked = privacySignal();
  sw(set.stats, settings.stats && !blocked);
  set.stats.disabled = blocked;
  if (blocked) set.statsNote.textContent = '(đang tắt theo yêu cầu "không theo dõi" của trình duyệt)';
  set.version.textContent = `Flap Roast v${__APP_VERSION__} · build ${__BUILD_TIME__}`;
}

let wipeArmed = 0;
function onWipe(): void {
  if (!wipeArmed) {
    set.wipe.classList.add('confirm');
    set.wipe.textContent = '⚠️ Chạm lần nữa để xoá';
    wipeArmed = window.setTimeout(() => {
      wipeArmed = 0;
      set.wipe.classList.remove('confirm');
      set.wipe.textContent = '🗑 Xoá dữ liệu';
    }, 3000);
    return;
  }
  clearTimeout(wipeArmed);
  resetStats();
  clearRecentLines();
  storage.remove(STORAGE_KEYS.MUTED);
  location.reload(); // khởi động lại sạch sẽ
}

// ───────── Trợ năng & luyện tập (Phase 11) ─────────

/** Đọc cho trình đọc màn hình (VoiceOver / TalkBack) qua vùng aria-live. */
let announceTimer = 0;
function announce(msg: string): void {
  clearTimeout(announceTimer);
  srLive.textContent = '';
  // xoá rồi ghi lại → đọc lại kể cả khi trùng câu trước
  announceTimer = window.setTimeout(() => (srLive.textContent = msg), 60);
}

function setPractice(on: boolean, announceIt = true): void {
  practice = { ...practice, on };
  savePractice(practice);
  game.setPractice(on ? practice.stage : null);
  if (on && mode !== 'normal') setMode('normal', false);
  renderModeUI();
  if (!announceIt) return;
  sfx.unlock();
  sfx.pop();
  toast(on ? `🐢 Luyện tập: ${practiceLabel(practice)} — không tính điểm` : '🎮 Đã tắt luyện tập');
}

function renderPracticeSheet(): void {
  pr.speed.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.v) === practice.speed)));
  pr.stage.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.v) === practice.stage)));
  const st = STAGES[practice.stage];
  pr.stageNote.textContent = `${st.label} — ${st.tagline} (bắt đầu với ${st.minScore} điểm)`;
  pr.go.textContent = practice.on ? '✓ Lưu & chơi tiếp' : '🐢 Bật luyện tập';
  pr.stop.hidden = !practice.on;
}

function openPractice(): void {
  if (!pr.stage.childElementCount) {
    pr.stage.append(
      ...STAGES.map((st, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = String(i + 1);
        b.title = st.label;
        b.dataset.v = String(i);
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-label', `Stage ${i + 1}: ${st.label}`);
        return b;
      }),
    );
  }
  renderPracticeSheet();
  openSheet(sheetPractice);
}

pr.btn.addEventListener('click', openPractice);
pr.edit.addEventListener('click', openPractice);
pr.off.addEventListener('click', () => setPractice(false));
pr.speed.addEventListener('click', (e) => {
  const v = Number((e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]')?.dataset.v);
  if (!PRACTICE_SPEEDS.includes(v as (typeof PRACTICE_SPEEDS)[number])) return;
  practice = { ...practice, speed: v };
  savePractice(practice);
  renderPracticeSheet();
  renderModeUI();
});
pr.stage.addEventListener('click', (e) => {
  const v = Number((e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]')?.dataset.v);
  if (!(v >= 0 && v < STAGES.length)) return;
  practice = { ...practice, stage: v };
  savePractice(practice);
  if (practice.on) game.setPractice(v);
  renderPracticeSheet();
  renderModeUI();
});
pr.go.addEventListener('click', () => {
  closeSheets();
  setPractice(true);
});
pr.stop.addEventListener('click', () => {
  closeSheets();
  setPractice(false);
});

// ───────── Ải thử thách (Phase 16) ─────────

const SHARE_BTN_HTML = btnShare.innerHTML;

/** Ở Game Over của ải: nút "Thách bạn" đổi thành "Ải tiếp" (hoặc "Chọn ải" nếu chưa mở). */
function renderShareBtn(q: QuestDef | null): void {
  if (!q) {
    btnShare.innerHTML = SHARE_BTN_HTML;
    btnShare.removeAttribute('aria-label');
    return;
  }
  const next = nextQuest(campaign, q.id);
  btnShare.innerHTML = next ? '▶<span>Ải tiếp</span>' : '🗺️<span>Chọn ải</span>';
  btnShare.setAttribute('aria-label', next ? `Sang ải ${questIndex(next.id) + 1}: ${next.name}` : 'Mở danh sách ải');
}

function onQuestNext(): void {
  const cur = currentQuest();
  const next = cur ? nextQuest(campaign, cur.id) : null;
  if (!next) return openQuest();
  chooseQuest(next.id);
}

/** Chọn ải → vào chế độ ải, về màn chờ để xem mốc sao trước khi bay. */
function chooseQuest(id: string): void {
  if (!isUnlocked(campaign, id)) return;
  campaign = selectQuest(campaign, id);
  saveCampaign(campaign);
  closeSheets();
  setMode('quest');
  if (game.state === 'over') game.reset();
}

function renderQuestSheet(): void {
  const total = totalStars(campaign);
  qEl.total.innerHTML = `⭐ <b>${total}</b> / ${MAX_STARS} sao${total === MAX_STARS ? ' · 👑 Trọn bộ!' : ''}`;
  const cur = mode === 'quest' ? campaign.current : null;
  qEl.grid.replaceChildren(
    ...QUESTS.map((q, i) => {
      const open = isUnlocked(campaign, q.id);
      const got = campaign.stars[q.id] ?? 0;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `quest-card${got === 3 ? ' full' : ''}${q.id === cur ? ' on' : ''}`;
      b.dataset.q = q.id;
      b.disabled = !open;
      if (q.id === cur) b.setAttribute('aria-current', 'true');
      b.setAttribute('aria-label', open ? `Ải ${i + 1}: ${q.name}, ${got} trên 3 sao. ${q.tip}` : `Ải ${i + 1}: khóa — cần 1 sao ở ải ${i}`);
      b.innerHTML =
        `<span class="qn">${i + 1}</span><span class="qi" aria-hidden="true">${open ? q.icon : '🔒'}</span><b>${q.name}</b>` +
        `<span class="qs" aria-hidden="true">${starText(got)}</span>` +
        `<small>${open ? (campaign.best[q.id] ? `best ${campaign.best[q.id]} · ` : '') + q.stars.join('/') + ' ống' : `1⭐ ải ${i} để mở`}</small>`;
      return b;
    }),
  );
}

function openQuest(): void {
  renderQuestSheet();
  openSheet(sheetQuest);
  const focus = qEl.grid.querySelector<HTMLButtonElement>('.quest-card.on') ?? qEl.grid.querySelector<HTMLButtonElement>(`[data-q="${suggestQuest(campaign).id}"]`);
  focus?.scrollIntoView({ block: 'nearest' });
}

qEl.btn.addEventListener('click', openQuest);
qEl.edit.addEventListener('click', openQuest);
qEl.off.addEventListener('click', () => {
  setMode('normal', false);
  sfx.unlock();
  sfx.pop();
  toast('🎮 Đã thoát ải — về chế độ thường');
});
qEl.grid.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-q]');
  if (b && !b.disabled) chooseQuest(b.dataset.q!);
});

// ───────── Sao lưu / khôi phục (Phase 10) ─────────

let backupNow: BackupFile | null = null;
let restoreCandidate: BackupFile | null = null;
let restoreArmed = 0;
const fmtDate = (t: number) => (t ? new Date(t).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '?');

function openBackup(): void {
  backupNow = createBackup();
  const sm = summarize(backupNow);
  bk.code.value = backupToCode(backupNow);
  bk.info.textContent = `(Best ${sm.best} · Lv ${sm.level} · ${sm.runs} ván)`;
  bk.input.value = '';
  setRestoreCandidate(null, '');
  openSheet(sheetBackup);
}

function setRestoreCandidate(b: BackupFile | null, msg: string, bad = false): void {
  restoreCandidate = b;
  bk.preview.hidden = !msg;
  bk.preview.textContent = msg;
  bk.preview.classList.toggle('bad', bad);
  clearTimeout(restoreArmed);
  restoreArmed = 0;
  bk.go.classList.remove('confirm');
  bk.go.textContent = '♻️ Khôi phục';
  bk.go.disabled = !b;
}

function checkRestoreInput(): void {
  const text = bk.input.value;
  if (!text.trim()) return setRestoreCandidate(null, '');
  try {
    const b = parseBackup(text);
    const sm = summarize(b);
    setRestoreCandidate(b, `✅ Bản sao lưu lúc ${fmtDate(sm.at)}: Best ${sm.best} · Lv ${sm.level} · ${sm.runs} ván`);
  } catch (e) {
    setRestoreCandidate(null, `⚠️ ${e instanceof BackupError ? e.message : 'Mã không hợp lệ'}`, true);
  }
}

function onRestore(): void {
  if (!restoreCandidate) return;
  if (!restoreArmed) {
    bk.go.classList.add('confirm');
    bk.go.textContent = '⚠️ Chạm lần nữa — ghi đè';
    restoreArmed = window.setTimeout(() => setRestoreCandidate(restoreCandidate, bk.preview.textContent ?? ''), 3500);
    return;
  }
  clearTimeout(restoreArmed);
  if (restoreBackup(restoreCandidate)) location.reload();
  else setRestoreCandidate(null, '⚠️ Máy hết dung lượng lưu trữ — dữ liệu cũ vẫn giữ nguyên', true);
}

bk.open.addEventListener('click', openBackup);
bk.copy.addEventListener('click', async () => {
  sfx.unlock();
  if (await copyText(bk.code.value)) {
    sfx.pop();
    toast(
      bk.code.value.length > CODE_LONG
        ? '📋 Đã sao chép. Mã khá dài, gửi tin nhắn dễ bị cắt: nên bấm Tải file để giữ'
        : '📋 Đã sao chép mã — dán vào Ghi chú hoặc tự nhắn cho mình để giữ',
    );
  } else {
    bk.code.focus();
    bk.code.select();
    toast('Chọn toàn bộ mã rồi bấm Sao chép');
  }
});
bk.file.addEventListener('click', () => {
  if (!backupNow) return;
  downloadBlob(new Blob([JSON.stringify(backupNow)], { type: 'application/json' }), `flap-roast-saoluu-${dateKey()}.json`);
  toast('⬇️ Đã tải file sao lưu');
});
bk.input.addEventListener('input', checkRestoreInput);
bk.pick.addEventListener('click', () => bk.fileInput.click());
bk.fileInput.addEventListener('change', async () => {
  const f = bk.fileInput.files?.[0];
  bk.fileInput.value = '';
  if (!f) return;
  if (f.size > 1024 * 1024) return setRestoreCandidate(null, '⚠️ File quá lớn', true);
  bk.input.value = (await f.text()).trim();
  checkRestoreInput();
});
bk.go.addEventListener('click', onRestore);

// ───────── Game ─────────

const ctx = canvas.getContext('2d', { alpha: false });
if (!ctx) throw new Error('Canvas 2D không được hỗ trợ');
const game = new Game(ctx, sfx, {
  onStateChange,
  onGameOver,
  onPauseChange,
  haptic,
  onStage: (i) => {
    music.setStage(i);
    syncSky();
    announce(`Stage ${i + 1}: ${STAGES[i]?.label ?? ''}`);
  },
  onBeatTarget: () => announce('Đã vượt điểm mục tiêu!'),
  onQuestStar: (n) => announce(`Đạt ${n} sao!`),
  onReplay,
}, debug);
game.hints = hintStore;
game.setSkin(equippedSkin(stats, daily));
game.setTrail(currentTrail(wallet).style);
greetSeason();
setMode(mode, false);
game.setPractice(practice.on ? practice.stage : null);
renderModeUI();
applySettings();
booted = true;
// dấu hiệu "đã khởi động xong" cho kiểm thử e2e (cả bản dev lẫn bản build)
document.documentElement.dataset.booted = '1';
syncSky();
if (incomingVs && challenge) setTimeout(() => ambientToast(() => (challenge ? vsGreeting(challenge) : null), challenge?.taunt ? 4200 : 3200), 400);
game.setGhost(settings.ghost ? loadGhost() : null);
renderMute();
renderReady();
renderInstallBanner();
if (!incomingVs) maybeGreetWeekly();
if (DEBUG_ALLOWED) installDebugUI(app, game, debug, (msg) => toast(msg, 1400)); // bản phát hành: bị loại khỏi bundle
if (import.meta.env.DEV) {
  // truy cập từ console: meta.stats(), meta.recent(), meta.missions(), meta.xp(500), meta.reset()
  const meta = {
    stats: () => stats,
    daily: () => daily,
    recent: () => recentLines(),
    missions: () => slots(loadMissions()).map((m) => `${m.done ? '✓' : '·'} ${missionText(m.def)} ${m.prog}/${m.def.target}`),
    /** meta.fullDays(7) → đặt số ngày xong 3 nhiệm vụ để test bộ câu thoại */
    fullDays: (n: number) => {
      voice = { ...voice, fullDays: Math.max(0, Math.floor(n)), lastFullDate: null };
      saveVoice(voice);
      return activePacks(voice).map((p) => p.name);
    },
    /** meta.coins(500) → cộng xu để test cửa hàng */
    coins: (n: number) => {
      wallet = earn(wallet, n);
      saveWallet(wallet);
      renderCoins(true);
      return wallet.coins;
    },
    /** meta.xp(500) → cộng XP để test lên cấp / skin theo cấp */
    xp: (n: number) => {
      const g = addXp(n);
      renderReady();
      game.setSkin(equippedSkin(stats, daily));
      return g.after;
    },
    reset: () => {
      resetStats();
      clearRecentLines();
      stats = loadStats();
      daily = loadDaily();
      game.setSkin(equippedSkin(stats, daily));
      setMode('normal', false);
      renderReady();
      return stats;
    },
  };
  Object.assign(window, { game, debug, meta, music });
}

/**
 * Trần độ phân giải canvas. Màn 3x (nhiều máy Android rẻ) → vẽ ở 2x: ít hơn 2,25 lần số pixel phải tô mỗi khung,
 * hình hoạt hoạ gần như không khác. Đổi ở đây nếu muốn nét hơn (3) hoặc nhẹ hơn nữa (1.5).
 */
const MAX_DPR = 2;
/** trạng thái phát hiện máy yếu (watchPerf bên dưới) — khai báo trước resize() vì resize chạy ngay khi tải */
const perf = { frames: 0, ms: 0, slow: 0, strikes: 0, lite: false };
/**
 * Máy yếu (tự phát hiện khung chậm kéo dài, xem watchPerf): hạ tiếp còn 1,5 → ít hơn ~44% pixel phải tô mỗi khung
 * so với 2x. Hình vẫn nét ở cỡ chữ / nét vẽ của game; chỉ áp dụng khi máy thật sự không kịp 60 fps.
 */
const MAX_DPR_LITE = 1.5;

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, perf.lite ? MAX_DPR_LITE : MAX_DPR);
  const rect = app.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width * dpr));
  const h = Math.max(1, Math.round(rect.height * dpr));
  // chỉ gán khi đổi thật: gán width/height luôn cấp phát lại bộ đệm canvas (giật khi thanh địa chỉ iOS co/giãn)
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  game.setScale(canvas.width / WORLD.W);
  game.render();
}
/** Máy để cỡ chữ hệ thống lớn (WebView của Zalo… phóng mọi chữ) → tên game 1 dòng tràn hai bên: co lại cho vừa khung. */
const titleEl = screenReady.querySelector<HTMLElement>('.title')!;
function fitTitle(): void {
  titleEl.style.fontSize = '';
  const max = app.clientWidth * 0.94;
  const range = document.createRange();
  range.selectNodeContents(titleEl);
  const spans = [titleEl.scrollWidth, range.getBoundingClientRect().width]; // khối bị bó theo khung thì bề rộng chữ mới là thật
  const w = Math.max(...spans);
  if (max > 0 && w > max) titleEl.style.fontSize = `${((parseFloat(getComputedStyle(titleEl).fontSize) * max) / w).toFixed(2)}px`;
}
new ResizeObserver(() => {
  resize();
  fitTitle();
}).observe(app);
resize();
// dựng sẵn cảnh các stage sau lúc rảnh → lên stage lần đầu không khựng
warmScenery((fn) => void setTimeout(fn, 250));

/**
 * Ống và cảnh nền là ảnh dựng sẵn trong canvas phụ. Khi app nằm nền, điện thoại có thể thu hồi bộ nhớ đồ hoạ và trả lại
 * canvas TRẮNG mà không báo (iOS), hoặc báo contextrestored (Android) → ống tàng hình. Quay lại thì dựng mới hết, chỉ vài chục ms.
 */
function rebuildArt(): void {
  dropTubes();
  dropScenery();
  warmScenery((fn) => void setTimeout(fn, 250));
}
canvas.addEventListener('contextrestored', rebuildArt);
window.addEventListener('pageshow', (e) => e.persisted && rebuildArt());

// ───────── Input ─────────

function press(): void {
  sfx.unlock();
  game.input();
}

// PointerEvent: phản hồi ngay lúc chạm xuống (không đợi click ~100–300ms), dùng chung chuột / cảm ứng / bút.
// Chạm vào nút UI (Mute, Pause, Share, Chơi lại, Debug…) hoặc banner/bảng KHÔNG tính là vỗ cánh.
function onTapDown(e: PointerEvent): void {
  const target = e.target as HTMLElement;
  if (target.closest('button, .debug-panel, .sheet, .toast, .pwa-banner')) return; // UI tự xử lý
  if (game.state === 'ready' && inUiStrip(e)) return; // chạm hụt cạnh nút tiện ích ở màn chờ → không bắt đầu ván
  if (game.replaying) {
    // đang quay clip: chạm nhầm không được huỷ — chỉ nút ✕ Huỷ
    if (!clipRec) game.stopReplay();
    e.preventDefault();
    return;
  }
  if (game.state === 'over' && target.closest('.card')) return; // đọc roast không bị restart nhầm
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  e.preventDefault();
  press();
}
app.addEventListener('pointerdown', onTapDown, { passive: false });

/**
 * Màn chờ: dải hàng nút tròn trên cùng + hàng nút tiện ích dưới (kể cả khe giữa các nút) là vùng UI —
 * chạm hụt vào đó KHÔNG bắt đầu ván. Toàn bộ phần giữa (quanh chim) vẫn là vùng chơi.
 */
function inUiStrip(e: PointerEvent): boolean {
  const a = app.getBoundingClientRect();
  // bên cạnh khung (nửa màn kia của máy gập kiểu quyển sách) là bàn chạm, không phải dải nút
  if (e.clientX < a.left || e.clientX > a.right) return false;
  const top = (btnMute.getBoundingClientRect().bottom || a.top) - a.top;
  if (e.clientY - a.top <= top + 6) return true;
  // hàng nút dưới + chip chế độ có nút chữ nhỏ (Luyện tập: Chỉnh / ✕ Tắt, Ải: Đổi ải / ✕ Thoát, Thách đấu: ✕ Bỏ):
  // chạm hụt quanh các nút đó không được vô tình bắt đầu ván
  for (const el of document.querySelectorAll<HTMLElement>('#screen-ready .ready-row, #screen-ready .vs-chip:not([hidden])')) {
    const r = el.getBoundingClientRect();
    if (r.height > 0 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6 && e.clientX >= r.left - 6 && e.clientX <= r.right + 6) return true;
  }
  return false;
}

// Nút tiện ích (Mute, Daily, Cài đặt, Pause, hàng nút màn chờ…): chặn nổi bọt ngay ở nút →
// pointerdown không bao giờ tới vùng chơi, kể cả khi sau này có thêm listener ở #app / document.
for (const b of app.querySelectorAll<HTMLButtonElement>('.icon-btn, #screen-ready button')) {
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
}
// Nhãn gợi ý chạm: máy có chuột / không cảm ứng → “CLICK · SPACE”, điện thoại → “TAP”
game.tapCue.desktop = matchMedia('(hover: hover) and (pointer: fine)').matches;
// màn dài: phần thừa trên / dưới khung game (nền trời / đất) cũng vỗ cánh được
document.addEventListener(
  'pointerdown',
  (e) => {
    if ((e.target === document.body || e.target === document.documentElement) && !isSheetOpen()) onTapDown(e);
  },
  { passive: false },
);

/** Phím Tab chạy vòng trong bảng đang mở, không rơi ra các nút nằm khuất phía sau. */
function trapTab(e: KeyboardEvent): void {
  const sheet = ALL_SHEETS.find((s) => !s.hidden);
  if (!sheet) return;
  const stops = [...sheet.querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary, video[controls], [tabindex="0"]')].filter(
    (x) => !(x as HTMLButtonElement).disabled && x.tabIndex >= 0 && x.getClientRects().length > 0,
  );
  if (!stops.length) return;
  const first = stops[0];
  const last = stops[stops.length - 1];
  const cur = document.activeElement;
  const inside = !!cur && sheet.contains(cur);
  if (inside && cur !== (e.shiftKey ? first : last)) return; // còn ở giữa → để trình duyệt tự chuyển
  e.preventDefault();
  (e.shiftKey ? last : first).focus();
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab') return trapTab(e);
  // phím tắt của trình duyệt (Ctrl+R tải lại, Ctrl+P in…) không phải phím của game
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  // đang gõ tên / góp ý → không coi phím là điều khiển game (Space, M, P…); riêng Esc vẫn đóng bảng
  if ((e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) {
    if (e.code === 'Escape' && isSheetOpen()) closeSheets();
    return;
  }
  if (isSheetOpen()) {
    if (e.code === 'Escape') closeSheets();
    return; // không cho Space restart khi đang xem bảng
  }
  if (game.replaying) {
    if (e.code !== 'Escape' && (e.target as HTMLElement).closest?.('button')) return; // Enter/Space trên nút 🎬 / ✕
    if ((e.code === 'Escape' || (!clipRec && (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyR'))) && !e.repeat) {
      e.preventDefault();
      game.stopReplay();
    }
    return;
  }
  if (e.code === 'KeyR' && game.state === 'over' && !e.repeat) {
    e.preventDefault();
    openReplay();
    return;
  }
  if ((e.code === 'KeyP' || e.code === 'Escape') && game.state === 'playing') {
    e.preventDefault();
    sfx.unlock();
    game.togglePause();
    return;
  }
  const onButton = (e.target as HTMLElement).closest?.('button') && (e.target as HTMLElement) !== btnRetry;
  // nút đang focus (vd vừa bấm 🔇) không được "nuốt" phím Space dùng để vỗ cánh
  if (e.code === 'Space' && onButton) (document.activeElement as HTMLElement | null)?.blur();
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || (e.code === 'Enter' && game.state === 'over' && !onButton)) {
    e.preventDefault();
    if (!e.repeat) press();
  } else if (e.code === 'KeyM') {
    toggleMute();
  }
});

btnMute.addEventListener('click', toggleMute);
btnMode.addEventListener('click', () => setMode(mode === 'daily' ? 'normal' : 'daily'));
btnSettings.addEventListener('click', () => {
  renderSettings();
  openSheet(sheetSettings);
});
set.volume.addEventListener('input', () => {
  updateSettings({ volume: Number(set.volume.value) / 100 });
  if (sfx.muted && settings.volume > 0) toggleMute();
});
set.volume.addEventListener('change', () => {
  sfx.unlock();
  sfx.coin(0); // nghe thử
});
set.music.addEventListener('input', () => updateSettings({ music: Number(set.music.value) / 100 }));
set.mute.addEventListener('click', toggleMute);
vsEl.quit.addEventListener('click', () => {
  clearChallenge();
  challenge = null;
  setMode('normal', false);
  sfx.unlock();
  sfx.pop();
  toast('Đã bỏ thách đấu — về chế độ thường');
});
set.haptics.addEventListener('click', () => {
  updateSettings({ haptics: !settings.haptics });
  haptic('ui');
});
set.motion.addEventListener('click', (e) => {
  const v = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-v]')?.dataset.v as MotionPref | undefined;
  if (v) {
    updateSettings({ motion: v });
    if (v !== 'reduce') game.screen.play('stageUp'); // xem thử mức rung
  }
});
set.stats.addEventListener('click', () => updateSettings({ stats: !settings.stats }));
set.clear.addEventListener('click', () => {
  updateSettings({ clear: !settings.clear });
  toast(settings.clear ? '♿ Bật tương phản cao' : 'Tắt tương phản cao');
});
set.ghost.addEventListener('click', () => {
  updateSettings({ ghost: !settings.ghost });
  game.setGhost(settings.ghost ? loadGhost() : null);
});
set.hints.addEventListener('click', () => {
  hintsSeen.clear();
  storage.remove(STORAGE_KEYS.HINTS);
  toast('💡 Gợi ý sẽ hiện lại ở ván tới');
});
set.wipe.addEventListener('click', onWipe);
btnLb.addEventListener('click', openLeaderboard);
misEl.readyProg.addEventListener('click', openMissions);
misEl.overProg.addEventListener('click', openMissions);
misEl.list.addEventListener('click', onReroll);
misEl.voicePacks.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-pack]');
  if (!b || b.disabled) return;
  voice = togglePack(voice, b.dataset.pack!);
  saveVoice(voice);
  sfx.unlock();
  sfx.pop();
  renderVoicePacks();
});
lbEl.tabs.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-tab]')?.dataset.tab as LbTab | undefined;
  if (t && t !== lbTab) {
    lbTab = t;
    void renderLb();
  }
});
lbEl.body.addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-retry]')) void renderLb();
});
lbEl.form.addEventListener('submit', (e) => void onRename(e));

/**
 * Mở game ở 2 tab (vd. bấm link thách đấu khi tab cũ còn đó): tab này giữ tiến độ trong bộ nhớ, nếu không cập nhật
 * thì ván kế tiếp sẽ ghi đè kỷ lục / xu / XP vừa kiếm ở tab kia. Sự kiện 'storage' chỉ bắn khi tab KHÁC ghi dữ liệu.
 */
let adoptTimer = 0;
function adoptFromOtherTab(key: string | null): void {
  const is = (k: string) => key === null || key === k;
  if (is(STORAGE_KEYS.STATS)) stats = loadStats();
  if (is(STORAGE_KEYS.DAILY)) daily = loadDaily();
  if (is(PROFILE_KEY)) profile = loadProfile();
  if (is(WALLET_KEY)) wallet = loadWallet();
  if (is(PROGRESS_KEY)) forgetXpCache();
  if (is(ALBUM_KEY)) album = loadAlbum();
  if (is(VOICE_KEY)) voice = loadVoice();
  if (is(TAUNT_KEY)) tauntState = loadTaunt();
  if (is(CAMPAIGN_KEY)) campaign = { ...loadCampaign(), current: campaign.current }; // giữ ải đang chọn ở tab này
  if (is(CHALLENGE_KEY)) {
    const c = loadChallenge();
    if (c && c.key === challenge?.key) challenge = c; // link khác thì tab này vẫn chơi thách đấu của mình
  }
  if (is(STORAGE_KEYS.SETTINGS)) {
    settings = loadSettings();
    applySettings();
  }
  clearTimeout(adoptTimer);
  adoptTimer = window.setTimeout(() => game.state === 'ready' && renderReady(), 50);
}
window.addEventListener('storage', (e) => {
  if (e.key === null || e.key.startsWith(KEY_PREFIX)) adoptFromOtherTab(e.key);
});

// gửi lại điểm đang chờ: lúc mở game, khi có mạng lại, khi quay lại tab
const tryFlush = async () => {
  if (!leaderboardEnabled()) return;
  // tên trước, điểm sau: tên bị từ chối thì trả về tên cũ, điểm đang chờ không bị vạ lây
  const r = await flushRename();
  if (r === 'later') return;
  if (r === 'rejected') {
    const bad = profile.name;
    profile = loadProfile();
    lbEl.name.value = profile.name;
    toast(`⚠️ Tên “${bad}” không được nhận, đã về tên cũ “${profile.name}”`, 3200);
  }
  if (!pendingCount()) return;
  const n = await flush();
  if (n > 0) toast(`🌐 Đã gửi ${n} điểm đang chờ lên bảng xếp hạng`);
};
window.addEventListener('online', tryFlush);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void tryFlush());
// sang ngày mới khi game vẫn mở: kiểm trước khi lần chạm / phím kịp bắt đầu ván (window + capture = chạy đầu tiên)
for (const type of ['pointerdown', 'touchstart', 'keydown', 'focus', 'pageshow'] as const) window.addEventListener(type, syncDay, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && syncDay());
setInterval(syncDay, 5000); // màn hình để sáng, không ai chạm → vẫn tự sang ngày mới (chỉ so 1 chuỗi ngày, rất nhẹ)
setTimeout(tryFlush, 1500);
// thống kê ẩn danh: đếm lượt vào, gửi sau khi game đã chạy êm, khi rời tab và mỗi 5 phút
trackVisit(stats.totalRuns > 0, isStandalone());
if (incomingVs) track('from_vs');
setTimeout(() => void flushMetrics(), 4000);
setInterval(() => void flushMetrics(), 300_000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flushMetrics());
btnPause.addEventListener('click', () => {
  sfx.unlock();
  game.togglePause();
});
btnRetry.addEventListener('click', () => {
  sfx.unlock();
  if (game.canRetry) game.restart();
});
btnReroll.addEventListener('click', () => {
  showRoast();
  // đổi câu: dòng chữ "đóng dấu" lại + tiếng cộp nhỏ
  el.roastText.classList.remove('restamp');
  void el.roastText.offsetWidth;
  el.roastText.classList.add('restamp');
  sfx.stamp();
});
btnShare.addEventListener('click', () => (last?.mode === 'quest' ? onQuestNext() : void onShare()));
btnCard.addEventListener('click', () => void openCard());
btnCardShare.addEventListener('click', () => void onCardShare());
btnCardDl.addEventListener('click', onCardDownload);
btnBadges.addEventListener('click', () => {
  renderBadgesSheet();
  openSheet(sheetBadges);
});
btnResetStats.addEventListener('click', () => {
  if (!confirm('Xoá Best, thống kê, huy hiệu và lịch sử câu thoại?')) return;
  resetStats();
  clearRecentLines();
  album = loadAlbum();
  stats = loadStats();
  daily = loadDaily();
  game.setSkin(equippedSkin(stats, daily));
  setMode('normal', false);
  renderBadgesSheet();
  renderReady();
  toast('🗑 Đã xoá dữ liệu');
});
for (const s of ALL_SHEETS) {
  s.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === s || t.closest('[data-close]')) closeSheets();
  });
}
el.manualText.addEventListener('focus', () => el.manualText.select());

// Chặn scroll / pull-to-refresh / zoom / menu chuột phải trong lúc chơi — trừ vùng cuộn của bảng/thẻ
document.addEventListener(
  'touchmove',
  (e) => {
    if ((e.target as HTMLElement).closest?.('.sheet-card, .card')) return;
    e.preventDefault();
  },
  { passive: false },
);
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false }); // iOS double-tap zoom
document.addEventListener('contextmenu', (e) => {
  if ((e.target as HTMLElement).closest?.('#card-img, textarea')) return; // cho phép nhấn giữ lưu ảnh
  e.preventDefault();
});

// ───────── Loop (fixed timestep) ─────────

let lastT = performance.now();
let acc = 0;
/**
 * Phát hiện máy yếu: trong lúc đang chơi, nếu ≥ 1/2 số khung chậm hơn 25ms (< 40fps) ở 2 đợt đo liên tiếp
 * (mỗi đợt 90 khung, hoặc 2,5s nếu máy chậm tới mức chưa đủ 90 khung) → bật chế độ nhẹ cho hiệu ứng rung. Chỉ bật một chiều trong phiên (không bật/tắt qua lại).
 */
function watchPerf(gapMs: number): void {
  if (perf.lite || game.state !== 'playing' || game.paused || gapMs > 250) return; // khung > 250ms = vừa quay lại app, không tính
  perf.frames++;
  if (gapMs > 25) perf.slow++;
  perf.ms += gapMs;
  if (perf.frames < 90 && perf.ms < 2500) return;
  // khung nhanh / chậm xen kẽ (trình duyệt vẽ dồn) làm số khung chậm chưa tới một nửa → xét thêm trung bình (> 28ms ≈ dưới 36 fps)
  perf.strikes = perf.slow * 2 >= perf.frames || perf.ms / perf.frames > 28 ? perf.strikes + 1 : 0;
  perf.frames = perf.slow = perf.ms = 0;
  if (perf.strikes >= 2) {
    perf.lite = true;
    game.screen.lite = true;
    resize(); // canvas nhỏ lại ngay (trần DPR máy yếu)
  }
}
if (import.meta.env.DEV) Object.assign(window, { perf });

/**
 * Đo khung hình cho dòng debug (chỉ khi ?debug=1): FPS trung bình + khung tệ nhất trong ~2s gần nhất.
 * Bộ đệm vòng cố định (Float32Array) → không cấp phát mỗi khung; chỉ dựng chuỗi 2 lần / giây.
 */
const meter = { gaps: new Float32Array(120), i: 0, n: 0, next: 0 };
function meterFrame(now: number, gapMs: number): void {
  if (gapMs > 0 && gapMs < 1000) {
    meter.gaps[meter.i] = gapMs;
    meter.i = (meter.i + 1) % meter.gaps.length;
    meter.n = Math.min(meter.n + 1, meter.gaps.length);
  }
  if (now < meter.next || !meter.n) return;
  meter.next = now + 500;
  let sum = 0;
  let worst = 0;
  let slow = 0;
  for (let k = 0; k < meter.n; k++) {
    const g = meter.gaps[k];
    sum += g;
    if (g > worst) worst = g;
    if (g > 25) slow++;
  }
  const dpr = canvas.width / Math.max(1, app.getBoundingClientRect().width);
  game.perfLine = `fps ${((1000 * meter.n) / sum).toFixed(0)} · tệ nhất ${worst.toFixed(0)}ms · >25ms ${slow}/${meter.n} · dpr ${dpr.toFixed(2)}${perf.lite ? ' · MÁY YẾU' : ''}`;
}

function frame(now: number): void {
  requestAnimationFrame(frame); // hẹn khung sau TRƯỚC khi chạy: một lỗi lẻ không làm game đứng hình vĩnh viễn
  if (debug.enabled) meterFrame(now, now - lastT);
  watchPerf(now - lastT);
  const dt = Math.min(PHYSICS.MAX_FRAME_DT, Math.max(0, now - lastT) / 1000) * debug.timeScale * (game.isPractice ? practice.speed : 1);
  lastT = now;
  acc += dt;
  while (acc >= PHYSICS.STEP) {
    acc -= PHYSICS.STEP;
    game.update(PHYSICS.STEP);
  }
  game.render(acc); // vẽ bù phần thời gian lẻ → cuộn mượt ở màn 90/120/144 Hz
}
requestAnimationFrame(frame);

// Tab ẩn / chuyển app / khóa màn hình / mất focus → tự tạm dừng, tắt âm; quay lại không bị "nhảy cóc" vật lý.
function onLeave(): void {
  game.pause();
  sfx.suspend();
  // đang quay clip mà rời app → khung hình đứng yên sẽ bị ghi vào clip → huỷ luôn
  if (clipRec) game.stopReplay();
}
document.addEventListener('visibilitychange', () => {
  lastT = performance.now();
  acc = 0;
  if (document.visibilityState === 'hidden') onLeave();
  else {
    rebuildArt();
    sfx.allowResume();
  }
});
window.addEventListener('blur', () => game.pause());
// điện thoại xoay ngang → lớp nhắc xoay dọc che game → tạm dừng cho khỏi chết oan
// Nhắc "xoay dọc" chỉ khi xoay thật sự giúp được: màn điện thoại dài (cạnh ngắn < 600px, tỉ lệ ≥ 1,5).
// Máy tính bảng / cửa sổ thấp, màn trong của điện thoại gập (gần vuông) và màn ngoài nhỏ gần vuông của máy gập dọc
// → không nhắc, nút co theo khung (--tap trong styles.css). Tính lại mỗi lần gập / mở / xoay / đổi cỡ cửa sổ.
const landscapeMq = window.matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');
let isPhone = false;
function classifyScreen(): void {
  const short = Math.min(screen.width, screen.height);
  const long = Math.max(screen.width, screen.height);
  const phone = short > 0 && short < 600 && long / short >= 1.5;
  if (phone === isPhone) return;
  isPhone = phone;
  document.documentElement.classList.toggle('phone', phone);
  // vừa gập máy lại khi đang cầm ngang → lớp nhắc hiện ra ngay → tạm dừng như khi xoay
  if (phone && landscapeMq.matches) game.pause();
}
classifyScreen();
window.addEventListener('resize', classifyScreen);
screen.orientation?.addEventListener?.('change', classifyScreen);
landscapeMq.addEventListener?.('change', (e) => {
  classifyScreen();
  if (e.matches && isPhone) game.pause();
});
window.addEventListener('pagehide', onLeave);
// iOS Safari khôi phục trang từ bộ nhớ đệm (bfcache) khi vuốt quay lại: đặt lại đồng hồ, cho phép bật lại âm thanh
window.addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  lastT = performance.now();
  acc = 0;
  sfx.allowResume();
});
// Tự mở / mở lại âm thanh ở mọi thao tác (pointerdown, touchend, click, keydown — capture + passive, không chặn gì).
// iOS chỉ nhận touchend / click; sau cuộc gọi / chuyển app (state "interrupted") lần chạm kế tiếp tự resume.
sfx.installAutoUnlock(document);
window.addEventListener('focus', () => sfx.allowResume());
