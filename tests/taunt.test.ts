import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { TAUNT_KEY, TAUNT_MAX, TAUNT_SUGGESTIONS, cleanTaunt, loadTaunt, saveTaunt, tauntLength, tauntTurn } from '../src/meta/taunt.ts';
import { acceptChallenge, encodeChallenge, loadChallenge, parseChallenge, CHALLENGE_KEY } from '../src/meta/challenge.ts';
import { buildShareText, type ShareResult } from '../src/share/share.ts';
import { RANKS } from '../src/data/badges.ts';
import { SKINS } from '../src/data/skins.ts';
import { resetStorage } from './helpers.ts';

beforeEach(resetStorage);
const qs = (url: string) => new URL(url).search;
const enc = (taunt?: string, name = 'Gà#1234') => encodeChallenge({ seed: 77, diffBy: 'score', score: 21, skin: 'classic', name, taunt });

test('làm sạch lời thách: khoảng trắng, ký tự điều khiển, HTML, độ dài theo ký tự', () => {
  assert.equal(cleanTaunt('  Qua   được\n\tthì  bao 🧋 '), 'Qua được thì bao 🧋');
  assert.equal(cleanTaunt('<b>đậm</b>'), 'bđậm/b');
  assert.equal(cleanTaunt('a‮b​c\u0000d'), 'abcd', 'bỏ ký tự đảo chiều / vô hình');
  assert.equal(cleanTaunt('   '), '');
  assert.equal(cleanTaunt(42), '');
  assert.equal(cleanTaunt(null), '');
  const long = '🐔'.repeat(TAUNT_MAX + 10);
  assert.equal(tauntLength(cleanTaunt(long)), TAUNT_MAX, 'emoji tính 1 ký tự, cắt đúng 60');
  // tiếng Việt tổ hợp (NFD) → dựng sẵn (NFC)
  assert.equal(cleanTaunt('Gà'), 'Gà');
  for (const s of TAUNT_SUGGESTIONS) assert.equal(cleanTaunt(s), s, s);
});

test('lời thách có link / tên miền → bỏ cả câu', () => {
  for (const bad of ['vào https://lừa.đảo nhé', 'www.abc.vn', 'xem bit.ly/xyz', 'nhận quà tại quatang.com', 'javascript://x', 'abc.xyz']) {
    assert.equal(cleanTaunt(bad), '', bad);
  }
  assert.equal(cleanTaunt('Điểm 3.5 thôi à... yếu'), 'Điểm 3.5 thôi à... yếu', 'dấu chấm thường vẫn được');
});

test('link thách đấu mang lời thách; đọc lại đúng (tiếng Việt, emoji)', () => {
  const url = enc('Thua thì đổi avatar thành con gà nhé 🐔');
  assert.match(url, /[?&]t=/);
  const c = parseChallenge(qs(url))!;
  assert.equal(c.taunt, 'Thua thì đổi avatar thành con gà nhé 🐔');
  assert.equal(c.target, 21);
  // không có lời / lời không hợp lệ → không có tham số t
  assert.doesNotMatch(enc(''), /[?&]t=/);
  assert.doesNotMatch(enc('www.lua.vn'), /[?&]t=/);
  assert.equal(parseChallenge(qs(enc()))!.taunt, '');
});

test('link sửa tay: lời thách độc hại / quá dài bị làm sạch', () => {
  const base = qs(enc());
  assert.equal(parseChallenge(`${base}&t=${encodeURIComponent('<img src=x onerror=alert(1)>')}`)!.taunt, 'img src=x onerror=alert(1)');
  assert.equal(parseChallenge(`${base}&t=${encodeURIComponent('vào http://x.y')}`)!.taunt, '');
  assert.equal(tauntLength(parseChallenge(`${base}&t=${'a'.repeat(500)}`)!.taunt), TAUNT_MAX);
});

test('mở lại cùng thách đấu với lời mới → giữ tiến độ, đổi lời', () => {
  acceptChallenge(parseChallenge(qs(enc('lời cũ')))!);
  const saved = JSON.parse(localStorage.getItem(CHALLENGE_KEY)!);
  localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ ...saved, attempts: 4, best: 9 }));
  const c = acceptChallenge(parseChallenge(qs(enc('lời mới')))!);
  assert.equal(c.attempts, 4);
  assert.equal(c.best, 9);
  assert.equal(c.taunt, 'lời mới');
  assert.equal(loadChallenge()!.taunt, 'lời mới');
  // dữ liệu cũ (trước Phase 19) không có taunt → ''
  localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ seed: 1, target: 5 }));
  assert.equal(loadChallenge()!.taunt, '');
  localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ seed: 1, target: 5, taunt: 'xem https://a.b' }));
  assert.equal(loadChallenge()!.taunt, '');
});

test('lưu lời thách của mình; dữ liệu hỏng → mặc định', () => {
  assert.deepEqual(loadTaunt(), { text: '', asked: false });
  saveTaunt({ text: '  Mình chơi bằng một tay đó nha  ', asked: true });
  assert.deepEqual(loadTaunt(), { text: 'Mình chơi bằng một tay đó nha', asked: true });
  for (const g of ['5', '"x"', '[]', '{"text":7,"asked":"yes"}', 'hỏng{']) {
    localStorage.setItem(TAUNT_KEY, g);
    assert.deepEqual(loadTaunt(), { text: '', asked: false }, g);
  }
});

test('lượt thua lẻ hiện lời thách, lượt chẵn câu có sẵn', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(tauntTurn), [true, false, true, false, true]);
});

test('văn bản chia sẻ thách đấu kèm lời thách trước link', () => {
  const d: ShareResult = {
    score: 21, best: 21, isNewBest: false, rank: RANKS[0], deathLabel: '🧱 Đâm ống', greedLabel: null, line: 'câu', lineKind: 'roast', maxCombo: 1,
    stageColors: ['#000', '#fff'], hills: ['#000', '#fff'], dailyLabel: null, skin: SKINS[0], challengeUrl: enc('Bao trà sữa 🧋'), taunt: 'Bao trà sữa 🧋',
  };
  const lines = buildShareText(d, true).split('\n');
  const i = lines.indexOf('💬 “Bao trà sữa 🧋”');
  assert.ok(i > 0);
  assert.match(lines[i + 1], /^⚔️ Dám vượt 21 điểm/);
  assert.ok(!buildShareText({ ...d, taunt: null }, true).includes('💬'));
});
