// Every item is generated from a few tier tables, so balance lives in one place.
// Item ids are positions in ITEMS and are stored in saves: only append new items.

const T = 7; // tiers 0..6
const NAMES = {
  staff: ['Kindling Staff', 'Ember Staff', 'Comet Staff', 'Stormcall Staff', 'Hollow Star Staff', 'Riftglass Staff', 'Staff of Last Light'],
  wand: ['Willow Wand', 'Frost Wand', 'Sunthread Wand', 'Oracle Wand', 'Moonpiercer Wand', 'Wand of Quiet Hours', 'Wand of First Dawn'],
  sword: ['Short Sword', 'Broad Sword', 'Knight Sword', 'Crimson Blade', 'Titan Sword', 'Skysplitter', 'Oathkeeper'],
  robe: ['Linen Robe', 'Apprentice Robe', 'Adept Robe', 'Moonweave Robe', 'Archmage Robe', 'Starwoven Robe', 'Robe of the Deep Sky'],
  heavy: ['Rusty Mail', 'Chain Mail', 'Iron Plate', 'Steel Plate', 'Warden Plate', 'Dragonbone Plate', 'Plate of the Old Kings'],
  spell: ['Spark Spell', 'Flare Spell', 'Nova Spell', 'Cataclysm Spell'],
  tome: ['Healing Tome', 'Mending Tome', 'Radiant Tome', 'Tome of Renewal'],
  helm: ['Iron Helm', 'Marching Helm', 'War Helm', 'Helm of the Vanguard'],
};
export const ITEMS = [];
const add = (it) => { it.id = ITEMS.length; ITEMS.push(it); return it.id; };

for (let t = 0; t < T; t++) {
  add({ kind: 'staff', slot: 0, tier: t, name: NAMES.staff[t], shot: { n: 2, arc: 0, wave: 0.45, speed: 18, life: 475, size: 0.5, min: 12 + t * 8, max: 24 + t * 12 } });
  add({ kind: 'wand', slot: 0, tier: t, name: NAMES.wand[t], shot: { n: 1, arc: 0, wave: 0, speed: 18, life: 500, size: 0.5, min: 22 + t * 14, max: 40 + t * 20 } });
  add({ kind: 'sword', slot: 0, tier: t, name: NAMES.sword[t], shot: { n: 1, arc: 0, wave: 0, speed: 11, life: 350, size: 0.8, min: 45 + t * 27, max: 75 + t * 33 } });
  add({ kind: 'robe', slot: 2, tier: t, name: NAMES.robe[t], bonus: { def: 1 + t * 2, mp: t * 10, att: t >> 1 } });
  add({ kind: 'heavy', slot: 2, tier: t, name: NAMES.heavy[t], bonus: { def: 4 + t * 3, hp: t * 8 } });
}
for (let t = 0; t < 4; t++) {
  add({ kind: 'spell', slot: 1, tier: t, name: NAMES.spell[t], mp: 40 + t * 12, spell: { n: 16, min: 25 + t * 35, max: 40 + t * 50 } });
  add({ kind: 'tome', slot: 1, tier: t, name: NAMES.tome[t], mp: 50 + t * 12, heal: 50 + t * 35, radius: 4.5 + t * 0.4 });
  add({ kind: 'helm', slot: 1, tier: t, name: NAMES.helm[t], mp: 50 + t * 6, buffMs: 3000 + t * 900, radius: 4 + t * 0.4 });
}
const RINGS = [['hp', 'Vigor', 20], ['mp', 'Focus', 20], ['att', 'Might', 2], ['def', 'Guard', 2], ['spd', 'Haste', 2], ['dex', 'Precision', 2]];
for (let t = 0; t < 4; t++)
  for (const [stat, name, v] of RINGS)
    add({ kind: 'ring', slot: 3, tier: t, name: `${['Minor', 'Fine', 'Grand', 'Royal'][t]} Ring of ${name}`, bonus: { [stat]: v * (t + 1) } });

export const HP_POT = add({ kind: 'potion', name: 'Health Potion', heal: 100, desc: 'Restores 100 health.' });
export const MP_POT = add({ kind: 'potion', name: 'Magic Potion', mana: 100, desc: 'Restores 100 magic.' });
export const STAT_POTS = {};
for (const [i, s, name] of [[0, 'hp', 'Life'], [1, 'mp', 'Mana'], [2, 'att', 'Attack'], [3, 'def', 'Defense'], [4, 'spd', 'Speed'], [5, 'dex', 'Dexterity'], [6, 'vit', 'Vitality'], [7, 'wis', 'Wisdom']])
  STAT_POTS[s] = add({ kind: 'potion', name: `Essence of ${name}`, stat: i, amount: i < 2 ? 5 : 1, desc: `Permanently raises ${name.toLowerCase()} by ${i < 2 ? 5 : 1}, up to your class limit.` });

// Rare untiered items with unusual behavior instead of plain upgrades.
export const UT = {
  cutlass: add({ kind: 'sword', slot: 0, name: 'Tidebreaker Cutlass', desc: 'Three short slashes in a fan.', shot: { n: 3, arc: 16, wave: 0, speed: 12, life: 290, size: 0.7, min: 60, max: 95 } }),
  prism: add({ kind: 'staff', slot: 0, name: 'Prismatic Lash', desc: 'Three wide, swaying bolts.', shot: { n: 3, arc: 10, wave: 0.7, speed: 16, life: 520, size: 0.5, min: 45, max: 85 } }),
  bell: add({ kind: 'wand', slot: 0, name: 'Grave Bell', desc: 'Slow, heavy bolts that pass through enemies.', shot: { n: 1, arc: 0, wave: 0, speed: 11, life: 850, size: 0.9, min: 130, max: 190, pierce: true } }),
  crown: add({ kind: 'ring', slot: 3, name: 'Crown of the Rad Deity', desc: 'Taken from his head.', bonus: { hp: 80, att: 6, def: 6, dex: 6 } }),
};

// Gear for the tinker, duelist and witch.
const MORE = {
  crossbow: ['Scrap Crossbow', 'Hunting Crossbow', 'Geared Crossbow', 'Coilspring Crossbow', 'Twinlock Crossbow', 'Stormwound Crossbow', 'The Long Argument'],
  rapier: ['Bent Rapier', 'Fencing Rapier', 'Silver Rapier', 'Viperfang Rapier', 'Duskwind Rapier', 'Mirrorsteel Rapier', 'The Last Word'],
  orb: ['Cloudy Orb', 'Marsh Orb', 'Nightshade Orb', 'Bloodmoon Orb', 'Abyssal Orb', 'Orb of Drowned Stars', 'Orb of the First Night'],
  leather: ['Patched Leathers', 'Traveler Leathers', 'Studded Leathers', 'Shadow Leathers', 'Wyrmhide Leathers', 'Nightstalker Leathers', 'Leathers of the Quiet Road'],
  gadget: ['Tin Sentry', 'Brass Sentry', 'Steel Sentry', 'Clockwork Sentry'],
  guard: ['Worn Buckler', 'Riposte Buckler', 'Mirror Buckler', 'Buckler of Echoes'],
  flask: ['Smoke Flask', 'Bitter Flask', 'Witchfire Flask', 'Flask of Black Rain'],
};
for (let t = 0; t < T; t++) {
  add({ kind: 'crossbow', slot: 0, tier: t, name: MORE.crossbow[t], shot: { n: 1, arc: 0, wave: 0, speed: 21, life: 480, size: 0.6, min: 26 + t * 15, max: 42 + t * 21, pierce: true } });
  add({ kind: 'rapier', slot: 0, tier: t, name: MORE.rapier[t], shot: { n: 2, arc: 9, wave: 0, speed: 15, life: 300, size: 0.6, min: 18 + t * 12, max: 30 + t * 16 } });
  add({ kind: 'orb', slot: 0, tier: t, name: MORE.orb[t], shot: { n: 1, arc: 0, wave: 0, speed: 10, life: 800, size: 1.1, min: 32 + t * 20, max: 56 + t * 27 } });
  add({ kind: 'leather', slot: 2, tier: t, name: MORE.leather[t], bonus: { def: 2 + Math.floor(t * 2.5), spd: (t + 1) >> 1, dex: t >> 1 } });
}
for (let t = 0; t < 4; t++) {
  add({ kind: 'gadget', slot: 1, tier: t, name: MORE.gadget[t], mp: 55 + t * 10, sentry: { ms: 8000 + t * 1500, every: 450, range: 8.5, min: 14 + t * 24, max: 24 + t * 36 } });
  add({ kind: 'guard', slot: 1, tier: t, name: MORE.guard[t], mp: 45 + t * 8, guard: { ms: 700 + t * 100, min: 40 + t * 45, max: 60 + t * 60 } });
  add({ kind: 'flask', slot: 1, tier: t, name: MORE.flask[t], mp: 50 + t * 10, cloud: { ms: 4000 + t * 500, radius: 2.6 + t * 0.3, dmg: 22 + t * 34 } });
}
Object.assign(UT, {
  sparkgun: add({ kind: 'crossbow', slot: 0, name: "Overseer's Sparkgun", desc: 'Five short sparks in a wide spray.', shot: { n: 5, arc: 34, wave: 0, speed: 15, life: 380, size: 0.5, min: 38, max: 62 } }),
  needle: add({ kind: 'rapier', slot: 0, name: "The Widow's Needle", desc: 'One long thrust that goes through everything.', shot: { n: 1, arc: 0, wave: 0, speed: 20, life: 380, size: 0.6, min: 120, max: 175, pierce: true } }),
  rootOrb: add({ kind: 'orb', slot: 0, name: 'Heart of Mulch', desc: 'Two drifting orbs that circle each other.', shot: { n: 2, arc: 0, wave: 1, speed: 9, life: 900, size: 0.9, min: 70, max: 110 } }),
  feather: add({ kind: 'ring', slot: 3, name: 'Long Wind Feather', desc: 'Weighs less than nothing.', bonus: { spd: 12, dex: 8 } }),
  bark: add({ kind: 'heavy', slot: 2, name: 'Ironbark Plate', desc: 'It is still growing.', bonus: { def: 16, hp: 90, vit: 10 } }),
});

// Weapons and skills for the classes that are unlocked by playing.
const EARNED = {
  bow: ['Branch Bow', 'Hunting Bow', 'Reinforced Bow', 'Heartwood Bow', 'Farsight Bow', 'Hawkbone Bow', 'Bow of the Last Mile', 'Bow of the Whole Horizon'],
  dagger: ['Letter Opener', 'Iron Dagger', 'Keen Dagger', 'Asp Dagger', 'Hush Dagger', 'Glassedge Dagger', 'The Quiet Part', 'The Quiet Part, Loudly'],
  katana: ['Practice Blade', 'Plain Katana', 'Folded Katana', 'Willowcut Katana', 'Stormline Katana', 'Moonrise Katana', 'Katana of One Thought', 'Katana of No Thought'],
};
for (let t = 0; t < 8; t++) {
  add({ kind: 'bow', slot: 0, tier: t, name: EARNED.bow[t], shot: { n: 3, arc: 14, wave: 0, speed: 16, life: 460, size: 0.55, min: 13 + t * 8, max: 22 + t * 12 } });
  add({ kind: 'dagger', slot: 0, tier: t, name: EARNED.dagger[t], shot: { n: 1, arc: 0, wave: 0, speed: 15, life: 410, size: 0.5, min: 24 + t * 16, max: 44 + t * 23 } });
  add({ kind: 'katana', slot: 0, tier: t, name: EARNED.katana[t], shot: { n: 1, arc: 0, wave: 0, speed: 14, life: 360, size: 0.7, min: 34 + t * 21, max: 58 + t * 27, pierce: true } });
}
/** Skills handled by server/skills.js: the kind is also the name of what it does. */
const SKILLS = {
  quiver: [['Barbed Quiver', 'Thorn Quiver', 'Pinning Quiver', 'Quiver of Long Pauses'], (t) => ({ mp: 45 + t * 10, min: 70 + t * 85, max: 100 + t * 120, fxMs: 1400 + t * 400 }), 'Looses one heavy arrow that passes through enemies and holds them in place.'],
  shield: [['Dented Shield', 'Bell Shield', 'Bastion Shield', 'Shield of Final Warnings'], (t) => ({ mp: 50 + t * 10, min: 40 + t * 45, max: 60 + t * 60, fxMs: 2000 + t * 500 }), 'Bashes everything in front of you. Stunned enemies cannot shoot.'],
  cloak: [['Dim Cloak', 'Alley Cloak', 'Cloak of Exits', 'Cloak of Nobody'], (t) => ({ mp: 55 + t * 10, ms: 2800 + t * 800 }), 'Makes you invisible. Enemies cannot aim at you.'],
  scepter: [['Static Scepter', 'Copper Scepter', 'Thunderhead Scepter', 'Scepter of the First Storm'], (t) => ({ mp: 45 + t * 10, min: 60 + t * 75, max: 90 + t * 105, jumps: 4 + t * 2 }), 'Lightning that jumps from enemy to enemy.'],
  trap: [['Twine Snare', 'Jaw Snare', 'Frost Snare', 'Snare of the Patient'], (t) => ({ mp: 40 + t * 9, dmg: 90 + t * 130, radius: 2.2 + t * 0.3, fxMs: 2500 + t * 500, ms: 15000 }), 'Sets a trap at the cursor. It bursts when something steps near and slows whatever survives. Up to three at once.'],
  charm: [['Paper Charm', 'Stillwater Charm', 'Charm of Amber', 'Charm of Stopped Clocks'], (t) => ({ mp: 60 + t * 12, radius: 2.8 + t * 0.4, fxMs: 2500 + t * 600 }), 'Freezes a group in time: it cannot act or be hurt. Bosses resist, but their armor breaks.'],
  banner: [['Patched Banner', 'Marching Banner', 'Banner of the Watch', 'Banner of Dawn'], (t) => ({ mp: 55 + t * 10, heal: 30 + t * 25, ms: 3000 + t * 800, radius: 4.5 + t * 0.4 }), 'Heals everyone near you and makes them hit a quarter harder.'],
  skull: [['Cracked Skull', 'Hungry Skull', 'Skull of Debts', 'Skull of the Last Tithe'], (t) => ({ mp: 50 + t * 11, dmg: 70 + t * 95, radius: 2.6 + t * 0.4, heal: 60 + t * 40 }), 'Drains everything around the cursor and heals you and those beside you.'],
  totem: [['Carved Totem', 'Antler Totem', 'Totem of Claws', 'Totem of the Old Woods'], (t) => ({ mp: 90, ms: 6000 + t * 1300, min: 45 + t * 38, max: 70 + t * 52 }), 'Turns you into a bear: fast, armored, and all claws. Until then, every hit you land gives back magic.'],
  lute: [['Borrowed Lute', 'Traveling Lute', 'Silver Lute', 'Lute of the Long Road'], (t) => ({ mp: 50 + t * 9, ms: 4000 + t * 1100, radius: 5.5 + t * 0.5, heal: 15 + t * 12 }), 'A song for everyone nearby. Weapons reach a quarter further while it lasts.'],
  shuriken: [['Tin Star', 'Steel Star', 'Windmill Star', 'Star of the Seventh Night'], (t) => ({ mp: 35 + t * 8, min: 65 + t * 80, max: 95 + t * 110, ms: 1800 + t * 400 }), 'Throws a great star through everything in its path, and makes you Swift.'],
  prism: [['Clouded Prism', 'Twin Prism', 'Prism of Elsewhere', 'Prism of Two Truths'], (t) => ({ mp: 50 + t * 8, range: 6.5 + t * 0.7, ms: 4000 + t * 1000 }), 'Blinks you to the cursor and leaves a copy that enemies shoot at.'],
  edge: [['Chipped Edge', 'Tempered Edge', 'Sundering Edge', 'Edge of the Unsaid'], (t) => ({ mp: 45 + t * 9, min: 55 + t * 65, max: 85 + t * 90, fxMs: 2500 + t * 700 }), 'One wide cut. Whatever it hits loses its armor for a while.'],
  sheath: [['Plain Sheath', 'Lacquered Sheath', 'Sheath of Gales', 'Sheath of the Drawn Breath'], (t) => ({ mp: 40 + t * 8, min: 75 + t * 90, max: 110 + t * 125, range: 5 + t * 0.4 }), 'Dashes to the cursor and cuts everything on the way. Nothing can hit you as you go.'],
};
for (const [kind, [names, stats, desc]] of Object.entries(SKILLS)) for (let t = 0; t < 4; t++) add({ kind, slot: 1, tier: t, name: names[t], skill: true, desc, ...stats(t) });

// The eighth tier, found in the five hardest regions and past the castle.
const T7 = { staff: 'Staff Beyond Counting', wand: 'Wand of the Second Dawn', sword: 'Kingbreaker', crossbow: 'The Closing Argument', rapier: 'The Last Word, Repeated', orb: 'Orb of the Drowned Moon', robe: 'Robe of the Night Before', heavy: 'Plate of the First King', leather: 'Leathers of No Road' };
for (const kind of Object.keys(T7)) {
  // One more step along the same line as the two tiers before it.
  const [a, b] = [5, 6].map((t) => ITEMS.find((i) => i.kind === kind && i.tier === t)), next = (x, y) => Object.fromEntries(Object.keys(y).map((k) => [k, typeof y[k] === 'number' ? y[k] + (y[k] - (x[k] ?? 0)) : y[k]]));
  add({ kind, slot: b.slot, tier: 7, name: T7[kind], ...(b.shot ? { shot: { ...b.shot, min: b.shot.min * 2 - a.shot.min, max: b.shot.max * 2 - a.shot.max } } : { bonus: next(a.bonus, b.bonus) }) });
}
Object.assign(UT, {
  longshot: add({ kind: 'bow', slot: 0, name: 'Bow of One Good Arrow', desc: 'One arrow. It is a very good arrow.', shot: { n: 1, arc: 0, wave: 0, speed: 22, life: 480, size: 0.7, min: 150, max: 230, pierce: true } }),
  fang: add({ kind: 'dagger', slot: 0, name: 'Coil Fang', desc: 'Two bites that weave around each other.', shot: { n: 2, arc: 0, wave: 0.8, speed: 13, life: 480, size: 0.5, min: 70, max: 115 } }),
  horizon: add({ kind: 'katana', slot: 0, name: 'Horizon Line', desc: 'A cut five blades wide.', shot: { n: 5, arc: 60, wave: 0, speed: 13, life: 290, size: 0.7, min: 55, max: 85, pierce: true } }),
  silkRobe: add({ kind: 'robe', slot: 2, name: 'Weaver\'s Silk', desc: 'Still warm. Do not think about it.', bonus: { def: 10, dex: 8, spd: 6 } }),
  hide: add({ kind: 'leather', slot: 2, name: 'Ember Hide', desc: 'Smells of smoke, always.', bonus: { def: 15, att: 6, vit: 6 } }),
  scarabRing: add({ kind: 'ring', slot: 3, name: 'Three-Crown Signet', desc: 'Three kings, one small ring.', bonus: { hp: 60, mp: 60, wis: 8 } }),
  pearl: add({ kind: 'ring', slot: 3, name: 'Tide Pearl', desc: 'You can hear the court in it.', bonus: { mp: 80, wis: 10 } }),
  honey: add({ kind: 'ring', slot: 3, name: 'Drop of Royal Honey', desc: 'It never sets.', bonus: { vit: 18, hp: 60 } }),
  frostStaff: add({ kind: 'staff', slot: 0, name: 'Icicle of the Deep Vault', desc: 'Four thin shards.', shot: { n: 4, arc: 16, wave: 0, speed: 19, life: 440, size: 0.45, min: 42, max: 70 } }),
  verdict: add({ kind: 'sword', slot: 0, name: 'His Actual Sword', desc: 'He will want this back.', shot: { n: 1, arc: 0, wave: 0, speed: 12, life: 420, size: 1.2, min: 270, max: 390, pierce: true } }),
  halo: add({ kind: 'ring', slot: 3, name: 'Halo, Slightly Used', desc: 'Taken from him the third time.', bonus: { hp: 110, mp: 60, att: 8, def: 8, dex: 8 } }),
  egg: add({ kind: 'egg', name: 'Speckled Egg', desc: 'Click it at the Hearth to hatch a pet.' }),
  goldEgg: add({ kind: 'egg', rare: true, name: 'Gilded Egg', desc: 'Hatches a pet that can grow further than most. Click it at the Hearth.' }),
  invite: add({ kind: 'key', opens: 'undercroft', name: 'Unsigned Invitation', desc: 'Click it in the castle throne room, once the Rad Deity has fallen. One is enough for everyone.' }),
  wax: add({ kind: 'key', opens: 'sanctum', name: 'Third Wax Seal', desc: 'Click it in the Undercroft, once he has fallen a second time. One is enough for everyone.' }),
});

// Shape of the wizard's burst; damage comes from the item.
export const SPELL_SHOT = { n: 16, arc: 360, speed: 12, life: 420, size: 0.6, wave: 0 };
/** What a sentry shoots. */
export const SENTRY_SHOT = { n: 1, arc: 0, wave: 0, speed: 16, life: 560, size: 0.5 };
/** Every shot a skill can make, with its look. Positions are sent over the network. */
export const SKILL_SHOTS = [
  { ...SPELL_SHOT, sprite: 'star', color: '#b9f3ff' },
  { ...SENTRY_SHOT, sprite: 'bolt', color: '#ffd27a', sound: 'sentry' },
  { n: 1, arc: 0, wave: 0, speed: 17, life: 620, size: 1.2, pierce: true, sprite: 'arrow', color: '#ffe08a' },
  { n: 9, arc: 110, wave: 0, speed: 14, life: 250, size: 0.8, pierce: true, sprite: 'slash', color: '#dfe8ff' },
  { n: 1, arc: 0, wave: 0, speed: 34, life: 300, size: 0.8, sprite: 'fire', color: '#a8e0ff', sound: 'zap' },
  { n: 1, arc: 0, wave: 0, speed: 13, life: 800, size: 1.5, pierce: true, sprite: 'star', color: '#d8dcec' },
  { n: 7, arc: 80, wave: 0, speed: 13, life: 330, size: 0.9, pierce: true, sprite: 'slash', color: '#ffb0a0' },
];
export const SKILL_SHOT = { spell: 0, sentry: 1, quiver: 2, shield: 3, spark: 4, shuriken: 5, edge: 6 };
/** A druid's claws while in beast form; damage comes from the totem. */
export const CLAWS = { n: 3, arc: 44, wave: 0, speed: 13, life: 300, size: 0.8, pierce: true };
/** Inspired weapons reach this much further. */
export const INSPIRED_REACH = 1.25;

export const byKind = (kind, tier) => ITEMS.find((i) => i.kind === kind && i.tier === tier)?.id;
export const GEAR_KINDS = ['staff', 'wand', 'sword', 'crossbow', 'rapier', 'orb', 'bow', 'dagger', 'katana', 'robe', 'heavy', 'leather', 'spell', 'tome', 'helm', 'gadget', 'guard', 'flask', ...Object.keys(SKILLS), 'ring'];
/** Kinds that come in four tiers, not seven. */
export const SHORT_KINDS = ['spell', 'tome', 'helm', 'gadget', 'guard', 'flask', ...Object.keys(SKILLS), 'ring'];
/** Can this class wear the item in the given equipment slot? */
export function canEquip(cls, item, slot) {
  if (!item || item.slot !== slot) return false;
  return slot === 3 || item.kind === [cls.weapon, cls.ability, cls.armor][slot];
}
export function describe(item) {
  const out = [];
  if (item.shot) {
    const s = item.shot;
    out.push(`Damage ${s.min} to ${s.max}${s.n > 1 ? `, ${s.n} shots` : ''}`, `Range ${(s.speed * s.life / 1000).toFixed(1)} tiles${s.pierce ? ', passes through enemies' : ''}`);
  }
  if (item.spell) out.push(`${item.spell.n} bolts of ${item.spell.min} to ${item.spell.max} damage at the cursor`);
  if (item.skill) {
    if (item.min) out.push(`${item.min} to ${item.max} damage`); if (item.dmg) out.push(`${item.dmg} damage within ${item.radius.toFixed(1)} tiles`);
    if (item.heal) out.push(`Heals ${item.heal}`);
    if (item.ms || item.fxMs) out.push(`Lasts ${((item.ms ?? item.fxMs) / 1000).toFixed(1)} seconds`);
    if (item.jumps) out.push(`Hits up to ${item.jumps} enemies`); if (item.range) out.push(`Up to ${item.range.toFixed(1)} tiles`);
  } else if (item.heal && item.radius) out.push(`Heals ${item.heal} within ${item.radius.toFixed(1)} tiles`);
  if (item.buffMs) out.push(`Swift and Frenzied for ${(item.buffMs / 1000).toFixed(1)} seconds within ${item.radius.toFixed(1)} tiles`);
  if (item.sentry) out.push(`Places a sentry for ${(item.sentry.ms / 1000).toFixed(1)} seconds, ${item.sentry.min} to ${item.sentry.max} damage a shot`);
  if (item.guard) out.push(`Blocks everything for ${(item.guard.ms / 1000).toFixed(1)} seconds, then bursts for ${item.guard.min} to ${item.guard.max}, more for each hit blocked`);
  if (item.cloud) out.push(`Throws a ${item.cloud.radius.toFixed(1)}-tile cloud for ${(item.cloud.ms / 1000).toFixed(1)} seconds, ${item.cloud.dmg} damage every half second, and slows`);
  if (item.mp) out.push(`Costs ${item.mp} magic`);
  for (const [k, v] of Object.entries(item.bonus ?? {})) if (v) out.push(`+${v} ${k.toUpperCase()}`);
  if (item.desc) out.push(item.desc);
  return out;
}
