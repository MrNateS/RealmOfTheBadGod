// Accounts and characters. Players are guests identified by a random token kept in their
// browser; only its hash is stored. An account and its characters are one document, so an
// item can never be saved in two places.
//
// The browser also keeps a sealed copy of the account. It is signed, so it cannot be edited,
// and it is only accepted when the database has no record at all (for example after a free
// database expired).
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Database } from './db.js';
import { CHAR_SLOTS, VAULT_SIZE } from '../shared/constants.js';

const hash = (t) => createHash('sha256').update(t).digest('base64url').slice(0, 32);
const validToken = (t) => typeof t === 'string' && /^[0-9a-f]{48}$/.test(t);

/** An account with nothing in it. Saves made before a field existed get its value from here.
 *  best: most fame per class. reach: highest level per class. raise: dungeon clears per class and stat. */
export const blank = (id, name = null) => ({ id, v: 0, name, fame: 0, vault: Array(VAULT_SIZE).fill(null), next: 1, chars: [], slots: CHAR_SLOTS, best: {}, reach: {}, raise: {}, pets: [], pet: -1, season: null, guild: null });

export class Store {
  constructor(opts = {}) { this.db = new Database(opts); this.secret = opts.secret; this.top = []; }
  async open() { await this.db.open(); 
    // Not skipped on an error, or the next death would replace the whole list.
    for (;;) try { this.top = (await this.db.get('legends'))?.list ?? []; return this; } catch (err) { console.error('could not read the legends, trying again:', err.message); await new Promise((r) => setTimeout(r, 2000)); }
  }

  sign(body) { return createHmac('sha256', this.secret).update(body).digest('base64url'); }
  seal(a) { if (!this.secret) return null; const body = Buffer.from(JSON.stringify({ k: a.id, d: this.doc(a) })).toString('base64url'); return `${body}.${this.sign(body)}`; }
  unseal(id, text) {
    if (!this.secret || typeof text !== 'string') return null;
    const [body, sig] = text.split('.'); if (!sig) return null;
    const want = Buffer.from(this.sign(body)), got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
    try { const o = JSON.parse(Buffer.from(body, 'base64url').toString()); return o.k === id ? o.d : null; } catch { return null; }
  }

  doc(a) { const { v, name, fame, vault, next, chars, slots, best, reach, raise, pets, pet, season, guild } = a; return { v, name, fame, vault, next, chars, slots, best, reach, raise, pets, pet, season, guild }; }
  put(a) { a.v++; this.db.put(`a:${a.id}`, structuredClone(this.doc(a))); }

  /** Returns the account, or 'ask' when the browser should send its sealed copy first. */
  async login(token, sealed) {
    const known = validToken(token); if (!known) token = randomBytes(24).toString('hex');
    const id = hash(token); let doc = null, restored = false;
    if (known) {
      let down = false;
      try { doc = await this.db.get(`a:${id}`); } catch (err) { console.error('login lookup failed:', err.message); down = true; }
      if (!doc) {
        if (sealed === undefined && this.secret) return 'ask';
        doc = this.unseal(id, sealed); restored = !!doc && !down;
        if (!doc && down) throw new Error('saves are unavailable');
        if (doc?.name && !down && !(await this.own(doc.name, id))) doc.name = null;
      }
    }
    const a = { ...blank(id), token, ...doc };
    for (const c of a.chars) a.reach[c.cls] = Math.max(a.reach[c.cls] ?? 0, c.level);   // saves from before classes were unlocked
    if (restored) this.put(a);
    return a;
  }
  async own(name, id) { const key = `n:${name.toLowerCase()}`; return (await this.db.claim(key, { id })) || (await this.db.get(key))?.id === id; }
  /** False when the name is taken. */
  async setName(a, name) { if (!(await this.own(name, a.id))) return false; a.name = name; this.put(a); return true; }

  createChar(a, cls, data) {
    if (a.chars.length >= a.slots) return null;
    const c = { id: a.next++, cls, ...data }; a.chars.push(c); this.put(a); return c.id;
  }
  save(a, charId, data) { const c = a.chars.find((x) => x.id === charId); if (c) Object.assign(c, data); this.put(a); }
  bury(a, charId, killer, fame) {
    const c = a.chars.find((x) => x.id === charId); a.chars = a.chars.filter((x) => x !== c); a.fame += fame; this.put(a);
    if (c && fame > 0) {
      this.top = [...this.top, { name: a.name, cls: c.cls, fame, killer }].sort((x, y) => y.fame - x.fame).slice(0, 10);
      this.db.put('legends', { v: Math.floor(Date.now() / 1000), list: this.top });
    }
  }
  flush() { return this.db.flush(); }
  close() { return this.db.close(); }
}
