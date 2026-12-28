import { generate } from '../shared/mapgen.js';
import { T, isSolid, flightTime } from '../shared/tiles.js';
import { E, BIOMES, BIOME_ENEMIES, DUNGEONS, PORTAL_KEYS, shotAngle } from '../shared/enemies.js';
import { SHORT_KINDS, HP_POT, MP_POT, STAT_POTS, UT, GEAR_KINDS, byKind } from '../shared/items.js';
import { KIND, DEVICE, FX, VFX, BAG, SIM_MS, VIEW_R, NEAR_R, FAR_R, SHARE_R, CLOSE_MS, POS } from '../shared/constants.js';
import { CLASSES, damageTaken } from '../shared/stats.js';
import { q, packAngle, unpackAngle, Writer, writeEnter, SEC } from '../shared/protocol.js';
import { clamp, dist2 } from '../shared/util.js';
import { seasonAt } from '../shared/progress.js';
import { volley } from './skills.js';
import { cleared, defeated } from './progress.js';
import { deity, pick as choose } from './talk.js';

const CELL = 8;
const ACTIVE_R = VIEW_R + 4;                       // enemies further than this from everyone sleep
const REALM_GOAL = Number(process.env.REALM_GOAL) || 4000;
const ENEMY_DENSITY = Number(process.env.ENEMY_DENSITY) || 1 / 95;  // enemies per land tile
const CALM_R = 17;                         // an enemy this close means full update speed
const WRITER = new Writer(16384);          // reused for every frame
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const snap = (v) => Math.round(v * POS) / POS;
const STAT_KEYS = ['att', 'def', 'spd', 'dex', 'vit', 'wis'];
const BIOME_TILE = Object.fromEntries(BIOMES.map((b) => [b.key, T[b.tile]]));
let volleySeq = 1;

export class World {
  constructor(game, kind, seed, opts = {}) {
    Object.assign(this, { game, kind, seed, name: opts.name ?? DUNGEONS[kind]?.name ?? kind, origin: opts.origin ?? null });
    this.map = generate(kind, seed);
    this.ents = new Map(); this.players = new Map(); this.enemies = new Map(); this.portals = new Map(); this.bags = new Map(); this.devices = new Set(); this.big = new Set();   // guardians, champions and bosses
    this.grid = new Map(); this.nextId = 1;
    this.volleys = []; this.pshots = []; this.newVolleys = []; this.newVfx = []; this.oldVolleys = []; this.oldVfx = [];
    this.emptySince = game.now; this.score = 0; this.closing = 0; this.closed = false; this.timers = [];
    this.beaconOn = this.map.beacons.map((b) => b.biome === 0);
    this.wards = 0; this.active = new Set(); this.steps = 0;
    this.safe = kind === 'hearth';
    this.populate();
  }

  // ------------------------------------------------------------ entities ---
  cellKey(x, y) { return (Math.floor(y / CELL) << 8) | Math.floor(x / CELL); }
  addEnt(e) {
    do { this.nextId = this.nextId >= 65535 ? 1 : this.nextId + 1; } while (this.ents.has(this.nextId));
    e.id = this.nextId; e.world = this; e.ver = (e.ver ?? 0) + 1;
    this.ents.set(e.id, e);
    this.place(e, true);
    return e;
  }
  place(e, force) {
    const k = this.cellKey(e.x, e.y);
    if (!force && k === e.cell) return;
    if (!force) this.grid.get(e.cell)?.delete(e);
    e.cell = k;
    let c = this.grid.get(k);
    if (!c) this.grid.set(k, (c = new Set()));
    c.add(e);
  }
  removeEnt(e) {
    this.ents.delete(e.id); this.grid.get(e.cell)?.delete(e);
    this.players.delete(e.id); this.enemies.delete(e.id); this.big.delete(e); this.portals.delete(e.id); this.bags.delete(e.id); this.active.delete(e); this.devices.delete(e);
    e.gone = true;
  }
  /** Everything in the grid cells that touch this circle. Callers check exact distance. */
  near(x, y, r) {
    const out = [];
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL), y0 = Math.floor((y - r) / CELL), y1 = Math.floor((y + r) / CELL);
    for (let j = Math.max(0, y0); j <= y1; j++) for (let i = Math.max(0, x0); i <= x1; i++) {
      const c = this.grid.get((j << 8) | i);
      if (c) for (const e of c) out.push(e);
    }
    return out;
  }
  playersNear(x, y, r) {
    const out = [];
    for (const p of this.players.values()) if (dist2(p.x, p.y, x, y) <= r * r) out.push(p);
    return out;
  }

  spawnEnemy(key, x, y, extra = {}) {
    const def = E[key];
    const e = { kind: KIND.ENEMY, type: def.id, def, x: snap(x), y: snap(y), hx: x, hy: y, hp: def.hp, maxHp: def.hp, hpByte: 255, fx: 0,
      cd: [], spin: Math.random() * 6.28, dmg: null, phase: -1, crowd: 1, dir: Math.random() * 6.28, turnAt: 0, spawnAt: 0, seenAt: -1e9, lookAt: 0, eye: null, kids: 0, invulnUntil: 0, ...extra };
    this.addEnt(e); this.enemies.set(e.id, e); if (def.role) this.big.add(e);
    if (def.ward) this.wards++;
    if (def.biome) this.count[def.biome] = (this.count[def.biome] ?? 0) + 1;
    this.setPhase(e, 0, true);
    return e;
  }
  setPhase(e, i, quiet) {
    e.phase = i;
    e.act = e.def.phases ? { ...e.def, ...e.def.phases[i] } : e.def;
    e.cd = e.act.attacks.map((a) => this.game.now + 500 + Math.random() * a.every);
    if (!quiet || (e.def.phases && i === 0)) e.toSay = e.act.say;
    if (!quiet) e.invulnUntil = this.game.now + 1200;
  }
  say(e, text) {
    if (!text) return;
    for (const p of this.playersNear(e.x, e.y, 30)) p.send({ t: 'chat', kind: 'enemy', from: e.def.name, text });
  }
  spawnPortal(type, x, y, name, ttl, data = {}) {
    const p = { kind: KIND.PORTAL, type: PORTAL_KEYS.indexOf(type), key: type, x: snap(x), y: snap(y), name, until: ttl ? this.game.now + ttl : 0, ...data };
    this.addEnt(p); this.portals.set(p.id, p);
    return p;
  }
  spawnBag(items, x, y, color, owner) {
    for (let i = 0; i < items.length; i += 8) {
      const a = Math.random() * 6.28, r = i || owner ? 0.4 : 0;
      const slots = items.slice(i, i + 8); while (slots.length < 8) slots.push(null);
      const b = { kind: KIND.BAG, type: color, x: snap(x + Math.cos(a) * r), y: snap(y + Math.sin(a) * r), items: slots, owner, until: this.game.now + 60000, rev: 1 };
      this.addEnt(b); this.bags.set(b.id, b);
    }
  }
  /** Something a player leaves on the ground. `most` of each kind per player; a new one replaces the oldest. */
  spawnDevice(type, p, x, y, ms, data, most = 1) {
    const mine = [...this.devices].filter((d) => d.p.account.id === p.account.id && d.type === type); while (mine.length >= most) this.removeEnt(mine.shift());
    const d = { kind: KIND.DEVICE, type, x: snap(x), y: snap(y), p, until: this.game.now + ms, next: this.game.now + 300, ...data };
    this.addEnt(d); this.devices.add(d);
  }
  stepDevices(now) {
    for (const d of this.devices) {
      if (now > d.until || d.p.gone || d.p.world !== this) { this.removeEnt(d); continue; }
      if (now < d.next) continue;
      if (d.type === DEVICE.DECOY) continue;
      if (d.type === DEVICE.TRAP) {
        const foes = this.near(d.x, d.y, d.radius + 2).filter((e) => e.kind === KIND.ENEMY && !(e.fx & FX.INVULN)), near = (r) => foes.filter((e) => dist2(e.x, e.y, d.x, d.y) < (r + e.def.size * 0.4) ** 2);
        if (!near(0.9).length) { d.next = now + 100; continue; }
        this.removeEnt(d); this.vfx(VFX.TRAP, d.x, d.y, d.radius);
        for (const e of near(d.radius)) { this.foeFx(e, FX.SLOWED, d.fxMs); this.hurtEnemy(e, d.p, d.dmg); }
        continue;
      }
      if (d.type === DEVICE.CLOUD) {
        d.next = now + 500;
        for (const e of [...this.near(d.x, d.y, d.radius + 2)]) {
          if (e.kind !== KIND.ENEMY || dist2(e.x, e.y, d.x, d.y) > (d.radius + e.def.size * 0.3) ** 2) continue;
          e.slowUntil = now + 900; this.hurtEnemy(e, d.p, d.dmg);
        }
        continue;
      }
      let best = d.range * d.range, foe = null;
      for (const e of this.near(d.x, d.y, d.range)) if (e.kind === KIND.ENEMY && !(e.fx & FX.INVULN)) { const q2 = dist2(e.x, e.y, d.x, d.y); if (q2 < best) { best = q2; foe = e; } }
      if (!foe) { d.next = now + 150; continue; }
      d.next = now + d.every;
      volley(this, d.p, 'sentry', d.x, d.y, Math.atan2(foe.y - d.y, foe.x - d.x), now, { min: d.min, max: d.max, mult: d.mult });
    }
  }
  /** Put a status on an enemy. Bosses cannot be held still, and shake off a stun quickly. */
  foeFx(e, bit, ms) {
    const now = this.game.now; if (e.gone) return;
    if (bit === FX.SLOWED) { e.slowUntil = Math.max(e.slowUntil ?? 0, now + ms); return; }
    if (e.def.role) {
      if (bit === FX.PARALYZED || bit === FX.STASIS) return;
      if (bit === FX.STUNNED) { if (now < (e.stunAt ?? 0)) return; ms *= 0.4; e.stunAt = now + ms + 6000; }
    }
    (e.fxs ??= new Map()).set(bit, Math.max(e.fxs.get(bit) ?? 0, now + ms));
  }
  vfx(type, x, y, r = 1) { this.newVfx.push({ type, x, y, r }); }

  // ---------------------------------------------------------- population ---
  populate() {
    this.count = {}; const m = this.map;
    if (this.kind === 'realm') {
      this.land = {};
      // Count the ground of each region. Spawning then picks random tiles until one fits,
      // which saves keeping a list of every tile on the island.
      const seen = new Uint32Array(256); for (const t of m.tiles) seen[t]++;
      for (const b of BIOMES) this.land[b.key] = seen[T[b.tile]];
      for (const b of BIOMES) { let guard = 0; while ((this.count[b.key] ?? 0) < this.land[b.key] * ENEMY_DENSITY && guard++ < 5000) this.spawnGroup(b.key); }
      m.beacons.forEach((b, i) => { const g = BIOMES[b.biome].guard; if (g) this.spawnEnemy(g, b.x, b.y - 2, { beacon: i }); });
      for (const s of m.setpieces) this.spawnEnemy(s.hero, s.x, s.y, { setpiece: s });
    } else if (DUNGEONS[this.kind]) {
      const d = DUNGEONS[this.kind];
      for (const room of m.rooms) {
        if (room.boss) {
          const all = [d.boss].flat(); this.bosses = all.length;
          all.forEach((key, i) => { const a = i / all.length * Math.PI * 2, r = all.length > 1 ? 5 : 0; this.spawnEnemy(key, room.x + 0.5 + Math.cos(a) * r, room.y + 0.5 + Math.sin(a) * r); });
          continue;
        }
        if (room.start) continue;
        this.fillRoom(room, d.mobs, d.per[0] + Math.floor(Math.random() * (d.per[1] - d.per[0] + 1)));
      }
      for (const n of m.nooks ?? []) if (Math.random() < 0.6) this.fillRoom(n, d.mobs, 1);
      (d.wards ?? []).forEach((key, i) => this.spawnEnemy(key, m.wards[i].x, m.wards[i].y));
    } else if (this.kind === 'castle') {
      for (const room of m.rooms) this.fillRoom(room, room.mobs, 5);
      this.bosses = 1;
      for (const w of m.wards) this.spawnEnemy('stoneWard', w.x, w.y);
      this.spawnEnemy('radDeity', m.boss.x, m.boss.y);
    }
  }
  fillRoom(room, mobs, n) {
    for (let k = 0, tries = 0; k < n && tries < 60; tries++) {
      const x = room.x + (Math.random() * 2 - 1) * (room.r - 1.5), y = room.y + (Math.random() * 2 - 1) * (room.r - 1.5);
      if (isSolid(this.map, x, y)) continue;
      this.spawnEnemy(pick(mobs), x, y); k++;
    }
  }
  spawnGroup(biome) {
    const tile = BIOME_TILE[biome], tiles = this.map.tiles; let i = 0, tries = 0;
    do { i = Math.floor(Math.random() * tiles.length); } while (tiles[i] !== tile && tries++ < 400);
    if (tiles[i] !== tile) return;
    const x = (i % this.map.w) + 0.5, y = Math.floor(i / this.map.w) + 0.5;
    if (dist2(x, y, this.map.spawn.x, this.map.spawn.y) < 14 * 14 || this.playersNear(x, y, VIEW_R + 3).length) return;
    const def = pick(BIOME_ENEMIES[biome]);
    const n = def.group[0] + Math.floor(Math.random() * (def.group[1] - def.group[0] + 1));
    for (let k = 0; k < n; k++) {
      const ex = x + (Math.random() * 4 - 2), ey = y + (Math.random() * 4 - 2);
      if (!isSolid(this.map, ex, ey)) this.spawnEnemy(def.key, ex, ey);
    }
  }

  // ------------------------------------------------------------ simulation ---
  step(now) {
    this.steps++;
    if (this.players.size) this.emptySince = now;
    else if (this.kind !== 'realm') { this.newVolleys.length = this.newVfx.length = 0; if (this.steps % 20) return; }
    if (!this.safe && this.players.size) {
      if (this.steps % 5 === 1) this.wake();
      // What nobody but AI players can see moves in bigger, rarer steps.
      for (const e of this.active) if (now - e.seenAt < 1000 || e.def.role) this.stepEnemy(e, now, SIM_MS); else if ((this.steps + e.id) % 4 === 0) this.stepEnemy(e, now, SIM_MS * 4);
      if (this.devices.size) this.stepDevices(now);
      this.stepShots(now);
    }
    for (const p of this.players.values()) p.step(now);
    if (this.steps % 10 === 0) {
      for (const b of this.bags.values()) if (now > b.until || b.items.every((i) => i === null)) this.removeEnt(b);
      for (const p of this.portals.values()) if (p.until && now > p.until) this.removeEnt(p);
      this.volleys = this.volleys.filter((v) => now < v.end);
      if (this.kind === 'realm') this.stepRealm(now);
      if (this.players.size && !this.closing && (this.kind === 'realm' || this.kind === 'castle' || this.kind === 'undercroft' || this.kind === 'sanctum')) this.mutter(now);
    }
    if (this.timers.length) {
      const due = this.timers.filter((t) => now >= t.at);
      if (due.length) { this.timers = this.timers.filter((t) => now < t.at); for (const t of due) t.fn(); }
    }
  }
  after(ms, fn) { this.timers.push({ at: this.game.now + ms, fn }); }
  wake() {
    this.active.clear();
    for (const p of this.players.values()) for (const e of this.near(p.x, p.y, ACTIVE_R)) if (e.kind === KIND.ENEMY) { this.active.add(e); if (!p.ai) e.seenAt = this.game.now; }
  }
  stepRealm(now) {
    if (this.closing) { if (now >= this.closing && !this.closed) { this.closed = true; this.game.toCastle(this); } return; }
    for (const b of BIOMES) if ((this.count[b.key] ?? 0) < this.land[b.key] * ENEMY_DENSITY) this.spawnGroup(b.key);
    const pct = Math.min(100, Math.floor(this.score / REALM_GOAL * 100));
    if (pct !== this.pct) { this.pct = pct; this.broadcast({ t: 'score', pct, closing: 0 }); }
    if (this.score >= REALM_GOAL) {
      this.closing = now + CLOSE_MS;
      this.broadcast({ t: 'score', pct: 100, closing: this.closing });
      this.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text: 'Enough. I am closing this realm. You have two minutes to regret things.' });
      this.game.realmClosing(this);
    }
  }
  /** The region somebody is closest to. */
  regionOf(p) { let best = null, d = Infinity; for (const b of this.map.beacons) { const x = dist2(b.x, b.y, p.x, p.y); if (x < d) { d = x; best = b; } } return BIOMES[best?.biome ?? 0].name; }
  /** The Rad Deity talks to everyone here. Lines about a person name one of them. */
  god(kind, vars = {}) {
    if (![...this.players.values()].some((p) => !p.ai)) return;
    const text = deity(kind, { n: choose([...this.players.values()]).name, ...vars }); if (text) this.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text });
  }
  /** He comments on the realm every minute or two, and more often while people are fighting him. */
  mutter(now) {
    this.godAt ??= now + 25000 + Math.random() * 30000; if (now < this.godAt) return;
    if (this.kind === 'realm') {
      this.godAt = now + 60000 + Math.random() * 50000; const p = this.pct ?? 0, kind = Math.random() < 0.35 ? (p >= 70 ? 'late' : p < 30 ? 'early' : 'realm') : 'realm';
      return this.god(kind, { p, r: pick(BIOMES).name });
    }
    this.godAt = now + 15000 + Math.random() * 12000;
    for (const e of this.enemies.values()) if (e.def.key.startsWith('radDeity') && this.playersNear(e.x, e.y, 24).length) return this.god(this.wards > 0 ? 'warded' : 'fight');
  }
  broadcast(msg) { for (const p of this.players.values()) p.send(msg); }

  stepEnemy(e, now, ms) {
    if (e.gone) return;
    const act = e.act, dt = ms / 1000;
    if (e.fxs) { let on = 0; for (const [bit, until] of e.fxs) if (now < until) on |= bit; else e.fxs.delete(bit); e.status = on; if (!e.fxs.size) e.fxs = null; }
    if (e.status & FX.STASIS) { e.fx = FX.STASIS | FX.INVULN; return; }
    const sight = act.sight * act.sight, can = (p) => now > p.safeUntil && !(p.fx & FX.INVISIBLE);
    let target = e.eye, best = target && target.world === this && !target.gone && can(target) ? dist2(target.x, target.y, e.x, e.y) : Infinity;
    // It looks around for someone closer a few times a second, not at every step.
    if (best >= sight) { target = null; best = sight; }
    if (now >= e.lookAt) {
      e.lookAt = now + 150 + (e.id & 3) * 50;
      for (const p of this.players.values()) { const d = dist2(p.x, p.y, e.x, e.y); if (d < best && can(p)) { best = d; target = p; } }
      e.eye = target;
    }
    for (const o of this.devices) if (o.type === DEVICE.DECOY) { const d = dist2(o.x, o.y, e.x, e.y); if (d < best * 1.8 && d < act.sight * act.sight) { best = d; target = o; } }
    const warded = e.def.warded && this.wards > 0;
    let fx = e.status ?? 0; if (now < e.slowUntil) fx |= FX.SLOWED; if (warded || now < e.invulnUntil) fx |= FX.INVULN;
    e.fx = fx;
    if (target && e.toSay) { this.say(e, e.toSay); e.toSay = null; }

    if (e.def.role && target && this.steps % 20 === 0) {
      // Bosses grow with the crowd fighting them.
      const n = this.playersNear(e.x, e.y, 18).length;
      if (n > e.crowd) { const f = (1 + 0.45 * (n - 1)) / (1 + 0.45 * (e.crowd - 1)); e.hp *= f; e.maxHp *= f; e.crowd = n; }
    }
    if (e.def.phases) {
      let i = 0; const frac = e.hp / e.maxHp;
      e.def.phases.forEach((ph, k) => { if (frac <= ph.at) i = k; });
      if (i > e.phase) this.setPhase(e, i);
    }

    // Movement
    let vx = 0, vy = 0, sp = act.speed * (now < e.slowUntil ? (e.def.role ? 0.75 : 0.5) : 1);
    if (act.ai !== 'still' && sp && !(fx & FX.PARALYZED)) {
      if (target && act.ai !== 'wander') {
        const dx = target.x - e.x, dy = target.y - e.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        const ux = dx / d, uy = dy / d;
        if (act.ai === 'chase') { if (d > act.keep) { vx = ux; vy = uy; } }
        else if (act.ai === 'orbit') {
          if (now > e.turnAt) { e.turnAt = now + 1500 + Math.random() * 2500; e.side = Math.random() < 0.5 ? 1 : -1; }
          const pull = clamp((d - act.keep) / 2, -1, 1);
          vx = ux * pull - uy * e.side * (1 - Math.abs(pull) * 0.6); vy = uy * pull + ux * e.side * (1 - Math.abs(pull) * 0.6);
        } else if (act.ai === 'charge') {
          if (now > e.turnAt) { e.dash = !e.dash; e.turnAt = now + (e.dash ? 700 : 900); e.dx = ux; e.dy = uy; }
          if (e.dash) { vx = e.dx; vy = e.dy; sp *= 1.8; } else if (d > 1.2) { vx = ux * 0.5; vy = uy * 0.5; }
        }
      } else {
        if (now > e.turnAt) {
          e.turnAt = now + 1000 + Math.random() * 2500;
          const far = dist2(e.x, e.y, e.hx, e.hy) > 36;
          e.dir = far ? Math.atan2(e.hy - e.y, e.hx - e.x) : Math.random() * 6.28; e.rest = !far && Math.random() < 0.4;
        }
        if (!e.rest) { vx = Math.cos(e.dir) * 0.5; vy = Math.sin(e.dir) * 0.5; }
      }
    }
    if (vx || vy) {
      const nx = e.x + vx * sp * dt, ny = e.y + vy * sp * dt;
      let mx = e.x, my = e.y;
      if (!isSolid(this.map, nx, my)) mx = nx;
      if (!isSolid(this.map, mx, ny)) my = ny;
      if (mx === e.x && my === e.y) e.turnAt = 0;
      e.x = mx; e.y = my; this.place(e);
    }
    if (!target || fx & FX.STUNNED) return;

    // Attacks
    act.attacks.forEach((h, i) => {
      if (now < e.cd[i]) return;
      e.cd[i] = now + h.every * (0.9 + Math.random() * 0.2);
      const a = h.a;
      if (a.bomb) return this.fire(a, target.x, target.y, 0, e, now);
      if (best > (a.speed * a.life / 1000 + 3) ** 2) return;
      let ang = Math.atan2(target.y - e.y, target.x - e.x);
      if (h.mode === 'spin') { e.spin += h.step * Math.PI / 180; ang = e.spin; } else if (h.mode === 'random') ang = Math.random() * 6.28;
      this.fire(a, e.x, e.y, ang, e, now);
    });
    const sp2 = act.spawn;
    if (sp2 && now > e.spawnAt) {
      if (e.spawnAt) for (let k = 0; k < sp2.n && e.kids < sp2.max; k++) {
        const x = e.x + Math.random() * 4 - 2, y = e.y + Math.random() * 4 - 2;
        if (!isSolid(this.map, x, y)) { this.spawnEnemy(sp2.key, x, y, { parent: e }); e.kids++; }
      }
      e.spawnAt = now + sp2.every;
    }
  }

  /** Start an enemy volley. Positions and angles are rounded exactly as the browser will see them. */
  fire(a, x, y, ang, e, now) {
    const pa = packAngle(ang), base = unpackAngle(pa);
    x = snap(x); y = snap(y);
    const v = { seq: volleySeq++, a, x, y, pa, t: now, by: e.def.name, cos: [], sin: [], life: [], end: now + a.life + 700 };
    if (!a.bomb) for (let i = 0; i < a.n; i++) {
      const g = shotAngle(a, base, i), c = Math.cos(g), s = Math.sin(g);
      v.cos.push(c); v.sin.push(s); v.life.push(flightTime(this.map, x, y, c, s, a.speed, a.life));
    }
    this.volleys.push(v); this.newVolleys.push(v);
  }

  /** Did anything hit player p while its browser went from time t0 to t1 and moved from (x0,y0)? */
  hitTest(p, t0, t1, x0, y0) {
    if (this.safe || t1 <= t0) return;
    const steps = Math.min(12, Math.max(1, Math.ceil((t1 - t0) / 25)));
    for (const v of this.volleys) {
      const a = v.a;
      if (t1 < v.t) continue;
      if (a.bomb) {
        const at = v.t + a.life;
        if (at > t0 && at <= t1 && !p.dodging(at) && dist2(p.x, p.y, v.x, v.y) < a.radius * a.radius) p.hurt(a, v.by);
        if (p.gone) return;
        continue;
      }
      if (t0 > v.t + a.life) continue;
      const reach = a.speed * (t1 - v.t) / 1000 + 1.5;
      if (dist2(p.x, p.y, v.x, v.y) > reach * reach) continue;
      const rr = (0.2 + a.size * 0.35) ** 2;
      for (let i = 0; i < a.n; i++) {
        const key = v.seq * 32 + i;
        if (p.hitBy.has(key)) continue;
        for (let k = 1; k <= steps; k++) {
          const f = k / steps, at = t0 + (t1 - t0) * f, age = at - v.t;
          if (age < 0 || age > v.life[i] || p.dodging(at)) continue;
          const d = a.speed * age / 1000, w = a.wave ? Math.sin(age / 1000 * 9) * a.wave : 0;
          const bx = v.x + v.cos[i] * d - v.sin[i] * w, by = v.y + v.sin[i] * d + v.cos[i] * w;
          if (dist2(bx, by, x0 + (p.x - x0) * f, y0 + (p.y - y0) * f) < rr) { p.hitBy.add(key); p.hurt(a, v.by); break; }
        }
        if (p.gone) return;
      }
    }
  }

  // Player shots are judged against enemies on the server's own clock.
  addPlayerShots(p, shot, x, y, ang, t, mult, extra = 0) {
    for (let i = 0; i < shot.n; i++) {
      const g = shotAngle(shot, ang, i), c = Math.cos(g), s = Math.sin(g);
      this.pshots.push({ p, x, y, c, s, t, speed: shot.speed, life: flightTime(this.map, x, y, c, s, shot.speed, shot.life), last: t, r: shot.size * 0.35,
        wave: shot.wave ? shot.wave * (i % 2 ? -1 : 1) : 0, dmg: (shot.min + Math.random() * (shot.max - shot.min)) * mult + extra, pierce: shot.once ?? (shot.pierce ? new Set() : null), fx: shot.fx, fxMs: shot.fxMs });
    }
  }
  stepShots(now) {
    const keep = [];
    for (const s of this.pshots) {
      const a0 = s.last - s.t, a1 = Math.min(now - s.t, s.life);
      s.last = now;
      if (a1 <= 0) { keep.push(s); continue; }
      const at = (age) => { const d = s.speed * age / 1000, w = s.wave ? Math.sin(age / 1000 * 13) * s.wave : 0; return [s.x + s.c * d - s.s * w, s.y + s.s * d + s.c * w]; };
      const [x0, y0] = at(Math.max(0, a0)), [x1, y1] = at(a1), dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-6;
      let hit = null, hitF = 2;
      for (const e of this.near((x0 + x1) / 2, (y0 + y1) / 2, Math.sqrt(L) / 2 + 2)) {
        if (e.kind !== KIND.ENEMY || s.pierce?.has(e.id)) continue;
        const f = clamp(((e.x - x0) * dx + (e.y - y0) * dy) / L, 0, 1), r = e.def.size * 0.45 + s.r;
        if (f < hitF && dist2(x0 + dx * f, y0 + dy * f, e.x, e.y) < r * r) {
          if (s.pierce) { s.pierce.add(e.id); if (s.fx) this.foeFx(e, s.fx, s.fxMs); this.hurtEnemy(e, s.p, s.dmg); } else { hit = e; hitF = f; }
        }
      }
      if (hit) { this.hurtEnemy(hit, s.p, s.dmg); continue; }
      if (now - s.t < s.life) keep.push(s);
    }
    this.pshots = keep;
  }
  hurtEnemy(e, p, raw) {
    if (e.gone || e.fx & FX.INVULN) return;
    const amt = Math.round(damageTaken(raw, e.def.def, false, e.fx));
    e.hp -= amt; e.hpByte = Math.max(1, Math.round(e.hp / e.maxHp * 255));
    e.dmg ??= new Map(); e.dmg.set(p.account.id, (e.dmg.get(p.account.id) ?? 0) + amt);
    if (!p.gone && p.world === this) { p.hits.push(e.id, amt); if (p.cls === 'druid' && !(p.fx & (FX.BEAST | FX.QUIET))) p.mp = Math.min(p.max[1], p.mp + 2.5); }
    if (e.hp <= 0) this.killEnemy(e);
  }
  killEnemy(e) {
    const def = e.def;
    this.removeEnt(e);
    this.vfx(VFX.DEATH, e.x, e.y, def.size);
    if (def.biome) this.count[def.biome]--;
    if (e.parent) e.parent.kids--;
    for (const p of this.playersNear(e.x, e.y, SHARE_R)) p.gainXp(def.xp);
    const need = def.role ? e.maxHp * Math.min(0.02, 0.15 / e.crowd) : 1;
    for (const p of this.players.values()) if ((e.dmg?.get(p.account.id) ?? 0) >= need) {
      if (def.loot.length) this.rollLoot(def, p, e.x, e.y);
      defeated(p, e, this); if (def.role === 'boss') (this.helped ??= new Set()).add(p.account.id);
    }
    // This season's featured dungeon opens twice as often.
    if (def.portal && Math.random() < def.portal[1] * (seasonAt(Date.now()).featured === def.portal[0] ? 2 : 1)) this.openDungeon(def.portal[0], e.x, e.y);
    if (def.ward && --this.wards === 0) this.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text: this.kind === 'castle' ? 'My wardens. My lovely, expensive wardens. Come in, then.' : 'You broke my yes-men. Do you know how hard it is to find people who agree with ME?' });

    if (this.kind === 'realm') {
      this.score += def.score ?? (def.xp >= 450 ? 4 : 1);
      if (e.beacon !== undefined) {
        this.beaconOn[e.beacon] = true;
        this.broadcast({ t: 'beacon', i: e.beacon });
        this.broadcast({ t: 'chat', kind: 'info', text: `The ${BIOMES[this.map.beacons[e.beacon].biome].name.replace(/^The /, '')} beacon is free. Click it on the map to travel there.` });
        if (Math.random() < 0.6) this.after(1800, () => this.god('beacon', { r: BIOMES[this.map.beacons[e.beacon].biome].name }));
      }
      if (def.role === 'hero') {
        this.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text: `You broke my ${def.name}. Do you know how long those take to make?` });
        const s = e.setpiece;
        if (!this.closing) this.after(240000, () => { if (!this.closing) this.spawnEnemy(def.key, s.x, s.y, { setpiece: s }); });
        if (Math.random() < 0.25) {
          this.broadcast({ t: 'chat', kind: 'god', from: 'The Rad Deity', text: 'Fine. Meet something worse.' });
          this.after(3000, () => this.spawnEnemy(pick(['prismTitan', 'bellmother', 'tidecaller']), s.x, s.y));
        }
      }
    } else if (def.role === 'boss' && !def.ward && --this.bosses <= 0) {
      this.fallen = { x: e.x, y: e.y }; for (const p of this.players.values()) if (this.helped?.has(p.account.id)) cleared(p, this.kind);
      this.after(1500, () => this.spawnPortal('hearth', e.x, e.y + 2, 'Way out', 0, { exit: true }));
      const news = { castle: 'The Rad Deity has fallen. He will be back. He is petty like that.', undercroft: 'The Rad Deity has fallen twice in one day. He is asking people not to talk about it.', sanctum: 'The Rad Deity has fallen a third time, in the good lighting, in front of everyone.' }[this.kind]; if (news) this.game.announce(news);
    }
  }
  openDungeon(key, x, y) {
    const near = isSolid(this.map, x, y) ? this.map.spawn : { x, y };
    this.spawnPortal(key, near.x, near.y, DUNGEONS[key].name, 45000, { origin: { world: this, x: near.x, y: near.y } });
  }
  rollLoot(def, p, x, y) {
    const items = []; let color = BAG.PLAIN;
    const up = (c) => { color = Math.max(color, c); };
    for (const l of def.loot) {
      if (Math.random() >= l.p) continue;
      if (l.heal) items.push(Math.random() < 0.6 ? HP_POT : MP_POT);
      else if (l.pot) { items.push(STAT_POTS[l.pot === 'any' ? pick(STAT_KEYS) : l.pot]); up(BAG.ESSENCE); }
      else if (l.ut) { items.push(UT[l.ut]); up(BAG.RELIC); }
      else {
        const cls = CLASSES[p.cls], kind = Math.random() < 0.55 ? pick([cls.weapon, cls.ability, cls.armor, 'ring']) : pick(GEAR_KINDS);
        let tier = l.gear[0] + Math.floor(Math.random() * (l.gear[1] - l.gear[0] + 1));
        if (SHORT_KINDS.includes(kind)) tier = tier >> 1;
        const id = byKind(kind, tier);
        items.push(id); if (l.gear[1] >= 3) up(BAG.FINE);
      }
    }
    if (items.length) this.spawnBag(items, x, y, color, color === BAG.PLAIN ? null : p.account.id);
  }

  // --------------------------------------------------------------- network ---
  /** Send each player what changed around them. Everything here is a delta against p.known. */
  sendFrames(now, w = WRITER) {
    this.sendTick = (this.sendTick ?? 0) + 1;
    // Events that a calm player's skipped turn would have carried wait one more turn.
    const volleys = this.oldVolleys.concat(this.newVolleys), effects = this.oldVfx.concat(this.newVfx);
    for (const p of this.players.values()) {
      if (p.ai) { p.hits.length = 0; continue; }
      // Nothing dangerous close by: half as many packets. Each one costs more than its contents.
      const calm = !this.safe && now > p.busyUntil && !p.hits.length;   // a safe place is already sent less often (see game.js)
      if (calm && (this.sendTick + p.id) & 1) { p.missed = true; continue; }
      if (p.congested()) continue;
      const known = p.known, enter = [], leave = [], move = [], nudge = [], hp = [], fire = [], eff = [];
      const seen = ++p.seenTick;
      for (const e of this.near(p.x, p.y, VIEW_R + 1)) {
        const d = dist2(e.x, e.y, p.x, p.y);
        let k = known.get(e.id);
        if (d > (k ? (VIEW_R + 1) ** 2 : VIEW_R ** 2) || (e.owner && e.owner !== p.account.id)) continue;
        const pos = q(e.x) * 65536 + q(e.y);
        if (!k || k.e !== e || k.ver !== e.ver) {
          if (enter.length >= 200) continue;
          known.set(e.id, { e, ver: e.ver, pos, hp: e.hpByte, fx: e.fx, fire: 255, seen });
          enter.push(e); continue;
        }
        k.seen = seen;
        if (e === p || e.kind > KIND.ENEMY) continue;
        if (k.pos !== pos && (seen + e.id) % (d < NEAR_R * NEAR_R ? 1 : d < FAR_R * FAR_R ? 2 : 4) === 0 && move.length < 250) {
          // A short step fits in two bytes; anything longer sends the full position.
          const dx = Math.floor(pos / 65536) - Math.floor(k.pos / 65536), dy = pos % 65536 - k.pos % 65536; k.pos = pos;
          if (dx >= -128 && dx < 128 && dy >= -128 && dy < 128 && nudge.length < 250) nudge.push(e.id * 65536 + (dx + 128) * 256 + dy + 128); else move.push(e);
        }
        if (e.kind === KIND.ENEMY && d < CALM_R * CALM_R) p.busyUntil = now + 1500;
        if (k.hp !== e.hpByte && hp.length < 250) { k.hp = e.hpByte; hp.push(e); }
        if (k.fx !== e.fx && eff.length < 250) { k.fx = e.fx; eff.push(e); }
        if (e.kind === KIND.PLAYER) { const f = now < e.firingUntil ? e.fireByte : 255; if (k.fire !== f && fire.length < 250) { k.fire = f; fire.push(e.id, f); } }
      }
      for (const [id, k] of known) if (k.seen !== seen && leave.length < 250) { known.delete(id); leave.push(id); }

      const reach = (VIEW_R + 6) ** 2;
      const from = p.missed ? 0 : this.oldVolleys.length, vol = volleys.filter((v, i) => i >= from && dist2(v.x, v.y, p.x, p.y) < reach).slice(0, 250);
      const from2 = p.missed ? 0 : this.oldVfx.length, vfx = effects.filter((v, i) => i >= from2 && dist2(v.x, v.y, p.x, p.y) < reach).slice(0, 250);
      const self = Math.ceil(p.hp) * 2 ** 34 + Math.floor(p.mp) * 2 ** 22 + p.fx;
      p.missed = false; if (vol.length) p.busyUntil = now + 1500;
      let mask = 0;
      if (self !== p.sentSelf) mask |= SEC.SELF;
      if (enter.length) mask |= SEC.ENTER; if (leave.length) mask |= SEC.LEAVE; if (move.length) mask |= SEC.MOVE; if (nudge.length) mask |= SEC.NUDGE; if (hp.length) mask |= SEC.HP;
      if (fire.length) mask |= SEC.FIRE; if (eff.length) mask |= SEC.EFFECT; if (vol.length) mask |= SEC.VOLLEY; if (p.hits.length) mask |= SEC.DAMAGE; if (vfx.length) mask |= SEC.VFX;
      if (!mask && now - p.sentAt < 500) continue;
      p.sentAt = now; p.sentSelf = self;

      w.reset(); w.u32(now); w.u16(mask);
      if (mask & SEC.SELF) { w.u16(Math.max(0, Math.ceil(p.hp))); w.u16(Math.max(0, Math.floor(p.mp))); w.u32(p.fx); }
      if (enter.length) { w.u8(enter.length); for (const e of enter) writeEnter(w, e); }
      if (leave.length) { w.u8(leave.length); for (const id of leave) w.u16(id); }
      if (move.length) { w.u8(move.length); for (const e of move) { w.u16(e.id); w.u16(q(e.x)); w.u16(q(e.y)); } }
      if (nudge.length) { let id = 0; w.u8(nudge.length); nudge.sort((a, b) => a - b); for (const n of nudge) { const at = Math.floor(n / 65536); w.step(at - id); id = at; w.i8((n >> 8 & 255) - 128); w.i8((n & 255) - 128); } }
      if (hp.length) { let id = 0; w.u8(hp.length); hp.sort((a, b) => a.id - b.id); for (const e of hp) { w.step(e.id - id); id = e.id; w.u8(e.hpByte); } }
      if (fire.length) { w.u8(fire.length / 2); for (let i = 0; i < fire.length; i += 2) { w.u16(fire[i]); w.u8(fire[i + 1]); } }
      if (eff.length) { w.u8(eff.length); for (const e of eff) { w.u16(e.id); w.u32(e.fx); } }
      if (vol.length) { w.u8(vol.length); for (const v of vol) { w.u16(v.a.id); w.u16(q(v.x)); w.u16(q(v.y)); w.u16(v.pa); w.u8(Math.min(255, now - v.t)); } }
      if (p.hits.length) { const n = Math.min(250, p.hits.length / 2); w.u8(n); for (let i = 0; i < n; i++) { w.u16(p.hits[i * 2]); w.i16(p.hits[i * 2 + 1]); } p.hits.length = 0; }
      if (vfx.length) { w.u8(vfx.length); for (const v of vfx) { w.u8(v.type); w.u16(q(v.x)); w.u16(q(v.y)); w.u8(Math.min(255, v.r * 16)); } }
      p.sendBinary(w.done());
    }
    this.oldVolleys = this.newVolleys; this.oldVfx = this.newVfx; this.newVolleys = []; this.newVfx = [];
  }
}
