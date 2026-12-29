// Panels and menus: plain HTML, updated only when something changes.
import { ITEMS, HP_POT, MP_POT, canEquip, describe } from '../shared/items.js';
import { CLASSES, STAT_LABEL, unlocked } from '../shared/stats.js';
import { TILES } from '../shared/tiles.js';
import { BIOMES } from '../shared/enemies.js';
import { countStars, starsFor } from '../shared/progress.js';
import { VIEW_R } from '../shared/constants.js';
import { icon } from './sprites.js';

export const $ = (s) => document.querySelector(s);
/** Build an element; text is always set as text, never as HTML. */
export function el(tag, props = {}, ...kids) { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; }
const bar = (root, f, text) => { root.querySelector('i').style.width = `${Math.max(0, Math.min(1, f)) * 100}%`; const s = root.querySelector('span'); if (s && s.textContent !== text) s.textContent = text; };

const CONTROLS = [
  ['W A S D', 'move'],
  ['Mouse', 'aim, hold to shoot'],
  ['Space', 'dash, nothing can hit you while you do'],
  ['Right click', 'use your skill'],
  ['R', 'enter a portal'],
  ['Wheel', 'zoom'],
  ['N', 'sound effects on or off'],
  [', and .', 'change radio station'],
  ['P', 'radio on or off'],
  ['T', 'people nearby, trading'],
  ['G', 'guild'],
  ['B', 'pets'],
  ['J', 'season quests and rewards'],
  ['K', 'stars and permanent boosts'],
  ['O', 'shop, at the Hearth'],
  ['L', 'change how the game looks (Shift + L goes back)'],
  ['F2', 'lighting on or off'],
  ['F and V', 'drink a health or magic potion'],
  ['H', 'escape to the Hearth'],
  ['Q and E', 'turn the camera'],
  ['M', 'full map, click beacons to travel'],
  ['I', 'keep shooting without holding'],
];

export class UI {
  constructor(send) {
    this.send = send; this.inv = null; this.bag = null; this.cls = null; this.nearVault = false; this.drag = null;
    this.hpBar = $('.hp'); this.mpBar = $('.mp'); this.fog = null;
    for (const b of document.querySelectorAll('[data-pot]')) { b.querySelector('img').src = icon(`item${b.dataset.pot === 'hp' ? HP_POT : MP_POT}`); b.onclick = () => send({ t: 'pot', k: b.dataset.pot }); }
    $('#home').onclick = () => send({ t: 'hearth' });
    for (const b of document.querySelectorAll('#chat [data-ch]')) b.onclick = () => { this.setChannel(b.dataset.ch); $('#say').focus(); };
    $('#fold').onclick = () => { $('#fold').textContent = $('#chat').classList.toggle('folded') ? '+' : '–'; }; this.setChannel('all'); this.sizeChat();
    $('#mapBtn').onclick = () => this.toggleMap();
    const big = $('#bigMap canvas');
    big.onclick = (e) => {
      const r = big.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, w = this.world;
      if (!w) return;
      let best = 0.05, hit = -1; w.map.beacons.forEach((b, i) => { const d = Math.hypot(b.x / w.map.w - x, b.y / w.map.h - y); if (d < best) { best = d; hit = i; } });
      if (hit < 0) return;
      if (w.on[hit]) { send({ t: 'travel', i: hit }); this.toggleMap(false); } else this.log({ kind: 'info', text: 'Defeat that beacon\'s guardian to free it first.' });
    };
    addEventListener('pointerup', (e) => this.dropped(e)); addEventListener('pointermove', (e) => this.hover(e));
  }

  // --------------------------------------------------------------- items ---
  slot(ref, id, hint = '') {
    const s = el('div', { className: 'slot' }); s.dataset.ref = ref; s.dataset.hint = hint;
    if (id === null || id === undefined) { s.classList.add('empty'); return s; }
    const it = ITEMS[id]; s.dataset.item = id; s.append(el('img', { src: icon(`item${id}`), alt: it.name, draggable: false }));
    if (it.kind !== 'potion') s.append(el('small', { textContent: it.tier === undefined ? '★' : `T${it.tier}` }));
    if (this.cls && it.slot !== undefined && !canEquip(CLASSES[this.cls], it, it.slot)) s.classList.add('no');
    s.onpointerdown = (e) => { if (e.button === 0) { e.preventDefault(); this.drag = { ref, el: s, id }; s.classList.add('drag'); } };
    return s;
  }
  /** An item to look at, not to move. */
  still(id) { const s = this.slot('', id); s.onpointerdown = null; delete s.dataset.ref; return s; }
  fill(sel, key, items, hints = []) { $(sel).replaceChildren(...items.map((id, i) => this.slot(key + i, id, hints[i] ?? ''))); }
  setInv(m) {
    this.inv = m; this.fill('#equipSlots', 'e', m.equip, ['weapon', 'skill', 'armor', 'ring']); this.fill('#invSlots', 'i', m.inv);
    for (const b of document.querySelectorAll('[data-pot]')) b.querySelector('b').textContent = m[b.dataset.pot === 'hp' ? 'hpPots' : 'mpPots'];
    if (m.vault) this.fill('#vaultSlots', 'v', m.vault); this.tip(null);
  }
  setBag(items) { this.bag = items; $('#loot').hidden = !items; if (items) this.fill('#bagSlots', 'b', items); this.tip(null); }
  setVaultNear(on) { if (on !== this.nearVault) { this.nearVault = on; $('#vault').hidden = !on; } }
  dropped(e) {
    const d = this.drag; if (!d) return; this.drag = null; d.el.classList.remove('drag');
    const under = document.elementFromPoint(e.clientX, e.clientY), to = under?.closest?.('.slot');
    if (to?.dataset.ref === d.ref) {
      // A plain click does the obvious thing for where the item is.
      if (e.shiftKey && (d.ref[0] === 'i' || d.ref[0] === 'e')) return this.send({ t: 'drop', ref: d.ref });
      if (d.ref[0] === 'i' && this.nearVault) { const free = this.inv.vault?.indexOf(null) ?? -1; if (free >= 0) return this.send({ t: 'swap', from: d.ref, to: `v${free}` }); }
      if (d.ref[0] === 'i') return this.send({ t: 'use', ref: d.ref });
      if (d.ref[0] === 'e') { const free = this.inv.inv.indexOf(null); return free >= 0 && this.send({ t: 'swap', from: d.ref, to: `i${free}` }); }
      return this.send({ t: 'swap', from: d.ref });
    }
    if (to?.dataset.ref) return this.send({ t: 'swap', from: d.ref, to: to.dataset.ref });
    if (under?.id === 'view' && (d.ref[0] === 'i' || d.ref[0] === 'e')) this.send({ t: 'drop', ref: d.ref });
  }
  hover(e) { const s = e.target.closest?.('.slot'); this.tip(s?.dataset.item === undefined ? null : ITEMS[s.dataset.item], e); }
  tip(it, e) {
    const t = $('#tip'); if (!it) { t.hidden = true; return; }
    if (t.dataset.id !== String(it.id) || t.hidden) {
      t.dataset.id = it.id; t.replaceChildren(el('b', { textContent: it.name }), ...describe(it).map((d) => el('div', { textContent: d })));
      if (this.cls && it.slot !== undefined && !canEquip(CLASSES[this.cls], it, it.slot)) t.append(el('em', { textContent: `A ${CLASSES[this.cls].name.toLowerCase()} cannot use this.` }));
      t.hidden = false;
    }
    const r = t.getBoundingClientRect(); t.style.left = `${Math.min(innerWidth - r.width - 8, e.clientX + 14)}px`; t.style.top = `${Math.max(8, e.clientY - r.height - 12)}px`;
  }

  // --------------------------------------------------------------- vitals ---
  setStats(s, name, cls) {
    this.stats = s; this.cls = cls; $('#who').textContent = `${name}, level ${s.level} ${CLASSES[cls].name.toLowerCase()}`;
    if (s.level < 20) bar($('.xp'), s.xp / s.next, `${Math.floor(s.xp)} / ${s.next} XP`); else bar($('.xp'), 1, `${s.fame} fame`);
    $('#stats').replaceChildren(...s.max.slice(2).map((v, i) => el('div', { className: s.base[i + 2] >= CLASSES[cls].cap[i + 2] ? 'full' : '' }, el('dt', { textContent: STAT_LABEL[i + 2] }), el('dd', { textContent: v }))));
  }
  vitals(hp, mp) { const m = this.stats?.max; if (!m || (hp === this.lh && mp === this.lm && m === this.lx)) return; this.lh = hp; this.lm = mp; this.lx = m; bar(this.hpBar, hp / m[0], `${hp} / ${m[0]}`); bar(this.mpBar, mp / m[1], `${mp} / ${m[1]}`); }
  setBoss(b) { $('#boss').hidden = !b; if (!b) return; $('#boss b').textContent = b.shield ? `${b.name} (shielded)` : b.name; $('#boss').classList.toggle('shield', b.shield); bar($('#boss .bar'), b.hp / b.max); }
  setScore(pct, closing, kind) { $('#score').hidden = kind !== 'realm'; bar($('#score'), pct / 100); this.closing = closing; this.kind = kind; if (!closing) $('#scoreText').textContent = kind === 'realm' ? `${pct}% of the way to the Rad Deity` : kind === 'hearth' ? 'A safe place. Walk to a portal.' : 'Find the boss.'; }
  countdown(t) { if (this.closing) { const s = Math.max(0, Math.ceil((this.closing - t) / 1000)); const x = `The realm closes in ${s} s`; if ($('#scoreText').textContent !== x) $('#scoreText').textContent = x; } }
  log(m, mine) {
    const p = el('p', { className: `${m.kind}${m.ai ? ' ai' : ''}${mine ? ' me' : ''}` });
    if (m.ai) p.append(el('i', { textContent: 'AI', title: 'Played by the computer' }));
    if (m.from) p.append(el('b', { textContent: m.from }), m.all ? el('small', { textContent: ' to everyone' }) : m.kind === 'guild' ? el('small', { textContent: ' to the guild' }) : '', ': ');
    p.append(m.text);
    const l = $('#log'), atEnd = l.scrollHeight - l.scrollTop - l.clientHeight < 30;
    l.append(p); while (l.children.length > 120) l.firstChild.remove();
    if (atEnd || mine) l.scrollTop = l.scrollHeight;   // do not pull someone away from what they are reading
  }
  /** Drag the top edge, the right edge or the corner of the chat to resize it. Double-click puts it back. The browser remembers. */
  sizeChat() {
    const KEY = 'badgod.chat', box = $('#chat'), log = $('#log');
    const set = (w, h) => { for (const [k, v] of [['--chatW', w], ['--chatH', h]]) if (v) box.style.setProperty(k, `${Math.round(v)}px`); else if (v === 0) box.style.removeProperty(k); };
    const save = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } };
    try { const [w, h] = (localStorage.getItem(KEY) ?? '').split(',').map(Number); set(w || 0, h || 0); } catch { /* private window */ }
    for (const grip of box.querySelectorAll('.grip')) {
      const wide = grip.dataset.grip !== 'top', tall = grip.dataset.grip !== 'side';
      grip.onpointerdown = (e) => {
        e.preventDefault(); grip.setPointerCapture(e.pointerId); const x = e.clientX, y = e.clientY, w = box.offsetWidth, h = log.offsetHeight;
        grip.onpointermove = (m) => { const end = log.scrollHeight - log.scrollTop - log.clientHeight < 30; set(wide ? Math.max(220, w + m.clientX - x) : undefined, tall && h ? Math.max(70, h - m.clientY + y) : undefined); if (end) log.scrollTop = log.scrollHeight; };
        grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = null; if (wide) set(box.offsetWidth); if (tall && h) set(undefined, log.offsetHeight); save(['--chatW', '--chatH'].map((k) => parseInt(box.style.getPropertyValue(k)) || 0).join()); };
      };
      grip.ondblclick = () => { set(0, 0); save(''); };
    }
  }
  /** Who hears what you type: everyone online, the people in the same place, or your guild. */
  setChannel(ch) {
    this.channel = ch; $('#say').placeholder = { all: 'Enter to talk to everyone', near: 'Enter to talk to people nearby', guild: 'Enter to talk to your guild' }[ch];
    for (const b of document.querySelectorAll('#chat [data-ch]')) b.classList.toggle('on', b.dataset.ch === ch);
  }
  nextChannel() { const all = [...document.querySelectorAll('#chat [data-ch]')].filter((b) => !b.hidden).map((b) => b.dataset.ch); this.setChannel(all[(all.indexOf(this.channel) + 1) % all.length]); }
  /** The guild channel only shows for people in one. */
  setGuilded(on) { $('#chat [data-ch=guild]').hidden = !on; if (!on && this.channel === 'guild') this.setChannel('all'); }
  prompt(p) { const b = $('#prompt'), id = p?.id ?? 0; if (b.dataset.id === String(id) && b.dataset.n === p?.name) return; b.dataset.id = id; b.dataset.n = p?.name ?? ''; b.hidden = !p; if (p) { b.textContent = `Enter ${p.name} (R)`; b.onclick = () => this.send({ t: 'enter', id }); } }

  // ----------------------------------------------------------------- map ---
  setWorld(w) {
    this.world = w; const m = w.map, c = el('canvas', { width: m.w, height: m.h }), g = c.getContext('2d'), img = g.createImageData(m.w, m.h);
    const pal = TILES.map((t) => { const n = parseInt(t.color.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
    for (let i = 0; i < m.tiles.length; i++) { const p = pal[m.tiles[i]]; img.data.set([p[0], p[1], p[2], m.tiles[i] ? 255 : 0], i * 4); }
    g.putImageData(img, 0, 0); this.chart = c;
    // Unexplored land stays dim in realms and hidden in dungeons.
    this.fog = el('canvas', { width: m.w, height: m.h }); const f = this.fog.getContext('2d'); f.fillStyle = `rgba(19,18,29,${w.info.kind === 'realm' ? 0.55 : 1})`; if (w.info.kind !== 'hearth') f.fillRect(0, 0, m.w, m.h); f.globalCompositeOperation = 'destination-out'; this.fogG = f;
    $('#where').textContent = w.info.name; this.toggleMap(false);
  }
  toggleMap(on = $('#bigMap').hidden) { $('#bigMap').hidden = !on; if (on) this.drawMap(true); }
  drawMap(big, yaw = 0, quest = null) {
    const w = this.world; if (!w) return; const m = w.map;
    this.fogG.beginPath(); this.fogG.arc(w.x, w.y, VIEW_R, 0, 7); this.fogG.fill();
    const c = big ? $('#bigMap canvas') : $('#map'), g = c.getContext('2d'), S = c.width, k = big ? S / Math.max(m.w, m.h) : 1.9;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.imageSmoothingEnabled = false;
    if (big) g.setTransform(k, 0, 0, k, 0, 0); else { g.translate(S / 2, S / 2); g.rotate(-yaw); g.scale(k, k); g.translate(-w.x, -w.y); }
    g.drawImage(this.chart, 0, 0); g.drawImage(this.fog, 0, 0);
    const dot = (x, y, r, col) => { g.fillStyle = '#1a1628'; g.beginPath(); g.arc(x, y, (r + 1.5) / k, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, r / k, 0, 7); g.fill(); };
    m.beacons.forEach((b, i) => {
      if (w.on[i]) { const r = (big ? 36 : 20) * (1 + 0.1 * Math.sin(performance.now() / 700)) / k, glow = g.createRadialGradient(b.x, b.y, 0, b.x, b.y, r); glow.addColorStop(0, '#c8f7ffe6'); glow.addColorStop(0.4, '#7fe8ff80'); glow.addColorStop(1, '#7fe8ff00'); g.fillStyle = glow; g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill(); }
      dot(b.x, b.y, big ? 7 : 5, w.on[i] ? '#c8f7ff' : '#6f6a80'); if (big) { g.font = `bold ${11.5 / k}px sans-serif`; g.textAlign = 'center'; g.lineWidth = 4 / k; g.strokeStyle = '#1a1628'; g.fillStyle = '#fff'; const n = BIOMES[b.biome].name; g.strokeText(n, b.x, b.y - 13 / k); g.fillText(n, b.x, b.y - 13 / k); } });
    if (!big) for (const e of w.ents.values()) if (e.id !== w.you && e.kind !== 3) dot(e.x, e.y, 2, ['#ffe27a', '#ff6a5a', '#c78bff'][e.kind]);
    if (quest) dot(quest.x, quest.y, big ? 8 : 4, '#ff5a4a');
    dot(w.x, w.y, big ? 7 : 4, '#ffffff');
  }

  // --------------------------------------------------------------- menus ---
  hideMenu() { $('#screen').replaceChildren(); $('#hud').hidden = false; }
  sheet(...kids) { $('#hud').hidden = true; $('#tip').hidden = true; this.toggleMap(false); $('#screen').replaceChildren(el('div', { className: 'sheet' }, ...kids)); }
  lobby(m) {
    const kids = [el('h1', { textContent: 'Domain of the Rad Deity' }), el('p', { textContent: 'Fight across the island with everyone online. Free the beacons, break his champions, then drag him out of his castle. Death is permanent, but your vault is safe.' })];
    if (m.error) kids.push(el('p', { className: 'bad', textContent: m.error }));
    if (!m.name) {
      const i = el('input', { maxLength: 12, placeholder: 'Your name', ariaLabel: 'Your name' }), go = () => this.send({ t: 'name', name: i.value.trim() });
      i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
      kids.push(el('h2', { textContent: 'Choose a name' }), el('p', { textContent: '2 to 12 letters. It cannot be changed later.' }), el('div', {}, i, ' ', el('button', { textContent: 'Continue', onclick: go }))); this.sheet(...kids); i.focus(); return;
    }
    const small = (cards) => el('div', { className: 'cards small' }, ...cards), all = Object.entries(CLASSES), open = all.filter(([k]) => unlocked(k, m.reach)), shut = all.filter(([k]) => !unlocked(k, m.reach));
    const card = ([k, c]) => { const ok = unlocked(k, m.reach), n = starsFor(m.best?.[k]); return el('button', { className: 'card', disabled: !ok, onclick: () => this.send({ t: 'create', cls: k }) }, el('img', { src: icon(k), alt: '' }), el('span', {}, el('b', { textContent: `${c.name}${n ? ` ${'★'.repeat(n)}` : ''}` }), ok ? c.blurb : `Reach level ${c.needs[1]} with a ${CLASSES[c.needs[0]].name.toLowerCase()}`)); };
    // One part shows at a time, but the window is always sized for the largest, so nothing scrolls or jumps.
    const tabs = {
      Play: () => [
        ...(m.chars.length ? [el('h2', { textContent: 'Your characters' }), el('div', { className: 'cards' }, ...m.chars.map((c) => el('button', { className: 'card', onclick: () => this.send({ t: 'play', id: c.id }) }, el('img', { src: icon(c.cls), alt: '' }), el('span', {}, el('b', { textContent: `Play ${CLASSES[c.cls].name.toLowerCase()}` }), `Level ${c.level}`))))] : []),
        ...(m.chars.length < m.slots ? [el('h2', { textContent: `New character (${m.chars.length} of ${m.slots} slots used)` }), small(open.map(card))] : [])],
      [`Classes to unlock (${shut.length})`]: shut.length && (() => [small(shut.map(card))]),
      Controls: () => [el('ul', { className: 'keys' }, ...CONTROLS.map(([a, b]) => el('li', {}, el('kbd', { textContent: a }), el('span', { textContent: b }))))],
      Legends: () => [m.legends.length ? el('ol', {}, ...m.legends.map((l) => el('li', { textContent: `${l.name}, ${CLASSES[l.cls]?.name.toLowerCase()}: ${l.fame} fame, killed by ${l.killer}` }))) : el('p', { textContent: 'Nobody yet. Earn fame past level 20, then die memorably.' })],
    };
    const body = el('div', { className: 'pages' }), bar = el('nav', { className: 'tabs', ariaLabel: 'Menu' });
    const show = (name) => { for (const x of [...bar.children, ...body.children]) x.classList.toggle('on', x.dataset.tab === name); for (const b of bar.children) b.ariaCurrent = b.dataset.tab === name ? 'page' : null; };
    for (const name of Object.keys(tabs)) if (tabs[name]) { const b = el('button', { textContent: name, onclick: () => show(name) }), page = el('section', { className: 'page' }, ...tabs[name]()); b.dataset.tab = page.dataset.tab = name; bar.append(b); body.append(page); }
    kids.push(bar, body, el('footer', {}, el('span', { textContent: `Playing as ${m.name}. ${m.fame} fame, ${countStars(m.best)} stars. ${m.online} online${m.ai ? `, plus ${m.ai} AI players, marked AI in the game` : ''}. Version 2.5.1.` }), el('a', { href: 'credits.html', target: '_blank', rel: 'noopener', textContent: 'Music credits' })));
    show('Play'); this.sheet(...kids);
  }
  death(m, back) {
    this.sheet(el('h1', { textContent: 'You died' }), el('p', { textContent: `Your level ${m.level} ${CLASSES[m.cls].name.toLowerCase()} was killed by ${m.by}. That character is gone for good, along with everything it carried.` }), el('p', { textContent: `It earned ${m.own ?? m.fame} fame${m.extra?.length ? `, plus ${m.fame - m.own} in bonuses` : ''}. You have ${m.total} in total, and your vault is untouched.` }), ...(m.extra?.length ? [el('ul', {}, ...m.extra.map(([why, n]) => el('li', { textContent: `${why}: +${n} fame` })))] : []), el('button', { textContent: 'Start again', onclick: back }));
  }
  notice(title, text, label, fn) { this.sheet(el('h1', { textContent: title }), el('p', { textContent: text }), ...(label ? [el('button', { textContent: label, onclick: fn })] : [])); }
}
