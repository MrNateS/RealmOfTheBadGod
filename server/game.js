import { World } from './world.js';
import { Player, newCharacter } from './player.js';
import { Crowd } from './ai.js';
import { Social } from './social.js';
import { handle } from './progress.js';
import { CLASSES, unlocked } from '../shared/stats.js';
import { CALM_SEND, SIM_MS, SEND_EVERY, REALM_CAP } from '../shared/constants.js';
import { DUNGEONS } from '../shared/enemies.js';
import { dist2 } from '../shared/util.js';
import { readInput } from '../shared/protocol.js';

const REALM_NAMES = ['Ashfall', 'Brindle', 'Cinderwick', 'Dunmere', 'Eventide', 'Farrow', 'Gloam', 'Hollowmere'];
const HEARTH_CAP = 70, DUNGEON_CAP = 40, MAX_REALMS = 8;
const seed = () => Math.floor(Math.random() * 0xffffffff) >>> 0;

export class Game {
  constructor(store, { ai = 0, wait = false } = {}) {
    this.store = store; this.social = new Social(this); this.t0 = performance.now(); this.now = 0; this.steps = 0;
    this.worlds = new Set(); this.hearths = []; this.realms = []; this.byAccount = new Map(); this.tickMs = [];
    this.addHearth(); if (!wait) this.addRealm();   // otherwise the first realm is made a moment later, by tidy()
    this.crowd = ai ? new Crowd(this, ai) : null;
  }
  clock() { return Math.floor(performance.now() - this.t0); }
  start() {
    // Fixed steps against the real clock; after a stall it skips ahead instead of racing to catch up.
    let next = performance.now();
    const loop = () => {
      if (this.stopped) return;
      const t = performance.now();
      if (t - next > 500) next = t;
      this.step();
      this.tickMs.push(performance.now() - t); if (this.tickMs.length > 2400) this.tickMs.splice(0, 1200);
      // With nobody connected there is nothing to simulate: tick over once a second.
      next += this.byAccount.size ? SIM_MS : 1000;
      this.timer = setTimeout(loop, Math.max(0, next - performance.now()));
    };
    this.wake = () => { clearTimeout(this.timer); next = performance.now(); this.timer = setTimeout(loop, 0); };
    loop();
  }
  step() {
    this.now = this.clock(); this.steps++;
    for (const w of this.worlds) {
      try { w.step(this.now); } catch (err) { console.error(`world ${w.name} step failed`, err); }
    }
    this.crowd?.step(this.now);
    if (this.steps % SEND_EVERY === 0) for (const w of this.worlds) if (w.players.size && (!w.safe || this.steps % (SEND_EVERY * CALM_SEND) === 0)) w.sendFrames(this.now);
    if (this.steps % 20 === 0) this.tidy();
  }

  // -------------------------------------------------------------- worlds ---
  add(w) { this.worlds.add(w); return w; }
  addHearth() { const w = this.add(new World(this, 'hearth', 1, { name: 'The Hearth' })); this.hearths.push(w); if (this.realms.length) this.syncPortals(); return w; }
  addRealm() {
    const free = REALM_NAMES.filter((n) => !this.realms.some((r) => r.name === n));
    const r = this.add(new World(this, 'realm', seed(), { name: free[Math.floor(Math.random() * free.length)] ?? 'Beyond' }));
    const slot = Array.from({ length: MAX_REALMS }, (_, i) => i).find((i) => !this.realms.some((x) => x.slot === i));
    r.slot = slot ?? 0; this.realms.push(r); this.syncPortals(); return r;
  }
  syncPortals() {
    for (const n of this.hearths) {
      for (const p of n.portals.values()) if (!this.realms.includes(p.target)) n.removeEnt(p);
      for (const r of this.realms) {
        const label = r.closing ? `${r.name} (closing)` : `${r.name} (${r.players.size}/${REALM_CAP})`;
        const p = [...n.portals.values()].find((x) => x.target === r);
        if (!p) { const s = n.map.portals[r.slot]; n.spawnPortal('realm', s.x, s.y, label, 0, { target: r }); }
        else if (p.name !== label) { p.name = label; p.ver++; }
      }
    }
  }
  tidy() {
    const open = this.realms.filter((r) => !r.closing);
    if (this.realms.length < MAX_REALMS && open.every((r) => r.players.size > REALM_CAP * 0.8)) this.addRealm();
    // A spare realm that nobody uses goes away after ten minutes.
    const idle = open.find((r) => open.length > 1 && !r.players.size && this.now - r.emptySince > 600000);
    if (idle) this.dropRealm(idle);
    for (const w of this.worlds) {
      if (w.players.size || w.kind === 'realm') continue;
      if (w.kind === 'hearth') { if (this.hearths.length > 1 && w !== this.hearths[0] && this.now - w.emptySince > 60000) { this.hearths.splice(this.hearths.indexOf(w), 1); this.worlds.delete(w); } }
      else if (this.now - w.emptySince > 15000 && !(w.entry && !w.entry.gone)) this.worlds.delete(w);
    }
    this.syncPortals();
  }
  dropRealm(r) { this.realms.splice(this.realms.indexOf(r), 1); this.worlds.delete(r); this.syncPortals(); }
  realmClosing() { this.addRealm(); }
  toCastle(realm) {
    const people = [...realm.players.values()];
    if (people.length) {
      const c = this.add(new World(this, 'castle', 7, { name: "The Rad Deity's Castle" }));
      for (const p of people) p.enter(c, c.map.spawn.x + Math.random() * 8 - 4, c.map.spawn.y + Math.random() * 3 - 1);
    }
    this.dropRealm(realm);
  }
  /** Someone used one of the two rare keys. True when it was spent. */
  unlock(p, to) {
    const w = p.world, from = { undercroft: ['castle', 'This only means something in his throne room, after he falls.'], sanctum: ['undercroft', 'This only means something in the Undercroft, after he falls again.'] }[to], no = (text) => { p.send({ t: 'chat', kind: 'info', text }); return false; };
    if (w.kind !== from[0] || !w.fallen) return no(from[1]);
    if (w.opened) return no('The way down is already open.');
    w.opened = true; w.spawnPortal(to, w.fallen.x, w.fallen.y - 3, DUNGEONS[to].name, 90000);
    w.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text: to === 'sanctum' ? 'Oh, you want to see the REAL me. Everyone does, at first.' : 'Who gave you that? Nobody is supposed to come down here.' }); return true;
  }
  broadcast(msg) { for (const w of this.worlds) w.broadcast(msg); }
  announce(text) { this.broadcast({ t: 'chat', kind: 'info', text }); }
  toHearth(p) {
    let n = this.hearths.find((w) => w.players.size < HEARTH_CAP); n ??= this.addHearth();
    p.enter(n, n.map.spawn.x + Math.random() * 3 - 1.5, n.map.spawn.y + Math.random() * 2 - 1); p.save();
  }
  enterPortal(p, id) {
    const w = p.world, o = w.portals.get(id);
    if (!o || dist2(o.x, o.y, p.x, p.y) > 4 || this.now < p.portalAt) return;
    p.portalAt = this.now + 800;
    if (o.key === 'realm') {
      const r = o.target;
      if (r.closing) return p.send({ t: 'chat', kind: 'info', text: 'That realm is closing. A new one is open.' });
      if (r.players.size >= REALM_CAP) return p.send({ t: 'chat', kind: 'info', text: 'That realm is full. Try another, or wait a moment.' });
      return p.enter(r, r.map.spawn.x + Math.random() * 3 - 1.5, r.map.spawn.y + Math.random() * 2);
    }
    if (o.exit) {
      const back = w.origin;
      if (back && this.worlds.has(back.world) && !back.world.closing && back.world.players.size < REALM_CAP) return p.enter(back.world, back.x, back.y);
      return this.toHearth(p);
    }
    if (!o.inside || !this.worlds.has(o.inside)) { o.inside = this.add(new World(this, o.key, seed(), { origin: o.origin })); o.inside.entry = o; }
    if (o.inside.players.size >= DUNGEON_CAP) return p.send({ t: 'chat', kind: 'info', text: 'That dungeon is full.' });
    p.enter(o.inside, o.inside.map.spawn.x, o.inside.map.spawn.y);
  }

  // --------------------------------------------------------- connections ---
  connect(ws) {
    const c = { ws, account: null, player: null, budget: 40, at: Date.now() };
    ws.on('message', (data, binary) => {
      try { if (binary) { const m = c.player && readInput(data); if (m) { this.now = this.clock(); c.player.input(m); } } else this.message(c, JSON.parse(data.toString())); }
      catch (err) { if (!(err instanceof SyntaxError)) console.error('message failed', err); }
    });
    ws.on('close', () => this.leave(c));
    ws.on('error', () => {});
  }
  lobby(c, extra = {}) {
    const a = c.account;
    c.ws.send(JSON.stringify({ t: 'lobby', token: a.token, name: a.name, fame: a.fame, slots: a.slots, reach: a.reach, best: a.best, raise: a.raise, legends: this.store.top,
      seal: this.store.seal(a) ?? undefined, chars: a.chars.map(({ id, cls, level, equip, fameXp }) => ({ id, cls, level, equip, fameXp })), online: this.byAccount.size, ai: this.crowd?.active ?? 0, ...extra }));
  }
  message(c, m) {
    if (!m || typeof m !== 'object') return;
    const t = Date.now(); c.budget = Math.min(40, c.budget + (t - c.at) / 50); c.at = t;
    if (--c.budget < 0) return;
    const p = c.player;
    if (m.t === 'login') {
      if (c.account) return;
      return this.login(c, m);
    }
    if (!c.account) return;
    if (!p) {
      if (m.t === 'name') {
        if (c.account.name) return;
        if (typeof m.name !== 'string' || !/^[A-Za-z]{2,12}$/.test(m.name)) return this.lobby(c, { error: 'Use 2 to 12 letters.' });
        if (c.busy) return; c.busy = true;
        const taken = { error: 'That name is taken.' };
        if (this.crowd?.reserved(m.name)) { c.busy = false; return this.lobby(c, taken); }
        return this.store.setName(c.account, m.name).then((ok) => this.lobby(c, ok ? {} : taken), () => this.lobby(c, { error: 'Could not save the name. Try again.' })).finally(() => { c.busy = false; });
      }
      if (m.t === 'create') {
        if (!c.account.name || !Object.hasOwn(CLASSES, m.cls) || !unlocked(m.cls, c.account.reach)) return;
        const id = this.store.createChar(c.account, m.cls, newCharacter(m.cls));
        return id ? this.play(c, id) : this.lobby(c, { error: 'Every character slot is in use.' });
      }
      if (m.t === 'play') return this.play(c, m.id);
      if (m.t === 'lobby') return this.lobby(c);
      return;
    }
    switch (m.t) {
      case 'swap': return p.swap(m.from, m.to);
      case 'use': return p.use(m.ref);
      case 'drop': return p.drop(m.ref);
      case 'pot': return p.quick(m.k);
      case 'ability': return p.ability(m.x, m.y);
      case 'dash': return p.dash(m.at);
      case 'enter': return this.enterPortal(p, m.id);
      case 'hearth': if (p.world.kind !== 'hearth') this.toHearth(p); return;
      case 'travel': return p.travel(m.i);
      case 'chat': return p.chat(m.text, !!m.all, !!m.guild);
      case 'quit': this.quit(c); return this.lobby(c);
    }
    return handle(p, m) || this.social.handle(p, m);
  }
  async login(c, m) {
    if (c.busy) return; c.busy = true;
    try {
      let a = await this.store.login(m.token, m.seal);
      if (a === 'ask') { c.busy = false; return c.ws.send('{"t":"seal?"}'); }
      await this.social.check(a);
      if (c.gone) return;
      const old = this.byAccount.get(a.id);
      // The older window holds the newest state, so take it over from there.
      if (old) { this.leave(old); a = Object.assign(old.account, { token: a.token }); old.ws.close(4001, 'Signed in elsewhere'); }
      c.account = a; if (!this.byAccount.size) this.wake?.(); this.byAccount.set(a.id, c); this.lobby(c);
    } catch (err) { console.error('login failed:', err.message); c.ws.close(1011, 'Saves unavailable'); } finally { c.busy = false; }
  }
  play(c, id) {
    if (!c.account.name) return;
    const row = c.account.chars.find((x) => x.id === id);
    if (!row) return;
    c.player = new Player(this, c.ws, c.account, row);
    this.toHearth(c.player);
  }
  /** Called after death: the connection goes back to choosing a character. */
  release(p) { const c = this.byAccount.get(p.account.id); if (c?.player === p) c.player = null; }
  quit(c) { const p = c.player; if (!p) return; if (p.trade) this.social.cancel(p); c.player = null; p.save(); p.world.removeEnt(p); }
  leave(c) { c.gone = true; this.quit(c); if (c.account && this.byAccount.get(c.account.id) === c) this.byAccount.delete(c.account.id); }
  /** Save everyone before letting them go, so they find their newest state wherever they reconnect. */
  async stop() { this.stopped = true; clearTimeout(this.timer); const all = [...this.byAccount.values()]; for (const c of all) this.leave(c); await this.store.close().catch(() => {}); for (const c of all) c.ws.close(1012, 'Server restarting'); }
  health() {
    const s = [...this.tickMs].sort((a, b) => a - b), at = (f) => +(s[Math.floor(s.length * f)] ?? 0).toFixed(1);
    return { version: '2.5.1', players: this.byAccount.size, ai: this.crowd?.active ?? 0, savesKept: this.store.db.durable, worlds: this.worlds.size, realms: this.realms.map((r) => ({ name: r.name, players: r.players.size, enemies: r.enemies.size, score: r.pct ?? 0 })), stepMs: { median: at(0.5), p95: at(0.95), p99: at(0.99) }, memoryMB: Math.round(process.memoryUsage().rss / 1e6) };
  }
}
