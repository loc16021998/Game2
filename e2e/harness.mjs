// Phần dùng chung của các bài e2e: bật Vite (dev / preview) + Chrome headless, và CHỈ tắt đúng các tiến trình mình bật.
// Hồ sơ Chrome nằm trong thư mục temp của máy, không ghi gì vào repo.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sleep } from './cdp.mjs';

export const arg = (name, def) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : def;
};
export const flag = (name) => process.argv.includes(name);

const children = [];
const temps = [];

export function cleanup() {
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
  for (const d of temps) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {
      /* Chrome còn giữ file vài trăm ms — để hệ điều hành dọn thư mục temp */
    }
  }
}
process.on('SIGINT', () => {
  cleanup();
  process.exit(130);
});

export async function waitHttp(url, ms) {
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

/** Vite dev (mode 'dev') hoặc preview bản build (mode 'preview') ở cổng riêng; trả URL gốc. E2E_URL → dùng server có sẵn. */
export async function startServer(mode = 'dev', port = Number(process.env.E2E_PORT ?? (mode === 'dev' ? 5179 : 5180))) {
  if (process.env.E2E_URL) return process.env.E2E_URL;
  const base = `http://localhost:${port}/`;
  const args = mode === 'dev' ? ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--bypass-lock'] : ['node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort'];
  const p = spawn(process.execPath, args, { stdio: 'ignore' });
  children.push(p);
  if (!(await waitHttp(base, 20000))) throw new Error(`Vite ${mode} không lên ở cổng ${port} (cổng bận?)`);
  return base;
}

/** Chrome headless với hồ sơ tạm; trả cổng gỡ lỗi. */
export async function startChrome(debugPort = Number(process.env.E2E_DEBUG_PORT ?? 9333)) {
  const chromePath =
    process.env.CHROME_PATH ??
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
    ].find((p) => existsSync(p));
  if (!chromePath) throw new Error('Không tìm thấy Chrome — đặt biến CHROME_PATH');
  const profile = mkdtempSync(join(tmpdir(), 'flap-e2e-'));
  temps.push(profile);
  const p = spawn(chromePath, ['--headless=new', `--remote-debugging-port=${debugPort}`, `--user-data-dir=${profile}`, '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: 'ignore' });
  children.push(p);
  if (!(await waitHttp(`http://127.0.0.1:${debugPort}/json/version`, 15000))) throw new Error(`Chrome không mở cổng gỡ lỗi ${debugPort}`);
  return debugPort;
}

/** Chạy một bài e2e: main() trả true = đạt. Luôn dọn tiến trình; mã thoát 0 / 1. */
export async function runMain(main) {
  let code = 1;
  try {
    code = (await main()) ? 0 : 1;
  } catch (e) {
    console.error(e);
  } finally {
    cleanup();
  }
  process.exit(code);
}
