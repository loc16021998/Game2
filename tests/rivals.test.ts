import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { RIVALS_KEY, RIVALS_MAX, loadRivals, removeRival, summarize, syncRival, toChallenge, upsertRival, type Rival } from '../src/meta/rivals.ts';
import { CHALLENGE_KEY, acceptChallenge, activateChallenge, encodeChallenge, loadChallenge, parseChallenge, recordChallenge, type Challenge } from '../src/meta/challenge.ts';
import { resetStorage } from './helpers.ts';

beforeEach(resetStorage);
const qs = (url: string) => new URL(url).search;
const link = (seed: number, score: number, name: string, taunt = '') => parseChallenge(qs(encodeChallenge({ seed, diffBy: 'score', score, skin: 'classic', name, taunt })))!;

test('mở link → vào sổ; chơi → cập nhật tiến độ; link khác không xoá link cũ', () => {
  syncRival(acceptChallenge(link(1, 10, 'Gà')), 1000);
  syncRival(recordChallenge(4)!.state, 2000);
  syncRival(recordChallenge(12)!.state, 3000);
  syncRival(acceptChallenge(link(2, 30, 'Vịt', 'bao trà sữa')), 4000);
  const list = loadRivals();
  assert.deepEqual(list.map((r) => [r.name, r.target]), [['Vịt', 30], ['Gà', 10]], 'mới nhất trước');
  const ga = list[1];
  assert.equal(ga.attempts, 2);
  assert.equal(ga.best, 12);
  assert.equal(ga.won, true);
  assert.equal(ga.firstAt, 1000);
  assert.equal(ga.lastAt, 3000);
  assert.equal(list[0].taunt, 'bao trà sữa');
  // thách đấu hiện tại đã là Vịt (Gà chỉ còn trong sổ)
  assert.equal(loadChallenge()!.name, 'Vịt');
});

test('đấu lại từ sổ: giữ tiến độ, ghi tiếp vào đúng mục', () => {
  syncRival(acceptChallenge(link(1, 10, 'Gà')), 1000);
  syncRival(recordChallenge(7)!.state, 2000);
  syncRival(acceptChallenge(link(2, 30, 'Vịt')), 3000);
  const ga = loadRivals().find((r) => r.name === 'Gà')!;
  const c = activateChallenge(toChallenge(ga));
  assert.equal(loadChallenge()!.key, ga.key);
  assert.equal(c.attempts, 1);
  assert.ok(!('firstAt' in c));
  syncRival(recordChallenge(11)!.state, 5000);
  const after = loadRivals();
  assert.equal(after[0].name, 'Gà');
  assert.equal(after[0].attempts, 2);
  assert.equal(after[0].won, true);
  assert.equal(after.length, 2);
});

test('tiến độ trong sổ chỉ tăng (mở lại link cũ không xoá kết quả)', () => {
  const c = link(1, 10, 'Gà');
  let list: Rival[] = upsertRival([], { ...c, attempts: 5, best: 12, won: true }, 1);
  list = upsertRival(list, { ...c, attempts: 0, best: 0, won: false, taunt: 'mới' }, 2);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].attempts, list[0].best, list[0].won, list[0].taunt, list[0].firstAt, list[0].lastAt], [5, 12, true, 'mới', 1, 2]);
});

test(`giữ tối đa ${RIVALS_MAX} mục gần nhất; xoá 1 mục`, () => {
  let list: Rival[] = [];
  for (let i = 0; i < RIVALS_MAX + 5; i++) list = upsertRival(list, link(i + 1, i, `B${i}`), i);
  assert.equal(list.length, RIVALS_MAX);
  assert.equal(list[0].name, `B${RIVALS_MAX + 4}`);
  localStorage.setItem(RIVALS_KEY, JSON.stringify(list));
  const after = removeRival(list[3].key);
  assert.equal(after.length, RIVALS_MAX - 1);
  assert.ok(!after.some((r) => r.key === list[3].key));
});

test('lần đầu cập nhật: nhận thách đấu đang chơi vào sổ', () => {
  acceptChallenge(link(9, 15, 'Cò'));
  localStorage.setItem(CHALLENGE_KEY, JSON.stringify({ ...loadChallenge()!, attempts: 3, best: 8 }));
  const list = loadRivals(777);
  assert.equal(list.length, 1);
  assert.deepEqual([list[0].name, list[0].attempts, list[0].best, list[0].firstAt], ['Cò', 3, 8, 777]);
  assert.ok(localStorage.getItem(RIVALS_KEY));
  resetStorage();
  assert.deepEqual(loadRivals(), []);
});

test('dữ liệu hỏng → bỏ mục hỏng / trùng, không ném lỗi', () => {
  const good = upsertRival([], link(1, 10, 'Gà', 'xin chào'), 5)[0];
  localStorage.setItem(RIVALS_KEY, JSON.stringify([null, 5, { seed: 'x' }, { ...good, name: 42, taunt: 'vào https://x.y', attempts: -2 }, good]));
  const list = loadRivals();
  assert.equal(list.length, 1, 'trùng khóa → giữ mục đầu');
  assert.deepEqual([list[0].name, list[0].taunt, list[0].attempts], ['Bạn bí ẩn', '', 0]);
  for (const g of ['5', '"x"', '{}', 'hỏng{']) {
    localStorage.setItem(RIVALS_KEY, g);
    assert.deepEqual(loadRivals(), [], g);
  }
});

test('tổng kết: gom theo người gửi', () => {
  const mk = (seed: number, name: string, won: boolean, attempts: number, t: number): Rival => ({ ...link(seed, 10, name), won, attempts, firstAt: t, lastAt: t });
  const s = summarize([mk(1, 'Gà', true, 3, 1), mk(2, 'Vịt', false, 1, 2), mk(3, 'Gà', false, 2, 3)]);
  assert.deepEqual([s.links, s.won, s.open], [3, 1, 2]);
  assert.deepEqual(s.people.map((p) => [p.name, p.links, p.won, p.attempts]), [['Gà', 2, 1, 5], ['Vịt', 1, 0, 1]]);
  assert.equal(s.people[0].latest.lastAt, 3);
});
