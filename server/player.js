import { KIND, DEVICE, FX, VFX, BAG, MAX_LEVEL, MAX_POTS, MAX_REWIND_MS, SIM_MS, PLAYER_GRACE_MS, DASH } from '../shared/constants.js';
import { CLASSES, CLASS_KEYS, STATS, statsAtLevel, xpForLevel, XP_PER_FAME, damageMult, damageTaken, moveSpeed, attackRate, hpRegen, mpRegen, combatTrigger, combatMs } from '../shared/stats.js';
import { ITEMS, HP_POT, MP_POT, SPELL_SHOT, CLAWS, INSPIRED_REACH, byKind, canEquip } from '../shared/items.js';
import { TILES, canStand, tileAt } from '../shared/tiles.js';
import { SKILL_VOLLEY, unpackAngle } from '../shared/protocol.js';
import { clamp, dist2 } from '../shared/util.js';
import { countStars, raiseAmount } from '../shared/progress.js';
import { SKILL } from './skills.js';
import { hatch, legacy, me, petStep, record, setPet } from './progress.js';

export function newCharacter(cls) {
  const c = CLASSES[cls];
  return {
    level: 1, xp: 0, fameXp: 0, pots: Array(8).fill(0),
    equip: [byKind(c.weapon, 0), byKind(c.ability, 0), byKind(c.armor, 0), null],
    inv: Array(8).fill(null), hpPots: 3, mpPots: 2, feats: {},
  };
}

/** One connected character: its place in the world, its stats, and its browser. */
export class Player {
  constructor(game, conn, account, charRow) {
    Object.assign(this, { game, conn, account, charId: charRow.id, cls: charRow.cls, name: account.name, kind: KIND.PLAYER, type: CLASS_KEYS.indexOf(charRow.cls) });
    const { level, xp, fameXp, pots, equip, inv, hpPots, mpPots, feats = {} } = charRow;
    Object.assign(this, { level, xp, fameXp, pots, equip, inv, hpPots, mpPots, feats });
    this.stars = countStars(account.best); this.guildName = account.guild?.name ?? ''; this.petAt = 0; this.petByte = 0; setPet(this);
    this.fx = 0; this.fxUntil = new Map(); this.hits = []; this.known = new Map(); this.seenTick = 0;
    this.refresh(); this.hp = this.max[0]; this.mp = this.max[1];
    this.savedAt = game.now; this.bag = null; this.bagRev = 0; this.jsonBudget = 40; this.nextAbility = 0; this.tpAt = 0; this.dashes = DASH.max; this.dashAt = 0; this.dodgeAt = -1e9; this.portalAt = 0;
    this.fireByte = 255; this.firingUntil = 0; this.chatAt = 0;
  }
  data() { const { level, xp, fameXp, pots, equip, inv, hpPots, mpPots, feats } = this; return { level, xp, fameXp, pots, equip, inv, hpPots, mpPots, feats }; }
  fame() { return Math.floor(this.fameXp / XP_PER_FAME); }
  maxed() { return this.base.every((v, i) => v >= CLASSES[this.cls].cap[i]); }
  save() { this.savedAt = this.game.now; if (this.ai || this.dead) return; this.game.store.save(this.account, this.charId, this.data()); if (this.game.now - (this.sealedAt ?? -1e9) > 60000) this.sendSeal(); }

  // ------------------------------------------------------------- network ---
  send(msg) { if (this.ai) return; this.conn.send(JSON.stringify(msg)); }
  sendBinary(b) { this.conn.send(b); }
  congested() {
    const n = this.conn.bufferedAmount ?? 0;
    if (n > 1 << 20) this.conn.terminate();
    return n > 1 << 17;
  }
  sendStats() {
    const { level, xp, fameXp, base, max } = this;
    this.send({ t: 'stats', cls: this.cls, level, xp, next: xpForLevel(level), fame: Math.floor(fameXp / XP_PER_FAME), account: this.account.fame, base, max });
  }
  /** A signed copy of the account for the browser to keep, in case the database is ever lost. */
  sendSeal() { const s = this.game.store.seal(this.account); if (s) { this.sealedAt = this.game.now; this.send({ t: 'seal', s }); } }
  sendInv() { this.send({ t: 'inv', equip: this.equip, inv: this.inv, hpPots: this.hpPots, mpPots: this.mpPots, vault: this.world?.map.vault ? this.account.vault : undefined }); }

  // --------------------------------------------------------------- stats ---
  refresh() {
    const c = CLASSES[this.cls], lv = statsAtLevel(this.cls, this.level);
    this.base = lv.map((v, i) => Math.min(c.cap[i], v + this.pots[i]));
    this.max = this.base.slice();
    for (const id of this.equip) for (const [k, v] of Object.entries(ITEMS[id]?.bonus ?? {})) this.max[STATS.indexOf(k)] += v;
    for (const [i, n] of Object.entries(this.account.raise?.[this.cls] ?? {})) this.max[i] += raiseAmount(+i, n);
    this.weapon = this.equip[0] ?? 65535;
    this.rateByte = Math.round(attackRate(this.max[5]) * 20);
    if (this.hp > this.max[0]) this.hp = this.max[0];
    if (this.mp > this.max[1]) this.mp = this.max[1];
    this.hpByte = Math.round((this.hp ?? 1) / this.max[0] * 255);
    this.ver = (this.ver ?? 0) + 1;
  }
  gainXp(xp) {
    if (this.level >= MAX_LEVEL) {
      const before = Math.floor(this.fameXp / XP_PER_FAME); this.fameXp += xp;
      if (Math.floor(this.fameXp / XP_PER_FAME) === before) return; record(this);
    } else {
      // One kill can never be worth more than a fifth of a level.
      this.xp += Math.min(xp, xpForLevel(this.level) / 5);
      let up = false;
      while (this.level < MAX_LEVEL && this.xp >= xpForLevel(this.level)) { this.xp -= xpForLevel(this.level); this.level++; up = true; }
      if (up) {
        if (this.level >= MAX_LEVEL) this.xp = 0;
        this.refresh(); this.hp = this.max[0]; this.mp = this.max[1]; record(this);
        this.world.vfx(VFX.LEVEL, this.x, this.y, 1);
        if (this.level === MAX_LEVEL) this.world.broadcast({ t: 'chat', kind: 'info', text: `${this.name} reached level 20.` });
      }
    }
    this.statsDirty = true;
  }
  addFx(bit, ms) { this.fxUntil.set(bit, Math.max(this.fxUntil.get(bit) ?? 0, this.game.now + ms)); this.fx |= bit; }

  // -------------------------------------------------------------- moving ---
  enter(world, x, y) {
    if (this.trade) this.game.social.cancel(this);
    if (this.world) this.world.removeEnt(this);
    this.gone = false; this.x = x; this.y = y; this.known.clear(); this.hitBy = new Set(); this.hits.length = 0;
    this.sentAt = 0; this.sentSelf = -1; this.bag = null; this.bagRev = 0; this.quest = undefined; this.bossId = 0; this.lastShot = 0; this.guard = null;
    this.viewT = this.game.now; this.busyUntil = this.game.now + 1500; this.missed = false; this.credit = 1; this.safeUntil = this.game.now + PLAYER_GRACE_MS;
    world.addEnt(this); world.players.set(this.id, this);
    this.send({ t: 'world', kind: world.kind, seed: world.seed, name: world.name, sum: world.map.sum, you: this.id, x, y, now: this.game.now,
      beacons: world.beaconOn, score: world.pct ?? 0, closing: world.closing, safe: world.safe });
    this.sendStats(); this.sendInv(); if (world.safe && !this.ai) { record(this); me(this); }
  }
  correct() { this.send({ t: 'pos', x: this.x, y: this.y }); }

  /** The browser reports where it is and which moment of the world it is showing. */
  input(m) {
    if (this.gone) return;
    const now = this.game.now, w = this.world;
    const t1 = clamp(m.viewT, Math.max(this.viewT, now - MAX_REWIND_MS), now), dt = t1 - this.viewT;
    if (dt <= 0) return;
    const x0 = this.x, y0 = this.y, t0 = this.viewT;
    // Allowed distance builds up with time, so bursts after a network hiccup are fine but speed hacks are not.
    const road = TILES[tileAt(w.map, x0, y0)].speed ?? 1, road2 = TILES[tileAt(w.map, m.x, m.y)].speed ?? 1;
    this.credit = Math.min(now < this.dashAt + 700 ? 4 + DASH.tiles * DASH.max : 4, this.credit + moveSpeed(this.max[4], this.fx & ~FX.SLOWED) * Math.max(road, road2, 1) * dt / 1000 * 1.1 + 0.02);
    const d = Math.sqrt(dist2(m.x, m.y, x0, y0));
    if (d > 0) {
      if (d <= this.credit && canStand(w.map, m.x, m.y)) { this.x = m.x; this.y = m.y; this.credit -= d; w.place(this); }
      else this.correct();
    }
    this.viewT = t1;
    w.hitTest(this, t0, t1, x0, y0);
    if (this.gone || w.safe) return;
    const weapon = ITEMS[this.equip[0]], bear = this.fx & FX.BEAST && this.beast;
    let shot = bear ? { ...CLAWS, ...this.beast } : weapon?.shot; if (shot && this.fx & FX.INSPIRED) shot = { ...shot, life: shot.life * INSPIRED_REACH };
    for (const s of m.shots) {
      if (!shot || this.fx & FX.STUNNED) break;
      const gap = 1000 / attackRate(this.max[5], this.fx) * 0.9 - 10;
      if (s.t < this.lastShot + gap || s.t > t1 || s.t < t0 - 150) continue;
      this.lastShot = s.t;
      const f = clamp((s.t - t0) / dt, 0, 1), angle = unpackAngle(s.angle);
      w.addPlayerShots(this, shot, x0 + (this.x - x0) * f, y0 + (this.y - y0) * f, angle, s.t, damageMult(this.max[2], this.fx));
      this.fireByte = Math.min(254, s.angle >> 8); this.firingUntil = now + 1100 / attackRate(this.max[5], this.fx) + 100;
    }
  }

  step(now) {
    // A silent browser cannot dodge by going quiet: its view is dragged along behind the server.
    if (now - this.viewT > MAX_REWIND_MS) { const t0 = this.viewT; this.viewT = now - MAX_REWIND_MS; this.world.hitTest(this, t0, this.viewT, this.x, this.y); if (this.gone) return; }
    if (this.guard && now >= this.guard.until) this.release();
    if (this.fxUntil.size) for (const [bit, until] of this.fxUntil) if (now >= until) { this.fxUntil.delete(bit); this.fx &= ~bit; }
    const dt = SIM_MS / 1000, slow = this.fx & FX.COMBAT ? 0.5 : 1;
    if (!(this.fx & FX.SICK)) this.hp = Math.min(this.max[0], this.hp + (hpRegen(this.max[6]) * slow + (this.fx & FX.HEALING ? 20 : 0) + (this.world.safe ? 60 : 0)) * dt);
    if (this.fx & FX.QUIET) this.mp = 0; else this.mp = Math.min(this.max[1], this.mp + (mpRegen(this.max[7]) * slow + (this.world.safe ? 60 : 0)) * dt);
    this.hpByte = Math.max(1, Math.round(this.hp / this.max[0] * 255));
    this.jsonBudget = Math.min(40, this.jsonBudget + 1);
    if (this.world.steps % 4 === this.id % 4) this.watchGround();
    if (this.world.steps % 10 === this.id % 10) this.watchQuest();
    if (this.petByte) petStep(this, now);
    if (this.statsDirty && this.world.steps % 5 === 0) { this.statsDirty = false; this.sendStats(); }
    if (this.hitBy.size > 4000) this.hitBy.clear();
    if (now - this.savedAt > 30000) this.save();
  }
  watchGround() {
    let best = 1.2, bag = null;
    for (const b of this.world.bags.values()) {
      if (b.owner && b.owner !== this.account.id) continue;
      const d = dist2(b.x, b.y, this.x, this.y); if (d < best) { best = d; bag = b; }
    }
    if (bag !== this.bag || (bag && bag.rev !== this.bagRev)) { this.bag = bag; this.bagRev = bag?.rev ?? 0; this.send({ t: 'bag', items: bag?.items ?? null }); }
  }
  /** Point the player at the most rewarding fight they can handle, and show nearby boss health. */
  watchQuest() {
    const w = this.world; let quest = null, qs = -1e9, boss = null, bd = 16 * 16;
    for (const e of w.enemies.values()) {
      if (!e.def.role) continue;
      const d = dist2(e.x, e.y, this.x, this.y);
      if (d < bd) { bd = d; boss = e; }
      if (e.def.lvl > this.level + 3 && w.kind === 'realm') continue;
      const s = e.def.lvl * 40 - Math.sqrt(d) - (e.fx & FX.INVULN ? 500 : 0);
      if (s > qs) { qs = s; quest = e; }
    }
    const key = quest ? `${quest.id},${Math.round(quest.x)},${Math.round(quest.y)}` : '';
    if (key !== this.quest) { this.quest = key; this.send({ t: 'quest', q: quest && { id: quest.id, x: quest.x, y: quest.y, name: quest.def.name, type: quest.type } }); }
    if (boss || this.bossId) { this.bossId = boss?.id ?? 0; const s = boss ? `${boss.id},${Math.ceil(boss.hp)},${boss.fx & FX.INVULN}` : ''; if (s !== this.bossSent) { this.bossSent = s; this.send({ t: 'boss', b: boss && { name: boss.def.name, hp: Math.ceil(boss.hp), max: Math.round(boss.maxHp), shield: !!(boss.fx & FX.INVULN) } }); } }
  }

  // -------------------------------------------------------------- damage ---
  /** Was this moment inside a dash? */
  dodging(t) { return t >= this.dodgeAt && t <= this.dodgeAt + DASH.safe; }
  hurt(a, by) {
    const now = this.game.now;
    if (this.gone || now < this.safeUntil || this.world.safe) return;
    if (this.guard) { this.blocked++; return; }
    const def = this.max[3], amt = Math.round(damageTaken(a.dmg, def, a.pierce, this.fx));
    if (amt > combatTrigger(def)) this.addFx(FX.COMBAT, combatMs(this.max[6]));
    if (a.fx) this.addFx(a.fx, a.fxMs);
    this.hp -= amt; this.hits.push(this.id, amt);
    if (this.hp <= 0) this.die(by);
  }
  heal(n) { if (this.fx & FX.SICK) return; const got = Math.min(n, this.max[0] - this.hp); this.hp += got; this.hits.push(this.id, -Math.round(got)); }
  die(by) {
    this.dead = true;
    if (this.trade) this.game.social.cancel(this);
    const own = this.fame(), extra = legacy(this).map(([why, pct]) => [why, Math.floor(own * pct / 100)]).filter(([, n]) => n), fame = own + extra.reduce((n, x) => n + x[1], 0), w = this.world;
    record(this);
    if (!this.ai) { this.game.store.bury(this.account, this.charId, by, fame); this.game.social.bank(this, fame); }
    w.vfx(VFX.DEATH, this.x, this.y, 1.5);
    w.removeEnt(this);
    w.broadcast({ t: 'chat', kind: 'info', text: `${this.name} died at level ${this.level}, killed by ${by}.` });
    if (!w.safe && Math.random() < 0.5) w.after(1600, () => w.god('death', { n: this.name }));
    this.send({ t: 'death', by, level: this.level, fame, own, extra, total: this.account.fame, cls: this.cls, equip: this.equip });
    if (this.ai) this.ai.died(by); else { this.sendSeal(); this.game.release(this); }
  }

  // ------------------------------------------------------------- actions ---
  /** End a duelist's guard: everything blocked comes back as a burst. */
  release() {
    const { min, max, wis } = this.guard, more = 1 + 0.3 * Math.min(8, this.blocked); this.guard = null;
    if (this.gone || this.world.safe) return;
    this.world.addPlayerShots(this, { ...SPELL_SHOT, min, max }, this.x, this.y, 0, this.game.now, wis * more);
    this.world.newVolleys.push({ a: { id: SKILL_VOLLEY }, x: this.x, y: this.y, pa: 0, t: this.game.now });
  }
  /** Allow one burst of extra distance. The browser does the moving; input() still checks it. */
  dash(t) {
    const now = this.game.now;
    const have = Math.min(DASH.max, this.dashes + (now - this.dashAt) / DASH.wait);
    if (have < 0.85 || this.fx & (FX.PARALYZED | FX.STASIS)) return false;   // a little under 1, to allow for uneven networks
    this.dashes = have - 1; this.dashAt = now; this.credit += DASH.tiles;
    // Timed on the browser's clock, like every hit, so a slow connection does not shorten the protection.
    this.dodgeAt = Number.isFinite(t) ? clamp(t, now - MAX_REWIND_MS, now) : this.viewT; return true;
  }
  ability(x, y) {
    const it = ITEMS[this.equip[1]], now = this.game.now, w = this.world;
    if (!it || w.safe || now < this.nextAbility || !Number.isFinite(x) || !Number.isFinite(y)) return;
    if (this.fx & FX.QUIET || this.mp < it.mp) return;
    this.mp -= it.mp; this.nextAbility = now + 500;
    const wis = Math.max(1, 1 + (this.max[7] - 50) / 50);
    if (it.skill) {
      const ang = Math.atan2(y - this.y, x - this.x); SKILL[it.kind](w, this, it, x, y, ang, now, wis);
    } else if (it.spell) {
      const d = Math.sqrt(dist2(x, y, this.x, this.y)), f = d > 10 ? 10 / d : 1;
      x = this.x + (x - this.x) * f; y = this.y + (y - this.y) * f;
      const shot = { ...SPELL_SHOT, min: it.spell.min, max: it.spell.max };
      w.addPlayerShots(this, shot, x, y, 0, now, wis);
      w.newVolleys.push({ a: { id: SKILL_VOLLEY }, x, y, pa: 0, t: now });
    } else if (it.heal) {
      for (const p of w.playersNear(this.x, this.y, it.radius)) p.heal(it.heal * wis);
      w.vfx(VFX.HEAL, this.x, this.y, it.radius);
    } else if (it.sentry) {
      w.spawnDevice(DEVICE.SENTRY, this, this.x, this.y, it.sentry.ms, { ...it.sentry, mult: wis });
    } else if (it.cloud) {
      const d = Math.sqrt(dist2(x, y, this.x, this.y)), f = d > 9 ? 9 / d : 1;
      w.spawnDevice(DEVICE.CLOUD, this, this.x + (x - this.x) * f, this.y + (y - this.y) * f, it.cloud.ms, { radius: it.cloud.radius, dmg: it.cloud.dmg * wis, hpByte: Math.round(it.cloud.radius * 40) });
    } else if (it.guard) {
      this.guard = { ...it.guard, wis, until: now + it.guard.ms }; this.blocked = 0; this.addFx(FX.INVULN, it.guard.ms);
      w.vfx(VFX.GUARD, this.x, this.y, 1.2);
    } else if (it.buffMs) {
      for (const p of w.playersNear(this.x, this.y, it.radius)) { p.addFx(FX.SWIFT, it.buffMs); p.addFx(FX.FRENZY, it.buffMs); }
      w.vfx(VFX.BUFF, this.x, this.y, it.radius);
    }
  }
  drink(id) {
    const it = ITEMS[id];
    if (it?.kind !== 'potion') return false;
    if (it.heal) { if (this.hp >= this.max[0] || this.fx & FX.SICK) return false; this.heal(it.heal); return true; }
    if (it.mana) { if (this.mp >= this.max[1] || this.fx & FX.QUIET) return false; this.mp = Math.min(this.max[1], this.mp + it.mana); return true; }
    if (this.base[it.stat] >= CLASSES[this.cls].cap[it.stat]) { this.send({ t: 'chat', kind: 'info', text: 'That stat is already at its limit for this level. Keep the potion.' }); return false; }
    this.pots[it.stat] += it.amount; this.refresh(); this.sendStats(); return true;
  }
  quick(which) {
    const key = which === 'mp' ? 'mpPots' : 'hpPots';
    if (this[key] > 0 && this.drink(which === 'mp' ? MP_POT : HP_POT)) { this[key]--; this.sendInv(); }
  }
  box(ref) {
    if (typeof ref !== 'string') return null;
    const k = ref[0], i = Number(ref.slice(1));
    const list = { e: this.equip, i: this.inv, b: this.bag && !this.bag.gone ? this.bag.items : null, v: this.nearVault() ? this.account.vault : null }[k];
    return list && Number.isInteger(i) && i >= 0 && i < list.length ? { k, i, list } : null;
  }
  nearVault() { const v = this.world.map.vault; return v && dist2(v.x, v.y, this.x, this.y) < 9; }
  swap(from, to) {
    const a = this.box(from); if (!a || a.list[a.i] === null) return;
    const id = a.list[a.i];
    // Health and magic potions from a bag go to the quick slots first.
    const quick = id === HP_POT ? 'hpPots' : id === MP_POT ? 'mpPots' : null;
    if (a.k === 'b' && quick && this[quick] < MAX_POTS) { a.list[a.i] = null; this[quick]++; return this.moved(a); }
    if (to === undefined) {
      let i = this.inv.indexOf(null);
      if (a.k === 'i') { const s = ITEMS[id].slot; if (s === undefined || !canEquip(CLASSES[this.cls], ITEMS[id], s)) return; to = `e${s}`; } else if (i >= 0) to = `i${i}`;
      else return this.send({ t: 'chat', kind: 'info', text: 'Your inventory is full.' });
    }
    const b = this.box(to); if (!b || (a.list === b.list && a.i === b.i)) return;
    const other = b.list[b.i], cls = CLASSES[this.cls];
    if (b.k === 'e' && !canEquip(cls, ITEMS[id], b.i)) return;
    if (a.k === 'e' && other !== null && !canEquip(cls, ITEMS[other], a.i)) return;
    a.list[a.i] = other; b.list[b.i] = id;
    this.moved(a, b);
  }
  moved(...boxes) {
    if (this.trade) this.game.social.cancel(this, 'The trade was called off because an item moved.');
    for (const x of boxes) if (x.k === 'b') this.bag.rev++;
    if (boxes.some((x) => x.k === 'e')) { this.refresh(); this.sendStats(); }
    this.sendInv(); this.save();
  }
  use(ref) {
    const a = this.box(ref); if (!a || a.k === 'v' || a.k === 'e') return;
    const it = ITEMS[a.list[a.i]]; if (!it) return;
    if (it.kind === 'egg' && a.k === 'i') return hatch(this, a);
    if (it.kind === 'key' && a.k === 'i') { if (this.game.unlock(this, it.opens)) { a.list[a.i] = null; this.moved(a); } return; }
    if (it.kind !== 'potion') return this.swap(ref);
    if (this.drink(it.id)) { a.list[a.i] = null; this.moved(a); }
  }
  drop(ref) {
    const a = this.box(ref); if (!a || (a.k !== 'i' && a.k !== 'e') || a.list[a.i] === null) return;
    const id = a.list[a.i];
    if (this.world.safe) return this.send({ t: 'chat', kind: 'info', text: 'You cannot drop items at the Hearth.' });
    a.list[a.i] = null;
    const rare = !ITEMS[id].tier && ITEMS[id].kind !== 'potion' && ITEMS[id].tier !== 0;
    this.world.spawnBag([id], this.x, this.y, rare ? BAG.RELIC : BAG.PLAIN, rare ? this.account.id : null);
    this.moved(a);
  }
  travel(i) {
    const w = this.world, b = w.map.beacons[i], now = this.game.now;
    if (!b || !w.beaconOn[i] || w.closing) return;
    if (now < this.tpAt) return this.send({ t: 'chat', kind: 'info', text: `You can travel again in ${Math.ceil((this.tpAt - now) / 1000)} seconds.` });
    this.tpAt = now + 10000;
    w.vfx(VFX.TELEPORT, this.x, this.y, 1);
    this.x = b.x + (Math.random() - 0.5) * 2; this.y = b.y + 1.5; w.place(this); this.safeUntil = now + PLAYER_GRACE_MS; this.credit = 1;
    w.vfx(VFX.TELEPORT, this.x, this.y, 1);
    this.correct();
  }
  chat(text, all, guild) {
    const now = this.game.now;
    if (typeof text !== 'string' || now < this.chatAt) return;
    text = text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '').trim().slice(0, 140);
    if (!text) return;
    this.chatAt = now + 700;
    if (guild) { const x = this.game.social.mine(this); return x ? this.game.social.say(x.g, text, this) : this.send({ t: 'chat', kind: 'info', text: 'You are not in a guild. Press G to found one.' }); }
    const msg = { t: 'chat', kind: 'player', from: this.name, id: this.id, text, ai: this.ai ? 1 : undefined, all: all ? 1 : undefined };
    if (all) this.game.broadcast(msg); else this.world.broadcast(msg);
    if (!this.ai) this.game.crowd?.hear(this, text, all);
  }
}
