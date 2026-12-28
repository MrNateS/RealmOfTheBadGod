// Builds every map from a seed. The server sends only the seed; the browser runs
// this same code, so terrain costs almost no traffic.
import { rng, hash2, noise2, checksum } from './util.js';
import { T, P, TILES } from './tiles.js';
import { BIOMES, DUNGEONS, ROADS } from './enemies.js';
import { RULES } from './constants.js';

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
  m.sum = (checksum(m.tiles, m.props) ^ Math.imul(RULES, 0x9e3779b1)) >>> 0;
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
const CELL = 27;
const PROP_MIX = {
  //        solid prop, density, soft prop, density
  SAND: ['PALM', 0.006, 'ROCK', 0.002], GRASS: ['TREE', 0.03, 'BUSH', 0.02], PLAINS: ['ROCK', 0.004, 'FLOWER', 0.02],
  DESERT: ['CACTUS', 0.012, 'ROCK', 0.004], SPRITE: ['CRYSTAL', 0.02, 'FLOWER', 0.01], HALLOW: ['DEADTREE', 0.016, 'PUMPKIN', 0.01],
  PALE: ['DEADTREE', 0.022, 'WEB', 0.004], BRAMBLE: ['TREE', 0.014, 'BUSH', 0.035], DUST: ['ROCK', 0.01, 'URN', 0.001], LEA: ['ROCK', 0.004, 'FLOWER', 0.03], PINE: ['PINETREE', 0.032, 'BUSH', 0.008],
  CORAL: ['CORALTREE', 0.02, 'KELP', 0.012], KEEL: ['WRECK', 0.008, 'BARREL', 0.005], CANDLE: ['GRAVE', 0.01, 'CANDLES', 0.014], EMBER: ['VENT', 0.014, 'ROCK', 0.004], GATE: ['RUBBLE', 0.014, 'STALL', 0.003],
  DARKSEA: ['CORALTREE', 0.006, 'KELP', 0.028], FERNMAW: ['GIANTFERN', 0.026, 'BUSH', 0.02], PETAL: ['BLOOM', 0.018, 'FLOWER', 0.04], REDROOT: ['REDTREE', 0.022, 'BUSH', 0.004], FROST: ['RUNESTONE', 0.008, 'ROCK', 0.006],
};

function realm(seed) {
  const S = REALM_SIZE, m = blank(S, S), half = S / 2;
  // The jittered grid points of a cheap Voronoi diagram, and the one region each of its polygons belongs to: the closest.
  const G = Math.ceil(S / CELL) + 4, gx = new Float64Array(G * G), gy = new Float64Array(G * G), gt = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const ci = i - 2, cj = j - 2, k = j * G + i, px = gx[k] = (ci + 0.15 + 0.7 * hash2(ci, cj, seed + 1)) * CELL, py = gy[k] = (cj + 0.15 + 0.7 * hash2(ci, cj, seed + 2)) * CELL;
    let near = 1e9;   // region 0 is the shore, drawn separately
    for (let b = 1; b < BIOMES.length; b++) { const [ax, ay] = BIOMES[b].at, d = (px / S - ax) * (px / S - ax) + (py / S - ay) * (py / S - ay); if (d < near) { near = d; gt[k] = T[BIOMES[b].tile]; } }
  }
  const biomeAt = (x, y) => {
    x += (noise2(x / 9, y / 9, seed + 5) - 0.5) * 9; y += (noise2(x / 9, y / 9, seed + 6) - 0.5) * 9;
    const c = (Math.floor(y / CELL) + 1) * G + Math.floor(x / CELL) + 1;
    let best = 1e9, tile = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = c + j * G + i, dx = gx[k] - x, dy = gy[k] - y, d = dx * dx + dy * dy; if (d < best) { best = d; tile = gt[k]; } }
    return tile;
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
  BIOMES.forEach((b, k) => {
    const tile = T[b.tile], wx = Math.floor(b.at[0] * S), wy = Math.floor(b.at[1] * S);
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
  ROADS.forEach(([a, b], k) => {
    const A = m.beacons[a], B = m.beacons[b], dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(len * 2), road = []; m.roads.push({ a, b, points: road });
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, off = (noise2(t * 4, k * 10, seed + 9) - 0.5) * 36 * t * (1 - t) * 2;
      const rx = A.x + dx * t - dy / len * off, ry = A.y + dy * t + dx / len * off;
      if (s % 12 === 0 || s === steps) road.push([rx, ry]);
      disc(m, rx, ry, 1.8, (i) => { m.tiles[i] = T.ROAD; m.props[i] = 0; });
    }
  });
  for (const b of m.beacons) disc(m, b.x, b.y, 5, (i) => { m.tiles[i] = T.ROAD; m.props[i] = 0; });

  // Set pieces where Heroes live.
  const rand = rng(seed ^ 0x5e7), spots = { lich: [T.PLAINS, T.PALE, T.HALLOW], colossus: [T.DESERT, T.DUST], roc: [T.PLAINS, T.LEA], abbot: [T.CANDLE, T.GATE], keelhauler: [T.KEEL, T.CORAL], cinderlord: [T.EMBER] };
  for (const [hero, count] of [['lich', 2], ['colossus', 2], ['roc', 2], ['abbot', 2], ['keelhauler', 1], ['cinderlord', 1]]) {
    for (let tries = 0, placed = 0; tries < 4000 && placed < count; tries++) {
      const x = 20 + Math.floor(rand() * (S - 40)), y = 20 + Math.floor(rand() * (S - 40));
      const ok = [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]].every(([i, j]) => spots[hero].includes(m.tiles[(y + j) * S + x + i]));
      if (!ok || [...m.beacons, ...m.setpieces].some((b) => (b.x - x) ** 2 + (b.y - y) ** 2 < 22 * 22)) continue;
      m.setpieces.push({ hero, x: x + 0.5, y: y + 0.5 });
      placed++;
      disc(m, x + 0.5, y + 0.5, 9, (i, tx, ty) => {
        const ax = Math.abs(tx - x), ay = Math.abs(ty - y);
        if (hero === 'lich' || hero === 'abbot') {
          m.tiles[i] = T.RUIN;
          m.props[i] = ax % 3 === 0 && ay % 3 === 0 && ax + ay > 6 ? P.GRAVE : 0;
        } else if (hero !== 'colossus') {
          const [inner, ring] = { roc: [T.PLAINS, T.DESERT], keelhauler: [T.KEEL, T.SAND], cinderlord: [T.EMBER, T.RUIN] }[hero];
          m.tiles[i] = ax * ax + ay * ay > 50 ? ring : inner;   // a ring of trampled ground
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

/** Corridors three tiles wide on a grid, with the boss room at the far end of the longest way round. */
function maze(seed, key) {
  const d = DUNGEONS[key], N = 11, C = 6, B = 24, m = blank(N * C + 2 + B, N * C + 2), rand = rng(seed), floor = T[d.floor];
  const seen = new Uint8Array(N * N), from = new Int16Array(N * N).fill(-1), deep = new Int16Array(N * N), stack = [0]; seen[0] = 1;
  const mid = (i) => [2 + (i % N) * C + 2, 2 + Math.floor(i / N) * C + 2];
  const cut = (x0, y0, x1, y1) => { for (let y = Math.min(y0, y1) - 1; y <= Math.max(y0, y1) + 1; y++) for (let x = Math.min(x0, x1) - 1; x <= Math.max(x0, x1) + 1; x++) m.tiles[y * m.w + x] = floor; };
  while (stack.length) {
    const i = stack[stack.length - 1], x = i % N, y = Math.floor(i / N);
    const open = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [x + a, y + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < N && b < N && !seen[b * N + a]).map(([a, b]) => b * N + a);
    if (!open.length) { stack.pop(); continue; }
    const j = open[Math.floor(rand() * open.length)]; seen[j] = 1; from[j] = i; deep[j] = deep[i] + 1; stack.push(j);
    cut(...mid(i), ...mid(j));
  }
  // A few extra gaps, so there is more than one way through.
  for (let k = 0; k < 9; k++) { const x = Math.floor(rand() * (N - 1)), y = Math.floor(rand() * N); cut(...mid(y * N + x), ...mid(y * N + x + 1)); }
  let gate = N - 1; for (let y = 0; y < N; y++) if (deep[y * N + N - 1] > deep[gate]) gate = y * N + N - 1;
  const way = []; for (let i = gate; i >= 0; i = from[i]) way.unshift(i);
  const [gx, gy] = mid(gate), by = Math.max(12, Math.min(m.h - 13, gy)), bx = N * C + 2 + 11;
  disc(m, bx + 0.5, by + 0.5, 10, (i) => { m.tiles[i] = floor; }); cut(gx, gy, gx + 5, gy); cut(gx + 5, gy, gx + 5, by); cut(gx + 5, by, bx, by);
  const onWay = new Set(way), room = (i) => { const [x, y] = mid(i); return { x, y, r: 2 }; };
  for (let i = 1; i < N * N; i++) if (!onWay.has(i) && rand() < 0.35) { const [x, y] = mid(i); m.props[(y + 1) * m.w + x + 1] = P[d.prop]; }
  m.rooms = [...way.map((i, k) => ({ ...room(i), start: k < 2 })), { x: bx, y: by, r: 10, boss: true }];
  m.nooks = []; for (let i = 0; i < N * N; i++) if (!onWay.has(i) && deep[i] > 2 && i % 2) m.nooks.push(room(i));
  addWalls(m, T[d.wall]);
  m.spawn = { x: mid(0)[0] + 0.5, y: mid(0)[1] + 0.5 };
  return finish(m);
}
/** An arrival room, a short walk, and one great round hall. */
function arena(seed, key) {
  const d = DUNGEONS[key], m = blank(64, 84), floor = T[d.floor];
  disc(m, 32, 72, 7, (i) => { m.tiles[i] = floor; });
  for (let y = 44; y < 72; y++) for (let x = 29; x < 35; x++) m.tiles[y * m.w + x] = floor;
  disc(m, 32, 27, 21, (i) => { m.tiles[i] = floor; });
  disc(m, 32, 27, 5, (i) => { m.tiles[i] = T.CARPET; });
  for (const [x, y] of [[18, 17], [45, 17], [18, 37], [45, 37], [27, 70], [36, 70]]) m.props[y * m.w + x] = P[d.prop];
  addWalls(m, T[d.wall]);
  m.spawn = { x: 32, y: 74 }; m.wards = [{ x: 21, y: 27 }, { x: 43, y: 27 }];
  m.rooms = [{ x: 32, y: 72, r: 6, start: true }, { x: 32, y: 27, r: 19, boss: true }];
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
  m.shop = { x: 31.5, y: 30.5 }; m.props[30 * m.w + 31] = P.STALL;
  return finish(m);
}

export function generate(kind, seed) {
  if (kind === 'realm') return realm(seed);
  if (kind === 'hearth') return hearth();
  if (kind === 'castle') return castle();
  const layout = DUNGEONS[kind].layout;
  return layout === 'maze' ? maze(seed, kind) : layout === 'arena' ? arena(seed, kind) : dungeon(seed, kind);
}
