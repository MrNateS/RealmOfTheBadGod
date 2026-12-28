// Enemy and boss definitions. Attacks are registered in ATTACKS and referred to
// by index on the network, so both sides must load the same version of this file.
import { FX } from './constants.js';
import { addRegions, MORE_BIOMES } from './regions.js';
import { addDepths, MORE_DUNGEONS } from './depths.js';

export const ATTACKS = [];
/**
 * n shots spread over arc degrees (360 = full ring).
 * bomb: lands on a spot after `life` ms and hurts everyone within `radius`.
 */
export function attack(o) {
  const a = { n: 1, arc: 0, speed: 6, life: 1400, dmg: 10, size: 0.5, wave: 0, sprite: 'bolt', color: '#ffffff', fx: 0, fxMs: 0, pierce: false, ...o };
  a.id = ATTACKS.length;
  ATTACKS.push(a);
  return a;
}
// Angle of shot i within a volley.
export function shotAngle(a, base, i) {
  if (a.arc === 360) return base + (i / a.n) * Math.PI * 2;
  return base + (i - (a.n - 1) / 2) * (a.n > 1 ? (a.arc / (a.n - 1)) * Math.PI / 180 : 0);
}

export const ENEMIES = [];
export const E = {};
const enemy = (key, o) => {
  const e = { key, size: 1, def: 0, speed: 2.5, ai: 'chase', keep: 1, sight: 11, loot: [], weight: 1, group: [1, 2], ...o };
  e.id = ENEMIES.length;
  ENEMIES.push(e);
  E[key] = e;
};
// One attack: every N ms, at a target within reach.
//   mode aim (default) | spin (turns by `step` degrees each time) | random | bomb
const hit = (every, o, extra = {}) => ({ every, a: attack(o), ...extra });

const slow = { fx: FX.SLOWED, fxMs: 2500 }, weak = { fx: FX.WEAK, fxMs: 3000 }, quiet = { fx: FX.QUIET, fxMs: 3000 };
const daze = { fx: FX.DAZED, fxMs: 2500 }, broken = { fx: FX.BROKEN, fxMs: 3000 }, para = { fx: FX.PARALYZED, fxMs: 900 };

// Loot helpers: gear(from tier, to tier, chance), pot(stat, chance), ut(key, chance)
const gear = (lo, hi, p) => ({ gear: [lo, hi], p });
const pot = (stat, p) => ({ pot: stat, p });
const ut = (key, p) => ({ ut: key, p });
const heal = (p = 0.12) => ({ heal: true, p });

// --- Beach, levels 1 to 4 -------------------------------------------------
enemy('pirate', { name: 'Shore Pirate', biome: 'beach', lvl: 1, hp: 45, xp: 9, group: [2, 4], keep: 0.8,
  attacks: [hit(1200, { dmg: 8, speed: 6, life: 450, sprite: 'slash', color: '#e8e8f0' })], loot: [gear(0, 1, 0.1), heal()], portal: ['grotto', 0.05] });
enemy('gunner', { name: 'Deckhand Gunner', biome: 'beach', lvl: 2, hp: 40, xp: 11, keep: 5, ai: 'orbit',
  attacks: [hit(1700, { dmg: 10, speed: 5.5, life: 1300, sprite: 'ball', color: '#f0d060' })], loot: [gear(0, 1, 0.1), heal()], portal: ['grotto', 0.07] });
enemy('crab', { name: 'Sand Crab', biome: 'beach', lvl: 1, hp: 60, xp: 9, def: 1, speed: 1.8, ai: 'wander',
  attacks: [hit(1800, { n: 3, arc: 40, dmg: 6, speed: 4, life: 900, sprite: 'ball', color: '#ff9a6a' })], loot: [gear(0, 0, 0.08), heal()] });
enemy('viper', { name: 'Dune Viper', biome: 'beach', lvl: 2, hp: 35, xp: 10, speed: 3.4,
  attacks: [hit(1300, { dmg: 9, speed: 7, life: 700, sprite: 'bolt', color: '#8fe060' })], loot: [gear(0, 1, 0.08), heal()] });
enemy('jelly', { name: 'Tide Jelly', biome: 'beach', lvl: 3, hp: 70, xp: 14, speed: 1.2, ai: 'wander', group: [1, 3],
  attacks: [hit(2300, { n: 6, arc: 360, dmg: 8, speed: 3.5, life: 1300, sprite: 'ball', color: '#7ad8ff' })], loot: [gear(0, 1, 0.1), heal()] });
enemy('gull', { name: 'Spiteful Gull', biome: 'beach', lvl: 3, hp: 42, xp: 13, speed: 4.4, ai: 'orbit', keep: 3.5, group: [2, 3],
  attacks: [hit(1500, { dmg: 9, speed: 8, life: 650, sprite: 'shard', color: '#f4f4ff' })], loot: [gear(0, 1, 0.09), heal()], portal: ['grotto', 0.03] });
// --- Fernwood, levels 3 to 8 ---------------------------------------------
enemy('goblin', { name: 'Goblin Forager', biome: 'forest', lvl: 4, hp: 95, xp: 24, speed: 3.2, group: [2, 4],
  attacks: [hit(1100, { dmg: 15, speed: 7, life: 500, sprite: 'slash', color: '#d8f0a0' })], loot: [gear(0, 2, 0.08), heal()] });
enemy('goblinMage', { name: 'Goblin Hexer', biome: 'forest', lvl: 5, hp: 85, xp: 30, ai: 'orbit', keep: 6,
  attacks: [hit(1900, { n: 3, arc: 24, dmg: 14, speed: 5.5, life: 1500, color: '#c070ff' })], loot: [gear(1, 2, 0.1), heal()] });
enemy('wolf', { name: 'Thicket Wolf', biome: 'forest', lvl: 5, hp: 120, xp: 28, speed: 3.6, ai: 'charge', group: [2, 3],
  attacks: [hit(900, { dmg: 18, speed: 7, life: 350, sprite: 'slash', color: '#ffffff' })], loot: [gear(0, 2, 0.08), heal()] });
enemy('nymph', { name: 'Leaf Nymph', biome: 'forest', lvl: 6, hp: 80, xp: 32, speed: 4, ai: 'orbit', keep: 4,
  attacks: [hit(1500, { n: 2, arc: 20, dmg: 15, speed: 6, life: 1100, wave: 0.8, color: '#80ffb0' })], loot: [gear(1, 2, 0.1), heal()] });
enemy('sporecap', { name: 'Sporecap', biome: 'forest', lvl: 6, hp: 160, xp: 35, speed: 0.8, ai: 'wander',
  attacks: [hit(2400, { n: 8, arc: 360, dmg: 16, speed: 3.2, life: 1800, sprite: 'ball', color: '#ffb0d0', ...slow })], loot: [gear(1, 2, 0.12), heal()] });
enemy('mossback', { name: 'Mossback', biome: 'forest', lvl: 7, hp: 260, xp: 48, def: 5, size: 1.3, speed: 1.3, group: [1, 1],
  attacks: [hit(1900, { n: 3, arc: 50, dmg: 19, speed: 4.5, life: 1300, sprite: 'rockshot', color: '#a8c080' })], loot: [gear(1, 3, 0.14), heal(0.2)], portal: ['cellar', 0.12] });
enemy('beetle', { name: 'Horned Beetle', biome: 'forest', lvl: 6, hp: 130, xp: 34, def: 4, speed: 3.2, ai: 'charge', group: [1, 3],
  attacks: [hit(1300, { n: 2, arc: 24, dmg: 16, speed: 6, life: 700, sprite: 'slash', color: '#c0a0ff' })], loot: [gear(1, 2, 0.1), heal()], portal: ['cellar', 0.05] });
// --- Windmere, levels 7 to 13 --------------------------------------------
enemy('blob', { name: 'Meadow Blob', biome: 'plains', lvl: 8, hp: 220, xp: 55, speed: 2, group: [2, 4],
  attacks: [hit(1700, { n: 5, arc: 60, dmg: 24, speed: 5, life: 1000, sprite: 'ball', color: '#a0f070' })], loot: [gear(1, 3, 0.08), heal()] });
enemy('wasp', { name: 'Lancer Wasp', biome: 'plains', lvl: 9, hp: 150, xp: 60, speed: 4.4, ai: 'orbit', keep: 4.5, group: [2, 4],
  attacks: [hit(1200, { dmg: 28, speed: 9, life: 850, color: '#ffe060' })], loot: [gear(1, 3, 0.08), heal()] });
enemy('orc', { name: 'Orc Raider', biome: 'plains', lvl: 10, hp: 320, xp: 75, def: 6, speed: 3, group: [2, 3],
  attacks: [hit(1200, { n: 2, arc: 14, dmg: 34, speed: 7.5, life: 650, sprite: 'slash', color: '#ffd0a0' })], loot: [gear(2, 3, 0.09), heal()] });
enemy('orcSeer', { name: 'Orc Seer', biome: 'plains', lvl: 11, hp: 260, xp: 85, ai: 'orbit', keep: 7,
  attacks: [hit(2100, { n: 4, arc: 36, dmg: 32, speed: 6, life: 1500, color: '#ff8050', ...weak })], loot: [gear(2, 3, 0.11), heal()] });
enemy('ogre', { name: 'Hill Ogre', biome: 'plains', lvl: 12, hp: 520, xp: 110, def: 8, size: 1.5, speed: 2, group: [1, 1],
  attacks: [hit(2000, { dmg: 55, speed: 5, life: 1500, sprite: 'rockshot', size: 0.9, color: '#c0a890' })], loot: [gear(2, 4, 0.14), heal(0.2)] });
enemy('scarecrow', { name: 'Restless Scarecrow', biome: 'plains', lvl: 11, hp: 340, xp: 95, size: 1.3, ai: 'still', speed: 0, group: [1, 2],
  attacks: [hit(1500, { n: 6, arc: 360, dmg: 30, speed: 5, life: 1500, sprite: 'shard', color: '#ffe08a' }, { mode: 'spin', step: 25 })], loot: [gear(2, 3, 0.12), heal(0.2)] });
enemy('kite', { name: 'Runaway Kite', biome: 'plains', lvl: 10, hp: 170, xp: 72, speed: 4.6, ai: 'orbit', keep: 6, group: [1, 3],
  attacks: [hit(1600, { n: 2, arc: 0, dmg: 28, speed: 6, life: 1500, wave: 1.1, color: '#ff9ab0' })], loot: [gear(2, 3, 0.09), heal()] });
// --- Scorch Flats, levels 13 to 20 --------------------------------------------
enemy('scarab', { name: 'Gilded Scarab', biome: 'desert', lvl: 14, hp: 340, xp: 130, def: 12, speed: 3.6, group: [2, 4],
  attacks: [hit(1300, { n: 3, arc: 30, dmg: 38, speed: 7, life: 850, color: '#ffd84a' })], loot: [gear(2, 4, 0.08), heal()] });
enemy('imp', { name: 'Cinder Imp', biome: 'desert', lvl: 15, hp: 300, xp: 140, speed: 4.2, ai: 'orbit', keep: 5, group: [2, 4],
  attacks: [hit(1400, { n: 2, arc: 12, dmg: 44, speed: 8, life: 1000, sprite: 'fire', color: '#ff7a30' })], loot: [gear(3, 4, 0.09), heal()] });
enemy('minotaur', { name: 'Dune Minotaur', biome: 'desert', lvl: 17, hp: 780, xp: 210, def: 12, size: 1.5, speed: 3.2, ai: 'charge', group: [1, 2],
  attacks: [hit(1300, { n: 5, arc: 50, dmg: 52, speed: 7.5, life: 700, sprite: 'slash', color: '#ffe8c0' })], loot: [gear(3, 5, 0.12), heal(0.2)] });
enemy('sandGolem', { name: 'Sand Golem', biome: 'desert', lvl: 18, hp: 1000, xp: 240, def: 18, size: 1.6, speed: 1.4, group: [1, 1],
  attacks: [hit(2400, { n: 10, arc: 360, dmg: 50, speed: 4, life: 2000, sprite: 'rockshot', size: 0.7, color: '#e0b878', ...slow })], loot: [gear(3, 5, 0.14), heal(0.2)], portal: ['tomb', 0.02] });
enemy('glasscoil', { name: 'Glasscoil', biome: 'desert', lvl: 16, hp: 420, xp: 165, def: 6, speed: 3, ai: 'orbit', keep: 6, group: [1, 2],
  attacks: [hit(1500, { n: 4, arc: 18, dmg: 46, speed: 7.5, life: 1200, sprite: 'shard', color: '#a8fff0', ...broken })], loot: [gear(3, 4, 0.1), heal()], portal: ['foundry', 0.05] });
enemy('sunpriest', { name: 'Priest of Noon', biome: 'desert', lvl: 18, hp: 560, xp: 220, def: 8, ai: 'orbit', keep: 7, group: [1, 2],
  attacks: [hit(2200, { n: 8, arc: 360, dmg: 44, speed: 5.5, life: 1600, sprite: 'star', color: '#ffe060' }), hit(3200, { dmg: 70, bomb: true, life: 1200, radius: 2.2, color: '#ffd040' })], loot: [gear(3, 5, 0.12), heal(0.2)], portal: ['foundry', 0.12] });
// --- Glasswood, level 20 ---------------------------------------------------
enemy('flicker', { name: 'Flicker', biome: 'sprite', lvl: 20, hp: 420, xp: 180, speed: 4.6, ai: 'orbit', keep: 4, group: [2, 4],
  attacks: [hit(1100, { n: 2, arc: 30, dmg: 55, speed: 7, life: 1100, wave: 0.7, color: '#ff80e0' })], loot: [gear(3, 5, 0.06), pot('dex', 0.03), heal()] });
enemy('spriteArcher', { name: 'Prism Archer', biome: 'sprite', lvl: 20, hp: 520, xp: 200, ai: 'orbit', keep: 8, group: [1, 3],
  attacks: [hit(1500, { n: 3, arc: 10, dmg: 62, speed: 10, life: 1000, color: '#80f0ff' })], loot: [gear(4, 5, 0.06), pot('spd', 0.04), heal()] });
enemy('elderFlicker', { name: 'Elder Flicker', biome: 'sprite', lvl: 20, hp: 1500, xp: 480, def: 10, size: 1.8, speed: 2.4, ai: 'orbit', keep: 6, group: [1, 1],
  attacks: [hit(1600, { n: 6, arc: 60, dmg: 78, speed: 6.5, life: 1500, color: '#ffffff' }), hit(3300, { n: 12, arc: 360, dmg: 60, speed: 4, life: 2000, sprite: 'ball', color: '#d090ff', ...quiet })],
  loot: [gear(4, 6, 0.09), pot('dex', 0.14), pot('spd', 0.1), heal(0.2)], portal: ['glimmer', 0.16] });
enemy('treant', { name: 'Crystal Treant', biome: 'sprite', lvl: 20, hp: 2000, xp: 520, def: 16, size: 2, speed: 1.4, group: [1, 1],
  attacks: [hit(1500, { n: 5, arc: 40, dmg: 85, speed: 6, life: 1400, sprite: 'shard', size: 0.7, color: '#80ffd0' })],
  loot: [gear(4, 6, 0.09), pot('vit', 0.14), pot('def', 0.08), heal(0.2)], portal: ['glimmer', 0.08] });
enemy('chimer', { name: 'Glass Chimer', biome: 'sprite', lvl: 20, hp: 780, xp: 260, def: 8, size: 1.3, speed: 1.8, ai: 'wander', group: [1, 2],
  attacks: [hit(1900, { n: 10, arc: 360, dmg: 58, speed: 5, life: 1700, sprite: 'shard', color: '#c0ffff' }, { mode: 'spin', step: 18 })], loot: [gear(4, 5, 0.08), pot('wis', 0.05), heal()] });
// --- Gourdmoor, level 20 -----------------------------------------------
enemy('ghoul', { name: 'Moor Ghoul', biome: 'hallow', lvl: 20, hp: 560, xp: 180, speed: 3.6, group: [2, 4],
  attacks: [hit(1000, { dmg: 60, speed: 8, life: 550, sprite: 'slash', color: '#b0ff90' })], loot: [gear(3, 5, 0.06), pot('att', 0.03), heal()] });
enemy('jackling', { name: 'Jackling', biome: 'hallow', lvl: 20, hp: 420, xp: 190, speed: 3.8, ai: 'charge', group: [2, 3],
  attacks: [hit(1700, { n: 8, arc: 360, dmg: 50, speed: 5, life: 1200, sprite: 'fire', color: '#ff9030' })], loot: [gear(4, 5, 0.06), pot('vit', 0.03), heal()] });
enemy('wraith', { name: 'Pale Wraith', biome: 'hallow', lvl: 20, hp: 1500, xp: 480, def: 8, size: 1.8, speed: 2.6, ai: 'orbit', keep: 6, group: [1, 1],
  attacks: [hit(2100, { n: 7, arc: 70, dmg: 80, speed: 3.6, life: 2600, sprite: 'ball', size: 0.8, color: '#e8f4ff' })],
  loot: [gear(4, 6, 0.09), pot('wis', 0.14), pot('mp', 0.03), heal(0.2)], portal: ['ossuary', 0.16] });
enemy('horseman', { name: 'Headless Rider', biome: 'hallow', lvl: 20, hp: 1900, xp: 540, def: 16, size: 1.8, speed: 3.8, ai: 'charge', group: [1, 1],
  attacks: [hit(1300, { n: 3, arc: 24, dmg: 88, speed: 8, life: 1000, sprite: 'fire', size: 0.7, color: '#ffa040' }), hit(3600, { n: 1, dmg: 120, bomb: true, life: 1100, radius: 2.6, color: '#ff7030' })],
  loot: [gear(4, 6, 0.09), pot('att', 0.14), pot('def', 0.1), heal(0.2)], portal: ['ossuary', 0.1] });

enemy('wisp', { name: 'Lantern Wisp', biome: 'hallow', lvl: 20, hp: 380, xp: 180, speed: 4.4, ai: 'orbit', keep: 5, group: [2, 4],
  attacks: [hit(1400, { dmg: 58, speed: 5, life: 1900, wave: 0.9, sprite: 'fire', color: '#90ffb0' })], loot: [gear(4, 5, 0.06), pot('spd', 0.03), heal()], portal: ['orchard', 0.03] });
enemy('gourdling', { name: 'Gourd Tyrant', biome: 'hallow', lvl: 20, hp: 2100, xp: 540, def: 18, size: 2, speed: 1.8, group: [1, 1],
  attacks: [hit(1700, { n: 6, arc: 50, dmg: 82, speed: 6, life: 1500, sprite: 'ball', size: 0.7, color: '#ffa040' }), hit(3000, { n: 4, arc: 360, dmg: 70, speed: 4, life: 2200, sprite: 'fire', size: 0.7, color: '#a0ff70' }, { mode: 'spin', step: 40 })],
  loot: [gear(4, 6, 0.09), pot('vit', 0.12), pot('hp', 0.03), heal(0.2)], portal: ['orchard', 0.16] });
// --- Beacon guardians -------------------------------------------------------
const guardian = (key, name, lvl, hp, dmg, color, tiers) => enemy(key, { name, lvl, hp, xp: hp / 3, def: lvl / 2, size: 1.8, sprite: 'guardian', tint: color, role: 'guardian', ai: 'still', speed: 0, group: [1, 1], score: 40,
  attacks: [hit(1500, { n: 5, arc: 60, dmg, speed: 6, life: 1500, color, sprite: 'shard' }), hit(2600, { n: 10, arc: 360, dmg: dmg * 0.8 | 0, speed: 4, life: 1900, sprite: 'ball', color }, { mode: 'spin', step: 18 })],
  loot: [gear(tiers[0], tiers[1], 0.6), heal(0.6)] });
guardian('guardForest', 'Thicket Beacon Guardian', 6, 900, 20, '#80e080', [1, 2]);
guardian('guardPlains', 'Windmere Beacon Guardian', 11, 2200, 38, '#f0e070', [2, 3]);
guardian('guardDesert', 'Desert Beacon Guardian', 17, 4200, 58, '#ffa050', [3, 5]);
guardian('guardSprite', 'Prism Beacon Guardian', 20, 7000, 80, '#ff90f0', [4, 6]);
guardian('guardHallow', 'Moor Beacon Guardian', 20, 7000, 80, '#a090ff', [4, 6]);

// --- Heroes of the Rad Deity --------------------------------------------------
enemy('lich', { name: 'Gravecaller Lich', role: 'hero', lvl: 11, hp: 4500, xp: 900, def: 10, size: 2.2, speed: 1.6, ai: 'orbit', keep: 5, group: [1, 1], score: 60,
  attacks: [hit(1400, { n: 7, arc: 80, dmg: 42, speed: 6, life: 1600, color: '#b0ffb0' }), hit(3000, { n: 14, arc: 360, dmg: 34, speed: 4, life: 2300, sprite: 'ball', color: '#70d090', ...weak }, { mode: 'spin', step: 13 })],
  spawn: { key: 'bones', n: 2, every: 6000, max: 6 }, loot: [gear(2, 4, 0.9), pot('any', 0.35), heal(0.6)] });
enemy('colossus', { name: 'Buried Colossus', role: 'hero', lvl: 17, hp: 9000, xp: 1800, def: 20, size: 2.6, speed: 1.2, group: [1, 1], score: 60,
  attacks: [hit(1800, { n: 9, arc: 120, dmg: 60, speed: 5.5, life: 1700, sprite: 'rockshot', size: 0.8, color: '#f0c080' }), hit(2600, { dmg: 95, bomb: true, life: 1200, radius: 2.8, color: '#e0a050' })],
  spawn: { key: 'scarab', n: 2, every: 9000, max: 4 }, loot: [gear(3, 5, 0.9), pot('any', 0.5), heal(0.6)], portal: ['tomb', 0.5] });
enemy('roc', { name: 'Harrow, the Long Wind', role: 'hero', lvl: 12, hp: 5200, xp: 1000, def: 8, size: 2.6, speed: 3.4, ai: 'orbit', keep: 5, group: [1, 1], score: 60,
  attacks: [hit(1000, { n: 3, arc: 26, dmg: 40, speed: 8, life: 1300, sprite: 'shard', size: 0.6, color: '#d8ecff' }), hit(3200, { n: 5, arc: 360, dmg: 38, speed: 5, life: 2000, wave: 1.2, color: '#a0d0ff', ...slow }, { mode: 'spin', step: 30 })],
  spawn: { key: 'kite', n: 2, every: 9000, max: 4 }, loot: [gear(2, 4, 0.9), pot('spd', 0.35), ut('feather', 0.03), heal(0.6)] });
// --- Encounter ----------------------------------------------------------------
enemy('prismTitan', { name: 'The Shard Titan', role: 'encounter', lvl: 20, hp: 22000, xp: 4000, def: 22, size: 3.4, group: [1, 1], score: 160, ai: 'still', speed: 0, sight: 14,
  phases: [
    { at: 1, attacks: [hit(1500, { n: 9, arc: 90, dmg: 75, speed: 6, life: 2100, sprite: 'shard', size: 0.7, color: '#80e8ff' }), hit(900, { n: 4, arc: 360, dmg: 65, speed: 4.5, life: 2600, sprite: 'ball', color: '#ffffff' }, { mode: 'spin', step: 21 })] },
    { at: 0.6, say: 'EVERY FACET REFLECTS YOUR END.', ai: 'chase', speed: 1.4, attacks: [hit(420, { n: 3, arc: 360, dmg: 70, speed: 5, life: 2400, sprite: 'shard', size: 0.7, color: '#ff90e0' }, { mode: 'spin', step: 17 }), hit(2200, { dmg: 120, bomb: true, life: 1000, radius: 3, color: '#ff80ff' })] },
    { at: 0.25, say: 'SHATTER. SHATTER. SHATTER.', ai: 'chase', speed: 2.2, attacks: [hit(700, { n: 16, arc: 360, dmg: 72, speed: 5.5, life: 2000, sprite: 'shard', size: 0.7, color: '#ffe080' }, { mode: 'spin', step: 11 })] },
  ],
  loot: [gear(5, 6, 0.8), pot('any', 1), pot('any', 0.6), pot('hp', 0.2), ut('prism', 0.03), heal(1)] });

enemy('bellmother', { name: 'The Bellmother', role: 'encounter', lvl: 20, hp: 24000, xp: 4200, def: 20, size: 3.2, group: [1, 1], score: 160, ai: 'orbit', keep: 5, speed: 1.6, sight: 14,
  phases: [
    { at: 1, say: 'One toll for the living.', attacks: [hit(1700, { n: 20, arc: 360, dmg: 66, speed: 4, life: 2800, sprite: 'ball', color: '#ffd890' }), hit(1300, { n: 3, arc: 14, dmg: 85, speed: 8, life: 1500, color: '#fff0c0' })] },
    { at: 0.6, say: 'Two for the dead.', attacks: [hit(850, { n: 2, arc: 360, dmg: 75, speed: 5.5, life: 2200, wave: 1.4, sprite: 'star', color: '#ffb060' }, { mode: 'spin', step: 37 }), hit(2400, { dmg: 125, bomb: true, life: 1100, radius: 3, color: '#ffc060', ...daze })] },
    { at: 0.25, say: 'None for you.', ai: 'chase', speed: 2.6, attacks: [hit(1100, { n: 24, arc: 360, dmg: 70, speed: 6, life: 1900, sprite: 'ball', color: '#ffffff' }, { mode: 'spin', step: 7 }), hit(900, { n: 5, arc: 70, dmg: 80, speed: 7, life: 1300, sprite: 'fire', color: '#ff9050' })] },
  ],
  loot: [gear(5, 6, 0.8), pot('any', 1), pot('any', 0.6), pot('mp', 0.25), ut('bell', 0.03), heal(1)] });

// --- Smugglers' Grotto ----------------------------------------------------------------
enemy('caveBat', { name: 'Cave Bat', lvl: 3, hp: 40, xp: 12, speed: 4.4, group: [2, 4], attacks: [hit(1200, { dmg: 9, speed: 6, life: 500, sprite: 'slash', color: '#d0b0ff' })], loot: [heal()] });
enemy('brawler', { name: 'Cave Brawler', lvl: 4, hp: 110, xp: 24, speed: 2.8, group: [1, 3], attacks: [hit(1200, { n: 2, arc: 20, dmg: 13, speed: 7, life: 500, sprite: 'slash', color: '#ffffff' })], loot: [gear(0, 2, 0.15), heal()] });
enemy('captain', { name: 'Captain Drownbeard', role: 'boss', lvl: 5, hp: 1500, xp: 300, def: 3, size: 1.8, speed: 2.4, group: [1, 1],
  phases: [
    { at: 1, say: 'Who let the tide in?', attacks: [hit(1100, { n: 3, arc: 30, dmg: 16, speed: 7, life: 1000, sprite: 'slash', color: '#ffffff' }), hit(2800, { dmg: 24, bomb: true, life: 1200, radius: 2, color: '#ff9040' })], spawn: { key: 'pirate', n: 2, every: 8000, max: 4 } },
    { at: 0.4, say: 'Load the big one!', ai: 'charge', attacks: [hit(800, { n: 5, arc: 60, dmg: 16, speed: 7, life: 1000, sprite: 'ball', color: '#ffd060' })] },
  ],
  loot: [gear(1, 3, 1), gear(1, 3, 0.5), pot('any', 0.25), ut('cutlass', 0.03), ut('egg', 0.04), heal(1)] });
// --- The Glimmerdeep ---------------------------------------------------------------
enemy('mote', { name: 'Loose Mote', lvl: 20, hp: 300, xp: 120, speed: 4, ai: 'wander', group: [3, 5], attacks: [hit(1600, { n: 4, arc: 360, dmg: 50, speed: 5, life: 1300, sprite: 'ball', color: '#ffff90' }, { mode: 'random' })], loot: [heal()] });
enemy('spriteQueen', { name: 'Ysmera, Queen of Motes', role: 'boss', lvl: 20, hp: 14000, xp: 3000, def: 14, size: 2.6, speed: 2.4, group: [1, 1],
  phases: [
    { at: 1, ai: 'orbit', keep: 5, attacks: [hit(1200, { n: 5, arc: 70, dmg: 70, speed: 6.5, life: 1700, wave: 0.6, color: '#ff80e0' }), hit(2600, { n: 14, arc: 360, dmg: 60, speed: 4.5, life: 2200, sprite: 'ball', color: '#a0e0ff' })], spawn: { key: 'mote', n: 3, every: 8000, max: 6 } },
    { at: 0.5, say: 'Dance, little candle.', ai: 'still', attacks: [hit(300, { n: 2, arc: 360, dmg: 65, speed: 5, life: 2400, sprite: 'ball', color: '#ffffff' }, { mode: 'spin', step: 23 }), hit(1900, { n: 3, arc: 20, dmg: 80, speed: 9, life: 1300, color: '#ff60c0' })] },
    { at: 0.2, say: 'I will not dim!', ai: 'chase', speed: 3, attacks: [hit(900, { n: 10, arc: 360, dmg: 70, speed: 6, life: 1700, wave: 0.5, color: '#ffd0ff' })] },
  ],
  loot: [gear(4, 6, 0.9), pot('dex', 1), pot('spd', 0.4), ut('prism', 0.05), heal(1)] });
// --- The Sunken Ossuary -----------------------------------------------------------------
enemy('bones', { name: 'Restless Bones', lvl: 12, hp: 260, xp: 60, speed: 3, group: [2, 4], attacks: [hit(1300, { dmg: 38, speed: 7, life: 800, sprite: 'slash', color: '#f0f0e0' })], loot: [heal()] });
enemy('mummy', { name: 'Lair Mummy', lvl: 20, hp: 900, xp: 260, def: 14, size: 1.3, speed: 2, group: [1, 2], attacks: [hit(1700, { n: 5, arc: 50, dmg: 65, speed: 5.5, life: 1300, color: '#e8d8a0', ...slow })], loot: [gear(3, 5, 0.1), heal()] });
enemy('lairKnight', { name: 'Fallen Knight', lvl: 20, hp: 1100, xp: 300, def: 24, size: 1.3, speed: 2.8, group: [1, 2], attacks: [hit(1200, { n: 3, arc: 30, dmg: 75, speed: 8, life: 600, sprite: 'slash', color: '#a0c0ff', ...broken })], loot: [gear(4, 5, 0.1), heal()] });
enemy('varn', { name: 'Varn the Unburied', role: 'boss', lvl: 20, hp: 16000, xp: 3400, def: 18, size: 2.6, speed: 2.2, group: [1, 1],
  phases: [
    { at: 1, attacks: [hit(1300, { n: 7, arc: 90, dmg: 78, speed: 5.5, life: 1800, sprite: 'ball', size: 0.7, color: '#c0e8ff' })], spawn: { key: 'bones', n: 3, every: 7000, max: 6 } },
    { at: 0.6, say: 'Dig faster. I am still hungry.', ai: 'orbit', keep: 4, attacks: [hit(500, { n: 4, arc: 360, dmg: 70, speed: 4.5, life: 2400, sprite: 'ball', color: '#90c0ff' }, { mode: 'spin', step: 19 }), hit(2400, { n: 3, arc: 16, dmg: 85, speed: 8, life: 1400, color: '#ffffff', ...quiet })] },
    { at: 0.25, say: 'Come down here with me.', ai: 'charge', speed: 3, attacks: [hit(800, { n: 9, arc: 140, dmg: 80, speed: 6.5, life: 1300, sprite: 'fire', color: '#a0ffe0' })] },
  ],
  loot: [gear(4, 6, 0.9), pot('wis', 1), pot('att', 0.4), ut('bell', 0.05), heal(1)] });
// --- The Mulch Cellar ---------------------------------------------------------------------
enemy('grub', { name: 'Fat Grub', lvl: 7, hp: 150, xp: 30, speed: 1.8, group: [2, 4], attacks: [hit(1500, { n: 2, arc: 30, dmg: 17, speed: 5, life: 900, sprite: 'ball', color: '#e8f0a0' })], loot: [heal()] });
enemy('mulchling', { name: 'Mulchling', lvl: 8, hp: 200, xp: 42, def: 3, speed: 2.8, group: [2, 3], attacks: [hit(1200, { n: 3, arc: 36, dmg: 20, speed: 6.5, life: 700, sprite: 'rockshot', color: '#a08050' })], loot: [gear(1, 3, 0.12), heal()] });
enemy('mulch', { name: 'Old Mother Mulch', role: 'boss', lvl: 9, hp: 3800, xp: 700, def: 6, size: 2.6, speed: 1.4, group: [1, 1],
  phases: [
    { at: 1, say: 'Sit. Stay. Decompose.', attacks: [hit(1500, { n: 8, arc: 360, dmg: 24, speed: 4, life: 1900, sprite: 'ball', color: '#c8e070', ...slow }), hit(1900, { n: 4, arc: 50, dmg: 28, speed: 6, life: 1400, sprite: 'rockshot', color: '#b08850' })], spawn: { key: 'grub', n: 2, every: 7000, max: 6 } },
    { at: 0.5, say: 'Everything feeds the garden.', ai: 'still', attacks: [hit(480, { n: 3, arc: 360, dmg: 24, speed: 4.5, life: 2100, sprite: 'ball', color: '#90c050' }, { mode: 'spin', step: 16 }), hit(2300, { dmg: 40, bomb: true, life: 1200, radius: 2.4, color: '#a0d060' })] },
  ],
  loot: [gear(2, 4, 1), gear(2, 4, 0.6), pot('vit', 0.4), pot('any', 0.3), ut('rootOrb', 0.04), ut('bark', 0.03), heal(1)] });
// --- The Brass Foundry ----------------------------------------------------------------------
enemy('cog', { name: 'Loose Cog', lvl: 16, hp: 280, xp: 90, def: 10, speed: 4.4, ai: 'charge', group: [2, 4], attacks: [hit(1500, { n: 4, arc: 360, dmg: 40, speed: 6, life: 900, sprite: 'star', color: '#ffd070' })], loot: [heal()] });
enemy('automaton', { name: 'Shift Worker', lvl: 17, hp: 700, xp: 190, def: 18, size: 1.2, speed: 2.2, group: [1, 3], attacks: [hit(1500, { n: 5, arc: 44, dmg: 50, speed: 7, life: 1100, sprite: 'bolt', color: '#ff9a50' })], loot: [gear(3, 5, 0.1), heal()] });
enemy('furnace', { name: 'Walking Furnace', lvl: 18, hp: 1100, xp: 260, def: 14, size: 1.5, speed: 1.4, group: [1, 1], attacks: [hit(900, { n: 2, arc: 20, dmg: 52, speed: 5, life: 1400, sprite: 'fire', size: 0.7, color: '#ff6a30' }), hit(3000, { dmg: 80, bomb: true, life: 1100, radius: 2.4, color: '#ff8040' })], loot: [gear(3, 5, 0.12), heal(0.2)] });
enemy('overseer', { name: 'Overseer Clank', role: 'boss', lvl: 18, hp: 11000, xp: 2200, def: 20, size: 2.6, speed: 2, group: [1, 1],
  phases: [
    { at: 1, say: 'You are not on the schedule.', attacks: [hit(1100, { n: 5, arc: 40, dmg: 56, speed: 7.5, life: 1500, color: '#ffc060' }), hit(2600, { n: 12, arc: 360, dmg: 48, speed: 4.5, life: 2200, sprite: 'star', color: '#ffe0a0' })], spawn: { key: 'cog', n: 2, every: 7000, max: 6 } },
    { at: 0.65, say: 'Productivity must resume.', ai: 'still', attacks: [hit(230, { n: 2, arc: 360, dmg: 52, speed: 5.5, life: 2300, sprite: 'ball', color: '#ff9050' }, { mode: 'spin', step: 11 }), hit(2000, { dmg: 95, bomb: true, life: 1000, radius: 2.8, color: '#ff6030' })] },
    { at: 0.3, say: 'OVERTIME. OVERTIME. OVERTIME.', ai: 'charge', speed: 3, attacks: [hit(650, { n: 7, arc: 90, dmg: 58, speed: 7, life: 1300, sprite: 'fire', color: '#ff7040' })] },
  ],
  loot: [gear(4, 5, 1), gear(3, 6, 0.6), pot('def', 0.7), pot('dex', 0.4), ut('sparkgun', 0.05), heal(1)] });
// --- The Midnight Orchard -------------------------------------------------------------------
enemy('crow', { name: 'Orchard Crow', lvl: 20, hp: 360, xp: 140, speed: 4.8, ai: 'orbit', keep: 4, group: [3, 5], attacks: [hit(1300, { dmg: 62, speed: 8.5, life: 900, sprite: 'shard', color: '#b0a0ff' })], loot: [heal()] });
enemy('reaper', { name: 'Fruit Reaper', lvl: 20, hp: 1200, xp: 320, def: 14, size: 1.4, speed: 3.2, ai: 'charge', group: [1, 2], attacks: [hit(1300, { n: 7, arc: 120, dmg: 74, speed: 7, life: 750, sprite: 'slash', size: 0.7, color: '#c0ffd0' })], loot: [gear(4, 6, 0.1), heal(0.2)] });
enemy('widow', { name: 'The Lantern Widow', role: 'boss', lvl: 20, hp: 18000, xp: 3800, def: 16, size: 2.8, speed: 3, group: [1, 1],
  phases: [
    { at: 1, say: 'Did you bring him back?', ai: 'orbit', keep: 6, attacks: [hit(1200, { n: 4, arc: 30, dmg: 80, speed: 7, life: 1700, wave: 0.8, sprite: 'fire', color: '#90ffc0' }), hit(2700, { n: 16, arc: 360, dmg: 66, speed: 4.2, life: 2500, sprite: 'ball', color: '#d0b0ff' })], spawn: { key: 'wisp', n: 2, every: 8000, max: 5 } },
    { at: 0.6, say: 'Then you will do.', ai: 'still', attacks: [hit(340, { n: 4, arc: 360, dmg: 70, speed: 5, life: 2500, sprite: 'fire', color: '#70ffb0' }, { mode: 'spin', step: 13 }), hit(1800, { n: 3, arc: 12, dmg: 95, speed: 9.5, life: 1300, sprite: 'shard', color: '#ffffff', ...quiet })] },
    { at: 0.25, say: 'Put out the lights.', ai: 'chase', speed: 3.4, attacks: [hit(800, { n: 9, arc: 100, dmg: 82, speed: 6.5, life: 1500, wave: 0.5, sprite: 'fire', color: '#e0a0ff' }), hit(2100, { dmg: 130, bomb: true, life: 950, radius: 3, color: '#a070ff' })] },
  ],
  loot: [gear(5, 6, 0.9), pot('spd', 1), pot('hp', 0.25), pot('mp', 0.25), ut('needle', 0.05), heal(1)] });
// --- Castle ------------------------------------------------------------------------
enemy('castleGuard', { name: 'Castle Halberdier', lvl: 20, hp: 1200, xp: 300, def: 22, size: 1.2, speed: 3, group: [2, 3], attacks: [hit(1100, { n: 3, arc: 24, dmg: 72, speed: 8, life: 700, sprite: 'slash', color: '#ffc0c0' })], loot: [gear(4, 5, 0.1), heal()] });
enemy('castleMage', { name: 'Castle Warlock', lvl: 20, hp: 900, xp: 300, def: 8, size: 1.2, ai: 'orbit', keep: 7, group: [1, 2], attacks: [hit(1700, { n: 5, arc: 40, dmg: 68, speed: 6.5, life: 1600, color: '#ff70a0', ...daze })], loot: [gear(4, 5, 0.1), heal()] });
enemy('stoneWard', { name: 'Stone Warden', role: 'boss', lvl: 20, hp: 15000, xp: 2500, def: 28, size: 2.4, speed: 2, group: [1, 1], ward: true,
  attacks: [hit(1400, { n: 7, arc: 70, dmg: 80, speed: 6.5, life: 1500, sprite: 'rockshot', size: 0.7, color: '#c8c8d8' }), hit(2500, { n: 12, arc: 360, dmg: 70, speed: 5, life: 1900, sprite: 'shard', color: '#a0a0ff' }, { mode: 'spin', step: 15 })],
  loot: [gear(4, 6, 0.8), pot('def', 0.7), heal(1)] });
enemy('zealot', { name: 'Zealot of the Rad Deity', lvl: 20, hp: 700, xp: 160, def: 10, speed: 3.8, attacks: [hit(1100, { dmg: 70, speed: 8, life: 700, sprite: 'slash', color: '#ff8080' })], loot: [] });
enemy('radDeity', { name: 'The Rad Deity', role: 'boss', lvl: 20, hp: 45000, xp: 9000, def: 34, size: 3.2, speed: 2.2, sight: 18, group: [1, 1], warded: true,
  phases: [
    { at: 1, say: 'You came all this way to be disappointed.', attacks: [hit(1100, { n: 7, arc: 60, dmg: 85, speed: 7, life: 1700, sprite: 'fire', size: 0.7, color: '#ff7040' }), hit(2300, { n: 10, arc: 360, dmg: 75, speed: 4.5, life: 2500, sprite: 'star', color: '#80ff80', ...slow })], spawn: { key: 'zealot', n: 3, every: 8000, max: 6 } },
    { at: 0.82, say: 'Hold still. This is my good side.', ai: 'still', attacks: [hit(260, { n: 3, arc: 360, dmg: 80, speed: 5, life: 2800, sprite: 'ball', size: 0.6, color: '#ffffff' }, { mode: 'spin', step: 14 }), hit(1700, { dmg: 140, bomb: true, life: 1000, radius: 3, color: '#ff4040' })] },
    { at: 0.62, say: 'BE SMALL. BE QUIET.', ai: 'orbit', keep: 5, attacks: [hit(900, { n: 2, arc: 10, dmg: 120, speed: 9, life: 1500, sprite: 'shard', size: 0.8, color: '#e0e0ff' }), hit(2000, { n: 16, arc: 360, dmg: 70, speed: 5, life: 2200, sprite: 'star', color: '#c080ff', ...quiet })] },
    { at: 0.42, say: 'I made this place. I can unmake you in it.', ai: 'chase', speed: 2.6, attacks: [hit(750, { n: 9, arc: 110, dmg: 88, speed: 6.5, life: 1500, sprite: 'fire', color: '#ffb040', ...weak }), hit(2600, { dmg: 150, bomb: true, life: 900, radius: 3.2, color: '#ff4040' })] },
    { at: 0.18, say: 'FINE. ALL OF YOU, THEN.', ai: 'chase', speed: 3.6, attacks: [hit(520, { n: 5, arc: 50, dmg: 92, speed: 8, life: 1300, sprite: 'fire', size: 0.7, color: '#ff5030' }), hit(1500, { n: 18, arc: 360, dmg: 78, speed: 5.5, life: 2200, sprite: 'star', color: '#ffffff', ...daze })], spawn: { key: 'zealot', n: 4, every: 7000, max: 8 } },
  ],
  loot: [gear(5, 6, 1), gear(6, 6, 0.4), pot('any', 1), pot('any', 1), pot('hp', 0.5), pot('mp', 0.5), ut('crown', 0.06), ut('invite', 0.12), ut('egg', 0.15), heal(1)] });

const kit = { enemy, hit, gear, pot, ut, heal, guardian };
addRegions(kit); addDepths(kit);

export const BIOME_ENEMIES = {};
for (const e of ENEMIES) if (e.biome) (BIOME_ENEMIES[e.biome] ??= []).push(e);

// lvl: when it starts to suit you. at: where it sits on the island, from 0 to 1.
export const BIOMES = [
  { key: 'beach', name: 'Driftshore', tile: 'SAND', lvl: 1, at: [0.5, 0.9] },
  { key: 'forest', name: 'Fernwood', tile: 'GRASS', guard: 'guardForest', lvl: 4, at: [0.42, 0.74] },
  { key: 'plains', name: 'Windmere', tile: 'PLAINS', guard: 'guardPlains', lvl: 8, at: [0.505, 0.63] },
  { key: 'desert', name: 'Scorch Flats', tile: 'DESERT', guard: 'guardDesert', lvl: 14, at: [0.6, 0.52] },
  { key: 'sprite', name: 'Glasswood', tile: 'SPRITE', guard: 'guardSprite', lvl: 20, at: [0.335, 0.4] },
  { key: 'hallow', name: 'Gourdmoor', tile: 'HALLOW', guard: 'guardHallow', lvl: 20, at: [0.5, 0.415] },
  ...MORE_BIOMES,
];
const at = (key) => BIOMES.findIndex((b) => b.key === key);
/** Pairs of regions joined by a road. */
export const ROADS = ['beach-forest', 'beach-pale', 'forest-pale', 'forest-plains', 'forest-bramble', 'pale-dust', 'plains-dust', 'bramble-lea', 'bramble-pine', 'plains-pine', 'plains-desert', 'dust-desert', 'dust-keel',
  'lea-coral', 'pine-sprite', 'pine-hallow', 'desert-hallow', 'desert-candle', 'keel-gate', 'coral-sprite', 'sprite-hallow', 'hallow-candle', 'candle-gate', 'hallow-ember',
  'coral-darksea', 'sprite-fernmaw', 'ember-fernmaw', 'ember-redroot', 'candle-redroot', 'gate-petal', 'redroot-petal', 'ember-frost', 'darksea-fernmaw'].map((r) => r.split('-').map(at));
export const DUNGEONS = {
  grotto: { name: "Smugglers' Grotto", boss: 'captain', mobs: ['pirate', 'gunner', 'caveBat', 'brawler'], per: [3, 6], floor: 'CAVE', wall: 'CAVE_WALL', prop: 'BARREL', rooms: 6, lvl: 3, tint: '#c99a6a' },
  glimmer: { name: 'The Glimmerdeep', boss: 'spriteQueen', mobs: ['mote', 'flicker', 'spriteArcher'], per: [4, 7], floor: 'DREAM', wall: null, prop: 'CRYSTAL', rooms: 7, lvl: 20, tint: '#ffb0f0' },
  ossuary: { name: 'The Sunken Ossuary', boss: 'varn', mobs: ['bones', 'mummy', 'lairKnight', 'ghoul'], per: [4, 7], floor: 'CRYPT', wall: 'CRYPT_WALL', prop: 'GRAVE', rooms: 8, lvl: 20, tint: '#9fd8c8' },
  cellar: { name: 'The Mulch Cellar', boss: 'mulch', mobs: ['grub', 'mulchling', 'sporecap', 'beetle'], per: [3, 6], floor: 'LOAM', wall: 'LOAM_WALL', prop: 'MUSHROOM', rooms: 6, lvl: 7, tint: '#a8d070' },
  foundry: { name: 'The Brass Foundry', boss: 'overseer', mobs: ['cog', 'automaton', 'furnace'], per: [3, 6], floor: 'BRASS', wall: 'BRASS_WALL', prop: 'GEAR', rooms: 7, lvl: 15, tint: '#ffc070' },
  orchard: { name: 'The Midnight Orchard', boss: 'widow', mobs: ['crow', 'reaper', 'wisp', 'jackling'], per: [4, 7], floor: 'ORCHARD', wall: 'ORCHARD_WALL', prop: 'LANTERN', rooms: 8, lvl: 20, tint: '#a0a8ff' },
  ...MORE_DUNGEONS,
};
export const PORTAL_KEYS = ['realm', 'hearth', ...Object.keys(DUNGEONS), 'castle'];
