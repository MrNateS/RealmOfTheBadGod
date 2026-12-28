// The game has a new address. The old one runs this instead of the game: it sends everyone to
// MOVED_TO and hands their browser's own saved account along. That travels after the # of the
// link, which browsers never send to a server.
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const TO = new URL(process.env.MOVED_TO).origin, PORT = Number(process.env.PORT) || 3000;
const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="robots" content="noindex"><title>Domain of the Rad Deity has moved</title>
<style>body{background:#13121d;color:#f5ecd6;font:18px system-ui,sans-serif;display:grid;place-content:center;min-height:100vh;margin:0;text-align:center}a{color:#ffd36b}</style>
<h1>We have moved</h1><p>Taking you and your characters to <a href="${TO}/">${new URL(TO).host}</a></p>
<script>
  const mine = {}; try { for (const k of Object.keys(localStorage)) if (k.startsWith('badgod.')) mine[k] = localStorage.getItem(k); } catch { /* nothing saved here */ }
  const to = '${TO}/' + (mine['badgod.token'] ? '#from=' + encodeURIComponent(JSON.stringify(mine)) : '');
  document.querySelector('a').href = to; location.replace(to);
</script></html>`;

const http = createServer((req, res) => {
  if (req.url === '/health') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ ok: true, moved: TO })); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }); res.end(PAGE);
});
// A page left open from before gets a world it cannot match, so it asks its player to reload.
new WebSocketServer({ server: http, path: '/ws', maxPayload: 24576 }).on('connection', (ws) => { ws.on('error', () => {}); ws.send(JSON.stringify({ t: 'world', kind: 'hearth', seed: 1, sum: -1, you: 0, x: 0, y: 0, beacons: [], safe: true, now: 0 })); });
http.listen(PORT, () => console.log(`Sending everyone to ${TO}`));
for (const sig of ['SIGINT', 'SIGTERM']) process.once(sig, () => process.exit(0));
