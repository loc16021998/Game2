// npm run e2e:release [-- --no-build]
// Kiểm thử BẢN BUILD THẬT (như sẽ lên GitHub Pages): npm run build (tsc + unit test + vite build) → vite preview →
// Chrome giả lập điện thoại. Kiểm: không lộ debug, đúng version, file PWA, service worker + chạy offline,
// luồng chơi chính bằng chạm thật, Back đóng bảng, không có lỗi JS.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { connect, connectWorker } from './cdp.mjs';
import { flag, runMain, startChrome, startServer } from './harness.mjs';

const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
const STATE = `document.getElementById('app').dataset.state`;
const SHEETS_CLOSED = `[...document.querySelectorAll('#app > .sheet')].every((s) => s.hidden)`;

await runMain(async () => {
  if (!flag('--no-build')) {
    console.log('… npm run build');
    const b = spawnSync('npm run build', { shell: true, encoding: 'utf8' });
    if (b.status !== 0) {
      console.log(b.stdout.slice(-3000), b.stderr.slice(-3000));
      console.log('✗ build lỗi');
      return false;
    }
  }
  let pass = 0;
  const failed = [];
  const ok = (cond, msg, extra = '') => {
    if (cond) pass++;
    else failed.push(msg);
    console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}${extra ? ` (${extra})` : ''}`);
  };

  const base = await startServer('preview');

  // ── 1. file tĩnh ──
  const html = await (await fetch(base)).text();
  const jsPath = html.match(/assets\/index-[\w-]+\.js/)?.[0];
  ok(!!jsPath, 'index.html trỏ tới bundle JS');
  const js = jsPath ? await (await fetch(base + jsPath)).text() : '';
  ok(js.includes(version), `bundle mang đúng version ${version}`);
  ok(!html.includes('Bảng debug') && !js.includes('Bảng debug'), 'không lộ bảng debug trong bản build');
  const manifestHref = html.match(/<link[^>]+rel="manifest"[^>]+href="([^"]+)"/)?.[1] ?? html.match(/href="([^"]+\.webmanifest)"/)?.[1];
  let manifest = null;
  try {
    manifest = manifestHref ? await (await fetch(new URL(manifestHref, base))).json() : null;
  } catch {
    manifest = null;
  }
  ok(!!manifest?.name && Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest PWA đọc được, có icon');
  if (manifest?.icons) {
    const bad = [];
    for (const ic of manifest.icons) if (!(await fetch(new URL(ic.src, new URL(manifestHref, base)))).ok) bad.push(ic.src);
    ok(!bad.length, 'mọi icon trong manifest tải được', bad.join());
  }
  ok((await fetch(base + 'sw.js')).ok, 'sw.js tải được');

  // ── 2. trang chạy trên Chrome giả lập điện thoại ──
  const chromePort = await startChrome();
  const c = await connect(chromePort);
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
  const rect = (sel) =>
    c.ev(`(() => { const r = document.querySelector('${sel}')?.getBoundingClientRect(); return r && r.width ? { x: r.left, y: r.top, cx: r.left + r.width / 2, cy: r.top + r.height / 2 } : null; })()`);
  await c.nav(base);
  await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))`);
  await c.nav(base);
  ok((await c.ev('document.documentElement.dataset.booted')) === '1', 'game khởi động xong');
  ok(await c.ev(`typeof window.debug === 'undefined' && typeof window.meta === 'undefined' && !(window.game && !(window.game instanceof HTMLElement))`), 'không lộ biến debug (game / debug / meta) ra window');
  ok(!(await c.ev(`!!document.querySelector('.debug-toggle, .debug-panel')`)), 'không có nút / bảng debug trên trang');

  // service worker điều khiển trang → tải lại khi mất mạng vẫn chơi được.
  // Ngay sau khi đăng bản mới, CDN có thể trả file chậm hoặc 404 tạm: cài SW lâu, hoặc hỏng và chỉ thử lại ở lần mở trang sau.
  const swActive = `navigator.serviceWorker.getRegistration().then((r) => r?.active?.state === 'activated')`;
  const t0 = Date.now();
  let active = await c.waitFor(swActive, 30000);
  if (!active) {
    console.log('… service worker chưa cài xong sau 30s, mở lại trang và chờ thêm');
    await c.nav(base);
    active = await c.waitFor(swActive, 30000);
  }
  ok(active, 'service worker đã đăng ký và chạy', `${((Date.now() - t0) / 1000).toFixed(1)}s`);
  await c.nav(base);
  ok(await c.waitFor('!!navigator.serviceWorker.controller', 5000), 'service worker điều khiển trang');
  // Mất mạng THẬT: ngắt cả tab lẫn service worker (tiến trình riêng, không theo lệnh của tab), và xoá bộ nhớ đệm HTTP
  // để trang chỉ có thể đến từ kho offline của service worker.
  const OFFLINE = { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
  const sw = await connectWorker(chromePort, new URL('sw.js', base).href);
  await c.send('Network.enable');
  await c.send('Network.clearBrowserCache');
  await c.send('Network.emulateNetworkConditions', OFFLINE);
  await sw?.send('Network.enable');
  await sw?.send('Network.emulateNetworkConditions', OFFLINE);
  const swCut = sw && (await sw.ev(`fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' }).then(() => false, () => true)`));
  ok(swCut === true, 'đã ngắt mạng cả service worker');
  await c.nav(base);
  ok((await c.ev('document.documentElement.dataset.booted')) === '1', 'mất mạng: tải lại vẫn mở được game (offline)');
  sw?.close(); // đóng phiên → service worker có mạng lại
  await c.send('Network.emulateNetworkConditions', { ...OFFLINE, offline: false });

  // ── 3. luồng chơi chính bằng chạm thật ──
  await c.nav(base);
  ok((await c.ev(STATE)) === 'ready', 'màn chờ');
  await c.tap(180, 330);
  ok(await c.waitFor(`${STATE} === 'playing'`, 2000), 'chạm → bắt đầu ván');
  let r = await rect('#btn-pause');
  await c.tap(r.cx, r.cy);
  ok(await c.waitFor(`document.getElementById('btn-pause').getAttribute('aria-pressed') === 'true'`, 1000), 'nút ⏸ tạm dừng');
  await c.tap(180, 330);
  ok(await c.waitFor(`document.getElementById('btn-pause').getAttribute('aria-pressed') === 'false'`, 5000), 'chạm → chơi tiếp');
  ok(await c.waitFor(`${STATE} === 'over'`, 10000), 'chim rơi → màn thua');
  // chạm vào "Thách bạn" ngay lúc vừa chết (thẻ đang khoá). Tap dồn nhanh nhiều lần được kiểm ở npm run e2e (bản dev);
  // ở đây mỗi chạm giả lập có thể mất vài trăm ms nên chỉ kiểm 1 chạm, và xác nhận chạm đó rơi đúng lúc đang khoá.
  await c.ev(`window.__guardAtTap = null; document.addEventListener('pointerdown', () => { if (window.__guardAtTap === null) window.__guardAtTap = document.getElementById('screen-over').classList.contains('guard'); }, true)`);
  const share = await c.layoutCenter('#btn-share');
  await c.tap(share.cx, share.cy);
  ok((await c.ev('window.__guardAtTap')) === true, 'chạm rơi vào lúc thẻ thua đang khoá');
  await c.waitFor(`!document.getElementById('screen-over').classList.contains('guard')`, 3000);
  ok((await c.ev(SHEETS_CLOSED)) && (await c.ev(STATE)) === 'over', 'chạm "Thách bạn" lúc đang khoá không mở bảng, không chơi lại');
  await c.waitFor(`!document.getElementById('screen-over').classList.contains('guard')`, 3000);
  for (const sel of ['#btn-card', '#btn-analysis', '#btn-album']) {
    await c.ev(`document.querySelector('${sel}').click()`);
    ok(await c.waitFor(`!(${SHEETS_CLOSED})`, 3000), `mở bảng ${sel}`);
    await c.ev('history.back()');
    ok(await c.waitFor(SHEETS_CLOSED, 2000), `nút Back đóng bảng ${sel}`);
  }
  r = await rect('#btn-retry');
  await c.tap(r.cx, r.cy);
  ok(await c.waitFor(`${STATE} === 'playing'`, 2000), 'Chơi lại → vào ván mới');

  // chip Luyện tập: chạm vào chữ không bắt đầu ván
  await c.nav(base);
  await c.ev(`document.querySelector('#btn-practice').click()`);
  await c.waitFor(`!document.getElementById('sheet-practice').hidden`, 2000);
  await c.ev(`document.querySelector('#practice-go').click()`);
  await c.waitFor(`!document.getElementById('practice-chip').hidden && ${SHEETS_CLOSED}`, 2000);
  r = await rect('#practice-chip');
  await c.tap(r.x + 12, r.y + 8);
  ok((await c.ev(STATE)) === 'ready', 'chạm chữ trên chip Luyện tập → vẫn màn chờ');

  ok(c.errors.length === 0, 'không có lỗi JS trên trang', c.errors.join(' | '));
  await c.close();
  console.log(`\nKết quả bản build ${version}: ${pass} đạt, ${failed.length} lỗi`);
  for (const f of failed) console.log('  ✗ ' + f);
  return failed.length === 0;
});
