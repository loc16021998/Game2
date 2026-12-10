import { PWA } from '../config/pwa';

/**
 * Đăng ký Service Worker (chỉ bản build).
 *  - updateViaCache: 'none' → trình duyệt luôn hỏi server sw.js mới, không dùng HTTP cache.
 *  - Quay lại tab → kiểm tra cập nhật (giới hạn tần suất).
 *  - Khi SW mới nắm quyền (controllerchange) → gọi onUpdated để UI mời tải lại lúc rảnh.
 * Ở chế độ dev: gỡ mọi SW cũ (vd từ lần `npm run preview`) để không bị cache "ám".
 */
export function registerServiceWorker(onUpdated: () => void): void {
  if (!('serviceWorker' in navigator)) return;

  if (!import.meta.env.PROD) {
    void navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => void r.unregister()));
    return;
  }

  const hadController = !!navigator.serviceWorker.controller;
  let notified = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // lần cài đầu tiên cũng phát controllerchange (clients.claim) → bỏ qua, chỉ báo khi thật sự là bản mới
    if (!hadController || notified) return;
    notified = true;
    onUpdated();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        let lastCheck = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState !== 'visible') return;
          if (Date.now() - lastCheck < PWA.UPDATE_CHECK_MIN * 60_000) return;
          lastCheck = Date.now();
          void reg.update().catch(() => undefined);
        });
      })
      .catch(() => undefined);
  });
}
