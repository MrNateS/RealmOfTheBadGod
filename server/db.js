// A small document database made for this game. Documents live in memory while in use,
// and changes are written behind in batches, so a save never makes the game wait.
// Underneath sits either an append-only file (your own computer) or a Postgres table
// (a host whose disk is wiped on restart).
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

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
    const { default: pg } = await import('pg');
    this.pool = new pg.Pool({ connectionString: this.url, max: 2, connectionTimeoutMillis: 8000, idleTimeoutMillis: 30000 });
    this.pool.on('error', (err) => console.error('database connection lost:', err.message));
    await this.pool.query('CREATE TABLE IF NOT EXISTS docs(k text PRIMARY KEY, v integer NOT NULL, d text NOT NULL)');
  }
  async get(key) { const { rows } = await this.pool.query('SELECT d FROM docs WHERE k=$1', [key]); return rows.length ? JSON.parse(rows[0].d) : null; }
  async claim(key, doc) { return (await this.pool.query('INSERT INTO docs VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [key, doc.v ?? 0, JSON.stringify(doc)])).rowCount === 1; }
  /** One statement for the whole batch. An older copy never replaces a newer one. */
  async write(rows) {
    await this.pool.query('INSERT INTO docs SELECT * FROM unnest($1::text[],$2::int[],$3::text[]) ON CONFLICT(k) DO UPDATE SET v=excluded.v, d=excluded.d WHERE docs.v<=excluded.v',
      [rows.map((r) => r[0]), rows.map((r) => r[1].v ?? 0), rows.map((r) => JSON.stringify(r[1]))]);
  }
  async close() { await this.pool.end(); }
}

export class Database {
  constructor({ url, file } = {}) { this.back = url ? new PostgresBackend(url) : file ? new FileBackend(file) : new MemoryBackend(); this.dirty = new Map(); this.durable = !!(url || file); }
  async open() {
    for (let i = 0; ; i++) {
      try { await this.back.open(); break; } catch (err) {
        console.error('could not open the database:', err.message);
        if (i < 2) { await new Promise((r) => setTimeout(r, 1500)); continue; }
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
