/**
 * Cho phép `node --test` chạy thẳng mã nguồn TypeScript (Node ≥ 23 tự bỏ kiểu):
 * mã nguồn import không có đuôi ('./foo') theo kiểu Vite → thử thêm '.ts'.
 */
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[cm]?[jt]s$/.test(specifier)) {
    try {
      return await next(specifier + '.ts', context);
    } catch {
      /* rơi xuống mặc định */
    }
  }
  return next(specifier, context);
}
