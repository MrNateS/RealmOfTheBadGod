import { FX, MAX_LEVEL } from './constants.js';

export const STATS = ['hp', 'mp', 'att', 'def', 'spd', 'dex', 'vit', 'wis'];
export const STAT_LABEL = ['HP', 'MP', 'ATT', 'DEF', 'SPD', 'DEX', 'VIT', 'WIS'];

//                         HP   MP  ATT DEF SPD DEX VIT WIS
export const CLASSES = {
  wizard: {
    name: 'Wizard', weapon: 'staff', ability: 'spell', armor: 'robe',
    blurb: 'Long range and high damage, but fragile.',
    base: [110, 110, 13, 0, 11, 14, 11, 13],
    at20: [540, 310, 52, 4, 36, 48, 24, 44],
    cap: [640, 410, 74, 24, 52, 72, 42, 64],
  },
  priest: {
    name: 'Priest', weapon: 'wand', ability: 'tome', armor: 'robe',
    blurb: 'Heals everyone nearby. Safe range, lower damage.',
    base: [115, 115, 11, 0, 12, 12, 11, 15],
    at20: [560, 320, 38, 6, 42, 38, 28, 54],
    cap: [660, 420, 54, 26, 58, 54, 44, 76],
  },
  warrior: {
    name: 'Warrior', weapon: 'sword', ability: 'helm', armor: 'heavy',
    blurb: 'Fights up close and speeds up the whole group.',
    base: [190, 90, 14, 1, 8, 10, 12, 9],
    at20: [690, 190, 52, 10, 34, 34, 48, 28],
    cap: [800, 260, 74, 30, 48, 52, 72, 46],
  },
  tinker: {
    name: 'Tinker', weapon: 'crossbow', ability: 'gadget', armor: 'leather',
    blurb: 'Builds sentries that shoot for the whole group.',
    base: [130, 100, 12, 0, 11, 11, 11, 12],
    at20: [600, 260, 46, 8, 38, 38, 32, 40],
    cap: [710, 350, 66, 28, 54, 58, 50, 62],
  },
  duelist: {
    name: 'Duelist', weapon: 'rapier', ability: 'guard', armor: 'leather',
    blurb: 'Fast and close. Blocks a volley, then throws it back.',
    base: [150, 90, 13, 0, 13, 13, 11, 9],
    at20: [620, 200, 48, 8, 46, 46, 34, 28],
    cap: [730, 270, 70, 28, 66, 70, 52, 46],
  },
  witch: {
    name: 'Witch', weapon: 'orb', ability: 'flask', armor: 'robe',
    blurb: 'Slow heavy orbs, and clouds that burn and slow.',
    base: [105, 120, 13, 0, 10, 10, 12, 14],
    at20: [545, 330, 50, 5, 34, 36, 28, 50],
    cap: [645, 430, 72, 24, 50, 56, 44, 72],
  },
  // The rest are earned: `needs` is the class and level that unlocks them.
  archer: {
    name: 'Archer', weapon: 'bow', ability: 'quiver', armor: 'leather', needs: ['wizard', 5],
    blurb: 'Three arrows at once, and a heavy one that pins enemies down.',
    base: [125, 100, 12, 0, 11, 12, 11, 10], at20: [590, 240, 52, 7, 40, 40, 30, 36], cap: [700, 330, 74, 26, 56, 60, 46, 56],
  },
  knight: {
    name: 'Knight', weapon: 'sword', ability: 'shield', armor: 'heavy', needs: ['warrior', 5],
    blurb: 'Bashes enemies silent so everyone else can hit them.',
    base: [195, 90, 13, 2, 8, 10, 13, 9], at20: [700, 190, 48, 14, 32, 32, 52, 28], cap: [820, 260, 68, 38, 46, 50, 76, 46],
  },
  rogue: {
    name: 'Rogue', weapon: 'dagger', ability: 'cloak', armor: 'leather', needs: ['duelist', 5],
    blurb: 'Turns invisible. Nothing shoots at what it cannot see.',
    base: [135, 95, 12, 0, 14, 13, 11, 10], at20: [600, 220, 48, 7, 50, 46, 32, 32], cap: [710, 300, 68, 26, 74, 70, 48, 50],
  },
  stormcaller: {
    name: 'Stormcaller', weapon: 'wand', ability: 'scepter', armor: 'robe', needs: ['priest', 5],
    blurb: 'Lightning that jumps from one enemy to the next.',
    base: [110, 115, 13, 0, 11, 13, 11, 13], at20: [550, 325, 50, 5, 38, 42, 26, 48], cap: [650, 425, 72, 24, 54, 62, 42, 70],
  },
  trapper: {
    name: 'Trapper', weapon: 'bow', ability: 'trap', armor: 'leather', needs: ['tinker', 5],
    blurb: 'Lays traps that burst and hold whatever steps on them.',
    base: [130, 100, 12, 0, 12, 12, 12, 11], at20: [600, 250, 50, 8, 40, 40, 34, 38], cap: [710, 340, 72, 28, 56, 60, 50, 58],
  },
  mystic: {
    name: 'Mystic', weapon: 'staff', ability: 'charm', armor: 'robe', needs: ['witch', 5],
    blurb: 'Stops a whole pack in time, and cracks the armor of bosses.',
    base: [110, 120, 12, 0, 11, 12, 11, 14], at20: [545, 330, 46, 5, 40, 42, 26, 52], cap: [645, 430, 66, 24, 56, 62, 42, 76],
  },
  paladin: {
    name: 'Paladin', weapon: 'sword', ability: 'banner', armor: 'heavy', needs: ['priest', 10],
    blurb: 'A banner that heals the group and makes it hit harder.',
    base: [185, 100, 13, 1, 9, 10, 12, 11], at20: [680, 220, 48, 11, 34, 32, 44, 40], cap: [790, 300, 68, 32, 50, 50, 66, 62],
  },
  necromancer: {
    name: 'Necromancer', weapon: 'staff', ability: 'skull', armor: 'robe', needs: ['wizard', 10],
    blurb: 'Drains life from enemies and shares it with friends.',
    base: [115, 115, 13, 0, 10, 12, 12, 13], at20: [560, 320, 50, 5, 36, 42, 30, 46], cap: [660, 420, 72, 24, 52, 62, 46, 68],
  },
  druid: {
    name: 'Druid', weapon: 'wand', ability: 'totem', armor: 'robe', needs: ['witch', 10],
    blurb: 'Magic fills with every hit. Spend it all to become a bear.',
    base: [140, 100, 12, 0, 11, 11, 13, 12], at20: [620, 260, 46, 8, 40, 38, 44, 42], cap: [730, 350, 66, 28, 58, 58, 66, 62],
  },
  bard: {
    name: 'Bard', weapon: 'bow', ability: 'lute', armor: 'robe', needs: ['archer', 10],
    blurb: 'Songs that stretch the reach of every weapon nearby.',
    base: [115, 115, 11, 0, 12, 12, 11, 14], at20: [560, 310, 44, 5, 42, 40, 28, 52], cap: [660, 410, 62, 24, 58, 60, 44, 74],
  },
  ninja: {
    name: 'Ninja', weapon: 'katana', ability: 'shuriken', armor: 'leather', needs: ['rogue', 10],
    blurb: 'Throws a great star and runs off after it.',
    base: [145, 95, 12, 0, 13, 13, 11, 10], at20: [620, 220, 50, 8, 48, 46, 32, 32], cap: [730, 300, 70, 28, 68, 72, 48, 50],
  },
  trickster: {
    name: 'Trickster', weapon: 'dagger', ability: 'prism', armor: 'leather', needs: ['rogue', 15],
    blurb: 'Blinks away and leaves a copy for enemies to shoot at.',
    base: [135, 100, 12, 0, 14, 13, 11, 11], at20: [600, 240, 48, 7, 50, 46, 30, 36], cap: [710, 320, 68, 26, 76, 70, 46, 56],
  },
  ronin: {
    name: 'Ronin', weapon: 'katana', ability: 'edge', armor: 'heavy', needs: ['knight', 10],
    blurb: 'One wide cut that opens armor for the whole group.',
    base: [175, 90, 14, 1, 10, 11, 12, 9], at20: [660, 200, 52, 10, 38, 38, 42, 30], cap: [770, 270, 74, 30, 56, 60, 62, 48],
  },
  blademaster: {
    name: 'Blademaster', weapon: 'katana', ability: 'sheath', armor: 'heavy', needs: ['ronin', 15],
    blurb: 'Cuts straight through a crowd and comes out behind it.',
    base: [170, 90, 14, 1, 11, 12, 11, 9], at20: [650, 200, 54, 9, 42, 42, 36, 30], cap: [760, 270, 76, 28, 62, 66, 54, 48],
  },
};
/** Classes anyone may start with, or that this account has earned. `reach` is the best level per class. */
export const unlocked = (cls, reach = {}) => { const n = CLASSES[cls].needs; return !n || (reach[n[0]] ?? 0) >= n[1] || (reach[cls] ?? 0) > 0; };
export const CLASS_KEYS = Object.keys(CLASSES);

export function statsAtLevel(cls, level) {
  const c = CLASSES[cls], t = (level - 1) / (MAX_LEVEL - 1);
  return c.base.map((b, i) => Math.round(b + (c.at20[i] - b) * t));
}

export const xpForLevel = (level) => 50 + (level - 1) * 100;
/** Experience past level 20 that makes one point of fame. */
export const XP_PER_FAME = 400;

export const damageMult = (att, fx = 0) => (fx & FX.WEAK ? 0.5 : 0.55 + att / 55) * (fx & FX.DAMAGING ? 1.25 : 1);
export function moveSpeed(spd, fx = 0) {
  if (fx & FX.PARALYZED) return 0;
  const s = fx & FX.SLOWED ? 4.2 : 4.2 + 0.07 * spd;
  return fx & (FX.SWIFT | FX.BEAST) ? s * 1.4 : s;
}
export function attackRate(dex, fx = 0) {
  const r = fx & FX.DAZED ? 1.6 : 1.6 + 0.08 * dex;
  return fx & FX.FRENZY ? r * 1.25 : r;
}
export const hpRegen = (vit) => 1.5 + 0.2 * vit;
export const mpRegen = (wis) => 1 + 0.11 * wis;
export function damageTaken(raw, def, pierce, fx = 0) {
  if (pierce || fx & FX.BROKEN) return raw;
  if (fx & FX.ARMORED) def *= 1.5;
  return Math.max(Math.ceil(raw * 0.1), raw - def);
}
/** A hit larger than this puts a player in combat. */
export function combatTrigger(def) {
  if (def <= 15) return def;
  if (def <= 30) return 15 + (def - 15) * 0.75;
  if (def <= 45) return 26.25 + (def - 30) * 0.5;
  return 33.75 + (def - 45) * 0.25;
}
export const combatMs = (vit) => Math.max(1000, 7000 - 40 * vit);
