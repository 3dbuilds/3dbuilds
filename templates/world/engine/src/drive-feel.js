// How driving feels, for every car of car.js: numbers only, no imports, so it can be tested in Node. What it does to the picture is in
// drive-blur.js. All of it can be set per vehicle, `feel: { ... }`; what a landmark leaves out is this:
export const FEEL = {
  blur: 0.015,        // how long the shutter stays open, seconds: how far what is beside the road is drawn out. 0: never
  from: 5,            // metres a second: slower than this nothing is drawn out
  side: 7, floor: 2.6, sky: 26,        // metres from the car to what usually stands beside the road, to the ground under the eye, to what hangs above: near things are drawn out more
  clear: [25, 80],    // metres: up to the first all of it, less and less up to the second, from there on the picture is clear
  wall: 0.25,         // how much less what stands up beside the road is drawn out, than the ground: a rock wall fills half the picture
  widen: 11,          // degrees the picture opens by up to the top speed ...
  near: 0.5,          // ... and how much of that the camera makes up for by coming nearer (1: the car stays as large as it was)
  lag: 0.34,          // seconds the camera is behind: it falls back when the car speeds up, and closes in when it brakes
  shake: 1,           // how much the camera trembles with the speed and the ground. 0: not at all
  bumps: 1,           // how uneven the paving is: 1 is an old country road, 0 a new floor
  rough: 2.5,         // how much more uneven it is beside the paving
  paved: null,        // metres from the middle line to the edge of the paving (left out: road.half + 0.7). 0: no paving at all
  loose: true,        // the `areas` beside the road are gravel, not paving
  seams: 24,          // a seam in the paving every so many metres, 0: none; or the metres along the road where they are, [120, 480, ...]
  dust: 1,            // how much the wheels throw up beside the paving: dust and small stones. 0: nothing
  earth: '#B7A27F',   // the colour of the dust
  leaves: [],         // where dead leaves lie beside the road, metres along it: [[120, 180], ...]. true: everywhere
  foliage: ['#8A6B3E', '#A5854C', '#6E5A34'],          // their colours
  spring: 1.7,        // how fast the body swings on its springs, times a second ...
  damp: 0.3,          // ... and how soon it is quiet again: 0 never, 1 at once
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// uneven ground, always the same at the same place, so the rear wheels meet what the front ones met. -1 .. 1
const dot = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
export const uneven = (x, z) => { const i = Math.floor(x); const j = Math.floor(z); const u = ease(0, 1, x - i); const v = ease(0, 1, z - j); return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v; };

// The ground as a wheel feels it, on top of the height that is drawn: metres. loose 0: paving, 1: gravel
export function createGround(feel, road = null) {
  const seam = (s) => { if (!feel.seams) return 0; let d; if (Array.isArray(feel.seams)) d = Math.min(...feel.seams.map((a) => Math.abs(a - s))); else d = Math.abs(((s % feel.seams) + feel.seams * 1.5) % feel.seams - feel.seams / 2); return d < 0.6 ? 0.5 + 0.5 * Math.cos((d / 0.6) * Math.PI) : 0; };
  const edge = feel.paved ?? (road ? (road.half ?? 3) + 0.7 : Infinity);
  return {
    // side: metres from the middle line; lot: in one of the areas
    loose: (side, lot) => { if (!edge) return 1; if (edge === Infinity) return 0; const off = ease(edge - 0.15, edge + 0.15, Math.abs(side)); return lot && feel.loose ? Math.max(off, Math.abs(side) > edge ? 1 : 0) : off; },
    // along, side: metres along the way and across it: the left wheels do not meet what the right ones meet
    height: (along, side, loose) => feel.bumps * ((0.009 * uneven(along / 8.5, side / 1.3) + 0.007 * uneven(along / 3.7 + 40, side / 0.8)) * (1 + (feel.rough - 1) * loose) + 0.009 * loose * uneven(along / 0.9, side / 0.7 + 90) + (1 - loose) * 0.011 * seam(along)),
  };
}

// The body on its springs. Told every frame where the four wheels carry it (height, pitch, tilt: any numbers that go on without a jump),
// it says how far the body is off that: { up: metres, pitch, tilt: radians }
export function createSprings({ spring, damp }) {
  const w = spring * 2 * Math.PI; const most = [0.035, 0.018, 0.022]; const now = [0, 0, 0]; const speed = [0, 0, 0]; let last = null; let fresh = true; const S = { up: 0, pitch: 0, tilt: 0 };
  const step = (dt, to) => {
    if (last && !(dt > 0)) return S; if (!last) { last = [...to]; fresh = true; for (let i = 0; i < 3; i++) now[i] = to[i]; S.up = S.pitch = S.tilt = 0; return S; }
    const n = Math.max(1, Math.ceil(dt * 120)); const h = dt / n;
    for (let i = 0; i < 3; i++) {
      const go = (to[i] - last[i]) / dt; if (fresh) speed[i] = go;          // set down at speed on a slope: it goes along with it
      for (let k = 0; k < n; k++) { const at = last[i] + (to[i] - last[i]) * (k / n); speed[i] += ((at - now[i]) * w * w + (go - speed[i]) * 2 * damp * w) * h; now[i] += speed[i] * h; }
      const off = now[i] - to[i]; if (Math.abs(off) > most[i]) { now[i] = to[i] + Math.sign(off) * most[i]; if ((speed[i] - go) * off > 0) speed[i] = go; }      // the end of the spring
      last[i] = to[i];
    }
    fresh = false;
    S.up = now[0] - to[0]; S.pitch = now[1] - to[1]; S.tilt = now[2] - to[2]; return S;
  };
  return { S, now, step, reset() { last = null; S.up = S.pitch = S.tilt = 0; } };
}

// How far the camera falls back (metres, less than nothing: it closes in) at a speed of v metres a second
export function createLag({ lag }) { let slow = null; let back = 0; return { step(dt, v) { if (slow === null) slow = v; if (!(dt > 0)) return back; slow += (v - slow) * (1 - Math.exp(-dt * 2.2)); back += (clamp((v - slow) * lag, -1.1, 0.9) - back) * (1 - Math.exp(-dt * 7)); return back; }, reset() { slow = null; back = 0; } }; }

// 0 .. 1: how open the picture is, and how far things move while the shutter is open, metres
export const openness = (v, top) => ease(0, 1, Math.abs(v) / top) * 0.4 + 0.6 * clamp(Math.abs(v) / top, 0, 1);
export const drawnOut = (feel, v) => feel.blur * v * ease(feel.from, feel.from + 6, Math.abs(v));

// What one wheel throws up in a second: [puffs of dust, stones, leaves]. loose: 0 paving .. 1 gravel; along: metres along the road
export function thrown(feel, loose, v, along, rear) {
  const fast = clamp((Math.abs(v) - 1.5) / 11, 0, 1); if (!fast || !(loose > 0.05)) return [0, 0, 0]; const l = feel.leaves; const lie = l === true || (l || []).some(([a, b]) => along >= a && along <= b); const k = loose * (rear ? 1 : 0.45);
  return [feel.dust * k * (4 + 18 * fast), feel.dust * k * 11 * fast * fast, lie ? k * (3 + 9 * fast) : 0];
}

// What the small number on the screen says: [number, unit]. The units are written the same in every language
export const dial = (v, units = 'km/h') => [Math.round(Math.abs(v) * (units === 'mph' ? 2.23694 : 3.6)), units === 'mph' ? 'mph' : 'km/h'];

// V, once more and once more: from behind, through the driver's eyes, from the bonnet
export const VIEWS = ['behind', 'inside', 'bonnet']; export const nextView = (view) => VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length];

// ---- the player's choice in the menu: blur, trembling and the camera's own movements, or none of them. Not chosen yet: as the system is set
let KEY = 'game.motion'; let chosen = null;
export const motion = () => {
  if (chosen === null) { let kept = null; try { kept = localStorage.getItem(KEY); } catch (err) { /* storage blocked */ } chosen = kept === null || kept === undefined ? !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) : kept === '1'; }
  return chosen;
};
export const setMotion = (on) => { chosen = Boolean(on); try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (err) { /* storage blocked */ } };
/** the name the browser keeps it under (brand.js) */
export const keepMotionAs = (key) => { KEY = key; chosen = null; };
export const forgetMotion = () => { chosen = null; };          // for the tests
