/**
 * Sinh icon PNG cho PWA từ SVG nguồn bằng Chrome/Edge headless (không cần cài thêm thư viện).
 *
 *   npm run icons
 *
 * THAY ICON THẬT:
 *   1. Sửa/thay  public/icons/icon.svg           (icon thường, có thể bo góc/trong suốt)
 *            và  public/icons/icon-maskable.svg  (nền tràn viền, hình chính nằm trong ~80% ở giữa)
 *      — hoặc bỏ qua script và đặt thẳng các PNG cùng tên/kích thước vào public/icons/.
 *   2. Chạy lại `npm run icons`, rồi `npm run build`.
 *   (Phase 10) Ảnh xem trước khi gửi link: sửa public/og-image.svg → script xuất public/og-image.png (1200×630).
 * Không tìm thấy Chrome? Đặt biến môi trường CHROME_PATH tới chrome/msedge/chromium.
 */
import { existsSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '..');
const DIR = join(ROOT, 'public', 'icons');

const TARGETS = [
  { src: 'icon.svg', size: 192, out: 'icon-192.png' },
  { src: 'icon.svg', size: 512, out: 'icon-512.png' },
  { src: 'icon-maskable.svg', size: 192, out: 'icon-maskable-192.png' },
  { src: 'icon-maskable.svg', size: 512, out: 'icon-maskable-512.png' },
  // iOS tự bo góc và không hỗ trợ trong suốt → dùng bản tràn viền
  { src: 'icon-maskable.svg', size: 180, out: 'apple-touch-icon.png' },
  { src: 'icon.svg', size: 32, out: 'favicon-32.png' },
  // ảnh xem trước link (Open Graph) — đặt ở gốc public/
  { src: '../og-image.svg', w: 1200, h: 630, out: '../og-image.png' },
];

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const chrome = CANDIDATES.find((p) => existsSync(p));
if (!chrome) {
  console.error('Không tìm thấy Chrome/Edge. Đặt CHROME_PATH=... rồi chạy lại.');
  process.exit(1);
}

const tmp = mkdtempSync(join(tmpdir(), 'flap-icons-'));
try {
  for (const t of TARGETS) {
    const w = t.w ?? t.size;
    const h = t.h ?? t.size;
    const svg = pathToFileURL(join(DIR, t.src)).href;
    const html = join(tmp, `${t.out.replace(/[^a-z0-9-]/gi, "_")}.html`);
    writeFileSync(
      html,
      `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden">` +
        `<img src="${svg}" style="display:block;width:${w}px;height:${h}px"></body></html>`,
    );
    const out = join(DIR, t.out);
    const r = spawnSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--default-background-color=00000000',
        `--user-data-dir=${join(tmp, 'profile')}`,
        `--window-size=${w},${h}`,
        `--screenshot=${out}`,
        pathToFileURL(html).href,
      ],
      { stdio: 'pipe', timeout: 30000 },
    );
    if (!existsSync(out)) {
      console.error(`✗ ${t.out}`, r.stderr?.toString().slice(0, 300));
      process.exitCode = 1;
    } else console.log(`✓ ${t.out} (${w}×${h})`);
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
