// Sound: the background music (music.js), footsteps that change with the ground (sand in the wash, slickrock on the climb,
// boards on the footbridge), a desert wind bed made on the fly, and small sounds for the map, the camera and the stamp.
// Browsers only start audio after a click or key press, so everything waits for the first one, here or on the site.
// Files: public/audio (CC0 or CC BY, see public/audio/SOURCES.md).

import { readVolume, VOL_KEY } from './music.js';

const BASE = `${import.meta.env.BASE_URL}audio/`;
const FX = { map: 'map-open.mp3', mapClose: 'map-close.mp3', shutter: 'shutter.mp3', stamp: 'stamp.mp3', arrive: 'arrive.mp3', click: 'click.mp3' };
const STEPS = { rock: 5, sand: 5, wood: 5, snow: 5 };
// what a landmark's surfaceAt may name. steps: the recordings it uses (STEPS); rate, gain: their pitch and loudness;
// tyre: a wheel on it: pitch of the hiss, its share, loudness. Only the kinds in place.surfaces are fetched
const KINDS = {
  rock: { steps: 'rock', rate: 1, gain: 1, tyre: [1100, 0.16, 1] },
  sand: { steps: 'sand', rate: 1, gain: 1.1, tyre: [800, 0.3, 0.9] },
  asphalt: { steps: 'rock', rate: 0.9, gain: 0.72, tyre: [1500, 0.2, 0.8] },          // a smooth road: duller and quieter than rock
  cobble: { steps: 'rock', rate: 1.1, gain: 1.05, tyre: [900, 0.42, 1.25] },          // paving stones: brighter, and wheels rattle on them
  wood: { steps: 'wood', rate: 1, gain: 1, tyre: [700, 0.12, 1.1] },
  snow: { steps: 'snow', rate: 1, gain: 1, tyre: [2100, 0.5, 0.8] },                 // wind-packed snow with a crust
  packed: { steps: 'snow', rate: 1.24, gain: 0.8, tyre: [2700, 0.4, 0.7] },          // driven hard: short and squeaky
  drift: { steps: 'snow', rate: 0.78, gain: 1.15, tyre: [1300, 0.8, 0.9] },          // soft and deep
};

// music: from createMusic (music.js), already playing since the loading picture; surface(x, z): what is underfoot there, one of KINDS
// ambience({ ctx, out }) (optional): a landmark's own sounds, played into `out`; returns { step(kind, run), update(dt, player, playing) }.
// `out` follows the effects volume, goes silent in the pause menu and stops with everything else while the page is in the background
export function createAudio({ music, surface, ambience = null, surfaces = ['rock', 'sand', 'wood'] }) {
  const vol = readVolume();
  let ctx = null; let echo = null; let room = null; let fxGain = null; let windGain = null; let roll = null; let started = false;
  const buffers = {};
  let own = null; let ownGain = null;

  const load = async (name, file) => {
    try {
      const r = await fetch(BASE + file);
      buffers[name] = await ctx.decodeAudioData(await r.arrayBuffer());
    } catch (err) { /* a missing sound is not worth an error */ }
  };

  const wind = () => {
    // brown noise through a soft band-pass; its level and pitch wander slowly like gusts
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0); let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.6;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 180;
    lfo.connect(lfoAmt).connect(bp.frequency);
    src.connect(bp).connect(windGain).connect(fxGain);
    src.start(); lfo.start();
  };

  // wheels on stone: a low rumble and a hiss that both rise with speed, and a click for every joint between the slabs
  const wheels = () => {
    const len = ctx.sampleRate * 2; const buf = ctx.createBuffer(1, len, ctx.sampleRate); const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const low = ctx.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 220;
    const hiss = ctx.createBiquadFilter(); hiss.type = 'bandpass'; hiss.frequency.value = 1100; hiss.Q.value = 0.7;
    const hissGain = ctx.createGain(); hissGain.gain.value = 0.16;
    const out = ctx.createGain(); out.gain.value = 0;
    src.connect(low).connect(out); src.connect(hiss).connect(hissGain).connect(out); out.connect(fxGain); src.start();
    return { low, hiss, hissGain, out, buf, run: 0 };
  };
  const rolling = (player, dt, playing) => {
    if (!ctx || !(roll || player?.ride)) return;
    roll ||= wheels();
    const ride = player.ride; const v = playing && ride && !ride.guided ? player.speed * (ride.cycle ? 0.55 : ride.car ? 0.3 : 1) : 0;      // a boat makes no sound of wheels; tyres are softer
    const [pitch, share, loud] = (KINDS[surface(player.position.x, player.position.z)] || KINDS.rock).tyre; const soft = Math.min(1, dt * 5);
    roll.hiss.frequency.value += (pitch - roll.hiss.frequency.value) * soft; roll.hissGain.gain.value += (share - roll.hissGain.gain.value) * soft;
    roll.out.gain.value += (Math.min(1, v / 4) * 0.5 * loud - roll.out.gain.value) * Math.min(1, dt * 8);
    roll.low.frequency.value = 160 + v * 45;
    roll.run += v * dt;
    if (v > 0.6 && roll.run > 0.72 && !ride.cycle && !ride.car) {
      roll.run = 0;
      for (const at of [0, 0.34 / v]) {               // front wheels, then the back ones
        const s = ctx.createBufferSource(); s.buffer = roll.buf; const g = ctx.createGain(); const t = ctx.currentTime + at;
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 620; bp.Q.value = 2.5;
        g.gain.setValueAtTime(0.35 * Math.min(1, v / 3), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        s.connect(bp).connect(g).connect(fxGain); s.start(t, Math.random()); s.stop(t + 0.06);
      }
    }
  };

  const start = () => {
    if (started) return;
    started = true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      ctx = new AC();
      fxGain = ctx.createGain(); fxGain.gain.value = vol.fx; fxGain.connect(ctx.destination);
      for (const [k, f] of Object.entries(FX)) load(k, f);
      for (const k of new Set(surfaces.map((s) => KINDS[s].steps))) for (let i = 0; i < STEPS[k]; i++) load(`${k}${i}`, `step-${k}-${i}.mp3`);
      wind();
      if (ambience) { ownGain = ctx.createGain(); ownGain.connect(fxGain); own = ambience({ ctx, out: ownGain }); }
    }
  };
  // every click or key press retries it: the browser may refuse the first try
  const unlock = () => {
    start();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  };
  for (const ev of ['pointerdown', 'pointerup', 'click', 'touchend', 'keydown']) addEventListener(ev, unlock, { capture: true });
  // try right away: arriving from the site's Start button the browser usually lets sound play with no further click
  if (!document.hidden) unlock();
  else document.addEventListener('visibilitychange', () => { if (!document.hidden) unlock(); }, { once: true });
  document.addEventListener('visibilitychange', () => {
    if (!started) return;
    if (document.hidden) ctx?.suspend(); else ctx?.resume();
  });

  // indoors the footsteps come back off the walls: a short delay that feeds itself, dull like brick
  const walls = () => {
    const d = ctx.createDelay(0.5); d.delayTime.value = 0.085; const back = ctx.createGain(); back.gain.value = 0.42; const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 1500; const out = ctx.createGain(); out.gain.value = 0.8;
    d.connect(dull); dull.connect(back); back.connect(d); dull.connect(out); out.connect(fxGain); return d;
  };
  const play = (name, { gain = 1, rate = 1, wet = 0 } = {}) => {
    if (!ctx || !buffers[name]) return;
    const s = ctx.createBufferSource(); s.buffer = buffers[name]; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(g).connect(fxGain);
    if (wet > 0.05) { echo ||= walls(); const w = ctx.createGain(); w.gain.value = wet; g.connect(w).connect(echo); }
    s.start();
  };

  // ---- footsteps: one per footfall of the walk cycle (every half turn of the walk phase)
  let lastStep = 0; let lastPick = -1;
  const step = (player, dt) => {
    if (!ctx) return;
    const k = Math.floor(player.walkPhase / Math.PI);
    if (k !== lastStep) {
      lastStep = k;
      if (player.speed > 0.35) {
        const s = surface(player.position.x, player.position.z);
        const kind = KINDS[s] || KINDS.rock; const n = STEPS[kind.steps]; let i = Math.floor(Math.random() * n); if (i === lastPick) i = (i + 1) % n; lastPick = i;
        const run = player.speed > 2.6;
        play(`${kind.steps}${i}`, { gain: (run ? 0.75 : 0.5) * kind.gain, rate: kind.rate * (0.94 + Math.random() * 0.12), wet: room ? room.inside : 0 });
        if (own && own.step) own.step(s, run);
      }
    }
    void dt;
  };

  // place (optional, from the landmark's trail.sound()): { inside: 0..1, wind: 1 = as usual }
  const update = (dt, { player, playing, quiet, paused = false, place: here = null }) => {
    room = here;
    music.update(dt, quiet);
    if (windGain) windGain.gain.value += ((playing ? 0.16 : 0.06) * (here ? here.wind * (1 - 0.8 * here.inside) : 1) - windGain.gain.value) * Math.min(1, dt * 0.8);
    if (playing && player && !player.ride) step(player, dt);
    rolling(player, dt, playing && !quiet);
    if (ownGain) ownGain.gain.value += ((paused ? 0 : 1) - ownGain.gain.value) * Math.min(1, dt * 6);
    if (own && own.update) own.update(dt, player, playing && !paused);
  };

  const setVolume = (kind, v) => {
    vol[kind] = v;
    if (kind === 'fx' && fxGain) fxGain.gain.value = v;
    if (kind === 'music') music.setVolume(v);
    try { localStorage.setItem(VOL_KEY, JSON.stringify(vol)); } catch (err) { /* storage blocked */ }
  };

  // a raven's croak, made here rather than recorded: two or three hoarse "kraa"s, a buzzy tone through throat formants,
  // its pitch falling a little each time. gain falls off with distance (dist in metres)
  const caw = ({ dist = 8, n = 0 } = {}) => {
    if (!ctx || ctx.state !== 'running') return;
    const level = 0.5 * Math.min(1, 10 / Math.max(4, dist));
    const calls = n || 2 + (Math.random() < 0.4 ? 1 : 0);
    const f0 = 330 + Math.random() * 60;
    for (let c = 0; c < calls; c++) {
      const t = ctx.currentTime + c * (0.34 + Math.random() * 0.06);
      const osc = ctx.createOscillator(); osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0 * (1 - c * 0.04), t);
      osc.frequency.linearRampToValueAtTime(f0 * 0.78 * (1 - c * 0.04), t + 0.24);
      const rough = ctx.createOscillator(); rough.frequency.value = 55;           // the rasp
      const roughAmt = ctx.createGain(); roughAmt.gain.value = 45;
      rough.connect(roughAmt).connect(osc.frequency);
      const out = ctx.createGain(); out.gain.setValueAtTime(0, t);
      out.gain.linearRampToValueAtTime(level, t + 0.025); out.gain.setValueAtTime(level, t + 0.15);
      out.gain.exponentialRampToValueAtTime(0.0005, t + 0.27);
      for (const [f, q, g] of [[900, 5, 1], [1500, 6, 0.6], [2600, 8, 0.25]]) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const fg = ctx.createGain(); fg.gain.value = g;
        osc.connect(bp).connect(fg).connect(out);
      }
      out.connect(fxGain);
      osc.start(t); rough.start(t); osc.stop(t + 0.3); rough.stop(t + 0.3);
    }
  };

  // for the social capture tool only (dev, ?capture): a MediaStream carrying everything the player hears, the music,
  // the wind, the footsteps and the small sounds. Made on first use, so normal play never touches it. The music
  // <audio> elements are routed through the AudioContext from then on (still to the speakers as well)
  let tapDest = null;
  const tap = () => {
    unlock(); music.unlock();
    if (!ctx) return null;
    if (!tapDest) {
      tapDest = ctx.createMediaStreamDestination();
      fxGain.connect(tapDest);
      for (const a of music.tracks) {
        const src = ctx.createMediaElementSource(a);
        src.connect(ctx.destination); src.connect(tapDest);
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return tapDest.stream;
  };

  return { update, play, caw, setVolume, volume: () => ({ ...vol }), start: () => { unlock(); music.unlock(); }, musicPlaying: music.playing, tap };
}
