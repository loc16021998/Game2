import { leaderboardUrl } from '../config/leaderboard';
import { dateKey } from '../meta/daily';
import { storage } from '../utils/storage';
import { count, isDateKey, isObj } from '../utils/validate';

/**
 * Thống kê ẩn danh (v1.7): CHỈ gửi số đếm theo ngày ("hôm nay 1 lượt vào, 5 ván"), KHÔNG kèm mã người chơi, biệt danh hay loại máy.
 * "Quay lại hôm sau" tính ngay trên máy (nhớ ngày đầu tiên mở game) rồi gửi đúng 1 số đếm.
 * Tắt hẳn khi: chưa cấu hình máy chủ · người chơi tắt trong ⚙️ · trình duyệt bật Global Privacy Control / Do Not Track · Chrome headless (bài test).
 */
export const METRIC_KEYS = [
  'visit', 'new', 'back', 'back_d1', 'back_d7', 'app', 'from_vs',
  'run', 'run_daily', 'run_vs', 'run_quest', 'run_practice',
  'end_s1', 'end_s2', 'end_s3', 'end_s4',
  'runs_1', 'runs_3', 'runs_10',
  'share_vs', 'share_card', 'share_clip', 'vs_start', 'install',
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export const METRICS_STORE = 'flapRoast.metrics';
/** số đếm chưa gửi được quá N ngày → bỏ (máy chủ cũng không nhận) */
const KEEP_DAYS = 3;

type Counts = Partial<Record<MetricKey, number>>;
interface MetricsState {
  /** ngày đầu tiên mở game; 'old' = đã chơi từ trước khi có thống kê (không tính là người mới) */
  first: string;
  /** ngày gần nhất đã đếm lượt vào */
  last: string;
  /** số đếm chờ gửi */
  days: Record<string, Counts>;
}

const dayNum = (day: string): number => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

function load(): MetricsState {
  const raw = storage.getJSON<unknown>(METRICS_STORE);
  const s: MetricsState = { first: '', last: '', days: {} };
  if (!isObj(raw)) return s;
  if (isDateKey(raw.first) || raw.first === 'old') s.first = raw.first;
  if (isDateKey(raw.last)) s.last = raw.last;
  if (isObj(raw.days)) {
    const today = dayNum(dateKey());
    for (const [day, c] of Object.entries(raw.days)) {
      if (!isDateKey(day) || !isObj(c) || !(Math.abs(today - dayNum(day)) < KEEP_DAYS)) continue;
      const out: Counts = {};
      for (const k of METRIC_KEYS) if (count(c[k]) > 0) out[k] = count(c[k], 0, 500);
      if (Object.keys(out).length) s.days[day] = out;
    }
  }
  return s;
}
const save = (s: MetricsState) => storage.setJSON(METRICS_STORE, s);

let optedIn = true;
/** trình duyệt yêu cầu không theo dõi → tôn trọng, không gửi gì */
export function privacySignal(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === '1';
}
const active = (): boolean => optedIn && leaderboardUrl() !== '' && !privacySignal() && !/HeadlessChrome/.test(navigator.userAgent);

/** Bật / tắt theo cài đặt. Tắt → xoá luôn số đếm chưa gửi. */
export function setMetricsEnabled(on: boolean): void {
  optedIn = on;
  if (on || !storage.getJSON(METRICS_STORE)) return;
  save({ ...load(), days: {} });
}

function add(s: MetricsState, key: MetricKey, n = 1): void {
  const d = (s.days[dateKey()] ??= {});
  d[key] = (d[key] ?? 0) + n;
}

export function track(key: MetricKey): void {
  if (!active()) return;
  const s = load();
  add(s, key);
  save(s);
}

/** Đếm lượt vào — mỗi máy 1 lần / ngày. `played` = đã từng chơi ván nào chưa. */
export function trackVisit(played: boolean, app: boolean): void {
  if (!active()) return;
  const s = load();
  const today = dateKey();
  if (s.last === today) return;
  s.last = today;
  add(s, 'visit');
  if (app) add(s, 'app');
  if (!s.first) s.first = played ? 'old' : today;
  if (s.first === today) add(s, 'new');
  else {
    add(s, 'back');
    const age = s.first === 'old' ? 0 : dayNum(today) - dayNum(s.first);
    if (age === 1) add(s, 'back_d1');
    if (age === 7) add(s, 'back_d7');
  }
  save(s);
}

/** Sau mỗi ván. `total` = tổng số ván trên máy (mốc 1 / 3 / 10 chỉ đếm cho người mới). */
export function trackRun(o: { mode: string; stage: number; practice: boolean; total: number }): void {
  if (!active()) return;
  const s = load();
  if (o.practice) add(s, 'run_practice');
  else {
    add(s, 'run');
    if (o.mode === 'daily') add(s, 'run_daily');
    if (o.mode === 'challenge') add(s, 'run_vs');
    if (o.mode === 'quest') add(s, 'run_quest');
    if (o.stage >= 1 && o.stage <= 4) add(s, `end_s${o.stage}` as MetricKey);
    if (isDateKey(s.first) && (o.total === 1 || o.total === 3 || o.total === 10)) add(s, `runs_${o.total}` as MetricKey);
  }
  save(s);
}

let sending = false;
/** Gửi số đếm đang chờ. Xoá trước khi gửi, lỗi thì cộng trả lại → đóng tab giữa chừng cũng không bị đếm 2 lần. */
export async function flushMetrics(): Promise<void> {
  if (sending || !active() || navigator.onLine === false) return;
  const s = load();
  const days = s.days;
  if (!Object.keys(days).length) return;
  sending = true;
  save({ ...s, days: {} });
  let ok = false;
  try {
    // text/plain: không cần hỏi trước CORS → kịp gửi cả khi đang đóng tab (keepalive)
    const r = await fetch(`${leaderboardUrl()}/api/stats`, { method: 'POST', keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ days }) });
    ok = r.ok || (r.status < 500 && r.status !== 429); // bị từ chối hẳn → bỏ
  } catch {
    /* mất mạng */
  } finally {
    sending = false;
  }
  if (ok || !active()) return;
  const cur = load();
  for (const [day, c] of Object.entries(days)) {
    const d = (cur.days[day] ??= {});
    for (const k of METRIC_KEYS) if (c[k]) d[k] = (d[k] ?? 0) + c[k];
  }
  save(cur);
}
