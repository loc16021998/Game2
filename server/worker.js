/**
 * Máy chủ Flap Roast — Cloudflare Worker + D1: bảng xếp hạng, thống kê ẩn danh, góp ý, trang /admin.
 * Cách triển khai: README, mục "Máy chủ online".
 */
import { CORS, MAX_BODY, createLeaderboard, parseBody } from './lb-core.mjs';
import { createMetrics } from './metrics.mjs';

// giới hạn tần suất best-effort theo từng isolate (chỉ trong bộ nhớ)
const rate = new Map();
const hits = new Map();

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const st = (sql, args) => env.DB.prepare(sql).bind(...args);
    const db = {
      all: async (sql, ...args) => (await st(sql, args).all()).results,
      run: async (sql, ...args) => void (await st(sql, args).run()),
      batch: async (ops) => void (await env.DB.batch(ops.map(([sql, ...args]) => st(sql, args)))),
    };
    const api = createLeaderboard(db, rate, createMetrics(db, { adminKey: env.ADMIN_KEY, hits }));
    const tooBig = Number(request.headers.get('Content-Length')) > MAX_BODY * 4;
    const body = request.method === 'POST' && !tooBig ? parseBody(await request.text()) : null;
    const out = await api.handle(request.method, url.pathname, url.searchParams, body, {
      ip: request.headers.get('CF-Connecting-IP'),
      auth: request.headers.get('Authorization'),
    });
    if (out.html) return new Response(out.html, { status: out.status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store' } });
    return new Response(out.body === null ? null : JSON.stringify(out.body), {
      status: out.status,
      headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  },
};
