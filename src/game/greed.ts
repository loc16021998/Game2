/**
 * Phân loại "chết vì tham" theo Ý ĐỊNH, không theo vị trí ngẫu nhiên.
 *
 * Đường bay an toàn = đường nối tâm các khe THẬT (ống đổi khe → khe đích; mồi nhử → khe thật sát mép).
 * Một vật phẩm là "phải đi đường vòng" (detour) nếu cách đường đó > PICKUPS.greed.detour px.
 *  - nhặt vật phẩm nằm sẵn trên đường bay rồi chết  → KHÔNG phải tham (trước đây bị tính "tham ăn")
 *  - chết khi có đồng xu gần đó nhưng chim không lệch về phía nó → KHÔNG phải "lao theo đồ"
 * (phát hiện bằng bot mô phỏng không bao giờ đuổi vật phẩm mà vẫn bị gắn nhãn tham ở ~1/4 số lần chết)
 */
export interface SafePoint {
  x: number;
  y: number;
}

/** Tung độ đường bay an toàn tại hoành độ x (nội suy giữa 2 tâm khe kề nhau). `pts` sắp theo x tăng dần. */
export function safeLineY(pts: readonly SafePoint[], x: number): number | null {
  if (!pts.length) return null;
  if (x <= pts[0].x) return pts[0].y;
  for (let i = 1; i < pts.length; i++) {
    const b = pts[i];
    if (x <= b.x) {
      const a = pts[i - 1];
      return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
    }
  }
  return pts[pts.length - 1].y;
}

/** Vật phẩm này có nằm lệch khỏi đường bay an toàn (phải đi vòng mới lấy được) không. */
export function isDetour(pts: readonly SafePoint[], k: SafePoint, minDetour: number): boolean {
  const s = safeLineY(pts, k.x);
  return s !== null && Math.abs(k.y - s) > minDetour;
}

/**
 * Chim có đang lệch khỏi đường an toàn VỀ PHÍA vật phẩm (đang "lao theo") không:
 * vật phẩm phải nằm lệch đường bay, và chim đã rời đường bay ≥ `lean` px theo đúng hướng đó.
 */
export function isChasing(pts: readonly SafePoint[], bird: SafePoint, k: SafePoint, minDetour: number, lean: number): boolean {
  const s = safeLineY(pts, k.x);
  if (s === null || Math.abs(k.y - s) <= minDetour) return false;
  const dir = Math.sign(k.y - s);
  const sb = safeLineY(pts, bird.x) ?? s;
  return (bird.y - sb) * dir >= lean;
}
