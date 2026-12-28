// Binary format for the frequent messages. Rare ones (inventory, chat, menus) are
// JSON text frames. All numbers are little-endian; positions are 1/64 tile.
import { POS, KIND } from './constants.js';

const TAU = Math.PI * 2;
export const q = (v) => Math.round(v * POS);
export const packAngle = (a) => Math.round((((a % TAU) + TAU) % TAU) / TAU * 65536) & 65535;
export const unpackAngle = (v) => v / 65536 * TAU;

export class Writer {
  constructor(size = 65536) { this.buf = new ArrayBuffer(size); this.v = new DataView(this.buf); this.u = new Uint8Array(this.buf); this.p = 0; }
  reset() { this.p = 0; return this; }
  need(n) {
    if (this.p + n <= this.u.length) return;
    const next = new Uint8Array(Math.max(this.u.length * 2, this.p + n));
    next.set(this.u); this.u = next; this.buf = next.buffer; this.v = new DataView(this.buf);
  }
  u8(n) { this.need(1); this.u[this.p++] = n; }
  i8(n) { this.need(1); this.v.setInt8(this.p++, n); }
  u16(n) { this.need(2); this.v.setUint16(this.p, n, true); this.p += 2; }
  i16(n) { this.need(2); this.v.setInt16(this.p, Math.max(-32768, Math.min(32767, n)), true); this.p += 2; }
  u32(n) { this.need(4); this.v.setUint32(this.p, n, true); this.p += 4; }
  str(s) { const b = new TextEncoder().encode(s).subarray(0, 255); this.u8(b.length); this.need(b.length); this.u.set(b, this.p); this.p += b.length; }
  /** An id by how much it is above the last one: one byte for nearly all of them, in a sorted list. */
  step(n) { if (n < 255) this.u8(n); else { this.u8(255); this.u16(n); } }
  done() { return this.u.slice(0, this.p); }
}
export class Reader {
  constructor(data) { this.u = data instanceof ArrayBuffer ? new Uint8Array(data) : data; this.v = new DataView(this.u.buffer, this.u.byteOffset, this.u.byteLength); this.p = 0; }
  get left() { return this.u.length - this.p; }
  u8() { return this.v.getUint8(this.p++); }
  i8() { return this.v.getInt8(this.p++); }
  u16() { const n = this.v.getUint16(this.p, true); this.p += 2; return n; }
  i16() { const n = this.v.getInt16(this.p, true); this.p += 2; return n; }
  u32() { const n = this.v.getUint32(this.p, true); this.p += 4; return n; }
  step() { const n = this.u8(); return n < 255 ? n : this.u16(); }
  str() { const n = this.u8(); const s = new TextDecoder().decode(this.u.subarray(this.p, this.p + n)); this.p += n; return s; }
}

// Sections present in a frame.
export const SEC = { SELF: 1, ENTER: 2, LEAVE: 4, MOVE: 8, HP: 16, FIRE: 32, EFFECT: 64, VOLLEY: 128, DAMAGE: 256, VFX: 512, NUDGE: 1024 };

/** Browser → server, ten times a second: where I am, what I saw, what I fired. */
export function writeInput(w, viewT, x, y, shots) {
  w.reset(); w.u32(viewT); w.u16(q(x)); w.u16(q(y)); w.u8(shots.length);
  for (const s of shots) { w.u8(Math.min(255, Math.max(0, viewT - s.t))); w.u16(s.angle); }
  return w.done();
}
export function readInput(data) {
  const r = new Reader(data);
  if (r.left < 9) return null;
  const o = { viewT: r.u32(), x: r.u16() / POS, y: r.u16() / POS, shots: [] };
  const n = r.u8();
  if (n > 8 || r.left !== n * 3) return null;
  for (let i = 0; i < n; i++) o.shots.push({ t: o.viewT - r.u8(), angle: r.u16() });
  return o;
}

export function writeEnter(w, e) {
  w.u16(e.id); w.u8(e.kind); w.u8(e.type); w.u16(q(e.x)); w.u16(q(e.y)); w.u8(e.hpByte ?? 255); w.u32(e.fx ?? 0);
  if (e.kind === KIND.PLAYER) { w.u8(e.level | (e.ai ? 128 : 0)); w.u16(e.weapon); w.u8(e.rateByte); w.u8(e.stars ?? 0); w.u8(e.petByte ?? 0); w.str(e.name); w.str(e.guildName ?? ''); }
  else if (e.kind === KIND.PORTAL) w.str(e.name);
}

/** Decode one server frame into plain arrays. */
export function readFrame(data) {
  let id = 0; const r = new Reader(data), f = { time: r.u32(), enter: [], leave: [], move: [], nudge: [], hp: [], fire: [], effect: [], volley: [], damage: [], vfx: [], self: null };
  const mask = r.u16();
  const each = (bit, list, fn) => { if (mask & bit) for (let n = r.u8(); n > 0; n--) list.push(fn()); };
  if (mask & SEC.SELF) f.self = { hp: r.u16(), mp: r.u16(), fx: r.u32() };
  each(SEC.ENTER, f.enter, () => {
    const e = { id: r.u16(), kind: r.u8(), type: r.u8(), x: r.u16() / POS, y: r.u16() / POS, hp: r.u8() / 255, fx: r.u32() };
    if (e.kind === KIND.PLAYER) { e.level = r.u8(); e.ai = e.level > 127; e.level &= 127; e.weapon = r.u16(); e.rate = r.u8() / 20; e.stars = r.u8(); e.pet = r.u8(); e.name = r.str(); e.guild = r.str(); }
    else if (e.kind === KIND.PORTAL) e.name = r.str();
    return e;
  });
  each(SEC.LEAVE, f.leave, () => r.u16());
  each(SEC.MOVE, f.move, () => ({ id: r.u16(), x: r.u16() / POS, y: r.u16() / POS }));
  id = 0; each(SEC.NUDGE, f.nudge, () => ({ id: id += r.step(), dx: r.i8() / POS, dy: r.i8() / POS }));
  id = 0; each(SEC.HP, f.hp, () => ({ id: id += r.step(), hp: r.u8() / 255 }));
  each(SEC.FIRE, f.fire, () => ({ id: r.u16(), angle: r.u8() }));
  each(SEC.EFFECT, f.effect, () => ({ id: r.u16(), fx: r.u32() }));
  each(SEC.VOLLEY, f.volley, () => ({ attack: r.u16(), x: r.u16() / POS, y: r.u16() / POS, angle: unpackAngle(r.u16()), t: f.time - r.u8() }));
  each(SEC.DAMAGE, f.damage, () => ({ id: r.u16(), amount: r.i16() }));
  each(SEC.VFX, f.vfx, () => ({ type: r.u8(), x: r.u16() / POS, y: r.u16() / POS, r: r.u8() / 16 }));
  return f;
}
/** Volley ids from here up are players' skills: positions in SKILL_SHOTS. */
export const SKILL_VOLLEY = 60000;
