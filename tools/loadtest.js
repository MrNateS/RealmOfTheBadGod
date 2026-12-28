// Simulated players over real connections: npm run loadtest -- 300 60 [ws://host/ws]
// They walk, shoot at what they see and respawn. Reports traffic, delay and server load.
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { rmSync } from 'node:fs';
import WebSocket from 'ws';
import { generate } from '../shared/mapgen.js';
import { canStand, slide, tileAt, TILES } from '../shared/tiles.js';
import { readFrame, writeInput, Writer, packAngle } from '../shared/protocol.js';
import { attackRate, moveSpeed } from '../shared/stats.js';
import { KIND } from '../shared/constants.js';

const CLASSES = ['wizard', 'priest', 'warrior', 'tinker', 'duelist', 'witch'];   // the ones a new player can pick
const maps = new Map();
const mapFor = (kind, seed) => { const k = kind + seed; if (!maps.has(k)) maps.set(k, generate(kind, seed)); return maps.get(k); };
const letters = (n) => { let s = ''; do { s += String.fromCharCode(97 + n % 26); n = Math.floor(n / 26); } while (n); return s; };

class Bot {
  constructor(i, url, crowd, tally) {
    Object.assign(this, { i, crowd, tally, w: new Writer(64), ents: new Map(), max: null, dir: Math.random() * 6.28, lastShot: 0, cls: CLASSES[i % 6] });
    this.ws = new WebSocket(url, { perMessageDeflate: false }); this.ws.binaryType = 'nodebuffer';
    this.ws.on('open', () => this.send({ t: 'login' }));
    this.ws.on('message', (d, bin) => { tally.down += d.length + (d.length < 126 ? 2 : 4); tally.frames++; if (bin) this.frame(d); else this.json(JSON.parse(d)); });
    this.ws.on('close', () => { tally.closed++; clearInterval(this.timer); }); this.ws.on('error', () => {});
    this.timer = setInterval(() => this.act(), 100);
  }
  send(m) { if (this.ws.readyState === 1) { const s = JSON.stringify(m); this.tally.up += s.length + 6; this.ws.send(s); } }
  json(m) {
    if (m.t === 'seal?') this.send({ t: 'login', seal: null });
    else if (m.t === 'lobby') { if (!m.name) this.send({ t: 'name', name: `Bot${letters(this.i)}` }); else if (m.chars.length) this.send({ t: 'play', id: m.chars[0].id }); else this.send({ t: 'create', cls: this.cls }); }
    else if (m.t === 'world') { this.ents.clear(); this.map = mapFor(m.kind, m.seed); this.kind = m.kind; this.x = m.x; this.y = m.y; this.you = m.you; this.off = null; this.goal = null; this.tally.kinds[m.kind] = (this.tally.kinds[m.kind] ?? 0) + 1; }
    else if (m.t === 'stats') this.max = m.max; else if (m.t === 'pos') { this.x = m.x; this.y = m.y; this.tally.fixes++; }
    else if (m.t === 'death') { this.map = null; this.tally.deaths++; this.send({ t: 'lobby' }); }
  }
  frame(d) {
    const f = readFrame(d), off = f.time - performance.now(); this.off = this.off === null ? off : Math.max(off, this.off);
    if (this.kind !== 'hearth') this.tally.late.push(this.off - off);
    for (const id of f.leave) this.ents.delete(id); for (const e of f.enter) this.ents.set(e.id, e); for (const m of f.move) { const e = this.ents.get(m.id); if (e) { e.x = m.x; e.y = m.y; } } for (const m of f.nudge) { const e = this.ents.get(m.id); if (e) { e.x += m.dx; e.y += m.dy; } }
  }
  act() {
    if (!this.map || !this.max || this.off === null) return;
    const t = Math.floor(performance.now() + this.off - 60), speed = moveSpeed(this.max[4]) * (TILES[tileAt(this.map, this.x, this.y)].speed ?? 1) * 0.1;
    let target = null, best = 81; const open = [];
    for (const e of this.ents.values()) { if (e.kind === KIND.PORTAL) open.push(e); if (e.kind !== KIND.ENEMY) continue; const q = (e.x - this.x) ** 2 + (e.y - this.y) ** 2; if (q < best) { best = q; target = e; } }
    if (this.kind === 'hearth') {
      // Skip realms that are nearly full, as a person reading the signs would.
      const portal = open.filter((e) => Number(/\((\d+)\//.exec(e.name)?.[1] ?? 999) < 80).sort((a, b) => a.id - b.id)[0];
      this.goal = portal ? { x: portal.x, y: portal.y + 1 } : { x: 24, y: 13 };
      if (portal && Math.hypot(portal.x - this.x, portal.y - this.y) < 1.8) this.send({ t: 'enter', id: portal.id });
    } else if (!this.goal || (!this.crowd && Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 3)) {
      // Hunt around the two easiest beacons, or all pile onto the first guardian.
      const b = this.map.beacons[this.crowd ? 1 : this.i % 2] ?? this.map.spawn, a = Math.random() * 6.28, r = this.crowd ? 0 : 15 + Math.random() * 45;
      this.goal = { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r };
    }
    if (this.goal && Math.random() < 0.85 && Math.hypot(this.goal.x - this.x, this.goal.y - this.y) > (this.crowd ? 4 : 0.5)) this.dir = Math.atan2(this.goal.y - this.y, this.goal.x - this.x);
    else if (Math.random() < 0.06) this.dir = Math.random() * 6.28;
    const [nx, ny] = slide(this.map, this.x, this.y, Math.cos(this.dir) * speed, Math.sin(this.dir) * speed); if (nx === this.x && ny === this.y) this.dir = Math.random() * 6.28;
    if (canStand(this.map, nx, ny)) { this.x = nx; this.y = ny; }
    const shots = []; const gap = 1000 / attackRate(this.max[5]);
    if (target && t - this.lastShot >= gap) { this.lastShot = t; shots.push({ t, angle: packAngle(Math.atan2(target.y - this.y, target.x - this.x)) }); this.tally.shots++; if (Math.random() < 0.08) this.send({ t: 'ability', x: target.x, y: target.y }); }
    if (this.ws.readyState === 1) { const b = writeInput(this.w, t, this.x, this.y, shots); this.tally.up += b.length + 6; this.ws.send(b); }
  }
}
const fresh = () => ({ down: 0, up: 0, frames: 0, closed: 0, fixes: 0, deaths: 0, shots: 0, late: [], kinds: {} });

if (!isMainThread) {
  const { from, to, url, crowd } = workerData, tally = fresh(), bots = [];
  for (let i = from; i < to; i++) setTimeout(() => bots.push(new Bot(i, url, crowd, tally)), (i - from) * 25);
  parentPort.on('message', (m) => {
    if (m === 'start') { Object.assign(tally, fresh()); tally.at = performance.now(); }
    else { const { late, ...rest } = tally; late.sort((a, b) => a - b); parentPort.postMessage({ ...rest, secs: (performance.now() - tally.at) / 1000, p50: late[late.length >> 1], p99: late[Math.floor(late.length * 0.99)], open: bots.filter((b) => b.ws.readyState === 1).length }); process.exit(0); }
  });
} else {
  const args = process.argv.slice(2), crowd = args.includes('--crowd'), [count = 300, secs = 40, url] = args.filter((a) => !a.startsWith('--')).map((a, i) => (i < 2 ? Number(a) : a));
  const port = Number(process.env.LOAD_PORT) || 3199, db = `/tmp/loadtest-${process.pid}.db`; let server = null;
  if (!url) { server = spawn(process.execPath, ['--single-threaded-gc', '--v8-pool-size=1', 'server/index.js'], { env: { ...process.env, PORT: port, DB_FILE: db, AI_PLAYERS: process.env.AI_PLAYERS ?? 0 }, stdio: 'inherit' }); await new Promise((r) => setTimeout(r, 1200)); }
  const target = url ?? `ws://127.0.0.1:${port}/ws`, n = Math.min(3, Math.max(1, availableParallelism() - 1)), per = Math.ceil(count / n);
  const workers = Array.from({ length: n }, (_, k) => new Worker(new URL(import.meta.url), { workerData: { from: k * per, to: Math.min(count, (k + 1) * per), url: target, crowd } }));
  await new Promise((r) => setTimeout(r, per * 25 + (crowd ? 25000 : 15000)));  // everyone joins and walks to a realm
  for (const w of workers) w.postMessage('start');
  await new Promise((r) => setTimeout(r, secs * 1000));
  const health = await fetch(`${target.replace('ws', 'http').replace('/ws', '')}/health`).then((r) => r.json());
  const res = await Promise.all(workers.map((w) => new Promise((r) => { w.once('message', r); w.postMessage('stop'); })));
  const sum = (k) => res.reduce((a, r) => a + r[k], 0), time = res[0].secs, max = (k) => Math.max(...res.map((r) => r[k] ?? 0));
  console.log(JSON.stringify({ players: count, stillConnected: sum('open'), seconds: Math.round(time), downKBperPlayerPerSec: +(sum('down') / count / time / 1000).toFixed(2), upKBperPlayerPerSec: +(sum('up') / count / time / 1000).toFixed(2),
    packetsPerPlayerPerSec: +(sum('frames') / count / time).toFixed(1), totalMbit: +(sum('down') * 8 / time / 1e6).toFixed(1), frameLatenessMs: { p50: Math.round(max('p50')), p99: Math.round(max('p99')) }, corrections: sum('fixes'), deaths: sum('deaths'), shots: sum('shots'), stepMs: health.stepMs, worlds: health.worlds, realms: health.realms.map((r) => r.players), memoryMB: health.memoryMB }, null, 1));
  server?.kill('SIGTERM'); for (const x of ['']) rmSync(db + x, { force: true });
  process.exit(0);
}
