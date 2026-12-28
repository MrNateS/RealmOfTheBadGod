import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, CLASS_KEYS } from '../shared/stats.js';
import { DEVICE, FX } from '../shared/constants.js';
import { ITEMS, UT, HP_POT, byKind } from '../shared/items.js';
import { DUNGEONS } from '../shared/enemies.js';
import { RAISES, STAR_GOALS, TRACK, seasonAt } from '../shared/progress.js';
import { readFrame } from '../shared/protocol.js';
import { World } from '../server/world.js';
import { newCharacter } from '../server/player.js';
import { cleared, defeated } from '../server/progress.js';
import { setup } from './setup.js';

const FIRST = Object.keys(CLASSES).filter((k) => !CLASSES[k].needs), LATER = Object.keys(CLASSES).filter((k) => CLASSES[k].needs);
const info = (a) => a.ws.json.filter((m) => m.kind === 'info').map((m) => m.text).join('\n');
const max = (p) => { p.level = 20; p.pots = Array(8).fill(999); p.refresh(); p.hp = p.max[0]; };

test('classes unlock by levelling, and every one can be reached from the first six', async () => {
  const { join } = await setup(), a = await join('wizard', 'Climber');
  a.say({ t: 'quit' }); a.say({ t: 'create', cls: 'archer' }); assert.equal(a.p, null, 'still locked');
  a.say({ t: 'play', id: a.c.account.chars[0].id }); while (a.p.level < 5) a.p.gainXp(1e6);
  assert.match(info(a), /unlocked the archer/); a.say({ t: 'quit' }); a.say({ t: 'create', cls: 'archer' }); assert.equal(a.p.cls, 'archer');
  const open = new Set(FIRST); for (let i = 0; i < 6; i++) for (const k of LATER) if (open.has(CLASSES[k].needs[0])) open.add(k);
  assert.equal(open.size, CLASS_KEYS.length); assert.equal(FIRST.length, 6);
});
test('every unlocked class can use its skill', async () => {
  const { game, run, join } = await setup(), r = game.realms[0], a = await join('wizard', 'Skilled'), acc = a.c.account;
  for (const e of [...r.enemies.values()]) r.removeEnt(e); r.spawnGroup = () => {};
  acc.slots = 99; const bosses = {};
  for (const cls of LATER) {
    a.c.budget = 40; a.say({ t: 'quit' }); acc.reach = Object.fromEntries(CLASS_KEYS.map((k) => [k, 20])); a.say({ t: 'create', cls }); const p = a.p; assert.equal(p.cls, cls);
    p.enter(r, r.map.spawn.x, r.map.spawn.y); max(p); p.hp = p.max[0] / 2; p.mp = p.max[1]; run(100);
    const e = r.spawnEnemy('scarecrow', p.x + 2.5, p.y); e.hp = e.maxHp = 1e6; run(50); const mp = p.mp, hp = p.hp, x = p.x;
    a.say({ t: 'ability', x: e.x, y: e.y }); assert.ok(p.mp < mp, `${cls} paid for it`);
    const seen = { fx: 0, own: p.fx, devices: [...r.devices].map((d) => d.type) }; for (let i = 0; i < 40; i++) { run(50); seen.fx |= e.fx; seen.own |= p.fx; }
    const hurt = e.hp < e.maxHp, slowed = e.slowUntil > 0;
    const ok = { archer: hurt && seen.fx & FX.PARALYZED, knight: hurt && seen.fx & FX.STUNNED, rogue: seen.own & FX.INVISIBLE, stormcaller: hurt, trapper: hurt && slowed, mystic: seen.fx & FX.STASIS, paladin: p.hp > hp && seen.own & FX.DAMAGING,
      necromancer: hurt && p.hp > hp, druid: seen.own & FX.BEAST && seen.own & FX.ARMORED, bard: seen.own & FX.INSPIRED, ninja: hurt && seen.own & FX.SWIFT, trickster: p.x > x && seen.devices.includes(DEVICE.DECOY), ronin: hurt && seen.fx & FX.BROKEN, blademaster: hurt && p.x > x }[cls];
    bosses[cls] = !!ok; r.removeEnt(e);
  }
  assert.deepEqual(bosses, Object.fromEntries(LATER.map((k) => [k, true])));
});
test('enemies lose sight of someone invisible, and shoot at a decoy', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Ghost'), r = game.realms[0], p = a.p;
  for (const e of [...r.enemies.values()]) r.removeEnt(e); r.spawnGroup = () => {};
  p.enter(r, r.map.spawn.x, r.map.spawn.y); const shots = () => { r.volleys.length = 0; let n = 0; for (let i = 0; i < 60; i++) { p.hp = p.max[0]; run(50); n += r.volleys.length; r.volleys.length = 0; } return n; };
  r.spawnEnemy('pirate', p.x + 4, p.y); assert.ok(shots() > 0, 'shoots when it sees you');
  p.addFx(FX.INVISIBLE, 1e6); run(1000); assert.equal(shots(), 0);
  r.spawnDevice(DEVICE.DECOY, p, p.x, p.y, 1e6, { look: 0, hpByte: 0 }); assert.ok(shots() > 0, 'the decoy draws fire');
});
test('trades swap items exactly once, and any change takes back an answer', async () => {
  const { game, join } = await setup(), a = await join('wizard', 'Ann'), b = await join('priest', 'Bob'), c = await join('witch', 'Cat');
  const [x, y, z] = [byKind('bow', 3), byKind('sword', 2), byKind('ring', 1)]; a.p.inv[0] = x; a.p.inv[1] = z; b.p.inv[4] = y;
  const count = (id) => [a, b, c].reduce((n, q) => n + q.p.inv.filter((k) => k === id).length, 0);
  const start = () => { a.say({ t: 'trade', id: b.p.id }); assert.equal(b.last('ask').from, 'Ann'); b.say({ t: 'trade', id: a.p.id }); assert.ok(a.p.trade && a.p.trade === b.p.trade); };
  start(); c.say({ t: 'trade', id: a.p.id }); assert.equal(c.p.trade ?? null, null);
  a.say({ t: 'offer', slots: [0, 0, 99, -1, 3, 'x'] }); assert.deepEqual(a.last('trade').offer, [0]);
  b.say({ t: 'offer', slots: [4] }); const rev = b.last('trade').rev; b.say({ t: 'agree', rev });
  a.say({ t: 'offer', slots: [] }); a.say({ t: 'agree', rev }); assert.ok(a.p.trade, 'an old answer does not count'); assert.equal(count(x), 1); assert.equal(b.p.inv[4], y);
  // Moving an item calls it off.
  a.p.swap('i0', 'i5'); assert.equal(a.p.trade, null); assert.equal(b.p.trade, null); assert.equal(a.p.inv[5], x);
  start(); a.say({ t: 'offer', slots: [5] }); b.say({ t: 'offer', slots: [4] }); const now = b.last('trade').rev; a.say({ t: 'agree', rev: now }); b.say({ t: 'agree', rev: now }); b.say({ t: 'agree', rev: now });
  assert.ok(b.p.inv.includes(x) && a.p.inv.includes(y)); assert.deepEqual([count(x), count(y), count(z)], [1, 1, 1]);
  // A full bag refuses instead of losing anything.
  b.p.inv = b.p.inv.map((k) => k ?? HP_POT); start(); a.say({ t: 'offer', slots: [a.p.inv.indexOf(y)] }); const r2 = a.last('trade').rev; a.say({ t: 'agree', rev: r2 }); b.say({ t: 'agree', rev: r2 }); assert.equal(count(y), 1); assert.ok(a.p.trade);
  // Leaving calls it off too.
  a.ws.handlers.close(); assert.equal(b.p.trade, null); game.stop();
});
test('guilds are founded, joined, ranked, talk among themselves and outlive a restart', async () => {
  const { store, game, run, join, settle } = await setup(), a = await join('wizard', 'Ann'), b = await join('priest', 'Bob'), c = await join('witch', 'Cat');
  a.say({ t: 'guildNew', name: 'Night Owls' }); await settle(); assert.equal(a.c.account.guild, null, 'costs fame');
  a.c.account.fame = 150; a.say({ t: 'guildNew', name: '<b>' }); await settle(); assert.equal(a.c.account.guild, null); a.say({ t: 'guildNew', name: 'Night Owls' }); await settle();
  assert.equal(a.c.account.guild.rank, 2); assert.equal(a.c.account.fame, 50);
  c.c.account.fame = 500; c.say({ t: 'guildNew', name: 'night owls' }); await settle(); assert.equal(c.c.account.guild, null, 'name taken'); assert.equal(c.c.account.fame, 500);
  b.say({ t: 'guildJoin' }); assert.equal(b.c.account.guild, null); a.say({ t: 'guildAdd', id: b.p.id }); b.say({ t: 'guildJoin' }); assert.equal(b.c.account.guild.name, 'Night Owls');
  b.say({ t: 'guildRank', name: 'Ann', to: 'out' }); assert.ok(a.c.account.guild, 'cannot remove someone above you');
  run(1000); a.say({ t: 'chat', text: 'secret plans', guild: true }); assert.equal(b.last('chat').text, 'secret plans'); assert.ok(!c.ws.json.some((m) => m.text === 'secret plans'));
  run(200); assert.ok(c.ws.bin.map(readFrame).some((f) => f.enter.some((e) => e.guild === 'Night Owls')));
  a.say({ t: 'guildLeave' }); assert.equal(b.c.account.guild.rank, 2, 'leadership passes on'); assert.equal((await store.db.get('g:night owls')).members.length, 1); game.stop();
});
test('pets hatch at the Hearth, eat, grow and help', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Keeper'), p = a.p, acc = a.c.account;
  p.inv[0] = UT.goldEgg; p.inv[1] = byKind('staff', 5); a.say({ t: 'use', ref: 'i0' }); assert.equal(p.inv[0], null); assert.equal(acc.pets.length, 1); assert.ok(p.petByte > 0);
  const lvl = acc.pets[0].lvl; a.say({ t: 'feed', i: 1 }); assert.equal(p.inv[1], null); assert.ok(acc.pets[0].lvl > lvl); a.say({ t: 'feed', i: 1 }); a.say({ t: 'feed', i: 99 });
  acc.pets[0].s = 0; p.enter(game.realms[0], game.realms[0].map.spawn.x, game.realms[0].map.spawn.y); max(p); p.safeUntil = 1e12; p.fxUntil.clear(); p.hp = 10; run(100); const hp = p.hp; run(3100); assert.ok(p.hp - hp > 20);
  a.say({ t: 'release', i: 0 }); assert.equal(acc.pets.length, 0); assert.equal(p.petByte, 0);
});
test('stars, the shop, season quests and rewards', async () => {
  const { join } = await setup(), a = await join('wizard', 'Star'), p = a.p, acc = a.c.account; p.level = 20; p.refresh();
  p.gainXp(400 * STAR_GOALS[1]); assert.equal(p.stars, 2);
  acc.fame = 300; a.say({ t: 'buy', i: 5 }); assert.equal(acc.slots, 4); a.say({ t: 'buy', i: 5 }); assert.equal(acc.slots, 4, 'not enough fame'); acc.fame = 150; const n = acc.vault.length; a.say({ t: 'buy', i: 4 }); assert.equal(acc.vault.length, n + 8); assert.equal(acc.fame, 0); a.say({ t: 'buy', i: -1 }); a.say({ t: 'buy', i: 'x' });
  const q = seasonAt(Date.now()).quests[4]; for (let i = 0; i < q.n; i++) defeated(p, { def: { xp: 1 }, beacon: 1 }); assert.equal(acc.season.done[4], q.n); assert.ok(acc.season.pts >= 100);
  a.say({ t: 'claim', i: 0 }); assert.equal(acc.fame, TRACK[0].fame); a.say({ t: 'claim', i: 0 }); a.say({ t: 'claim', i: 11 }); assert.equal(acc.fame, TRACK[0].fame, 'only once');
  for (let id = 0; id < 24; id++) { const s = seasonAt(Date.UTC(2026, id, 15)); assert.ok(s.quests.every((x) => x.text && !x.text.includes('undefined'))); assert.ok(s.ends > Date.UTC(2026, id, 15)); }
});
test('permanent boosts need a maxed character and pass to the next one', async () => {
  const { join } = await setup(), a = await join('wizard', 'Raiser'), [key, stat] = RAISES[2]; assert.equal(RAISES.length, 8); assert.equal(new Set(RAISES.map((x) => x[1])).size, 8);
  cleared(a.p, key); assert.deepEqual(a.c.account.raise, {}); max(a.p); const v = a.p.max[stat]; cleared(a.p, key); assert.equal(a.p.max[stat], v + 1);
  a.say({ t: 'quit' }); a.say({ t: 'create', cls: 'wizard' }); assert.equal(a.p.max[stat], CLASSES.wizard.base[stat] + (ITEMS[a.p.equip[0]].bonus?.att ?? 0) + (ITEMS[a.p.equip[2]].bonus?.att ?? 0) + 1);
});
test('the way to the second and third final fights opens only after he falls', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Finalist'), p = a.p, god = (q) => { q.hurt = () => {}; };
  god(p); const castle = game.add(new World(game, 'castle', 7, { name: 'c' })); p.enter(castle, castle.map.boss.x, castle.map.boss.y + 5);
  p.inv[0] = UT.invite; a.say({ t: 'use', ref: 'i0' }); assert.equal(p.inv[0], UT.invite, 'kept, too early');
  const kill = (w, pick) => { for (let i = 0; i < 30; i++) for (const e of [...w.enemies.values()]) if (pick(e)) { e.invulnUntil = 0; e.fx &= ~FX.INVULN; w.hurtEnemy(e, p, 1e9); run(50); } };
  const next = async (w, item, to) => {
    for (let i = 0; i < 400 && !w.fallen; i++) { kill(w, () => true); run(200); } assert.ok(w.fallen, `${w.kind} can be won`);
    p.x = w.fallen.x; p.y = w.fallen.y; w.place(p); p.inv[0] = item; a.say({ t: 'use', ref: 'i0' }); assert.equal(p.inv[0], null); run(1000);
    const door = [...w.portals.values()].find((o) => o.name === DUNGEONS[to].name); assert.ok(door); p.x = door.x; p.y = door.y; w.place(p); a.say({ t: 'enter', id: door.id }); assert.equal(p.world.kind, to); return p.world;
  };
  const under = await next(castle, UT.invite, 'undercroft'); assert.ok(p.feats.clears.castle);
  const key = ITEMS.find((i) => i.opens === 'sanctum').id, top = await next(under, key, 'sanctum'); for (let i = 0; i < 400 && !top.fallen; i++) { kill(top, () => true); run(200); } assert.ok(top.fallen); assert.ok(p.feats.clears.sanctum);
});
test('a dungeon with several bosses is only cleared when the last one falls', async () => {
  const { game, run, join } = await setup(), a = await join('wizard', 'Tomber'), p = a.p; p.hurt = () => {}; const w = game.add(new World(game, 'tomb', 3, {})), all = [...w.enemies.values()].filter((e) => e.def.role === 'boss'); assert.ok(all.length > 1);
  for (const [i, e] of all.entries()) { p.enter(w, e.x, e.y); w.hurtEnemy(e, p, 1e9); run(50); assert.equal(p.feats.clears?.tomb ?? 0, i === all.length - 1 ? 1 : 0); }
});
test('accounts from before this version load with everything they had', async () => {
  const { store, connect } = await setup(), fresh = await connect(), { token, id } = fresh.c.account; fresh.ws.handlers.close();
  const { feats, ...witch } = newCharacter('witch'); assert.ok(feats); const vault = Array(16).fill(null); vault[2] = 5;
  store.db.put(`a:${id}`, { v: 9, name: 'Elder', fame: 77, vault, next: 2, chars: [{ id: 1, cls: 'witch', ...witch, level: 20 }] });
  const a = await connect(token); a.say({ t: 'play', id: 1 }); const acc = a.c.account;
  assert.equal(a.p.level, 20); assert.equal(acc.fame, 77); assert.equal(acc.vault[2], 5); assert.equal(acc.slots, 3); assert.equal(acc.reach.witch, 20); assert.deepEqual(a.last('me').pets, []);
});
