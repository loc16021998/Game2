/** Nhận diện nền tảng để hiển thị hướng dẫn cài đặt phù hợp. */
const ua = navigator.userAgent;

export const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/i.test(ua);
/** Trình duyệt nhúng (Zalo, Facebook, Messenger, Instagram, TikTok, Line…) — không cài PWA được. */
export const isInAppBrowser = /Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|Line\/|TikTok|musical_ly|; wv\)/i.test(ua);

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}
