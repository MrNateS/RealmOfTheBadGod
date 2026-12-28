import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Store } from './store.js';
import { Game } from './game.js';

const PUBLIC = fileURLToPath(new URL('../client/public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const PORT = Number(process.env.PORT) || 3000, MAX_CLIENTS = Number(process.env.MAX_CLIENTS) || 700;

const store = new Store(process.env.DB_FILE || fileURLToPath(new URL('../data/game.db', import.meta.url)));
const game = new Game(store);
const files = new Map();

async function asset(path) {
  if (files.has(path)) return files.get(path);
  const type = TYPES[extname(path)];
  if (!type) return null;
  const raw = await readFile(join(PUBLIC, path)).catch(() => null);
  if (!raw) return null;
  const f = { type, raw, gz: gzipSync(raw, { level: 9 }) };
  if (process.env.NODE_ENV === 'production') files.set(path, f);
  return f;
}
const http = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x').pathname;
  if (url === '/health') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(game.health())); }
  const f = await asset(normalize(url === '/' ? '/index.html' : url)).catch(() => null);
  if (!f) { res.statusCode = 404; return res.end('Not found'); }
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  res.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-cache', vary: 'accept-encoding', 'x-content-type-options': 'nosniff', ...(gz && { 'content-encoding': 'gzip' }) });
  res.end(gz ? f.gz : f.raw);
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 2048, perMessageDeflate: false });
wss.on('connection', (ws, req) => {
  if (wss.clients.size > MAX_CLIENTS) return ws.close(1013, 'The game is full');
  req.socket.setNoDelay(true);
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  game.connect(ws);
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 30000).unref();

game.start();
http.listen(PORT, () => console.log(`Realm of the Bad God is running at http://localhost:${PORT}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { game.stop(); http.close(); store.close(); process.exit(0); });
