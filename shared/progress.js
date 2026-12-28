// What an account keeps between characters: stars, permanent boosts, pets, seasons and the shop.
import { CLASS_KEYS } from './stats.js';
import { UT, STAT_POTS, ITEMS, SHORT_KINDS } from './items.js';
import { BIOMES, DUNGEONS } from './enemies.js';
import { rng } from './util.js';

/** Fame one character must reach for each of a class's five stars. */
export const STAR_GOALS = [20, 150, 400, 800, 2000];
export const starsFor = (fame = 0) => STAR_GOALS.filter((g) => fame >= g).length;
export const countStars = (best = {}) => CLASS_KEYS.reduce((n, k) => n + starsFor(best[k]), 0);
export const STAR_COLORS = [[80, '#ffffff'], [60, '#ffd54a'], [40, '#ff9a4a'], [20, '#ff6a6a'], [10, '#7fb2ff'], [1, '#9fe0a0']];
export const starColor = (n) => STAR_COLORS.find(([min]) => n >= min)?.[1] ?? '#b9b0cc';

/** Clears of a dungeon needed for each step of a permanent boost. */
export const RAISE_STEPS = [1, 3, 6, 10, 15];
export const raiseLevel = (clears = 0) => RAISE_STEPS.filter((n) => clears >= n).length;
export const raiseAmount = (stat, clears) => raiseLevel(clears) * (stat < 2 ? 5 : 1);
/** [dungeon key, stat] for every dungeon that can raise something. */
export const RAISES = Object.entries(DUNGEONS).filter(([, d]) => d.raise !== undefined).map(([k, d]) => [k, d.raise]).sort((a, b) => a[1] - b[1]);

// --- Pets ---------------------------------------------------------------------
// does: what it helps with. rare ones only hatch from gilded eggs.
export const PETS = [
  { name: 'Pond Frog', sprite: 'petFrog', does: 'heal' }, { name: 'Lost Lamb', sprite: 'petLamb', does: 'heal' }, { name: 'Night Owlet', sprite: 'petOwl', does: 'mana' },
  { name: 'Lamp Moth', sprite: 'petMoth', does: 'mana' }, { name: 'Alley Kitten', sprite: 'petCat', does: 'attack' }, { name: 'Ember Newt', sprite: 'petNewt', does: 'attack' },
  { name: 'Pocket Phoenix', sprite: 'petPhoenix', does: 'heal', rare: true }, { name: 'Small Moon', sprite: 'petMoon', does: 'mana', rare: true }, { name: 'Rad Pup', sprite: 'petPup', does: 'attack', rare: true },
];
export const MAX_PETS = 6;
export const petNeeds = (level) => 20 + level * 12;
export const petPower = (does, level) => Math.round(does === 'heal' ? 5 + level * 0.9 : does === 'mana' ? 4 + level * 0.6 : 12 + level * 7);
export const PET_EVERY = { heal: 3000, mana: 3000, attack: 1500 };
export const petDoes = (does, level) => (does === 'heal' ? `Heals you for ${petPower(does, level)} every 3 seconds` : does === 'mana' ? `Restores ${petPower(does, level)} magic every 3 seconds` : `Hits something near you for ${petPower(does, level)} every 1.5 seconds`);
/** How much a pet grows from eating an item. Eggs and keys are not food. */
export function foodValue(id) {
  const it = ITEMS[id]; if (!it || it.kind === 'egg' || it.kind === 'key') return 0;
  if (it.kind === 'potion') return it.stat === undefined ? 5 : it.stat < 2 ? 150 : 60;
  if (it.tier === undefined) return 300;
  const t = SHORT_KINDS.includes(it.kind) ? it.tier * 2 : it.tier; return 5 * (t + 1) ** 2;
}

// --- Shop -----------------------------------------------------------------------
export const GUILD_COST = 100, GUILD_MAX = 50, MAX_SLOTS = 6, MAX_VAULT = 48;
export const SHOP = [
  { name: 'Speckled Egg', fame: 75, item: UT.egg, text: 'Hatches a pet that follows you and helps.' },
  { name: 'Essence of Vitality', fame: 40, item: STAT_POTS.vit, text: 'One essence, no questions.' },
  { name: 'Essence of Life', fame: 200, item: STAT_POTS.hp, text: 'Raises health by 5.' },
  { name: 'Unsigned Invitation', fame: 400, item: UT.invite, text: 'Opens the way below the castle, once the Rad Deity has fallen.' },
  { name: 'Vault space', fame: 150, does: 'vault', text: 'Eight more places in your vault.' },
  { name: 'Character slot', fame: 250, does: 'slot', text: 'Room for one more character.' },
];

// --- Seasons ----------------------------------------------------------------------
const THEMES = ['Long Dark', 'Thaw', 'First Green', 'Loud Rain', 'Wildflowers', 'High Sun', 'Dust and Thunder', 'Slow Heat', 'Harvest', 'Lanterns', 'Bare Branches', 'Deep Frost'];
export const TIER_POINTS = 100;
/** Rewards along the season track. */
export const TRACK = [{ fame: 25 }, { item: STAT_POTS.spd }, { fame: 25 }, { item: UT.egg }, { item: STAT_POTS.dex }, { fame: 50 }, { item: STAT_POTS.att }, { item: STAT_POTS.def }, { fame: 75 }, { item: STAT_POTS.hp }, { item: STAT_POTS.mp }, { item: UT.goldEgg }];
const cache = new Map();
/** The season for a moment in time. One lasts a calendar month, and everyone works it out the same way. */
export function seasonAt(ms) {
  const d = new Date(ms), y = d.getUTCFullYear(), m = d.getUTCMonth(), id = y * 12 + m;
  if (cache.has(id)) return cache.get(id);
  const r = rng(id * 7919), of = (l) => l[Math.floor(r() * l.length)];
  const doors = Object.keys(DUNGEONS).filter((k) => DUNGEONS[k].layout !== 'arena'), easy = doors.filter((k) => DUNGEONS[k].lvl < 20), hard = doors.filter((k) => DUNGEONS[k].lvl === 20);
  const low = of(BIOMES.filter((b) => b.lvl < 18)), high = of(BIOMES.filter((b) => b.lvl >= 18 && !b.hard)), a = of(easy), b = of(hard);
  const s = { id, name: `Season of ${THEMES[m]}`, ends: Date.UTC(y, m + 1, 1), featured: b, quests: [
    { on: `biome:${low.key}`, n: 60, text: `Defeat 60 creatures in ${low.name}` },
    { on: `biome:${high.key}`, n: 40, text: `Defeat 40 creatures in ${high.name}` },
    { on: `clear:${a}`, n: 3, text: `Clear ${DUNGEONS[a].name} 3 times` },
    { on: `clear:${b}`, n: 2, text: `Clear ${DUNGEONS[b].name} 2 times` },
    { on: 'beacon', n: 5, text: 'Help free 5 beacons' },
    { on: 'hero', n: 5, text: 'Defeat 5 heroes of the Rad Deity' },
    { on: 'clear:castle', n: 1, text: 'Defeat the Rad Deity in his castle' },
  ] };
  cache.set(id, s); return s;
}
export const QUEST_POINTS = 120;
