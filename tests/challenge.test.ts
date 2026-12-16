import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { type Challenge, acceptChallenge, encodeChallenge, loadChallenge, parseChallenge, recordChallenge } from '../src/meta/challenge.ts';
import { buildShareText, type ShareResult } from '../src/share/share.ts';
import { RANKS } from '../src/data/badges.ts';
import { SKINS } from '../src/data/skins.ts';
import { resetStorage } from './helpers.ts';

beforeEach(resetStorage);

const qs = (url: string) => new URL(url).search;

test('mã hoá → đọc lại link thách đấu giữ nguyên seed, độ khó, điểm, tên tiếng Việt', () => {
  for (const seed of [0, 1, 123456789, 2 ** 32 - 1]) {
    const url = encodeChallenge({ seed, diffBy: 'pipes', score: 27, skin: 'phoenix', name: 'Nguyễn Văn A#12' });
    const c = parseChallenge(qs(url))!;
    assert.ok(c, url);
    assert.equal(c.seed, seed);
    assert.equal(c.diffBy, 'pipes');
    assert.equal(c.target, 27);
    assert.equal(c.skin, 'phoenix');
    assert.equal(c.name, 'Nguyễn Văn A#12');
  }
  const s = parseChallenge(qs(encodeChallenge({ seed: 5, diffBy: 'score', score: 3, skin: 'classic', name: 'x' })))!;
  assert.equal(s.diffBy, 'score');
});

test('link hỏng / độc hại bị bỏ qua, tên được làm sạch', () => {
  for (const bad of ['?vs=', '?vs=<script>', '?vs=abc.x.5.classic', '?vs=abc.p.-1.classic', '?vs=zzzzzzzzz.p.5.classic', '?vs=abc.p.5.<b>', '?foo=1']) {
    assert.equal(parseChallenge(bad), null, bad);
  }
  const c = parseChallenge('?vs=abc.p.5.classic&n=%3Cimg%20src%3Dx%3EKhoa' + 'a'.repeat(40))!;
  assert.ok(!c.name.includes('<'));
  assert.ok(c.name.length <= 16);
  assert.equal(parseChallenge('?vs=abc.p.5.classic')!.name, 'Bạn bí ẩn');
});

test('mở lại cùng link giữ tiến độ; link khác thì bắt đầu lại', () => {
  const link = '?vs=abc.p.5.classic&n=Sẻ';
  acceptChallenge(parseChallenge(link)!);
  recordChallenge(3);
  acceptChallenge(parseChallenge(link)!);
  assert.equal(loadChallenge()!.attempts, 1);
  acceptChallenge(parseChallenge('?vs=abc.p.9.classic&n=Sẻ')!);
  assert.equal(loadChallenge()!.attempts, 0);
});

test('thắng khi điểm > mục tiêu (hoà = thua), "thắng lần đầu" chỉ 1 lần', () => {
  acceptChallenge(parseChallenge('?vs=abc.s.10.classic&n=B')!);
  const tie = recordChallenge(10)!;
  assert.equal(tie.win, false);
  assert.equal(tie.diff, 0);
  const w = recordChallenge(12)!;
  assert.equal(w.win, true);
  assert.equal(w.firstWin, true);
  assert.equal(w.diff, 2);
  const w2 = recordChallenge(15)!;
  assert.equal(w2.firstWin, false);
  assert.equal(w2.state.best, 15);
  assert.equal(w2.state.attempts, 3);
});

test('chữ chia sẻ kèm link thách đấu', () => {
  const d: ShareResult = {
    score: 18, best: 18, isNewBest: true, rank: RANKS[2], deathLabel: '🧱 Đâm ống', greedLabel: null,
    line: 'abc', lineKind: 'roast', maxCombo: 2, stageColors: ['#000', '#fff'], scene: 0,
    dailyLabel: null, skin: SKINS[0], challengeUrl: 'https://x.test/?vs=1.s.18.classic&n=A',
    vs: { name: 'Bé', target: 15, win: true },
  };
  const t = buildShareText(d, true);
  assert.match(t, /Dám vượt 18 điểm/);
  assert.match(t, /https:\/\/x\.test\/\?vs=1\.s\.18\.classic&n=A/);
  assert.match(t, /Đã vượt mặt Bé/);
});

test('tab khác mở link mới giữa ván → điểm vẫn ghi vào thách đấu đang chơi', () => {
  localStorage.clear();
  const a = acceptChallenge(parseChallenge('?vs=abc.s.10.classic&n=An') as Challenge);
  acceptChallenge(parseChallenge('?vs=xyz.s.3.classic&n=Binh') as Challenge);
  const r = recordChallenge(5, a)!;
  assert.equal(r.state.name, 'An');
  assert.equal(r.win, false);
});

test('tên trong link bị cắt giữa emoji không để lại ký tự hỏng', () => {
  const c = parseChallenge('?vs=abc.s.10.classic&n=' + encodeURIComponent('🐔'.repeat(7) + 'a🐔'))!;
  assert.equal(c.name, '🐔'.repeat(7) + 'a');
});
