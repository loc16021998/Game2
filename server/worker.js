/**
 * Bảng xếp hạng Flap Roast — Cloudflare Worker + KV (bản production tham khảo).
 *
 * Triển khai:
 *   1. npm i -g wrangler && wrangler login
 *   2. wrangler kv namespace create LB            → chép id vào server/wrangler.toml
 *   3. cd server && wrangler deploy               → nhận URL https://flap-roast-lb.<tên>.workers.dev
 *   4. Đặt URL đó vào src/config/leaderboard.ts (URL) hoặc biến môi trường VITE_LB_URL lúc build.
 *
 * Ghi chú: KV đồng bộ "cuối cùng" (vài giây), ổn cho game nhỏ. Lượng người lớn → chuyển sang D1/Durable Objects,
 * chỉ cần viết lại `store` (get/put), lõi giữ nguyên.
 */
import { CORS, createLeaderboard } from './lb-core.mjs';

const rate = new Map(); // giới hạn tần suất best-effort theo từng isolate

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const store = {
      get: (k) => env.LB.get(k, 'json'),
      put: (k, v) => env.LB.put(k, JSON.stringify(v)),
    };
    const lb = createLeaderboard(store, rate);
    let body = null;
    if (request.method === 'POST') {
      const raw = await request.text();
      if (raw.length <= 4096) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = null;
        }
      }
    }
    const out = await lb.handle(request.method, url.pathname, url.searchParams, body);
    return new Response(out.body === null ? null : JSON.stringify(out.body), {
      status: out.status,
      headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' },
    });
  },
};
