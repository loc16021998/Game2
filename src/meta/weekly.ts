import { DEATH_CONTEXTS, type DeathContext } from '../game/death';
import { storage } from '../utils/storage';
import { count, isDateKey, isObj } from '../utils/validate';
import type { RunEntry } from './runlog';

/**
 * Phase 18 — BẢN TIN TUẦN: tổng kết thứ Hai → Chủ nhật (giờ máy người chơi).
 * Gộp số liệu theo tuần (không phụ thuộc nhật ký 200 ván) → không mất dữ liệu khi chơi nhiều.
 * Chỉ ván được tính như nhật ký phân tích (không debug, không luyện tập, không ải).
 */
export const WEEKLY_KEY = 'flapRoast.weekly';
/** giữ tối đa chừng này tuần (tuần này + vài tuần trước để so sánh) */
export const WEEKS_KEPT = 3;
/** tuần có ít hơn chừng này ván → không tự bật bản tin */
export const RECAP_MIN_RUNS = 3;

export interface WeekAgg {
  /** dateKey của thứ Hai đầu tuần */
  wk: string;
  runs: number;
  best: number;
  pipes: number;
  ms: number;
  picks: number;
  /** số lần phá kỷ lục cá nhân trong tuần */
  pb: number;
  /** các ngày có chơi (dateKey, ≤ 7) */
  days: string[];
  causes: Partial<Record<DeathContext, number>>;
}

export interface WeeklyState {
  weeks: WeekAgg[];
  /** tuần gần nhất đã tự bật bản tin */
  shown: string | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const keyOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** dateKey của thứ Hai (giờ địa phương) của tuần chứa thời điểm t. */
export function weekKey(t: number): string {
  const d = new Date(t);
  d.setHours(12, 0, 0, 0); // tránh lệch ngày do đổi giờ
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return keyOf(d);
}
export const dayKey = (t: number): string => keyOf(new Date(t));

/** Thứ Hai của tuần trước tuần chứa t. */
export function prevWeekKey(t: number): string {
  const d = new Date(`${weekKey(t)}T12:00:00`);
  d.setDate(d.getDate() - 7);
  return keyOf(d);
}

/** "01/12 – 07/12" */
export function weekRange(wk: string): string {
  const d = new Date(`${wk}T12:00:00`);
  const e = new Date(d);
  e.setDate(e.getDate() + 6);
  const f = (x: Date) => `${pad(x.getDate())}/${pad(x.getMonth() + 1)}`;
  return `${f(d)} – ${f(e)}`;
}

const emptyWeek = (wk: string): WeekAgg => ({ wk, runs: 0, best: 0, pipes: 0, ms: 0, picks: 0, pb: 0, days: [], causes: {} });

function cleanWeek(raw: unknown): WeekAgg | null {
  if (!isObj(raw) || !isDateKey(raw.wk)) return null;
  const causes: WeekAgg['causes'] = {};
  if (isObj(raw.causes)) for (const c of DEATH_CONTEXTS) if (raw.causes[c] !== undefined) causes[c] = count(raw.causes[c]);
  const days = Array.isArray(raw.days) ? [...new Set(raw.days.filter(isDateKey))].slice(0, 7) : [];
  return {
    wk: raw.wk,
    runs: count(raw.runs),
    best: count(raw.best, 0, 1e5),
    pipes: count(raw.pipes),
    ms: count(raw.ms, 0, 1e12),
    picks: count(raw.picks),
    pb: count(raw.pb),
    days,
    causes,
  };
}

const trim = (weeks: WeekAgg[]) => [...weeks].sort((a, b) => (a.wk < b.wk ? -1 : 1)).slice(-WEEKS_KEPT);

/** Ghép 1 ván vào tổng hợp tuần (thuần — có test). */
export function addRun(weeks: WeekAgg[], e: RunEntry, isNewBest = false): WeekAgg[] {
  const wk = weekKey(e.at);
  const out = weeks.map((w) => ({ ...w, days: [...w.days], causes: { ...w.causes } }));
  let w = out.find((x) => x.wk === wk);
  if (!w) {
    // ván ghi trễ thuộc tuần đã bị cắt → bỏ qua
    if (out.length >= WEEKS_KEPT && out.every((x) => x.wk > wk)) return out;
    w = emptyWeek(wk);
    out.push(w);
  }
  w.runs++;
  w.best = Math.max(w.best, e.s);
  w.pipes += e.p;
  w.ms += e.d;
  w.picks += e.k;
  if (isNewBest) w.pb++;
  const day = dayKey(e.at);
  if (!w.days.includes(day) && w.days.length < 7) w.days.push(day);
  w.causes[e.c] = (w.causes[e.c] ?? 0) + 1;
  return trim(out);
}

/** Lần đầu có tính năng: dựng lại từ nhật ký ván sẵn có (không biết lần nào phá kỷ lục → pb = 0). */
export function seedFromLog(log: readonly RunEntry[], nowMs: number): WeekAgg[] {
  const keep = new Set([weekKey(nowMs), prevWeekKey(nowMs)]);
  let weeks: WeekAgg[] = [];
  for (const e of log) if (keep.has(weekKey(e.at))) weeks = addRun(weeks, e);
  return weeks;
}

export function loadWeekly(seedLog?: () => readonly RunEntry[], nowMs = Date.now()): WeeklyState {
  const raw = storage.getJSON<unknown>(WEEKLY_KEY);
  if (raw === null && seedLog) {
    const st: WeeklyState = { weeks: seedFromLog(seedLog(), nowMs), shown: null };
    storage.setJSON(WEEKLY_KEY, st);
    return st;
  }
  if (!isObj(raw)) return { weeks: [], shown: null };
  const weeks = Array.isArray(raw.weeks) ? raw.weeks.map(cleanWeek).filter((w): w is WeekAgg => w !== null) : [];
  // trùng tuần (sửa tay) → giữ bản đầu
  const uniq = weeks.filter((w, i) => weeks.findIndex((x) => x.wk === w.wk) === i);
  return { weeks: trim(uniq), shown: isDateKey(raw.shown) ? raw.shown : null };
}

export function recordWeekRun(e: RunEntry, isNewBest: boolean): WeeklyState {
  const st = loadWeekly();
  const next = { ...st, weeks: addRun(st.weeks, e, isNewBest) };
  storage.setJSON(WEEKLY_KEY, next);
  return next;
}

export function markRecapShown(wk: string): void {
  const st = loadWeekly();
  storage.setJSON(WEEKLY_KEY, { ...st, shown: wk });
}

// ───────── Bản tin ─────────

export interface WeekTitle {
  id: string;
  icon: string;
  name: string;
  text: string;
}

export interface Recap {
  wk: string;
  range: string;
  /** true = tuần đang diễn ra (số liệu tới hiện tại) */
  live: boolean;
  runs: number;
  best: number;
  pipes: number;
  ms: number;
  picks: number;
  pb: number;
  daysActive: number;
  topCause: { key: DeathContext; n: number; pct: number } | null;
  title: WeekTitle;
  /** so với tuần trước đó (null nếu tuần trước không chơi) */
  vs: { best: number; runs: number; avg: number } | null;
  avg: number;
}

/** Danh hiệu tuần: thứ tự ưu tiên cố định, câu cà khịa nhẹ (có test). */
export function weekTitle(w: WeekAgg, prev: WeekAgg | null): WeekTitle {
  const top = topCauseOf(w);
  const days = w.days.length;
  const avg = w.runs ? w.pipes / w.runs : 0;
  const prevAvg = prev && prev.runs ? prev.pipes / prev.runs : 0;
  if (w.pb >= 2) return { id: 'pb', icon: '🚀', name: 'Kẻ phá kỷ lục', text: `Phá kỷ lục ${w.pb} lần trong một tuần. Kỷ lục cũ chưa kịp quen chỗ đã bị đuổi.` };
  if (days >= 7) return { id: 'everyday', icon: '🗓️', name: 'Chuyên cần không nghỉ', text: 'Bay đủ 7/7 ngày. Ống nước còn phải nghỉ cuối tuần, bạn thì không.' };
  if (prev && prev.runs >= RECAP_MIN_RUNS && prevAvg > 0 && avg >= prevAvg * 1.25 && w.runs >= RECAP_MIN_RUNS)
    return { id: 'up', icon: '📈', name: 'Lên tay thấy rõ', text: 'Trung bình mỗi ván qua nhiều ống hơn hẳn tuần trước. Ống bắt đầu sợ rồi đó.' };
  if (top && top.pct >= 0.35 && w.runs >= 5) {
    switch (top.key) {
      case 'greedy_fail':
        return { id: 'greedy', icon: '🤑', name: 'Thánh tham của tuần', text: 'Thấy đồ là lao, lao là… thôi khỏi nói. Tuần sau thử nhịn một món xem sao.' };
      case 'hit_trap':
        return { id: 'trap', icon: '🪤', name: 'Khách quen của bẫy', text: 'Ống lừa nào cũng tin. Ngây thơ cũng là một loại dễ thương.' };
      case 'hit_moving':
        return { id: 'moving', icon: '↕️', name: 'Bạn thân ống di động', text: 'Ống chạy lên chạy xuống, bạn chạy thẳng vào. Nhìn mũi tên trên nắp ống nha.' };
      case 'fell_bottom':
        return { id: 'ground', icon: '⬇️', name: 'Người yêu mặt đất', text: 'Đất có gì mà ghé hoài vậy? Chạm sớm hơn một nhịp thôi.' };
      case 'hit_ceiling':
        return { id: 'ceiling', icon: '⬆️', name: 'Thích bay cao', text: 'Trần nhà đâu có thưởng gì. Vỗ thưa tay lại chút.' };
      case 'hit_static':
        return { id: 'static', icon: '🧱', name: 'Thợ thử độ cứng ống', text: 'Ống đứng yên mà vẫn trúng — ống cũng bất ngờ lắm.' };
    }
  }
  if (w.runs >= 100) return { id: 'grind', icon: '🔁', name: 'Cày không biết mệt', text: `${w.runs} ván một tuần. Ngón tay ổn không đó?` };
  return { id: 'flyer', icon: '🐦', name: 'Chim chăm bay', text: 'Tuần này vẫn đều tay. Chưa ai cà khịa được — tuần sau thì chưa chắc.' };
}

function topCauseOf(w: WeekAgg): Recap['topCause'] {
  let best: Recap['topCause'] = null;
  for (const c of DEATH_CONTEXTS) {
    const n = w.causes[c] ?? 0;
    if (n > 0 && (!best || n > best.n)) best = { key: c, n, pct: w.runs ? n / w.runs : 0 };
  }
  return best;
}

export function buildRecap(w: WeekAgg, prev: WeekAgg | null, live: boolean): Recap {
  const p = prev && prev.runs > 0 ? prev : null;
  const avg = w.runs ? w.pipes / w.runs : 0;
  return {
    wk: w.wk,
    range: weekRange(w.wk),
    live,
    runs: w.runs,
    best: w.best,
    pipes: w.pipes,
    ms: w.ms,
    picks: w.picks,
    pb: w.pb,
    daysActive: w.days.length,
    topCause: topCauseOf(w),
    title: weekTitle(w, p),
    vs: p ? { best: w.best - p.best, runs: w.runs - p.runs, avg: avg - p.pipes / p.runs } : null,
    avg,
  };
}

const findWeek = (st: WeeklyState, wk: string) => st.weeks.find((w) => w.wk === wk) ?? null;
const weekBefore = (wk: string) => prevWeekKey(new Date(`${wk}T12:00:00`).getTime());

/** Bản tin tuần trước (đã xong) và tuần này (đang chạy). */
export function recaps(st: WeeklyState, nowMs = Date.now()): { last: Recap | null; current: Recap | null } {
  const curWk = weekKey(nowMs);
  const lastWk = prevWeekKey(nowMs);
  const cur = findWeek(st, curWk);
  const last = findWeek(st, lastWk);
  return {
    last: last && last.runs > 0 ? buildRecap(last, findWeek(st, weekBefore(lastWk)), false) : null,
    current: cur && cur.runs > 0 ? buildRecap(cur, last, true) : null,
  };
}

/** Tự bật bản tin tuần trước? (1 lần / tuần, đủ ván) → trả về tuần cần bật. */
export function recapToShow(st: WeeklyState, nowMs = Date.now()): string | null {
  const lastWk = prevWeekKey(nowMs);
  const w = findWeek(st, lastWk);
  if (!w || w.runs < RECAP_MIN_RUNS) return null;
  return st.shown && st.shown >= lastWk ? null : lastWk;
}
