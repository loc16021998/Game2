import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { swPlugin } from './pwa/vite-plugin-sw.ts';
import { SHARE } from './src/config/share.ts';

/**
 * Phase 10: thẻ Open Graph cần URL TUYỆT ĐỐI (Facebook / Zalo không đọc đường dẫn tương đối).
 * Lấy từ VITE_SITE_URL (lúc build) hoặc SHARE.GAME_URL; chưa có → giữ tương đối + cảnh báo.
 */
function ogPlugin(siteUrl: string): Plugin {
  const base = siteUrl.replace(/[/]+$/, "");
  return {
    name: 'flap-roast-og',
    apply: 'build',
    transformIndexHtml: { order: 'pre', handler(html) {
      if (!base) {
        this.warn?.('Chưa có VITE_SITE_URL / GAME_URL → og:image để đường dẫn tương đối (ảnh xem trước link có thể không hiện).');
        return html;
      }
      return html
        .replace('content="/og-image.png"', `content="${base}/og-image.png"`)
        .replace('<meta property="og:type"', `<meta property="og:url" content="${base}/" />
    <meta property="og:type"`);
    } },
  };
}

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// base './' → build chạy được ở mọi subpath (GitHub Pages, Netlify, itch.io...)
export default defineConfig(({ mode }) => ({
  base: './',
  // `npm run build:debug` → bản có công cụ test, ra thư mục riêng để không lẫn với bản phát hành
  build: { target: 'es2020', cssTarget: ['chrome90', 'safari15'], outDir: mode === 'debug' ? 'dist-debug' : 'dist' },
  plugins: [swPlugin(), ogPlugin(loadEnv(mode, process.cwd(), 'VITE_').VITE_SITE_URL || SHARE.GAME_URL)],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version + (mode === 'debug' ? '-debug' : '')),
    // giờ máy build (không phải UTC)
    __BUILD_TIME__: JSON.stringify(new Date().toLocaleString('sv-SE').slice(0, 16)),
  },
}));
