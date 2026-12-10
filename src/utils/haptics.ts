import { HAPTICS, type HapticKind } from '../config/effects';

export const hapticsSupported = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

let enabled = true;
export function setHapticsEnabled(on: boolean): void {
  enabled = on;
}

/** Rung ngắn theo kiểu sự kiện. An toàn trên máy không hỗ trợ / chưa có thao tác người dùng. */
export function haptic(kind: HapticKind): void {
  if (!enabled || !hapticsSupported) return;
  try {
    navigator.vibrate([...HAPTICS[kind]]);
  } catch {
    /* một số WebView chặn vibrate */
  }
}
