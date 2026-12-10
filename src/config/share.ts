/**
 * Cấu hình chia sẻ — SỬA Ở ĐÂY khi có link production.
 *  - GAME_URL: link cố định của game. Để '' → tự dùng địa chỉ trang hiện tại nếu là domain thật
 *    (không phải localhost / IP LAN), ngược lại hiển thị URL_PLACEHOLDER.
 */
export const SHARE = {
  GAME_NAME: 'Flap Roast',
  GAME_URL: 'https://loc16021998.github.io/Game2/',
  URL_PLACEHOLDER: 'loc16021998.github.io/Game2',
  HASHTAGS: '#FlapRoast',
  /** Kích thước thẻ ảnh (4:5 — hiển thị đẹp trên Messenger / Zalo / Facebook) */
  CARD_W: 1080,
  CARD_H: 1350,
  CARD_FILENAME: 'flap-roast-ket-qua.png',
} as const;

const isLocalHost = (h: string) =>
  h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(h) || h.endsWith('.local');

/** Link thật để chia sẻ (null nếu chưa có). */
export function gameUrl(): string | null {
  if (SHARE.GAME_URL) return SHARE.GAME_URL;
  const { protocol, hostname, origin, pathname } = location;
  if ((protocol === 'https:' || protocol === 'http:') && !isLocalHost(hostname)) return origin + pathname;
  return null;
}

/** Link hiển thị trên thẻ ảnh (luôn có chữ, dùng placeholder nếu chưa cấu hình). */
export function displayUrl(): string {
  return (gameUrl() ?? SHARE.URL_PLACEHOLDER).replace(/^https?:\/\//, '').replace(/\/$/, '');
}
