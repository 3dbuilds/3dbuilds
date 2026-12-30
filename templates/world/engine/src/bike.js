// A bicycle: W pedals, S brakes, A and D steer; let go, it rolls out. The traveler sits on it with both feet on the pedals and both
// hands on the bars, and it leans into the bend. A landmark lists it in `vehicles` with kind: 'bike':
//   { id, kind: 'bike', model, modelTurn, ride: { speed, up, coast, brake, turn, ... } (cycling.js),
//     anywhere: true  or  stretches / areas as for the skateboard (ride.js), slow,
//     share: (x, z) => 0..1,            how fast this ground lets it roll (deep snow 0.5)
//     tow: { model, bar, hitch: [x, y, z] },   a sledge behind it on a stiff bar
//     tracks: { lines, color, ... },    marks on the ground (tracks.js)
//     shake: (x, z) => 0..1,            rough ground
//     hold: false,                      the game has hands of its own: the figure's are not closed round the grips, and through the rider's eyes only its forearms and legs are drawn, not its body
//     park: [x, y, z, yaw], view: { dist } }
// The model brings these named parts: wheel_f, wheel_r, crank (pedal_l and pedal_r on it), all turning round their own x; bars (turning
// round their own y, the head tube; grip_l, grip_r and wheel_f on them); saddle (its origin is the top). Sizes for a rider of 1.55 m; it
// grows with the traveler. dev/bike-model.js is a plain one to copy the structure from: ?bike on the dev server puts it into any landmark.
import * as THREE from 'three/webgpu';
import { createCycle, meets, tow } from './cycling.js';
import { createTracks } from './tracks.js';
import { poseCharacter, poseCycle } from './character.js';
import { createHold } from './grip.js';
import { createUnder } from './under.js';

const UP = new THREE.Vector3(0, 1, 0); const AXLE = new THREE.Vector3(1, 0, 0); const PARTS = ['wheel_f', 'wheel_r', 'crank', 'pedal_l', 'pedal_r', 'bars', 'grip_l', 'grip_r', 'saddle'];
export function createBike({ scene, player, vehicle: v, loadModel, here }) {
  const cycle = createCycle(v.ride); const { S } = cycle; const hm = player.heightmap; const size = player.bodyScale; const root = new THREE.Group(); root.name = `ride-${v.id}`; const tilt = new THREE.Group(); const shell = new THREE.Group(); shell.rotation.y = v.modelTurn || 0; root.add(tilt); tilt.add(shell); scene.add(root);
  const at = new THREE.Vector3(...(v.park || [player.position.x + 1.2, player.position.y, player.position.z])); let yaw = v.park?.[3] ?? player.heading; let parts = null; let hold = null; let on = false; let held = false; let w = 0; let keep = null; const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() }; let limit = 1; let sled = null; let pitch = 0; let turned = 0;
  const shadows = (m) => m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); const get = (m) => (m?.isObject3D ? Promise.resolve(m) : loadModel(m));
  get(v.model).then((m) => { shadows(m); m.scale.setScalar(size); shell.add(m); parts = Object.fromEntries(PARTS.map((n) => [n, m.getObjectByName(n)])); const gone = PARTS.filter((n) => !parts[n]); if (gone.length) { console.warn(`${v.id}: the model has no ${gone.join(', ')}`); parts = null; } else parts.rest = Object.fromEntries(PARTS.map((n) => [n, parts[n].quaternion.clone()])); if (parts && player.rig?.ok && v.hold !== false) hold = createHold(player.rig, player.root); }).catch((err) => console.warn(`${v.id}: ${err.message}`));
  if (v.tow) get(v.tow.model).then((m) => { shadows(m); const g = new THREE.Group(); m.scale.setScalar(size); m.rotation.y = v.tow.modelTurn || 0; g.add(m); scene.add(g); sled = { root: g, x: at.x + Math.sin(yaw), z: at.z + Math.cos(yaw), yaw }; lay(0); }).catch((err) => console.warn(`${v.id}: ${err.message}`));
  const tracks = v.tracks ? createTracks(scene, hm, v.tracks) : null;
  const under = createUnder(scene, hm, player, v.under === false ? [] : [[0.51 * size, 0, 0.36 * size, 0.2 * size], [-0.51 * size, 0, 0.36 * size, 0.2 * size]], v.under);
  const fx = () => -Math.sin(yaw); const fz = () => -Math.cos(yaw);
  const spin = (n, axis, a) => parts[n].quaternion.copy(parts.rest[n]).multiply(_q.setFromAxisAngle(axis, a));
  // put everything where the numbers say
  const lay = (dt) => {
    const a = 0.51 * size; const f = hm.ground(at.x + fx() * a, at.z + fz() * a); const r = hm.ground(at.x - fx() * a, at.z - fz() * a); const want = Math.atan2(f - r, 2 * a); pitch += (want - pitch) * (dt ? Math.min(1, dt * 12) : 1);
    // rough ground shakes it a little
    const rough = v.shake?.(at.x, at.z) || 0; const shake = rough * 0.02 * Math.min(1, S.v / 2) * Math.sin(S.roll * 1.7); root.position.set(at.x, (f + r) / 2 + shake, at.z); root.rotation.set(pitch + shake * 1.5, yaw, 0, 'YXZ');
    const lean = fell ? fell.angle : on ? S.lean * w - S.foot * 0.05 : -0.09; tilt.rotation.z = -lean; under.lay(at.x, at.z, yaw, 1 - 0.6 * Math.min(1, Math.abs(lean) / 1.3));                    // parked, it stands on its stand, to the left
    if (parts) { const way = v.modelTurn ? 1 : -1; spin('bars', UP, -(on ? S.steer : 0.28)); spin('wheel_f', AXLE, way * S.roll); spin('wheel_r', AXLE, way * S.roll); spin('crank', AXLE, way * S.crank); spin('pedal_l', AXLE, -way * S.crank); spin('pedal_r', AXLE, -way * S.crank); }
    root.updateMatrixWorld(true);
    if (sled) { const h = _p.set(...(v.tow.hitch || [0, 0.33, 0.51])).multiplyScalar(size); h.applyMatrix4(root.matrixWorld); tow(sled, h.x, h.z, (v.tow.bar || 1.2) * size); const b = 0.6; const c = Math.sin(sled.yaw); const d = Math.cos(sled.yaw); const y0 = hm.ground(sled.x - c * b, sled.z - d * b); const y1 = hm.ground(sled.x + c * b, sled.z + d * b); sled.root.position.set(sled.x, (y0 + y1) / 2, sled.z); sled.root.rotation.set(Math.atan2(y0 - y1, 2 * b), sled.yaw, 0, 'YXZ'); }
  };
  const _p = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _half = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI); const P = Object.fromEntries(['saddle', 'pedal_l', 'pedal_r', 'grip_l', 'grip_r', 'down'].map((n) => [n, new THREE.Vector3()]));
  const pose = (dt) => {
    const t = performance.now() / 1000; const k = w * w * (3 - 2 * w);                    // getting on and off: from where the traveler stood to the saddle
    player.root.position.lerpVectors(from.p, root.position, k); root.getWorldQuaternion(_q); player.root.quaternion.copy(from.q).slerp(_q.multiply(_lean.setFromAxisAngle(FORE, tilt.rotation.z)).multiply(_half), k);
    if (w < 1 || !parts) poseCharacter(player.rig, { stride: 0, phase: 0, t, idle: 0, dt, ground: (a, b) => hm.ground(a, b) });
    if (!parts) return; hold?.close(k); for (const n of ['saddle', 'pedal_l', 'pedal_r', 'grip_l', 'grip_r']) parts[n].getWorldPosition(P[n]);
    P.down.set(at.x + fz() * 0.24 + fx() * 0.05, 0, at.z - fx() * 0.24 + fz() * 0.05); P.down.y = hm.ground(P.down.x, P.down.z);
    poseCycle(player.rig, { saddle: P.saddle, pedals: { l: P.pedal_l, r: P.pedal_r }, grips: { l: P.grip_l, r: P.grip_r }, hold, down: P.down, foot: S.foot, w: k, t, lean: v.lean ?? 0.42, look: -S.steer * 0.8, bob: Math.sin(S.crank) * S.pedal });
  };
  const _lean = new THREE.Quaternion(); const FORE = new THREE.Vector3(0, 0, 1);
  // in the place of walking (player.js calls it)
  // crash: { above: metres a second } in the vehicle: it does not slide round trees and stones, nor over the edge of where one may go. Full into something faster
  // than that, both fall, and a moment later (game.js, 't3d-fall') they are back on the way, a little before that spot
  let fell = null; const solid = (x, z) => Boolean(hm.solid?.(x, z)); const open = (x, z) => hm.walkable(x, z) || solid(x, z);
  const fall = () => { fell = { t: 0, side: S.lean < 0 ? -1 : 1, v: Math.min(S.v, 5), told: false, angle: S.lean }; S.v = 0; };
  const lying = (dt) => {
    fell.t += dt; const k = Math.min(1, fell.t / 0.45); fell.angle = fell.side * 1.32 * k * k; const slide = fell.v * Math.exp(-fell.t * 7) * dt * 0.35; const x = at.x + fz() * slide * fell.side; const z = at.z - fx() * slide * fell.side; if (hm.walkable(x, z)) { at.x = x; at.z = z; }
    at.y = hm.ground(at.x, at.z); lay(dt); player.position.copy(at); player.speed = 0; player.ride.push = 0; pose(dt);
    if (fell.t > 1.1 && !fell.told) { fell.told = true; dispatchEvent(new CustomEvent('t3d-fall', { detail: { id: v.id, x: at.x, z: at.z } })); } if (fell.t > 4) { fell = null; cycle.set(yaw); }
  };
  const blocked = (dt) => {      // true: it does not go on this frame
    const hit = meets({ x: at.x, z: at.z, yaw, v: S.v, dt, above: v.crash.above }, solid, open); if (hit === 'fall') { fall(); return true; } if (hit === 'stop') { S.v = 0; return true; } if (hit === 'graze') { S.v = Math.min(S.v, Math.max(1.2, S.v * (1 - 5 * dt))); return false; }
    if (!hit) return false;
    // it is turned along the edge, and goes that way at once: straight on, one frame would carry it over
    if (hit === 'edge') for (const a of [0.12, -0.12, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.3, -1.3]) { const y = yaw + a; const d = 0.4 + S.v * dt; const go = S.v * dt * Math.cos(a); const x = at.x - Math.sin(y) * go; const z = at.z - Math.cos(y) * go; if (hm.walkable(at.x - Math.sin(y) * d, at.z - Math.cos(y) * d) && hm.walkable(x, z)) { at.x = x; at.z = z; S.yaw += a * Math.min(1, dt * 9); yaw = S.yaw; S.v *= 1 - Math.min(0.9, Math.abs(a) * 3 * dt); return true; } }
    S.v *= Math.max(0, 1 - 12 * dt); if (S.v < 0.4) S.v = 0; return true;
  };
  const drive = (dt, input) => {
    if (fell) { lying(dt); return; }
    w = THREE.MathUtils.clamp(w + (on ? dt : -dt) / 0.7, 0, 1); if (!on && w === 0) { finish(); return; }
    const spot = here(at); const rise = Math.tan(pitch); const share = Math.min(v.share?.(at.x, at.z) ?? 1, limit); const busy = !on || held || w < 0.75;
    if (on && !spot.keep) { off(); } if (spot.room >= slow) limit = 1; else if (spot.room < room - 1e-4) limit = 0.35 + 0.65 * Math.max(0, spot.room / slow); room = spot.room;      // slower towards the end of where it may go
    const before = S.yaw; cycle.step(dt, busy ? { x: 0, y: -1 } : input, { share, rise }); yaw = S.yaw; turned = Math.atan2(Math.sin(S.yaw - before), Math.cos(S.yaw - before));
    if (S.v > 0.01 && !(v.crash && blocked(dt))) { player.position.set(at.x, at.y, at.z); if (!player.tryMove(fx() * S.v * dt, fz() * S.v * dt)) S.v *= 0.6; at.x = player.position.x; at.z = player.position.z; tracks?.add(at.x, at.z, yaw); }
    at.y = hm.ground(at.x, at.z); lay(dt); player.position.copy(at); player.heading = yaw; player.speed = S.v; player.ride.push = S.pedal; pose(dt);
    if (fell) return;
    // the view turns with the bends, unless the player is looking around
    if (player.eye) player.camYaw += turned;      // through the rider's eyes the picture turns with the bicycle, at once
    if (performance.now() - player.lastLook > 1400 && !player.dragging) { const d = Math.atan2(Math.sin(yaw - player.camYaw), Math.cos(yaw - player.camYaw)); player.camYaw += d * Math.min(1, dt * (0.6 + S.v * 0.5)); } else if (!player.eye) player.camYaw += turned;
  };
  const slow = v.slow ?? 3; let room = Infinity; let seen = false;      // view: { dist, eye: true }: the first ride begins through the rider's eyes. down: how far they look down (0.36), slope: how much of the slope they follow, 0 to 1 (eyes.js)
  // where the traveler stands beside it: on the left, or on the right where there is no room
  const beside = () => { for (const s of [1, -1]) { const x = at.x + fz() * 0.6 * s; const z = at.z - fx() * 0.6 * s; if (hm.walkable(x, z)) return [x, z]; } return [at.x, at.z]; };
  const off = () => { if (!on) return; on = false; const [x, z] = beside(); from.p.set(x, hm.ground(x, z), z); from.q.setFromAxisAngle(UP, yaw + Math.PI); };
  const finish = () => {
    const [x, z] = beside(); player.ride = null; hold?.close(0); player.root.rotation.set(0, 0, 0); player.blob.visible = true; player.speed = 0; player.position.set(x, 0, z); player.position.y = hm.ground(player.position.x, player.position.z);
    if (keep) player.camDist = keep.dist; keep = null; lay(0); document.body.classList.remove('riding'); player.update(0.016);
  };
  lay(0);
  return {
    id: v.id, root, S, on: () => on, at,
    go() {
      if (on) return; const p = player.position;
      // it is never far: left behind a long way back, it is brought along
      if (Math.hypot(p.x - at.x, p.z - at.z) > 2.6) { at.set(p.x - Math.cos(player.heading) * -0.6, p.y, p.z + Math.sin(player.heading) * -0.6); yaw = player.heading; tracks?.lift(); if (sled) { sled.x = at.x + Math.sin(yaw) * 2; sled.z = at.z + Math.cos(yaw) * 2; } }
      on = true; w = 0; from.p.copy(player.root.position); from.q.copy(player.root.quaternion); cycle.set(yaw); player.setStance('stand'); player.crouchW = player.sitW = 0; keep = keep || { dist: player.camDist }; player.camDist = v.view?.dist ?? player.camDist; player.blob.visible = false;
      player.ride = { cycle: true, own: this, drive, floor: (x, z) => hm.sample(x, z), up: 1.12 * size, eyeOn: v.hold === false ? -0.2 : -0.1, eyeDown: v.view?.down ?? (v.hold === false ? 0.29 : 0.36), eyeSlope: v.view?.slope, eyeFov: 64, body: v.hold !== false, get roll() { return -S.lean * 0.35 * w; }, arms: true, get slope() { return pitch * w; }, get bend() { return S.lean * w; } }; if (v.view?.eye && !seen) { seen = true; player.setEye(true); } document.body.classList.add('riding');
    },
    stop: off, end() { if (player.ride?.own === this) { on = false; w = 0; finish(); } },
    idle(dt, blocked) { held = Boolean(blocked); },
    put(x, z, to) { fell = null; at.set(x, hm.ground(x, z), z); yaw = to; cycle.set(to); room = Infinity; limit = 1; tracks?.lift(); if (sled) { sled.x = x + Math.sin(to) * 2; sled.z = z + Math.cos(to) * 2; sled.yaw = to; } lay(0); },
    settle() { w = 1; }, keepPlace: () => [at.x, at.z, yaw].map((n) => +n.toFixed(2)),                                 // already in the saddle
    reset() { fell = null; this.end(); if (v.park) { at.set(v.park[0], v.park[1], v.park[2]); yaw = v.park[3] || 0; } cycle.set(yaw); tracks?.clear(); if (sled) { sled.x = at.x + Math.sin(yaw); sled.z = at.z + Math.cos(yaw); } lay(0); },
  };
}
