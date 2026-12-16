/**
 * MÁY CŨ — iOS 15 (iPhone 6s / 7 không lên được iOS 16) và Android WebView / Chrome trước 105.
 * Trình duyệt mới đi qua file này mà không làm gì thêm. Kiểm bằng `npm run e2e:compat`.
 *  1. `roundRect` (canvas): tự vẽ bằng arcTo nếu thiếu.
 *  2. Đơn vị `cqw` / `cqh` + `@container` (CSS): viết lại thành calc() theo cỡ thật của khung game #app.
 * Không dùng cú pháp / API mới hơn 2021 trong file này.
 */
type Radii = number | DOMPointInit | (number | DOMPointInit)[] | undefined;

function addRoundRect(proto: { roundRect?: unknown }): void {
  if (typeof proto.roundRect === 'function') return;
  proto.roundRect = function (this: CanvasPath, x: number, y: number, w: number, h: number, radii?: Radii): void {
    // game chỉ dùng một bán kính chung cho cả 4 góc
    const first = Array.isArray(radii) ? radii[0] : radii;
    const want = typeof first === 'number' ? first : (first?.x ?? 0);
    const r = Math.max(0, Math.min(want, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}
if (typeof CanvasRenderingContext2D !== 'undefined') addRoundRect(CanvasRenderingContext2D.prototype as { roundRect?: unknown });
if (typeof Path2D !== 'undefined') addRoundRect(Path2D.prototype as { roundRect?: unknown });

/** `@container (max-width: 340px)` (hoặc dạng rút gọn `(width<=340px)`) → luôn đúng / luôn sai theo cỡ khung; cq* → calc(). */
export function rewriteContainerCss(css: string, w: number, h: number): string {
  return css
    .replace(/@container\s*\(\s*(?:max-(width|height)\s*:\s*|(width|height)\s*<=\s*)([\d.]+)px\s*\)/g, (_, a: string | undefined, b: string | undefined, px: string) =>
      (a ?? b) === 'width' ? (w <= +px ? '@media all' : '@media not all') : h <= +px ? '@media all' : '@media not all',
    )
    .replace(/(-?(?:\d+\.?\d*|\.\d+))cq([wh])/g, 'calc($1 * var(--cq$2))');
}

/** Gọi một lần khi khởi động, trước khi đo khung lần đầu. */
export function installContainerUnits(app: HTMLElement): void {
  if (typeof CSS === 'undefined' || !CSS.supports || CSS.supports('width', '1cqw')) return;
  let source = '';
  for (const el of Array.from(document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>('link[rel="stylesheet"], style'))) {
    if (el instanceof HTMLLinkElement) {
      // đọc đồng bộ: file đã nằm trong bộ nhớ đệm, và phải xong trước khung hình đầu để không loé giao diện vỡ
      const req = new XMLHttpRequest();
      try {
        req.open('GET', el.href, false);
        req.send();
      } catch {
        continue;
      }
      if (req.status && req.status >= 400) continue;
      source += req.responseText + '\n';
    } else source += (el.textContent ?? '') + '\n';
    el.remove();
  }
  const style = document.head.appendChild(document.createElement('style'));
  let shown = '';
  const apply = (): void => {
    const w = app.clientWidth;
    const h = app.clientHeight;
    const root = document.documentElement.style;
    root.setProperty('--cqw', `${w / 100}px`);
    root.setProperty('--cqh', `${h / 100}px`);
    const css = rewriteContainerCss(source, w, h);
    if (css !== shown) style.textContent = shown = css;
  };
  apply();
  apply(); // lần đầu đo khi chưa có CSS → đo lại sau khi khung đã đúng cỡ
  new ResizeObserver(apply).observe(app);
}
