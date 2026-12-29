import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import zlib, { brotliCompressSync, gunzipSync, gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Store } from './store.js';
import { Game } from './game.js';

const PUBLIC = fileURLToPath(new URL('../client/public/', import.meta.url)), PACKED = fileURLToPath(new URL('../dist/public/', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const LIVE = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000, MAX_CLIENTS = Number(process.env.MAX_CLIENTS) || 700;
// STORE_KEY: saves live in the save store on the web host, and whatever DATABASE_URL has is brought there once.
// Until the store has answered, this server does not call itself healthy, so Render keeps the version before it running.
const STORE = process.env.STORE_KEY?.trim() ? { url: process.env.STORE_URL || 'https://lfp.games/rad-deity-saves/', key: process.env.STORE_KEY.trim() } : null;
const files = new Map();

/** The page. A live server sends the copies that the build packed; in development the files are packed as they are asked for. */
async function asset(path) {
  const type = TYPES[extname(path)];
  if (!type) return null;
  if (files.has(path)) return files.get(path);
  let br = LIVE && await readFile(join(PACKED, `${path}.br`)).catch(() => null), gz;
  if (br) gz = await readFile(join(PACKED, `${path}.gz`));
  else {
    const raw = await readFile(join(PUBLIC, path)).catch(() => null);
    if (!raw) return null;
    br = brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }); gz = gzipSync(raw);
  }
  const f = { type, br, gz, tag: `"${createHash('sha1').update(br).digest('base64url')}"` };
  if (LIVE) files.set(path, f);
  return f;
}
/** Radio songs come straight off the disk in pieces, and browsers keep them for good. */
async function song(req, res, path) {
  const size = (await stat(path).catch(() => null))?.size;
  if (!size) { res.statusCode = 404; return res.end('Not found'); }
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  let start = 0, end = size - 1;
  if (m && (m[1] || m[2])) { if (m[1]) { start = +m[1]; if (m[2]) end = Math.min(end, +m[2]); } else start = Math.max(0, size - m[2]); }
  const headers = { 'content-type': 'audio/webm', 'accept-ranges': 'bytes', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' };
  if (start > end) { res.writeHead(416, { 'content-range': `bytes */${size}` }); return res.end(); }
  res.writeHead(m ? 206 : 200, { ...headers, 'content-length': end - start + 1, ...(m && { 'content-range': `bytes ${start}-${end}/${size}` }) });
  if (req.method === 'HEAD') return res.end();
  const file = createReadStream(path, { start, end });
  file.on('error', () => res.destroy()); res.on('close', () => file.destroy()); file.pipe(res);
}
const http = createServer(async (req, res) => {
  const { pathname: url, searchParams } = new URL(req.url, 'http://x');
  if (url === '/health') { if (!game && STORE) res.statusCode = 503; res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(game?.health() ?? { starting: true })); }
  if (/^\/radio\/[a-z0-9-]+\.webm$/.test(url)) return song(req, res, join(PUBLIC, url));
  const f = await asset(normalize(url === '/' ? '/index.html' : url)).catch((err) => { console.error('could not serve', url, err.message); return null; });
  if (!f) { res.statusCode = 404; return res.end('Not found'); }
  const headers = { etag: f.tag, 'cache-control': searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'no-cache', vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
  // A returning visitor whose copy is current downloads nothing.
  if (req.headers['if-none-match']?.replace(/^W\//, '') === f.tag) { res.writeHead(304, headers); return res.end(); }
  const accept = req.headers['accept-encoding'] ?? '', kind = /\bbr\b/.test(accept) ? 'br' : /\bgzip\b/.test(accept) ? 'gz' : null;
  res.writeHead(200, { ...headers, 'content-type': f.type, ...(kind && { 'content-encoding': kind === 'br' ? 'br' : 'gzip' }) });
  res.end(kind ? f[kind] : gunzipSync(f.gz));
});

const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 24576, perMessageDeflate: false });
wss.on('connection', (ws, req) => {
  if (wss.clients.size > MAX_CLIENTS) return ws.close(1013, 'The game is full');
  req.socket.setNoDelay(true);
  ws.alive = true; ws.on('pong', () => { ws.alive = true; });
  if (game) return game.connect(ws);
  ws.pause(); ready.then(() => { game.connect(ws); ws.resume(); });   // the first visitor can be here before the world is
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 30000).unref();

// Answer the door first: the page is on its way to the first visitor while the world is still being made.
let game = null;
http.listen(PORT, () => console.log(`Domain of the Rad Deity is running at http://localhost:${PORT}`));
// Without STORE_KEY, DATABASE_URL is the Postgres for saves. Without both, saves go to a file on this computer.
const ready = new Store({ store: STORE, url: process.env.DATABASE_URL, file: process.env.DB_FILE || fileURLToPath(new URL('../data/saves.jsonl', import.meta.url)), secret: process.env.SAVE_SECRET }).open()
  .then((store) => { game = new Game(store, { ai: Number(process.env.AI_PLAYERS ?? 18), wait: true }); game.start(); });
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, async () => { http.close(); if (game) await game.stop(); setTimeout(() => process.exit(0), 200); });
