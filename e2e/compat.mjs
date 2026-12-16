// npm run e2e:compat — máy cũ (iOS 15, WebView / Chrome trước 105): giả bằng cách tắt roundRect + cqw trong Chrome mới.
// Lớp tương thích (src/compat.ts) phải cho ra bố cục TRÙNG với bản bình thường (lệch ≤ 1px; vị trí dọc ≤ 3px vì số lẻ cộng dồn theo bảng dài) và chơi được hết 1 ván.
// Biến môi trường: E2E_PORT, E2E_DEBUG_PORT, CHROME_PATH, E2E_URL (dùng server dev có sẵn).
import { connect, sleep } from './cdp.mjs';
import { runMain, startChrome, startServer } from './harness.mjs';

const OLD = `(() => {
  if (!sessionStorage.getItem('old')) return;
  delete CanvasRenderingContext2D.prototype.roundRect; delete Path2D.prototype.roundRect; delete Object.hasOwn;
  const real = CSS.supports.bind(CSS);
  CSS.supports = (p, v) => (/cq[wh]/.test(v ?? p) ? false : real(...(v === undefined ? [p] : [p, v])));
})()`;
// vị trí mọi phần tử đang hiện trong khung game (bỏ phần chữ ngẫu nhiên / đang chạy hoạt ảnh)
const RECTS = `(() => { document.getAnimations().forEach((a) => { try { a.finish(); } catch { a.cancel(); } });
  const root = document.querySelector('#app > .sheet:not([hidden])') ?? document.getElementById('screen-ready');
  return [...root.querySelectorAll('button, b, small, h3, h4, p, canvas')].filter((e) => e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return [(e.id || e.className || e.tagName) + '', r.x, r.y, r.width, r.height]; }); })()`;

await runMain(async () => {
  const base = await startServer('dev');
  const c = await connect(await startChrome());
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: OLD });
  let pass = 0;
  const failed = [];
  const ok = (b, m, x = '') => {
    if (b) pass++;
    else failed.push(m);
    console.log(`${b ? 'PASS' : 'FAIL'} ${m}${x ? ' (' + x + ')' : ''}`);
  };
  const open = async (old) => {
    await c.nav(base);
    await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true })); sessionStorage.${old ? `setItem('old', '1')` : `removeItem('old')`}`);
    await c.nav(base);
    await sleep(400);
  };
  for (const [w, h] of [[320, 568], [375, 667], [412, 839]]) {
    await c.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true });
    const views = {};
    for (const old of [false, true]) {
      await open(old);
      if (old && w === 320) ok(await c.ev(`getComputedStyle(document.documentElement).getPropertyValue('--cqw') !== ''`), 'lớp tương thích đã bật');
      views[old] = {};
      for (const id of ['', 'btn-badges', 'btn-settings', 'btn-shop', 'btn-quest', 'btn-practice', 'ready-prog']) {
        if (id) await c.ev(`document.getElementById('${id}').click()`);
        await sleep(250);
        views[old][id || 'màn chờ'] = await c.ev(RECTS);
        await c.ev(`document.querySelector('#app > .sheet:not([hidden]) [data-close]')?.click()`);
        await sleep(250);
      }
    }
    for (const k of Object.keys(views.false)) {
      const a = views.false[k];
      const b = views.true[k];
      const bad = a.filter((r, i) => !b[i] || r.slice(1).some((v, j) => Math.abs(v - b[i][j + 1]) > (j === 1 ? 3 : 1)));
      ok(a.length > 3 && a.length === b.length && !bad.length, `${w}×${h} ${k}: bố cục trùng bản bình thường`, bad.length ? `lệch tối đa ${Math.max(...a.flatMap((r, i) => r.slice(1).map((v, j) => Math.abs(v - (b[i]?.[j + 1] ?? 999))))).toFixed(1)}px: ${bad.slice(0, 3).map((r) => r.join(' ') + ' ↔ ' + b[a.indexOf(r)]).join(' | ')}` : `${a.length} phần tử`);
    }
  }
  // xoay / đổi cỡ khung khi đang mở → cỡ chữ đổi theo
  const size = () => c.ev(`document.getElementById('btn-badges').getBoundingClientRect().width`);
  const before = await size();
  await c.send('Emulation.setDeviceMetricsOverride', { width: 600, height: 1000, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  ok((await size()) > before + 5, 'đổi cỡ màn hình → giao diện co giãn theo');

  await c.ev('game.input()');
  ok(await c.waitFor(`game.state === 'playing'`, 2000), 'vào ván');
  ok(await c.waitFor(`game.state === 'over'`, 15000), 'chơi tới màn thua');
  await c.ev(`document.getElementById('btn-card').click()`);
  ok(await c.waitFor(`document.getElementById('card-img')?.naturalWidth > 0`, 6000), 'tạo được thẻ kết quả');

  console.log(`\nKết quả: ${pass} đạt, ${failed.length} lỗi; lỗi JS trên trang: ${c.errors.length}`);
  for (const f of failed) console.log('  ✗ ' + f);
  for (const e of c.errors) console.log('  JS: ' + e);
  return !failed.length && !c.errors.length;
});
