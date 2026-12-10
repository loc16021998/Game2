import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEEDBACK_MAX, buildFeedback, describeDevice } from '../src/meta/feedback.ts';
import { analyze } from '../src/meta/insights.ts';
import type { RunEntry } from '../src/meta/runlog.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ZALO = 'Mozilla/5.0 (Linux; Android 13; SM-A135F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 Zalo android/12';

test('tóm tắt máy: không đưa nguyên user-agent', () => {
  const a = describeDevice(IPHONE, false, false, 390, 844, 3);
  assert.deepEqual(a, { os: 'iPhone · iOS 17.4', shell: 'Safari', screen: '390×844 @3x' });
  const b = describeDevice(ZALO, false, true, 360, 740, 2.75);
  assert.equal(b.os, 'Android 13');
  assert.equal(b.shell, 'trình duyệt trong Zalo');
  assert.equal(describeDevice(IPHONE, true, false, 390, 844, 3).shell, 'app đã cài');
});

test('góp ý không kèm thông tin: chỉ phiên bản + loại + nội dung (cắt 500 ký tự)', () => {
  const t = buildFeedback({ version: '1.2.0', kind: 'hard', text: '  ' + 'a'.repeat(900) + '  ', context: null });
  const lines = t.split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], '[Góp ý Flap Roast v1.2.0]');
  assert.equal(lines[1], 'Loại: 😵 Quá khó / bẫy');
  assert.equal(lines[2].length, 'Nội dung: '.length + FEEDBACK_MAX);
  assert.match(buildFeedback({ version: '1', kind: 'idea', text: ' ', context: null }), /\(không ghi thêm\)/);
});

test('góp ý kèm số liệu: nguyên nhân / stage xếp theo số lần, ván mới nhất trước', () => {
  const run = (s: number, c: RunEntry['c'], st: string, i: number): RunEntry => ({ at: i, s, p: s, c, st, m: 'normal', d: 1000, k: 0 } as RunEntry);
  const log = [run(3, 'hit_static', 'warmup', 1), run(9, 'hit_moving', 'speedup', 2), run(12, 'hit_moving', 'speedup', 3), run(15, 'hit_moving', 'mindgames', 4)];
  const t = buildFeedback({
    version: '1.2.0',
    kind: 'bug',
    text: 'chạm không ăn',
    context: { device: { os: 'Android 13', shell: 'Chrome', screen: '360×740 @3x' }, totalRuns: 4, best: 15, level: 2, insights: analyze(log), settings: ['tắt tiếng'] },
  });
  assert.match(t, /Máy: Android 13 · Chrome · màn 360×740 @3x/);
  assert.match(t, /Đã chơi: 4 ván · best 15 · cấp 2/);
  assert.match(t, /Hay chết vì: ↕️ Đâm ống di động 75%, 🧱 Đâm ống đứng yên 25%/);
  assert.match(t, /Hay dừng ở: stage 2 \([^)]*\) 50%/);
  assert.match(t, /Ván gần nhất: 15, 12, 9, 3 \(mới nhất trước\)/);
  assert.match(t, /Cài đặt: tắt tiếng/);
});
