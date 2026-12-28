// Ten stations that play like real radio: what is on depends only on the clock,
// so everyone tuned to a station hears the same moment and the server has nothing to do.
import { STATIONS } from './stations.js';

const KEY = 'badgod.radio';
const state = { on: true, station: 0, volume: 0.4 };
try { Object.assign(state, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* start fresh */ }
if (!(state.volume >= 0 && state.volume <= 1)) state.volume = 0.4;
if (!STATIONS[state.station]) state.station = 0;
const remember = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* not remembered */ } };

/** What a station is playing at a moment in time: which song, and how far in. */
export function playing(station, seconds) {
  const total = station.songs.reduce((n, s) => n + s[1], 0);
  let at = seconds % total;
  for (let i = 0; i < station.songs.length; i++) { if (at < station.songs[i][1]) return { i, at }; at -= station.songs[i][1]; }
  return { i: 0, at: 0 };
}

let audio = null, song = null, retry = 0, tries = 0, changed = () => {};
/** Join the current station in the middle of whatever it is playing. */
function tune() {
  clearTimeout(retry);
  if (!audio) return changed();
  if (!state.on) { audio.pause(); audio.removeAttribute('src'); audio.load(); song = null; return changed(); }
  const st = STATIONS[state.station], now = playing(st, Date.now() / 1000);
  // A song that ended a moment before the clock says so moves on to the next one.
  if (st.songs[now.i][1] - now.at < 1.5) { now.i = (now.i + 1) % st.songs.length; now.at = 0; }
  song = st.songs[now.i]; audio.src = `radio/${st.id}-${now.i + 1}.webm`; audio.volume = state.volume ** 2;
  const start = performance.now();
  audio.onloadedmetadata = () => { tries = 0; const at = now.at + (performance.now() - start) / 1000; if (at > 1) audio.currentTime = Math.min(at, audio.duration - 0.5); };
  audio.play().catch(() => { /* a newer choice replaced this one, or the error handler retries */ });
  changed();
}
// Browsers only allow sound after the first click or key press.
const begin = () => {
  if (audio) return;
  audio = new Audio(); audio.onended = tune;
  audio.onerror = () => { if (state.on && audio.getAttribute('src')) retry = setTimeout(tune, Math.min(60000, 3000 * 2 ** tries++)); };
  tune();
};
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, begin, { once: true });

export const onChange = (fn) => { changed = fn; fn(); };
export const now = () => ({ on: state.on, volume: state.volume, station: STATIONS[state.station].name, number: state.station + 1, count: STATIONS.length, song: song?.[0] });
/** Move to the next (1) or previous (-1) station. Turning the dial also turns the radio on. */
export function step(d) { state.station = (state.station + d + STATIONS.length) % STATIONS.length; state.on = true; remember(); tune(); }
export function toggle() { state.on = !state.on; remember(); tune(); }
export function setVolume(v) { state.volume = v; if (audio) audio.volume = v ** 2; remember(); }
