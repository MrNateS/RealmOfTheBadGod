// Accounts and characters, in one SQLite file. Players are guests identified by a
// random token kept in their browser; only its hash is stored.
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { CHAR_SLOTS, VAULT_SIZE } from '../shared/constants.js';

const hash = (t) => createHash('sha256').update(t).digest('hex');

export class Store {
  constructor(file) {
    if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS accounts(id INTEGER PRIMARY KEY, token TEXT UNIQUE NOT NULL, name TEXT UNIQUE COLLATE NOCASE, fame INTEGER NOT NULL DEFAULT 0, vault TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS chars(id INTEGER PRIMARY KEY, account INTEGER NOT NULL REFERENCES accounts(id), cls TEXT NOT NULL, data TEXT NOT NULL, dead INTEGER NOT NULL DEFAULT 0, killer TEXT, fame INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS chars_by_account ON chars(account, dead);`);
    const p = (s) => this.db.prepare(s);
    this.q = {
      byToken: p('SELECT * FROM accounts WHERE token=?'),
      add: p('INSERT INTO accounts(token,vault,created) VALUES(?,?,?)'),
      name: p('UPDATE accounts SET name=? WHERE id=?'),
      vault: p('UPDATE accounts SET vault=? WHERE id=?'),
      fame: p('UPDATE accounts SET fame=fame+? WHERE id=?'),
      chars: p('SELECT * FROM chars WHERE account=? AND dead=0 ORDER BY id'),
      addChar: p('INSERT INTO chars(account,cls,data,created) VALUES(?,?,?,?)'),
      saveChar: p('UPDATE chars SET data=? WHERE id=? AND dead=0'),
      kill: p('UPDATE chars SET dead=1, killer=?, fame=?, data=? WHERE id=? AND dead=0'),
      top: p('SELECT a.name, c.cls, c.fame, c.killer FROM chars c JOIN accounts a ON a.id=c.account WHERE c.dead=1 AND c.fame>0 ORDER BY c.fame DESC LIMIT 10'),
    };
  }
  tx(fn) {
    this.db.exec('BEGIN');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }
  login(token) {
    let row = typeof token === 'string' && token.length === 48 ? this.q.byToken.get(hash(token)) : null;
    if (!row) {
      token = randomBytes(24).toString('hex');
      this.q.add.run(hash(token), JSON.stringify(Array(VAULT_SIZE).fill(null)), Date.now());
      row = this.q.byToken.get(hash(token));
    }
    return { id: row.id, token, name: row.name, fame: row.fame, vault: JSON.parse(row.vault) };
  }
  /** False when the name is taken. */
  setName(account, name) {
    try { this.q.name.run(name, account.id); account.name = name; return true; } catch { return false; }
  }
  chars(account) { return this.q.chars.all(account.id).map((c) => ({ id: c.id, cls: c.cls, ...JSON.parse(c.data) })); }
  createChar(account, cls, data) {
    if (this.q.chars.all(account.id).length >= CHAR_SLOTS) return null;
    return Number(this.q.addChar.run(account.id, cls, JSON.stringify(data), Date.now()).lastInsertRowid);
  }
  /** Character and vault are written together so an item can never be in both. */
  save(account, charId, data) {
    this.tx(() => { this.q.saveChar.run(JSON.stringify(data), charId); this.q.vault.run(JSON.stringify(account.vault), account.id); });
  }
  bury(account, charId, data, killer, fame) {
    this.tx(() => {
      this.q.kill.run(killer, fame, JSON.stringify(data), charId);
      this.q.fame.run(fame, account.id);
      this.q.vault.run(JSON.stringify(account.vault), account.id);
    });
    account.fame += fame;
  }
  legends() { return this.q.top.all(); }
  close() { this.db.close(); }
}
