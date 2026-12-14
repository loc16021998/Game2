// npm run e2e [-- --repeat 5]
// Tự bật Vite dev (cổng riêng, mặc định 5179) + Chrome headless (cổng gỡ lỗi 9333, hồ sơ tạm trong thư mục temp của máy),
// chạy kiểm thử thao tác chạm, rồi tắt đúng 2 tiến trình mình đã bật. Không ghi file nào vào repo.
// Biến môi trường: E2E_PORT, E2E_DEBUG_PORT, CHROME_PATH, E2E_URL (dùng server có sẵn, không tự bật Vite).
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect, sleep } from './cdp.mjs';
import { runInteract } from './interact.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
const repeat = Math.max(1, Number(arg('--repeat', '1')) || 1);
const port = Number(process.env.E2E_PORT ?? 5179);
const debugPort = Number(process.env.E2E_DEBUG_PORT ?? 9333);
const chromePath =
  process.env.CHROME_PATH ??
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((p) => existsSync(p));
if (!chromePath) {
  console.error('Không tìm thấy Chrome — đặt biến CHROME_PATH');
  process.exit(2);
}

const children = [];
const profile = mkdtempSync(join(tmpdir(), 'flap-e2e-'));
function cleanup() {
  for (const ch of children) {
    if (ch.exitCode !== null) continue;
    // Windows: Chrome / Vite có tiến trình con → tắt cả cây của đúng PID mình bật
    if (process.platform === 'win32') {
      try {
        execFileSync('taskkill', ['/PID', String(ch.pid), '/T', '/F'], { stdio: 'ignore' });
      } catch {
        /* đã tắt */
      }
    } else ch.kill('SIGTERM');
  }
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    /* Chrome còn giữ file vài trăm ms — để hệ điều hành dọn thư mục temp */
  }
}
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});

async function waitHttp(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return true;
    } catch {
      /* chưa lên */
    }
    await sleep(200);
  }
  return false;
}

let exitCode = 1;
try {
  let base = process.env.E2E_URL;
  if (!base) {
    base = `http://localhost:${port}/`;
    const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--bypass-lock'], { stdio: 'ignore' });
    children.push(vite);
    if (!(await waitHttp(base, 20000))) throw new Error(`Vite không lên ở cổng ${port} (cổng bận?)`);
  }
  const chrome = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  children.push(chrome);
  if (!(await waitHttp(`http://127.0.0.1:${debugPort}/json/version`, 15000))) throw new Error(`Chrome không mở cổng gỡ lỗi ${debugPort}`);

  const c = await connect(debugPort);
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await c.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true });

  let totalPass = 0;
  const fails = [];
  for (let i = 1; i <= repeat; i++) {
    console.log(`\n── Lượt ${i}/${repeat} ──`);
    const { pass, failed } = await runInteract(c, base);
    totalPass += pass;
    fails.push(...failed.map((f) => `lượt ${i}: ${f}`));
  }
  const errs = c.errors;
  c.close();
  console.log(`\nKết quả: ${totalPass} đạt, ${fails.length} lỗi sau ${repeat} lượt; lỗi JS trên trang: ${errs.length}`);
  for (const f of fails) console.log('  ✗ ' + f);
  for (const e of errs) console.log('  JS: ' + e);
  exitCode = fails.length || errs.length ? 1 : 0;
} catch (e) {
  console.error(e);
} finally {
  cleanup();
}
process.exit(exitCode);
