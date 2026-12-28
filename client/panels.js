// The windows for people, trading, guilds, pets, the season, stars and the shop.
import { ITEMS } from '../shared/items.js';
import { KIND } from '../shared/constants.js';
import { CLASSES, CLASS_KEYS, STAT_LABEL } from '../shared/stats.js';
import { DUNGEONS } from '../shared/enemies.js';
import { PETS, MAX_PETS, petNeeds, petDoes, foodValue, SHOP, GUILD_COST, STAR_GOALS, starsFor, countStars, RAISES, RAISE_STEPS, raiseLevel, raiseAmount, seasonAt, TRACK, TIER_POINTS, QUEST_POINTS } from '../shared/progress.js';
import { $, el } from './ui.js';
import { icon } from './sprites.js';

const MENU = [['people', 'People', 'T'], ['guild', 'Guild', 'G'], ['pets', 'Pets', 'B'], ['season', 'Season', 'J'], ['stars', 'Stars', 'K'], ['shop', 'Shop', 'O']];
const RANKS = ['Member', 'Officer', 'Leader'];
const button = (textContent, onclick, more = {}) => el('button', { textContent, onclick, ...more });
const text = (textContent, tag = 'p') => el(tag, { textContent });
const row = (img, title, small, ...rest) => el('div', { className: 'row' }, ...(img ? [el('img', { src: icon(img), alt: '' })] : []), el('span', {}, el('b', { textContent: title }), ...(small ? [text(small, 'small')] : [])), ...rest);
const meter = (f, label) => { const i = el('i'); i.style.width = `${Math.min(1, f) * 100}%`; return el('div', { className: 'bar' }, i, text(label, 'span')); };

export class Panels {
  constructor(ui, send) {
    Object.assign(this, { ui, send, open: null, me: null, guild: null, trade: null, drawAt: 0 });
    $('#menu').replaceChildren(...MENU.map(([key, name, k]) => { const b = button('', () => { this.toggle(key); b.blur(); }); b.dataset.menu = key; b.append(name, text(k, 'small')); return b; }));
    // So that Space dashes instead of pressing the last button again.
    $('#panel').addEventListener('click', (e) => e.target.closest('button')?.blur());
  }
  get petByte() { const p = this.me?.pets[this.me.pet]; return p ? p.s + 1 : 0; }

  key(code) { const m = MENU.find((x) => code === `Key${x[2]}`); if (!m) return false; this.toggle(m[0]); return true; }
  toggle(key) { if (this.open === key) return this.close(); if (this.trade) this.send({ t: 'noTrade' }); this.open = key; this.sure = null; if (key === 'guild') this.send({ t: 'guild' }); this.send({ t: 'me' }); this.draw(true); }
  close() { if (this.trade) this.send({ t: 'noTrade' }); this.trade = null; this.open = null; this.draw(true); }
  reset() { this.trade = null; this.open = null; $('#asks').replaceChildren(); this.draw(true); }
  /** Arrived somewhere new. */
  moved() { if (this.open === 'trade' || this.open === 'shop' || this.open === 'people') this.reset(); }

  setMe(m) {
    this.me = m; this.ui.setGuilded(!!m.guild);
    const s = seasonAt(Date.now()), due = m.season.id === s.id && TRACK.some((_, i) => m.season.pts >= (i + 1) * TIER_POINTS && !m.season.got.includes(i));
    $('#menu [data-menu=season]').classList.toggle('new', due); this.draw();
  }
  setGuild(g) { this.guild = g; if (this.open === 'guild') this.draw(); }
  setTrade(m) {
    if (!m.with) { this.trade = null; if (this.open === 'trade') this.open = null; return this.draw(true); }
    // A changed offer cannot be accepted for a moment, so nobody can swap something out under your click.
    if (m.rev !== this.trade?.rev) { this.wait = performance.now() + 1500; setTimeout(() => this.draw(), 1550); }
    this.trade = m; this.open = 'trade'; $('#asks').replaceChildren(); this.draw();
  }
  ask(m) {
    const line = m.kind === 'trade' ? `${m.from} wants to trade.` : `${m.from} invites you to join ${m.guild}.`, box = el('div', {}, line), done = () => box.remove();
    box.append(button(m.kind === 'trade' ? 'Trade' : 'Join', () => { this.send(m.kind === 'trade' ? { t: 'trade', id: m.id } : { t: 'guildJoin' }); done(); }), button('No thanks', done));
    const old = $('#asks'); while (old.children.length > 2) old.firstChild.remove(); old.append(box); setTimeout(done, m.kind === 'trade' ? 28000 : 58000);
  }
  /** For steps that cannot be taken back: the first click asks, the second does it. */
  careful(id, label, fn) { return this.sure === id ? button('Really?', () => { this.sure = null; fn(); this.draw(true); }) : button(label, () => { this.sure = id; this.draw(true); }, { className: 'quiet' }); }

  // The list of people changes as they walk about; the rest redraws when the server says so.
  tick(now) { if (this.open === 'people' && now > this.drawAt) { this.drawAt = now + 500; this.draw(); } }
  draw(top) {
    const box = $('#panel'); for (const b of document.querySelectorAll('#menu button')) b.classList.toggle('on', b.dataset.menu === this.open);
    box.hidden = !this.open; if (!this.open || !this.me) { box.hidden = true; this.seen = null; return; }
    if (this.open === 'people') { const seen = JSON.stringify(this.near().map((e) => [e.id, e.level, e.guild])); if (seen === this.seen && !top) return; this.seen = seen; }
    if (box.contains(document.activeElement) && document.activeElement.matches('input') && !top) return;   // do not take away what is being typed
    const at = box.scrollTop, [title, ...kids] = this[{ trade: 'deal', guild: 'club' }[this.open] ?? this.open](this.open === 'trade' ? this.trade : this.me);
    box.replaceChildren(el('header', {}, text(title, 'h2'), button('Close', () => this.close())), ...kids); box.scrollTop = top ? 0 : at;
  }
  near() { const w = this.ui.world; return [...(w?.ents.values() ?? [])].filter((e) => e.kind === KIND.PLAYER && e.id !== w.you).sort((a, b) => a.ai - b.ai || (a.name < b.name ? -1 : 1)); }

  // ------------------------------------------------------------------ windows ---
  people(me) {
    const all = this.near(); if (!all.length) return ['People nearby', text('Nobody else is in sight.')];
    return ['People nearby', ...all.map((e) => row(CLASS_KEYS[e.type], `${e.name}${e.stars ? ` ★${e.stars}` : ''}`, `Level ${e.level} ${CLASSES[CLASS_KEYS[e.type]].name.toLowerCase()}${e.guild ? `, ${e.guild}` : ''}${e.ai ? '. AI player, does not trade' : ''}`,
      ...(e.ai ? [] : [button('Trade', () => this.send({ t: 'trade', id: e.id })), ...(me.guild?.rank >= 1 && !e.guild ? [button('Invite to guild', () => this.send({ t: 'guildAdd', id: e.id }))] : [])])))];
  }
  deal(t) {
    const mine = this.ui.inv?.inv ?? [], full = t.ok || performance.now() < this.wait;
    const side = (items, picked, click) => el('div', { className: 'slots' }, ...items.map((id, i) => { const s = this.ui.still(id); if (picked.includes(i)) s.classList.add('pick'); if (click && id !== null) s.onclick = () => click(i); return s; }));
    return [`Trading with ${t.with}`, text('Click your items to offer them. Highlighted items change hands when you both accept.'),
      el('div', { className: 'duo' }, el('div', {}, text('You give', 'h3'), side(mine, t.offer, (i) => this.send({ t: 'offer', slots: t.offer.includes(i) ? t.offer.filter((k) => k !== i) : [...t.offer, i] }))), el('div', {}, text(`${t.with} gives`, 'h3'), side(t.theirs, t.offered))),
      el('div', { className: 'row' }, el('span', {}, t.ok ? `Waiting for ${t.with}.` : t.agreed ? `${t.with} has accepted.` : 'Nobody has accepted yet.'), button('Accept', () => this.send({ t: 'agree', rev: t.rev }), { disabled: full || (!t.offer.length && !t.offered.length) }), button('Cancel', () => this.send({ t: 'noTrade' })))];
  }
  club(me) {
    const g = this.guild;
    if (!me.guild) {
      const i = el('input', { maxLength: 16, placeholder: 'Guild name', ariaLabel: 'Guild name' }), go = () => { i.blur(); this.send({ t: 'guildNew', name: i.value }); }; i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      return ['Guild', text('You are not in a guild. An officer can invite you when you are near each other, or you can found your own.'), el('div', { className: 'row' }, i, button(`Found it for ${GUILD_COST} fame`, go, { disabled: me.fame < GUILD_COST })), text(`You have ${me.fame} fame. Fame is banked when a character past level 20 dies, and from season rewards.`)];
    }
    if (!g) return [me.guild.name, text('Loading...')];
    const members = [...g.members].sort((a, b) => b.on - a.on || b.rank - a.rank || (a.name < b.name ? -1 : 1));
    return [g.name, text(`${g.members.length} members, ${g.members.filter((m) => m.on).length} online. ${g.fame} fame earned together. Talk in the Guild chat tab, and invite people from the People window.`),
      ...members.map((m) => { const over = g.rank > m.rank, rank = (to) => () => this.send({ t: 'guildRank', name: m.name, to }), r = row(null, m.name, `${RANKS[m.rank]}${m.on ? ', online' : ''}`,
        ...(over && g.rank === 2 ? [m.rank ? button('Make member', rank(0)) : button('Make officer', rank(1)), this.careful(`lead${m.name}`, 'Make leader', rank(2))] : []), ...(over ? [this.careful(`out${m.name}`, 'Remove', rank('out'))] : [])); if (!m.on) r.classList.add('off'); return r; }),
      el('div', { className: 'row' }, el('span'), this.careful('leave', 'Leave this guild', () => this.send({ t: 'guildLeave' })))];
  }
  pets(me) {
    const now = me.pets[me.pet], food = this.ui.inv?.inv ?? [];
    const out = ['Pets', text(me.pets.length ? `One pet can follow you at a time. You have ${me.pets.length} of ${MAX_PETS}.` : 'You have no pets yet. Eggs come from the shop, the season and some bosses. Click one in your inventory at the Hearth to hatch it.')];
    me.pets.forEach((p, i) => {
      const k = PETS[p.s], r = row(k.sprite, `${k.name}, level ${p.lvl}`, petDoes(k.does, p.lvl), i === me.pet ? button('Send home', () => this.send({ t: 'pet', i: -1 })) : button('Follow me', () => this.send({ t: 'pet', i })), this.careful(`pet${i}`, 'Release', () => this.send({ t: 'release', i })));
      r.querySelector('span').append(p.lvl >= p.max ? meter(1, 'Fully grown') : meter(p.xp / petNeeds(p.lvl), `${p.xp} / ${petNeeds(p.lvl)}, grows to level ${p.max}`)); out.push(r);
    });
    if (now && now.lvl < now.max) {
      const eat = food.map((id, i) => [id, i]).filter(([id]) => id !== null && foodValue(id));
      out.push(text(`Feed your ${PETS[now.s].name.toLowerCase()}`, 'h3'), text(eat.length ? 'Click an item to feed it. The item is used up. Better items are worth more.' : 'Nothing in your inventory is good to eat. Pets eat gear and potions.'));
      out.push(...eat.map(([id, i]) => row(`item${id}`, ITEMS[id].name, `Worth ${foodValue(id)}`, foodValue(id) >= 60 ? this.careful(`eat${i}`, 'Feed', () => this.send({ t: 'feed', i })) : button('Feed', () => this.send({ t: 'feed', i })))));
    }
    return out;
  }
  season(me) {
    const s = seasonAt(Date.now()), mine = me.season.id === s.id ? me.season : { pts: 0, done: {}, got: [] }, days = Math.ceil((s.ends - Date.now()) / 864e5);
    return [s.name, text(`${Math.floor(mine.pts)} points. ${days} day${days === 1 ? '' : 's'} left, then everyone starts fresh. This month the way into ${DUNGEONS[s.featured].name} opens twice as often.`), text('Rewards', 'h3'),
      el('div', { className: 'track' }, ...TRACK.map((r, i) => { const got = mine.got.includes(i), need = (i + 1) * TIER_POINTS, ready = mine.pts >= need && !got; return el('div', { className: got ? 'got' : '', title: r.fame ? `${r.fame} fame` : ITEMS[r.item].name }, r.fame ? text(`${r.fame} fame`, 'b') : el('img', { src: icon(`item${r.item}`), alt: ITEMS[r.item].name }), ready ? button('Take', () => this.send({ t: 'claim', i })) : text(got ? 'Taken' : `${need} pts`, 'span')); })),
      text(`Quests, ${QUEST_POINTS} points each`, 'h3'), ...s.quests.map((q, i) => { const n = Math.min(q.n, mine.done[i] ?? 0), r = row(null, q.text); r.querySelector('span').append(meter(n / q.n, n >= q.n ? 'Done' : `${n} / ${q.n}`)); return r; }), text('You also earn points for every fight along the way.')];
  }
  stars(me) {
    const cls = this.ui.cls, name = CLASSES[cls]?.name.toLowerCase(), mine = me.raise[cls] ?? {};
    return [`${countStars(me.best)} of ${CLASS_KEYS.length * 5} stars`, text('Stars show beside your name. Earn them with fame, which a character collects past level 20.'), text(`Permanent boosts for every ${name} you play`, 'h3'),
      text('With every stat at its limit, clear these places. Boosts stay when the character dies.'), ...RAISES.map(([k, stat]) => { const n = mine[stat] ?? 0, step = raiseLevel(n), next = RAISE_STEPS[step], r = row(null, `${STAT_LABEL[stat]} +${raiseAmount(stat, n)}`, DUNGEONS[k].name); r.append(meter(step / 5, next ? `${n} / ${next} clears` : 'Complete')); r.lastChild.style.width = '150px'; return r; }),
      text('Stars by class', 'h3'), ...CLASS_KEYS.map((k) => { const f = me.best[k] ?? 0, n = starsFor(f), r = row(k, `${CLASSES[k].name} ${'★'.repeat(n)}${'☆'.repeat(5 - n)}`, n < 5 ? `Best fame ${f}. Next star at ${STAR_GOALS[n]}.` : `Best fame ${f}.`); if (!f) r.classList.add('off'); return r; })];
  }
  shop(me) {
    const here = this.ui.world?.safe;
    return ['Shop', text(`You have ${me.fame} fame to spend.${here ? '' : ' The shop only sells at the Hearth.'}`), ...SHOP.map((s, i) => row(s.item === undefined ? null : `item${s.item}`, s.name, s.text, this.careful(`buy${i}`, `${s.fame} fame`, () => this.send({ t: 'buy', i })))).map((r, i) => { r.lastChild.disabled = !here || me.fame < SHOP[i].fame; r.lastChild.classList.remove('quiet'); return r; })];
  }
}
