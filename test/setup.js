import { Store } from '../server/store.js';
import { Game } from '../server/game.js';

// A game whose clock the test controls.
export async function setup(opts = {}, ai = 0) {
  const store = await new Store(opts).open(), game = new Game(store, { ai }); let t = 1000; game.clock = () => t; clearInterval(store.db.timer);
  const run = (ms) => { for (const end = t + ms; t < end;) { t += 50; game.step(); } };
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const connect = async (token, seal) => {
    const ws = { json: [], bin: [], handlers: {}, on(k, f) { this.handlers[k] = f; }, send(d) { typeof d === 'string' ? this.json.push(JSON.parse(d)) : this.bin.push(d); }, close(code) { this.closed = code; }, terminate() {} };
    game.connect(ws);
    const say = (m) => { ws.handlers.message(Buffer.from(JSON.stringify(m)), false); }, last = (k) => ws.json.filter((m) => m.t === k).at(-1);
    say({ t: 'login', token }); await settle(); if (last('seal?')) { say({ t: 'login', token, seal: seal ?? null }); await settle(); }
    const c = [...game.byAccount.values()].find((x) => x.ws === ws);
    return { ws, say, c, get p() { return c.player; }, last };
  };
  const join = async (cls, name) => { const a = await connect(); a.say({ t: 'name', name }); await settle(); a.say({ t: 'create', cls }); return a; };
  return { store, game, run, join, connect, settle, now: () => t };
}
