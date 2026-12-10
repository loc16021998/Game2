/**
 * Lọc mảng TẠI CHỖ (giữ thứ tự, không cấp phát mảng mới) — dùng trong vòng lặp mỗi khung hình
 * thay cho `arr = arr.filter(...)` để giảm rác cho bộ thu gom trên điện thoại.
 */
export function keepWhere<T>(arr: T[], keep: (item: T) => boolean): void {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    const it = arr[r];
    if (keep(it)) arr[w++] = it;
  }
  arr.length = w;
}
