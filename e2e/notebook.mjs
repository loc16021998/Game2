// npm run e2e:notebook  — thông báo "📖 Đủ chương / ĐỦ CẢ SỔ TAY!" (thưởng sổ tay, hiện trễ sau khi thua):
//   1) đang mở bảng → không đè lên bảng, đóng bảng xong mới hiện
//   2) bấm Chơi lại ngay → không hiện giữa ván, cũng không mất: hiện ở màn thua ván sau
// Cách dựng: cố định Math.random + ?seed → ván bỏ mặc (không vỗ) luôn ra cùng câu cà khịa; dựng sổ tay thiếu ĐÚNG câu đó
// → thua là đủ sổ. Câu đó phụ thuộc chính sổ tay (ưu tiên câu chưa có) nên dò lặp tới khi ổn định.
// Biến môi trường: E2E_PORT, E2E_DEBUG_PORT, CHROME_PATH, E2E_URL (dùng server dev có sẵn).
import { connect, sleep } from './cdp.mjs';
import { runMain, startChrome, startServer } from './harness.mjs';

const RANDOM = 'let __s = 12345; Math.random = () => ((__s = (Math.imul(__s, 1103515245) + 12345) >>> 0) / 4294967296);';
const TOAST = `(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; })()`;
const SHEET_OPEN = `[...document.querySelectorAll('#app > .sheet')].some((s) => !s.hidden)`;

await runMain(async () => {
  const base = await startServer('dev');
  const c = await connect(await startChrome());
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: RANDOM });
  const url = base + (base.includes('?') ? '&' : '?') + 'seed=7';

  let pass = 0;
  const failed = [];
  const ok = (b, m, x = '') => {
    if (b) pass++;
    else failed.push(m);
    console.log(`${b ? 'PASS' : 'FAIL'} ${m}${x ? ' (' + x + ')' : ''}`);
  };
  /** Trang sạch (+ sổ tay dựng sẵn nếu có). */
  const reset = async (album) => {
    await c.nav(url);
    const put = album ? `; localStorage.setItem('flapRoast.album', ${JSON.stringify(JSON.stringify(album))})` : '';
    await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))${put}`);
    await c.nav(url);
    await sleep(300);
  };
  /** Chạm 1 lần để bắt đầu rồi bỏ mặc → rơi chết. */
  const die = async () => {
    await c.tap(180, 420);
    if (!(await c.waitFor(`game.state === 'over'`, 15000))) throw new Error('ván không kết thúc (trạng thái ' + (await c.ev('game.state')) + ')');
  };
  const albumOf = (all, missing) => ({ seen: all.filter((x) => x !== missing), fav: [], claimed: [] });

  // ── dò câu ván sẽ ra ──
  await reset(null);
  await die();
  const all = await c.ev(`import('/src/data/album.ts').then((m) => [...m.LINE_INDEX.keys()])`);
  let id = await c.ev(`JSON.parse(localStorage.getItem('flapRoast.album')).seen.at(-1)`);
  let found = false;
  for (let k = 0; k < 8 && !found; k++) {
    await reset(albumOf(all, id));
    await die();
    found = (await c.ev(`JSON.parse(localStorage.getItem('flapRoast.album')).claimed.length`)) > 0;
    if (!found) {
      const next = await c.ev(`import('/src/data/album.ts').then((m) => m.lineId(document.getElementById('roast-text').textContent))`);
      if (!all.includes(next) || next === id) break;
      id = next;
    }
  }
  ok(found, 'dựng được sổ tay "thua là đủ sổ"', `câu ${id} / ${all.length}`);
  if (!found) return false;
  const album = albumOf(all, id);

  // ── 1) mở bảng ngay khi thua ──
  await reset(album);
  await die();
  await c.waitFor(`!document.getElementById('screen-over').classList.contains('guard')`, 3000);
  await c.ev(`document.getElementById('btn-album').click()`);
  ok(await c.waitFor(SHEET_OPEN, 1000), 'mở bảng Sổ tay ngay khi thua');
  let over = '';
  for (let i = 0; i < 25; i++) {
    over ||= await c.ev(TOAST);
    await sleep(100);
  }
  ok(!over, 'bảng đang mở: thông báo không đè lên', over);
  await c.key('Escape', 'Escape', 27);
  ok(await c.waitFor(`${TOAST}.includes('📖')`, 2000), 'đóng bảng → thông báo sổ tay hiện', await c.ev(TOAST));

  // ── 2) chơi lại ngay ──
  await reset(album);
  await die();
  await sleep(500); // qua khoá chơi lại (0,35s), trước lúc thông báo bật (1,3s)
  await c.tap(180, 40);
  if ((await c.ev('game.state')) === 'ready') await c.tap(180, 420);
  ok(await c.waitFor(`game.state === 'playing'`, 2000), 'chơi lại ngay → vào ván', await c.ev('game.state'));
  let during = '';
  while ((await c.ev('game.state')) === 'playing') {
    during ||= await c.ev(TOAST);
    await sleep(50);
  }
  ok(!during, 'trong ván: không hiện thông báo', during);
  ok(await c.waitFor(`${TOAST}.includes('📖')`, 3000), 'thua ván sau → thông báo vẫn hiện (không mất)', await c.ev(TOAST));

  const errs = c.errors;
  await c.close();
  console.log(`\nKết quả: ${pass} đạt, ${failed.length} lỗi; lỗi JS trên trang: ${errs.length}`);
  for (const f of failed) console.log('  ✗ ' + f);
  for (const e of errs) console.log('  JS: ' + e);
  return !failed.length && !errs.length;
});
