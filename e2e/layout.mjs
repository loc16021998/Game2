// npm run e2e:layout [-- --only phone-360] [-- --shots <thư mục>]
// Audit bố cục trên trang dev: mỗi kiểu máy × mỗi màn / bảng → tìm nút bị che, chồng nhau, quá nhỏ so với vùng chạm
// tối thiểu (--tap của chính kiểu máy đó), chữ bị cắt / tràn khung, phần tử nằm ngoài màn. Có lỗi → mã thoát 1.
// --shots: lưu ảnh chụp từng màn để soi bằng mắt (thư mục ngoài repo, vd thư mục temp).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';
import { arg, runMain, startChrome, startServer } from './harness.mjs';

/** kiểu máy: touch = màn cảm ứng; screen = kích thước màn hình thật (phân biệt điện thoại / máy tính bảng / máy gập) */
const PROFILES = [
  { id: 'phone-320', w: 320, h: 568, touch: true },
  { id: 'phone-360', w: 360, h: 640, touch: true },
  { id: 'phone-390', w: 390, h: 844, touch: true },
  { id: 'desktop-1280x720', w: 1280, h: 720, touch: false },
  { id: 'desktop-740x360', w: 740, h: 360, touch: false },
  { id: 'desktop-900x300', w: 900, h: 300, touch: false },
  { id: 'tablet-1024x360', w: 1024, h: 360, touch: true, sw: 1366, sh: 1024 },
  { id: 'fold-book', w: 884, h: 1104, touch: true, fold: { orientation: 'vertical', offset: 442 } },
  // điện thoại xoay ngang: chỉ kiểm tra lớp nhắc "xoay dọc" che kín game
  { id: 'phone-landscape', w: 740, h: 360, touch: true, rotateOnly: true },
];

/** chạy trong trang: trả danh sách lỗi bố cục của lớp đang hiện (bảng đang mở, hoặc cả #app) */
const CHECK = `(() => {
  const vw = innerWidth, vh = innerHeight, out = [];
  const app = document.getElementById('app');
  // vùng chạm tối thiểu của kiểu máy này (biến --tap tính theo khung game)
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;visibility:hidden;width:var(--tap);height:1px';
  app.appendChild(probe);
  const tap = probe.getBoundingClientRect().width;
  probe.remove();
  const vis = (e) => {
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const d = e.closest('details');
    if (d && !d.open && !e.closest('summary')) return false; // nội dung mục đang gập
    for (let n = e; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (n.hidden || cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
    }
    return true;
  };
  const scrollP = (e) => {
    for (let n = e.parentElement; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (/(auto|scroll)/.test(cs.overflowY + cs.overflowX)) return n;
    }
    return null;
  };
  const name = (e) => (e.id ? '#' + e.id : e.tagName.toLowerCase() + (e.classList.length ? '.' + [...e.classList].join('.') : '')) +
    ' "' + (e.textContent || e.getAttribute('aria-label') || '').trim().replace(/\\s+/g, ' ').slice(0, 20) + '"';
  // vùng chạm thật = hình nút + phần nới vô hình bằng ::after (position:absolute, inset âm)
  const hit = (e, r) => {
    let w = r.width, h = r.height;
    const a = getComputedStyle(e, '::after');
    if (a.content !== 'none' && a.position === 'absolute') {
      const px = (v) => parseFloat(v) || 0;
      h = Math.max(h, h - px(a.top) - px(a.bottom));
      w = Math.max(w, w - px(a.left) - px(a.right));
    }
    return { w, h };
  };
  const root = document.querySelector('#app > .sheet:not([hidden])') || app;
  // hàng nút ghim đáy thẻ thua: nội dung cuộn lướt bên dưới là cố ý (cuộn lên là bấm được)
  const pinned = (a, b) => !!a.closest('.over-cta') !== !!b.closest('.over-cta') && !!a.closest('.card') && !!b.closest('.card');
  const ints = [...root.querySelectorAll('button, a[href], input, select, [role=button], summary')].filter(vis).filter((e) => !e.classList.contains('debug-toggle'));
  for (const e of ints) {
    const r = e.getBoundingClientRect();
    const sp = scrollP(e);
    const hs = hit(e, r);
    if (hs.w < tap - 4 || hs.h < tap - 8) out.push('SMALL ' + name(e) + ' ' + Math.round(hs.w) + 'x' + Math.round(hs.h) + ' (tối thiểu ~' + Math.round(tap) + ')');
    if (!sp && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) out.push('OUTSIDE ' + name(e));
    const cx = Math.min(vw - 1, Math.max(0, r.left + r.width / 2));
    const cy = Math.min(vh - 1, Math.max(0, r.top + r.height / 2));
    const inView = !sp || (() => { const s = sp.getBoundingClientRect(); return cy > s.top && cy < s.bottom; })();
    const top = document.elementFromPoint(cx, cy);
    if (inView && top && top !== e && !e.contains(top) && !top.contains(e) && !pinned(e, top)) out.push('COVERED ' + name(e) + ' bởi ' + name(top));
    // chữ trong nút bị cắt theo chiều dọc (nút bị ép thấp hơn nội dung, overflow: hidden)
    const ocs = getComputedStyle(e);
    if (/(hidden|clip)/.test(ocs.overflowY) && e.scrollHeight > e.clientHeight + 3 && e.textContent.trim()) out.push('CLIP-V ' + name(e) + ' ' + e.scrollHeight + '>' + e.clientHeight);
  }
  // thông báo nổi (toast) đè lên nội dung bảng đang mở — toast để chạm xuyên nên kiểm tra COVERED không thấy
  const toast = document.getElementById('toast');
  if (root !== app && toast && vis(toast)) {
    const t = toast.getBoundingClientRect();
    for (const e of ints) {
      const r = e.getBoundingClientRect();
      if (Math.min(r.right, t.right) - Math.max(r.left, t.left) > 2 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 2) { out.push('TOAST-OVER ' + name(e)); break; }
    }
  }
  for (let i = 0; i < ints.length; i++)
    for (let j = i + 1; j < ints.length; j++) {
      if (ints[i].contains(ints[j]) || ints[j].contains(ints[i]) || pinned(ints[i], ints[j])) continue;
      const a = ints[i].getBoundingClientRect(), b = ints[j].getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) out.push('OVERLAP ' + name(ints[i]) + ' & ' + name(ints[j]));
    }
  for (const e of root.querySelectorAll('*')) {
    if (e.children.length || e.closest('.sr-only') || e.id === 'sr-live' || !vis(e)) continue;
    const cs = getComputedStyle(e);
    if (/(auto|scroll)/.test(cs.overflowX)) continue;
    if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && cs.overflow !== 'visible' && cs.textOverflow !== 'ellipsis') out.push('CLIP ' + name(e) + ' ' + e.scrollWidth + '>' + e.clientWidth);
    const r = e.getBoundingClientRect();
    if (!scrollP(e) && (r.right > vw + 1 || r.left < -1) && e.textContent.trim()) out.push('TEXTOUT ' + name(e));
  }
  return [...new Set(out)];
})()`;

const SHEETS_CLOSED = `[...document.querySelectorAll('#app > .sheet')].every((s) => s.hidden)`;

async function auditProfile(debugPort, base, p, shotsDir) {
  const c = await connect(debugPort, { newTab: true });
  const issues = [];
  let checked = 0;
  try {
    if (p.touch) await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await c.send('Emulation.setDeviceMetricsOverride', {
      width: p.w,
      height: p.h,
      deviceScaleFactor: 2,
      mobile: p.touch,
      screenWidth: p.sw ?? p.w,
      screenHeight: p.sh ?? p.h,
      ...(p.fold ? { displayFeature: { ...p.fold, maskLength: 0 }, devicePosture: { type: 'folded' } } : {}),
    });
    const click = (sel) => c.ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return false; e.click(); return true; })()`);
    const closeSheet = async () => {
      await c.ev(`document.querySelector('#app > .sheet:not([hidden]) [data-close]')?.click()`);
      await c.waitFor(SHEETS_CLOSED, 2000);
    };
    const check = async (state) => {
      // màn đang mờ dần chưa tính: lần mở nguội ở bản dev CSS nạp bằng JS → màn thua thoáng hiện rồi mới ẩn (bản build không bị)
      await c.waitFor(`[...document.querySelectorAll('.screen:not(.show)')].every((s) => (s.getAnimations().forEach((a) => a.finish()), getComputedStyle(s).visibility === 'hidden'))`, 3000);
      await sleep(350); // hết hoạt ảnh mở bảng / thẻ
      const found = await c.ev(CHECK);
      checked++;
      for (const f of found) issues.push(`${p.id} · ${state}: ${f}`);
      if (shotsDir) await c.shot(join(shotsDir, `${p.id}--${state.replace(/[^a-z0-9-]+/gi, '_')}.png`));
    };
    const sheetFrom = async (sel, state) => {
      if (!(await click(sel))) return issues.push(`${p.id} · ${state}: không tìm thấy nút ${sel}`);
      if (!(await c.waitFor(`!(${SHEETS_CLOSED})`, 3000))) return issues.push(`${p.id} · ${state}: bấm ${sel} không mở bảng`);
      await check(state);
      await closeSheet();
    };
    // dữ liệu trắng, bỏ qua bảng mời viết lời thách
    const fresh = async (query) => {
      await c.nav(base + query);
      await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))`);
      await c.nav(base + query);
    };

    await fresh('?seed=3');
    if (p.rotateOnly) {
      const shown = await c.ev(`(() => { const r = document.getElementById('rotate-hint'); const b = r.getBoundingClientRect();
        return getComputedStyle(r).display !== 'none' && b.width >= innerWidth - 1 && b.height >= innerHeight - 1; })()`);
      checked++;
      if (!shown) issues.push(`${p.id}: lớp nhắc "Xoay dọc" không che kín màn`);
      return { issues, checked };
    }
    if (p.fold) {
      const inside = await c.ev(`document.getElementById('app').getBoundingClientRect().right <= ${p.fold.offset} + 1`);
      checked++;
      if (!inside) issues.push(`${p.id}: khung game vắt qua nếp gấp`);
    }

    // ── màn chờ + các bảng mở từ màn chờ ──
    await check('ready');
    for (const [sel, nm] of [['#btn-badges', 'badges'], ['#btn-settings', 'settings'], ['#btn-lb', 'leaderboard'], ['#btn-practice', 'practice'], ['#btn-quest', 'quest'], ['#btn-shop', 'shop'], ['#ready-prog', 'missions']])
      await sheetFrom(sel, `sheet-${nm}`);
    // ── màn chờ ở từng chế độ ──
    await click('#btn-mode');
    await check('ready-daily');
    await click('#btn-mode');
    await click('#btn-practice');
    await c.waitFor(`!document.getElementById('sheet-practice').hidden`, 2000);
    await click('#practice-go');
    await c.waitFor(`!document.getElementById('practice-chip').hidden && ${SHEETS_CLOSED}`, 2000);
    await check('ready-practice');
    await click('#btn-practice-off');
    await click('#btn-quest');
    await c.waitFor(`!document.getElementById('sheet-quest').hidden`, 2000);
    await click('.quest-card:not(.locked)');
    await c.waitFor(`!document.getElementById('quest-chip').hidden && ${SHEETS_CLOSED}`, 2000);
    await check('ready-quest');
    await click('#btn-quest-off');
    // thách đấu từ link: tên dài + lời nhắn
    await c.nav(base + '?vs=3.p.25.default&n=' + encodeURIComponent('Nguyễn Văn Thách Đấu') + '&t=' + encodeURIComponent('Chơi dở quá đi'));
    await closeSheet();
    await check('ready-challenge');
    await click('#btn-vs-quit');

    // ── đang chơi / tạm dừng / thua + các bảng ở màn thua ──
    await c.nav(base + '?seed=3');
    await c.key('Space', ' ', 32);
    await c.waitFor(`document.getElementById('app').dataset.state === 'playing'`, 2000);
    await check('playing');
    await click('#btn-pause');
    await check('paused');
    await click('#btn-pause');
    if (!(await c.waitFor(`document.getElementById('app').dataset.state === 'over' && !document.getElementById('screen-over').classList.contains('guard')`, 15000)))
      issues.push(`${p.id}: không tới được màn thua`);
    await closeSheet(); // bảng tự bật sau ván (nếu có)
    await check('over');
    for (const [sel, nm] of [['#btn-analysis', 'analysis'], ['#btn-album', 'album'], ['#btn-weekly', 'weekly'], ['#btn-rivals', 'rivals'], ['#btn-card', 'card']])
      await sheetFrom(sel, `sheet-${nm}`);
    for (const e of c.errors) issues.push(`${p.id}: lỗi JS: ${e}`);
  } finally {
    await c.close();
  }
  return { issues, checked };
}

await runMain(async () => {
  const only = arg('--only', '');
  const shotsDir = arg('--shots', '');
  if (shotsDir) mkdirSync(shotsDir, { recursive: true });
  const base = await startServer('dev');
  const debugPort = await startChrome();
  const all = [];
  let total = 0;
  for (const p of PROFILES.filter((x) => !only || only.split(',').includes(x.id))) {
    const t0 = Date.now();
    const { issues, checked } = await auditProfile(debugPort, base, p, shotsDir);
    total += checked;
    all.push(...issues);
    console.log(`${issues.length ? '✗' : '✓'} ${p.id.padEnd(18)} ${checked} màn, ${issues.length} lỗi (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
    for (const i of issues) console.log('    ' + i);
  }
  console.log(`\nKết quả: ${total} màn đã soi, ${all.length} lỗi bố cục${shotsDir ? `; ảnh chụp: ${shotsDir}` : ''}`);
  return all.length === 0;
});
