// AI players. Each one is an ordinary Player driven by code instead of a browser: same
// movement checks, same cooldowns, same loot, same permanent death. They only exist while
// a person is connected, so an empty server does no work for them.
import { Player, newCharacter } from './player.js';
import { ITEMS, HP_POT, MP_POT, SHORT_KINDS, byKind, canEquip } from '../shared/items.js';
import { CLASSES, CLASS_KEYS, attackRate, moveSpeed } from '../shared/stats.js';
import { KIND, FX, DASH, MAX_POTS } from '../shared/constants.js';
import { BIOMES, DUNGEONS, ROADS } from '../shared/enemies.js';
import { blank } from './store.js';
import { TILES, canStand, slide, tileAt } from '../shared/tiles.js';
import { packAngle } from '../shared/protocol.js';
import { clamp, dist2 } from '../shared/util.js';
import { BANTER, FIELD, FIELD_BANTER, IDLE, SHOUTS, line, pick, reply, styled } from './talk.js';

const THINK = 200;   // ms between decisions; the browser smooths the movement
// role: social (stays in the Hearth), hunter, helper, loner, delver, champion
// skill: how well they dodge and aim. nerve: how low their health gets before they leave.
const PEOPLE = [
  { name: 'Marrow', cls: 'priest', role: 'helper', voice: 'formal', skill: 0.8, nerve: 0.7, chatty: 0.6, level: 14, bio: 'I patch people up. It is steady work.' },
  { name: 'Tansy', cls: 'witch', role: 'social', voice: 'cheery', skill: 0.4, nerve: 0.3, chatty: 1, level: 6, bio: 'I mostly come for the company.' },
  { name: 'Grud', cls: 'warrior', role: 'champion', voice: 'gruff', skill: 0.7, nerve: 0.95, chatty: 0.3, level: 20, bio: 'I hit things.' },
  { name: 'Pip', cls: 'wizard', role: 'hunter', voice: 'nervous', skill: 0.3, nerve: 0.2, chatty: 0.6, level: 2, bio: 'I am new. Please do not leave me with the crabs.' },
  { name: 'Osric', cls: 'bard', role: 'social', voice: 'dramatic', skill: 0.6, nerve: 0.5, chatty: 1, level: 11, bio: 'Songs will be sung. I am writing them.' },
  { name: 'Wren', cls: 'tinker', role: 'loner', voice: 'dry', skill: 0.9, nerve: 0.6, chatty: 0.15, level: 17, bio: 'I work alone. The sentry does not count.' },
  { name: 'Dax', cls: 'warrior', role: 'delver', voice: 'casual', skill: 0.6, nerve: 0.8, chatty: 0.5, level: 9, bio: 'dungeons are the whole point imo' },
  { name: 'Sable', cls: 'rogue', role: 'hunter', voice: 'dry', skill: 0.7, nerve: 0.6, chatty: 0.35, level: 15, bio: 'I collect rare things and grudges.' },
  { name: 'Bramble', cls: 'paladin', role: 'social', voice: 'gruff', skill: 0.5, nerve: 0.4, chatty: 0.8, level: 20, bio: 'Retired. Do not ask from what.' },
  { name: 'Juno', cls: 'tinker', role: 'helper', voice: 'cheery', skill: 0.6, nerve: 0.6, chatty: 0.8, level: 7, bio: 'I like it when everybody gets home!' },
  { name: 'Corvin', cls: 'stormcaller', role: 'loner', voice: 'formal', skill: 0.8, nerve: 0.5, chatty: 0.15, level: 20, bio: 'I prefer the far north, where it is quiet and lethal.' },
  { name: 'Mox', cls: 'ninja', role: 'champion', voice: 'casual', skill: 0.5, nerve: 1, chatty: 0.6, level: 5, bio: 'never ran from a fight. died in most of them' },
  { name: 'Ives', cls: 'necromancer', role: 'social', voice: 'dry', skill: 0.6, nerve: 0.5, chatty: 0.9, level: 18, bio: 'I give advice. Nobody takes it, which is safer for them.' },
  { name: 'Fenna', cls: 'ronin', role: 'delver', voice: 'dramatic', skill: 0.8, nerve: 0.7, chatty: 0.5, level: 20, bio: 'Every door is a dare!' },
  { name: 'Tolly', cls: 'priest', role: 'helper', voice: 'nervous', skill: 0.4, nerve: 0.4, chatty: 0.6, level: 3, bio: 'I heal when i panic. it works out' },
  { name: 'Brix', cls: 'knight', role: 'hunter', voice: 'cheery', skill: 0.6, nerve: 0.7, chatty: 0.5, level: 12, bio: 'Big sword, bigger lunch.' },
  { name: 'Lumen', cls: 'tinker', role: 'social', voice: 'formal', skill: 0.5, nerve: 0.5, chatty: 0.8, level: 13, bio: 'I maintain the torches. Nobody asked me to.' },
  { name: 'Hob', cls: 'trapper', role: 'loner', voice: 'gruff', skill: 0.6, nerve: 0.8, chatty: 0.1, level: 8, bio: 'Leave me to it.' },
];
const tierOf = (it) => (it ? (it.tier === undefined ? 5.5 : SHORT_KINDS.includes(it.kind) ? it.tier * 2 : it.tier) : -1);
/** Regions that suit a level, hardest first; each player has their own favorite among them. */
const homeOf = (level, taste) => { const fit = BIOMES.map((b, i) => [b, i]).filter(([b]) => !b.hard && b.lvl <= level && b.lvl > (level >= 20 ? 17 : level - 6)); return fit.length ? fit[taste % fit.length][1] : 0; };
/** The next beacon on the way from one region to another, along the roads. */
function nextStop(from, to) {
  const prev = new Map([[to, -1]]), todo = [to];
  while (todo.length) { const k = todo.shift(); if (k === from) return prev.get(k); for (const [a, b] of ROADS) { const o = a === k ? b : b === k ? a : -1; if (o >= 0 && !prev.has(o)) { prev.set(o, k); todo.push(o); } } }
  return -1;
}

class Mind {
  constructor(crowd, persona) { Object.assign(this, { crowd, game: crowd.game, persona, p: null, char: null, backAt: 0, sayAt: 0, side: 1, sideAt: 0, stuck: 0, path: [], heard: null, leader: null, leaderUntil: 0 }); }
  fresh(level) {
    const c = newCharacter(this.persona.cls), cls = CLASSES[this.persona.cls], t = Math.min(4, level / 4.5 | 0);
    c.level = level; c.equip = [byKind(cls.weapon, t), byKind(cls.ability, t >> 1), byKind(cls.armor, t), level > 8 ? byKind('ring', t >> 1) : null];
    c.id = 1; c.cls = this.persona.cls; return c;
  }
  arrive(level) {
    this.char ??= this.fresh(level ?? this.persona.level);
    const p = this.p = new Player(this.game, null, blank(`ai:${this.persona.name}`, this.persona.name), this.char);
    p.ai = this; this.nextAt = this.game.now + Math.random() * THINK; this.restUntil = this.game.now + 4000 + Math.random() * 30000; this.lastLevel = p.level; this.path = []; this.plan = null;
    this.game.toHearth(p);
  }
  leave() { if (!this.p) return; this.char = { ...this.char, ...this.p.data() }; this.p.world?.removeEnt(this.p); this.p = null; }
  died() {
    // The same rule as for everyone: this character is gone. They come back later at level 1.
    this.p = null; this.char = null; this.backAt = this.game.now + 15000 + Math.random() * 45000; this.reborn = true;
  }

  say(text, all = false, wait = 0) {
    const at = this.game.now + wait; if (!text) return;
    this.crowd.later(at, () => { if (this.p && !this.p.gone) { this.p.chatAt = 0; this.p.chat(text, all); } });
  }
  shout(kind, vars = {}, chance = 0.5) {
    if (this.game.now < this.sayAt || Math.random() > chance * 1.4 * this.persona.chatty || !this.crowd.heardBy(this.p.world)) return;
    this.sayAt = this.game.now + 14000;
    this.say(styled(this.p, pick(SHOUTS[kind]).replace(/\{(\w)\}/g, (_, k) => vars[k] ?? '')), false, 300 + Math.random() * 900);
  }

  // ------------------------------------------------------------ thinking ---
  think(now) {
    const p = this.p, w = p.world; if (!w || p.gone) return;
    if (p.level > this.lastLevel) { this.lastLevel = p.level; this.shout('level', { l: p.level }, 0.8); }
    if (this.where !== w) { this.where = w; this.path = []; this.plan = null; this.stuck = 0; this.room = 0; }
    if (w.safe) return this.atHome(now, p, w);

    const hurt = p.hp / p.max[0], foes = [], shots = this.threats(now, p, w);
    for (const e of w.near(p.x, p.y, 13)) if (e.kind === KIND.ENEMY) { const d = Math.sqrt(dist2(e.x, e.y, p.x, p.y)); if (d < 13) foes.push([d, e]); }
    foes.sort((a, b) => a[0] - b[0]);
    // Look after yourself first: potions, then the way home.
    if (hurt < 0.55 && p.hpPots) p.quick('hp');
    if (p.mp < p.max[1] * 0.25 && p.mpPots) p.quick('mp');
    if (hurt < 0.42 - this.persona.nerve * 0.24 && (foes.length || shots.length)) { this.shout('home', {}, 0.7); this.restUntil = now + 12000 + Math.random() * 15000; return this.game.toHearth(p); }

    const cls = CLASSES[p.cls], weapon = ITEMS[p.equip[0]].shot, range = weapon.speed * weapon.life / 1000;
    let goal = null, keep = 0.6;
    const foe = foes.find(([, e]) => !(e.fx & FX.INVULN) && (e.def.lvl <= p.level + 5 || w.kind !== 'realm')) ?? null;
    const leader = this.pickLeader(now, p, w);

    if (p.bag) this.loot(p, leader);
    const bag = !foes.length || foes[0][0] > 5 ? this.findBag(p, w) : null;
    if (bag) { goal = bag; keep = 0.2; }
    else if (leader && dist2(leader.x, leader.y, p.x, p.y) > 25) { goal = leader; keep = 2.5; }
    else if (foe && (foe[0] < 11 || foe[1].def.role)) {
      // Fight at the edge of your own range, circling.
      const [d, e] = foe, want = Math.max(1.2, range * (['sword', 'rapier', 'katana'].includes(cls.weapon) ? 0.6 : 0.78));
      if (now > this.sideAt) { this.side = Math.random() < 0.5 ? 1 : -1; this.sideAt = now + 1200 + Math.random() * 2500; }
      const ux = (e.x - p.x) / (d || 1), uy = (e.y - p.y) / (d || 1), pull = clamp(d - want, -1.5, 1.5);
      goal = { x: p.x + ux * pull * 2 - uy * this.side * 1.4, y: p.y + uy * pull * 2 + ux * this.side * 1.4 }; keep = 0.1;
      if (hurt < 0.35) { this.shout('low', {}, 0.3); goal = { x: p.x - ux * 4, y: p.y - uy * 4 }; }
    } else goal = this.wander(now, p, w);
    if (this.useSkill(now, p, w, foe, hurt, shots)) this.skillAt = now + 1500 + Math.random() * 3000;
    if (w.gone || p.world !== w) return;
    this.move(now, p, w, goal, keep, shots, foe && foe[0] < range + 1 ? foe : null, weapon);
  }

  atHome(now, p, w) {
    const social = this.persona.role === 'social', leader = this.leader && now < this.leaderUntil ? this.leader : null;
    if (leader && !leader.gone && leader.world && leader.world !== w) this.restUntil = 0;
    if ((social && !leader) || now < this.restUntil || p.hp < p.max[0] * 0.95) {
      // Mill about: pick a spot near someone, stand there a while, pick another.
      if (!this.spot || now > this.spotAt) {
        const others = [...w.players.values()].filter((o) => o !== p), o = Math.random() < 0.6 && others.length ? pick(others) : null, a = Math.random() * 6.28;
        this.spot = o ? { x: clamp(o.x + Math.cos(a) * 1.8, 9, 39), y: clamp(o.y + Math.sin(a) * 1.4, 10, 39) } : { x: 18 + Math.random() * 12, y: 13 + Math.random() * 22 };
        this.spotAt = now + 7000 + Math.random() * 22000;
      }
      return this.move(now, p, w, this.spot, 0.5, [], null, null, 0.55);
    }
    let target = leader && leader.world !== w && leader.world?.kind === 'realm' ? leader.world : null;
    const doors = [...w.portals.values()].filter((o) => o.key === 'realm' && !o.target.closing && o.target.players.size < 80);
    if (!doors.length) return;
    // Prefer the realm where people are.
    const door = doors.find((o) => o.target === target) ?? doors.sort((a, b) => this.crowd.people(b.target) - this.crowd.people(a.target))[0];
    if (dist2(door.x, door.y, p.x, p.y) < 3) { p.portalAt = 0; this.game.enterPortal(p, door.id); return; }
    this.move(now, p, w, { x: door.x, y: door.y + 0.8 }, 0.3, [], null, null);
  }

  /** Who to stick with: someone who asked, or for helpers whoever nearby could use a hand. */
  pickLeader(now, p, w) {
    if (this.leader && now < this.leaderUntil && !this.leader.gone && this.leader.world === w) {
      if (w.kind === 'realm' && dist2(this.leader.x, this.leader.y, p.x, p.y) > 60 * 60) this.catchUp(p, w, this.leader);
      return this.leader;
    }
    if (this.persona.role !== 'helper') return null;
    if (now > (this.lookAt ?? 0)) {
      this.lookAt = now + 6000; this.ward = null; let best = 1e9;
      for (const o of w.players.values()) {
        if (o === p || o.ai?.persona.role === 'helper') continue;
        const s = Math.sqrt(dist2(o.x, o.y, p.x, p.y)) + (o.ai ? 60 : 0) + o.level + (o.hp / o.max[0]) * 20;
        if (s < best && s < 190) { best = s; this.ward = o; }
      }
      if (this.ward && !this.ward.ai && dist2(this.ward.x, this.ward.y, p.x, p.y) > 60 * 60) this.catchUp(p, w, this.ward);
    }
    return this.ward && !this.ward.gone && this.ward.world === w ? this.ward : null;
  }
  /** Use a lit beacon when it gets you much closer, like anyone would. */
  catchUp(p, w, to) {
    let best = -1, bd = Math.sqrt(dist2(p.x, p.y, to.x, to.y)) - 30;
    w.map.beacons.forEach((b, i) => { const d = Math.sqrt(dist2(b.x, b.y, to.x, to.y)); if (w.beaconOn[i] && d < bd) { bd = d; best = i; } });
    if (best >= 0 && this.game.now >= p.tpAt) { p.travel(best); this.path = []; }
  }

  // Where to go when nothing is happening.
  wander(now, p, w) {
    if (this.path.length) { const [x, y] = this.path[0]; if (dist2(x, y, p.x, p.y) < 2.2) this.path.shift(); else return { x, y }; if (this.path.length) return { x: this.path[0][0], y: this.path[0][1] }; }
    if (w.kind === 'realm') {
      const portal = [...w.portals.values()].find((o) => DUNGEONS[o.key] && dist2(o.x, o.y, p.x, p.y) < 250);
      if (portal && ['delver', 'champion'].includes(this.persona.role) && p.level + 5 >= DUNGEONS[portal.key].lvl) {
        if (dist2(portal.x, portal.y, p.x, p.y) < 3) { this.shout('portal', { d: portal.name }, 1); p.portalAt = 0; this.game.enterPortal(p, portal.id); return null; }
        return portal;
      }
      const m = w.map, k = homeOf(p.level, this.persona.name.charCodeAt(1)), home = m.beacons[k], away = Math.sqrt(dist2(home.x, home.y, p.x, p.y));
      if (away > 75) {
        if (w.beaconOn[k] && now >= p.tpAt) { p.travel(k); return null; }
        // Follow the road network one beacon at a time.
        let from = 0, bd = 1e9; m.beacons.forEach((b, i) => { const d = dist2(b.x, b.y, p.x, p.y); if (d < bd) { bd = d; from = i; } });
        const next = from === k ? -1 : nextStop(from, k);
        const road = next < 0 ? null : m.roads.find((r) => (r.a === from && r.b === next) || (r.a === next && r.b === from));
        if (road) {
          const pts = road.a === from ? road.points : [...road.points].reverse(); let i0 = 0, b0 = 1e9;
          pts.forEach(([x, y], i) => { const d = dist2(x, y, p.x, p.y); if (d < b0) { b0 = d; i0 = i; } });
          this.path = pts.slice(i0 + 1); return this.path.length ? { x: this.path[0][0], y: this.path[0][1] } : home;
        }
        return home;
      }
      if (!w.beaconOn[k] && k && away > 12) { this.shout('guard', {}, 0.3); return home; }
      if (!this.plan || now > this.planAt) { const a = Math.random() * 6.28, r = 12 + Math.random() * 45; this.plan = { x: home.x + Math.cos(a) * r, y: home.y + Math.sin(a) * r }; this.planAt = now + 9000 + Math.random() * 9000; }
      if (dist2(this.plan.x, this.plan.y, p.x, p.y) < 4) this.plan = null;
      return this.plan;
    }
    // Dungeons and the castle: room by room, then out through the exit.
    const exit = [...w.portals.values()].find((o) => o.exit);
    if (exit) { if (dist2(exit.x, exit.y, p.x, p.y) < 3) { p.portalAt = 0; this.game.enterPortal(p, exit.id); return null; } return exit; }
    if (w.kind === 'castle') { const { wards, boss } = w.map; this.path = [[32, 95], [32, 74], ...(w.wards ? wards.map((q) => [q.x, q.y + 4]) : []), [32, 66], [boss.x, boss.y + 8]].filter(([, y]) => y < p.y + 1); return this.path.length ? null : { x: boss.x, y: boss.y + 6 }; }
    const rooms = w.map.rooms; if (this.room >= rooms.length - 1) return { x: rooms.at(-1).x + 0.5, y: rooms.at(-1).y + 0.5 };
    const b = rooms[++this.room], a = rooms[this.room - 1]; this.path = [[a.x + 0.5, a.y + 0.5], [b.x + 0.5, a.y + 0.5], [b.x + 0.5, b.y + 0.5]]; return null;
  }

  // -------------------------------------------------------------- skills ---
  useSkill(now, p, w, foe, hurt, shots) {
    if (now < (this.skillAt ?? 0) || p.fx & FX.QUIET) return false;
    const it = ITEMS[p.equip[1]]; if (!it || p.mp < it.mp) return false;
    if (it.heal && (it.radius || !it.skill)) { if (!w.playersNear(p.x, p.y, it.radius).some((o) => o.hp < o.max[0] * 0.7)) return false; }
    else if (it.guard) { if (shots.length < 2 && hurt > 0.5) return false; }
    else if (!foe || foe[0] > 10 || p.mp < p.max[1] * 0.45) return false;
    if ((it.kind === 'sheath' || it.kind === 'prism') && (shots.length || w.kind !== 'realm')) return false;
    p.ability(foe?.[1].x ?? p.x, foe?.[1].y ?? p.y); return true;
  }
  findBag(p, w) {
    let best = 14 * 14, bag = null;
    for (const b of w.bags.values()) { if ((b.owner && b.owner !== p.account.id) || this.seen?.has(b.id)) continue; const d = dist2(b.x, b.y, p.x, p.y); if (d < best) { best = d; bag = b; } }
    return bag;
  }
  loot(p, leader) {
    const bag = p.bag, cls = CLASSES[p.cls]; if (!bag || bag.gone || this.seen?.has(bag.id)) return;
    if (!bag.owner && !bag.fromAi && this.persona.role === 'helper') { this.markSeen(bag); return; }   // leave shared bags for others
    if (bag.type === 3) this.shout('relic', {}, 1);
    bag.items.forEach((id, i) => {
      if (id === null) return; const it = ITEMS[id];
      if (it.stat !== undefined) { if (p.drink(id)) { bag.items[i] = null; bag.rev++; } return; }
      if (id === HP_POT || id === MP_POT) { const k = id === HP_POT ? 'hpPots' : 'mpPots'; if (p[k] < MAX_POTS) p.swap(`b${i}`); return; }
      if (it.slot !== undefined && canEquip(cls, it, it.slot) && tierOf(it) > tierOf(ITEMS[p.equip[it.slot]])) { p.swap(`b${i}`, `e${it.slot}`); return; }
      // Something for a friend standing close by?
      const friend = leader ?? null, fit = friend && it.slot !== undefined && canEquip(CLASSES[friend.cls], it, it.slot) && tierOf(it) > tierOf(ITEMS[friend.equip[it.slot]]);
      const free = p.inv.indexOf(null); if (fit && free >= 0) { p.swap(`b${i}`, `i${free}`); this.gift = free; }
    });
    if (this.gift !== undefined) { if (leader && dist2(leader.x, leader.y, p.x, p.y) < 16) { p.drop(`i${this.gift}`); this.shout('gift', { n: leader.name }, 2); } else p.inv[this.gift] = null; this.gift = undefined; }
    this.markSeen(bag);
  }
  markSeen(bag) { (this.seen ??= new Set()).add(bag.id); if (this.seen.size > 40) this.seen.delete(this.seen.values().next().value); }

  // ------------------------------------------------------------ movement ---
  /** Enemy shots that will be close in the next half second, as points over time. */
  threats(now, p, w) {
    const out = [];
    for (const v of w.volleys) {
      const a = v.a, dd = dist2(v.x, v.y, p.x, p.y);
      if (a.bomb) { const left = v.t + a.life - now; if (left > 0 && left < 900 && dd < (a.radius + 2) ** 2) out.push([v.x, v.y, v.x, v.y, v.x, v.y, a.radius + 0.4]); continue; }
      if (now > v.t + a.life || dd > (a.speed * (now - v.t + 500) / 1000 + 5) ** 2) continue;
      for (let i = 0; i < a.n && out.length < 50; i++) {
        const age = now - v.t; if (age > v.life[i]) continue;
        const d = a.speed * age / 1000, x = v.x + v.cos[i] * d, y = v.y + v.sin[i] * d;
        if (dist2(x, y, p.x, p.y) > 30) continue;
        const s = a.speed * 0.17; out.push([x + v.cos[i] * s, y + v.sin[i] * s, x + v.cos[i] * s * 2, y + v.sin[i] * s * 2, x + v.cos[i] * s * 3, y + v.sin[i] * s * 3, 0.55 + a.size * 0.35]);
      }
    }
    return out;
  }
  move(now, p, w, goal, keep, shots, foe, weapon, pace = 1) {
    const dt = THINK / 1000, step = moveSpeed(p.max[4], p.fx) * (TILES[tileAt(w.map, p.x, p.y)].speed ?? 1) * dt * pace;
    let gx = 0, gy = 0; if (goal) { gx = goal.x - p.x; gy = goal.y - p.y; const d = Math.hypot(gx, gy); if (d < keep) gx = gy = 0; else { const k = Math.min(1, d / step) / d; gx *= k; gy *= k; } }
    if (now < this.stuck) { const c = Math.cos(this.detour), s = Math.sin(this.detour), x = gx * c - gy * s; gy = gx * s + gy * c; gx = x; }
    let nx = p.x, ny = p.y;
    if (shots.length && Math.random() < 0.35 + this.persona.skill * 0.65) {
      // Try a few steps and take the one that meets the fewest shots while still going the right way.
      let best = 1e9;
      for (let k = 0; k < 9; k++) {
        const a = k * Math.PI / 4, mx = k === 8 ? gx : Math.cos(a), my = k === 8 ? gy : Math.sin(a), [x, y] = slide(w.map, p.x, p.y, mx * step, my * step);
        let cost = Math.hypot(mx - gx, my - gy) * 0.5;
        for (const q of shots) for (let j = 0; j < 3; j++) { const f = (j + 1) / 3, d = dist2(q[j * 2], q[j * 2 + 1], p.x + (x - p.x) * f, p.y + (y - p.y) * f); if (d < q[6] * q[6]) cost += 4; else if (d < 1.6) cost += 0.5; }
        if (cost < best) { best = cost; nx = x; ny = y; }
      }
      // Boxed in: dash out sideways.
      if (best > 6 && this.persona.skill > 0.45 && p.dash()) { const a = Math.random() * 6.28; [nx, ny] = slide(w.map, p.x, p.y, Math.cos(a) * DASH.tiles, Math.sin(a) * DASH.tiles); }
    } else if (gx || gy) [nx, ny] = slide(w.map, p.x, p.y, gx * step, gy * step);
    if ((gx || gy) && Math.hypot(nx - p.x, ny - p.y) < step * 0.25 && now > this.stuck) { this.stuck = now + 700 + Math.random() * 900; this.detour = (Math.random() < 0.5 ? 1 : -1) * (1 + Math.random()); if (Math.random() < 0.2) { this.path.shift(); this.plan = null; } }

    const out = { viewT: now, x: canStand(w.map, nx, ny) ? nx : p.x, y: canStand(w.map, nx, ny) ? ny : p.y, shots: [] };
    if (foe && weapon) {
      const [d, e] = foe, lead = d / weapon.speed, miss = (1 - this.persona.skill) * 0.35, gap = 1000 / attackRate(p.max[5], p.fx);
      const vx = this.aimAt === e ? (e.x - this.ax) / dt : 0, vy = this.aimAt === e ? (e.y - this.ay) / dt : 0; this.aimAt = e; this.ax = e.x; this.ay = e.y;
      for (let t = Math.max(p.viewT + 1, p.lastShot + gap); t <= now; t += gap) out.shots.push({ t, angle: packAngle(Math.atan2(e.y + clamp(vy, -5, 5) * lead - p.y, e.x + clamp(vx, -5, 5) * lead - p.x) + (Math.random() - 0.5) * miss) });
    }
    p.input(out);
  }
}

export class Crowd {
  constructor(game, count) { this.game = game; this.minds = PEOPLE.slice(0, count).map((x) => new Mind(this, x)); this.queue = []; this.banterAt = this.fieldAt = 0; this.on = false; }
  reserved(name) { return PEOPLE.some((x) => x.name.toLowerCase() === name.toLowerCase()); }
  get active() { return this.minds.filter((m) => m.p).length; }
  people(w) { let n = 0; for (const p of w.players.values()) if (!p.ai) n++; return n; }
  heardBy(w) { return this.people(w) > 0; }
  later(at, fn) { this.queue.push({ at, fn }); }

  step(now) {
    const humans = this.game.byAccount.size;
    if (!humans) { if (this.on) { this.on = false; this.queue.length = 0; for (const m of this.minds) m.leave(); } return; }
    if (!this.on) { this.on = true; this.minds.forEach((m, i) => { m.backAt = now + i * 250; }); }
    // Real players take their places as the server fills up.
    const want = Math.max(4, this.minds.length - Math.floor(humans / 6));
    this.minds.forEach((m, i) => {
      if (!m.p) { if (i < want && now >= m.backAt) { m.arrive(m.reborn ? 1 : undefined); if (m.reborn) { m.reborn = false; m.sayAt = 0; m.shout('again', {}, 1.5); } } return; }
      if (i >= want && m.p.world.safe) return m.leave();
      if (now >= m.nextAt) { m.nextAt = Math.max(m.nextAt + THINK, now); try { m.think(now); } catch (err) { console.error(`AI ${m.persona.name} failed`, err); m.nextAt = now + 5000; } }
    });
    if (this.queue.length) { const due = this.queue.filter((q) => now >= q.at); if (due.length) { this.queue = this.queue.filter((q) => now < q.at); for (const q of due) q.fn(); } }
    if (now > this.banterAt) { this.banterAt = now + 10000 + Math.random() * 16000; this.banter(now); }
    if (now > this.fieldAt) { this.fieldAt = now + 30000 + Math.random() * 35000; this.field(now); }
  }
  banter(now) {
    // Only where a person can hear it, and not over the top of a real conversation.
    if (now - (this.humanSpoke ?? -1e9) < 9000) return;
    const w = this.game.hearths.find((h) => this.heardBy(h)); if (!w) return;
    const here = this.minds.filter((m) => m.p?.world === w).sort(() => Math.random() - 0.5); if (!here.length) return;
    if (here.length < 2 || Math.random() < 0.3) return here[0].say(styled(here[0].p, pick(IDLE)));
    this.exchange(BANTER, here);
  }
  /** Now and then the ones out in a realm talk too, if a person is there to read it. */
  field(now) {
    if (now - (this.humanSpoke ?? -1e9) < 9000) return;
    const w = pick(this.game.realms.filter((r) => this.heardBy(r) && !r.closing)); if (!w) return;
    const here = this.minds.filter((m) => m.p?.world === w && m.persona.chatty > 0.2).sort(() => Math.random() - 0.5); if (!here.length) return;
    if (here.length > 1 && Math.random() < 0.45) return this.exchange(FIELD_BANTER, here);
    here[0].say(styled(here[0].p, pick(FIELD).replace('{r}', w.regionOf(here[0].p))));
  }
  exchange(list, here) {
    let i; do { i = Math.floor(Math.random() * list.length); } while (list[i] === this.lastBanter); this.lastBanter = list[i];
    let at = 0; list[i].forEach((text, k) => { const m = here[k % 2]; m.say(styled(m.p, text), false, at); at += 1800 + text.length * 45 + Math.random() * 900; });
  }

  /** A person said something. Whoever was named, was already talking to them, or is nearby may answer. */
  hear(from, text, all) {
    const now = this.game.now, low = text.toLowerCase(); this.humanSpoke = now;
    const able = this.minds.filter((m) => m.p && (all || m.p.world === from.world)); if (!able.length) return;
    let to = able.filter((m) => new RegExp(`\\b${m.persona.name}\\b`, 'i').test(low)); const named = to.length > 0;
    if (!named) {
      const talking = able.find((m) => m.heard?.from === from && now - m.heard.at < 40000);
      if (talking) to = [talking];
      else {
        const score = (m) => m.persona.chatty * (0.4 + Math.random()) + (m.p.world === from.world ? 0.6 : 0) + (m.persona.role === 'helper' ? 0.2 : 0);
        to = able.filter((m) => m.persona.chatty > 0.2).sort((a, b) => score(b) - score(a)).slice(0, Math.random() < 0.3 ? 2 : 1);
      }
    }
    to.slice(0, 3).forEach((m, i) => {
      const r = reply(m.p, from.name, text, m.heard?.raw); let out = r.text;
      if (r.topic === 'follow') {
        const willing = named || m.persona.role !== 'loner' ? Math.random() < (m.persona.role === 'helper' ? 1 : m.persona.role === 'loner' ? 0.15 : 0.75) : false;
        if (willing) { m.leader = from; m.leaderUntil = now + 240000; m.restUntil = 0; m.path = []; }
        out = line(m.p, willing ? 'ok' : 'no', from.name);
      } else if (r.topic === 'stop') { const was = m.leader === from; if (was) m.leader = null; out = was ? line(m.p, 'ok', from.name) : styled(m.p, 'I was only standing here.'); }
      m.heard = { from, at: now, raw: r.raw };
      m.say(out, all, 900 + out.length * 35 + Math.random() * 900 + i * 2200);
    });
  }
}
