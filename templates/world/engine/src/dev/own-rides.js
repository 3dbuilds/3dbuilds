// Two small ways of moving of one's own, as different as can be: a sledge that only the slope drives, and a cart with a horse that is told how fast to go.
// Made of plain boxes: they show what ownRide() (own-ride.js) needs and are there to copy. On the dev server ?ride=sledge and ?ride=cart put them into any game.
import * as THREE from 'three/webgpu';
import { ownRide } from '../own-ride.js';

const toward = (a, b, d) => (a < b ? Math.min(b, a + d) : Math.max(b, a - d));
const kit = () => { const g = new THREE.Group(); const paints = {}; const paint = (c) => (paints[c] ??= new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })); const box = (into, [w, h, l], [x, y, z], c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), paint(c)); m.position.set(x, y, z); into.add(m); return m; }; return { g, box, paint }; };

// ---- the slope drives it. W pushes off with the feet, S brakes, A and D steer
export function slide(S, dt, { x, y }, { rise, share }) {
  const pull = -9.8 * (rise / Math.hypot(1, rise)); const rub = 0.35 + 0.012 * S.v * S.v + (1 - share) * 4 + (y < -0.1 ? 5 * -y : 0) + Math.abs(x) * 0.4;      // snow, wind, soft ground, the heels, the bend
  const push = y > 0.1 && S.v < 1.8 ? 2.5 * y + Math.max(0, -pull) : 0; const force = pull + push; S.v = S.v <= 0 && force < rub && !push ? 0 : Math.max(0, S.v + (force - rub * Math.min(1, S.v * 4)) * dt);
  S.yaw -= x * dt * (S.v < 1 ? 0.9 : Math.min(1.1, 7 / S.v)); S.lean = toward(S.lean, x * Math.min(0.25, S.v * 0.03), dt * 0.8);      // nearly standing it can be turned on the spot: so one never gets stuck
}
const sledge = ownRide(() => {
  const { g, box } = kit(); for (const x of [-0.2, 0.2]) box(g, [0.04, 0.05, 1.1], [x, 0.03, 0], '#6E7B86'); for (const x of [-0.12, 0, 0.12]) box(g, [0.1, 0.03, 0.95], [x, 0.2, 0.02], '#A9793F'); for (const z of [-0.3, 0.3]) box(g, [0.44, 0.14, 0.05], [0, 0.12, z], '#8A6031');
  return { object: g, size: { length: 1.1, width: 0.5 }, step: slide, body: (S) => ({ hips: [0, 0.23, 0.25], feet: { l: [-0.16, 0.16, -0.5], r: [0.16, 0.16, -0.5] }, hands: { l: [-0.25, 0.24, 0.08], r: [0.25, 0.24, 0.08] }, lean: -0.05, look: S.lean }) };
});

// ---- the horse is told how fast: each W a gait more would be the finer way; here W walks on to a trot, S stops and then goes slowly back
export function draw(S, dt, { x, y }, { rise, share }) {
  const want = y > 0.1 ? 3.6 * y * share * Math.max(0.4, 1 - Math.max(0, rise) * 3) : y < -0.1 ? (S.v > 0.05 ? 0 : -0.6) : 0; S.v = toward(S.v, want, dt * (y < -0.1 && S.v > 0 ? 2.6 : 0.9));
  S.yaw -= x * dt * (S.v / 4.2);      // a circle of 4.2 metres, whatever the speed; standing it cannot turn, but it can always go back
}
const cart = ownRide(() => {
  const { g, box, paint } = kit(); const wheels = []; const legs = []; let gone = 0; let step = 0;
  box(g, [1.1, 0.12, 1.5], [0, 0.72, 0.9], '#7A3B2E'); box(g, [1.1, 0.4, 0.06], [0, 0.95, 1.62], '#7A3B2E'); box(g, [1, 0.08, 0.4], [0, 1.12, 0.75], '#3B2A20'); box(g, [1, 0.3, 0.06], [0, 0.93, 0.6], '#5B2C22'); box(g, [1, 0.06, 0.4], [0, 0.78, 0.2], '#3B2A20');
  for (const x of [-0.62, 0.62]) { const w = new THREE.Group(); w.position.set(x, 0.55, 0.95); const rim = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.04, 6, 24), paint('#2B2320')); rim.rotation.y = Math.PI / 2; w.add(rim); for (const a of [0, 1, 2]) box(w, [0.04, 1, 0.04], [0, 0, 0], '#5B3A26').rotation.x = (a * Math.PI) / 3; g.add(w); wheels.push(w); box(g, [0.05, 0.06, 2.3], [x * 0.68, 0.82, -0.95], '#5B3A26'); }
  box(g, [0.46, 0.5, 1.3], [0, 1.12, -1.4], '#6B4A34'); const neck = box(g, [0.24, 0.62, 0.3], [0, 1.52, -2.05], '#6B4A34'); neck.rotation.x = -0.5; box(g, [0.2, 0.24, 0.52], [0, 1.8, -2.38], '#5E402C'); box(g, [0.08, 0.6, 0.08], [0, 1.02, -0.72], '#2B2320');
  for (const [x, z] of [[-0.16, -1.9], [0.16, -1.9], [-0.16, -0.9], [0.16, -0.9]]) { const l = new THREE.Group(); l.position.set(x, 0.9, z); box(l, [0.12, 0.9, 0.14], [0, -0.45, 0], '#4E3525'); g.add(l); legs.push(l); }
  for (const x of [-0.13, 0.13]) { const r = box(g, [0.012, 0.012, 2.15], [x, 1.48, -1.02], '#2B2320'); r.rotation.x = 0.08; }
  return {
    object: g, size: { length: 4.2, width: 1.3 }, step: draw, touch: [[-0.95, -0.62, 0.34, 0.16], [-0.95, 0.62, 0.34, 0.16], [1.4, 0, 0.85, 0.36]],
    show(S, dt) { gone += S.v * dt; step += S.v * dt * 2.6; for (const w of wheels) w.rotation.x = -gone / 0.55; const far = Math.min(0.45, Math.abs(S.v) * 0.22); legs.forEach((l, i) => { l.rotation.x = Math.sin(step + (i === 0 || i === 3 ? 0 : Math.PI)) * far; }); neck.rotation.x = -0.5 + Math.sin(step * 2) * far * 0.12; },
    body: () => ({ hips: [0, 1.16, 0.72], feet: { l: [-0.13, 0.82, 0.18], r: [0.13, 0.82, 0.18] }, hands: { l: [-0.13, 1.4, 0.2], r: [0.13, 1.4, 0.2] }, lean: 0.08 }),
  };
});

const words = (name, on, moves) => ({ '': name, '.title': `${name} (B)`, '.no': `The ${name.toLowerCase()} can't go here.`, '.hint': `Press B to get on. ${moves}`, '.hint.touch': `Tap ${name} to get on. ${on}` });
export const RIDES = {
  sledge: { vehicle: { id: 'sledge', kind: 'sledge', anywhere: true, view: { dist: 5 }, crash: { above: 5 }, create: sledge }, texts: words('Sledge', 'Push up to push off, pull down to brake.', 'W pushes off, S brakes, A and D steer. The slope does the rest.') },
  cart: { vehicle: { id: 'cart', kind: 'cart', anywhere: true, view: { dist: 9 }, create: cart }, texts: words('Cart', 'Push up to drive on, pull down to stop.', 'W drives on, S stops and goes back, A and D steer.') },
};
/** ?ride=… on the dev server */
export function putRide(place, name) {
  const r = RIDES[name]; if (!r) throw new Error(`?ride=${name}: there is ${Object.keys(RIDES).join(' and ')}`); place.vehicles = [r.vehicle]; for (const [k, s] of Object.entries(r.texts)) place.text.en[`ride.${name}${k}`] = s; place.text.en[`keys.ride.${name}`] = `Get on or off the ${name}`;
}
