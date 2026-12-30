// A way of moving that the game brings itself: skis, a carriage, a boat on wheels. process/riding.md explains it, dev/own-rides.js has two small ones to copy.
//   vehicles: [{ id: 'sledge', kind: 'sledge', anywhere: true, create: ownRide(({ load, size }) => ({ object, step, show, body })) }]
// ownRide() does what every ride needs: getting on and off, the ground under it, trees and edges, falling, the camera, the buttons, putting it back after a menu.
// The game says only how it moves (step), what it looks like (object, show) and how one sits or stands on it (body, or pose). Whoever wants all of it in his own hand
// gives a create() of his own: it gets { scene, player, vehicle, loadModel, here } and returns what NEEDED and MAY list, as bike.js does.
import * as THREE from 'three/webgpu';
import { meets } from './cycling.js';
import { createTracks } from './tracks.js';
import { createUnder } from './under.js';
import { poseCharacter, poseCycle } from './character.js';
import { createHold } from './grip.js';

export const KINDS = ['bike', 'car', 'guided'];
/** What create() has to return. on(): is one riding; go(): get on; stop(): get off; idle(dt, blocked): every frame, blocked: a menu or a talk is open */
export const NEEDED = ['on', 'go', 'stop', 'idle'];
/** What it may return too. end(): off at once; put(x, z, yaw): stand there; settle(): seated at once; reset(): the walk begins anew; here(): { mount, keep, room } instead of the vehicle's own ground; keepPlace(): [x, z, yaw], where it stands, for the saved game */
export const MAY = ['end', 'put', 'settle', 'reset', 'here', 'keepPlace'];
const TEXTS = ['', '.title', '.no', '.hint', '.hint.touch'];

/** The name its texts go by (ride.<name>, keys.ride.<name>); null for the skateboard, whose texts carry no name */
export const nameOf = (v) => (v.kind && v.kind !== 'skateboard' ? v.kind : v.create ? v.id : null);
/** Who makes this vehicle: the game's own create(), the engine's bicycle, or null for the skateboard. A kind nobody knows is an error, not a skateboard */
export function makerOf(v, made) {
  if (v.create !== undefined && typeof v.create !== 'function') throw new Error(`vehicle "${v.id}": create has to be a function (process/riding.md)`);
  if (v.create) return v.create; if (!v.kind || v.kind === 'skateboard') return null; if (made[v.kind]) return made[v.kind];
  throw new Error(`vehicle "${v.id}": there is no kind "${v.kind}". The engine has ${KINDS.map((k) => `"${k}"`).join(', ')}, and the skateboard without a kind. For a way of moving of your own give the vehicle a create (process/riding.md)`);
}
/** The same ride, or an error that names what is missing */
export function whole(v, ride) {
  const gone = NEEDED.filter((k) => typeof ride?.[k] !== 'function'); if (gone.length) throw new Error(`vehicle "${v.id}": what create() returns has no ${gone.map((k) => `${k}()`).join(', ')} (process/riding.md)`);
  const odd = MAY.filter((k) => ride[k] !== undefined && typeof ride[k] !== 'function'); if (odd.length) throw new Error(`vehicle "${v.id}": ${odd.join(', ')} has to be a function (process/riding.md)`); return ride;
}
/** The texts a ride of the game's own needs in game/i18n/en.json; t gives a key back that has no text */
export function worded(v, t) {
  if (!v.create || KINDS.includes(v.kind)) return; const n = nameOf(v); const keys = [...TEXTS.map((k) => `ride.${n}${k}`), `keys.ride.${n}`, ...(v.leave ? [`ride.${n}.stay`] : []), ...(v.keys || []).map(([, k]) => k)]; const gone = keys.filter((k) => t(k) === k);
  if (gone.length) throw new Error(`vehicle "${v.id}": texts are missing in i18n/en.json: ${gone.join(', ')} (process/riding.md)`);
}
/** Its lines in the list of keys: B, and what the game adds as vehicle.keys: [[['Shift'], 'keys.ski.tuck'], …] */
export const keyRows = (vehicles = []) => vehicles.filter((v) => v.kind !== 'guided').flatMap((v) => { const n = nameOf(v); return [[['B'], n ? `keys.ride.${n}` : 'keys.ride'], ...(v.keys || [])]; });

/** Something `length` by `width` metres is there and goes on, way 1 forwards, -1 backwards: is the ground under its leading edge free? Only that edge counts: held up in front it can always
 *  go back, whatever already lies under it. Close enough across that a stone does not slip between */
export function clear({ x, z, yaw, length, width }, way, open) {
  const fx = -Math.sin(yaw); const fz = -Math.cos(yaw); const f = (length / 2) * way; const n = Math.max(1, Math.ceil(width / 0.35));
  for (let k = 0; k <= n; k++) { const s = width * (0.5 - k / n); if (!open(x + fx * f - fz * s, z + fz * f + fx * s)) return false; } return true;
}

const UP = new THREE.Vector3(0, 1, 0); const FORE = new THREE.Vector3(0, 0, 1); const HALF = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI); const near = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const ownRide = (make) => Object.assign(({ scene, player, vehicle: v, loadModel, here }) => {
  const hm = player.heightmap; const size = player.bodyScale; const root = new THREE.Group(); root.name = `ride-${v.id}`; const tilt = new THREE.Group(); root.add(tilt); scene.add(root);
  // userData.shadow = false on a mesh: no shadow of it. three.js has castShadow off from the start, so that alone says nothing
  const shaded = (m) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = o.userData.shadow !== false; o.receiveShadow = true; } }); return m; };
  const move = make({ scene, player, vehicle: v, tier: v.tier, size, ground: (x, z) => hm.ground(x, z), load: (file) => loadModel(file).then(shaded) });
  const wrong = [!move?.object?.isObject3D && 'object (a THREE.Object3D)', typeof move?.step !== 'function' && 'step()', typeof move?.body !== 'function' && typeof move?.pose !== 'function' && 'body() or pose()'].filter(Boolean);
  if (wrong.length) throw new Error(`vehicle "${v.id}": what ownRide() is given returns no ${wrong.join(', no ')} (process/riding.md)`);
  shaded(move.object).scale.multiplyScalar(size); tilt.add(move.object);
  const length = (move.size?.length ?? 1) * size; const width = (move.size?.width ?? 0.5) * size; const wide = width > 0.8 || length > 2;
  const at = new THREE.Vector3(...(v.park || [player.position.x + 0.7 + width / 2, player.position.y, player.position.z]));
  // what step() reads and writes. v: metres a second, below 0 backwards; yaw: where it looks, 0 is -z and it grows to the left; lean: over to the right, radians; drift: it slides this much
  // to the left of where it looks; air: metres above the ground. The engine writes on, x, y, z and fallen (seconds since a fall, 0: not fallen)
  const S = { v: 0, yaw: v.park?.[3] ?? player.heading, lean: 0, drift: 0, air: 0, on: false, x: at.x, y: at.y, z: at.z, fallen: 0 };
  let on = false; let held = false; let w = 0; let keep = null; let pitch = 0; let roll = 0; let limit = 1; let room = Infinity; let seen = false; let told = false; let side = 1; let warned = false; const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const hold = move.bar && player.rig?.ok ? createHold(player.rig, player.root) : null; const tracks = v.tracks ? createTracks(scene, hm, v.tracks) : null; const slow = v.slow ?? 3;
  const fx = () => -Math.sin(S.yaw); const fz = () => -Math.cos(S.yaw); const still = () => { S.v = S.lean = S.drift = S.air = S.fallen = 0; told = false; };
  // where it touches the ground: said by the game, or all of it if it is small
  // Asked for anew in every frame, since skis move under the feet; what is an angle does not grow with the size
  const touch = () => (v.under === false ? [] : ((typeof move.touch === 'function' ? move.touch(S) : move.touch) || (wide ? [] : [[0, 0, (move.size?.length ?? 1) * 0.55, (move.size?.width ?? 0.5) * 0.7]])).map(([f, s, a, b, turn = 0]) => [f * size, s * size, a * size, b * size, turn]));
  const under = createUnder(scene, hm, player, touch(), v.under);
  const lay = (dt) => {
    const a = length / 2; const h = (f, s) => hm.ground(at.x + fx() * f - fz() * s, at.z + fz() * f + fx() * s); const f = h(a, 0); const r = h(-a, 0); const k = dt ? Math.min(1, dt * 12) : 1; pitch += (Math.atan2(f - r, 2 * a) - pitch) * k;
    roll += ((width > 0.8 ? Math.atan2(h(0, width / 2) - h(0, -width / 2), width) : 0) - roll) * k; at.y = Math.max((f + r) / 2, width > 0.8 ? -Infinity : hm.ground(at.x, at.z)); S.x = at.x; S.y = at.y; S.z = at.z; S.on = on;
    root.position.set(at.x, at.y + Math.max(0, S.air) * size, at.z); root.rotation.set(pitch, S.yaw, roll, 'YXZ'); const over = Math.min(1, S.fallen / 0.45); tilt.rotation.z = S.fallen ? -side * 1.32 * over * over : -S.lean * (on ? w : 1);
    move.show?.(S, dt); if (under.mesh) under.lay(at.x, at.z, S.yaw, 1 / (1 + Math.max(0, S.air) * 3), touch()); root.updateMatrixWorld(true);
  };
  // the points of body(): [x, y, z] in the ride's own metres (front to -z, the right hand at +x), or a part of its model
  const world = (p) => (p.isObject3D ? p.getWorldPosition(new THREE.Vector3()) : tilt.localToWorld(new THREE.Vector3(...p).multiplyScalar(size)));
  const _q = new THREE.Quaternion(); const _lean = new THREE.Quaternion();
  const pose = (dt) => {
    const t = performance.now() / 1000; const k = w * w * (3 - 2 * w); player.root.position.lerpVectors(from.p, root.position, k); root.getWorldQuaternion(_q); player.root.quaternion.copy(from.q).slerp(_q.multiply(_lean.setFromAxisAngle(FORE, tilt.rotation.z)).multiply(HALF), k); player.root.updateMatrixWorld(true);
    if (w < 1 || !move.body) poseCharacter(player.rig, { stride: 0, phase: 0, t, idle: 0, dt, ground: (a, b) => hm.ground(a, b) });
    if (move.body) { const b = move.body(S); hold?.close(k); poseCycle(player.rig, { saddle: world(b.hips), pedals: { l: world(b.feet.l), r: world(b.feet.r) }, grips: { l: world(b.hands.l), r: world(b.hands.r) }, hold, w: k, t, lean: b.lean ?? 0.2, look: b.look ?? 0 }); }
    move.pose?.(player.rig, { S, w: k, t, dt, world });
  };
  const open = (x, z) => hm.walkable(x, z); const solid = (x, z) => Boolean(hm.solid?.(x, z)); const fall = () => { S.fallen = 1e-3; side = S.lean < 0 ? -1 : 1; S.v = S.air = S.drift = 0; };
  // metres ahead in short pieces, so that nothing is jumped over at any speed. false: something is in the way. While it moves, ground that this ride manages is open to it (steep.js)
  const go = (d) => { const was = hm.steep; hm.steep = v.steep ?? 0; try { return pieces(d); } finally { hm.steep = was; } };
  const pieces = (d) => {
    const way = S.yaw + S.drift; const n = Math.max(1, Math.ceil(Math.abs(d) / 0.3)); const dx = (-Math.sin(way) * d) / n; const dz = (-Math.cos(way) * d) / n;
    for (let i = 0; i < n; i++) {
      if (v.crash && d > 0) { const hit = meets({ x: at.x, z: at.z, yaw: way, v: S.v, dt: d / n / Math.max(S.v, 1e-3), above: v.crash.above, nose: Math.max(0.5, length / 2) }, solid, (x, z) => open(x, z) || solid(x, z)); if (hit === 'fall') { fall(); return true; } if (hit === 'stop') return false; }
      if (wide && !clear({ x: at.x + dx, z: at.z + dz, yaw: S.yaw, length, width }, Math.sign(d), open)) return false;
      player.position.set(at.x, at.y, at.z); const inside = !v.way || open(at.x, at.z); if (!player.tryMove(dx, dz)) return false; if (v.way && inside && !open(player.position.x, player.position.z)) return false; at.x = player.position.x; at.z = player.position.z;
    }
    return true;
  };
  // in the soft snow beside a piste one cannot get off, so there is always a way back: nearly standing, one turns on the spot and steps forwards, uphill too, whatever step() makes of it
  let out = 0;
  const stepOut = (dt, { x = 0, y = 0 }, yaw) => {
    if (!v.leave || v.leave(at.x, at.z)) { out = 0; return; } if (Math.abs(S.v) < 0.6 && Math.abs(x) > 0.1 && Math.abs(near(S.yaw - yaw)) < Math.abs(x) * 0.5 * dt) S.yaw = yaw - x * 0.9 * dt;
    out = y > 0.1 ? Math.min(1.2, out + dt * 1.5) : 0; if (out && S.v < out) S.v = out;
  };
  const drive = (dt, input) => {
    w = THREE.MathUtils.clamp(w + (on ? dt : -dt) / 0.7, 0, 1); if (!on && w === 0) { finish(); return; }
    let turned = 0;
    if (S.fallen) { S.fallen += dt; if (S.fallen > 1.1 && !told) { told = true; dispatchEvent(new CustomEvent('t3d-fall', { detail: { id: v.id, x: at.x, z: at.z } })); } if (S.fallen > 4) still(); }
    else {
      const spot = here(at); if (on && !spot.keep) off(); if (spot.room >= slow) limit = 1; else if (spot.room < room - 1e-4) limit = 0.35 + 0.65 * Math.max(0, spot.room / slow); room = spot.room;      // slower towards the end of where it may go
      const busy = !on || held || player.locked || w < 0.75; const before = { v: S.v, yaw: S.yaw }; const h = (f, s) => hm.ground(at.x + fx() * f - fz() * s, at.z + fz() * f + fx() * s);
      const said = move.step(S, dt, busy ? { x: 0, y: 0, mag: 0 } : input, { rise: (h(0.5, 0) - h(-0.5, 0)), side: (h(0, 0.5) - h(0, -0.5)), share: Math.min(v.share?.(at.x, at.z) ?? 1, limit), way: v.way?.(at.x, at.z) ?? null, busy });
      if (!busy) stepOut(dt, input, before.yaw);
      const bad = ['v', 'yaw', 'lean', 'drift', 'air'].filter((k) => !Number.isFinite(S[k])); if (bad.length) { if (!warned) console.error(`vehicle "${v.id}": step() made ${bad.join(', ')} something that is not a number`); warned = true; still(); S.yaw = before.yaw; }
      if (busy) { S.v = before.v * Math.max(0, 1 - dt * 4); S.yaw = before.yaw; if (Math.abs(S.v) < 0.05) S.v = 0; }      // getting on or off, or a menu is open: it comes to a stand, whatever step() says
      turned = near(S.yaw - before.yaw); if (said === 'fall' && !busy) fall(); else if (Math.abs(S.v) > 0.01) { if (!go(S.v * dt)) S.v *= 0.6; if (S.air <= 0) tracks?.add(at.x, at.z, S.yaw); }
    }
    lay(dt); player.position.copy(at); player.heading = S.yaw; player.speed = Math.abs(S.v); pose(dt);
    if (player.eye) player.camYaw += turned;      // through the rider's eyes the picture turns with it, at once; from outside it follows, unless the player is looking around
    if (performance.now() - player.lastLook > 1400 && !player.dragging) player.camYaw += near(S.yaw - player.camYaw) * Math.min(1, dt * (0.6 + Math.abs(S.v) * 0.5)); else if (!player.eye) player.camYaw += turned;
  };
  const beside = () => { for (const s of [1, -1]) { const d = (width / 2 + 0.4) * s; const x = at.x + fz() * d; const z = at.z - fx() * d; if (hm.walkable(x, z)) return [x, z]; } return [at.x, at.z]; };
  const off = () => { if (!on) return; on = false; const [x, z] = beside(); from.p.set(x, hm.ground(x, z), z); from.q.setFromAxisAngle(UP, S.yaw + Math.PI); };
  const finish = () => {
    const [x, z] = beside(); still(); player.ride = null; hold?.close(0); player.root.rotation.set(0, 0, 0); player.blob.visible = true; player.speed = 0; player.position.set(x, 0, z); player.position.y = hm.ground(player.position.x, player.position.z);
    if (keep) player.camDist = keep.dist; keep = null; lay(0); document.body.classList.remove('riding'); player.update(0.016);
  };
  lay(0);
  const api = {
    id: v.id, root, S, at, on: () => on,
    go() {
      if (on) return; const p = player.position;
      // it is never far: left behind a long way back, it is brought along
      if (Math.hypot(p.x - at.x, p.z - at.z) > 2.6 + Math.max(length, width) / 2) { S.yaw = player.heading; const d = 0.4 + width / 2; at.set(p.x + Math.cos(S.yaw) * d, p.y, p.z - Math.sin(S.yaw) * d); if (!open(at.x, at.z)) at.copy(p); tracks?.lift(); }
      on = true; w = 0; room = Infinity; limit = 1; from.p.copy(player.root.position); from.q.copy(player.root.quaternion); still(); player.setStance('stand'); player.crouchW = player.sitW = 0; keep = keep || { dist: player.camDist }; player.camDist = v.view?.dist ?? player.camDist; player.blob.visible = false; lay(0);
      const e = move.eye || {}; const hips = move.body?.(S).hips; const high = Array.isArray(hips) ? hips[1] : hips ? tilt.worldToLocal(world(hips)).y / size : 0.84;
      player.ride = { own: api, drive, push: 0, floor: (x, z) => hm.sample(x, z), up: (e.up ?? high + 0.4) * size, eyeOn: e.on ?? -0.1, eyeDown: e.down ?? 0.2, eyeSlope: e.slope, eyeFov: e.fov ?? 64, eyeLow: e.low, eyeAround: e.around, arms: true, get roll() { return -S.lean * 0.35 * w; }, get slope() { return pitch * w; }, get bend() { return S.lean * w; }, ...(move.camera && { view: (dt, force) => move.camera(S, dt, force) }) };
      if (v.view?.eye && !seen) { seen = true; player.setEye(true); } document.body.classList.add('riding');
    },
    stop: off, end() { if (player.ride?.own === api) { on = false; w = 0; finish(); } },
    idle(dt, blocked) { held = Boolean(blocked); if (player.ride?.own !== api) { S.on = false; move.show?.(S, dt); } },
    put(x, z, yaw) { still(); at.set(x, hm.ground(x, z), z); S.yaw = yaw; room = Infinity; limit = 1; tracks?.lift(); lay(0); },
    settle() { w = 1; }, keepPlace: () => [at.x, at.z, S.yaw].map((n) => +n.toFixed(2)),
    reset() { api.end(); still(); if (v.park) { at.set(v.park[0], v.park[1], v.park[2]); S.yaw = v.park[3] || 0; } move.reset?.(S); tracks?.clear(); lay(0); },
  };
  return api;
}, { make });      // make: a race room builds the same ride again for each of the others (race/others.js)
