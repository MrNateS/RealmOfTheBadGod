// The save store of Domain of the Rad Deity: a small program with its own SQLite database, for a web host that runs
// Node.js 24 or newer. The game server asks it over https (StoreBackend in server/db.js). Nobody else can: every request
// is signed with the key in key.txt, which this program makes on its first start, and is good for one use.
// It needs no packages. Everything it writes lies in this folder, which must not be inside the folder of a website.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib'), { DatabaseSync } = require('node:sqlite');
const at = (f) => path.join(__dirname, f), born = Date.now(), LARGEST = 4e6;
const note = (t) => { try { fs.appendFileSync(at('log.txt'), `${new Date().toISOString()} ${process.pid} ${t}\n`); } catch { /* a full disk shows in the answers */ } };
try { fs.writeFileSync(at('key.txt'), crypto.randomBytes(32).toString('base64url'), { flag: 'wx', mode: 0o600 }); } catch (err) { if (err.code !== 'EEXIST') throw err; }
const KEY = fs.readFileSync(at('key.txt'), 'utf8').trim(); if (KEY.length < 32) throw new Error('key.txt is too short');

const db = new DatabaseSync(at('saves.db'), { timeout: 5000 });
// Written through to the disk before an answer goes out. Two copies of this program, as during a restart, take turns.
db.exec(`PRAGMA journal_mode = TRUNCATE; PRAGMA synchronous = FULL;
CREATE TABLE IF NOT EXISTS docs (k TEXT PRIMARY KEY, v INTEGER NOT NULL, d TEXT NOT NULL, changed TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS used (sign TEXT PRIMARY KEY, until INTEGER NOT NULL) WITHOUT ROWID;`);
const q = (sql) => db.prepare(sql), all = (f) => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (err) { db.exec('ROLLBACK'); throw err; } };
const PUT = 'INSERT INTO docs (k, v, d, changed) VALUES (?, ?, ?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v, d = excluded.d, changed = excluded.changed WHERE docs.v';
const S = {
  put: q(`${PUT} <= excluded.v`), bring: q(`${PUT} < excluded.v`), claim: q('INSERT OR IGNORE INTO docs (k, v, d, changed) VALUES (?, ?, ?, ?)'),
  get: q('SELECT d FROM docs WHERE k = ?'), count: q("SELECT substr(k, 1, 2) AS kind, count(*) AS n FROM docs GROUP BY 1"),
  meta: q('SELECT value FROM meta WHERE key = ?'), mark: q('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'),
  use: q('INSERT OR IGNORE INTO used (sign, until) VALUES (?, ?)'), old: q('DELETE FROM used WHERE until < ?'),
};
const many = (s, rows) => all(() => { const now = new Date().toISOString(); let n = 0; for (const [k, v, d] of rows) n += Number(s.run(k, v, d, now).changes); return n; });
const count = () => Object.fromEntries(S.count.all().map((r) => [r.kind, r.n]));
const ops = {
  /** Rows of key, version and text, all of them or none. An older version never replaces a newer one. Says how many were taken. */
  put: ({ rows }) => many(S.put, rows),
  /** The same for rows from another database, which only count if they are really newer. */
  bring: ({ rows }) => many(S.bring, rows),
  /** Takes a key if it is free. */
  claim: ({ row }) => many(S.claim, [row]) === 1,
  get: ({ key }) => S.get.get(key)?.d ?? null, count,
  meta: ({ key }) => S.meta.get(key)?.value ?? null, mark: ({ key, value }) => { S.mark.run(key, value); return true; },
  state: () => ({ node: process.version, pid: process.pid, upSeconds: Math.round((Date.now() - born) / 1000), usedMb: Math.round(process.memoryUsage().rss / 1e6), docs: count(), bytes: fs.statSync(at('saves.db')).size, copies: fs.existsSync(at('copies')) ? fs.readdirSync(at('copies')) : [], log: fs.readFileSync(at('log.txt'), 'utf8').trim().split('\n').slice(-20) }),
};

// A copy a day, the last seven of them.
function copy() {
  const dir = at('copies'), name = path.join(dir, `${new Date().toISOString().slice(0, 10)}.db`); if (fs.existsSync(name)) return;
  const half = `${name}.${process.pid}.part`;
  try {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); db.exec(`VACUUM INTO '${half.replace(/'/g, "''")}'`); fs.renameSync(half, name);
    for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}-\d\d-\d\d\.db$/.test(x)).sort().slice(0, -7)) fs.unlinkSync(path.join(dir, f));
  } catch (err) { note(`no copy: ${err.message}`); }
}
let copied = 0; const upkeep = () => { if (Date.now() - copied > 3600e3) { copied = Date.now(); setTimeout(copy, 100); } S.old.run(Date.now()); };

const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
http.createServer((req, res) => {
  const say = (status, v) => { if (!res.headersSent) { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(v)); } };
  if (req.method !== 'POST') { req.resume(); return say(404, {}); }
  const parts = []; let n = 0; req.on('error', () => {});
  req.on('data', (d) => { n += d.length; if (n > LARGEST) { say(413, {}); req.destroy(); } else parts.push(d); });
  req.on('end', () => {
    const body = Buffer.concat(parts), time = String(req.headers['x-time'] || ''), sign = String(req.headers['x-sign'] || '');
    if (!/^\d{13}$/.test(time) || Math.abs(Date.now() - time) > 120e3 || !same(sign, crypto.createHmac('sha256', KEY).update(`${time}\n`).update(body).digest('base64url'))) return say(404, {});
    try {
      if (!S.use.run(sign, Date.now() + 300e3).changes) return say(409, {});
      // Packed, because the game server's traffic is limited.
      const m = JSON.parse(zlib.gunzipSync(Buffer.from(JSON.parse(body.toString()).z, 'base64'), { maxOutputLength: 32e6 }).toString());
      if (!Object.hasOwn(ops, m.op)) return say(400, { error: 'no such request' });
      say(200, { v: ops[m.op](m) }); upkeep();
    } catch (err) { note(err.message); say(500, { error: 'the store could not do that' }); }
  });
}).listen(process.env.PORT || 7951);
note('start'); for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => { note(s); try { db.close(); } catch { /* closing anyway */ } process.exit(0); });
