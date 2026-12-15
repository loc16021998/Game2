// npm run e2e:midnight  — qua nửa đêm khi game đang mở (để máy qua đêm, tạm dừng rồi hôm sau chơi tiếp):
//   1) màn chờ Thử thách ngày để qua đêm → chạm là chơi ĐỀ HÔM NAY, không phải đề hôm qua
//   2) màn thua để qua đêm → Chơi lại ra đề hôm nay
//   3) ván bắt đầu hôm qua, kết thúc hôm nay → điểm ghi cho hôm qua, không tính vào Best hôm nay; chuỗi ngày không gãy
//   4) không chạm gì → chip ngày, đề và bảng nhiệm vụ đang mở tự đổi trong vài giây; đang chơi thì không bị đụng
// Đồng hồ trang được dịch bằng window.__off (ms); không đụng giờ máy.
// Biến môi trường: E2E_PORT, E2E_DEBUG_PORT, CHROME_PATH, E2E_URL (dùng server dev có sẵn).
import { connect, sleep } from './cdp.mjs';
import { runMain, startChrome, startServer } from './harness.mjs';

// trưa 10/03 (không có sự kiện mùa, xa giờ đổi mùa) + __off
const CLOCK = `(() => { const R = Date; const base = new R(2027, 2, 10, 12).getTime() - R.now(); window.__off = 0;
  const now = () => R.now() + base + window.__off;
  window.Date = class extends R { constructor(...a) { a.length ? super(...a) : super(now()); } static now() { return now(); } }; })()`;
const D1 = '2027-03-10';
const D2 = '2027-03-11';

await runMain(async () => {
  const base = await startServer('dev');
  const c = await connect(await startChrome());
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });
  await c.send('Page.addScriptToEvaluateOnNewDocument', { source: CLOCK });
  let pass = 0;
  const failed = [];
  const ok = (b, m, x = '') => {
    if (b) pass++;
    else failed.push(m);
    console.log(`${b ? 'PASS' : 'FAIL'} ${m}${x ? ' (' + x + ')' : ''}`);
  };
  const seedOf = (day) => c.ev(`import('/src/meta/daily.ts').then((m) => m.dailySeed('${day}'))`);
  const s1 = async () => c.ev('game.modeSeed');
  const stored = () => c.ev(`JSON.parse(localStorage.getItem('flapRoast.daily'))`);
  const over = async () => {
    if (!(await c.waitFor(`game.state === 'over'`, 15000))) throw new Error('ván không kết thúc');
  };
  const nextDay = () => c.ev('window.__off = 86_400_000');
  const fresh = async () => {
    await c.nav(base);
    await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))`);
    await c.nav(base);
    await c.ev(`document.getElementById('btn-mode').click()`);
    await c.waitFor(`game.mode === 'daily'`, 2000);
  };

  // ── 1) màn chờ để qua đêm ──
  await fresh();
  const [a, b] = [await seedOf(D1), await seedOf(D2)];
  ok((await s1()) === a && a !== b, 'hôm nay: đúng đề trong ngày');
  await nextDay();
  await c.tap(180, 420);
  await c.waitFor(`game.state === 'playing'`, 2000);
  ok((await s1()) === b, 'màn chờ để qua đêm → chạm chơi đề ngày mới');
  ok((await c.ev(`document.getElementById('daily-date').textContent`)).includes('11/03'), 'chip ngày đổi sang ngày mới');
  await over();

  // ── 2) màn thua để qua đêm ──
  await fresh();
  await c.tap(180, 420);
  await over();
  await nextDay();
  await sleep(700); // qua khoá chơi lại
  await c.tap(180, 40);
  ok(await c.waitFor(`game.state === 'playing'`, 2000), 'màn thua để qua đêm → chơi lại được');
  ok((await s1()) === b, 'chơi lại ra đề ngày mới');
  await over();
  ok((await stored()).streak === 2, 'chơi 2 ngày liền → chuỗi 2 ngày', `chuỗi ${(await stored()).streak}`);

  // ── 3) ván vắt qua nửa đêm ──
  await fresh();
  await c.tap(180, 420);
  await c.waitFor(`game.state === 'playing'`, 2000);
  await nextDay();
  await over();
  const st = await stored();
  ok(st.date === D1 && st.lastDate === D1 && st.attempts === 1, 'ván đề hôm qua → ghi cho hôm qua', JSON.stringify(st));
  const hist = await c.ev(`Object.keys(JSON.parse(localStorage.getItem('flapRoast.history'))?.daily ?? {}).join()`);
  ok(hist === D1, 'lịch sử ngày cũng ghi cho hôm qua', hist);
  ok(!(await c.ev(`JSON.parse(localStorage.getItem('flapRoast.dailyGhost'))?.date === '${D2}'`)), 'bóng ma đề hôm qua không thành bóng ma hôm nay');
  ok((await c.ev(`document.querySelector('#btn-mode .fresh')?.textContent ?? ''`)) === 'MỚI', 'nút 📅 báo hôm nay chưa chơi');
  await sleep(700);
  await c.tap(180, 40);
  await c.waitFor(`game.state === 'playing'`, 2000);
  ok((await s1()) === b, 'chơi lại ra đề ngày mới');
  await over();
  ok((await stored()).streak === 2 && (await stored()).date === D2, 'ván sau tính cho hôm nay, chuỗi nối tiếp');

  // ── 4) không chạm gì ──
  const chip = `document.getElementById('daily-date').textContent`;
  await fresh();
  await nextDay();
  ok(await c.waitFor(`${chip}.includes('11/03')`, 8000), 'không chạm: chip ngày tự đổi', await c.ev(chip));
  ok((await s1()) === b && (await c.ev('game.state')) === 'ready', 'không chạm: đề đổi theo, vẫn ở màn chờ');
  await fresh();
  await c.ev(`document.getElementById('ready-prog').click()`);
  const MISSIONS = `document.querySelector('#app > .sheet:not([hidden])')?.innerText ?? ''`;
  const before = await c.ev(MISSIONS);
  await nextDay();
  ok(before && (await c.waitFor(`(${MISSIONS}) && (${MISSIONS}) !== ${JSON.stringify(before)}`, 8000)), 'bảng nhiệm vụ đang mở tự đổi sang bộ mới');
  await c.nav(base + '?debug=1&god=1');
  await c.tap(180, 420);
  await c.waitFor(`game.state === 'playing'`, 2000);
  await nextDay();
  await sleep(6000);
  ok((await s1()) === a && (await c.ev('game.state')) === 'playing', 'đang chơi: ván và đề giữ nguyên khi sang ngày');

  const errs = c.errors;
  await c.close();
  console.log(`\nKết quả: ${pass} đạt, ${failed.length} lỗi; lỗi JS trên trang: ${errs.length}`);
  for (const f of failed) console.log('  ✗ ' + f);
  for (const e of errs) console.log('  JS: ' + e);
  return !failed.length && !errs.length;
});
