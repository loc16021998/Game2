// Kết nối tối giản tới Chrome qua DevTools Protocol (không cần thư viện ngoài, dùng WebSocket có sẵn của Node).
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function connect(debugPort) {
  const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = list.find((t) => t.type === 'page');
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
  /** chờ tới khi biểu thức JS đúng (hỏi mỗi 10ms); hết hạn → false */
  const waitFor = async (expr, timeoutMs = 8000) => {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (await ev(`!!(${expr})`)) return true;
      await sleep(10);
    }
    return false;
  };
  const nav = async (url) => {
    await send('Page.navigate', { url });
    await sleep(300);
    await waitFor(`document.readyState === 'complete' && typeof game !== 'undefined'`, 15000);
  };
  await send('Runtime.enable');
  await send('Page.enable');
  return { send, ev, key, tap, mash, waitFor, nav, errors, close: () => ws.close() };
}
