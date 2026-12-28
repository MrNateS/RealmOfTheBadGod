// Ten more dungeons, and the two fights that come after the Rad Deity's castle.
import { FX } from './constants.js';

const slow = { fx: FX.SLOWED, fxMs: 2500 }, weak = { fx: FX.WEAK, fxMs: 3000 }, quiet = { fx: FX.QUIET, fxMs: 3000 }, sick = { fx: FX.SICK, fxMs: 4000 }, daze = { fx: FX.DAZED, fxMs: 2500 };
const stun = { fx: FX.STUNNED, fxMs: 1500 }, confuse = { fx: FX.CONFUSED, fxMs: 2600 }, blind = { fx: FX.BLIND, fxMs: 3500 }, broken = { fx: FX.BROKEN, fxMs: 3000 }, para = { fx: FX.PARALYZED, fxMs: 700 };

export function addDepths({ enemy, hit, gear, pot, ut, heal }) {
  const boss = (key, o) => enemy(key, { role: 'boss', group: [1, 1], ...o });
  // --- The Silk Hollow: swarms ----------------------------------------------------
  enemy('silkling', { name: 'Silkling', lvl: 7, hp: 70, xp: 22, speed: 4.2, group: [3, 6], attacks: [hit(1300, { dmg: 15, speed: 6, life: 600, sprite: 'ball', color: '#f0f0ff' })], loot: [heal(0.08)] });
  enemy('spinner', { name: 'Hollow Spinner', lvl: 8, hp: 220, xp: 48, def: 3, size: 1.3, speed: 2.6, ai: 'orbit', keep: 5, group: [1, 2], attacks: [hit(1700, { n: 5, arc: 50, dmg: 20, speed: 5, life: 1300, sprite: 'shard', color: '#ffffff', ...slow })], loot: [gear(1, 3, 0.12), heal()] });
  boss('weaver', { name: 'Grandmother Weaver', lvl: 9, hp: 4200, xp: 720, def: 5, size: 2.6, speed: 2.4,
    phases: [
      { at: 1, say: 'So many visitors. So little silk.', ai: 'orbit', keep: 5, attacks: [hit(1300, { n: 6, arc: 70, dmg: 24, speed: 5.5, life: 1600, sprite: 'shard', color: '#ffffff', ...slow })], spawn: { key: 'silkling', n: 4, every: 6000, max: 10 } },
      { at: 0.5, say: 'Eat, children.', ai: 'chase', attacks: [hit(700, { n: 5, arc: 360, dmg: 24, speed: 5, life: 1800, sprite: 'ball', color: '#d0c0ff' }, { mode: 'spin', step: 27 })], spawn: { key: 'silkling', n: 5, every: 5000, max: 14 } },
    ], loot: [gear(2, 4, 1), gear(2, 3, 0.5), pot('dex', 0.4), pot('any', 0.3), ut('silkRobe', 0.03), ut('egg', 0.06), heal(1)] });
  // --- The Overgrown Maze: getting lost ----------------------------------------------
  enemy('hedgehog', { name: 'Actual Hedge Hog', lvl: 9, hp: 200, xp: 45, def: 4, speed: 3, ai: 'charge', group: [1, 3], attacks: [hit(1500, { n: 6, arc: 360, dmg: 22, speed: 5.5, life: 800, sprite: 'shard', color: '#c0a070' })], loot: [gear(1, 3, 0.1), heal()] });
  enemy('scarebird', { name: 'Clipped Peacock', lvl: 10, hp: 170, xp: 50, speed: 3.6, group: [1, 2], attacks: [hit(1600, { n: 5, arc: 60, dmg: 24, speed: 6, life: 900, sprite: 'star', color: '#60e0d0' })], loot: [gear(1, 3, 0.1), heal()] });
  boss('hedgeking', { name: 'The Hedge King', lvl: 11, hp: 6000, xp: 1000, def: 8, size: 2.6, speed: 2,
    phases: [
      { at: 1, say: 'You took the wrong left.', attacks: [hit(1400, { n: 7, arc: 80, dmg: 32, speed: 6, life: 1500, sprite: 'shard', color: '#90e070' }), hit(2700, { n: 12, arc: 360, dmg: 28, speed: 4, life: 2200, sprite: 'ball', color: '#ffb0d0' })] },
      { at: 0.5, say: 'And the wrong right.', ai: 'charge', speed: 2.8, attacks: [hit(900, { n: 4, arc: 360, dmg: 30, speed: 5.5, life: 1700, wave: 1, sprite: 'shard', color: '#d0ff90', ...confuse }, { mode: 'spin', step: 33 })], spawn: { key: 'hedgehog', n: 2, every: 7000, max: 6 } },
    ], loot: [gear(2, 4, 1), gear(2, 4, 0.6), pot('spd', 0.5), pot('any', 0.3), ut('longshot', 0.02), ut('egg', 0.06), heal(1)] });
  // --- The Coil Pit --------------------------------------------------------------------
  enemy('pitviper', { name: 'Pit Viper', lvl: 14, hp: 260, xp: 95, speed: 4, group: [2, 5], attacks: [hit(1200, { dmg: 38, speed: 8, life: 800, color: '#a0f060' })], loot: [gear(2, 4, 0.06), heal()] });
  enemy('charmer', { name: 'Coil Charmer', lvl: 15, hp: 420, xp: 150, def: 4, ai: 'orbit', keep: 6, group: [1, 2], attacks: [hit(1900, { n: 2, arc: 0, dmg: 42, speed: 5.5, life: 1700, wave: 1.3, color: '#f0d060', ...confuse })], loot: [gear(3, 4, 0.12), heal()] });
  boss('serpent', { name: 'Ssarn, Who Goes Around', lvl: 16, hp: 9500, xp: 1900, def: 12, size: 2.6, speed: 2.6,
    phases: [
      { at: 1, say: 'Round and round.', ai: 'orbit', keep: 5, attacks: [hit(1100, { n: 4, arc: 0, dmg: 50, speed: 6, life: 1900, wave: 1.4, color: '#b0ff60' }), hit(2600, { n: 14, arc: 360, dmg: 44, speed: 4.4, life: 2400, sprite: 'ball', color: '#f0f080', ...sick })], spawn: { key: 'pitviper', n: 3, every: 7000, max: 7 } },
      { at: 0.55, say: 'And round.', ai: 'still', attacks: [hit(240, { n: 2, arc: 360, dmg: 46, speed: 5.4, life: 2300, sprite: 'ball', color: '#d0ff80' }, { mode: 'spin', step: 13 }), hit(2100, { n: 5, arc: 40, dmg: 56, speed: 8, life: 1300, color: '#ffffff', ...sick })] },
      { at: 0.25, say: 'And in.', ai: 'charge', speed: 3.6, attacks: [hit(700, { n: 8, arc: 360, dmg: 50, speed: 6.5, life: 1400, color: '#a0ff40' })] },
    ], loot: [gear(3, 5, 1), gear(3, 5, 0.5), pot('spd', 0.7), pot('dex', 0.4), ut('fang', 0.05), ut('egg', 0.08), heal(1)] });
  // --- The Amber Hive --------------------------------------------------------------------
  enemy('drone', { name: 'Amber Drone', lvl: 16, hp: 220, xp: 100, speed: 5, ai: 'orbit', keep: 4, group: [3, 5], attacks: [hit(1300, { dmg: 44, speed: 8.5, life: 800, sprite: 'shard', color: '#ffd850' })], loot: [heal()] });
  enemy('nurse', { name: 'Hive Nurse', lvl: 17, hp: 620, xp: 180, def: 10, size: 1.3, speed: 2, group: [1, 2], attacks: [hit(1800, { dmg: 70, bomb: true, life: 1200, radius: 2.2, color: '#ffc040', ...slow }), hit(1500, { n: 3, arc: 30, dmg: 46, speed: 6, life: 1200, sprite: 'ball', color: '#ffe890' })], loot: [gear(3, 5, 0.12), heal(0.2)] });
  boss('hivequeen', { name: 'Queen Mellifer', lvl: 18, hp: 12500, xp: 2400, def: 14, size: 2.8, speed: 2.4,
    phases: [
      { at: 1, say: 'The floor is dinner. So are you.', attacks: [hit(1300, { n: 7, arc: 80, dmg: 56, speed: 6.5, life: 1600, sprite: 'shard', color: '#ffd040' }), hit(2300, { dmg: 95, bomb: true, life: 1100, radius: 2.6, color: '#ffb020', ...slow })], spawn: { key: 'drone', n: 3, every: 6000, max: 9 } },
      { at: 0.5, say: 'Faster, my loves.', ai: 'orbit', keep: 5, speed: 3, attacks: [hit(420, { n: 6, arc: 360, dmg: 50, speed: 5, life: 2200, sprite: 'ball', color: '#ffe070' }, { mode: 'spin', step: 11 })], spawn: { key: 'drone', n: 4, every: 5000, max: 12 } },
    ], loot: [gear(4, 5, 1), gear(3, 6, 0.6), pot('vit', 1), pot('hp', 0.12), ut('honey', 0.05), ut('egg', 0.08), heal(1)] });
  // --- The Ember Stair: corridors that hit hard ----------------------------------------------
  enemy('stairimp', { name: 'Stair Imp', lvl: 20, hp: 420, xp: 170, speed: 4.4, ai: 'orbit', keep: 4, group: [3, 5], attacks: [hit(1200, { n: 2, arc: 16, dmg: 62, speed: 8, life: 1000, sprite: 'fire', color: '#ff9040' })], loot: [heal()] });
  enemy('brute', { name: 'Rift Brute', lvl: 20, hp: 1500, xp: 340, def: 18, size: 1.6, speed: 2.8, ai: 'charge', group: [1, 2], attacks: [hit(1300, { n: 5, arc: 60, dmg: 88, speed: 8, life: 750, sprite: 'fire', size: 0.8, color: '#ff5030' })], loot: [gear(4, 6, 0.12), heal(0.2)] });
  boss('archfiend', { name: 'Ozmoth at the Bottom', lvl: 20, hp: 21000, xp: 4200, def: 20, size: 3, speed: 2.4,
    phases: [
      { at: 1, say: 'It goes further down. I do not let people see.', attacks: [hit(1100, { n: 5, arc: 40, dmg: 92, speed: 8, life: 1500, sprite: 'fire', size: 0.8, color: '#ff6030' }), hit(2500, { n: 14, arc: 360, dmg: 74, speed: 5, life: 2200, sprite: 'fire', color: '#ffa040' })], spawn: { key: 'stairimp', n: 2, every: 8000, max: 5 } },
      { at: 0.6, say: 'Mind the step.', ai: 'still', attacks: [hit(300, { n: 4, arc: 360, dmg: 76, speed: 5.4, life: 2400, sprite: 'fire', color: '#ffc060' }, { mode: 'spin', step: 12 }), hit(1600, { dmg: 135, bomb: true, life: 950, radius: 3, color: '#ff3020' })] },
      { at: 0.25, say: 'DOWN.', ai: 'chase', speed: 3.6, attacks: [hit(650, { n: 9, arc: 110, dmg: 90, speed: 7, life: 1400, sprite: 'fire', size: 0.7, color: '#ff4020', ...broken })] },
    ], loot: [gear(5, 6, 0.9), gear(5, 7, 0.15), pot('att', 1), pot('vit', 0.6), pot('hp', 0.2), ut('hide', 0.05), ut('egg', 0.1), ut('invite', 0.03), heal(1)] });
  // --- The Drowned Court ------------------------------------------------------------------------
  enemy('page', { name: 'Drowned Page', lvl: 20, hp: 480, xp: 170, speed: 3.6, group: [2, 4], attacks: [hit(1200, { n: 2, arc: 12, dmg: 60, speed: 7.5, life: 900, sprite: 'ball', color: '#90f0ff' })], loot: [heal()] });
  enemy('crabguard', { name: 'Crab-at-Arms', lvl: 20, hp: 1400, xp: 330, def: 26, size: 1.5, speed: 2.4, group: [1, 2], attacks: [hit(1600, { n: 4, arc: 50, dmg: 78, speed: 6.5, life: 1000, sprite: 'slash', color: '#ffb090', ...stun })], loot: [gear(4, 6, 0.1), heal(0.2)] });
  boss('tidequeen', { name: 'Her Damp Majesty', lvl: 20, hp: 19000, xp: 4000, def: 16, size: 2.8, speed: 2.6,
    phases: [
      { at: 1, say: 'You may kneel. The water will help.', ai: 'orbit', keep: 6, attacks: [hit(1300, { n: 7, arc: 80, dmg: 80, speed: 6, life: 1900, sprite: 'ball', color: '#80e0ff' }), hit(2600, { n: 4, arc: 0, dmg: 84, speed: 6.5, life: 1900, wave: 1.5, color: '#ffffff' })], spawn: { key: 'page', n: 2, every: 7000, max: 6 } },
      { at: 0.55, say: 'Court is in session.', ai: 'still', attacks: [hit(900, { n: 18, arc: 360, dmg: 72, speed: 4.6, life: 2700, sprite: 'ball', color: '#b0f0ff' }, { mode: 'spin', step: 7 }), hit(1500, { n: 3, arc: 14, dmg: 96, speed: 9, life: 1400, sprite: 'shard', color: '#ffd0e0', ...quiet })] },
      { at: 0.22, say: 'Drown politely.', ai: 'chase', speed: 3.2, attacks: [hit(560, { n: 7, arc: 360, dmg: 80, speed: 6, life: 1900, wave: 0.7, sprite: 'ball', color: '#60c8ff' }, { mode: 'spin', step: 24 })] },
    ], loot: [gear(5, 6, 0.9), gear(5, 7, 0.15), pot('wis', 1), pot('mp', 0.35), ut('pearl', 0.05), ut('egg', 0.1), ut('invite', 0.03), heal(1)] });
  // --- The Endless Ledger: blind clerks and moving shelves ------------------------------------------
  enemy('inkblot', { name: 'Spilled Ink', lvl: 20, hp: 420, xp: 165, speed: 3.4, ai: 'wander', group: [2, 4], attacks: [hit(1600, { n: 5, arc: 360, dmg: 58, speed: 5.5, life: 1300, sprite: 'ball', color: '#8080c0', ...blind }, { mode: 'random' })], loot: [heal()] });
  enemy('bookend', { name: 'Animated Bookend', lvl: 20, hp: 1200, xp: 320, def: 22, size: 1.4, speed: 2.4, group: [1, 2], attacks: [hit(1500, { n: 6, arc: 60, dmg: 74, speed: 7, life: 1100, sprite: 'shard', color: '#fff0d0' })], loot: [gear(4, 6, 0.1), heal(0.2)] });
  boss('auditor', { name: 'The Auditor', lvl: 20, hp: 20000, xp: 4100, def: 22, size: 2.6, speed: 2.4,
    phases: [
      { at: 1, say: 'I find several discrepancies. You are one of them.', attacks: [hit(1200, { n: 6, arc: 30, dmg: 82, speed: 8, life: 1500, sprite: 'shard', color: '#ffffff' }), hit(2500, { n: 12, arc: 360, dmg: 70, speed: 4.8, life: 2300, sprite: 'star', color: '#c0b0ff', ...blind })] },
      { at: 0.6, say: 'Carry the one.', ai: 'orbit', keep: 5, speed: 3, attacks: [hit(1000, { n: 1, dmg: 60, speed: 11, life: 1200, size: 0.8, color: '#ffffff' }), hit(400, { n: 4, arc: 360, dmg: 72, speed: 5.4, life: 2200, sprite: 'shard', color: '#ffe0a0' }, { mode: 'spin', step: 20 })], spawn: { key: 'inkblot', n: 2, every: 7000, max: 6 } },
      { at: 0.25, say: 'Balance due: everything.', ai: 'chase', speed: 3, attacks: [hit(800, { n: 16, arc: 360, dmg: 76, speed: 6, life: 1900, sprite: 'star', color: '#ff9090', ...weak })] },
    ], loot: [gear(5, 6, 0.9), gear(5, 7, 0.15), pot('def', 1), pot('dex', 0.6), pot('hp', 0.15), ut('horizon', 0.05), ut('egg', 0.1), ut('invite', 0.03), heal(1)] });
  // --- The Unlit Choir ------------------------------------------------------------------------------------
  enemy('chorister', { name: 'Unlit Chorister', lvl: 20, hp: 520, xp: 175, ai: 'orbit', keep: 5, group: [2, 4], attacks: [hit(1500, { n: 3, arc: 30, dmg: 62, speed: 6, life: 1500, wave: 0.6, color: '#fff0c0' })], loot: [heal()] });
  enemy('bellringer', { name: 'Bent Bellringer', lvl: 20, hp: 1300, xp: 330, def: 16, size: 1.5, speed: 2.6, group: [1, 2], attacks: [hit(1900, { n: 10, arc: 360, dmg: 70, speed: 5.5, life: 1300, sprite: 'ball', color: '#ffd080', ...stun })], loot: [gear(4, 6, 0.1), heal(0.2)] });
  boss('conductor', { name: 'The Conductor in the Dark', lvl: 20, hp: 20000, xp: 4100, def: 16, size: 2.6, speed: 2.8,
    phases: [
      { at: 1, say: 'From the top.', ai: 'orbit', keep: 6, attacks: [hit(1000, { n: 2, arc: 0, dmg: 82, speed: 6.5, life: 1900, wave: 1.6, sprite: 'star', color: '#ffe0a0' }), hit(2300, { n: 15, arc: 360, dmg: 72, speed: 4.4, life: 2600, sprite: 'ball', color: '#e0c0ff' })], spawn: { key: 'chorister', n: 2, every: 8000, max: 5 } },
      { at: 0.55, say: 'Quieter. Much quieter.', ai: 'still', attacks: [hit(330, { n: 3, arc: 360, dmg: 74, speed: 5, life: 2500, wave: 0.5, sprite: 'star', color: '#ffffff' }, { mode: 'spin', step: 16 }), hit(2300, { n: 5, arc: 50, dmg: 88, speed: 7, life: 1500, color: '#c0a0ff', ...quiet })] },
      { at: 0.2, say: 'And... everyone.', ai: 'chase', speed: 3.2, attacks: [hit(700, { n: 12, arc: 360, dmg: 78, speed: 6.5, life: 1700, sprite: 'star', color: '#ffd060' }, { mode: 'spin', step: 15 })] },
    ], loot: [gear(5, 6, 0.9), gear(5, 7, 0.15), pot('wis', 1), pot('mp', 0.35), pot('spd', 0.5), ut('bell', 0.05), ut('egg', 0.1), ut('invite', 0.03), heal(1)] });
  // --- The Tomb of Three Crowns: three bosses at once ---------------------------------------------------------
  enemy('embalmed', { name: 'Embalmed Guard', lvl: 20, hp: 1500, xp: 360, def: 20, size: 1.4, speed: 2.4, group: [1, 3], attacks: [hit(1500, { n: 5, arc: 50, dmg: 82, speed: 6.5, life: 1200, color: '#f0e0a0', ...slow })], loot: [gear(5, 6, 0.1), heal(0.2)] });
  enemy('scarabswarm', { name: 'Tomb Scarab', lvl: 20, hp: 380, xp: 150, def: 12, speed: 4.8, group: [3, 6], attacks: [hit(1200, { dmg: 66, speed: 8, life: 700, sprite: 'shard', color: '#ffd040' })], loot: [heal()] });
  const crown = (key, name, tint, say, phases, loot) => boss(key, { name, lvl: 20, hp: 17000, xp: 3600, def: 22, size: 2.4, speed: 2.2, sprite: 'pharaoh', tint, phases: phases.map((p, i) => (i ? p : { at: 1, say, ...p })), loot: [gear(5, 7, 0.5), ...loot, ut('scarabRing', 0.03), ut('egg', 0.08), ut('invite', 0.04), heal(1)] });
  crown('crownSun', 'Amenket of the Sun', '#ffe08a', 'My brothers sleep. Lower your voice.', [
    { attacks: [hit(1200, { n: 7, arc: 70, dmg: 88, speed: 7, life: 1600, sprite: 'fire', color: '#ffc040' })] },
    { at: 0.5, ai: 'still', attacks: [hit(380, { n: 4, arc: 360, dmg: 78, speed: 5, life: 2300, sprite: 'fire', color: '#ffe080' }, { mode: 'spin', step: 17 })] }], [pot('hp', 0.5), pot('att', 0.5)]);
  crown('crownMoon', 'Senhotep of the Moon', '#b0c8ff', 'Now look what you have done.', [
    { ai: 'orbit', keep: 6, attacks: [hit(1700, { n: 14, arc: 360, dmg: 74, speed: 4.6, life: 2400, sprite: 'ball', color: '#c0d8ff', ...quiet }), hit(1500, { n: 3, arc: 16, dmg: 90, speed: 8, life: 1400, color: '#ffffff' })] }], [pot('mp', 0.5), pot('wis', 0.5)]);
  crown('crownDust', 'Little Ptah of the Dust', '#d8a878', 'I was dreaming. I was TALL.', [
    { ai: 'charge', speed: 3, attacks: [hit(1000, { n: 5, arc: 60, dmg: 92, speed: 8, life: 900, sprite: 'rockshot', size: 0.7, color: '#e0b070', ...stun }), hit(2200, { dmg: 130, bomb: true, life: 1000, radius: 2.8, color: '#c09050' })], spawn: { key: 'scarabswarm', n: 3, every: 8000, max: 6 } }], [pot('def', 0.7), pot('vit', 0.5)]);
  // --- The Vault Under the Ice: the hardest door on the island --------------------------------------------------
  enemy('icewarden', { name: 'Vault Sentinel', lvl: 20, hp: 3400, xp: 850, def: 26, size: 1.7, speed: 2.4, group: [1, 2], attacks: [hit(1500, { n: 7, arc: 80, dmg: 108, speed: 7, life: 1300, sprite: 'shard', size: 0.7, color: '#c0e8ff', ...slow })], loot: [gear(5, 7, 0.12), pot('any', 0.1), heal(0.2)] });
  enemy('frostwisp', { name: 'Cold Thought', lvl: 20, hp: 1200, xp: 520, speed: 4.6, ai: 'orbit', keep: 5, group: [2, 4], attacks: [hit(1400, { n: 3, arc: 360, dmg: 90, speed: 6, life: 1500, wave: 0.6, sprite: 'star', color: '#e0f8ff' }, { mode: 'random' })], loot: [heal()] });
  boss('archivist', { name: 'Yrsa, Keeper of the Door', lvl: 20, hp: 42000, xp: 8000, def: 26, size: 3, speed: 2.6,
    phases: [
      { at: 1, say: 'It is locked for your sake.', attacks: [hit(1100, { n: 7, arc: 60, dmg: 112, speed: 7.5, life: 1700, sprite: 'shard', size: 0.8, color: '#a0e0ff' }), hit(2400, { n: 16, arc: 360, dmg: 92, speed: 5, life: 2500, sprite: 'star', color: '#ffffff', ...slow })], spawn: { key: 'frostwisp', n: 2, every: 8000, max: 6 } },
      { at: 0.65, say: 'You do not want to be warm. You want to be right.', ai: 'still', attacks: [hit(260, { n: 4, arc: 360, dmg: 94, speed: 5.4, life: 2500, sprite: 'shard', color: '#d0f0ff' }, { mode: 'spin', step: 12 }), hit(1700, { dmg: 160, bomb: true, life: 950, radius: 3.2, color: '#80c0ff', ...para })] },
      { at: 0.3, say: 'Then open it. OPEN IT.', ai: 'chase', speed: 3.6, attacks: [hit(600, { n: 11, arc: 130, dmg: 106, speed: 7, life: 1500, sprite: 'shard', size: 0.7, color: '#80d0ff' }), hit(2000, { n: 20, arc: 360, dmg: 90, speed: 5.5, life: 2200, sprite: 'ball', color: '#ffffff', ...daze })] },
    ], loot: [gear(6, 7, 1), gear(7, 7, 0.4), pot('hp', 1), pot('mp', 1), ut('frostStaff', 0.07), ut('goldEgg', 0.08), ut('invite', 0.15), ut('wax', 0.1), heal(1)] });

  // --- The Undercroft: the second fight ------------------------------------------------------------------------------
  enemy('cupbearer', { name: 'Loyal Cupbearer', lvl: 20, hp: 1600, xp: 300, def: 14, speed: 3.6, attacks: [hit(1200, { n: 3, arc: 24, dmg: 92, speed: 8, life: 900, sprite: 'slash', color: '#ff90a0' })], loot: [] });
  boss('radDeity2', { name: 'The Rad Deity, Off the Clock', lvl: 20, hp: 100000, xp: 18000, def: 38, size: 3.4, speed: 2.6, sight: 22, tint: '#ff9ab0', sprite: 'radDeity',
    phases: [
      { at: 1, say: 'This is a PRIVATE room.', attacks: [hit(1000, { n: 9, arc: 80, dmg: 112, speed: 7.5, life: 1900, sprite: 'fire', size: 0.8, color: '#ff5060' }), hit(2100, { n: 14, arc: 360, dmg: 94, speed: 5, life: 2700, sprite: 'star', color: '#ffc0d0', ...slow })], spawn: { key: 'cupbearer', n: 3, every: 9000, max: 6 } },
      { at: 0.75, say: 'I was going to retire down here.', ai: 'still', attacks: [hit(230, { n: 4, arc: 360, dmg: 98, speed: 5.4, life: 2900, sprite: 'ball', size: 0.6, color: '#ffffff' }, { mode: 'spin', step: 13 }), hit(1500, { dmg: 170, bomb: true, life: 950, radius: 3.2, color: '#ff3050' }), hit(2700, { n: 5, arc: 40, dmg: 120, speed: 9, life: 1700, sprite: 'shard', size: 0.8, color: '#ffe0e0', ...stun })] },
      { at: 0.5, say: 'Left is right. Up is me.', ai: 'orbit', keep: 6, speed: 3.2, attacks: [hit(1100, { n: 6, arc: 0, dmg: 108, speed: 6.5, life: 2300, wave: 2, sprite: 'star', color: '#ff80c0' }), hit(1900, { n: 20, arc: 360, dmg: 96, speed: 5.2, life: 2600, sprite: 'ball', color: '#d080ff', ...confuse })] },
      { at: 0.22, say: 'ENOUGH. I AM OFF. THE. CLOCK.', ai: 'chase', speed: 4, attacks: [hit(440, { n: 7, arc: 80, dmg: 118, speed: 8.5, life: 1400, sprite: 'fire', size: 0.8, color: '#ff4040' }), hit(1300, { n: 22, arc: 360, dmg: 98, speed: 6, life: 2200, sprite: 'star', color: '#ffffff', ...weak })], spawn: { key: 'cupbearer', n: 4, every: 8000, max: 8 } },
    ], loot: [gear(6, 7, 1), gear(7, 7, 0.7), pot('any', 1), pot('any', 1), pot('hp', 1), pot('mp', 1), ut('verdict', 0.06), ut('crown', 0.12), ut('goldEgg', 0.12), ut('wax', 0.3), heal(1)] });

  // --- The Sanctum: the third ---------------------------------------------------------------------------------------------
  const saint = (key, name, tint, o) => boss(key, { name, lvl: 20, hp: 38000, xp: 6000, def: 28, size: 2.6, speed: 2.6, ward: true, sprite: 'seraph', tint, loot: [gear(6, 7, 0.9), pot('hp', 0.6), pot('mp', 0.6), heal(1)], ...o });
  saint('saintNoon', 'The First Yes-Man', '#ffe9a0', { attacks: [hit(1000, { n: 7, arc: 60, dmg: 118, speed: 8, life: 1700, sprite: 'star', size: 0.7, color: '#fff0a0' }), hit(2300, { n: 16, arc: 360, dmg: 96, speed: 5.2, life: 2400, sprite: 'ball', color: '#ffe080', ...blind })] });
  saint('saintDusk', 'The Second Yes-Man', '#c0a8ff', { ai: 'orbit', keep: 6, attacks: [hit(420, { n: 3, arc: 360, dmg: 98, speed: 5.6, life: 2500, wave: 0.8, sprite: 'star', color: '#d0b0ff' }, { mode: 'spin', step: 19 }), hit(2000, { dmg: 170, bomb: true, life: 950, radius: 3, color: '#a080ff', ...quiet })] });
  boss('radDeity3', { name: 'The Rad Deity, As He Sees Himself', lvl: 20, hp: 190000, xp: 40000, def: 42, size: 4, speed: 2.6, sight: 24, warded: true, sprite: 'radiant',
    phases: [
      { at: 1, say: 'Finally. The good lighting.', attacks: [hit(900, { n: 11, arc: 100, dmg: 128, speed: 7.5, life: 2100, sprite: 'star', size: 0.8, color: '#fff4c0' }), hit(2000, { n: 18, arc: 360, dmg: 106, speed: 5.4, life: 2900, sprite: 'ball', color: '#ffffff' })] },
      { at: 0.8, say: 'Everyone, look at me. Not THERE. At ME.', ai: 'still', attacks: [hit(210, { n: 5, arc: 360, dmg: 108, speed: 5.6, life: 3000, sprite: 'star', size: 0.6, color: '#ffe890' }, { mode: 'spin', step: 11 }), hit(2400, { n: 9, arc: 50, dmg: 134, speed: 9, life: 1800, sprite: 'shard', size: 0.8, color: '#ffffff', ...blind })] },
      { at: 0.6, say: 'I contain several of me.', ai: 'orbit', keep: 6, speed: 3.2, attacks: [hit(1000, { n: 8, arc: 0, dmg: 122, speed: 6.5, life: 2500, wave: 2.4, sprite: 'fire', size: 0.7, color: '#ffb060' }), hit(1500, { dmg: 190, bomb: true, life: 900, radius: 3.6, color: '#ffe060', ...stun })], spawn: { key: 'cupbearer', n: 4, every: 9000, max: 8 } },
      { at: 0.4, say: 'Do you know how LONELY the top is? It is VERY good. I LOVE it.', ai: 'chase', speed: 3, attacks: [hit(330, { n: 6, arc: 360, dmg: 112, speed: 6, life: 2500, wave: 0.6, sprite: 'star', color: '#ffffff' }, { mode: 'spin', step: 23 }), hit(1700, { n: 24, arc: 360, dmg: 104, speed: 5, life: 2900, sprite: 'ball', color: '#ffd0ff', ...confuse })] },
      { at: 0.15, say: 'no. no no no. not in front of people', ai: 'chase', speed: 4.4, attacks: [hit(380, { n: 9, arc: 100, dmg: 132, speed: 8.5, life: 1600, sprite: 'fire', size: 0.8, color: '#ff8060' }), hit(1100, { n: 26, arc: 360, dmg: 108, speed: 6.4, life: 2300, sprite: 'star', color: '#ffffff', ...daze })] },
    ], loot: [gear(7, 7, 1), gear(7, 7, 1), pot('hp', 1), pot('mp', 1), pot('hp', 1), pot('mp', 1), pot('any', 1), pot('any', 1), ut('halo', 0.12), ut('verdict', 0.12), ut('goldEgg', 0.3), heal(1)] });
}

// boss: one key, or several fought together. raise: which stat clearing it can raise for good
// (0 health to 7 wisdom). layout: rooms in a line (the default), a maze, or one great arena.
export const MORE_DUNGEONS = {
  silk: { name: 'The Silk Hollow', boss: 'weaver', mobs: ['silkling', 'silkling', 'spinner', 'widowling'], per: [5, 9], floor: 'SILK', wall: 'SILK_WALL', prop: 'WEB', rooms: 6, lvl: 6, tint: '#e8e4f0' },
  hedge: { name: 'The Overgrown Maze', boss: 'hedgeking', mobs: ['hedgehog', 'scarebird', 'pixie'], per: [1, 2], floor: 'HEDGE', wall: 'HEDGE_WALL', prop: 'BUSH', layout: 'maze', lvl: 8, tint: '#90e080' },
  coil: { name: 'The Coil Pit', boss: 'serpent', mobs: ['pitviper', 'pitviper', 'charmer', 'asp'], per: [4, 7], floor: 'COIL', wall: 'COIL_WALL', prop: 'URN', rooms: 8, lvl: 13, tint: '#c8d860' },
  hive: { name: 'The Amber Hive', boss: 'hivequeen', mobs: ['drone', 'drone', 'nurse', 'bumbler'], per: [4, 7], floor: 'HIVE', wall: 'HIVE_WALL', prop: 'BLOOM', rooms: 8, lvl: 15, tint: '#ffc840' },
  stair: { name: 'The Ember Stair', boss: 'archfiend', mobs: ['stairimp', 'brute', 'hellhound'], per: [4, 7], floor: 'STAIR', wall: 'STAIR_WALL', prop: 'VENT', rooms: 9, lvl: 20, raise: 6, tint: '#ff7040' },
  court: { name: 'The Drowned Court', boss: 'tidequeen', mobs: ['page', 'crabguard', 'urchin'], per: [4, 7], floor: 'COURT', wall: 'COURT_WALL', prop: 'CORALTREE', rooms: 8, lvl: 20, raise: 7, tint: '#70e0ff' },
  ledger: { name: 'The Endless Ledger', boss: 'auditor', mobs: ['inkblot', 'bookend', 'clerk'], per: [1, 3], floor: 'LEDGER', wall: 'LEDGER_WALL', prop: 'STALL', layout: 'maze', lvl: 20, raise: 5, tint: '#d8c8ff' },
  choir: { name: 'The Unlit Choir', boss: 'conductor', mobs: ['chorister', 'bellringer', 'acolyte'], per: [4, 7], floor: 'CHOIR', wall: 'CHOIR_WALL', prop: 'CANDLES', rooms: 8, lvl: 20, raise: 4, tint: '#fff0b0' },
  tomb: { name: 'The Tomb of Three Crowns', boss: ['crownSun', 'crownMoon', 'crownDust'], mobs: ['embalmed', 'scarabswarm'], per: [4, 7], floor: 'TOMB', wall: 'TOMB_WALL', prop: 'URN', rooms: 10, lvl: 20, raise: 3, tint: '#f0c870' },
  icevault: { name: 'The Vault Under the Ice', boss: 'archivist', mobs: ['icewarden', 'frostwisp'], per: [3, 5], floor: 'VAULT_ICE', wall: 'VAULT_WALL', prop: 'RUNESTONE', rooms: 9, lvl: 20, raise: 2, tint: '#a0d8ff' },
  undercroft: { name: 'The Undercroft', boss: 'radDeity2', mobs: [], per: [0, 0], floor: 'UNDER', wall: 'UNDER_WALL', prop: 'BARREL', layout: 'arena', lvl: 20, raise: 0, tint: '#ff7090' },
  sanctum: { name: 'The Sanctum', boss: 'radDeity3', wards: ['saintNoon', 'saintDusk'], mobs: [], per: [0, 0], floor: 'SANCTUM', wall: 'SANCTUM_WALL', prop: 'PILLAR', layout: 'arena', lvl: 20, raise: 1, tint: '#ffffff' },
};
