export const RULES = 13;           // raise when the network format or game data changes, so pages from before an update ask to be reloaded
export const SIM_MS = 50;          // server simulation step
export const SEND_EVERY = 2;       // network frame every N steps (10 per second)
export const INPUT_MS = 100;       // browser sends its input this often, or half as often where nothing can hurt it
export const CALM_SEND = 3;        // and such a place sends one network frame in three
export const VIEW_R = 28;          // tiles a player can see
export const NEAR_R = 9;           // things beyond this update half as often
export const FAR_R = 15;           // and beyond this, a quarter as often
export const SHARE_R = 17;         // kills this close give you experience
export const DASH = { tiles: 3.5, ms: 140, wait: 1500, max: 2, safe: 170 };  // a burst of movement. Each charge takes `wait` ms to come back; nothing can hit you for `safe` ms
export const POS = 64;             // position precision: 1/64 tile
export const REALM_CAP = 85;
export const MAX_LEVEL = 20;
export const MAX_POTS = 6;
export const VAULT_SIZE = 16;
export const CHAR_SLOTS = 3;       // to begin with; more can be bought with fame
export const CLOSE_MS = 120000;    // realm closing countdown
export const MAX_REWIND_MS = 500;  // how far behind the server a browser may be
export const PLAYER_GRACE_MS = 2500;  // no damage right after arriving

export const KIND = { PLAYER: 0, ENEMY: 1, PORTAL: 2, BAG: 3, DEVICE: 4 };

// Status effects, one bit each.
export const FX = {
  SWIFT: 1, FRENZY: 2, SLOWED: 4, WEAK: 8, QUIET: 16, PARALYZED: 32,
  DAZED: 64, SICK: 128, BROKEN: 256, INVULN: 512, HEALING: 1024, COMBAT: 2048,
  STUNNED: 4096, CONFUSED: 8192, BLIND: 16384, INVISIBLE: 32768, DAMAGING: 65536, ARMORED: 1 << 17, INSPIRED: 1 << 18, BEAST: 1 << 19, STASIS: 1 << 20,
};
export const FX_NAMES = {
  1: 'Swift', 2: 'Frenzied', 4: 'Slowed', 8: 'Weak', 16: 'Quiet', 32: 'Paralyzed',
  64: 'Dazed', 128: 'Sick', 256: 'Armor broken', 1024: 'Healing',
  4096: 'Stunned', 8192: 'Confused', 16384: 'Blind', 32768: 'Invisible', 65536: 'Damaging', [1 << 17]: 'Armored', [1 << 18]: 'Inspired', [1 << 19]: 'Beast form', [1 << 20]: 'Frozen in time',
};

/** The effects worth having; the rest are drawn as warnings. */
export const FX_GOOD = FX.SWIFT | FX.FRENZY | FX.HEALING | FX.INVISIBLE | FX.DAMAGING | FX.ARMORED | FX.INSPIRED | FX.BEAST;

// One-off visual events.
export const VFX = { HEAL: 1, BUFF: 2, BLAST: 3, TELEPORT: 4, LEVEL: 5, DEATH: 6, GUARD: 7, DRAIN: 8, STASIS: 9, TRAP: 10, HATCH: 11 };

// Things players place on the ground, by type.
export const DEVICE = { SENTRY: 0, CLOUD: 1, TRAP: 2, DECOY: 3 };

export const BAG = { PLAIN: 0, FINE: 1, ESSENCE: 2, RELIC: 3 };
