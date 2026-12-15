import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { ALBUM_COINS, CHAPTERS, LINE_INDEX, RARE_LINES, RENAMED_LINES, TOTAL_LINES, albumText, chapterById, lineId } from '../src/data/album.ts';
import { ALBUM_KEY, chapterProgress, collectLine, isFav, loadAlbum, rarePool, toggleFav, type AlbumState } from '../src/meta/album.ts';
import { STORAGE_KEYS } from '../src/game/config.ts';
import { LINES } from '../src/data/excuses.ts';

beforeEach(() => localStorage.clear());
const empty = (): AlbumState => ({ seen: [], fav: [], claimed: [] });

test('sổ tay: mọi câu có id riêng (không trùng hash), chương không rỗng', () => {
  assert.equal(LINE_INDEX.size, TOTAL_LINES);
  assert.ok(TOTAL_LINES > 100);
  for (const c of CHAPTERS) assert.ok(c.lines.length > 0, c.id);
  assert.ok(chapterById('rare'));
  assert.equal(albumText('Kỷ lục {score} điểm'), 'Kỷ lục … điểm');
});

test('ghi câu: lần đầu là mới, lần sau không; câu lạ bị bỏ qua', () => {
  const raw = LINES.hit_static.roast[0];
  const a = collectLine(empty(), raw);
  assert.equal(a.isNew, true);
  assert.equal(a.chapter?.id, 'hit_static');
  assert.equal(collectLine(a.state, raw).isNew, false);
  assert.equal(collectLine(a.state, 'câu không có trong game').isNew, false);
});

test('đủ chương → thưởng xu đúng 1 lần; đủ cả sổ → thưởng lớn', () => {
  const rare = chapterById('rare')!;
  let st = empty();
  let coins = 0;
  let completed = 0;
  for (const raw of rare.lines) {
    const r = collectLine(st, raw);
    st = r.state;
    coins += r.coins;
    if (r.completed) completed++;
  }
  assert.equal(completed, 1);
  assert.equal(coins, ALBUM_COINS.rare);
  assert.deepEqual(chapterProgress(st, rare), { got: rare.lines.length, total: rare.lines.length });
  assert.equal(rarePool(st), RARE_LINES); // hết câu hiếm mới → vẫn còn câu hiếm để rơi
  let all = false;
  for (const c of CHAPTERS) for (const raw of c.lines) {
    const r = collectLine(st, raw);
    st = r.state;
    all ||= r.allNow;
  }
  assert.equal(all, true);
  assert.equal(st.claimed.filter((x) => x === 'all').length, 1);
});

test('yêu thích bật/tắt; câu hiếm chưa gặp được ưu tiên', () => {
  const raw = RARE_LINES[0];
  let st = toggleFav(empty(), raw);
  assert.equal(isFav(st, raw), true);
  st = toggleFav(st, raw);
  assert.equal(isFav(st, raw), false);
  st = collectLine(st, RARE_LINES[1]).state;
  assert.ok(!rarePool(st).includes(RARE_LINES[1]));
});

test('lần đầu có sổ tay: nhận các câu gần đây; dữ liệu hỏng / id lạ bị lọc', () => {
  localStorage.setItem(STORAGE_KEYS.RECENT_LINES, JSON.stringify([LINES.hit_ceiling.roast[0], 'câu lạ']));
  assert.deepEqual(loadAlbum().seen, [lineId(LINES.hit_ceiling.roast[0])]);
  localStorage.setItem(ALBUM_KEY, JSON.stringify({ seen: ['zzz', 5, lineId(RARE_LINES[2])], fav: 'x', claimed: ['rare', 'hack'] }));
  const st = loadAlbum();
  assert.deepEqual(st.seen, [lineId(RARE_LINES[2])]);
  assert.deepEqual(st.fav, []);
  assert.deepEqual(st.claimed, ['rare']);
});

test('v1.8.0: câu đổi chữ (chim → gà) vẫn giữ trong sổ của người chơi cũ', () => {
  const olds = Object.keys(RENAMED_LINES);
  assert.ok(olds.length > 10);
  for (const [old, now] of Object.entries(RENAMED_LINES)) {
    assert.equal(LINE_INDEX.has(old), false, `${old} vẫn còn là câu đang dùng`);
    assert.ok(LINE_INDEX.has(now), `${now} không có trong game`);
  }
  // câu cũ thật: "Con chim nhớ đất mẹ…" → "Con gà nhớ đất mẹ…"
  const old = lineId('Con chim nhớ đất mẹ, mình không nỡ cản.');
  const now = lineId('Con gà nhớ đất mẹ, mình không nỡ cản.');
  localStorage.setItem(ALBUM_KEY, JSON.stringify({ seen: [old, now, 'constructor'], fav: [old], claimed: ['rare'] }));
  assert.deepEqual(loadAlbum(), { seen: [now], fav: [now], claimed: ['rare'] });
});
