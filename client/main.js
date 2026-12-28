import { Renderer } from './render.js';
import { ClientWorld } from './world.js';
import { UI, $ } from './ui.js';
import { Panels } from './panels.js';
import { KIND, DEVICE, DASH, FX, FX_NAMES, FX_GOOD, VFX, VIEW_R } from '../shared/constants.js';
import * as sfx from './sound.js';
import * as radio from './radio.js';
import { OPEN_SKY } from './light.js';
import { LOOKS, PLACES, placeLook } from './looks.js';
import { PORTAL_KEYS, DUNGEONS, BIOMES } from '../shared/enemies.js';
import { PETS, starColor } from '../shared/progress.js';
import { TILES, tileAt } from '../shared/tiles.js';
import { CLASS_KEYS } from '../shared/stats.js';

const view = new Renderer($('#view'), $('#overlay'));
let ws = null, world = null, stats = {}, name = '', cls = 'wizard', quest = null, kicked = false, down = 0, up = 0;
const send = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
const ui = new UI(send), panels = new Panels(ui, send);

// ----------------------------------------------------------------- network ---
const KEY = 'badgod.token';
const SEAL = 'badgod.save';
const saved = { get(k = KEY) { try { return localStorage.getItem(k); } catch { return null; } }, set(v, k = KEY) { try { localStorage.setItem(k, v); } catch { /* private window: play as a new guest each time */ } } };
/** Coming from the game's old address, the link carries the account and settings this browser had there (server/moved.js). */
function moveIn() {
  if (!location.hash.startsWith('#from=')) return false;
  let mine = {}; try { mine = JSON.parse(decodeURIComponent(location.hash.slice(6))) ?? {}; } catch { /* a broken link brings nothing */ }
  history.replaceState(null, '', location.pathname); const token = mine[KEY], had = saved.get();
  if (typeof token !== 'string' || token === had) return false;
  if (had && !confirm('Bring your characters over from the old address? They replace the ones this browser has here.')) return false;
  for (const [k, v] of Object.entries(mine)) if (k.startsWith('badgod.') && typeof v === 'string') saved.set(v, k);
  if (!mine[SEAL]) try { localStorage.removeItem(SEAL); } catch { /* storage blocked */ }
  location.reload(); return true;
}
function connect() {
  ui.notice('Domain of the Rad Deity', 'Connecting...');
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`); ws.binaryType = 'arraybuffer';
  ws.onopen = () => send({ t: 'login', token: saved.get() ?? undefined });
  ws.onmessage = (e) => { down += e.data.byteLength ?? e.data.length; if (typeof e.data === 'string') receive(JSON.parse(e.data)); else world?.frame(e.data, performance.now()); };
  ws.onclose = (e) => {
    world = null; if (kicked) return;
    if (e.code === 4001) return ui.notice('Playing somewhere else', 'This account was opened in another tab or window.', 'Play here instead', connect);
    if (e.code === 1011) ui.notice('Saves are not answering', 'Your character is safe. Trying again...');
    if (e.code === 1013) return ui.notice('The game is full', 'Every place is taken right now. Try again in a minute.', 'Try again', connect);
    ui.notice('Connection lost', 'Your character is saved. Trying again...'); setTimeout(connect, 2000 + Math.random() * 3000);
  };
}
const on = {
  // The server asks for the sealed copy only when its database has no record of us.
  'seal?'() { send({ t: 'login', token: saved.get(), seal: saved.get(SEAL) }); },
  seal(m) { saved.set(m.s, SEAL); },
  lobby(m) { panels.reset(); saved.set(m.token); if (m.seal) saved.set(m.seal, SEAL); name = m.name; world = null; ui.lobby(m); },
  world(m) {
    world = new ClientWorld(m, stats, onEvent); quest = null;
    if (!world.ok) { kicked = true; ws.close(); return ui.notice('This page is out of date', 'The game was updated. Reload to get the new version.', 'Reload', () => location.reload()); }
    sfx.play('warp'); view.setMap(world.map); ui.setWorld(world); ui.setScore(m.score, m.closing, m.kind); ui.setBoss(null); ui.setBag(null); ui.hideMenu(); panels.moved(); enterPlace(m.kind);
  },
  stats(m) { Object.assign(stats, m); cls = m.cls; ui.setStats(m, name, cls); },
  inv(m) { stats.weapon = m.equip[0]; stats.equip = m.equip; ui.setInv(m); panels.draw(); },
  bag(m) { if (m.items && !ui.bag) sfx.play('loot'); ui.setBag(m.items); },
  pos(m) { if (world) { world.x = m.x; world.y = m.y; } },
  score(m) { ui.setScore(m.pct, m.closing, 'realm'); },
  beacon(m) { if (world) world.on[m.i] = true; },
  boss(m) { ui.setBoss(m.b); },
  quest(m) { quest = m.q; },
  chat(m) { ui.log(m, m.from === name); if (m.id && world) { const e = world.ents.get(m.id); if (e) { e.said = m.text; e.saidAt = performance.now(); } } },
  me(m) { panels.setMe(m); }, trade(m) { panels.setTrade(m); }, guild(m) { panels.setGuild(m.g); },
  ask(m) { sfx.play('ask'); panels.ask(m); },
  death(m) { world = null; panels.reset(); sfx.play('dead'); ui.death(m, () => send({ t: 'lobby' })); },
};
function receive(m) { on[m.t]?.(m); }
const VFX_SOUND = { [VFX.HEAL]: 'heal', [VFX.BUFF]: 'buff', [VFX.TELEPORT]: 'warp', [VFX.LEVEL]: 'level', [VFX.DEATH]: 'pop', [VFX.GUARD]: 'guard', [VFX.DRAIN]: 'drain', [VFX.STASIS]: 'stasis', [VFX.TRAP]: 'snap', [VFX.HATCH]: 'level' };
function onEvent(kind, n, at) {
  const near = at && world ? Math.max(0, 1 - Math.hypot(at.x - world.x, at.y - world.y) / 18) : 1;
  if (kind === 'vfx') { if (VFX_SOUND[n]) sfx.play(VFX_SOUND[n], near); } else sfx.play(kind, near, n);
  if (kind === 'hurt') view.shake = Math.min(1, view.shake + 0.15 + n / (stats.max?.[0] ?? 500)); }

// ---------------------------------------------------------------- controls ---
const keys = new Set(); const mouse = { x: innerWidth / 2, y: 0, down: false, skill: false }; let auto = false;
const typing = () => document.activeElement?.matches('input:not([type=range])');
addEventListener('keydown', (e) => {
  if (e.target.id === 'say') { if (e.key === 'Enter') { const v = e.target.value.trim(); if (v) send({ t: 'chat', text: v, all: ui.channel === 'all' || undefined, guild: ui.channel === 'guild' || undefined }); e.target.value = ''; e.target.blur(); } else if (e.key === 'Escape') e.target.blur(); else if (e.key === 'Tab') { e.preventDefault(); ui.nextChannel(); } return; }
  if (typing() && e.key === 'Escape') return document.activeElement.blur();
  if (typing() || !world || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Enter') { e.preventDefault(); return $('#say').focus(); }
  if (e.code === 'Space') e.preventDefault();
  if (!e.repeat && panels.key(e.code)) return;
  if (!e.repeat) switch (e.code) {
    case 'KeyH': send({ t: 'hearth' }); break;
    case 'KeyF': send({ t: 'pot', k: 'hp' }); break;
    case 'KeyV': send({ t: 'pot', k: 'mp' }); break;
    case 'KeyM': ui.toggleMap(); break;
    case 'KeyI': auto = !auto; ui.log({ kind: 'info', text: auto ? 'Always shooting. Press I to stop.' : 'Hold the mouse button to shoot.' }); break;
    case 'KeyN': ui.log({ kind: 'info', text: sfx.toggle() ? 'Sound on.' : 'Sound off. Press N to turn it on.' }); break;
    case 'Comma': radio.step(-1); break;
    case 'Period': radio.step(1); break;
    case 'KeyP': radio.toggle(); break;
    case 'KeyZ': view.yaw = 0; break;
    case 'KeyL': look(e.shiftKey ? -1 : 1); break;
    case 'F2': e.preventDefault(); lighting(); break;
    case 'Space': dash(); break;
    case 'KeyR': if (portal) send({ t: 'enter', id: portal.id }); break;
    case 'Escape': if (panels.open) panels.close(); else if (!$('#bigMap').hidden) ui.toggleMap(false); else if (world.info.kind === 'hearth') send({ t: 'quit' }); break;
  }
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.down = mouse.skill = false; });
const canvas = $('#view');
$('#radioPrev').onclick = () => radio.step(-1); $('#radioNext').onclick = () => radio.step(1); $('#radioOn').onclick = () => radio.toggle();
$('#radioVol').oninput = (e) => radio.setVolume(+e.target.value); $('#radioVol').onchange = (e) => e.target.blur();
for (const b of document.querySelectorAll('#radio button')) b.addEventListener('click', () => b.blur());   // so Space dashes instead of pressing it again
radio.onChange(() => { const r = radio.now(); $('#radioOn b').textContent = r.station; $('#radioOn small').textContent = r.on ? r.song ?? 'Tuning in' : 'Radio off'; $('#radioVol').value = r.volume; });
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('pointerdown', (e) => { document.activeElement?.blur?.(); if (e.button === 0) mouse.down = true; else if (e.button === 2) { mouse.skill = true; skill(); } });
addEventListener('pointerup', (e) => { if (e.button === 0) mouse.down = false; else if (e.button === 2) mouse.skill = false; });
addEventListener('contextmenu', (e) => { if (world) e.preventDefault(); });
canvas.addEventListener('wheel', (e) => { e.preventDefault(); view.zoomTo = Math.min(2, Math.max(0.8, view.zoomTo * Math.exp(Math.sign(e.deltaY) * Math.min(100, Math.abs(e.deltaY)) * 0.001))); }, { passive: false });
/** Which way the movement keys point in the world, given the camera. */
function heading() {
  const f = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0), r = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0);
  const c = Math.cos(view.yaw), s = Math.sin(view.yaw); return [f * c - r * s, f * s + r * c];
}
/** Dash the way you are walking, or toward the cursor when standing still. */
function dash() {
  let [x, y] = heading(); if (!x && !y) { const [ax, ay] = view.pick(mouse.x, mouse.y); x = ax - world.x; y = ay - world.y; }
  if (world.dash(performance.now(), x, y)) { send({ t: 'dash', at: world.t }); sfx.play('dash'); }
}
const LOOK = 'badgod.look';
const own = { look: LOOKS.find((l) => l.key === saved.get(LOOK)) ?? null };
let lookTimer = 0;
function caption(title, text) { $('#look b').textContent = title; $('#look small').textContent = text; $('#look').hidden = false; clearTimeout(lookTimer); lookTimer = setTimeout(() => { $('#look').hidden = true; }, 2600); }
/** Step through the picture filters. After the last one comes the original picture. Where a place has a look of its own, the first press goes back to the player's. */
function look(step) {
  if (place.look && !place.off) { place.off = true; view.filters.set(own.look); return caption(own.look?.name ?? 'Original', 'Your own look, until you leave this place'); }
  const n = LOOKS.length + 1, i = (LOOKS.indexOf(own.look) + 1 + step + n) % n, l = LOOKS[i - 1];
  own.look = l ?? null; view.filters.set(own.look); saved.set(l?.key ?? '', LOOK);
  caption(l?.name ?? 'Original', l ? `${i} of ${LOOKS.length}` : 'No filters');
}
view.filters.set(own.look);

// Some dungeons and regions have a look of their own (PLACES in looks.js).
const REGION = TILES.map((t) => BIOMES.find((b) => b.tile === t.key)?.key);
/** The region most of the ground around you belongs to. Roads, water and beacon squares belong to none. */
function region(m, x, y) {
  const n = {}; let best = null;
  for (let i = 0; i < 17; i++) { const r = i ? 3 + (i & 1) * 5 : 0, a = i * 0.7854, k = REGION[tileAt(m, Math.floor(x + Math.cos(a) * r), Math.floor(y + Math.sin(a) * r))]; if (k) { n[k] = (n[k] ?? 0) + 1; if (!best || n[k] > n[best]) best = k; } }
  return best;
}
const place = { key: null, look: null, off: false, next: null, since: 0, slow: 0, tooSlow: false, lit: false };
function setPlace(key) {
  const before = view.filters.look; Object.assign(place, { key, look: place.tooSlow ? null : placeLook(key), off: false, next: null, slow: 0 });
  const now = place.look ?? own.look; $('#look').hidden = true; if (now === before) return;
  view.filters.set(now); if (now) view.filters.amount = 0;   // fades in
  if (place.look) caption(place.look.name, 'The look of this place. Press L for your own');
}
function enterPlace(kind) { if (kind === 'realm') view.filters.warm(BIOMES.filter((b) => PLACES[b.key]).map((b) => placeLook(b.key))); setPlace(kind); }
/** In a realm the place is the region underfoot, once you have been in it for a moment. */
function watchPlace(now, dt) {
  const F = view.filters; if (F.amount < 1) F.amount = Math.min(1, F.amount + dt * 1.8);
  if (world.info.kind === 'realm') {
    const here = region(world.map, world.x, world.y);
    if (!here || here === place.key) place.next = null; else if (here !== place.next) { place.next = here; place.since = now; } else if (now - place.since > 900) setPlace(here);
  }
  // Nobody chose these, so they give way on a computer that cannot keep up: first the look of the place, then the lighting.
  const extra = place.look && !place.off ? 'look' : view.lights.style && !place.lit ? 'light' : null; if (!extra) return;
  place.slow = Math.max(0, place.slow + (dt > 0.045 ? 1 : -1)); if (place.slow < 90) return;
  place.slow = 0;
  if (extra === 'light') { view.lights.set(null); return ui.log({ kind: 'info', text: 'The lighting was slowing your game down, so it was turned off. Press F2 to turn it back on.' }); }
  place.tooSlow = true; place.look = null; F.set(own.look); ui.log({ kind: 'info', text: 'The look of this place was slowing your game down, so it was turned off. You can still pick looks with L.' });
}
const LIGHT = 'badgod.light';
/** F2 turns the lighting on and off. It is on until a player turns it off, and the browser remembers. */
function lighting() {
  const on = !view.lights.style; view.lights.set(on ? OPEN_SKY : null); saved.set(on ? 'on' : 'off', LIGHT); place.lit = on;   // asked for, so it stays even if it is slow
  caption(on ? 'Lighting on' : 'Lighting off', on ? 'Day and night, and attacks that glow' : 'Press F2 to turn it on');
}
place.lit = saved.get(LIGHT) === 'on'; if (saved.get(LIGHT) !== 'off') view.lights.set(OPEN_SKY);
let skillAt = 0;
function skill() { const now = performance.now(); if (!world || now - skillAt < 250) return; skillAt = now; const [x, y] = view.pick(mouse.x, mouse.y); send({ t: 'ability', x, y }); }

// ----------------------------------------------------------------- drawing ---
let portal = null;
const BAGS = ['bagPlain', 'bagFine', 'bagEssence', 'bagRelic'];
const PORTAL_TINT = { realm: '#ffffff', hearth: '#ffd98a', castle: '#ff8a7a', ...Object.fromEntries(Object.entries(DUNGEONS).map(([k, d]) => [k, d.tint])) };
const VFX_COLOR = { [VFX.HEAL]: '#8ff08a', [VFX.BUFF]: '#ffc04a', [VFX.TELEPORT]: '#8fdcff', [VFX.LEVEL]: '#ffe27a', [VFX.GUARD]: '#dff4ff', [VFX.DEATH]: '#e8e0ff', [VFX.DRAIN]: '#c05a8f', [VFX.STASIS]: '#a0b8ff', [VFX.TRAP]: '#ffb070', [VFX.HATCH]: '#fff0b0' };
const AREA = new Set([VFX.HEAL, VFX.BUFF, VFX.DRAIN, VFX.STASIS, VFX.TRAP]);   // these show how far they reach

function figure(e, sprite, size, now, tint) {
  if (e.fx & FX.BEAST) { sprite = 'bear'; size *= 1.3; } if (e.fx & FX.STASIS) tint = '#8fa8e8';
  const moving = e.moving, step = Math.sin(e.walk * 1.6);
  // Face the way it shoots, or else the way it walks on screen.
  const c = Math.cos(view.yaw), s = Math.sin(view.yaw), side = (e.dx ?? 0) * c + (e.dy ?? 0) * s;
  if (now - (e.firedAt ?? -1e9) < 400 && e.aim !== undefined) e.face = Math.cos(e.aim - view.yaw) < 0 ? -1 : 1; else if (Math.abs(side) > 0.001) e.face = side < 0 ? -1 : 1;
  view.shadow(e.x, e.y, size * 0.95);
  const lunge = now - (e.firedAt ?? -1e9) < 120 ? 0.12 * e.face : 0;
  view.stand(sprite, e.x, e.y, size, { flip: e.face < 0, lean: (moving ? step * 0.07 : 0) - lunge, hop: moving ? Math.abs(step) * 0.1 * size : 0, flash: Math.max(e.flash ?? 0, e.fx & FX.INVULN && !(e.fx & FX.STASIS) ? 0.35 : 0), tint, alpha: e.fx & FX.INVISIBLE ? 0.4 : 1 });
}
/** Pets are only ever drawn here: each one trots after its owner without the server knowing where it is. */
function pet(e, kind, now, dt) {
  if (!kind || !PETS[kind - 1]) return; const p = (e.petAt ??= { x: e.x - 0.8, y: e.y + 0.4, face: 1 }), dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
  if (d > 7) { p.x = e.x - 0.8; p.y = e.y + 0.4; } else if (d > 1) { const f = Math.min(1, dt * 5) * (d - 1) / d; p.x += dx * f; p.y += dy * f; const side = dx * Math.cos(view.yaw) + dy * Math.sin(view.yaw); if (Math.abs(side) > 0.2) p.face = side < 0 ? -1 : 1; }
  view.shadow(p.x, p.y, 0.5); view.stand(PETS[kind - 1].sprite, p.x, p.y, 0.62, { flip: p.face < 0, hop: d > 1.15 ? Math.abs(Math.sin(now / 90)) * 0.14 : 0, alpha: e.fx & FX.INVISIBLE ? 0.4 : 1 });
}
function label(g, text, x, y, color, size = 13) { g.font = `bold ${size}px "Trebuchet MS", sans-serif`; g.lineWidth = 3; g.strokeStyle = '#17131f'; g.strokeText(text, x, y); g.fillStyle = color; g.fillText(text, x, y); }

/** A speech bubble with a little tail, wrapped to a few short lines. */
function bubble(g, e, x, y, now, placed) {
  const FONT = '13px "Trebuchet MS", sans-serif', age = now - e.saidAt, left = 3500 + e.said.length * 55 - age;
  g.font = FONT; g.textAlign = 'left';
  if (e.wrapped !== e.said) {
    e.wrapped = e.said; e.lines = ['']; e.wide = 0;
    for (let word of e.said.split(' ')) {
      while (word) {   // a single endless word is cut to fit
        let part = word; while (g.measureText(part).width > 190) part = part.slice(0, -1);
        const row = e.lines.at(-1), next = row ? `${row} ${part}` : part;
        if (g.measureText(next).width <= 190) e.lines[e.lines.length - 1] = next; else e.lines.push(part);
        word = word.slice(part.length);
      }
    }
    for (const l of e.lines) e.wide = Math.max(e.wide, g.measureText(l).width);
  }
  const w = Math.round(Math.max(e.wide, 14) + 18), h = e.lines.length * 16 + 11, pop = Math.min(1, age / 130), bx = Math.round(Math.max(6, Math.min(view.w - w - 6, x - w / 2)));
  let by = Math.round(y - h - 9);
  for (let i = 0; i < 6; i++) { const hit = placed.find((o) => bx < o.x + o.w + 4 && o.x < bx + w + 4 && by < o.y + o.h + 4 && o.y < by + h + 4); if (!hit) break; by = hit.y - h - 6; }
  by = Math.max(6, by); placed.push({ x: bx, y: by, w, h });
  const tail = Math.max(bx + 12, Math.min(bx + w - 12, x));
  g.save(); g.globalAlpha = Math.min(1, left / 400); g.translate(tail, by + h + 8); g.scale(pop, pop); g.translate(-tail, -by - h - 8);
  g.beginPath(); g.moveTo(tail - 6, by + h); g.lineTo(tail, by + h + 8); g.lineTo(tail + 6, by + h);
  g.lineTo(bx + w - 7, by + h); g.arcTo(bx + w, by + h, bx + w, by, 7); g.arcTo(bx + w, by, bx, by, 7); g.arcTo(bx, by, bx, by + h, 7); g.arcTo(bx, by + h, tail, by + h, 7); g.closePath();
  g.fillStyle = e.ai ? '#e4f2fb' : '#fff8e6'; g.strokeStyle = '#17131f'; g.lineWidth = 2.5; g.stroke(); g.fill();
  g.fillStyle = '#221d33'; e.lines.forEach((l, i) => g.fillText(l, bx + 9, by + 18 + i * 16)); g.restore(); g.textAlign = 'center';
}

let last = performance.now(), mapAt = 0, mapBig = 0;
export function draw(now) {
  const dt = Math.min(0.25, (now - last) / 1000); last = now;
  if (!world) return;
  if (keys.has('KeyQ')) view.yaw -= dt * 2.2; if (keys.has('KeyE')) view.yaw += dt * 2.2;
  const [mx, my] = heading(), [ax, ay] = view.pick(mouse.x, mouse.y), angle = Math.atan2(ay - world.y, ax - world.x);
  const ox = world.x, oy = world.y;
  const packet = world.update(now, dt, { mx, my, fire: mouse.down || auto, angle });
  if (packet && ws?.readyState === 1) { ws.send(packet); up += packet.length; }
  if (mouse.skill) skill();
  world.dx = world.x - ox; world.dy = world.y - oy; world.aim = angle;

  watchPlace(now, dt);
  const W = world, t = W.t, g = view.g; view.begin(W.x, W.y, now / 1000, dt);
  W.map.beacons.forEach((b, i) => { if (Math.hypot(b.x - W.x, b.y - W.y) < VIEW_R) { view.shadow(b.x, b.y, 1.6); view.stand('beacon', b.x, b.y, 2.2, { tint: W.on[i] ? '#ffffff' : '#70707f' }); } });
  for (const b of W.bombs) { const k = Math.min(1, (t - b.t) / b.a.life); if (k < 0) continue; if (k < 1) { view.disc(b.x, b.y, b.a.radius, b.a.color, 0.22, true); view.disc(b.x, b.y, b.a.radius * k, b.a.color, 0.3, true); } else view.disc(b.x, b.y, b.a.radius * 1.1, '#ffffff', 0.5); }
  let near = null, nd = 2.6;
  const people = [];
  for (const e of W.ents.values()) {
    if (e.id === W.you) continue;
    if (e.kind === KIND.ENEMY) { figure(e, e.def.sprite ?? e.def.key, e.def.size, now, e.def.tint); people.push(e); }
    else if (e.kind === KIND.PLAYER) { e.aim = e.fire === 255 ? e.aim : e.fire / 256 * Math.PI * 2; figure(e, CLASS_KEYS[e.type], 1, now); pet(e, e.pet, now, dt); people.push(e); }
    else if (e.kind === KIND.PORTAL) { const d = (e.x - W.x) ** 2 + (e.y - W.y) ** 2; if (d < nd) { nd = d; near = e; } view.shadow(e.x, e.y, 1.6); view.stand('portal', e.x, e.y, 1.7 + Math.sin(now / 300) * 0.05, { tint: PORTAL_TINT[PORTAL_KEYS[e.type]] }); people.push(e); }
    else if (e.kind === KIND.DEVICE) {
      if (e.type === DEVICE.SENTRY) { view.shadow(e.x, e.y, 0.9); view.stand('sentry', e.x, e.y, 0.95); continue; }
      if (e.type === DEVICE.TRAP) { view.disc(e.x, e.y, 0.9, '#ffb070', 0.12 + Math.sin(now / 250) * 0.05); view.stand('trap', e.x, e.y, 0.8); continue; }
      if (e.type === DEVICE.DECOY) { view.shadow(e.x, e.y, 0.95); view.stand(CLASS_KEYS[Math.round(e.hp * 255)] ?? 'trickster', e.x, e.y, 1, { tint: '#e8c8ff', hop: Math.abs(Math.sin(now / 160)) * 0.06 }); continue; }
      const r = e.hp * 255 / 40; view.disc(e.x, e.y, r, '#6a2f8f', 0.28); for (let i = 0; i < 9; i++) { const a = i * 2.4 + now / 1400, d = r * (0.25 + (i % 4) * 0.22); view.disc(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 0.7 + Math.sin(now / 300 + i) * 0.15, i % 2 ? '#a45fd0' : '#58c070', 0.22); }
    } else { view.shadow(e.x, e.y, 0.7); view.stand(BAGS[e.type], e.x, e.y, 0.7 + (e.type === 3 ? Math.sin(now / 150) * 0.06 : 0)); }
  }
  for (const p of W.trail) view.stand(cls, p.x, p.y, 1, { flip: W.face < 0, tint: '#a8d8ff', alpha: 0.45 * (1 - (now - p.at) / 260) });
  W.moving = mx || my; figure(W, cls, 1, now); pet(W, panels.petByte, now, dt);
  portal = near; ui.prompt(near);
  for (const q of W.shots) view.shot(q.sprite, q.px, q.py, q.size * 1.35, q.sprite === 'star' || q.sprite === 'rockshot' ? now / 120 : q.g, q.color, q.ours);
  for (const v of W.vfx) {
    const k = (now - v.at) / 700, col = VFX_COLOR[v.type] ?? '#ffffff';
    if (AREA.has(v.type)) view.disc(v.x, v.y, v.r * Math.min(1, k * 2.5), col, 0.3 * (1 - k));
    const n = v.type === VFX.DEATH ? 9 : 14; for (let i = 0; i < n; i++) { const a = i * 2.4, d = v.r * k * (v.type === VFX.DEATH ? 0.9 : 1) * (0.6 + (i % 3) * 0.25); view.spark(v.x + Math.cos(a) * d, v.y + Math.sin(a) * d, 0.3 + k * (1 + (i % 4) * 0.4), 0.14, col, 1 - k); }
  }
  view.lights.begin(W.info.kind, t); view.lights.attacks(W, now, dt);
  view.end();

  g.setTransform(view.ratio, 0, 0, view.ratio, 0, 0); g.clearRect(0, 0, view.w, view.h); g.textAlign = 'center'; g.lineJoin = 'round';
  const health = (x, y, hp, wide, col) => { g.fillStyle = '#17131f'; g.fillRect(x - wide / 2 - 1, y - 1, wide + 2, 6); g.fillStyle = col; g.fillRect(x - wide / 2, y, wide * hp, 4); };
  const status = (fx, x, y) => { let i = 0; for (const [bit, n] of Object.entries(FX_NAMES)) if (fx & bit) label(g, n, x, y - 12 * i++, bit & FX_GOOD ? '#a8f0a0' : '#ffb08a', 10); };
  for (const e of people) {
    const [x, y] = view.project(e.x, e.y);
    if (e.kind === KIND.PORTAL) label(g, e.name, x, y + 16, '#e8d8ff');
    else {
      if (e.hp < 1) health(x, y + 6, e.hp, 26 * (e.def?.size ?? 1), e.kind === KIND.PLAYER ? '#6fdc6a' : '#e85a4a');
      if (e.kind === KIND.PLAYER) { label(g, e.name, x, y + 23, e.ai ? '#bfe3ff' : '#ffe9a8', 12); if (e.ai) label(g, 'AI', x, y + 35, '#8fb6d0', 9); else { if (e.stars) { const wide = g.measureText(e.name).width / 2; label(g, `★${e.stars}`, x + wide + 14, y + 23, starColor(e.stars), 11); } if (e.guild) label(g, e.guild, x, y + 35, '#a8dcb8', 10); } }
      if (e.fx) { const [, y2] = view.project(e.x, e.y, 1.5 * (e.def?.size ?? 1)); status(e.fx, x, y2 - 4); }
    }
  }
  const me = view.project(W.x, W.y), full = stats.max?.[0] ?? 1, ready = W.dashReady(now); if (ready < DASH.max) for (let i = 0; i < DASH.max; i++) { const wide = 34 / DASH.max - 1, x = me[0] - 17 + i * (wide + 2); g.fillStyle = '#17131f'; g.fillRect(x - 1, me[1] + 12, wide + 2, 4); g.fillStyle = ready >= i + 1 ? '#8fdcff' : '#4d7f99'; g.fillRect(x, me[1] + 13, wide * Math.max(0, Math.min(1, ready - i)), 2); } health(me[0], me[1] + 6, Math.min(1, W.hp / full), 34, W.hp / full < 0.35 ? '#ff5a3a' : '#6fdc6a'); status(W.fx, me[0], view.project(W.x, W.y, 1.6)[1] - 4);
  // Nearest speakers first; a bubble that would cover another moves up above it.
  const talking = [...people, W.ents.get(W.you)].filter((e) => e?.said && now - e.saidAt < 3500 + e.said.length * 55).map((e) => { const p = e.id === W.you ? W : e; return [e, view.project(p.x, p.y, 1.75)]; }).sort((a, b) => a[1][1] - b[1][1]);
  const placed = []; for (const [e, [x, y]] of talking.reverse()) bubble(g, e, x, y, now, placed);
  for (const d of W.texts) { const k = (now - d.at) / 900, [x, y] = view.project(d.x, d.y, d.z + k); g.globalAlpha = Math.min(1, 2 - k * 2); label(g, d.text, x, y, d.color, 15); } g.globalAlpha = 1;
  if (quest) {
    const live = W.ents.get(quest.id), qx = live?.x ?? quest.x, qy = live?.y ?? quest.y, dist = Math.hypot(qx - W.x, qy - W.y);
    if (dist > 8 * view.zoom) {
      const a = Math.atan2(qy - W.y, qx - W.x) - view.yaw, R = Math.min(view.w, view.h) * 0.33, x = view.w / 2 + Math.cos(a) * R, y = view.h / 2 + Math.sin(a) * R * 0.8;
      g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#ff5a4a'; g.strokeStyle = '#17131f'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, 0); g.lineTo(-8, -9); g.lineTo(-3, 0); g.lineTo(-8, 9); g.closePath(); g.stroke(); g.fill(); g.restore();
      label(g, `${quest.name}, ${Math.round(dist)} tiles`, x, y + 24, '#ffd0c4', 12);
    }
  }
  if (W.fx & FX.BLIND) { const v = g.createRadialGradient(me[0], me[1], 40, me[0], me[1], Math.min(view.w, view.h) * 0.3); v.addColorStop(0, 'rgba(12,10,20,0)'); v.addColorStop(1, 'rgba(12,10,20,.94)'); g.fillStyle = v; g.fillRect(0, 0, view.w, view.h); }
  if (stats.max && W.hp / full < 0.35 && W.hp > 0 && !W.safe) { const v = g.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.35, view.w / 2, view.h / 2, view.h * 0.75); v.addColorStop(0, 'rgba(190,30,30,0)'); v.addColorStop(1, `rgba(190,30,30,${0.35 + Math.sin(now / 160) * 0.1})`); g.fillStyle = v; g.fillRect(0, 0, view.w, view.h); }

  panels.tick(now); ui.vitals(W.hp, W.mp); ui.countdown(t);
  if (now - mapAt > 100) { mapAt = now; ui.drawMap(false, view.yaw, quest); const v = W.map.vault; ui.setVaultNear(!!v && Math.hypot(v.x - W.x, v.y - W.y) < 2.9); }
  if (!$('#bigMap').hidden && now - mapBig > 400) { mapBig = now; ui.drawMap(true, 0, quest); }
}
// Small window for tests and debugging.
window.game = { draw, get world() { return world; }, get stats() { return stats; }, get traffic() { return { down, up }; }, send, view, mouse, keys, panels, ui, paused: false };
function loop(now) { if (!window.game.paused) draw(now); requestAnimationFrame(loop); }
if (!moveIn()) connect(); requestAnimationFrame(loop);
