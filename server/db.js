// A small document database made for this game. Documents live in memory while in use,
// and changes are written behind in batches, so a save never makes the game wait.
// Underneath sits an append-only file (your own computer), or for a host whose disk is wiped on
// restart, either the save store on a web host (tools/store/app.js) or a Postgres table.
import { createHmac, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { gzipSync } from 'node:zlib';

/** One line per change; the file is rewritten without old versions when it is opened. */
class FileBackend {
  constructor(file) { this.file = file; }
  async open() {
    this.rows = new Map(); mkdirSync(dirname(this.file), { recursive: true });
    if (!existsSync(this.file)) return;
    for (const line of readFileSync(this.file, 'utf8').split('\n')) {
      if (!line) continue;
      let row; try { row = JSON.parse(line); } catch { continue; }   // a half-written last line after a crash
      this.rows.set(row[0], row[1]);
    }
    writeFileSync(`${this.file}.new`, [...this.rows].map((r) => `${JSON.stringify(r)}\n`).join('')); renameSync(`${this.file}.new`, this.file);
  }
  async get(key) { return structuredClone(this.rows.get(key) ?? null); }
  async claim(key, doc) { if (this.rows.has(key)) return false; await this.write([[key, doc]]); return true; }
  async write(rows) { for (const [k, d] of rows) this.rows.set(k, structuredClone(d)); appendFileSync(this.file, rows.map((r) => `${JSON.stringify(r)}\n`).join('')); }
  async close() {}
}
class MemoryBackend extends FileBackend {
  constructor() { super(null); }
  async open() { this.rows = new Map(); }
  async write(rows) { for (const [k, d] of rows) this.rows.set(k, structuredClone(d)); }
}
class PostgresBackend {
  constructor(url) { this.url = url; }
  async open() {
    await this.connect();
    await this.pool.query('CREATE TABLE IF NOT EXISTS docs(k text PRIMARY KEY, v integer NOT NULL, d text NOT NULL)');
  }
  async connect() {
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.url, max: 2, connectionTimeoutMillis: 8000, idleTimeoutMillis: 30000 });
    this.pool.on('error', (err) => console.error('database connection lost:', err.message));
  }
  async get(key) { const { rows } = await this.pool.query('SELECT d FROM docs WHERE k=$1', [key]); return rows.length ? JSON.parse(rows[0].d) : null; }
  async claim(key, doc) { return (await this.pool.query('INSERT INTO docs VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [key, doc.v ?? 0, JSON.stringify(doc)])).rowCount === 1; }
  /** One statement for the whole batch. An older copy never replaces a newer one. */
  async write(rows) {
    await this.pool.query('INSERT INTO docs SELECT * FROM unnest($1::text[],$2::int[],$3::text[]) ON CONFLICT(k) DO UPDATE SET v=excluded.v, d=excluded.d WHERE docs.v<=excluded.v',
      [rows.map((r) => r[0]), rows.map((r) => r[1].v ?? 0), rows.map((r) => JSON.stringify(r[1]))]);
  }
  /** Rows of key, version and text in the order of their keys, a part at a time. */
  async page(after) { return (await this.pool.query('SELECT k, v, d FROM docs WHERE k>$1 ORDER BY k LIMIT 100', [after])).rows.map((r) => [r.k, r.v, r.d]); }
  async close() { await this.pool?.end(); }
}

const row = ([k, d]) => [k, d.v ?? 0, JSON.stringify(d)], PART = 1e6;
/**
 * The save store on a web host, asked over https. Every request is signed and counts once.
 *
 * `old` is the database we are moving away from. The first start brings over everything in it, and the game does not
 * open before that has worked. The server being replaced may still save there for a moment, so for a few minutes every
 * lookup asks both places, and then it is all looked through once more. Only a higher version replaces what the store
 * has, and nothing is ever written to the old place.
 */
export class StoreBackend {
  constructor(url, key, old, settle = 5 * 60000) {
    if (key.length < 32) throw new Error('STORE_KEY is too short. It is in key.txt beside the save store.');
    Object.assign(this, { url, key, old, settle, prior: null });
  }
  /** Everything asked here may safely be asked twice, so a lost answer is no reason to give up. */
  async ask(op, m = {}) {
    for (let n = 1; ; n++) {
      const body = JSON.stringify({ z: gzipSync(JSON.stringify({ ...m, op, once: randomUUID() })).toString('base64') }), time = `${Date.now()}`; let why;
      try {
        const r = await fetch(this.url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-time': time, 'x-sign': createHmac('sha256', this.key).update(`${time}\n${body}`).digest('base64url') }, body, signal: AbortSignal.timeout(12000) });
        if (r.ok) return (await r.json()).v;
        why = r.status === 404 ? 'wrong address or key, or a clock is off' : `it answered ${r.status}`; await r.body?.cancel();
      } catch (err) { why = err.cause?.message ?? err.message; }
      if (n === 2) throw new Error(`save store, ${op}: ${why}`);
      await new Promise((r) => setTimeout(r, 400));
    }
  }
  async open() {
    const before = await this.ask('meta', { key: 'moved' }); if (!this.old) return;
    if (before && Date.now() - Date.parse(before) > 3600e3) return;   // moved long ago
    if (!this.linked) { await this.old.connect(); this.linked = true; }
    try { await this.bring(); } catch (err) { if (!before) throw err; console.error('the old database does not answer, but it was brought over before:', err.message); return; }
    if (!before) await this.ask('mark', { key: 'moved', value: new Date().toISOString() });
    this.prior = this.old;
    this.timer = setTimeout(() => this.bring().catch((err) => console.error('last look at the old database failed:', err.message)).then(() => { const o = this.prior; this.prior = null; return o?.close(); }).catch(() => {}), this.settle); this.timer.unref();
  }
  async bring() {
    let last = '', seen = 0, taken = 0;
    for (;;) { const rows = await this.old.page(last); if (!rows.length) break; taken += await this.send('bring', rows); seen += rows.length; last = rows.at(-1)[0]; }
    console.log(`looked through ${seen} records in the old database, ${taken} were new; the save store now has`, JSON.stringify(await this.ask('count')));
  }
  /** In parts if it is a lot, because web hosts turn away large requests. */
  async send(op, rows) {
    let n = 0, part = [], size = 0;
    for (const r of rows) { if (part.length && size + r[2].length > PART) { n += await this.ask(op, { rows: part }); part = []; size = 0; } part.push(r); size += r[2].length; }
    return part.length ? n + await this.ask(op, { rows: part }) : n;
  }
  async get(key) {
    const [text, was] = await Promise.all([this.ask('get', { key }), this.prior?.get(key).catch(() => null)]), doc = text && JSON.parse(text);
    if (!was || (doc && (doc.v ?? 0) >= (was.v ?? 0))) return doc;
    await this.send('bring', [row([key, was])]); return was;
  }
  async claim(key, doc) { if (this.prior) await this.get(key); return this.ask('claim', { row: row([key, doc]) }); }
  async write(rows) { await this.send('put', rows.map(row)); }
  async close() { clearTimeout(this.timer); await this.old?.close().catch(() => {}); }
}

export class Database {
  /** store: address and key of the save store. url: Postgres, or with a store the place its saves come from. */
  constructor({ url, file, store } = {}) {
    this.remote = !!store; this.back = store ? new StoreBackend(store.url, store.key, url && new PostgresBackend(url)) : url ? new PostgresBackend(url) : file ? new FileBackend(file) : new MemoryBackend();
    this.dirty = new Map(); this.durable = !!(store || url || file);
  }
  async open() {
    for (let i = 0; ; i++) {
      try { await this.back.open(); break; } catch (err) {
        console.error('could not open the database:', err.message);
        // With the store, wait for it: starting without the saves would split them in two.
        if (this.remote || i < 2) { await new Promise((r) => setTimeout(r, Math.min(1500 * (i + 1), 15000))); continue; }
        // Keep the game up. Players still get sealed backups in their own browsers.
        await this.back.close?.().catch(() => {}); this.back = new MemoryBackend(); this.durable = false; await this.back.open(); break;
      }
    }
    this.timer = setInterval(() => this.flush(), 4000); this.timer.unref();
    return this;
  }
  async get(key) { return this.dirty.has(key) ? structuredClone(this.dirty.get(key)) : this.back.get(key); }
  /** Create a document only if the key is free. */
  claim(key, doc) { return this.back.claim(key, doc); }
  put(key, doc) { this.dirty.set(key, doc); }
  async flush() {
    if (this.flushing) await this.flushing;
    if (!this.dirty.size) return;
    const batch = new Map(this.dirty);
    this.flushing = this.back.write([...batch]).then(() => { for (const [k, d] of batch) if (this.dirty.get(k) === d) this.dirty.delete(k); }, (err) => console.error('save failed, will retry:', err.message));
    await this.flushing; this.flushing = null;
  }
  async close() { clearInterval(this.timer); await this.flush(); await this.back.close(); }
}
