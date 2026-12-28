// Ground tiles and the props that stand on them.
// solid: blocks walking. wall: also blocks shots and is drawn as a raised block.
export const TILES = [
  { key: 'VOID', color: '#000000', solid: true },
  { key: 'DEEP', color: '#2b5f9e', solid: true, water: true },
  { key: 'SHALLOW', color: '#4f93c9', speed: 0.7, water: true },
  { key: 'SAND', color: '#d9c08a' },
  { key: 'GRASS', color: '#5c9a4a' },
  { key: 'PLAINS', color: '#8fae55' },
  { key: 'DESERT', color: '#d3a25c' },
  { key: 'SPRITE', color: '#4f8f96' },
  { key: 'HALLOW', color: '#4a4268' },
  { key: 'ROAD', color: '#a39a8c', speed: 1.3 },
  { key: 'STONE', color: '#8d929c' },
  { key: 'CAVE', color: '#8a6545' },
  { key: 'CAVE_WALL', color: '#4d3626', solid: true, wall: true },
  { key: 'DREAM', color: '#6f6bb0' },
  { key: 'CRYPT', color: '#6a6c74' },
  { key: 'CRYPT_WALL', color: '#393b44', solid: true, wall: true },
  { key: 'CASTLE', color: '#585672' },
  { key: 'CASTLE_WALL', color: '#2f2c42', solid: true, wall: true },
  { key: 'RUIN', color: '#9b8f7d' },
  { key: 'RUIN_WALL', color: '#6b6153', solid: true, wall: true },
  { key: 'CARPET', color: '#8c3b46' },
  { key: 'LAWN', color: '#6aa656' },
  { key: 'STONE_WALL', color: '#565b66', solid: true, wall: true },
  { key: 'LOAM', color: '#6e5236' },
  { key: 'LOAM_WALL', color: '#34472a', solid: true, wall: true },
  { key: 'BRASS', color: '#94744a' },
  { key: 'BRASS_WALL', color: '#5c3d24', solid: true, wall: true },
  { key: 'ORCHARD', color: '#3b4a5e' },
  { key: 'ORCHARD_WALL', color: '#22303a', solid: true, wall: true },
];
export const T = Object.fromEntries(TILES.map((t, i) => [t.key, i]));

export const PROPS = [
  null,
  { key: 'PALM', sprite: 'palm', size: 1.7, solid: true },
  { key: 'TREE', sprite: 'tree', size: 1.7, solid: true },
  { key: 'BUSH', sprite: 'bush', size: 0.9 },
  { key: 'FLOWER', sprite: 'flower', size: 0.7 },
  { key: 'CACTUS', sprite: 'cactus', size: 1.2, solid: true },
  { key: 'ROCK', sprite: 'rock', size: 0.9, solid: true },
  { key: 'CRYSTAL', sprite: 'crystalTree', size: 1.6, solid: true },
  { key: 'GRAVE', sprite: 'grave', size: 1, solid: true },
  { key: 'PUMPKIN', sprite: 'pumpkin', size: 0.8 },
  { key: 'DEADTREE', sprite: 'deadTree', size: 1.6, solid: true },
  { key: 'CHEST', sprite: 'chest', size: 1.2, solid: true },
  { key: 'BARREL', sprite: 'barrel', size: 0.9, solid: true },
  { key: 'PILLAR', sprite: 'pillar', size: 1.5, solid: true },
  { key: 'TORCH', sprite: 'torch', size: 0.9 },
  { key: 'MUSHROOM', sprite: 'mushroom', size: 1.1, solid: true },
  { key: 'GEAR', sprite: 'gear', size: 1.1, solid: true },
  { key: 'LANTERN', sprite: 'lantern', size: 1.4, solid: true },
];
export const P = Object.fromEntries(PROPS.map((p, i) => [p?.key ?? 'NONE', i]));

const SOLID = Uint8Array.from(TILES, (t) => (t.solid ? 1 : 0));
const WALL = Uint8Array.from(TILES, (t) => (t.wall ? 1 : 0));
const PSOLID = Uint8Array.from(PROPS, (p) => (p?.solid ? 1 : 0));

export function tileAt(map, x, y) {
  x = Math.floor(x); y = Math.floor(y);
  return x < 0 || y < 0 || x >= map.w || y >= map.h ? 0 : map.tiles[y * map.w + x];
}
export function isSolid(map, x, y) {
  x = Math.floor(x); y = Math.floor(y);
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  const i = y * map.w + x;
  return SOLID[map.tiles[i]] === 1 || PSOLID[map.props[i]] === 1;
}
export const isWall = (map, x, y) => WALL[tileAt(map, x, y)] === 1;

const BODY = 0.28;
export const canStand = (map, x, y) =>
  !isSolid(map, x - BODY, y - BODY) && !isSolid(map, x + BODY, y - BODY) &&
  !isSolid(map, x - BODY, y + BODY) && !isSolid(map, x + BODY, y + BODY);

/** Move with sliding along walls. Returns the new position. */
export function slide(map, x, y, dx, dy) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.4));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps; i++) {
    if (canStand(map, x + dx, y)) x += dx;
    if (canStand(map, x, y + dy)) y += dy;
  }
  return [x, y];
}

/** How long (ms) a straight shot flies before it hits a wall. */
export function flightTime(map, x, y, cos, sin, speed, life) {
  if (!map.hasWalls) return life;
  const range = speed * life / 1000;
  for (let d = 0.25; d <= range; d += 0.25)
    if (isWall(map, x + cos * d, y + sin * d)) return Math.min(life, d / speed * 1000);
  return life;
}
