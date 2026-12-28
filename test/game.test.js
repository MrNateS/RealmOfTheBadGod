import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../shared/mapgen.js';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { CLASSES } from '../shared/stats.js';
import { PROPS, canStand, isSolid } from '../shared/tiles.js';
import { ENEMIES, ATTACKS, BIOMES, DUNGEONS } from '../shared/enemies.js';
import { ITEMS, UT, HP_POT } from '../shared/items.js';
import { Writer, writeInput, readInput, readFrame, SKILL_VOLLEY, packAngle } from '../shared/protocol.js';
import { PETS } from '../shared/progress.js';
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
  assert.ok(ATTACKS.length < SKILL_VOLLEY && ENEMIES.length < 256 && ITEMS.length < 65535);
});
test('input survives encoding, and junk is refused', () => {
  const m = readInput(writeInput(new Writer(), 5000, 10.5, 20.25, [{ t: 4950, angle: packAngle(1) }]));
  assert.deepEqual(m, { viewT: 5000, x: 10.5, y: 20.25, shots: [{ t: 4950, angle: packAngle(1) }] });
  assert.equal(readInput(new Uint8Array(3)), null);
  assert.equal(readInput(new Uint8Array(9).fill(255)), null);
});

// A game whose clock the test controls.
async function setup(opts = {}, ai = 0) {
  const store = await new Store(opts).open(), game = new Game(store, { ai }); let t = 1000; game.clock = () => t; clearInterval(store.db.timer);
  const run = (ms) => { for (const end = t + ms; t < end;) { t += 50; game.step(); } };
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const connect = async (token, seal) => {
    const ws = { json: [], bin: [], handlers: {}, on(k, f) { this.handlers[k] = f; }, send(d) { typeof d === 'string' ? this.json.push(JSON.parse(d)) : this.bin.push(d); }, close(code) { this.closed = code; }, terminate() {} };
    game.connect(ws);
    const say = (m) => { ws.handlers.message(Buffer.from(JSON.stringify(m)), false); }, last = (k) => ws.json.filter((m) => m.t === k).at(-1);
    say({ t: 'login', token }); await settle(); if (last('seal?')) { say({ t: 'login', token, seal: seal ?? null }); await settle(); }
    const c = [...game.byAccount.values()].find((x) => x.ws === ws);
    return { ws, say, c, get p() { return c.player; }, last };
  };
  const join = async (cls, name) => { const a = await connect(); a.say({ t: 'name', name }); await settle(); a.say({ t: 'create', cls }); return a; };
  return { store, game, run, join, connect, settle, now: () => t };
}
test('a new player reaches the realm and sees frames', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Tester');
  assert.equal(a.last('world').kind, 'hearth');
  run(500);
  const portal = [...a.p.world.portals.values()][0];
  a.p.x = portal.x; a.p.y = portal.y + 1; a.say({ t: 'enter', id: portal.id });
  assert.equal(a.last('world').kind, 'realm');
  run(1000);
  assert.ok(a.ws.bin.map(readFrame).some((f) => f.enter.some((e) => e.id === a.p.id)));
  assert.ok(game.realms[0].enemies.size > 300);
});
test('shots kill, experience is shared, and loot is private', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Ann'), b = await join('priest', 'Bob'), r = game.realms[0];
  for (const x of [a, b]) x.p.enter(r, r.map.spawn.x, r.map.spawn.y);
  const e = r.spawnEnemy('captain', a.p.x + 3, a.p.y); r.hurtEnemy(e, a.p, 99999);
  assert.ok(e.gone); assert.ok(a.p.xp > 0 && b.p.xp > 0);
  assert.ok([...r.bags.values()].every((bag) => bag.owner === null || bag.owner === a.p.account.id));
  run(200);
});
test('death is permanent and the vault survives', async () => {
  const { store, game, join } = await setup(), a = await join('warrior', 'Doomed'), r = game.realms[0];
  a.p.account.vault[0] = 5; a.p.save(); a.p.enter(r, r.map.spawn.x, r.map.spawn.y); a.p.fameXp = 4000; a.p.safeUntil = 0;
  const acc = a.c.account; a.p.hurt({ dmg: 5000 }, 'a test');
  assert.equal(a.c.player, null); assert.equal(a.last('death').by, 'a test');
  const saved = await store.login(acc.token); assert.equal(saved.chars.length, 0); assert.equal(saved.vault[0], 5); assert.equal(saved.fame, 10); assert.equal(store.top[0].name, 'Doomed');
});
test('speed hacks and wall walking are refused', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Zoom'), r = game.realms[0];
  a.p.enter(r, r.map.spawn.x, r.map.spawn.y); run(100);
  const x = a.p.x; a.p.input({ viewT: game.now, x: x + 30, y: a.p.y, shots: [] });
  assert.equal(a.p.x, x); assert.ok(a.last('pos'));
});
test('a dash gives a burst of distance, twice, then has to recharge', async () => {
  const { game, run, join } = await setup(), a = await join('warrior', 'Dasher'), h = game.hearths[0]; run(100); a.p.enter(h, 24, 32); run(100);
  const hop = (d) => { const y = a.p.y; a.p.input({ viewT: game.now, x: a.p.x, y: y - d, shots: [] }); return y - a.p.y; };
  hop(0.5); run(100); assert.equal(hop(3.4), 0, 'too far without a dash');
  run(100); a.say({ t: 'dash' }); assert.ok(hop(3.4) > 3); run(100);
  a.say({ t: 'dash' }); assert.ok(hop(3.4) > 3, 'second charge'); run(100);
  const y = a.p.dashes; a.say({ t: 'dash' }); assert.equal(a.p.dashes, y, 'both used');
  run(600); a.say({ t: 'dash' }); assert.equal(a.p.dashes, y, 'a charge takes a full second');
  run(1500); hop(0.1); run(100); a.say({ t: 'dash' }); assert.ok(hop(-3.4) < -3);
});
test('nothing hits you during a dash, and shots hit again right after', async () => {
  const { game, run, join } = await setup(), a = await join('warrior', 'Dodger'), r = game.realms[0], p = a.p;
  p.enter(r, r.map.spawn.x, r.map.spawn.y); run(3000); r.volleys.length = 0; r.step = () => {};
  const at = (from, to, dash) => {   // one shot sitting on the player from `from` to `to`
    r.volleys = [{ a: { n: 1, speed: 0, life: 1e6, size: 1, dmg: 50 }, x: p.x, y: p.y, t: 0, seq: 1e6 + from, cos: [1], sin: [0], life: [1e9], by: 'a test' }];
    if (dash) p.dash(from); const hp = p.hp; r.hitTest(p, from, to, p.x, p.y); return hp - p.hp;
  };
  const t = game.now;
  assert.ok(at(t, t + 100) > 0, 'hit when not dashing');
  p.hp = p.max[0]; assert.equal(at(t - 200, t - 60, true), 0, 'untouched mid-dash');
  assert.ok(at(t - 20, t + 80) > 0, 'hit again afterwards');
  r.volleys = []; r.step = undefined; game.stop();
});
test('sentries shoot, clouds burn and slow, and a guard blocks then bursts', async () => {
  const { game, run, join } = await setup(), r = game.realms[0], a = await join('tinker', 'Ada'), b = await join('witch', 'Hex'), c = await join('duelist', 'Fen');
  for (const e of [...r.enemies.values()]) r.removeEnt(e);
  const foe = (p) => { p.enter(r, r.map.spawn.x, r.map.spawn.y); run(100); const e = r.spawnEnemy('scarecrow', p.x + 2, p.y); e.hp = e.maxHp = 1e6; return e; };
  const cast = (x, e) => { x.say({ t: 'ability', x: e.x, y: e.y }); };
  let e = foe(a.p); cast(a, e); run(2500); assert.ok(e.hp < e.maxHp, 'sentry'); assert.equal(r.devices.size, 1); r.removeEnt(e);
  e = foe(b.p); cast(b, e); run(1000); assert.ok(e.hp < e.maxHp, 'cloud'); assert.ok(e.slowUntil > 0); r.removeEnt(e);
  e = foe(c.p); c.p.safeUntil = 0; cast(c, e); const hp = c.p.hp; c.p.hurt({ dmg: 90 }, 'x'); assert.equal(c.p.hp, hp); run(1500); assert.ok(e.hp < e.maxHp, 'burst');
  c.p.safeUntil = 0; c.p.hurt({ dmg: 50 }, 'x'); assert.ok(c.p.hp < hp);
  run(12000); assert.equal(r.devices.size, 0);
});
test('characters survive a restart, and a sealed browser copy survives losing the database', async () => {
  const file = joinPath(tmpdir(), `badgod-${process.pid}.jsonl`), secret = 'test', first = await setup({ file, secret }), a = await first.join('witch', 'Keeper');
  for (let i = 0; i < 40; i++) a.p.gainXp(1e6); a.p.account.vault[3] = 7; a.p.save(); const { token } = a.c.account, seal = first.store.seal(a.c.account), level = a.p.level; assert.ok(level > 1);
  await first.game.stop(); assert.equal(a.ws.closed, 1012);
  const again = await setup({ file, secret }), b = await again.connect(token); assert.equal(b.last('lobby').name, 'Keeper'); assert.equal(b.last('lobby').chars[0].level, level); await again.game.stop();
  await rm(file); const lost = await setup({ secret }), c = await lost.connect(token, seal); assert.equal(c.last('lobby').chars[0].level, level); assert.equal(c.c.account.vault[3], 7);
  const forged = seal.replace(/^./, (x) => (x === 'e' ? 'f' : 'e')), d = await (await setup({ secret })).connect(token, forged); assert.equal(d.last('lobby').chars.length, 0);
  const thief = await (await setup({ secret })).connect('0'.repeat(48), seal); assert.equal(thief.last('lobby').chars.length, 0);
});
test('AI players fight, level, chat, answer and leave when nobody is around', async () => {
  const { game, run, join, settle } = await setup({}, 18), a = await join('wizard', 'Human'); void settle;
  run(60000); assert.equal(game.crowd.active >= 14, true); assert.ok(a.ws.json.some((m) => m.t === 'chat' && m.ai), 'banter');
  assert.ok([...game.realms[0].players.values()].some((p) => p.ai), 'some went hunting');
  const before = a.ws.json.length; a.say({ t: 'chat', text: 'hello tansy, where is the foundry?' }); run(12000);
  assert.ok(a.ws.json.slice(before).some((m) => m.t === 'chat' && m.from === 'Tansy' && /Foundry/.test(m.text)));
  a.say({ t: 'chat', text: 'marrow follow me', all: true }); run(8000); assert.equal(game.crowd.minds[0].leader, a.p);
  const xp = game.crowd.minds.reduce((n, m) => n + (m.p?.xp ?? 0) + (m.p?.fameXp ?? 0), 0); assert.ok(xp > 0, 'earned experience');
  a.ws.handlers.close(); run(200); assert.equal(game.crowd.active, 0);
});
test('every enemy, prop and class has art, and every portal leads somewhere', async () => {
  const art = (await Promise.all(['sprites', 'art'].map((f) => readFile(new URL(`../client/${f}.js`, import.meta.url), 'utf8')))).join('\n');
  for (const k of [...ENEMIES.map((e) => e.sprite ?? e.key), ...PROPS.filter(Boolean).map((p) => p.sprite), ...Object.keys(CLASSES), ...PETS.map((p) => p.sprite), ...new Set(ITEMS.map((i) => i.kind))]) assert.match(art, new RegExp(`\\b${k}: '`), k);
  for (const [k, d] of Object.entries(DUNGEONS)) if (d.layout !== 'arena') assert.ok(ENEMIES.some((e) => e.portal?.[0] === k), `nothing opens ${k}`);
  for (const e of ENEMIES) { if (e.portal) assert.ok(DUNGEONS[e.portal[0]], e.key); for (const l of e.loot) if (l.ut) assert.ok(UT[l.ut] >= 0, l.ut); }
});
test('items cannot be copied, worn by the wrong class, or pulled from afar', async () => {
  const { game, join } = await setup(), a = await join('wizard', 'Thief'), p = a.p, sword = ITEMS.find((i) => i.kind === 'sword').id;
  p.inv[0] = sword; p.swap('i0', 'e0'); assert.equal(p.inv[0], sword);
  p.x = 24; p.y = 38; p.swap('i0', 'v0'); assert.equal(p.inv[0], sword);
  p.x = p.world.map.vault.x; p.y = p.world.map.vault.y + 1.5; p.swap('i0', 'v0');
  assert.equal(p.inv[0], null); assert.equal(p.account.vault[0], sword);
  p.swap('v0', 'v0'); p.swap('v99', 'i0'); p.swap('__proto__', 'i0'); assert.equal(p.account.vault[0], sword);
  const r = game.realms[0]; p.enter(r, r.map.spawn.x, r.map.spawn.y); r.spawnBag([HP_POT, sword], p.x, p.y, 0, null); p.watchGround();
  const pots = p.hpPots; p.swap('b0'); p.swap('b0'); assert.equal(p.hpPots, pots + 1);
  p.swap('b1'); assert.equal(p.inv[0], sword); assert.equal(p.bag.items[1], null);
});
test('a finished realm closes and moves everyone to the castle', async () => {
  const { game, run, join } = await setup(), a = await join('priest', 'Closer'), r = game.realms[0];
  a.p.enter(r, r.map.spawn.x, r.map.spawn.y); a.p.max[0] = a.p.hp = 1e9; r.score = 1e9; run(1000);
  assert.ok(r.closing); assert.equal(game.realms.length, 2);
  run(121000); assert.equal(a.p.world.kind, 'castle'); assert.ok(!game.realms.includes(r));
  const w = a.p.world, god = [...w.enemies.values()].find((e) => e.def.key === 'radDeity');
  a.p.x = w.map.boss.x; a.p.y = w.map.boss.y + 6; w.place(a.p); run(500);
  const hp = god.hp; w.hurtEnemy(god, a.p, 500); assert.equal(god.hp, hp, 'shielded while wardens live');
  for (const e of [...w.enemies.values()]) if (e.def.ward) { e.invulnUntil = 0; e.fx = 0; w.hurtEnemy(e, a.p, 1e9); }
  run(100); w.hurtEnemy(god, a.p, 500); assert.ok(god.hp < hp);
});
test('the radio is in step for everyone and has every song it lists', async () => {
  const { STATIONS } = await import('../client/stations.js'), { existsSync } = await import('node:fs');
  globalThis.addEventListener ??= () => {};
  const { playing } = await import('../client/radio.js');
  assert.equal(STATIONS.length, 10);
  for (const s of STATIONS) {
    s.songs.forEach((_, i) => assert.ok(existsSync(new URL(`../client/public/radio/${s.id}-${i + 1}.webm`, import.meta.url)), `${s.id} ${i + 1}`));
    const total = s.songs.reduce((n, x) => n + x[1], 0);
    assert.deepEqual(playing(s, 0), { i: 0, at: 0 }); assert.equal(playing(s, s.songs[0][1] + 5).i, 1); assert.equal(playing(s, total * 3 + 2).i, 0);
  }
});
