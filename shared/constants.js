export const SIM_MS = 50;          // server simulation step
export const SEND_EVERY = 2;       // network frame every N steps (10 per second)
export const INPUT_MS = 100;       // browser sends its input this often
export const VIEW_R = 28;          // tiles a player can see
export const NEAR_R = 9;           // things beyond this update half as often
export const FAR_R = 15;           // and beyond this, a quarter as often
export const SHARE_R = 17;         // kills this close give you experience
export const DASH = { tiles: 3.5, ms: 140, wait: 1000, max: 2, safe: 170 };  // a burst of movement. Each charge takes `wait` ms to come back; nothing can hit you for `safe` ms
export const POS = 64;             // position precision: 1/64 tile
export const REALM_CAP = 85;
export const MAX_LEVEL = 20;
export const MAX_POTS = 6;
export const VAULT_SIZE = 16;
export const CHAR_SLOTS = 3;
export const CLOSE_MS = 120000;    // realm closing countdown
export const MAX_REWIND_MS = 500;  // how far behind the server a browser may be
export const PLAYER_GRACE_MS = 2500;  // no damage right after arriving

export const KIND = { PLAYER: 0, ENEMY: 1, PORTAL: 2, BAG: 3, DEVICE: 4 };

// Status effects, one bit each.
export const FX = {
  SWIFT: 1, FRENZY: 2, SLOWED: 4, WEAK: 8, QUIET: 16, PARALYZED: 32,
  DAZED: 64, SICK: 128, BROKEN: 256, INVULN: 512, HEALING: 1024, COMBAT: 2048,
};
export const FX_NAMES = {
  1: 'Swift', 2: 'Frenzied', 4: 'Slowed', 8: 'Weak', 16: 'Quiet', 32: 'Paralyzed',
  64: 'Dazed', 128: 'Sick', 256: 'Armor broken', 1024: 'Healing',
};

// One-off visual events.
export const VFX = { HEAL: 1, BUFF: 2, BLAST: 3, TELEPORT: 4, LEVEL: 5, DEATH: 6, GUARD: 7 };

// Things players place on the ground, by type.
export const DEVICE = { SENTRY: 0, CLOUD: 1 };

export const BAG = { PLAIN: 0, FINE: 1, ESSENCE: 2, RELIC: 3 };
