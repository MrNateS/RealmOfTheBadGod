// Every sound is synthesized here, so there is nothing to download.
let ctx = null, out = null, on = true;
try { on = localStorage.getItem('badgod.sound') !== 'off'; } catch { /* storage blocked: default to on */ }
// Browsers only allow sound after the first click or key press.
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = 0.22; out.connect(ctx.destination); } else if (ctx.state === 'suspended') ctx.resume(); });

function tone(type, from, to, secs, vol, wait = 0) {
  const t = ctx.currentTime + wait, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + secs);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs); o.connect(g).connect(out); o.start(t); o.stop(t + secs);
}
let hiss = null;
function noise(freq, secs, vol) {
  if (!hiss) { hiss = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + secs);
}
const SHOOT = { staff: ['triangle', 720, 380], wand: ['sine', 980, 620], sword: ['sawtooth', 240, 110], crossbow: ['square', 200, 90], rapier: ['triangle', 1300, 700], orb: ['sine', 260, 150], bow: ['triangle', 420, 180], dagger: ['triangle', 1500, 900], katana: ['sawtooth', 420, 160], claws: ['sawtooth', 160, 70] };
const SOUNDS = {
  shoot(v, kind) { const [w, a, b] = SHOOT[kind] ?? SHOOT.staff; tone(w, a, b, 0.07, 0.1 * v); },
  sentry(v) { tone('square', 520, 260, 0.05, 0.05 * v); },
  zap(v) { noise(3200, 0.09, 0.4 * v); tone('sawtooth', 1400, 180, 0.12, 0.12 * v); },
  drain(v) { tone('sine', 180, 520, 0.28, 0.3 * v); tone('triangle', 360, 120, 0.22, 0.2 * v); },
  stasis(v) { [1200, 900, 1350].forEach((f, i) => tone('sine', f, f * 0.98, 0.3, 0.14 * v, i * 0.04)); },
  snap(v) { noise(1500, 0.12, 0.6 * v); tone('square', 300, 80, 0.1, 0.2 * v); },
  ask(v) { [660, 880].forEach((f, i) => tone('sine', f, f, 0.12, 0.25 * v, i * 0.1)); },
  hit(v) { noise(1800, 0.05, 0.25 * v); },
  hurt(v) { tone('sawtooth', 190, 70, 0.16, 0.45 * v); noise(500, 0.1, 0.4 * v); },
  pop(v) { noise(700, 0.16, 0.4 * v); tone('triangle', 300, 60, 0.16, 0.3 * v); },
  heal(v) { [520, 660, 880].forEach((f, i) => tone('sine', f, f, 0.18, 0.22 * v, i * 0.06)); },
  buff(v) { [220, 330, 440].forEach((f, i) => tone('sawtooth', f, f * 1.02, 0.14, 0.14 * v, i * 0.05)); },
  guard(v) { tone('triangle', 1500, 900, 0.25, 0.25 * v); },
  warp(v) { tone('sine', 220, 900, 0.3, 0.25 * v); },
  level(v) { [392, 494, 587, 784].forEach((f, i) => tone('square', f, f, 0.16, 0.16 * v, i * 0.09)); },
  loot(v) { tone('sine', 880, 880, 0.08, 0.22 * v); tone('sine', 1320, 1320, 0.14, 0.22 * v, 0.07); },
  dash(v) { noise(1100, 0.16, 0.45 * v); },
  dead() { [330, 262, 196, 131].forEach((f, i) => tone('triangle', f, f * 0.97, 0.35, 0.4, i * 0.2)); },
};
const last = {};
/** Play a sound at a volume from 0 to 1. Repeats within 45 ms are dropped so crowds stay bearable. */
export function play(name, vol = 1, extra) {
  if (!on || !ctx || ctx.state !== 'running' || vol <= 0.02 || !SOUNDS[name]) return;
  if (ctx.currentTime - (last[name] ?? -1) < 0.045) return;
  last[name] = ctx.currentTime; SOUNDS[name](vol, extra);
}
export function toggle() { on = !on; try { localStorage.setItem('badgod.sound', on ? 'on' : 'off'); } catch { /* not remembered */ } return on; }
