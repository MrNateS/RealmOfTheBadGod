// Progress that belongs to the account: stars, permanent boosts, pets, the season and the shop.
import { KIND, FX, VFX } from '../shared/constants.js';
import { ITEMS } from '../shared/items.js';
import { CLASSES, STAT_LABEL } from '../shared/stats.js';
import { DUNGEONS } from '../shared/enemies.js';
import { PETS, MAX_PETS, PET_EVERY, petNeeds, petPower, foodValue, SHOP, MAX_SLOTS, MAX_VAULT, seasonAt, TRACK, TIER_POINTS, QUEST_POINTS, countStars, raiseLevel } from '../shared/progress.js';
import { dist2 } from '../shared/util.js';

const info = (p, text) => p.send({ t: 'chat', kind: 'info', text });
const free = (p) => p.inv.indexOf(null);

/** This month's progress; last month's is dropped. */
export function season(a, at = Date.now()) {
  const s = seasonAt(at); if (a.season?.id !== s.id) a.season = { id: s.id, pts: 0, done: {}, got: [] };
  return [s, a.season];
}
export function me(p) {
  const a = p.account, [, mine] = season(a);
  p.send({ t: 'me', fame: a.fame, best: a.best, reach: a.reach, raise: a.raise, pets: a.pets, pet: a.pet, season: mine, slots: a.slots, vaultSize: a.vault.length, guild: a.guild });
}

/** Something happened that a season quest may be counting. */
function count(p, on, points) {
  const [s, mine] = season(p.account); mine.pts += points;
  s.quests.forEach((q, i) => {
    const had = mine.done[i] ?? 0; if (q.on !== on || had >= q.n) return;
    mine.done[i] = had + 1; if (had + 1 < q.n) return;
    mine.pts += QUEST_POINTS; info(p, `Season quest done: ${q.text}. Press J to see your rewards.`); me(p);
  });
}
/** Player p helped defeat this enemy. */
export function defeated(p, e, w) {
  if (p.ai) return;
  const d = e.def; p.feats.kills = (p.feats.kills ?? 0) + 1;
  if (d.biome) count(p, `biome:${d.biome}`, d.xp >= 450 ? 3 : 0.5);
  else if (e.beacon !== undefined) count(p, 'beacon', 10);
  else if (d.role === 'hero') count(p, 'hero', 15);
  else if (d.role === 'encounter') count(p, 'encounter', 30);
}
/** The last boss of a dungeon fell and p was part of it. */
export function cleared(p, kind) {
  if (p.ai) return;
  const d = DUNGEONS[kind]; (p.feats.clears ??= {})[kind] = (p.feats.clears[kind] ?? 0) + 1;
  count(p, `clear:${kind}`, kind === 'castle' ? 60 : d.lvl === 20 ? 30 : 15);
  if (d?.raise !== undefined) {
    if (!p.maxed()) info(p, 'Clearing this with every stat at its limit would raise one of them for good.');
    else {
      const mine = (p.account.raise[p.cls] ??= {}), before = raiseLevel(mine[d.raise]), now = raiseLevel((mine[d.raise] = (mine[d.raise] ?? 0) + 1));
      if (now > before) { info(p, `Every ${CLASSES[p.cls].name.toLowerCase()} you play now has more ${STAT_LABEL[d.raise]}, for good. Step ${now} of 5.`); p.refresh(); p.sendStats(); p.world.vfx(VFX.LEVEL, p.x, p.y, 1.4); }
    }
  }
  me(p);
}
/** Keep the best fame and level this account has reached with a class. */
export function record(p) {
  if (p.ai) return;
  const a = p.account, fame = p.fame(); let news = false;
  if (p.level > (a.reach[p.cls] ?? 0)) {
    a.reach[p.cls] = p.level; news = true;
    for (const c of Object.values(CLASSES)) if (c.needs?.[0] === p.cls && c.needs[1] === p.level) info(p, `You unlocked the ${c.name.toLowerCase()}. ${c.blurb}`);
  }
  if (fame > (a.best[p.cls] ?? 0)) { a.best[p.cls] = fame; const n = countStars(a.best); if (n !== p.stars) { p.stars = n; p.ver++; news = true; info(p, `A new star for your ${CLASSES[p.cls].name.toLowerCase()}. You have ${n}.`); } }
  if (news) me(p);
}
/** What a character's life was worth beyond its fame: [[why, percent]]. */
export function legacy(p) {
  const out = [], c = p.feats.clears ?? {}, n = Object.keys(c).length;
  if (p.maxed()) out.push(['Every stat at its limit', 25]);
  if (n >= 5) out.push([`Cleared ${n} different places`, Math.min(30, n * 2)]);
  if (c.castle) out.push(['Defeated the Rad Deity', 15]);
  if (c.undercroft) out.push(['And again, below the castle', 20]);
  if (c.sanctum) out.push(['And a third time', 25]);
  if ((p.feats.kills ?? 0) >= 2000) out.push(['Two thousand creatures defeated', 10]);
  return out;
}

// ---------------------------------------------------------------------- pets ---
export function petStep(p, now) {
  const a = p.account, pet = a.pets?.[a.pet]; if (!pet || p.world.safe || now < p.petAt) return;
  const { does } = PETS[pet.s], n = petPower(does, pet.lvl); p.petAt = now + PET_EVERY[does];
  if (does === 'heal') { if (p.hp < p.max[0]) p.heal(n); }
  else if (does === 'mana') { if (!(p.fx & FX.QUIET)) p.mp = Math.min(p.max[1], p.mp + n); }
  else {
    let best = 36, foe = null; for (const e of p.world.near(p.x, p.y, 6)) if (e.kind === KIND.ENEMY && !(e.fx & FX.INVULN)) { const d = dist2(e.x, e.y, p.x, p.y); if (d < best) { best = d; foe = e; } }
    if (foe) p.world.hurtEnemy(foe, p, n);
  }
}
export function setPet(p) { const a = p.account, pet = a.pets?.[a.pet]; const b = pet ? pet.s + 1 : 0; if (b !== p.petByte) { p.petByte = b; if (p.world) p.ver++; } }
export function hatch(p, box) {
  const a = p.account, egg = ITEMS[box.list[box.i]]; if (!p.world.safe) return info(p, 'Eggs only hatch at the Hearth, where it is quiet.');
  if (a.pets.length >= MAX_PETS) return info(p, `You already have ${MAX_PETS} pets. Release one first.`);
  const all = PETS.map((x, i) => i).filter((i) => !PETS[i].rare || egg.rare), s = all[Math.floor(Math.random() * all.length)];
  box.list[box.i] = null; a.pets.push({ s, lvl: egg.rare ? 5 : 1, xp: 0, max: egg.rare ? 50 : 30 }); a.pet = a.pets.length - 1;
  setPet(p); p.world.vfx(VFX.HATCH, p.x, p.y, 1.2); info(p, `A ${PETS[s].name.toLowerCase()} hatched! It will follow you. Press B to feed it.`); p.moved(box); me(p);
}
function feed(p, slot) {
  const a = p.account, pet = a.pets[a.pet], id = Number.isInteger(slot) && slot >= 0 ? p.inv[slot] : null; if (!pet || id === null || id === undefined) return;
  const n = foodValue(id); if (!n) return info(p, 'It will not eat that.'); if (pet.lvl >= pet.max) return info(p, 'It is fully grown.');
  p.inv[slot] = null; pet.xp += n;
  while (pet.lvl < pet.max && pet.xp >= petNeeds(pet.lvl)) { pet.xp -= petNeeds(pet.lvl); pet.lvl++; } if (pet.lvl >= pet.max) pet.xp = 0;
  p.moved({ k: 'i' }); me(p);
}

// ---------------------------------------------------------------------- shop ---
function buy(p, i) {
  const a = p.account, s = Number.isInteger(i) ? SHOP[i] : null; if (!s) return;
  if (!p.world.safe) return info(p, 'The shop is at the Hearth.'); if (a.fame < s.fame) return info(p, `That costs ${s.fame} fame. You have ${a.fame}.`);
  if (s.item !== undefined) { const at = free(p); if (at < 0) return info(p, 'Your inventory is full.'); p.inv[at] = s.item; }
  else if (s.does === 'vault') { if (a.vault.length >= MAX_VAULT) return info(p, 'Your vault is as big as it gets.'); for (let k = 0; k < 8; k++) a.vault.push(null); }
  else { if (a.slots >= MAX_SLOTS) return info(p, 'You have every character slot already.'); a.slots++; }
  a.fame -= s.fame; info(p, `Bought: ${s.name}.`); p.moved({ k: 'i' }); p.sendStats(); me(p);
}
function claim(p, i) {
  const [, mine] = season(p.account), r = Number.isInteger(i) ? TRACK[i] : null; if (!r || mine.got.includes(i) || mine.pts < (i + 1) * TIER_POINTS) return;
  if (r.item !== undefined) { const at = free(p); if (at < 0) return info(p, 'Make room in your inventory first.'); p.inv[at] = r.item; } else p.account.fame += r.fame;
  mine.got.push(i); p.moved({ k: 'i' }); p.sendStats(); me(p);
}

/** Messages from the panels. True when it was one of ours. */
export function handle(p, m) {
  const a = p.account;
  switch (m.t) {
    case 'me': me(p); return true;
    case 'buy': buy(p, m.i); return true;
    case 'claim': claim(p, m.i); return true;
    case 'feed': feed(p, m.i); return true;
    case 'pet': if (m.i === -1 || a.pets[m.i]) { a.pet = m.i; setPet(p); p.save(); me(p); } return true;
    case 'release': if (Number.isInteger(m.i) && a.pets[m.i]) { a.pets.splice(m.i, 1); if (a.pet === m.i) a.pet = -1; else if (a.pet > m.i) a.pet--; setPet(p); p.save(); me(p); } return true;
  }
  return false;
}
