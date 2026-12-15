// Kết nối tối giản tới Chrome qua DevTools Protocol (không cần thư viện ngoài, dùng WebSocket có sẵn của Node).
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Kết nối tới tab đầu tiên, hoặc (newTab) mở tab mới riêng — giả lập cảm ứng đã bật thì không tắt hẳn được trong
 * cùng tab (vẫn báo pointer: coarse), nên mỗi kiểu máy chạy ở tab mới cho sạch. close() đóng luôn tab mới.
 */
export async function connect(debugPort, { newTab = false } = {}) {
  const page = newTab
    ? await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json()
    : (await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.addEventListener('message', (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      pending.get(d.id)(d);
      pending.delete(d.id);
    }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(JSON.stringify(d.params.args.map((a) => a.value ?? a.description)));
  });
  const send = (method, params = {}) =>
    new Promise((r) => {
      const i = ++id;
      pending.set(i, r);
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) throw new Error(`eval failed: ${expr}\n${r.result.exceptionDetails.exception?.description ?? r.result.exceptionDetails.text}`);
    return r.result?.result?.value;
  };
  const key = async (code, k, vk) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: k, windowsVirtualKeyCode: vk });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k, windowsVirtualKeyCode: vk });
  };
  const tap = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    await sleep(30);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(60);
  };
  /** tap dồn: n lần chạm cách nhau ~50ms (người thật tap dồn ~6–10 lần/giây); game coi khoảng cách < 0,13s là đang dồn */
  const mash = async (x, y, n) => {
    for (let i = 0; i < n; i++) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await sleep(15);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(25);
    }
  };
  /**
   * Tâm của phần tử theo BỐ CỤC CUỐI (bỏ qua transform đang chạy, vd thẻ thua đang rơi xuống):
   * đo bằng getBoundingClientRect lúc hoạt ảnh chạy sẽ ra vị trí sai → chạm trúng nút khác.
   */
  const layoutCenter = (sel) =>
    ev(`(() => { const el = document.querySelector('${sel}'); if (!el) return null; let x = 0, y = 0;
      for (let e = el; e; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
      for (let e = el.parentElement; e; e = e.parentElement) { x -= e.scrollLeft; y -= e.scrollTop; }
      return { cx: x + el.offsetWidth / 2, cy: y + el.offsetHeight / 2 }; })()`);
  /** chờ tới khi biểu thức JS đúng (hỏi mỗi 10ms); hết hạn → false */
  const waitFor = async (expr, timeoutMs = 8000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await ev(`(async () => !!(await (${expr})))()`)) return true; // biểu thức trả Promise cũng được
      await sleep(10);
    }
    return false;
  };
  const nav = async (url) => {
    // trang cũ còn hiện tới lúc trang mới thay chỗ → xoá dấu đã-khởi-động của nó trước, khỏi nhận nhầm
    await ev("document.documentElement && (document.documentElement.dataset.booted = '0')").catch(() => {});
    await send('Page.navigate', { url });
    await sleep(300);
    await waitFor(`document.readyState === 'complete' && document.documentElement.dataset.booted === '1'`, 15000);
  };
  await send('Runtime.enable');
  await send('Page.enable');
  const shot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    (await import('node:fs')).writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  };
  const close = async () => {
    ws.close();
    if (newTab) await fetch(`http://127.0.0.1:${debugPort}/json/close/${page.id}`).catch(() => {});
  };
  return { send, ev, key, tap, mash, layoutCenter, waitFor, nav, shot, errors, close };
}

/** Nối tới service worker theo URL file của nó (tiến trình riêng, không chịu lệnh mạng của tab). Không có → null. */
export async function connectWorker(debugPort, url) {
  const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const t = list.find((x) => x.type === 'service_worker' && x.url === url);
  if (!t) return null;
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    waiting.get(d.id)?.(d);
    waiting.delete(d.id);
  };
  const send = (method, params = {}) =>
    new Promise((res) => {
      waiting.set(++id, res);
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ev = async (expression) =>
    (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  return { send, ev, close: () => ws.close() };
}
