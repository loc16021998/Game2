/**
 * CẤU HÌNH BẢNG XẾP HẠNG ONLINE.
 *  - URL: địa chỉ máy chủ (server/worker.js đã deploy, hoặc `npm run lb:dev` → http://localhost:8787).
 *    Để '' → tắt online, chỉ còn tab "Của tôi" (kỷ lục trên máy).
 *  - Có thể ghi đè lúc build/dev bằng biến môi trường:  VITE_LB_URL=https://... npm run build
 */
export const LEADERBOARD = {
  URL: '',
  TIMEOUT_MS: 6000,
  TOP_LIMIT: 20,
} as const;

export function leaderboardUrl(): string {
  // `?.`: chạy được cả ngoài Vite (test Node) — Vite vẫn thay import.meta.env như thường
  const env = (import.meta.env?.VITE_LB_URL as string | undefined)?.trim();
  return (env || LEADERBOARD.URL).replace(/\/+$/, '');
}

export const leaderboardEnabled = (): boolean => leaderboardUrl() !== '';
