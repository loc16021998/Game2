// Kiểm thử thao tác chạm thật (touch qua DevTools Protocol) trên trang dev.
// Mỗi tình huống chạy ở 1 ván riêng và CHỜ ĐÚNG TRẠNG THÁI (waitFor) thay vì ngủ một khoảng cố định:
// không phụ thuộc chim chết sớm hay muộn → kết quả ổn định giữa các lần chạy.
import { sleep } from './cdp.mjs';

const SHEETS_CLOSED = `[...document.querySelectorAll('#app > .sheet')].every((s) => s.hidden)`;
const OPEN_SHEETS = `[...document.querySelectorAll('#app > .sheet')].filter((s) => !s.hidden).map((s) => s.id).join()`;

export async function runInteract(c, base) {
  let pass = 0;
  const failed = [];
  const ok = (cond, msg, extra = '') => {
    if (cond) pass++;
    else failed.push(msg);
    console.log(`${cond ? 'PASS' : 'FAIL'} ${msg}${extra ? ` (${extra})` : ''}`);
  };
  const rect = (sel) =>
    c.ev(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect();
      return r.width ? { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: r.right, b: r.bottom } : null; })()`);
  const st = () => c.ev('game.state');
  const click = (sel) => c.ev(`document.querySelector('${sel}')?.click()`);
  /** trang mới, dữ liệu trắng nhưng bỏ qua bảng mời viết lời thách (để "Thách bạn" có hành vi cố định) */
  const fresh = async (query) => {
    await c.nav(base + query);
    await c.ev(`localStorage.clear(); localStorage.setItem('flapRoast.taunt', JSON.stringify({ text: '', asked: true }))`);
    await c.nav(base + query);
  };

  // ── A. Màn chờ: chạm hụt quanh nút không bắt đầu ván ──
  await fresh('?seed=5');
  ok((await st()) === 'ready', 'màn chờ khi tải trang');
  let r = await rect('#screen-ready .ready-row');
  await c.tap(r.cx, r.y - 3);
  ok((await st()) === 'ready', 'chạm hụt sát hàng nút dưới → vẫn màn chờ');
  r = await rect('#btn-mute');
  await c.tap(r.cx, r.b + 4);
  ok((await st()) === 'ready', 'chạm hụt sát hàng nút trên → vẫn màn chờ');

  await click('#btn-practice');
  await c.waitFor(`!document.getElementById('sheet-practice').hidden`);
  await click('#practice-go');
  await c.waitFor(`!document.getElementById('practice-chip').hidden && ${SHEETS_CLOSED}`);
  r = await rect('#practice-chip');
  await c.tap(r.x + 12, r.y + 8);
  ok((await st()) === 'ready', 'chạm vào chữ trên chip Luyện tập → vẫn màn chờ');
  await c.tap(r.r - 6, r.y - 5);
  ok((await st()) === 'ready', 'chạm ngay trên chip → vẫn màn chờ');
  r = await rect('#btn-practice-off');
  await c.tap(r.cx, r.cy);
  ok(await c.waitFor(`document.getElementById('practice-chip').hidden`, 2000), 'bấm ✕ Tắt → tắt luyện tập');

  // ── B. Nút Back đóng bảng, không rời game ──
  await click('#btn-settings');
  await c.waitFor(`!${SHEETS_CLOSED}`);
  await c.ev('history.back()');
  ok(await c.waitFor(SHEETS_CLOSED, 2000), 'Back đóng bảng Cài đặt');
  ok((await st()) === 'ready' && (await c.ev('location.pathname')) === new URL(base).pathname, 'Back không rời trang game');

  // ── C. Đang chơi: tạm dừng / tiếp tục / tắt tiếng / ẩn tab / phím P (bất tử → chim không chết giữa chừng) ──
  await fresh('?debug=1&god=1&seed=5');
  await c.tap(180, 330);
  ok(await c.waitFor(`game.state === 'playing'`, 2000), 'chạm giữa màn → bắt đầu ván');
  r = await rect('#btn-pause');
  await c.tap(r.cx, r.cy);
  ok(await c.waitFor('game.paused === true', 1000), 'nút ⏸ → tạm dừng');
  const y0 = await c.ev('game.bird.y');
  await sleep(300);
  ok((await c.ev('game.bird.y')) === y0, 'chim đứng yên khi tạm dừng');
  await c.tap(180, 330);
  ok(await c.waitFor('game.paused === false', 5000), 'chạm màn → đếm ngược rồi chơi tiếp');
  r = await rect('#btn-mute');
  const mutedBefore = await c.ev(`document.getElementById('btn-mute').getAttribute('aria-pressed')`);
  await c.tap(r.cx, r.cy);
  ok((await c.ev('game.paused')) === false && (await st()) === 'playing', 'bấm 🔊 khi đang chơi không tạm dừng');
  ok((await c.ev(`document.getElementById('btn-mute').getAttribute('aria-pressed')`)) !== mutedBefore, 'bấm 🔊 đổi trạng thái tắt tiếng');
  await c.tap(r.cx, r.cy);
  await c.ev(`Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
  ok(await c.waitFor('game.paused === true', 1000), 'chuyển tab / tắt màn hình → tự tạm dừng');
  await c.ev(`Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange'))`);
  await c.tap(180, 330);
  await c.waitFor('game.paused === false', 5000);
  await c.key('KeyP', 'p', 80);
  ok(await c.waitFor('game.paused === true', 1000), 'phím P → tạm dừng');

  // Điện thoại có thể xoá trắng canvas phụ (ảnh ống / cảnh dựng sẵn) lúc app nằm nền → quay lại phải dựng lại, không thì ống tàng hình.
  await c.ev(`(() => {
    const P = CanvasRenderingContext2D.prototype, di = P.drawImage;
    window.__src = new Set();
    P.drawImage = function (img, ...a) { if (img instanceof HTMLCanvasElement) window.__src.add(img); return di.call(this, img, ...a); };
    window.__empty = () => [...window.__src].filter((v) => !v.getContext('2d').getImageData(0, 0, v.width, v.height).data.some((x) => x)).length;
    window.__frames = async () => { window.__src.clear(); for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); return window.__src.size; };
  })()`);
  const before = await c.ev('window.__frames()');
  await c.ev(`window.__src.forEach((v) => v.getContext('2d').clearRect(0, 0, 1e4, 1e4))`);
  await c.ev('window.__frames()');
  const blanked = await c.ev('window.__empty()');
  await c.ev(`document.dispatchEvent(new Event('visibilitychange'))`); // trang đang ở trạng thái 'visible' = vừa quay lại
  await c.ev('window.__frames()');
  ok(before >= 3 && blanked >= 3 && (await c.ev('window.__empty()')) === 0, 'quay lại app: ống + cảnh nền bị xoá trắng được dựng lại', `${before} ảnh, ${blanked} trắng`);

  // ── D. Thua: tap dồn ngay lúc chết không bấm nhầm nút phụ, không chơi lại ngay ──
  await fresh('?seed=5');
  await c.tap(180, 330);
  await c.waitFor(`game.state === 'playing'`, 2000);
  ok(await c.waitFor(`game.state === 'over'`, 10000), 'chim rơi → màn thua');
  const guard = await c.ev(`document.getElementById('screen-over').classList.contains('guard')`);
  const share = await c.layoutCenter('#btn-share');
  await c.mash(share.cx, share.cy, 8);
  const stateAfterMash = await st();
  ok(guard, 'thẻ thua đang khoá ngay lúc vừa chết');
  ok(await c.ev(SHEETS_CLOSED), 'tap dồn vào "Thách bạn" lúc vừa chết không mở bảng', await c.ev(OPEN_SHEETS));
  ok((await c.ev('game.replaying')) === false, 'tap dồn không mở Xem lại');
  ok(stateAfterMash === 'over', 'tap dồn không chơi lại ngay', stateAfterMash);
  ok(await c.waitFor(`game.canRetry && !document.getElementById('screen-over').classList.contains('guard')`, 3000), 'hết tap → mở khoá');
  r = await rect('#btn-retry');
  await c.tap(r.cx, r.cy);
  ok(await c.waitFor(`game.state === 'playing'`, 2000), 'bấm Chơi lại → vào ván mới');

  // ── Bàn phím: Ctrl+R không bị game nuốt, Tab chạy vòng trong bảng ──
  await fresh('?seed=5');
  await c.tap(180, 330);
  await c.waitFor(`game.state === 'over' && game.canReplay`, 12000);
  const combo = await c.ev(`['ctrlKey', 'metaKey'].map((m) => { const e = new KeyboardEvent('keydown', { code: 'KeyR', [m]: true, bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented || game.replaying; })`);
  ok(combo.every((x) => x === false), 'Ctrl+R / Cmd+R ở màn thua → trình duyệt tải lại, không mở Xem lại', combo.join());
  await click('#btn-lb');
  await c.waitFor(`!${SHEETS_CLOSED}`);
  let escaped = 0;
  for (let i = 0; i < 15; i++) {
    for (const type of ['keyDown', 'keyUp']) await c.send('Input.dispatchKeyEvent', { type, code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9, modifiers: i > 9 ? 8 : 0 });
    if (!(await c.ev(`document.getElementById('sheet-lb').contains(document.activeElement)`))) escaped++;
  }
  ok(escaped === 0, 'Tab / Shift+Tab không rơi ra ngoài bảng đang mở', String(escaped));

  // ── E. Hai tab: tab khác (giả bằng iframe cùng trang gốc) ghi tiến độ → ván ở tab này không được ghi đè ──
  await fresh('?seed=5');
  await c.ev(`(() => {
    const f = document.createElement('iframe'); f.style.display = 'none'; document.body.append(f);
    const s = (k, v) => f.contentWindow.localStorage.setItem('flapRoast.' + k, JSON.stringify({ ...JSON.parse(localStorage.getItem('flapRoast.' + k) || '{}'), ...v }));
    s('stats', { bestScore: 50, totalRuns: 40 }); s('wallet', { coins: 500, owned: ['trail:fire'] }); s('progress', { xp: 2000 });
  })()`);
  ok(await c.waitFor(`document.getElementById('ready-best').textContent === '50'`, 2000), 'tab khác phá kỷ lục → màn chờ tab này cập nhật');
  await c.tap(180, 330);
  await c.waitFor(`game.state === 'over'`, 12000);
  const kept = await c.ev(`(() => { const g = (k) => JSON.parse(localStorage.getItem('flapRoast.' + k)); return [g('stats').bestScore, g('stats').totalRuns, g('wallet').coins >= 500, g('progress').xp > 2000]; })()`);
  ok(JSON.stringify(kept) === '[50,41,true,true]', 'chơi tiếp ở tab này không làm mất tiến độ của tab kia', JSON.stringify(kept));

  return { pass, failed };
}
