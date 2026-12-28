// What each unlocked class's skill does. Called by Player.ability, after its cost and cooldown.
import { KIND, DEVICE, DASH, FX, VFX } from '../shared/constants.js';
import { SKILL_SHOTS, SKILL_SHOT } from '../shared/items.js';
import { canStand, slide, flightTime } from '../shared/tiles.js';
import { packAngle, unpackAngle, SKILL_VOLLEY } from '../shared/protocol.js';
import { dist2 } from '../shared/util.js';

/** Fire one of the skill shots, and show it to everyone nearby. */
export function volley(w, p, name, x, y, ang, now, dmg, extra = {}) {
  const id = SKILL_SHOT[name], pa = packAngle(ang);
  w.addPlayerShots(p, { ...SKILL_SHOTS[id], ...dmg, ...extra }, x, y, unpackAngle(pa), now, dmg.mult ?? 1);
  w.newVolleys.push({ a: { id: SKILL_VOLLEY + id }, x, y, pa, t: now });
}
const foes = (w, x, y, r) => w.near(x, y, r + 2).filter((e) => e.kind === KIND.ENEMY && dist2(e.x, e.y, x, y) < (r + e.def.size * 0.3) ** 2);
const reach = (p, x, y, max) => { const d = Math.sqrt(dist2(x, y, p.x, p.y)), f = d > max ? max / d : 1; return [p.x + (x - p.x) * f, p.y + (y - p.y) * f]; };

export const SKILL = {
  quiver(w, p, it, x, y, ang, now, wis) { volley(w, p, 'quiver', p.x, p.y, ang, now, { min: it.min, max: it.max, mult: wis }, { fx: FX.PARALYZED, fxMs: it.fxMs }); },
  shield(w, p, it, x, y, ang, now, wis) { volley(w, p, 'shield', p.x, p.y, ang, now, { min: it.min, max: it.max, mult: wis }, { fx: FX.STUNNED, fxMs: it.fxMs, once: new Set() }); },
  edge(w, p, it, x, y, ang, now, wis) { volley(w, p, 'edge', p.x, p.y, ang, now, { min: it.min, max: it.max, mult: wis }, { fx: FX.BROKEN, fxMs: it.fxMs, once: new Set() }); },
  shuriken(w, p, it, x, y, ang, now, wis) { volley(w, p, 'shuriken', p.x, p.y, ang, now, { min: it.min, max: it.max, mult: wis }); p.addFx(FX.SWIFT, it.ms); },
  cloak(w, p, it) { p.addFx(FX.INVISIBLE, it.ms); w.vfx(VFX.TELEPORT, p.x, p.y, 0.8); },
  banner(w, p, it, x, y, ang, now, wis) { for (const q of w.playersNear(p.x, p.y, it.radius)) { q.heal(it.heal * wis); q.addFx(FX.DAMAGING, it.ms); } w.vfx(VFX.BUFF, p.x, p.y, it.radius); },
  lute(w, p, it, x, y, ang, now, wis) { for (const q of w.playersNear(p.x, p.y, it.radius)) { q.heal(it.heal * wis); q.addFx(FX.INSPIRED, it.ms); } w.vfx(VFX.HEAL, p.x, p.y, it.radius); },
  totem(w, p, it, x, y, ang, now, wis) { p.beast = { min: it.min * wis, max: it.max * wis }; p.addFx(FX.BEAST, it.ms); p.addFx(FX.ARMORED, it.ms); w.vfx(VFX.GUARD, p.x, p.y, 1.4); },
  trap(w, p, it, x, y, ang, now, wis) { [x, y] = reach(p, x, y, 8); w.spawnDevice(DEVICE.TRAP, p, x, y, it.ms, { radius: it.radius, dmg: it.dmg * wis, fxMs: it.fxMs, next: now + 700 }, 3); },
  charm(w, p, it, x, y, ang, now, wis) {
    [x, y] = reach(p, x, y, 9);
    for (const e of foes(w, x, y, it.radius)) if (e.def.role) w.foeFx(e, FX.BROKEN, it.fxMs * wis); else w.foeFx(e, FX.STASIS, it.fxMs);
    w.vfx(VFX.STASIS, x, y, it.radius);
  },
  skull(w, p, it, x, y, ang, now, wis) {
    [x, y] = reach(p, x, y, 9); let got = 0;
    for (const e of foes(w, x, y, it.radius)) { const before = e.hp; w.hurtEnemy(e, p, it.dmg * wis); got += Math.max(0, before - Math.max(0, e.hp)); }
    if (got) for (const q of w.playersNear(p.x, p.y, 6)) q.heal(Math.min(it.heal * wis, got * 0.3));
    w.vfx(VFX.DRAIN, x, y, it.radius);
  },
  scepter(w, p, it, x, y, ang, now, wis) {
    // The first target is the one closest to where you point; then the nearest one not hit yet.
    const hit = new Set(), clear = (ax, ay, e) => { const d = Math.sqrt(dist2(ax, ay, e.x, e.y)) || 1; return flightTime(w.map, ax, ay, (e.x - ax) / d, (e.y - ay) / d, 1, d * 1000) >= d * 990; };
    const next = (ax, ay, r, bx = ax, by = ay) => foes(w, ax, ay, r).filter((e) => !hit.has(e) && !(e.fx & FX.INVULN) && clear(ax, ay, e)).sort((a, b) => dist2(a.x, a.y, bx, by) - dist2(b.x, b.y, bx, by))[0];
    let ax = p.x, ay = p.y, e = next(ax, ay, 9, x, y), k = wis;
    if (!e) { w.newVolleys.push({ a: { id: SKILL_VOLLEY + SKILL_SHOT.spark }, x: ax, y: ay, pa: packAngle(ang), t: now }); return; }
    for (let i = 0; e && i < it.jumps; i++) {
      hit.add(e); w.newVolleys.push({ a: { id: SKILL_VOLLEY + SKILL_SHOT.spark }, x: ax, y: ay, pa: packAngle(Math.atan2(e.y - ay, e.x - ax)), t: now });
      ax = e.x; ay = e.y; w.hurtEnemy(e, p, (it.min + Math.random() * (it.max - it.min)) * k); k *= 0.9; e = next(ax, ay, 4.5);
    }
  },
  prism(w, p, it, x, y) {
    [x, y] = reach(p, x, y, it.range); const d = Math.sqrt(dist2(x, y, p.x, p.y)) || 1, cos = (x - p.x) / d, sin = (y - p.y) / d;
    // Never through a wall: stop just short of it, then back up to somewhere there is room to stand.
    let go = Math.min(d, flightTime(w.map, p.x, p.y, cos, sin, 1, d * 1000) / 1000); while (go > 0 && !canStand(w.map, p.x + cos * go, p.y + sin * go)) go -= 0.25;
    w.spawnDevice(DEVICE.DECOY, p, p.x, p.y, it.ms, { look: p.type, hpByte: p.type });
    if (go > 0) jump(w, p, p.x + cos * go, p.y + sin * go);
  },
  sheath(w, p, it, x, y, ang, now, wis) {
    const d = Math.min(it.range, Math.sqrt(dist2(x, y, p.x, p.y))), x0 = p.x, y0 = p.y, [x1, y1] = slide(w.map, x0, y0, Math.cos(ang) * d, Math.sin(ang) * d);
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-6;
    for (const e of foes(w, (x0 + x1) / 2, (y0 + y1) / 2, d / 2 + 1.5)) {
      const f = Math.max(0, Math.min(1, ((e.x - x0) * dx + (e.y - y0) * dy) / L)), r = 1 + e.def.size * 0.45;
      if (dist2(x0 + dx * f, y0 + dy * f, e.x, e.y) < r * r) w.hurtEnemy(e, p, (it.min + Math.random() * (it.max - it.min)) * wis);
    }
    p.dodgeAt = Math.max(p.viewT, now - DASH.safe); jump(w, p, x1, y1);
  },
};
function jump(w, p, x, y) { w.vfx(VFX.TELEPORT, p.x, p.y, 0.8); p.x = x; p.y = y; p.credit = 1; w.place(p); w.vfx(VFX.TELEPORT, x, y, 0.8); p.correct(); }
