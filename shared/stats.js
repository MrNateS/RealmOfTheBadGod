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
};
export const CLASS_KEYS = Object.keys(CLASSES);

export function statsAtLevel(cls, level) {
  const c = CLASSES[cls], t = (level - 1) / (MAX_LEVEL - 1);
  return c.base.map((b, i) => Math.round(b + (c.at20[i] - b) * t));
}

export const xpForLevel = (level) => 50 + (level - 1) * 100;
/** Experience past level 20 that makes one point of fame. */
export const XP_PER_FAME = 400;

export const damageMult = (att, fx = 0) => (fx & FX.WEAK ? 0.5 : 0.55 + att / 55);
export function moveSpeed(spd, fx = 0) {
  if (fx & FX.PARALYZED) return 0;
  const s = fx & FX.SLOWED ? 4.2 : 4.2 + 0.07 * spd;
  return fx & FX.SWIFT ? s * 1.5 : s;
}
export function attackRate(dex, fx = 0) {
  const r = fx & FX.DAZED ? 1.6 : 1.6 + 0.08 * dex;
  return fx & FX.FRENZY ? r * 1.25 : r;
}
export const hpRegen = (vit) => 1.5 + 0.2 * vit;
export const mpRegen = (wis) => 1 + 0.11 * wis;
export function damageTaken(raw, def, pierce, fx = 0) {
  if (pierce || fx & FX.BROKEN) return raw;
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
