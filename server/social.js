// Trading and guilds.
import { GUILD_COST, GUILD_MAX } from '../shared/progress.js';
import { me } from './progress.js';

const info = (p, text) => p?.send({ t: 'chat', kind: 'info', text });
const RANK = { MEMBER: 0, OFFICER: 1, LEADER: 2 };

export class Social {
  constructor(game) { this.game = game; this.guilds = new Map(); }

  // ------------------------------------------------------------------- trading ---
  // Both sides must agree to the same offer. Any change to either offer or bag takes back both answers.
  ask(p, id) {
    const q = p.world?.players.get(id), now = this.game.now; if (!q || q === p || p.trade) return;
    if (q.ai) return info(p, `${q.name} does not trade, but often drops things for people nearby.`);
    if (q.trade) return info(p, `${q.name} is already trading.`);
    if (q.tradeAsk?.id === p.id && now < q.tradeAsk.until) { q.tradeAsk = p.tradeAsk = null; const t = { side: [p, q], offer: [[], []], ok: [false, false], rev: 1 }; p.trade = q.trade = t; return this.show(t); }
    if (p.tradeAsk?.id === q.id && now < p.tradeAsk.until - 25000) return;
    p.tradeAsk = { id: q.id, until: now + 30000 }; info(p, `Asked ${q.name} to trade.`); q.send({ t: 'ask', kind: 'trade', id: p.id, from: p.name });
  }
  show(t) {
    t.side.forEach((p, i) => { const o = t.side[1 - i]; p.send({ t: 'trade', with: o.name, cls: o.cls, theirs: o.inv, offer: t.offer[i], offered: t.offer[1 - i], ok: t.ok[i], agreed: t.ok[1 - i], rev: t.rev }); });
  }
  cancel(p, why) { const t = p.trade; if (!t) return; for (const s of t.side) { s.trade = null; s.send({ t: 'trade' }); info(s, why ?? 'The trade was called off.'); } }
  offer(p, slots) {
    const t = p.trade; if (!t || !Array.isArray(slots)) return; const i = t.side.indexOf(p);
    t.offer[i] = [...new Set(slots)].filter((k) => Number.isInteger(k) && k >= 0 && k < p.inv.length && p.inv[k] !== null); t.ok = [false, false]; t.rev++; this.show(t);
  }
  agree(p, rev) {
    const t = p.trade; if (!t || rev !== t.rev) return; const i = t.side.indexOf(p); t.ok[i] = true;
    if (!t.ok[1 - i]) return this.show(t);
    const [a, b] = t.side; if (a.gone || b.gone || a.world !== b.world) return this.cancel(p);
    const give = t.side.map((s, k) => t.offer[k].map((at) => s.inv[at])), bags = t.side.map((s, k) => s.inv.map((id, at) => (t.offer[k].includes(at) ? null : id)));
    for (const k of [0, 1]) for (const id of give[1 - k]) { const at = bags[k].indexOf(null); if (at < 0) { t.ok = [false, false]; t.rev++; for (const s of t.side) info(s, `${t.side[k].name} does not have room for that.`); return this.show(t); } bags[k][at] = id; }
    t.side.forEach((s, k) => { s.trade = null; s.inv = bags[k]; });
    // Both accounts go into the same batch, so a crash can never leave an item on both sides.
    for (const s of t.side) { s.send({ t: 'trade' }); info(s, 'Trade complete.'); s.sendInv(); s.save(); }
  }

  // -------------------------------------------------------------------- guilds ---
  // Each guild is its own document, and the only truth about who is in it.
  async load(key) {
    if (!this.guilds.has(key)) { const g = await this.game.store.db.get(`g:${key}`); if (!this.guilds.has(key)) this.guilds.set(key, g); }
    const g = this.guilds.get(key); return g?.members.length ? g : null;
  }
  write(g) { g.v++; this.game.store.db.put(`g:${g.key}`, structuredClone(g)); }
  /** Called at login, before the account is used. */
  async check(a) {
    if (!a.guild) return; const { key } = a.guild; let g = await this.load(key);
    if (!g) { const old = this.guilds.get(key); if (old && !old.members.length) { a.guild = null; return; } g = { key, name: a.guild.name, v: 1, fame: 0, members: [], restored: true, out: [] }; this.guilds.set(key, g); }   // the database was lost
    let m = g.members.find((x) => x.id === a.id);
    if (!m && g.restored && !g.out.includes(a.id)) { m = { id: a.id, name: a.name, rank: a.guild.rank ?? 0 }; g.members.push(m); if (!g.members.some((x) => x.rank === 2)) m.rank = 2; this.write(g); }
    a.guild = m ? { key, name: g.name, rank: m.rank } : null;
  }
  online(g) { const out = []; for (const m of g.members) { const p = this.game.byAccount.get(m.id)?.player; if (p) out.push(p); } return out; }
  mine(p) { const g = p.account.guild ? this.guilds.get(p.account.guild.key) : null, m = g?.members.find((x) => x.id === p.account.id); return m ? { g, m } : null; }
  roster(p) { const x = this.mine(p); p.send({ t: 'guild', g: x && { name: x.g.name, fame: x.g.fame, rank: x.m.rank, members: x.g.members.map((m) => ({ name: m.name, rank: m.rank, on: !!this.game.byAccount.get(m.id)?.player })) } }); }
  /** After any change: save it, and bring everyone's name tag and list up to date. */
  changed(g, ...also) {
    this.write(g);
    for (const p of new Set([...this.online(g), ...also])) { const m = g.members.find((x) => x.id === p.account.id); p.account.guild = m ? { key: g.key, name: g.name, rank: m.rank } : null; p.guildName = p.account.guild?.name ?? ''; p.ver++; p.save(); this.roster(p); me(p); }
  }
  async create(p, name) {
    const a = p.account; if (a.guild || this.busy) return;
    if (typeof name !== 'string' || !/^[A-Za-z]+( [A-Za-z]+)*$/.test(name = name.trim()) || name.length < 3 || name.length > 16) return info(p, 'A guild name is 3 to 16 letters and spaces.');
    if (a.fame < GUILD_COST) return info(p, `Founding a guild costs ${GUILD_COST} fame. You have ${a.fame}.`);
    const key = name.toLowerCase(); this.busy = true;
    try {
      if (await this.load(key)) return info(p, 'That name is taken.');
      if (p.gone || a.guild || a.fame < GUILD_COST) return;
      const g = { key, name, v: this.guilds.get(key)?.v ?? 0, fame: 0, members: [{ id: a.id, name: a.name, rank: RANK.LEADER }] };
      a.fame -= GUILD_COST; this.guilds.set(key, g); this.changed(g, p); p.sendStats(); this.game.announce(`${p.name} founded the guild ${name}.`);
    } catch (err) { console.error('guild failed:', err.message); info(p, 'Could not save the guild. Try again.'); } finally { this.busy = false; }
  }
  invite(p, id) {
    const x = this.mine(p), q = p.world.players.get(id); if (!x || !q || q === p) return;
    if (x.m.rank < RANK.OFFICER) return info(p, 'Only officers can invite people.'); if (q.ai) return info(p, `${q.name} is flattered, but AI players do not join guilds.`);
    if (q.account.guild) return info(p, `${q.name} is already in a guild.`); if (x.g.members.length >= GUILD_MAX) return info(p, 'Your guild is full.');
    q.invited = { key: x.g.key, until: this.game.now + 60000 }; info(p, `Invited ${q.name}.`); q.send({ t: 'ask', kind: 'guild', from: p.name, guild: x.g.name });
  }
  join(p) {
    const i = p.invited; p.invited = null; const g = i && this.game.now < i.until ? this.guilds.get(i.key) : null;
    if (!g?.members.length || p.account.guild || g.members.length >= GUILD_MAX) return info(p, 'That invitation has run out.');
    g.members.push({ id: p.account.id, name: p.account.name, rank: RANK.MEMBER }); if (g.out) g.out = g.out.filter((k) => k !== p.account.id); this.changed(g, p); this.say(g, `${p.name} joined the guild.`);
  }
  leave(p) {
    const x = this.mine(p); if (!x) return; const { g, m } = x; g.members = g.members.filter((k) => k !== m); g.out?.push(m.id);
    if (m.rank === RANK.LEADER && g.members.length) [...g.members].sort((a, b) => b.rank - a.rank)[0].rank = RANK.LEADER;
    this.changed(g, p); this.say(g, `${p.name} left the guild.`);
  }
  /** Change someone's rank, or remove them. You must outrank them. */
  manage(p, name, to) {
    const x = this.mine(p), m = x?.g.members.find((k) => k.name === name); if (!m || m === x.m || x.m.rank <= m.rank) return;
    const q = this.game.byAccount.get(m.id)?.player;
    if (to === 'out') { if (x.m.rank < RANK.OFFICER) return; x.g.members = x.g.members.filter((k) => k !== m); x.g.out?.push(m.id); this.changed(x.g, ...(q ? [q] : [])); return this.say(x.g, `${name} was removed from the guild.`); }
    if (x.m.rank !== RANK.LEADER || ![0, 1, 2].includes(to)) return;
    m.rank = to; if (to === RANK.LEADER) x.m.rank = RANK.OFFICER; this.changed(x.g);
  }
  say(g, text, from) { for (const p of this.online(g)) p.send({ t: 'chat', kind: from ? 'guild' : 'info', from: from?.name, text }); }
  /** A member's fame counts for the guild too, once it is banked. */
  bank(p, fame) { const x = this.mine(p); if (x && fame) { x.g.fame += fame; this.write(x.g); } }

  handle(p, m) {
    switch (m.t) {
      case 'trade': this.ask(p, m.id); return true;
      case 'offer': this.offer(p, m.slots); return true;
      case 'agree': this.agree(p, m.rev); return true;
      case 'noTrade': this.cancel(p); return true;
      case 'guild': this.roster(p); return true;
      case 'guildNew': this.create(p, m.name); return true;
      case 'guildAdd': this.invite(p, m.id); return true;
      case 'guildJoin': this.join(p); return true;
      case 'guildLeave': this.leave(p); return true;
      case 'guildRank': this.manage(p, m.name, m.to); return true;
    }
    return false;
  }
}
