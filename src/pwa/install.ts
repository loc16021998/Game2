import { PWA } from '../config/pwa';
import { storage } from '../utils/storage';
import { isAndroid, isInAppBrowser, isIOS, isStandalone } from './platform';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallMode = 'prompt' | 'ios' | 'inapp' | 'manual' | 'installed';

/**
 * Gợi ý "Cài vào màn hình chính".
 *  - Android/desktop Chrome: bắt beforeinstallprompt, bấm "Cài" → hộp thoại cài thật.
 *  - iOS Safari: không có API → hiện hướng dẫn "Chia sẻ ⎙ → Thêm vào MH chính".
 *  - Trình duyệt nhúng (Zalo/Messenger…): gợi ý mở bằng Safari/Chrome.
 * Banner chỉ hiện ở màn hình chờ, khi đã chơi ≥ INSTALL_MIN_RUNS ván và chưa bị tạm ẩn — không bao giờ che gameplay.
 */
export class InstallPrompt {
  private deferred: BeforeInstallPromptEvent | null = null;
  private listeners = new Set<() => void>();

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault(); // tự quyết thời điểm hiện, không để mini-infobar che game
      this.deferred = e as BeforeInstallPromptEvent;
      this.emit();
    });
    window.addEventListener('appinstalled', () => {
      this.deferred = null;
      this.emit();
    });
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  private emit(): void {
    this.listeners.forEach((f) => f());
  }

  get mode(): InstallMode {
    if (isStandalone()) return 'installed';
    if (this.deferred) return 'prompt';
    if (isInAppBrowser) return 'inapp';
    if (isIOS) return 'ios';
    return 'manual';
  }

  /** Banner có nên hiện ở màn hình chờ không. */
  shouldNudge(totalRuns: number, force = false): boolean {
    const m = this.mode;
    if (m === 'installed' || m === 'manual') return force && m === 'manual';
    if (force) return true;
    if (totalRuns < PWA.INSTALL_MIN_RUNS) return false;
    return Date.now() > storage.getNumber(PWA.STORAGE_SNOOZE, 0);
  }

  snooze(): void {
    storage.set(PWA.STORAGE_SNOOZE, Date.now() + PWA.INSTALL_SNOOZE_DAYS * 86_400_000);
  }

  /** Hiện hộp thoại cài (Android/desktop Chrome). Trả về true nếu người dùng đồng ý. */
  async install(): Promise<boolean> {
    if (!this.deferred) return false;
    const e = this.deferred;
    this.deferred = null;
    await e.prompt();
    const { outcome } = await e.userChoice;
    this.emit();
    return outcome === 'accepted';
  }

  /** Câu hướng dẫn theo nền tảng. */
  get hint(): string {
    switch (this.mode) {
      case 'prompt':
        return 'Cài Flap Roast vào màn hình chính — mở nhanh, toàn màn hình, chơi cả khi offline.';
      case 'ios':
        return 'Trên iPhone: bấm nút Chia sẻ ⎙ rồi chọn “Thêm vào MH chính”.';
      case 'inapp':
        return 'Đang mở trong ứng dụng chat — bấm ⋯ → “Mở bằng trình duyệt” để cài game.';
      case 'manual':
        return isAndroid ? 'Mở menu ⋮ của Chrome → “Cài đặt ứng dụng” / “Thêm vào MH chính”.' : 'Mở menu trình duyệt → “Cài đặt Flap Roast”.';
      case 'installed':
        return 'Đã cài — bạn đang chơi bản ứng dụng 🎉';
    }
  }
}
