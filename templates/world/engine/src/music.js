// Background music, one track or several. It starts with the loading picture, long before the rest of the sounds: two <audio> elements take
// turns, with a slow crossfade between the tracks. If the page has already started the first track, it hands the element over as
// window.t3dMusic { file, audio } and this module goes on with it.
// If the browser refuses to play before the visitor has touched this page, the first click or key press starts it.
import { KEYS } from './brand.js';

const BASE = `${import.meta.env.BASE_URL}audio/`;
export const VOL_KEY = KEYS.volume;
export const readVolume = () => {
  const vol = { music: 0.55, fx: 0.8 };
  try { return { ...vol, ...(JSON.parse(localStorage.getItem(VOL_KEY) || 'null') || {}) }; } catch (err) { return vol; }   // storage blocked
};
const FADE = 3500;

export function createMusic(files) {
  let vol = readVolume().music; let level = 1; let now = 0; let started = false; let fading = null;
  const taken = window.t3dMusic && window.t3dMusic.file === files[0] ? window.t3dMusic.audio : null;
  const tracks = files.map((f, i) => {
    if (i === 0 && taken) return taken;
    const a = new Audio(); a.preload = i === 0 ? 'auto' : 'none'; a.src = BASE + f; return a;
  });
  const loud = () => vol * 0.82 * level;
  const tick = () => {
    if (!fading) { if (started) tracks[now].volume = Math.min(1, loud()); return; }
    const k = Math.min(1, (performance.now() - fading.t0) / FADE);        // real time, so slow frames do not stretch the fade
    fading.to.volume = Math.min(1, loud() * (fading.k0 + (1 - fading.k0) * k));
    if (fading.from) fading.from.volume = Math.min(1, loud() * (1 - k));
    if (k >= 1) { if (fading.from) fading.from.pause(); fading = null; }
  };
  // the fade begins when the music is really heard, not when it was first asked for
  const go = (a) => a.play().then(() => { if (fading && fading.to === a && fading.wait) { fading.wait = false; fading.t0 = performance.now(); } }, () => {});
  const playTrack = (i, k0 = 0) => {
    const a = tracks[i];
    if (k0 === 0) { a.currentTime = 0; a.volume = 0; }
    fading = { from: tracks[now] === a ? null : tracks[now], to: a, t0: performance.now(), k0, wait: a.paused };
    now = i;
    if (a.paused) go(a);
  };
  // a landmark with one track plays it to its own quiet end and begins again
  if (tracks.length === 1) tracks[0].addEventListener('ended', () => playTrack(0));
  else tracks.forEach((a, i) => a.addEventListener('timeupdate', () => {
    if (i === now && a.duration && a.duration - a.currentTime < 4 && !fading) playTrack((i + 1) % tracks.length);
  }));

  // every click or key press until the music really plays retries it: the browser may refuse the first try
  const unlock = () => {
    if (document.hidden) return;
    if (!started) { started = true; playTrack(0, taken && !taken.paused && loud() > 0 ? Math.min(1, taken.volume / loud()) : 0); } else if (tracks[now].paused) go(tracks[now]);
  };
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) addEventListener(ev, unlock, { capture: true });
  if (!document.hidden) unlock();
  document.addEventListener('visibilitychange', () => { if (document.hidden) tracks[now].pause(); else unlock(); });

  // until the game's own frames run (update), a timer carries the fade
  let timer = setInterval(tick, 50);
  return {
    tracks, unlock,
    playing: () => !tracks[now].paused,
    setVolume: (v) => { vol = v; },
    // quiet: the music steps back a little in photo mode and the map
    update: (dt, quiet) => {
      if (timer) { clearInterval(timer); timer = null; }
      level += ((quiet ? 0.55 : 1) - level) * Math.min(1, dt * 2);
      tick();
    },
  };
}
