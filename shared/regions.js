// The fifteen regions beyond the first six, their creatures, and what rules them.
// Called once by enemies.js; the order here sets ids on the network.
import { FX } from './constants.js';

const slow = { fx: FX.SLOWED, fxMs: 2500 }, weak = { fx: FX.WEAK, fxMs: 3000 }, quiet = { fx: FX.QUIET, fxMs: 3000 }, sick = { fx: FX.SICK, fxMs: 4000 };
const stun = { fx: FX.STUNNED, fxMs: 1500 }, confuse = { fx: FX.CONFUSED, fxMs: 2600 }, blind = { fx: FX.BLIND, fxMs: 3500 }, broken = { fx: FX.BROKEN, fxMs: 3000 }, para = { fx: FX.PARALYZED, fxMs: 700 };

export function addRegions({ enemy, hit, gear, pot, ut, heal, guardian }) {
  // --- Palewood, levels 4 to 8 ------------------------------------------------
  enemy('shambler', { name: 'Shambler', biome: 'pale', lvl: 5, hp: 130, xp: 28, speed: 1.6, group: [2, 4],
    attacks: [hit(1300, { dmg: 16, speed: 6, life: 550, sprite: 'slash', color: '#c0e0b0' })], loot: [gear(0, 2, 0.09), heal()] });
  enemy('palebat', { name: 'Ash Bat', biome: 'pale', lvl: 5, hp: 75, xp: 27, speed: 4.6, ai: 'orbit', keep: 3, group: [2, 4],
    attacks: [hit(1400, { dmg: 14, speed: 7, life: 700, color: '#e0e0e8' })], loot: [gear(0, 2, 0.08), heal()], portal: ['silk', 0.03] });
  enemy('widowling', { name: 'Hatchling Spider', biome: 'pale', lvl: 6, hp: 90, xp: 30, speed: 3.6, group: [3, 5],
    attacks: [hit(1500, { n: 2, arc: 30, dmg: 13, speed: 5.5, life: 900, sprite: 'ball', color: '#f0f0f8', ...slow })], loot: [gear(1, 2, 0.08), heal()], portal: ['silk', 0.05] });
  // --- Bramblewick, levels 8 to 11 --------------------------------------------
  enemy('thornboar', { name: 'Thorn Boar', biome: 'bramble', lvl: 9, hp: 260, xp: 62, def: 3, speed: 3.4, ai: 'charge', group: [1, 3],
    attacks: [hit(1300, { n: 3, arc: 40, dmg: 26, speed: 6.5, life: 700, sprite: 'shard', color: '#b0e080' })], loot: [gear(1, 3, 0.1), heal()] });
  enemy('pixie', { name: 'Burr Pixie', biome: 'bramble', lvl: 9, hp: 130, xp: 60, speed: 4.6, ai: 'orbit', keep: 5, group: [2, 3],
    attacks: [hit(1700, { n: 2, arc: 0, dmg: 24, speed: 5.5, life: 1500, wave: 1, sprite: 'star', color: '#ffb0e0' })], loot: [gear(1, 3, 0.09), heal()], portal: ['hedge', 0.05] });
  enemy('topiary', { name: 'Untrimmed Topiary', biome: 'bramble', lvl: 10, hp: 340, xp: 78, def: 5, size: 1.4, speed: 1.3, group: [1, 2],
    attacks: [hit(2100, { n: 8, arc: 360, dmg: 27, speed: 4.2, life: 1600, sprite: 'shard', color: '#70d070' })], loot: [gear(2, 3, 0.12), heal(0.2)], portal: ['hedge', 0.08] });
  // --- The Dustpan, levels 11 to 14 --------------------------------------------
  enemy('jackal', { name: 'Dust Jackal', biome: 'dust', lvl: 12, hp: 300, xp: 95, speed: 4, ai: 'charge', group: [2, 4],
    attacks: [hit(1100, { dmg: 34, speed: 7.5, life: 500, sprite: 'slash', color: '#ffe0b0' })], loot: [gear(2, 3, 0.08), heal()] });
  enemy('dervish', { name: 'Sand Dervish', biome: 'dust', lvl: 13, hp: 360, xp: 115, speed: 3, ai: 'orbit', keep: 4, group: [1, 2],
    attacks: [hit(420, { n: 1, dmg: 30, speed: 5.5, life: 1300, sprite: 'ball', color: '#f0c880' }, { mode: 'spin', step: 40 })], loot: [gear(2, 4, 0.1), heal()], portal: ['coil', 0.03] });
  enemy('asp', { name: 'Hooded Asp', biome: 'dust', lvl: 13, hp: 280, xp: 110, speed: 3.2, group: [1, 3],
    attacks: [hit(1500, { n: 3, arc: 20, dmg: 32, speed: 7, life: 1000, color: '#c0f060', ...sick })], loot: [gear(2, 4, 0.1), heal()], portal: ['coil', 0.07] });
  // --- Thunderlea, levels 13 to 16 -----------------------------------------------
  enemy('ram', { name: 'Storm Ram', biome: 'lea', lvl: 14, hp: 460, xp: 135, def: 8, size: 1.2, speed: 3.6, ai: 'charge', group: [1, 3],
    attacks: [hit(1400, { n: 4, arc: 60, dmg: 40, speed: 7, life: 750, sprite: 'fire', color: '#a0d8ff' })], loot: [gear(2, 4, 0.1), heal()] });
  enemy('hawk', { name: 'Lea Hawk', biome: 'lea', lvl: 14, hp: 260, xp: 125, speed: 5, ai: 'orbit', keep: 5, group: [2, 3],
    attacks: [hit(1300, { n: 2, arc: 10, dmg: 38, speed: 9, life: 900, sprite: 'shard', color: '#f0f0d0' })], loot: [gear(2, 4, 0.08), heal()], portal: ['hive', 0.03] });
  enemy('bumbler', { name: 'Armored Bumbler', biome: 'lea', lvl: 15, hp: 420, xp: 145, def: 10, speed: 2.4, ai: 'wander', group: [2, 3],
    attacks: [hit(1800, { n: 6, arc: 360, dmg: 38, speed: 4.6, life: 1500, sprite: 'ball', color: '#ffe060' }, { mode: 'spin', step: 30 })], loot: [gear(3, 4, 0.1), heal()], portal: ['hive', 0.06] });
  // --- Elderpine, levels 15 to 18 -------------------------------------------------
  enemy('owlbear', { name: 'Barn Owlbear', biome: 'pine', lvl: 16, hp: 760, xp: 190, def: 10, size: 1.5, speed: 3, group: [1, 2],
    attacks: [hit(1300, { n: 4, arc: 44, dmg: 48, speed: 7, life: 700, sprite: 'slash', color: '#f0e0c0' })], loot: [gear(3, 4, 0.12), heal(0.2)] });
  enemy('stag', { name: 'Lantern Stag', biome: 'pine', lvl: 16, hp: 520, xp: 170, def: 6, size: 1.3, speed: 4, ai: 'orbit', keep: 6, group: [1, 2],
    attacks: [hit(2000, { n: 5, arc: 50, dmg: 44, speed: 5.5, life: 1700, sprite: 'fire', color: '#c0ffd0', ...confuse })], loot: [gear(3, 4, 0.1), heal()] });
  enemy('mossling', { name: 'Pinecone Mossling', biome: 'pine', lvl: 15, hp: 340, xp: 145, def: 12, speed: 2.6, group: [2, 4],
    attacks: [hit(1900, { dmg: 55, bomb: true, life: 1200, radius: 1.8, color: '#a0c060' })], loot: [gear(3, 4, 0.08), heal()] });

  // --- The Broken Keel, level 18 and up ---------------------------------------------
  enemy('corsair', { name: 'Drowned Corsair', biome: 'keel', lvl: 18, hp: 620, xp: 215, def: 10, speed: 3.4, group: [2, 4],
    attacks: [hit(1100, { n: 2, arc: 16, dmg: 56, speed: 8, life: 650, sprite: 'slash', color: '#a0f0e0' })], loot: [gear(3, 5, 0.08), pot('att', 0.02), heal()] });
  enemy('cannoneer', { name: 'Keel Cannoneer', biome: 'keel', lvl: 19, hp: 540, xp: 225, def: 8, ai: 'orbit', keep: 8, group: [1, 2],
    attacks: [hit(2400, { dmg: 90, bomb: true, life: 1200, radius: 2.3, color: '#ffb060' }), hit(1700, { dmg: 58, speed: 8, life: 1300, sprite: 'rockshot', color: '#c0c0c8' })], loot: [gear(3, 5, 0.08), pot('dex', 0.03), heal()] });
  enemy('figurehead', { name: 'Walking Figurehead', biome: 'keel', lvl: 20, hp: 1800, xp: 500, def: 18, size: 2, speed: 1.6, group: [1, 1],
    attacks: [hit(1600, { n: 7, arc: 70, dmg: 78, speed: 6, life: 1600, sprite: 'shard', size: 0.7, color: '#e0c890' })], loot: [gear(4, 6, 0.09), pot('att', 0.13), pot('def', 0.08), heal(0.2)], portal: ['court', 0.12] });
  // --- Coralspire -----------------------------------------------------------------------
  enemy('urchin', { name: 'Restless Urchin', biome: 'coral', lvl: 20, hp: 520, xp: 190, def: 14, speed: 1.4, ai: 'wander', group: [2, 4],
    attacks: [hit(1700, { n: 9, arc: 360, dmg: 52, speed: 5.5, life: 1000, sprite: 'shard', color: '#e080ff' })], loot: [gear(4, 5, 0.06), pot('def', 0.03), heal()] });
  enemy('snapper', { name: 'Reef Snapper', biome: 'coral', lvl: 20, hp: 440, xp: 185, speed: 4.4, ai: 'charge', group: [2, 4],
    attacks: [hit(1100, { n: 3, arc: 30, dmg: 58, speed: 8, life: 550, sprite: 'slash', color: '#ffb0a0' })], loot: [gear(4, 5, 0.06), pot('spd', 0.03), heal()] });
  enemy('anemone', { name: 'Queen Anemone', biome: 'coral', lvl: 20, hp: 1900, xp: 510, def: 10, size: 2, ai: 'still', speed: 0, group: [1, 1],
    attacks: [hit(520, { n: 3, arc: 360, dmg: 66, speed: 4.6, life: 2100, sprite: 'ball', color: '#ff90b0' }, { mode: 'spin', step: 17 })], loot: [gear(4, 6, 0.09), pot('wis', 0.13), pot('vit', 0.1), heal(0.2)], portal: ['court', 0.16] });
  // --- Candlefall -------------------------------------------------------------------------
  enemy('acolyte', { name: 'Faceless Acolyte', biome: 'candle', lvl: 20, hp: 500, xp: 190, def: 6, ai: 'orbit', keep: 6, group: [2, 3],
    attacks: [hit(1600, { n: 3, arc: 26, dmg: 58, speed: 6.5, life: 1500, sprite: 'star', color: '#fff0b0' })], loot: [gear(4, 5, 0.06), pot('wis', 0.03), heal()] });
  enemy('gargoyle', { name: 'Loose Gargoyle', biome: 'candle', lvl: 20, hp: 900, xp: 280, def: 24, size: 1.4, speed: 3, group: [1, 2],
    attacks: [hit(1500, { n: 4, arc: 50, dmg: 66, speed: 7, life: 900, sprite: 'rockshot', color: '#c0c0d0', ...stun })], loot: [gear(4, 5, 0.08), pot('def', 0.05), heal()] });
  enemy('organist', { name: 'The Organist', biome: 'candle', lvl: 20, hp: 1700, xp: 500, def: 10, size: 1.8, speed: 1.8, ai: 'orbit', keep: 7, group: [1, 1],
    attacks: [hit(1900, { n: 12, arc: 360, dmg: 64, speed: 4.5, life: 2300, sprite: 'ball', color: '#e0c0ff' }), hit(1500, { n: 2, arc: 0, dmg: 74, speed: 6, life: 1700, wave: 1.2, color: '#ffffff', ...quiet })], loot: [gear(4, 6, 0.09), pot('wis', 0.12), pot('mp', 0.03), heal(0.2)], portal: ['choir', 0.16] });
  // --- Emptygate ------------------------------------------------------------------------------
  enemy('squatter', { name: 'Gate Scavenger', biome: 'gate', lvl: 20, hp: 520, xp: 190, speed: 3.8, group: [2, 4],
    attacks: [hit(1200, { n: 2, arc: 8, dmg: 58, speed: 9, life: 800, sprite: 'arrow', color: '#e0d0a0' })], loot: [gear(4, 5, 0.06), pot('dex', 0.03), heal()] });
  enemy('statue', { name: 'Civic Statue', biome: 'gate', lvl: 20, hp: 2100, xp: 520, def: 26, size: 2, speed: 1.2, group: [1, 1],
    attacks: [hit(1700, { n: 6, arc: 60, dmg: 82, speed: 6, life: 1500, sprite: 'rockshot', size: 0.7, color: '#d8d8e0' }), hit(3000, { dmg: 110, bomb: true, life: 1200, radius: 2.6, color: '#c0c0d0' })], loot: [gear(4, 6, 0.09), pot('def', 0.13), pot('att', 0.08), heal(0.2)], portal: ['ledger', 0.16] });
  enemy('clerk', { name: 'Haunted Clerk', biome: 'gate', lvl: 20, hp: 460, xp: 195, ai: 'orbit', keep: 7, group: [1, 3],
    attacks: [hit(1900, { n: 5, arc: 40, dmg: 54, speed: 6, life: 1600, sprite: 'shard', color: '#f8f8ff', ...blind })], loot: [gear(4, 5, 0.06), pot('wis', 0.03), heal()], portal: ['ledger', 0.03] });
  // --- Emberrift --------------------------------------------------------------------------------
  enemy('hellhound', { name: 'Rift Hound', biome: 'ember', lvl: 20, hp: 620, xp: 205, speed: 4.6, ai: 'charge', group: [2, 4],
    attacks: [hit(1000, { n: 3, arc: 30, dmg: 64, speed: 8, life: 600, sprite: 'fire', color: '#ff8040' })], loot: [gear(4, 5, 0.07), pot('att', 0.03), heal()] });
  enemy('brimling', { name: 'Brimling', biome: 'ember', lvl: 20, hp: 480, xp: 200, speed: 3.6, ai: 'orbit', keep: 5, group: [2, 4],
    attacks: [hit(1500, { n: 4, arc: 36, dmg: 60, speed: 7, life: 1200, sprite: 'fire', color: '#ffc040' })], loot: [gear(4, 5, 0.07), pot('dex', 0.03), heal()] });
  enemy('pitlord', { name: 'Pit Baron', biome: 'ember', lvl: 20, hp: 2400, xp: 580, def: 20, size: 2.1, speed: 2.2, group: [1, 1],
    attacks: [hit(1400, { n: 5, arc: 60, dmg: 88, speed: 7, life: 1300, sprite: 'fire', size: 0.8, color: '#ff5030' }), hit(2700, { n: 10, arc: 360, dmg: 70, speed: 5, life: 1900, sprite: 'fire', color: '#ffa050', ...broken })], loot: [gear(4, 6, 0.1), pot('att', 0.12), pot('vit', 0.12), heal(0.2)], portal: ['stair', 0.16] });

  // The five hardest regions give life and mana, and the eighth tier.
  const deep = (extra) => [gear(5, 7, 0.07), pot('any', 0.08), ...extra, heal(0.15)], great = (extra) => [gear(6, 7, 0.12), pot('hp', 0.12), pot('mp', 0.1), ut('egg', 0.02), ...extra, heal(0.3)];
  // --- The Drowning Dark -------------------------------------------------------------------------
  enemy('angler', { name: 'Hollow Angler', biome: 'darksea', lvl: 20, hp: 2300, xp: 760, def: 16, size: 1.5, speed: 3, group: [1, 2],
    attacks: [hit(1600, { n: 5, arc: 40, dmg: 92, speed: 7, life: 1500, sprite: 'ball', color: '#80fff0', ...blind })], loot: deep([]) });
  enemy('eel', { name: 'Black Eel', biome: 'darksea', lvl: 20, hp: 1500, xp: 640, speed: 5, ai: 'charge', group: [2, 3],
    attacks: [hit(1100, { n: 2, arc: 0, dmg: 88, speed: 8, life: 1000, wave: 1, color: '#a0c0ff', ...para })], loot: deep([]) });
  enemy('leviathan', { name: 'Lesser Leviathan', biome: 'darksea', lvl: 20, hp: 7500, xp: 1900, def: 24, size: 2.8, speed: 1.8, group: [1, 1],
    attacks: [hit(1500, { n: 9, arc: 100, dmg: 115, speed: 6.5, life: 1800, sprite: 'ball', size: 0.8, color: '#60d0ff' }), hit(2600, { n: 14, arc: 360, dmg: 90, speed: 4.6, life: 2500, sprite: 'shard', color: '#b0f0ff', ...slow })], loot: great([ut('pearl', 0.01)]), portal: ['court', 0.12] });
  // --- Fernmaw -------------------------------------------------------------------------------------
  enemy('raptor', { name: 'Fern Raptor', biome: 'fernmaw', lvl: 20, hp: 1600, xp: 650, speed: 5, group: [2, 4],
    attacks: [hit(900, { n: 2, arc: 20, dmg: 95, speed: 8.5, life: 550, sprite: 'slash', color: '#e0ffa0' })], loot: deep([]) });
  enemy('dragonfly', { name: 'Hawk-Sized Dragonfly', biome: 'fernmaw', lvl: 20, hp: 1300, xp: 640, speed: 5.4, ai: 'orbit', keep: 6, group: [2, 3],
    attacks: [hit(1200, { n: 3, arc: 14, dmg: 86, speed: 9, life: 1100, sprite: 'shard', color: '#80ffe0' })], loot: deep([]) });
  enemy('tyrant', { name: 'Old Tyrant', biome: 'fernmaw', lvl: 20, hp: 8200, xp: 2000, def: 26, size: 3, speed: 2.8, ai: 'charge', group: [1, 1],
    attacks: [hit(1200, { n: 7, arc: 80, dmg: 125, speed: 8, life: 900, sprite: 'slash', size: 0.9, color: '#ffffff' }), hit(2800, { dmg: 160, bomb: true, life: 1100, radius: 3, color: '#c0a060', ...stun })], loot: great([]), portal: ['hive', 0.12] });
  // --- Petalreach ------------------------------------------------------------------------------------
  enemy('lotus', { name: 'Smiling Lotus', biome: 'petal', lvl: 20, hp: 1900, xp: 680, def: 8, size: 1.4, ai: 'still', speed: 0, group: [1, 3],
    attacks: [hit(700, { n: 4, arc: 360, dmg: 84, speed: 4.8, life: 2000, sprite: 'star', color: '#ffc0f0' }, { mode: 'spin', step: 22 })], loot: deep([]) });
  enemy('mantis', { name: 'Orchid Mantis', biome: 'petal', lvl: 20, hp: 1700, xp: 690, def: 12, size: 1.3, speed: 4, ai: 'charge', group: [1, 2],
    attacks: [hit(1100, { n: 5, arc: 90, dmg: 96, speed: 8, life: 600, sprite: 'slash', color: '#ffd0f8' })], loot: deep([]) });
  enemy('gardener', { name: 'The Last Gardener', biome: 'petal', lvl: 20, hp: 7000, xp: 1900, def: 18, size: 2.4, speed: 2.6, ai: 'orbit', keep: 6, group: [1, 1],
    attacks: [hit(1700, { n: 10, arc: 360, dmg: 92, speed: 4.6, life: 2500, wave: 0.8, sprite: 'star', color: '#ff90d0', ...confuse }), hit(1300, { n: 3, arc: 16, dmg: 112, speed: 8, life: 1500, sprite: 'shard', color: '#d0ffc0' })], loot: great([]), portal: ['hedge', 0.06] });
  // --- Redroot ------------------------------------------------------------------------------------------
  enemy('leech', { name: 'Root Leech', biome: 'redroot', lvl: 20, hp: 1400, xp: 640, speed: 3.6, group: [2, 4],
    attacks: [hit(1300, { n: 3, arc: 30, dmg: 86, speed: 7, life: 900, sprite: 'ball', color: '#ff6070', ...sick })], loot: deep([]) });
  enemy('huntsman', { name: 'Crimson Huntsman', biome: 'redroot', lvl: 20, hp: 1800, xp: 720, def: 12, ai: 'orbit', keep: 8, group: [1, 2],
    attacks: [hit(1500, { n: 3, arc: 8, dmg: 105, speed: 10, life: 1100, sprite: 'arrow', color: '#ffb0b0' })], loot: deep([]) });
  enemy('bloodtree', { name: 'The Bleeding Tree', biome: 'redroot', lvl: 20, hp: 8800, xp: 2000, def: 22, size: 3, ai: 'still', speed: 0, group: [1, 1],
    attacks: [hit(430, { n: 4, arc: 360, dmg: 94, speed: 5, life: 2500, sprite: 'shard', color: '#ff7080' }, { mode: 'spin', step: 15 }), hit(2400, { dmg: 150, bomb: true, life: 1100, radius: 2.8, color: '#ff4050', ...sick })], loot: great([]), portal: ['stair', 0.12] });
  // --- Runefrost ------------------------------------------------------------------------------------------
  enemy('yeti', { name: 'Tundra Yeti', biome: 'frost', lvl: 20, hp: 2600, xp: 780, def: 18, size: 1.7, speed: 3, group: [1, 2],
    attacks: [hit(1500, { n: 4, arc: 50, dmg: 105, speed: 7, life: 1000, sprite: 'rockshot', size: 0.7, color: '#e8f8ff', ...slow })], loot: deep([]) });
  enemy('runeling', { name: 'Loose Rune', biome: 'frost', lvl: 20, hp: 1200, xp: 640, speed: 4.4, ai: 'orbit', keep: 6, group: [2, 4],
    attacks: [hit(1600, { n: 4, arc: 360, dmg: 84, speed: 6.5, life: 1500, sprite: 'star', color: '#90c0ff', ...quiet }, { mode: 'random' })], loot: deep([]) });
  enemy('jarl', { name: 'The Buried Jarl', biome: 'frost', lvl: 20, hp: 8500, xp: 2100, def: 28, size: 2.4, speed: 2.6, group: [1, 1],
    attacks: [hit(1300, { n: 6, arc: 70, dmg: 120, speed: 7.5, life: 1300, sprite: 'slash', size: 0.9, color: '#c0e8ff' }), hit(2500, { n: 12, arc: 360, dmg: 94, speed: 5, life: 2300, sprite: 'shard', color: '#ffffff', ...slow })], loot: great([]), portal: ['icevault', 0.16] });

  // --- Beacon guardians ----------------------------------------------------------------------------------------
  for (const [key, name, lvl, hp, dmg, color, tiers] of [
    ['guardPale', 'Palewood', 6, 900, 20, '#c0e0b0', [1, 2]], ['guardBramble', 'Bramblewick', 10, 1700, 30, '#80e090', [2, 3]], ['guardDust', 'Dustpan', 13, 2800, 42, '#ffd090', [2, 4]],
    ['guardLea', 'Thunderlea', 15, 3400, 48, '#a0e0ff', [3, 4]], ['guardPine', 'Elderpine', 17, 4400, 56, '#a0ffc0', [3, 5]], ['guardKeel', 'Broken Keel', 20, 6500, 76, '#90e0d0', [4, 6]],
    ['guardCoral', 'Coralspire', 20, 7000, 80, '#ff90a0', [4, 6]], ['guardCandle', 'Candlefall', 20, 7000, 80, '#ffe0a0', [4, 6]], ['guardGate', 'Emptygate', 20, 7000, 80, '#d0d8e8', [4, 6]], ['guardEmber', 'Emberrift', 20, 8000, 86, '#ff7050', [4, 6]],
    ['guardDarksea', 'Drowning Dark', 20, 16000, 110, '#50b0ff', [6, 7]], ['guardFernmaw', 'Fernmaw', 20, 16000, 110, '#b0e060', [6, 7]], ['guardPetal', 'Petalreach', 20, 16000, 110, '#ffa0e0', [6, 7]], ['guardRedroot', 'Redroot', 20, 16000, 110, '#ff5060', [6, 7]], ['guardFrost', 'Runefrost', 20, 16000, 110, '#c0e0ff', [6, 7]],
  ]) guardian(key, `${name} Beacon Guardian`, lvl, hp, dmg, color, tiers);

  // --- More heroes of the Rad Deity ---------------------------------------------------------------------------------
  enemy('abbot', { name: 'The Abbot Without', role: 'hero', lvl: 20, hp: 12000, xp: 2400, def: 14, size: 2.4, speed: 2, ai: 'orbit', keep: 6, group: [1, 1], score: 60,
    attacks: [hit(1500, { n: 9, arc: 90, dmg: 72, speed: 6, life: 1800, sprite: 'star', color: '#fff0c0' }), hit(2600, { n: 16, arc: 360, dmg: 62, speed: 4.4, life: 2500, sprite: 'ball', color: '#d0c0ff', ...blind })],
    spawn: { key: 'acolyte', n: 2, every: 8000, max: 4 }, loot: [gear(4, 6, 0.9), pot('any', 0.6), ut('egg', 0.05), heal(0.6)] });
  enemy('keelhauler', { name: 'Mother of Barnacles', role: 'hero', lvl: 19, hp: 11000, xp: 2200, def: 18, size: 2.8, speed: 1.6, group: [1, 1], score: 60,
    attacks: [hit(1200, { n: 6, arc: 70, dmg: 70, speed: 7, life: 1500, sprite: 'rockshot', size: 0.7, color: '#a0d8d0' }), hit(2400, { dmg: 110, bomb: true, life: 1100, radius: 2.8, color: '#60c0b0', ...slow })],
    spawn: { key: 'corsair', n: 2, every: 8000, max: 4 }, loot: [gear(4, 6, 0.9), pot('any', 0.6), ut('egg', 0.05), heal(0.6)] });
  enemy('cinderlord', { name: 'Vessick, Lord of Cinders', role: 'hero', lvl: 20, hp: 14000, xp: 2800, def: 20, size: 2.6, speed: 2.6, ai: 'charge', group: [1, 1], score: 60,
    attacks: [hit(1100, { n: 5, arc: 50, dmg: 82, speed: 7.5, life: 1300, sprite: 'fire', size: 0.8, color: '#ff6030' }), hit(2200, { n: 12, arc: 360, dmg: 70, speed: 5, life: 2200, sprite: 'fire', color: '#ffb050' }, { mode: 'spin', step: 15 })],
    spawn: { key: 'brimling', n: 2, every: 8000, max: 4 }, loot: [gear(4, 6, 0.9), pot('any', 0.7), ut('egg', 0.05), heal(0.6)] });
  // --- And one more thing that answers when a hero falls --------------------------------------------------------------
  enemy('tidecaller', { name: 'The Tide That Walks', role: 'encounter', lvl: 20, hp: 26000, xp: 4600, def: 18, size: 3.4, group: [1, 1], score: 160, ai: 'chase', speed: 1.5, sight: 14,
    phases: [
      { at: 1, say: 'The shore has moved.', attacks: [hit(1500, { n: 11, arc: 120, dmg: 78, speed: 5.5, life: 2300, sprite: 'ball', size: 0.8, color: '#70c8ff' }), hit(2700, { n: 3, arc: 360, dmg: 80, speed: 6, life: 2000, wave: 1.4, color: '#ffffff', ...slow }, { mode: 'spin', step: 41 })] },
      { at: 0.55, say: 'You are under it now.', ai: 'orbit', keep: 5, speed: 2.4, attacks: [hit(380, { n: 3, arc: 360, dmg: 72, speed: 5, life: 2500, sprite: 'ball', color: '#a0e8ff' }, { mode: 'spin', step: 19 }), hit(2000, { dmg: 130, bomb: true, life: 1000, radius: 3, color: '#4090ff', ...confuse })] },
      { at: 0.2, say: 'Breathe in.', ai: 'chase', speed: 3, attacks: [hit(650, { n: 14, arc: 360, dmg: 76, speed: 6, life: 1900, sprite: 'shard', size: 0.7, color: '#d0f8ff' }, { mode: 'spin', step: 9 })] },
    ],
    loot: [gear(5, 7, 0.8), pot('any', 1), pot('any', 0.6), pot('hp', 0.25), pot('mp', 0.25), ut('pearl', 0.04), ut('egg', 0.15), ut('invite', 0.08), heal(1)] });
}
export const MORE_BIOMES = [
  { key: 'pale', name: 'Palewood', tile: 'PALE', guard: 'guardPale', lvl: 4, at: [0.63, 0.735] },
  { key: 'bramble', name: 'Bramblewick', tile: 'BRAMBLE', guard: 'guardBramble', lvl: 8, at: [0.29, 0.64] },
  { key: 'dust', name: 'The Dustpan', tile: 'DUST', guard: 'guardDust', lvl: 11, at: [0.71, 0.625] },
  { key: 'lea', name: 'Thunderlea', tile: 'LEA', guard: 'guardLea', lvl: 13, at: [0.2, 0.52] },
  { key: 'pine', name: 'Elderpine', tile: 'PINE', guard: 'guardPine', lvl: 15, at: [0.4, 0.525] },
  { key: 'keel', name: 'The Broken Keel', tile: 'KEEL', guard: 'guardKeel', lvl: 18, at: [0.81, 0.51] },
  { key: 'coral', name: 'Coralspire', tile: 'CORAL', guard: 'guardCoral', lvl: 20, at: [0.18, 0.395] },
  { key: 'candle', name: 'Candlefall', tile: 'CANDLE', guard: 'guardCandle', lvl: 20, at: [0.665, 0.41] },
  { key: 'gate', name: 'Emptygate', tile: 'GATE', guard: 'guardGate', lvl: 20, at: [0.82, 0.385] },
  { key: 'ember', name: 'Emberrift', tile: 'EMBER', guard: 'guardEmber', lvl: 20, at: [0.5, 0.3] },
  { key: 'darksea', name: 'The Drowning Dark', tile: 'DARKSEA', guard: 'guardDarksea', lvl: 20, hard: true, at: [0.235, 0.27] },
  { key: 'fernmaw', name: 'Fernmaw', tile: 'FERNMAW', guard: 'guardFernmaw', lvl: 20, hard: true, at: [0.37, 0.255] },
  { key: 'petal', name: 'Petalreach', tile: 'PETAL', guard: 'guardPetal', lvl: 20, hard: true, at: [0.76, 0.27] },
  { key: 'redroot', name: 'Redroot', tile: 'REDROOT', guard: 'guardRedroot', lvl: 20, hard: true, at: [0.63, 0.265] },
  { key: 'frost', name: 'Runefrost', tile: 'FROST', guard: 'guardFrost', lvl: 20, hard: true, at: [0.5, 0.17] },
];
