import { FX, MAX_LEVEL } from './constants.js';

export const STATS = ['hp', 'mp', 'att', 'def', 'spd', 'dex', 'vit', 'wis'];
export const STAT_LABEL = ['HP', 'MP', 'ATT', 'DEF', 'SPD', 'DEX', 'VIT', 'WIS'];

//                         HP   MP  ATT DEF SPD DEX VIT WIS
export const CLASSES = {
  wizard: {
    name: 'Wizard', weapon: 'staff', ability: 'spell', armor: 'robe',
    blurb: 'Long range and high damage, but fragile.',
    base: [100, 100, 12, 0, 10, 15, 12, 12],
    at20: [575, 290, 50, 5, 35, 50, 25, 42],
    cap: [670, 385, 75, 25, 50, 75, 40, 60],
  },
  priest: {
    name: 'Priest', weapon: 'wand', ability: 'tome', armor: 'robe',
    blurb: 'Heals everyone nearby. Safe range, lower damage.',
    base: [100, 100, 12, 0, 12, 12, 10, 15],
    at20: [575, 290, 36, 5, 40, 40, 25, 55],
    cap: [670, 385, 50, 25, 55, 55, 40, 75],
  },
  warrior: {
    name: 'Warrior', weapon: 'sword', ability: 'helm', armor: 'heavy',
    blurb: 'Fights up close and speeds up the whole group.',
    base: [200, 100, 15, 0, 7, 10, 10, 10],
    at20: [675, 200, 50, 8, 35, 35, 50, 32],
    cap: [770, 252, 75, 25, 50, 50, 75, 50],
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

export const damageMult = (att, fx = 0) => (fx & FX.WEAK ? 0.5 : 0.5 + att / 50);
export function moveSpeed(spd, fx = 0) {
  if (fx & FX.PARALYZED) return 0;
  const s = fx & FX.SLOWED ? 4 : 4 + 5.6 * (spd / 75);
  return fx & FX.SPEEDY ? s * 1.5 : s;
}
export function attackRate(dex, fx = 0) {
  const r = fx & FX.DAZED ? 1.5 : 1.5 + 6.5 * (dex / 75);
  return fx & FX.BERSERK ? r * 1.25 : r;
}
export const hpRegen = (vit) => 1 + 0.24 * vit;
export const mpRegen = (wis) => 0.5 + 0.12 * wis;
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
