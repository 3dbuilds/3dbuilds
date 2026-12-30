// Dev only: the car at a given place of its road at a given speed, on a clock of its own, also when the tab is hidden: for pictures of the same spot
// at several speeds, a film, and what a frame costs. const F = await import('/src/dev/feel.js'); await F.begin(); await F.shot('name', 900, 60)
import { createRoad } from '../driving.js';
let trail = null;          // no road for the car here: along the walking route
const T = () => window.__t3d; const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const real = performance.now.bind(performance); let clock = 0;
export const frame = (ms = 1000 / 60) => { const r = T().renderer; clock += ms; r._nodes.nodeFrame.update(); r._animation._animationLoop(clock); };
export const car = () => T().player.ride?.own;
export async function begin() {
  for (let i = 0; i < 200 && !(T()?.game && T().renderer?._animation?._animationLoop); i++) await wait(200); await wait(1500); const g = T().game; if ((!g.state.started || g.state.intro) && !/autoplay/.test(location.search)) g.reset?.();          // (open a landmark that loads the page again on a restart with &autoplay)
  T().renderer._animation.stop?.(); clock = real(); performance.now = () => clock; for (let i = 0; i < 30; i++) { frame(33); await wait(0); } return Boolean(g.state.started);
}
// at the wheel, `s` metres along the road; it goes there at `kmh` for the last `run` seconds. aside: metres to the right of the lane, hold: kept there; eye, hood: the other two views
export async function to(s, kmh, { run = 2.5, each = null, aside = 0, eye = false, dir = 1, hood = false, hold = false } = {}) {
  const v = kmh / 3.6; if (!car()) T().game.rides.seat({ id: 'car' }, 0); const c = car(); const way = c.drive.way || (trail ??= createRoad({ points: T().world.manifest.route.points, lane: 0 })); const from = s - dir * v * run; const p = way.at(from); const t = way.yaw(from) + (dir > 0 ? 0 : Math.PI); const o = way.lane + aside; c.put(p[0] + Math.cos(t) * o, p[2] - Math.sin(t) * o, t); c.S.v = v; c.S.v0 = v; T().player.camYaw = t; T().player.lastLook = -1e9; T().player.setEye(false); if (eye || hood) T().player.nextView(); if (hood) T().player.nextView();
  const n = Math.round(run * 60); for (let i = 0; i < n; i++) { c.S.v = v; if (hold && c.S.way) { const d = o - c.S.way.side * (dir > 0 ? 1 : -1); const y = way.yaw(c.S.way.s); c.S.x += Math.cos(y) * d * dir; c.S.z -= Math.sin(y) * d * dir; } frame(); each?.(c, i); if (i % 4 === 3) await wait(0); } return { s: Math.round(c.S.way?.s ?? 0), v: +(c.S.v * 3.6).toFixed(0) };
}
export const send = async (name, w = 0) => { const e = T().renderer.domElement; const c = document.createElement('canvas'); c.width = w || e.width; c.height = Math.round(c.width * e.height / e.width); c.getContext('2d').drawImage(e, 0, 0, c.width, c.height); const b = Uint8Array.from(atob(c.toDataURL('image/png').split(',')[1]), (q) => q.charCodeAt(0)); return (await fetch(`/__capture/${name}.png`, { method: 'POST', body: b })).status; };
export async function shot(name, s, kmh, o) { const r = await to(s, kmh, o); frame(1); r.sent = await send(name); return r; }
// what one frame costs until the graphics card is done with it, in the picture just drawn: twenty handed over together, seven times: [median, least] ms, draws, triangles
export async function cost(n = 20, times = 7) { const r = T().renderer; const q = r.backend.device?.queue; const l = []; let info = null; const draw = () => { r._nodes.nodeFrame.update(); r.info.reset(); T().pipelineRender(); info = { ...r.info.render }; }; draw(); await q?.onSubmittedWorkDone(); for (let k = 0; k < times; k++) { const t = real(); for (let i = 0; i < n; i++) draw(); await q?.onSubmittedWorkDone(); l.push((real() - t) / n); } l.sort((x, y) => x - y); return [+l[times >> 1].toFixed(2), +l[0].toFixed(2), info.drawCalls, info.triangles]; }
// a film, 30 pictures a second, from a stand at `s`: `keys` is [[seconds, 'KeyW', ...], ...] one after the other ('view' among the keys: the next view, as with V). Pictures <name>-0001.jpg; ffmpeg makes the film
export async function film(name, s, keys, { eye = false, w = 960 } = {}) {
  await to(s, 0, { run: 0.5, eye }); const held = T().player.keys; const e = T().renderer.domElement; const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * e.height / e.width); const g = c.getContext('2d', { willReadFrequently: true }); let n = 0; const log = [];
  for (const [sec, ...down] of keys) { held.clear(); down.forEach((k) => (k === 'view' ? T().player.nextView() : held.add(k))); for (let i = 0; i < sec * 30; i++) { frame(1000 / 60); frame(1000 / 60); g.drawImage(e, 0, 0, c.width, c.height); const b = Uint8Array.from(atob(c.toDataURL('image/jpeg', 0.92).split(',')[1]), (q) => q.charCodeAt(0)); await fetch(`/__capture/${name}-${String(++n).padStart(4, '0')}.jpg`, { method: 'POST', body: b }); if (n % 30 === 0) log.push(+(car().S.v * 3.6).toFixed(0)); } }
  held.clear(); return [n, log];
}
// the wheels against the ground and the body against the wheels over `seconds` at `kmh`: farthest a tyre was off the ground (mm), how far the body went up and down (mm), nodded and swayed (degrees): [most, usual]
export async function swing(s, kmh, seconds = 6, aside = 0) {
  const c = car(); const W = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr']; const hm = T().world.heightmap; let off = 0; const l = [[], [], []]; const { Vector3 } = T().scene.position.constructor === Object ? {} : { Vector3: T().scene.position.constructor }; const p = new Vector3(); const body = c.root.children[0]; const parts = W.map((n) => c.root.getObjectByName(n)); const r = 0.31;
  await to(s + kmh / 3.6 * seconds, kmh, { run: seconds, aside, each: (k, i) => { if (i < 60) return; for (const w of parts) { w.getWorldPosition(p); off = Math.max(off, Math.abs(p.y - r - hm.ground(p.x, p.z))); } l[0].push(body.position.y * 1000); l[1].push((body.rotation.x + k.S.dive) * 57.3); l[2].push((body.rotation.z + k.S.lean) * 57.3); } });
  const f = (a) => { const b = a.map(Math.abs).sort((x, y) => x - y); return [b[b.length - 1], b[b.length >> 1]].map((v) => +v.toFixed(2)); }; return { off: +(off * 1000).toFixed(1), up: f(l[0]), nod: f(l[1]), sway: f(l[2]) };
}
