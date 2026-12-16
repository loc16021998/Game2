/* Service Worker của Flap Roast — file NGUỒN.
 * Khi `npm run build`, plugin trong pwa/vite-plugin-sw.ts thay __VERSION__ (hash nội dung bản build)
 * và __PRECACHE__ (toàn bộ file đã build) rồi ghi ra dist/sw.js. Không sửa dist/sw.js bằng tay.
 *
 * Chiến lược (an toàn cho game arcade, không kẹt bản cũ):
 *  - Trang HTML (navigate): network-first, timeout 3s → rơi về bản cache (chơi offline được).
 *  - /assets/* (tên có hash, bất biến): cache-first.
 *  - File public khác (icon, manifest): stale-while-revalidate.
 *  - Mỗi bản build = 1 cache tên riêng; activate xoá mọi cache "flap-roast-*" cũ.
 *  - skipWaiting + clients.claim: bản mới nắm quyền ngay; trang đang mở được báo để tải lại khi rảnh.
 */
const VERSION = '9f2873d24c';
const PREFIX = 'flap-roast-';
const CACHE = PREFIX + VERSION;
const PRECACHE = [
  "./",
  "./assets/index-BLfdHmxx.css",
  "./assets/index-CFwr1Ck-.js",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-32.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-192.png",
  "./icons/icon-maskable-512.png",
  "./icons/icon-maskable.svg",
  "./icons/icon.svg",
  "./index.html",
  "./manifest.webmanifest"
];
const NAV_TIMEOUT = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // cache: 'reload' → bỏ qua HTTP cache, tránh precache nhầm file cũ từ CDN/trình duyệt
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
  if (event.data === 'VERSION') event.source?.postMessage({ type: 'VERSION', version: VERSION });
});

const timeout = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));

async function handleNavigate(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await Promise.race([fetch(req, { cache: 'no-store' }), timeout(NAV_TIMEOUT)]);
    // Không ghi trang mới vào kho của bản này: trang mới trỏ tới file của bản mới, mất mạng giữa chừng là trắng màn.
    // Bản mới tự cài kho riêng (precache) đủ bộ rồi mới thay bản cũ.
    if (res.ok) return res;
    return (await cache.match('./index.html')) || res; // máy chủ lỗi 5xx → vẫn vào được game
  } catch {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const net = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  if (hit) {
    event.waitUntil(net);
    return hit;
  }
  return net;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/api/')) return; // bảng xếp hạng (nếu đặt cùng domain, kể cả subpath) → luôn lấy từ mạng
  if (url.pathname.endsWith('/sw.js')) return; // luôn lấy SW mới từ mạng

  if (req.mode === 'navigate') {
    event.respondWith(handleNavigate(req));
  } else if (url.pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(req));
  } else {
    event.respondWith(staleWhileRevalidate(req, event));
  }
});
