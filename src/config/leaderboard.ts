/**
 * CẤU HÌNH MÁY CHỦ ONLINE (bảng xếp hạng + thống kê ẩn danh + nhận góp ý).
 *  - URL: địa chỉ máy chủ (server/worker.js đã deploy, hoặc `npm run lb:dev` → http://localhost:8787).
 *    Để '' → tắt hết phần online: chỉ còn tab "Của tôi", góp ý bằng Copy, không gửi gì đi đâu.
 *  - Có thể ghi đè lúc build/dev bằng biến môi trường:  VITE_LB_URL=https://... npm run build
 */
export const LEADERBOARD = {
  URL: 'https://flap-roast-lb.flaproast.workers.dev',
  TIMEOUT_MS: 6000,
  TOP_LIMIT: 20,
} as const;

export function leaderboardUrl(): string {
  // `?.`: chạy được cả ngoài Vite (test Node) — Vite vẫn thay import.meta.env như thường
  const env = (import.meta.env?.VITE_LB_URL as string | undefined)?.trim();
  // npm run dev: không đụng máy chủ thật (điểm / số liệu thử sẽ lẫn với người chơi) trừ khi đặt VITE_LB_URL
  if (!env && import.meta.env?.DEV) return '';
  return (env || LEADERBOARD.URL).replace(/\/+$/, '');
}

export const leaderboardEnabled = (): boolean => leaderboardUrl() !== '';
