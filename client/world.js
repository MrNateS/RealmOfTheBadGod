// What this browser knows about the world, and the shots it is animating.
import { generate } from '../shared/mapgen.js';
import { KIND, FX, INPUT_MS, DASH } from '../shared/constants.js';
import { ENEMIES, ATTACKS, shotAngle } from '../shared/enemies.js';
import { ITEMS, SKILL_SHOTS, CLAWS, INSPIRED_REACH } from '../shared/items.js';
import { TILES, tileAt, slide, flightTime } from '../shared/tiles.js';
import { moveSpeed, attackRate } from '../shared/stats.js';
import { readFrame, Writer, writeInput, packAngle, unpackAngle, SKILL_VOLLEY } from '../shared/protocol.js';

const LAG = 60;      // show the world slightly late so shots appear at their source
const LOOK = {    // how each weapon's shots are drawn
  staff: ['bolt', '#c9a2ff'], wand: ['star', '#fff0a0'], sword: ['slash', '#f2f6ff'], crossbow: ['arrow', '#ffcf8a'], rapier: ['shard', '#ffb3b3'], orb: ['ball', '#b58cff'],
  bow: ['arrow', '#c8f0a0'], dagger: ['shard', '#d8f0ff'], katana: ['slash', '#ffd0e0'], claws: ['slash', '#ffc890'],
};
const SMOOTH = 110;  // others are drawn this far behind, between two known positions

export class ClientWorld {
  constructor(msg, stats, onEvent) {
    this.info = msg; this.map = generate(msg.kind, msg.seed); this.ok = this.map.sum === msg.sum;
    this.you = msg.you; this.x = msg.x; this.y = msg.y; this.on = msg.beacons; this.safe = msg.safe;
    this.ents = new Map(); this.shots = []; this.bombs = []; this.vfx = []; this.texts = [];
    this.stats = stats; this.onEvent = onEvent; this.hp = this.mp = 0; this.fx = 0;
    this.clock = null; this.t = msg.now; this.nextShot = 0; this.pending = []; this.sentAt = 0; this.w = new Writer(64);
    this.moving = false; this.face = 1; this.walk = 0; this.firedAt = -1e9;
    this.dashes = DASH.max; this.dashAt = 0; this.dodgeUntil = 0; this.dashDir = [0, 0]; this.trail = [];
  }
  get playing() { return this.clock !== null; }

  frame(buf, now) {
    const f = readFrame(buf), off = f.time - now;
    // The fastest frames tell us the true delay; drift slowly otherwise.
    this.clock = this.clock === null ? off : off > this.clock ? off : this.clock + (off - this.clock) * 0.004;
    if (Math.abs(off - this.clock) > 1500) this.clock = off;
    if (f.self) { this.hp = f.self.hp; this.mp = f.self.mp; this.fx = f.self.fx; }
    for (const id of f.leave) this.ents.delete(id);
    for (const e of f.enter) {
      const old = this.ents.get(e.id);
      const n = old && old.kind === e.kind && old.type === e.type ? Object.assign(old, e, { path: old.path }) : Object.assign(e, { path: [], walk: Math.random() * 9, face: 1, fire: 255, nextShot: 0, flash: 0, lag: SMOOTH });
      n.nx = e.x; n.ny = e.y;   // the exact last known spot, which short steps build on
      n.path.push({ t: f.time, x: e.x, y: e.y });
      if (e.kind === KIND.ENEMY) n.def = ENEMIES[e.type];
      this.ents.set(e.id, n);
    }
    const go = (e, x, y) => {
      const l = e.path.at(-1), gap = f.time - (l?.t ?? 0); e.nx = x; e.ny = y;
      if (l && gap > 450) e.path.push({ t: f.time - 200, x: l.x, y: l.y });   // it was standing still until just now
      else if (l) e.gap = gap;
      e.path.push({ t: f.time, x, y });
    };
    for (const m of f.move) { const e = this.ents.get(m.id); if (e) go(e, m.x, m.y); }
    for (const m of f.nudge) { const e = this.ents.get(m.id); if (e) go(e, e.nx + m.dx, e.ny + m.dy); }
    for (const m of f.hp) { const e = this.ents.get(m.id); if (e) e.hp = m.hp; }
    for (const m of f.effect) { const e = this.ents.get(m.id); if (e) e.fx = m.fx; }
    for (const m of f.fire) { const e = this.ents.get(m.id); if (e) e.fire = m.angle; }
    for (const v of f.volley) this.volley(v);
    for (const d of f.damage) {
      const e = d.id === this.you ? this : this.ents.get(d.id);
      if (!e) continue;
      if (d.amount > 0) e.flash = 1;
      if (d.id !== this.you && d.amount > 0) this.onEvent('hit', d.amount);
      this.texts.push({ x: e.x, y: e.y, z: d.id === this.you ? 1.4 : 1.4 * (e.def?.size ?? 1), text: d.amount < 0 ? `+${-d.amount}` : `-${d.amount}`, color: d.amount < 0 ? '#8ff08a' : d.id === this.you ? '#ff8a7a' : '#fff1b8', at: now });
      if (d.id === this.you && d.amount > 0) this.onEvent('hurt', d.amount);
    }
    if (this.texts.length > 80) this.texts.splice(0, this.texts.length - 80);
    for (const v of f.vfx) { this.vfx.push({ ...v, at: now }); this.onEvent('vfx', v.type, v); }
  }
  volley(v) {
    if (v.attack >= SKILL_VOLLEY) {
      const a = SKILL_SHOTS[v.attack - SKILL_VOLLEY]; if (a.sound) this.onEvent(a.sound, 0, v);
      for (let i = 0; i < a.n; i++) this.addShot(a, v.x, v.y, v.angle, i, v.t, a.sprite, a.color, true); return;
    }
    const a = ATTACKS[v.attack];
    if (a.bomb) { this.bombs.push({ a, x: v.x, y: v.y, t: v.t }); return; }
    for (let i = 0; i < a.n; i++) this.addShot(a, v.x, v.y, v.angle, i, v.t, a.sprite, a.color, false);
  }
  addShot(a, x, y, base, i, t, sprite, color, ours) {
    const g = shotAngle(a, base, i), c = Math.cos(g), s = Math.sin(g);
    this.shots.push({ x, y, g, c, s, t, speed: a.speed, life: flightTime(this.map, x, y, c, s, a.speed, a.life), size: a.size, r: a.size * 0.35, sprite, color, ours, pierce: a.pierce, w: ours ? 13 : 9, wave: ours && i % 2 ? -(a.wave || 0) : a.wave || 0 });
  }
  /** What this person's attack looks like right now, or null when they cannot shoot. */
  attack(item, fx) {
    const kind = fx & FX.BEAST ? 'claws' : ITEMS[item]?.shot && ITEMS[item].kind; if (!kind || fx & FX.STUNNED) return null;
    const shot = kind === 'claws' ? CLAWS : ITEMS[item].shot; return { kind, shot: fx & FX.INSPIRED ? { ...shot, life: shot.life * INSPIRED_REACH } : shot };
  }
  weaponShots(a, x, y, angle, t, mine) {
    const look = LOOK[a.kind];
    for (let i = 0; i < a.shot.n; i++) this.addShot(a.shot, x, y, angle, i, t, look[0], mine ? look[1] : '#9fb4c8', true);
  }

  /** Dash charges ready, counting the one coming back: 0 to 2. */
  dashReady(now) { return Math.min(DASH.max, this.dashes + (now - this.dashAt) / DASH.wait); }
  dash(now, dx, dy) {
    if (!this.playing || this.dashReady(now) < 1 || this.dashLeft > 0 || this.fx & (FX.PARALYZED | FX.STASIS)) return false;
    this.dashes = this.dashReady(now) - 1;
    const len = Math.hypot(dx, dy) || 1; this.dashDir = [dx / len, dy / len]; this.dashAt = now; this.dashLeft = DASH.tiles; this.dodgeUntil = this.t + DASH.safe;
    this.sentAt = -1e9; return true;   // report at once, so the server knows where the dash began
  }

  /** Move, shoot and advance everything to this moment. Returns an input packet when one is due. */
  update(now, dt, input) {
    if (!this.playing) return null;
    const t = Math.max(this.t, Math.floor(now + this.clock - LAG)); this.t = t;
    const max = this.stats.max ?? [100, 100, 0, 0, 10, 10, 0, 0];
    let { mx, my } = input; if (this.fx & FX.CONFUSED) [mx, my] = [-my, mx]; const len = Math.hypot(mx, my); this.moving = len > 0;
    if (len) {
      const d = moveSpeed(max[4], this.fx) * (TILES[tileAt(this.map, this.x, this.y)].speed ?? 1) * Math.min(dt, 0.1) / len;
      [this.x, this.y] = slide(this.map, this.x, this.y, mx * d, my * d);
      this.walk += dt * 9;
    }
    if (this.dashLeft > 0) {
      const d = Math.min(this.dashLeft, DASH.tiles * dt * 1000 / DASH.ms); this.dashLeft -= d; if (this.dashLeft <= 0) this.sentAt = -1e9;
      this.trail.push({ x: this.x, y: this.y, at: now });
      [this.x, this.y] = slide(this.map, this.x, this.y, this.dashDir[0] * d, this.dashDir[1] * d);
    }
    if (this.trail.length) this.trail = this.trail.filter((p) => now - p.at < 260);
    const mine = input.fire && !this.safe && t >= this.nextShot ? this.attack(this.stats.weapon, this.fx) : null;
    if (mine) {
      const gap = 1000 / attackRate(max[5], this.fx); this.nextShot = Math.max(this.nextShot + gap, t);
      const a = packAngle(input.angle); this.weaponShots(mine, this.x, this.y, unpackAngle(a), t, true);
      this.pending.push({ t, angle: a }); this.firedAt = now; this.onEvent('shoot', mine.kind);
    }
    this.flash = Math.max(0, (this.flash ?? 0) - dt * 6);
    for (const e of this.ents.values()) {
      // Things updated less often are drawn a little further behind, so they never stutter.
      e.lag += (Math.max(SMOOTH, Math.min(430, (e.gap ?? 100) + 25)) - e.lag) * Math.min(1, dt * 2); const at = t - e.lag;
      const p = e.path, ox = e.x, oy = e.y; while (p.length > 2 && p[1].t <= at) p.shift();
      if (p.length > 1) { const f = Math.min(1, Math.max(0, (at - p[0].t) / Math.max(1, p[1].t - p[0].t))); e.x = p[0].x + (p[1].x - p[0].x) * f; e.y = p[0].y + (p[1].y - p[0].y) * f; }
      const moved = Math.hypot(e.x - ox, e.y - oy); e.moving = moved > 0.002 * dt * 60 * 0.1; e.dx = e.x - ox; e.dy = e.y - oy; if (e.moving) e.walk += dt * 9;
      e.flash = Math.max(0, e.flash - dt * 6);
      // Other players only send where they aim; their shots are drawn from that.
      if (e.kind === KIND.PLAYER && e.fire !== 255 && e.id !== this.you) {
        if (t >= e.nextShot) { e.nextShot = Math.max(e.nextShot + 1000 / (e.rate * (e.fx & FX.FRENZY ? 1.25 : 1)), t); const a = this.attack(e.weapon, e.fx); if (a) { this.weaponShots(a, e.x, e.y, e.fire / 256 * Math.PI * 2, t, false); e.firedAt = now; } }
      }
    }
    this.stepShots(t);
    this.vfx = this.vfx.filter((v) => now - v.at < 700); this.texts = this.texts.filter((v) => now - v.at < 900); this.bombs = this.bombs.filter((b) => t < b.t + b.a.life + 250);
    // Standing still with nothing around needs fewer reports.
    const quiet = !this.moving && !this.pending.length && !(this.dashLeft > 0) && this.x === this.sentX && this.y === this.sentY && (this.safe || !this.foes);
    const every = quiet ? INPUT_MS * 4 : this.safe ? INPUT_MS * 2 : INPUT_MS;
    if (now - this.sentAt < every) return null;
    this.sentAt = now - this.sentAt > every * 2 ? now : this.sentAt + every; this.sentX = this.x; this.sentY = this.y;
    const shots = this.pending.splice(0, 8);
    return writeInput(this.w, t, this.x, this.y, shots);
  }
  stepShots(t) {
    let n = 0;
    const foes = []; for (const e of this.ents.values()) if (e.kind === KIND.ENEMY) foes.push(e);
    this.foes = foes.length;
    for (const s of this.shots) {
      const age = t - s.t; if (age > s.life) continue;
      const a = Math.max(0, age), d = s.speed * a / 1000, w = s.wave ? Math.sin(a / 1000 * s.w) * s.wave : 0;
      s.px = s.x + s.c * d - s.s * w; s.py = s.y + s.s * d + s.c * w;
      let hit = false;
      if (s.ours) { if (!s.pierce) for (const e of foes) { const r = e.def.size * 0.45 + s.r; if ((e.x - s.px) ** 2 + (e.y - s.py) ** 2 < r * r) { hit = true; break; } } }
      else if (t > this.dodgeUntil && (this.x - s.px) ** 2 + (this.y - s.py) ** 2 < (0.2 + s.r) ** 2) hit = true;
      if (!hit) this.shots[n++] = s;
    }
    this.shots.length = n;
  }
}
