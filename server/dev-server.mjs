/**
 * Máy chủ bảng xếp hạng CHẠY THỬ trên máy (Node ≥ 18, không cần cài gì thêm).
 *   npm run lb:dev            → http://localhost:8787   (dữ liệu: server/.lb-data.json)
 *   PORT=9000 LB_FILE=... npm run lb:dev
 * Rồi chạy game với:  VITE_LB_URL=http://localhost:8787 npm run dev
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CORS, createLeaderboard } from './lb-core.mjs';

const PORT = Number(process.env.PORT) || 8787;
const FILE = resolve(process.env.LB_FILE || new URL('./.lb-data.json', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));

let data = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const store = {
  get: async (k) => (k in data ? structuredClone(data[k]) : null),
  put: async (k, v) => {
    data[k] = structuredClone(v);
    writeFileSync(FILE, JSON.stringify(data));
  },
};
const lb = createLeaderboard(store);

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  let body = null;
  if (req.method === 'POST') {
    let raw = '';
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 4096) break;
    }
    try {
      body = JSON.parse(raw);
    } catch {
      body = null;
    }
  }
  const out = await lb.handle(req.method, url.pathname, url.searchParams, body);
  res.writeHead(out.status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(out.body === null ? '' : JSON.stringify(out.body));
}).listen(PORT, () => console.log(`🏆 Flap Roast leaderboard (dev) → http://localhost:${PORT}  · data: ${FILE}`));
