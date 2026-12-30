// Guided rides: the player sits in something that follows a line (course.js) and looks around, steers a little to the side,
// and on some stretches drives it. A landmark lists them in `vehicles` with kind: 'guided':
//   { id, kind: 'guided', model, modelTurn, path, legs, stops,     modelTurn: Math.PI for a model whose front points to +z
//     seat: { position: [x, y, z], turn, knees },   on the vehicle, metres; y is the top of the seat, z forward is -z; knees: how far they bend (radians)
//     crew: [{ who, position, turn, pose }],          people who ride along: `who` is a person of people.add(); pose 'row', 'stand' or 'scull'
//                                                     (at the oar below); rest: { position, turn } where they stand while the player sculls
//     oar: { model, pivot, …, player },               a sculling oar at the stern (oar.js); player: { position, turn }: where the traveler stands to
//                                                     work it on the stretches with drive: 'push'
//     paddle: true,                                   the player's arms row while they drive
//     view: { eye: true, dist: 8.5 },                 how it starts; V changes it as everywhere
//     sway: 1, draught: 0,                            how much it rocks; how far the model's origin lies below the surface
//     lead: { model, distance },                      what pulls it, a model of its own that keeps to the line, `distance` metres ahead (middle to
//                                                     middle, front as modelTurn says); the vehicle swings behind it on its pole
//     hop: { side: 1.3 } }                            B (or the button) stops it anywhere and lets the traveler off beside it, and on again; the
//                                                     landmark's texts name it: ride.<id>, ride.<id>.title (hint, hint.touch)
// and moves it on from its trail code: rides.board(id, { at }), rides.release(stop), rides.leave([x, y, z], yaw).
import * as THREE from 'three/webgpu';
import { createCourse } from './course.js';
import { poseCharacter, poseSeat, poseRower } from './character.js';
import { createOar } from './oar.js';

const UP = new THREE.Vector3(0, 1, 0); const HALF = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
export function createGuided({ scene, player, vehicle: v, loadModel, people, onStop = () => {}, onEnd = () => {} }) {
  const course = createCourse({ ...v, lead: v.lead?.distance || 0 }); const { S } = course; const root = new THREE.Group(); root.name = `ride-${v.id}`; scene.add(root);
  const sway = v.sway ?? 1; const seat = { knees: 1.2, turn: 0, ...v.seat }; let on = false; let t = Math.random() * 9; let yaw = null; let stroke = 0; let keep = null; let push = 0; let begun = false;
  const front = v.lead ? new THREE.Group() : null; if (front) { front.name = `ride-${v.id}-lead`; const turn = new THREE.Group(); turn.rotation.y = v.modelTurn || 0; turn.add(v.lead.model); front.add(turn); scene.add(front); }
  const shell = new THREE.Group(); shell.rotation.y = v.modelTurn || 0; root.add(shell);
  if (v.model?.isObject3D) shell.add(v.model); else if (v.model) loadModel(v.model).then((m) => { m.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); shell.add(m); }).catch((err) => console.warn(`${v.id}: ${err.message}`));
  const oar = v.oar ? createOar(v.oar) : null; if (oar) root.add(oar.root); const stern = v.oar?.player || null; let atOar = false; const mine = () => Boolean(stern && on && course.leg().drive === 'push');
  const place = (dt) => {
    const p = course.pose(); const a = front && course.ahead(); if (a) p.yaw = a.pole; t += dt; const old = yaw; yaw = yaw === null ? p.yaw : yaw + Math.atan2(Math.sin(p.yaw - yaw), Math.cos(p.yaw - yaw)) * Math.min(1, dt * (a ? 6 : 2.2) || 1);
    const turned = old === null ? 0 : Math.atan2(Math.sin(yaw - old), Math.cos(yaw - old));
    root.position.set(p.x, p.y - (v.draught || 0) + 0.018 * sway * Math.sin(t * 1.1), p.z);
    root.rotation.set(sway * (0.006 * Math.sin(t * 0.83) + S.speed * 0.002 * Math.sin(stroke)), yaw, sway * (0.016 * Math.sin(t * 0.71) - (dt ? turned / dt : 0) * 0.05 - S.slide * 0.03), 'YXZ'); root.updateMatrixWorld(true);
    if (a) { front.position.set(a.x, a.y - (v.draught || 0) + 0.006 * sway * Math.sin(t * 1.7), a.z); front.rotation.set(0, a.yaw, 0); front.updateMatrixWorld(true); }
    return turned;
  };
  const _p = new THREE.Vector3(); const _q = new THREE.Quaternion();
  const crew = () => {
    for (const c of v.crew || []) {
      const p = people?.get(c.who); if (!p) continue; p.held = true; p.root.visible = true; const spot = (atOar && c.rest) || c; p.root.position.copy(_p.set(...spot.position).applyMatrix4(root.matrixWorld)); p.root.quaternion.copy(root.quaternion).multiply(_q.setFromAxisAngle(UP, (spot.turn || 0) + Math.PI));
      if (!p.rig) continue; p.pose = (dt, now) => (c.pose === 'scull' && oar ? (atOar ? null : oar.hold(p.rig, now)) : c.pose === 'row' ? poseRower(p.rig, { phase: stroke, effort: Math.min(1, S.speed / 1.2) * (course.leg().drive === 'auto' ? 1 : 0), t: now }) : null);
    }
  };
  // in the place of walking (player.js calls it): moves the vehicle, seats the traveler
  const drive = (dt, input) => {
    const out = course.step(dt, input); stroke += dt * (0.9 + S.speed * 1.3) * (S.speed > 0.02 ? 1 : 0); const turned = place(dt); const before = atOar; atOar = mine() && !S.waiting; const work = Math.min(1, S.speed / 1.1); oar?.step(dt, course.leg().drive === 'push' && !(input.y > 0.1) ? work * 0.35 : work, S.speed); crew();
    const sit = atOar ? stern : seat; player.position.copy(_p.set(...sit.position).applyMatrix4(root.matrixWorld)); player.heading = yaw + (sit.turn || 0); if (before !== atOar) player.camYaw = yaw; player.camYaw += turned; player.speed = 0;
    const pushing = v.paddle && course.leg().drive === 'push' ? 1 : 0; push += ((pushing ? Math.max(0.15, Math.min(1, S.speed)) : 0) - push) * Math.min(1, dt * 3);
    player.root.position.copy(player.position); player.root.quaternion.copy(root.quaternion).multiply(_q.setFromAxisAngle(UP, sit.turn || 0)).multiply(HALF);
    if (atOar) { const now = performance.now() / 1000; poseCharacter(player.rig, { stride: 0, phase: 0, t: now, idle: 0, dt }); oar.hold(player.rig, now); }
    else poseSeat(player.rig, { t: performance.now() / 1000, knees: seat.knees, row: push, phase: stroke, say: player.talk?.say || 0 });
    if (S.hold === true && S.speed < 0.03 && !out.ended) { off(); return; }
    if (out.stopped) onStop(v.id, out.stopped); if (out.ended) onEnd(v.id);
  };
  // beside it, on whichever side there is room: where the traveler gets off
  const off = () => {
    S.hold = false; S.speed = S.slide = 0; const hm = player.heightmap; const w = (v.hop?.side ?? 1.3); const _s = new THREE.Vector3();
    for (const s of [w, -w]) { _s.set(seat.position[0] + s, 0, seat.position[2]).applyMatrix4(root.matrixWorld); if (hm.walkable(_s.x, _s.z)) { api.leave([_s.x, root.position.y, _s.z], yaw); return; } }
  };
  const near = () => Math.hypot(player.position.x - root.position.x, player.position.z - root.position.z) < (v.hop?.reach ?? 3);
  place(0);
  const api = {
    id: v.id, course, root, oar, on: () => on,
    board({ at = null, side = 0 } = {}) {
      if (at !== null) { course.place(at, side); yaw = null; } place(0); if (on) return; on = begun = true; S.hold = false; const view = v.view || {};
      keep = { eye: player.eye, dist: player.camDist }; player.setStance?.('stand'); player.crouchW = player.sitW = 0; player.ride = { guided: api, drive, floor: () => root.position.y + (v.draught || 0) };
      player.camYaw = yaw + seat.turn; player.camPitch = 0.06; player.camDist = view.dist ?? 8.5; player.setEye(view.eye !== false); player.blob.visible = false; document.body.classList.add('guided'); drive(0, {}); player.updateCamera(0.016, true);
    },
    leave(to, face = null) {
      if (!on) return; on = atOar = false; player.ride = null; player.root.rotation.set(0, 0, 0); player.blob.visible = true; document.body.classList.remove('guided');
      player.setEye(keep.eye); player.camDist = keep.dist; if (to) player.position.set(to[0], player.heightmap.settle(to[0], to[2], to[1]), to[2]); if (face !== null) player.heading = player.camYaw = face; player.update(0.016, true);
    },
    release: course.release,
    // lying at its place while the player walks: it still rocks
    idle(dt) { if (!on) { place(dt); oar?.step(dt, 0); crew(); } },
    // got off on the way: it stands there and can be boarded again
    can: () => Boolean(v.hop) && (on ? !S.ended && !S.waiting : begun && !S.ended && !player.ride && near()),
    hop() { if (on) S.hold = !S.hold; else api.board(); },
    put({ at, side }) { course.place(at, side); yaw = null; place(0); begun = true; },
    restart() { begun = false; if (on) api.leave(null); course.restart(); yaw = null; place(0); },
    state: () => ({ id: v.id, at: +S.s.toFixed(1), side: +S.side.toFixed(2), speed: S.speed, waiting: S.waiting, on, parked: begun && !on && !S.ended }),
  };
  return api;
}
