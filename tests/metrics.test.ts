import { test, describe, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { setTodayOverride } from '../src/meta/daily.ts';
import { METRIC_KEYS, METRICS_STORE, flushMetrics, setMetricsEnabled, track, trackRun, trackVisit } from '../src/online/metrics.ts';
import { COUNTERS } from '../server/metrics.mjs';
import { LEADERBOARD } from '../src/config/leaderboard.ts';

const cfg = LEADERBOARD as { URL: string };
const url0 = cfg.URL;
const fetch0 = globalThis.fetch;
const nav0 = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
const setNav = (o: object) => Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Chrome', onLine: true, ...o }, configurable: true });
const stored = () => JSON.parse(localStorage.getItem(METRICS_STORE) ?? 'null');

// describe: các file test chạy chung 1 tiến trình → hook phải nằm trong nhóm, không ảnh hưởng file khác
describe('thống kê ẩn danh', () => {
  beforeEach(() => {
    localStorage.clear();
    cfg.URL = 'https://api.test';
    setNav({});
    setMetricsEnabled(true);
    setTodayOverride('2027-03-10');
  });
  afterEach(() => {
    cfg.URL = url0;
    globalThis.fetch = fetch0;
    if (nav0) Object.defineProperty(globalThis, 'navigator', nav0);
    setTodayOverride(null);
    localStorage.clear();
  });

  test('danh sách số đếm của game và máy chủ khớp nhau', () => {
    assert.deepEqual([...METRIC_KEYS].sort(), Object.keys(COUNTERS).sort());
  });

  test('người mới → quay lại hôm sau / sau 7 ngày; mỗi ngày đếm 1 lượt', () => {
    trackVisit(false, false);
    trackVisit(false, false);
    assert.deepEqual(stored().days['2027-03-10'], { visit: 1, new: 1 });
    setTodayOverride('2027-03-11');
    trackVisit(true, true);
    assert.deepEqual(stored().days['2027-03-11'], { visit: 1, app: 1, back: 1, back_d1: 1 });
    setTodayOverride('2027-03-17');
    trackVisit(true, false);
    assert.deepEqual(stored().days, { '2027-03-17': { visit: 1, back: 1, back_d7: 1 } }, 'số đếm quá 3 ngày bị bỏ');
  });

  test('người đã chơi từ trước không bị tính là người mới', () => {
    trackVisit(true, false);
    trackRun({ mode: 'normal', stage: 2, practice: false, total: 10 });
    assert.deepEqual(stored().days['2027-03-10'], { visit: 1, back: 1, run: 1, end_s2: 1 });
  });

  test('không gửi / không ghi gì khi: chưa cấu hình, người chơi tắt, trình duyệt yêu cầu, headless', async () => {
    let calls = 0;
    globalThis.fetch = (async () => (calls++, new Response('{}'))) as typeof fetch;
    const attempt = async () => {
      trackVisit(false, false);
      track('share_vs');
      await flushMetrics();
    };
    cfg.URL = '';
    await attempt();
    cfg.URL = 'https://api.test';
    setMetricsEnabled(false);
    await attempt();
    setMetricsEnabled(true);
    for (const n of [{ globalPrivacyControl: true }, { doNotTrack: '1' }, { userAgent: 'HeadlessChrome/140' }]) {
      setNav(n);
      await attempt();
    }
    assert.equal(calls, 0);
    assert.equal(localStorage.getItem(METRICS_STORE), null);
  });

  test('gửi: chỉ có số đếm; lỗi mạng thì giữ lại, thành công thì không gửi lại', async () => {
    trackVisit(false, false);
    trackRun({ mode: 'daily', stage: 1, practice: false, total: 1 });
    globalThis.fetch = (async () => {
      track('share_vs'); // có thêm số đếm trong lúc đang gửi
      throw new TypeError('offline');
    }) as typeof fetch;
    await flushMetrics();
    const all = { visit: 1, new: 1, run: 1, run_daily: 1, end_s1: 1, runs_1: 1, share_vs: 1 };
    assert.deepEqual(stored().days['2027-03-10'], all);
    const bodies: string[] = [];
    globalThis.fetch = (async (_u: string, i: RequestInit) => (bodies.push(String(i.body)), new Response('{}'))) as unknown as typeof fetch;
    await flushMetrics();
    await flushMetrics();
    assert.equal(bodies.length, 1);
    assert.deepEqual(JSON.parse(bodies[0]), { days: { '2027-03-10': all } });
    assert.deepEqual(stored().days, {});
  });

  test('tắt thống kê → xoá số đếm chưa gửi', () => {
    trackVisit(false, false);
    setMetricsEnabled(false);
    assert.deepEqual(stored().days, {});
  });
});
