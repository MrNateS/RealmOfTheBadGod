import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Database, StoreBackend } from '../server/db.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function start(port) {
  const dir = await mkdtemp(join(tmpdir(), 'saves-')), url = `http://127.0.0.1:${port}/`; await copyFile(new URL('../tools/store/app.js', import.meta.url), join(dir, 'app.js')); let child;
  const s = { dir, url, up: async () => { child = spawn(process.execPath, [join(dir, 'app.js')], { env: { ...process.env, PORT: port }, stdio: 'ignore' }); for (let i = 0; i < 100; i++) { if (await fetch(url).then(() => true, () => false)) break; await wait(50); } s.key = (await readFile(join(dir, 'key.txt'), 'utf8')).trim(); }, down: () => new Promise((r) => { child.once('exit', r); child.kill(); }), clean: () => rm(dir, { recursive: true, force: true }) };
  await s.up(); return s;
}
/** The database being moved away from. It fails the test if anything writes to it. */
const past = (docs, more = {}) => ({ docs, connect: async () => {}, close: async () => {}, get: async (k) => docs[k] ?? null, page: async (after) => Object.keys(docs).sort().filter((k) => k > after).slice(0, 2).map((k) => [k, docs[k].v ?? 0, JSON.stringify(docs[k])]), write: () => assert.fail('wrote to the old database'), claim: () => assert.fail('wrote to the old database'), ...more });

test('the save store keeps documents, lets newer ones win, and refuses strangers', async () => {
  const s = await start(7961), b = new StoreBackend(s.url, s.key);
  try {
    await b.write([['a:1', { v: 3, name: 'Zoë <b>; DROP TABLE docs -- 龍' }], ['a:2', { v: 1 }]]); assert.equal((await b.get('a:1')).name, 'Zoë <b>; DROP TABLE docs -- 龍');
    await b.write([['a:1', { v: 2 }]]); assert.equal((await b.get('a:1')).v, 3); await b.write([['a:1', { v: 3, same: 1 }]]); assert.equal((await b.get('a:1')).same, 1);
    assert.equal(await b.send('bring', [['a:1', 3, '{"v":3}']]), 0); assert.equal((await b.get('a:1')).same, 1);
    assert.equal(await b.claim('n:zoe', { id: '1' }), true); assert.equal(await b.claim('n:zoe', { id: '2' }), false); assert.equal(await b.get('a:9'), null);
    await assert.rejects(new StoreBackend(s.url, 'x'.repeat(43)).get('a:1'), /key/); assert.equal((await fetch(s.url)).status, 404);
    await b.write(Array.from({ length: 300 }, (_, i) => [`b:${i}`, { v: 1, t: 'x'.repeat(10000) }])); assert.equal((await b.ask('count'))['b:'], 300);
    await s.down(); await s.up(); assert.equal((await b.get('a:1')).v, 3); assert.equal((await b.ask('state')).docs['a:'], 2);
  } finally { await s.down(); await s.clean(); }
});
test('moving brings everything over once, and old saves never replace newer ones', async () => {
  const s = await start(7962), old = past({ 'a:1': { v: 5 }, 'a:2': { v: 7 }, 'g:owls': { v: 2 }, legends: { v: 100, list: [] }, 'n:ann': { id: '1' } });
  try {
    const broken = new StoreBackend(s.url, s.key, past({}, { page: async () => { throw new Error('away'); } })); await assert.rejects(broken.open(), /away/); assert.equal(await broken.ask('meta', { key: 'moved' }), null);
    const b = new StoreBackend(s.url, s.key, old, 300); await b.open(); assert.deepEqual(await b.ask('count'), { 'a:': 2, 'g:': 1, le: 1, 'n:': 1 });
    // The server being replaced saves late, and somebody there takes a name.
    old.docs['a:1'] = { v: 8 }; old.docs['n:bob'] = { id: '2' }; assert.equal((await b.get('a:1')).v, 8); assert.equal(await b.claim('n:bob', { id: '3' }), false);
    await b.write([['a:2', { v: 9 }]]); old.docs['a:2'] = { v: 8 }; old.docs['a:3'] = { v: 1 }; assert.equal((await b.get('a:2')).v, 9);
    await wait(700); assert.equal(b.prior, null); assert.equal((await b.get('a:3')).v, 1); assert.equal((await b.get('a:2')).v, 9);
    await new StoreBackend(s.url, s.key, past({}, { connect: async () => { throw new Error('deleted'); } })).ask('mark', { key: 'moved', value: '2026-01-01T00:00:00Z' });
    await new StoreBackend(s.url, s.key, past({}, { connect: () => assert.fail('read the old database again') })).open();
  } finally { await s.down(); await s.clean(); }
});
test('while the save store is away, saves wait and nothing starts without it', async () => {
  const s = await start(7963), db = await new Database({ store: s }).open(); clearInterval(db.timer);
  try {
    await s.down(); db.put('a:1', { v: 1 }); await db.flush(); assert.equal(db.dirty.size, 1);
    let opened = false; const late = new Database({ store: s }), opening = late.open().then(() => { opened = true; }); await wait(900); assert.equal(opened, false);
    await s.up(); await db.flush(); assert.equal(db.dirty.size, 0); await opening; assert.equal((await late.get('a:1')).v, 1); await late.close(); await db.close();
  } finally { await s.down(); await s.clean(); }
});
