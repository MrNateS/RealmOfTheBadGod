// Builds every map from a seed. The server sends only the seed; the browser runs
// this same code, so terrain costs almost no traffic.
import { rng, hash2, noise2, checksum } from './util.js';
import { T, P, TILES } from './tiles.js';
import { BIOMES, DUNGEONS } from './enemies.js';

function blank(w, h) {
  return { w, h, tiles: new Uint8Array(w * h), props: new Uint8Array(w * h), beacons: [], setpieces: [], roads: [], rooms: [], portals: [], spawn: { x: w / 2, y: h / 2 } };
}
const disc = (m, cx, cy, r, fn) => {
  for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(m.h - 1, cy + r); y++)
    for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(m.w - 1, cx + r); x++)
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) fn(y * m.w + x, x, y);
};
function finish(m) {
  m.hasWalls = m.tiles.some((t) => TILES[t].wall);
  m.sum = checksum(m.tiles, m.props);
  return m;
}
/** Any void tile touching floor becomes a wall. */
function addWalls(m, wall) {
  const src = m.tiles.slice();
  for (let y = 1; y < m.h - 1; y++) for (let x = 1; x < m.w - 1; x++) {
    const i = y * m.w + x;
    if (src[i] !== T.VOID) continue;
    if (src[i - 1] || src[i + 1] || src[i - m.w] || src[i + m.w] || src[i - m.w - 1] || src[i - m.w + 1] || src[i + m.w - 1] || src[i + m.w + 1]) m.tiles[i] = wall;
  }
}

// ---------------------------------------------------------------- realm ---
export const REALM_SIZE = 512;
const CELL = 36;
const PROP_MIX = {
  //        solid prop, density, soft prop, density
  SAND: ['PALM', 0.006, 'ROCK', 0.002], GRASS: ['TREE', 0.03, 'BUSH', 0.02], PLAINS: ['ROCK', 0.004, 'FLOWER', 0.02],
  DESERT: ['CACTUS', 0.012, 'ROCK', 0.004], SPRITE: ['CRYSTAL', 0.02, 'FLOWER', 0.01], HALLOW: ['DEADTREE', 0.016, 'PUMPKIN', 0.01],
};

function realm(seed) {
  const S = REALM_SIZE, m = blank(S, S), half = S / 2;
  const biomeAt = (x, y) => {
    // Nearest jittered grid point, a cheap Voronoi diagram. Each polygon takes one biome.
    x += (noise2(x / 9, y / 9, seed + 5) - 0.5) * 9; y += (noise2(x / 9, y / 9, seed + 6) - 0.5) * 9;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    let best = 1e9, bx = 0, by = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const px = (cx + i + 0.15 + 0.7 * hash2(cx + i, cy + j, seed + 1)) * CELL;
      const py = (cy + j + 0.15 + 0.7 * hash2(cx + i, cy + j, seed + 2)) * CELL;
      const d = (px - x) * (px - x) + (py - y) * (py - y);
      if (d < best) { best = d; bx = px; by = py; }
    }
    const v = by / S;
    return v > 0.68 ? T.GRASS : v > 0.49 ? T.PLAINS : v > 0.33 ? T.DESERT : bx < half ? T.SPRITE : T.HALLOW;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (x - half) / half, ny = (y - half) / half;
    const edge = Math.min(x, y, S - 1 - x, S - 1 - y);
    const r = Math.sqrt(nx * nx + ny * ny) + (noise2(x / 45, y / 45, seed + 3) - 0.5) * 0.32 + (noise2(x / 13, y / 13, seed + 4) - 0.5) * 0.08;
    const i = y * S + x;
    if (edge < 8 || r > 0.88) m.tiles[i] = T.DEEP;
    else if (r > 0.845) m.tiles[i] = T.SHALLOW;
    // The beach is widest in the south, where new players land.
    else if (r > 0.76 - Math.max(0, ny - 0.4) * 0.45) m.tiles[i] = T.SAND;
    else m.tiles[i] = biomeAt(x, y);
  }

  // One beacon per biome, snapped to the nearest ground of that kind.
  const want = [[0.5, 0.9], [0.52, 0.72], [0.4, 0.58], [0.6, 0.41], [0.33, 0.24], [0.67, 0.24]];
  BIOMES.forEach((b, k) => {
    const tile = T[b.tile], wx = Math.floor(want[k][0] * S), wy = Math.floor(want[k][1] * S);
    let best = 1e9, bx = wx, by = wy;
    for (let y = 12; y < S - 12; y += 2) for (let x = 12; x < S - 12; x += 2) {
      if (m.tiles[y * S + x] !== tile || m.tiles[y * S + x + 4] !== tile || m.tiles[y * S + x - 4] !== tile) continue;
      const d = (x - wx) * (x - wx) + (y - wy) * (y - wy);
      if (d < best) { best = d; bx = x; by = y; }
    }
    m.beacons.push({ x: bx + 0.5, y: by + 0.5, biome: k });
  });
  m.spawn = { x: m.beacons[0].x, y: m.beacons[0].y + 1.5 };

  for (let i = 0; i < m.tiles.length; i++) {
    const mix = PROP_MIX[TILES[m.tiles[i]].key];
    if (!mix) continue;
    const h = hash2(i, 77, seed);
    if (h < mix[1]) m.props[i] = P[mix[0]];
    else if (h < mix[1] + mix[3]) m.props[i] = P[mix[2]];
  }

  // Roads wander a little between linked beacons and bridge any water.
  [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [4, 5]].forEach(([a, b], k) => {
    const A = m.beacons[a], B = m.beacons[b], dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(len * 2), road = []; m.roads.push({ a, b, points: road });
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, off = (noise2(t * 5, k * 10, seed + 9) - 0.5) * 60 * t * (1 - t) * 2;
      const rx = A.x + dx * t - dy / len * off, ry = A.y + dy * t + dx / len * off;
      if (s % 12 === 0 || s === steps) road.push([rx, ry]);
      disc(m, rx, ry, 1.8, (i) => { m.tiles[i] = T.ROAD; m.props[i] = 0; });
    }
  });
  for (const b of m.beacons) disc(m, b.x, b.y, 5, (i) => { m.tiles[i] = T.ROAD; m.props[i] = 0; });

  // Set pieces where Heroes live.
  const rand = rng(seed ^ 0x5e7), spots = { lich: [T.PLAINS, T.HALLOW], colossus: [T.DESERT], roc: [T.PLAINS] };
  for (const [hero, count] of [['lich', 3], ['colossus', 3], ['roc', 2]]) {
    for (let tries = 0, placed = 0; tries < 4000 && placed < count; tries++) {
      const x = 20 + Math.floor(rand() * (S - 40)), y = 20 + Math.floor(rand() * (S - 40));
      const ok = [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([i, j]) => spots[hero].includes(m.tiles[(y + j) * S + x + i]));
      if (!ok || [...m.beacons, ...m.setpieces].some((b) => (b.x - x) ** 2 + (b.y - y) ** 2 < 34 * 34)) continue;
      m.setpieces.push({ hero, x: x + 0.5, y: y + 0.5 });
      placed++;
      disc(m, x + 0.5, y + 0.5, 9, (i, tx, ty) => {
        const ax = Math.abs(tx - x), ay = Math.abs(ty - y);
        if (hero === 'lich') {
          m.tiles[i] = T.RUIN;
          m.props[i] = ax % 3 === 0 && ay % 3 === 0 && ax + ay > 6 ? P.GRAVE : 0;
        } else if (hero === 'roc') {
          m.tiles[i] = ax * ax + ay * ay > 50 ? T.DESERT : T.PLAINS;   // a ring of trampled grass
          m.props[i] = ax === 6 && ay === 6 ? P.ROCK : 0;
        } else if (Math.max(ax, ay) <= 8) {
          m.props[i] = ax === 4 && ay === 4 ? P.PILLAR : 0;
          m.tiles[i] = Math.max(ax, ay) === 7 && ax > 2 && ay > 2 ? T.RUIN_WALL : T.RUIN;
        }
      });
    }
  }
  return finish(m);
}

// -------------------------------------------------------------- dungeons ---
function dungeon(seed, key) {
  const d = DUNGEONS[key], G = 26, N = 5, m = blank(G * N, G * N), rand = rng(seed);
  const floor = T[d.floor], dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let path = [];
  // A random walk that never crosses itself, retried until it is long enough.
  while (path.length < d.rooms) {
    path = [[Math.floor(rand() * N), Math.floor(rand() * N)]];
    const used = new Set([path[0].join()]);
    for (;;) {
      const [cx, cy] = path[path.length - 1];
      const open = dirs.map(([i, j]) => [cx + i, cy + j]).filter(([i, j]) => i >= 0 && j >= 0 && i < N && j < N && !used.has(`${i},${j}`));
      if (!open.length || path.length >= d.rooms) break;
      const next = open[Math.floor(rand() * open.length)];
      used.add(next.join()); path.push(next);
    }
  }
  const rooms = path.map(([gx, gy], i) => {
    const boss = i === path.length - 1, r = boss ? 10 : 5 + Math.floor(rand() * 4);
    const jitter = boss ? 1 : 3;
    return { x: gx * G + G / 2 + Math.floor((rand() * 2 - 1) * jitter), y: gy * G + G / 2 + Math.floor((rand() * 2 - 1) * jitter), r, boss, start: i === 0, round: boss || rand() < 0.4 };
  });
  for (const q of rooms)
    for (let y = q.y - q.r; y <= q.y + q.r; y++) for (let x = q.x - q.r; x <= q.x + q.r; x++) {
      if (q.round && (x - q.x) ** 2 + (y - q.y) ** 2 > q.r * q.r + 2) continue;
      if (x < 1 || y < 1 || x >= m.w - 1 || y >= m.h - 1) continue;
      m.tiles[y * m.w + x] = floor;
    }
  for (let k = 1; k < rooms.length; k++) {
    const a = rooms[k - 1], b = rooms[k];
    const cut = (x, y) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m.tiles[(y + j) * m.w + x + i] = floor; };
    let x = a.x, y = a.y;
    while (x !== b.x) { cut(x, y); x += Math.sign(b.x - x); }
    while (y !== b.y) { cut(x, y); y += Math.sign(b.y - y); }
  }
  for (const q of rooms) if (!q.start && !q.boss)
    for (let k = 0; k < 3; k++) {
      const x = q.x + Math.floor((rand() * 2 - 1) * (q.r - 2)), y = q.y + Math.floor((rand() * 2 - 1) * (q.r - 2));
      if (Math.abs(x - q.x) > 2 && Math.abs(y - q.y) > 2) m.props[y * m.w + x] = P[d.prop];
    }
  if (d.wall) addWalls(m, T[d.wall]);
  m.rooms = rooms;
  m.spawn = { x: rooms[0].x + 0.5, y: rooms[0].y + 0.5 };
  return finish(m);
}

function castle() {
  const m = blank(64, 128), rect = (x0, y0, x1, y1, t) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) m.tiles[y * m.w + x] = t; };
  rect(22, 104, 41, 122, T.CASTLE);          // arrival hall
  rect(29, 84, 34, 104, T.CARPET);           // corridor
  rect(12, 62, 51, 84, T.CASTLE);            // wardens' hall
  rect(30, 62, 33, 84, T.CARPET);
  rect(29, 48, 34, 62, T.CARPET);
  disc(m, 32, 30, 20, (i) => { m.tiles[i] = T.CASTLE; });   // throne room
  disc(m, 32, 30, 5, (i) => { m.tiles[i] = T.CARPET; });
  for (const [x, y] of [[24, 106], [39, 106], [24, 120], [39, 120], [16, 66], [47, 66], [16, 80], [47, 80], [22, 73], [41, 73]]) m.props[y * m.w + x] = P.PILLAR;
  for (const [x, y] of [[28, 86], [35, 86], [28, 102], [35, 102]]) m.tiles[y * m.w + x] = T.CASTLE, m.props[y * m.w + x] = P.TORCH;
  addWalls(m, T.CASTLE_WALL);
  m.spawn = { x: 32, y: 118 };
  m.rooms = [{ x: 32, y: 95, r: 3, mobs: ['castleGuard'] }, { x: 20, y: 76, r: 5, mobs: ['castleGuard', 'castleMage'] }, { x: 44, y: 76, r: 5, mobs: ['castleGuard', 'castleMage'] }];
  m.wards = [{ x: 24, y: 67 }, { x: 40, y: 67 }];
  m.boss = { x: 32, y: 28 };
  return finish(m);
}

function hearth() {
  const m = blank(48, 48);
  for (let y = 6; y < 42; y++) for (let x = 6; x < 42; x++) m.tiles[y * m.w + x] = T.LAWN;
  for (let y = 6; y < 42; y++) for (let x = 20; x < 28; x++) m.tiles[y * m.w + x] = T.STONE;
  for (let y = 9; y < 16; y++) for (let x = 8; x < 40; x++) m.tiles[y * m.w + x] = T.STONE;
  disc(m, 24, 30, 8, (i) => { m.tiles[i] = T.STONE; });
  addWalls(m, T.STONE_WALL);
  for (const [x, y] of [[9, 20], [12, 27], [10, 36], [36, 21], [38, 29], [35, 37], [14, 38], [33, 18]]) m.props[y * m.w + x] = P.TREE;
  for (const [x, y] of [[19, 18], [28, 18], [19, 24], [28, 24]]) m.props[y * m.w + x] = P.TORCH;
  m.vault = { x: 17.5, y: 30.5 };
  m.props[30 * m.w + 17] = P.CHEST;
  for (let i = 0; i < 8; i++) m.portals.push({ x: 24 + (i % 2 ? 1 : -1) * (2 + Math.floor(i / 2) * 4), y: 11 });
  m.spawn = { x: 24, y: 32 };
  return finish(m);
}

export function generate(kind, seed) {
  if (kind === 'realm') return realm(seed);
  if (kind === 'hearth') return hearth();
  if (kind === 'castle') return castle();
  return dungeon(seed, kind);
}
