/**
 * Máy chủ CHẠY THỬ trên máy (Node ≥ 23.6, không cần cài gì thêm).
 *   npm run lb:dev            → http://localhost:8787   (dữ liệu: server/.lb-data.sqlite) · số liệu: /admin, mã "dev"
 *   PORT=9000 LB_FILE=... ADMIN_KEY=... npm run lb:dev
 * Rồi chạy game với:  VITE_LB_URL=http://localhost:8787 npm run dev
 */
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { CORS, MAX_BODY, createLeaderboard, parseBody } from './lb-core.mjs';
import { createMetrics } from './metrics.mjs';
import { openSqlite } from './db-sqlite.mjs';

const PORT = Number(process.env.PORT) || 8787;
const FILE = process.env.LB_FILE || fileURLToPath(new URL('./.lb-data.sqlite', import.meta.url));
const db = openSqlite(FILE);
const api = createLeaderboard(db, new Map(), createMetrics(db, { adminKey: process.env.ADMIN_KEY || 'dev' }));

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  let raw = '';
  req.setEncoding('utf8');
  if (req.method === 'POST')
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) break;
    }
  const out = await api.handle(req.method, url.pathname, url.searchParams, parseBody(raw), { ip: req.socket.remoteAddress, auth: req.headers.authorization });
  if (out.html) {
    res.writeHead(out.status, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(out.html);
  }
  res.writeHead(out.status, { ...CORS, 'Content-Type': 'application/json; charset=utf-8' });
  res.end(out.body === null ? '' : JSON.stringify(out.body));
}).listen(PORT, () => console.log(`🏆 Flap Roast server (dev) → http://localhost:${PORT}  · số liệu: /admin · data: ${FILE}`));
