import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../shared/mapgen.js';
import { readFile } from 'node:fs/promises';
import { CLASSES } from '../shared/stats.js';
import { PROPS, canStand, isSolid } from '../shared/tiles.js';
import { ENEMIES, ATTACKS, BIOMES, DUNGEONS } from '../shared/enemies.js';
import { ITEMS, UT, HP_POT } from '../shared/items.js';
import { Writer, writeInput, readInput, readFrame, SPELL_VOLLEY, packAngle } from '../shared/protocol.js';
import { Store } from '../server/store.js';
import { Game } from '../server/game.js';

// Can you walk from a to b?
function reaches(m, a, b) {
  const seen = new Uint8Array(m.w * m.h), todo = [Math.floor(a.y) * m.w + Math.floor(a.x)];
  const goal = Math.floor(b.y) * m.w + Math.floor(b.x);
  while (todo.length) {
    const i = todo.pop(); if (i === goal) return true;
    for (const j of [i - 1, i + 1, i - m.w, i + m.w]) if (!seen[j] && !isSolid(m, j % m.w, Math.floor(j / m.w))) { seen[j] = 1; todo.push(j); }
  }
  return false;
}
test('realm maps are repeatable and every beacon is reachable', () => {
  for (const seed of [1, 99, 123456, 4000000000]) {
    const m = generate('realm', seed);
    assert.equal(m.sum, generate('realm', seed).sum);
    assert.equal(m.beacons.length, BIOMES.length);
    assert.ok(m.setpieces.length >= 5, `seed ${seed} has ${m.setpieces.length} set pieces`);
    assert.ok(canStand(m, m.spawn.x, m.spawn.y));
    for (const t of [...m.beacons, ...m.setpieces]) assert.ok(reaches(m, m.spawn, t), `seed ${seed}`);
  }
});
test('every dungeon boss room can be reached', () => {
  for (const key of Object.keys(DUNGEONS)) for (let seed = 0; seed < 60; seed++) {
    const m = generate(key, seed), r = m.rooms.at(-1);
    assert.ok(reaches(m, m.spawn, { x: r.x + 0.5, y: r.y + 0.5 }), `${key} ${seed}`);
  }
  const c = generate('castle', 1); assert.ok(reaches(c, c.spawn, c.boss));
});
test('ids fit their bytes on the network', () => {
  assert.ok(ATTACKS.length < SPELL_VOLLEY && ENEMIES.length < 256 && ITEMS.length < 255);
});
test('input survives encoding, and junk is refused', () => {
  const m = readInput(writeInput(new Writer(), 5000, 10.5, 20.25, [{ t: 4950, angle: packAngle(1) }]));
  assert.deepEqual(m, { viewT: 5000, x: 10.5, y: 20.25, shots: [{ t: 4950, angle: packAngle(1) }] });
  assert.equal(readInput(new Uint8Array(3)), null);
  assert.equal(readInput(new Uint8Array(9).fill(255)), null);
});

// A game whose clock the test controls.
function setup() {
  const store = new Store(':memory:'); const game = new Game(store); let t = 1000; game.clock = () => t;
  const run = (ms) => { for (const end = t + ms; t < end;) { t += 50; game.step(); } };
  const join = (cls, name) => {
    const ws = { json: [], bin: [], handlers: {}, on(k, f) { this.handlers[k] = f; }, send(d) { typeof d === 'string' ? this.json.push(JSON.parse(d)) : this.bin.push(d); }, close() {}, terminate() {} };
    game.connect(ws);
    const say = (m) => { ws.handlers.message(Buffer.from(JSON.stringify(m)), false); };
    say({ t: 'login' }); say({ t: 'name', name }); say({ t: 'create', cls });
    const c = [...game.byAccount.values()].at(-1);
    return { ws, say, c, get p() { return c.player; }, last: (k) => ws.json.filter((m) => m.t === k).at(-1) };
  };
  return { store, game, run, join, now: () => t };
}
test('a new player reaches the realm and sees frames', () => {
  const { game, run, join } = setup(), a = join('wizard', 'Tester');
  assert.equal(a.last('world').kind, 'hearth');
  run(500);
  const portal = [...a.p.world.portals.values()][0];
  a.p.x = portal.x; a.p.y = portal.y + 1; a.say({ t: 'enter', id: portal.id });
  assert.equal(a.last('world').kind, 'realm');
  run(1000);
  assert.ok(a.ws.bin.map(readFrame).some((f) => f.enter.some((e) => e.id === a.p.id)));
  assert.ok(game.realms[0].enemies.size > 300);
});
test('shots kill, experience is shared, and loot is private', () => {
  const { game, run, join } = setup(), a = join('wizard', 'Ann'), b = join('priest', 'Bob'), r = game.realms[0];
  for (const x of [a, b]) x.p.enter(r, r.map.spawn.x, r.map.spawn.y);
  const e = r.spawnEnemy('captain', a.p.x + 3, a.p.y); r.hurtEnemy(e, a.p, 99999);
  assert.ok(e.gone); assert.ok(a.p.xp > 0 && b.p.xp > 0);
  assert.ok([...r.bags.values()].every((bag) => bag.owner === null || bag.owner === a.p.account.id));
  run(200);
});
test('death is permanent and the vault survives', () => {
  const { store, game, join } = setup(), a = join('warrior', 'Doomed'), r = game.realms[0];
  a.p.account.vault[0] = 5; a.p.save(); a.p.enter(r, r.map.spawn.x, r.map.spawn.y); a.p.fameXp = 4000; a.p.safeUntil = 0;
  const acc = a.c.account; a.p.hurt({ dmg: 5000 }, 'a test');
  assert.equal(a.c.player, null); assert.equal(a.last('death').by, 'a test');
  assert.equal(store.chars(acc).length, 0); assert.equal(store.login(acc.token).vault[0], 5); assert.equal(store.login(acc.token).fame, 10);
});
test('speed hacks and wall walking are refused', () => {
  const { game, run, join } = setup(), a = join('wizard', 'Zoom'), r = game.realms[0];
  a.p.enter(r, r.map.spawn.x, r.map.spawn.y); run(100);
  const x = a.p.x; a.p.input({ viewT: game.now, x: x + 30, y: a.p.y, shots: [] });
  assert.equal(a.p.x, x); assert.ok(a.last('pos'));
});
test('a dash gives one burst of distance, then has to recharge', () => {
  const { game, run, join } = setup(), a = join('warrior', 'Dasher'), h = game.hearths[0]; run(100); a.p.enter(h, 24, 32); run(100);
  const hop = (d) => { const y = a.p.y; a.p.input({ viewT: game.now, x: a.p.x, y: y - d, shots: [] }); return y - a.p.y; };
  hop(0.5); run(100); assert.equal(hop(3.4), 0, 'too far without a dash');
  run(100); a.say({ t: 'dash' }); assert.ok(hop(3.4) > 3); run(100);
  a.say({ t: 'dash' }); assert.equal(hop(3.4), 0, 'still recharging');
  run(2100); hop(0.1); run(100); a.say({ t: 'dash' }); assert.ok(hop(3.4) > 3);
});
test('sentries shoot, clouds burn and slow, and a guard blocks then bursts', () => {
  const { game, run, join } = setup(), r = game.realms[0], a = join('tinker', 'Ada'), b = join('witch', 'Hex'), c = join('duelist', 'Fen');
  for (const e of [...r.enemies.values()]) r.removeEnt(e);
  const foe = (p) => { p.enter(r, r.map.spawn.x, r.map.spawn.y); run(100); const e = r.spawnEnemy('scarecrow', p.x + 2, p.y); e.hp = e.maxHp = 1e6; return e; };
  const cast = (x, e) => { x.say({ t: 'ability', x: e.x, y: e.y }); };
  let e = foe(a.p); cast(a, e); run(2500); assert.ok(e.hp < e.maxHp, 'sentry'); assert.equal(r.devices.size, 1); r.removeEnt(e);
  e = foe(b.p); cast(b, e); run(1000); assert.ok(e.hp < e.maxHp, 'cloud'); assert.ok(e.slowUntil > 0); r.removeEnt(e);
  e = foe(c.p); c.p.safeUntil = 0; cast(c, e); const hp = c.p.hp; c.p.hurt({ dmg: 90 }, 'x'); assert.equal(c.p.hp, hp); run(1500); assert.ok(e.hp < e.maxHp, 'burst');
  c.p.safeUntil = 0; c.p.hurt({ dmg: 50 }, 'x'); assert.ok(c.p.hp < hp);
  run(12000); assert.equal(r.devices.size, 0);
});
test('every enemy, prop and class has art, and every portal leads somewhere', async () => {
  const art = await readFile(new URL('../client/sprites.js', import.meta.url), 'utf8');
  for (const k of [...ENEMIES.map((e) => e.sprite ?? e.key), ...PROPS.filter(Boolean).map((p) => p.sprite), ...Object.keys(CLASSES), ...new Set(ITEMS.map((i) => i.kind))]) assert.match(art, new RegExp(`\\b${k}: '`), k);
  for (const e of ENEMIES) { if (e.portal) assert.ok(DUNGEONS[e.portal[0]], e.key); for (const l of e.loot) if (l.ut) assert.ok(UT[l.ut] >= 0, l.ut); }
});
test('items cannot be copied, worn by the wrong class, or pulled from afar', () => {
  const { game, join } = setup(), a = join('wizard', 'Thief'), p = a.p, sword = ITEMS.find((i) => i.kind === 'sword').id;
  p.inv[0] = sword; p.swap('i0', 'e0'); assert.equal(p.inv[0], sword);
  p.x = 24; p.y = 38; p.swap('i0', 'v0'); assert.equal(p.inv[0], sword);
  p.x = p.world.map.vault.x; p.y = p.world.map.vault.y + 1.5; p.swap('i0', 'v0');
  assert.equal(p.inv[0], null); assert.equal(p.account.vault[0], sword);
  p.swap('v0', 'v0'); p.swap('v99', 'i0'); p.swap('__proto__', 'i0'); assert.equal(p.account.vault[0], sword);
  const r = game.realms[0]; p.enter(r, r.map.spawn.x, r.map.spawn.y); r.spawnBag([HP_POT, sword], p.x, p.y, 0, null); p.watchGround();
  const pots = p.hpPots; p.swap('b0'); p.swap('b0'); assert.equal(p.hpPots, pots + 1);
  p.swap('b1'); assert.equal(p.inv[0], sword); assert.equal(p.bag.items[1], null);
});
test('a finished realm closes and moves everyone to the castle', () => {
  const { game, run, join } = setup(), a = join('priest', 'Closer'), r = game.realms[0];
  a.p.enter(r, r.map.spawn.x, r.map.spawn.y); a.p.max[0] = a.p.hp = 1e9; r.score = 1e9; run(1000);
  assert.ok(r.closing); assert.equal(game.realms.length, 2);
  run(121000); assert.equal(a.p.world.kind, 'castle'); assert.ok(!game.realms.includes(r));
  const w = a.p.world, god = [...w.enemies.values()].find((e) => e.def.key === 'badGod');
  a.p.x = w.map.boss.x; a.p.y = w.map.boss.y + 6; w.place(a.p); run(500);
  const hp = god.hp; w.hurtEnemy(god, a.p, 500); assert.equal(god.hp, hp, 'shielded while wardens live');
  for (const e of [...w.enemies.values()]) if (e.def.ward) { e.invulnUntil = 0; e.fx = 0; w.hurtEnemy(e, a.p, 1e9); }
  run(100); w.hurtEnemy(god, a.p, 500); assert.ok(god.hp < hp);
});
