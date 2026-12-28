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
  crown: add({ kind: 'ring', slot: 3, name: 'Crown of the Bad God', desc: 'Taken from his head.', bonus: { hp: 80, att: 6, def: 6, dex: 6 } }),
};

// Shape of the wizard's burst; damage comes from the item.
export const SPELL_SHOT = { arc: 360, speed: 12, life: 420, size: 0.6, wave: 0 };

export const byKind = (kind, tier) => ITEMS.find((i) => i.kind === kind && i.tier === tier)?.id;
export const GEAR_KINDS = ['staff', 'wand', 'sword', 'robe', 'heavy', 'spell', 'tome', 'helm', 'ring'];
/** Can this class wear the item in the given equipment slot? */
export function canEquip(cls, item, slot) {
  if (!item || item.slot !== slot) return false;
  return slot === 3 || item.kind === [cls.weapon, cls.ability, cls.armor][slot];
}
export function describe(item) {
  const out = [];
  if (item.shot) {
    const s = item.shot;
    out.push(`Damage ${s.min} to ${s.max}${s.n > 1 ? `, ${s.n} shots` : ''}`, `Range ${(s.speed * s.life / 1000).toFixed(1)} tiles`);
  }
  if (item.spell) out.push(`${item.spell.n} bolts of ${item.spell.min} to ${item.spell.max} damage at the cursor`);
  if (item.heal && item.radius) out.push(`Heals ${item.heal} within ${item.radius.toFixed(1)} tiles`);
  if (item.buffMs) out.push(`Swift and Frenzied for ${(item.buffMs / 1000).toFixed(1)} seconds within ${item.radius.toFixed(1)} tiles`);
  if (item.mp) out.push(`Costs ${item.mp} magic`);
  for (const [k, v] of Object.entries(item.bonus ?? {})) if (v) out.push(`+${v} ${k.toUpperCase()}`);
  if (item.desc) out.push(item.desc);
  return out;
}
