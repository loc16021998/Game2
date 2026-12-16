// npm run e2e:online  — phần online nối với máy chủ chạy thử (server/dev-server.mjs, dữ liệu tạm ngoài repo):
//   người mới vào → đếm lượt vào, số ván; thua có điểm → lên bảng xếp hạng, đổi tên; gửi góp ý; tắt thống kê → không gửi nữa;
//   trang /admin hiện đúng số liệu, chữ người chơi gõ không chạy thành HTML; máy chủ sập → game vẫn chơi, không lỗi JS.
// Cổng: 5179 (game), 8799 (máy chủ chạy thử), 9333 (Chrome).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';
import { runMain, startChrome, startServer, waitHttp } from './harness.mjs';

const API = 'http://localhost:8799';
const KEY = 'ma-quan-tri-test';
const UA = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0.0.0 Mobile Safari/537.36'; // bỏ "HeadlessChrome" (game không đếm headless)
const dir = mkdtempSync(join(tmpdir(), 'flap-online-'));
let server = null;
const stopServer = async () => {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise((r) => (s.once('exit', r), s.kill()));
};
// runMain kết thúc bằng process.exit → dọn ở đây
process.on('exit', () => {
  server?.kill();
  try {
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } catch {
    /* Windows còn giữ file → hệ thống tự dọn thư mục tạm */
  }
});

await runMain(async () => {
  server = spawn(process.execPath, ['server/dev-server.mjs'], { env: { ...process.env, PORT: '8799', ADMIN_KEY: KEY, LB_FILE: join(dir, 'db.sqlite') }, stdio: 'ignore' });
  if (!(await waitHttp(API + '/api/health', 15000))) throw new Error('máy chủ chạy thử không lên (cổng 8799 bận?)');
  process.env.VITE_LB_URL = API; // Vite (tiến trình con) đọc biến này
  const base = await startServer('dev');
  const port = await startChrome();
  const c = await connect(port);
  await c.send('Emulation.setUserAgentOverride', { userAgent: UA });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
  let pass = 0;
  const failed = [];
  const ok = (b, m, x = '') => {
    if (b) pass++;
    else failed.push(m);
    console.log(`${b ? 'PASS' : 'FAIL'} ${m}${x ? ' (' + x + ')' : ''}`);
  };
  const click = (sel) => c.ev(`document.querySelector('${sel}').click()`);
  const closeSheet = async () => {
    await c.ev(`document.querySelector('#app > .sheet:not([hidden]) [data-close]')?.click()`);
    await c.waitFor(`[...document.querySelectorAll('#app > .sheet')].every((s) => s.hidden)`, 2000);
  };
  const admin = async (auth = KEY) => {
    const r = await fetch(API + '/api/admin?days=7', { headers: { Authorization: 'Bearer ' + auth } });
    return { status: r.status, ...(await r.json()) };
  };
  const sum = async () => Object.values((await admin()).days).reduce((a, d) => (Object.entries(d).forEach(([k, n]) => (a[k] = (a[k] ?? 0) + n)), a), {});
  const flush = () => c.ev(`import('/src/online/metrics.ts').then((m) => m.flushMetrics())`);

  await c.nav(base);
  await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))`);
  await c.nav(base);

  // ── chơi 1 ván 0 điểm, rồi bay qua vài ống bằng cách tự vỗ theo khe ──
  await c.tap(180, 420);
  ok(await c.waitFor(`game.state === 'over'`, 15000), 'ván 1 kết thúc');
  await c.waitFor('game.canRetry', 3000);
  await c.ev(`game.restart(); window.__bot = setInterval(() => {
    if (game.state !== 'playing') return;
    if (game.score >= 3) return clearInterval(window.__bot);
    const o = game.obstacles.find((p) => p.x + 60 > game.bird.x);
    const y = o ? (o.topY + o.botY) / 2 : 320;
    if (game.bird.y > y + 14 && game.bird.vy >= 0) game.input();
  }, 16)`);
  await c.waitFor(`game.state === 'over'`, 40000);
  const score = await c.ev('game.score');
  ok(score > 0, 'ván 2 có điểm', String(score));
  ok(await c.waitFor(`document.getElementById('death-net')?.textContent.includes('Hạng 1/1') || document.body.innerText.includes('Hạng 1/1')`, 5000), 'màn thua hiện hạng online');

  // ── bảng xếp hạng ──
  await click('#btn-lb');
  await c.waitFor(`!document.getElementById('sheet-lb').hidden`, 2000);
  await click('#lb-tabs [data-tab="all"]');
  ok(await c.waitFor(`document.querySelector('#lb-body li.me .sc')?.textContent === '${score}'`, 4000), 'bảng Mọi lúc có điểm của mình');
  await c.ev(`document.getElementById('lb-name').value = 'Chim Thử'; document.getElementById('lb-name-form').requestSubmit()`);
  await c.waitFor(`document.querySelector('#lb-body li.me .nm')?.textContent.includes('Chim Thử')`, 4000);
  ok((await admin()).top[0]?.name === 'Chim Thử', 'đổi tên tới máy chủ');
  await closeSheet();

  // ── thống kê ──
  await flush();
  let n = await sum();
  ok(n.visit === 1 && n.new === 1 && n.run === 2 && n.runs_1 === 1, 'đếm đúng lượt vào + số ván', JSON.stringify(n));
  await c.nav(base);
  await flush();
  n = await sum();
  ok(n.visit === 1, 'tải lại trang không đếm thêm lượt vào');

  // ── góp ý ──
  const EVIL = '<img src=x onerror="window.__xss=1"> nút hơi nhỏ';
  await click('#btn-settings');
  ok(await c.ev(`!document.getElementById('set-stats-row').hidden`), 'Cài đặt có công tắc thống kê');
  await click('#set-feedback');
  await c.waitFor(`!document.getElementById('sheet-feedback').hidden`, 2000);
  await click('#fb-send');
  ok((await c.ev(`document.getElementById('toast').textContent`)).includes('Viết vài chữ'), 'góp ý trống → nhắc viết, không gửi');
  await c.ev(`(() => { const t = document.getElementById('fb-text'); t.value = ${JSON.stringify(EVIL)}; t.dispatchEvent(new Event('input')); })()`);
  const preview = await c.ev(`document.getElementById('fb-preview').textContent`);
  await click('#fb-send');
  ok(await c.waitFor(`document.getElementById('sheet-feedback').hidden && document.getElementById('toast').textContent.includes('Đã nhận')`, 4000), 'gửi góp ý → báo đã nhận');
  ok((await admin()).feedback[0]?.text === preview, 'máy chủ nhận đúng y nội dung xem trước');

  // ── tắt thống kê ──
  await click('#btn-settings');
  await click('#set-stats');
  await closeSheet();
  await c.tap(180, 420);
  await c.waitFor(`game.state === 'over'`, 15000);
  await flush();
  ok((await sum()).run === 2, 'tắt thống kê → ván sau không được đếm');
  await c.nav(base);
  await click('#btn-settings');
  ok((await c.ev(`document.getElementById('set-stats').getAttribute('aria-checked')`)) === 'false', 'lựa chọn tắt còn giữ sau khi tải lại');
  await closeSheet();

  // ── trang quản trị ──
  ok((await admin('sai')).status === 401, 'sai mã quản trị → bị chặn');
  const a = await connect(port, { newTab: true });
  await a.send('Page.navigate', { url: API + '/admin' });
  await a.waitFor(`document.readyState === 'complete' && !!document.getElementById('key')`, 5000);
  await a.ev(`document.getElementById('key').value = '${KEY}'; document.getElementById('login').requestSubmit()`);
  ok(await a.waitFor(`!document.getElementById('app').hidden && document.querySelectorAll('#days tr').length === 2`, 5000), 'trang /admin hiện số liệu theo ngày');
  await sleep(300);
  ok((await a.ev(`document.getElementById('fb').textContent.includes('onerror') && window.__xss === undefined && !document.querySelector('#fb img')`)) === true, 'góp ý chứa HTML chỉ hiện thành chữ');
  if (process.env.SHOT) await a.shot(process.env.SHOT);
  ok(a.errors.length === 0, 'trang /admin không lỗi JS', a.errors.join(' | '));
  await a.close();

  // ── đổi tên lúc mất mạng, có điểm đang chờ mang tên cũ → có mạng lại: lên bảng bằng tên mới ──
  const net = (on) => c.send('Network.setBlockedURLs', { urls: on ? [] : ['*localhost:8799*'] });
  await c.send('Network.enable');
  const board = async () => (await (await fetch(API + '/api/leaderboard?board=all')).json()).top.map((e) => `${e.name}:${e.score}`);
  const offlineRename = async (name, score) => {
    await net(false);
    await c.ev(`(() => { const p = JSON.parse(localStorage.getItem('flapRoast.profile')); localStorage.setItem('flapRoast.lbOutbox', JSON.stringify({ all: { player: p.id, name: p.name, score: ${score}, pipes: ${score}, durationMs: 200000, board: 'all', skin: 'classic', v: 'x' } })); })()`);
    await c.ev(`(() => { const i = document.getElementById('lb-name'); i.value = ${JSON.stringify(name)}; i.form.requestSubmit(); })()`);
    const queued = await c.waitFor(`!!localStorage.getItem('flapRoast.lbRename')`, 9000);
    await net(true);
    await sleep(3200); // máy chủ giới hạn 1 lần gửi / 3 giây
    await c.ev(`window.dispatchEvent(new Event('online'))`);
    await c.waitFor(`localStorage.getItem('flapRoast.lbOutbox') === '{}'`, 9000);
    return queued;
  };
  ok(await offlineRename('Tên Offline', 90), 'đổi tên lúc mất mạng → xếp hàng gửi sau');
  ok((await board()).includes('Tên Offline:90'), 'có mạng lại → điểm chờ lên bảng với tên MỚI', (await board()).join());
  await offlineRename('con đĩ', 95);
  ok((await board()).includes('Tên Offline:95'), 'tên bị máy chủ từ chối → về tên cũ, điểm không mất', (await board()).join());

  // ── máy chủ sập ──
  await c.ev(`localStorage.removeItem('flapRoast.settings')`);
  await stopServer();
  await c.nav(base);
  await c.tap(180, 420);
  ok(await c.waitFor(`game.state === 'over'`, 15000), 'máy chủ sập → vẫn chơi được');
  await flush();
  ok((await c.ev(`JSON.stringify(JSON.parse(localStorage.getItem('flapRoast.metrics')).days)`)).includes('"run":1'), 'số đếm giữ lại chờ gửi sau');
  await click('#btn-lb');
  await click('#lb-tabs [data-tab="all"]');
  ok(await c.waitFor(`document.getElementById('lb-body').textContent.includes('Không kết nối được')`, 8000), 'bảng xếp hạng báo mất kết nối, có nút Thử lại');

  const errs = c.errors;
  await c.close();
  console.log(`\nKết quả: ${pass} đạt, ${failed.length} lỗi; lỗi JS trên trang: ${errs.length}`);
  for (const f of failed) console.log('  ✗ ' + f);
  for (const e of errs) console.log('  JS: ' + e);
  return !failed.length && !errs.length;
});
