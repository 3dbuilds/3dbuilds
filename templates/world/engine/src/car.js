// A car the traveler drives: W faster, S brakes and then goes back, A and D steer; it holds its lane a little by itself. Behind the car,
// with V from the driver's seat, and with V again from the bonnet. B, or the button, gets in and out, anywhere. A landmark lists it in `vehicles` with kind: 'car':
//   { id, kind: 'car', model, modelTurn,             the front of the model points to -z (to +z: modelTurn: Math.PI), wheels on y = 0, metres
//     drive: { speed, top, grip, turn, base, track, wheel, assist, ease, ... },      driving.js
//     road: { points, half, lane, rails }, areas,    where it may go, driving.js
//     share: (x, z) => 0..1,                         how much of its top speed it may do here
//     park: [x, z, yaw],
//     seat: [x, y, z],                               the top of the driver's cushion
//     pedals: [x, y, z],                             between the driver's feet
//     eye: [x, y, z],                                the driver's eye, for V
//     bonnet: [x, y, z],                             the camera above the bonnet, for V pressed twice (left out: above the front axle)
//     units: 'mph',                                  what the small number on the screen counts; left out: 'km/h'
//     rim: 0.19,                                     how far the hands hold from the middle of the steering wheel
//     ratio: 7,                                      turns of the steering wheel for one of the front wheels
//     door: 1.35,                                    metres from the middle where one gets out, on the driver's side
//     reach: 4,                                      how near one must be to get in
//     view: { dist: 6.4, up: 2.25, down: 0.105, fov: 58, wide: 44, inside: 64 },
//     feel: { blur, from, side, floor, sky, clear, wall,
//                                                        how fast it looks: what is beside the road is drawn out (drive-blur.js)
//             widen, near, lag, shake,               ... and what the camera does
//             bumps, rough, paved, loose, seams, spring, damp,
//             dust, earth, leaves, foliage } }           what the wheels throw up beside the paving (drive-dust.js)      how uneven the road is, and how the body swings on its springs
// Every one of `feel` may be left out; what each means, and what it is then, is in drive-feel.js. blur: 0, shake: 0 or bumps: 0 turns that one off.
// The player can turn off the blur and the camera's movements in the menu. main.js loads this file only for landmarks that have a car.
// The model brings these named parts: wheel_fl, wheel_fr, wheel_rl, wheel_rr (each turns round its own x, the front ones also round
// their y) and steering (turns round its own z, which points at the driver). dev/car-model.js is a plain one to copy the structure
// from: ?car on the dev server puts it on the walking route of any landmark.
import * as THREE from 'three/webgpu';
import { createDrive } from './driving.js';
import { poseCharacter, poseCycle } from './character.js';
import { createHold } from './grip.js';
import { opening } from './room-view.js';
import { FEEL, uneven, createGround, createLag, createSprings, drawnOut, motion, nextView, openness, setMotion } from './drive-feel.js';
import { aim, keepClear, still } from './drive-blur.js';
import { createDust } from './drive-dust.js';
import { createDial } from './drive-dial.js';
import { createUnder } from './under.js';
import { t as say } from './i18n/index.js';
export { rush } from './drive-blur.js';

const UP = new THREE.Vector3(0, 1, 0); const AXLE = new THREE.Vector3(1, 0, 0); const FORE = new THREE.Vector3(0, 0, 1); const HALF = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI);
const FRONT = ['wheel_fl', 'wheel_fr']; const WHEELS = [...FRONT, 'wheel_rl', 'wheel_rr']; const PARTS = [...WHEELS, 'steering']; const clamp = THREE.MathUtils.clamp; const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// the switch in the menu, under the sensitivity; there is only one, however many cars
const addSwitch = () => {
  const at = document.getElementById('sens'); if (!at || document.getElementById('motion')) return; const row = document.createElement('label'); row.className = 'vol check'; const name = document.createElement('span'); name.textContent = say('settings.motion'); const box = document.createElement('input'); box.type = 'checkbox'; box.id = 'motion'; box.checked = motion();
  box.addEventListener('change', () => { setMotion(box.checked); if (!box.checked) still(); }); row.append(name, box); at.after(row);
};
export function createCar({ scene, player, vehicle: v, loadModel }) {
  const drive_ = createDrive({ ...v.drive, road: v.road, areas: v.areas }); const { S } = drive_; const hm = player.heightmap; const camera = player.camera;
  const view = { dist: 6.4, up: 2.25, down: 0.105, fov: 58, wide: 44, inside: 64, ...v.view }; const seat = v.seat || [-0.37, 0.5, 0.25]; const feet = v.pedals || [seat[0], 0.3, seat[2] - 0.85]; const eye = v.eye || [-0.37, 1.1, 0.34]; const door = Math.sign(seat[0] || -1) * (v.door ?? 1.35);
  const feel = { ...FEEL, ...v.feel }; const springs = createSprings(feel); const lagging = createLag(feel); const ground = createGround(feel, v.road); let loose = 0; let trembling = 0; addSwitch(); const dust = createDust({ scene, feel, tier: v.tier, ground: (a, b) => hm.ground(a, b) }); const dial = createDial(v.units); const hood = v.bonnet || [0, eye[1] + 0.06, -(v.drive?.base ?? 2.45) / 2 + 0.25]; let ahead_ = false;          /* the view from the bonnet */
  const base = v.drive?.base ?? 2.45; const track = v.drive?.track ?? 1.36; const rim = v.rim ?? 0.19; const ratio = v.ratio ?? 7;
  const root = new THREE.Group(); root.name = `ride-${v.id}`; const body = new THREE.Group(); const shell = new THREE.Group(); shell.rotation.y = v.modelTurn || 0; root.add(body); body.add(shell); scene.add(root);
  let hold; const RAILS = { l: new THREE.Vector3(), r: new THREE.Vector3() };
  /* (between railings it is a bridge: paved from side to side) */ let parts = null; let on = false; let leaving = false; let held = false; let w = 0; let keep = null; let pitch = 0; let tilt = 0; let high = null; let was = 0; let lens = 0; let inside = false; const from = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const home = v.park || [player.position.x + 2, player.position.z, player.heading]; drive_.set(...home);
  (v.model?.isObject3D ? Promise.resolve(v.model) : loadModel(v.model)).then((m) => {
    m.traverse((o) => { if (o.isMesh) { o.castShadow = o.castShadow || !o.material.transparent; o.receiveShadow = true; } }); keepClear(m); shell.add(m); parts = Object.fromEntries(PARTS.map((n) => [n, m.getObjectByName(n)]));
    const gone = PARTS.filter((n) => !parts[n]); if (gone.length) { console.warn(`${v.id}: the model has no ${gone.join(', ')}`); parts = null; } else { parts.rest = Object.fromEntries(PARTS.map((n) => [n, parts[n].quaternion.clone()])); parts.at = Object.fromEntries(WHEELS.map((n) => [n, parts[n].position.clone()])); parts.up = Object.fromEntries(WHEELS.map((n) => { const u = new THREE.Matrix4(); for (let o = parts[n].parent; o && o !== body; o = o.parent) { o.updateMatrix(); u.premultiply(o.matrix); } return [n, [u, u.clone().invert()]]; })); }
    keepClear(player.root); lay(0);
  }).catch((err) => console.warn(`${v.id}: ${err.message}`));
  const _q = new THREE.Quaternion(); const _p = new THREE.Vector3(); const _a = new THREE.Vector3(); const _r = new THREE.Vector3(); const _w = new THREE.Quaternion(); const _m = new THREE.Matrix4(); const _n = new THREE.Matrix4(); const _inv = new THREE.Matrix4(); const ONE = new THREE.Vector3(1, 1, 1);
  const under = createUnder(scene, hm, player, v.under === false ? [] : [1, -1].flatMap((f) => [1, -1].map((s) => [(f * base) / 2, (s * track) / 2, 0.42, 0.26])), v.under);
  // put everything where the numbers say: on its four wheels
  const lay = (dt) => {
    const sn = Math.sin(S.yaw); const cs = Math.cos(S.yaw); const h = (f, r) => hm.ground(S.x - sn * f + cs * r, S.z - cs * f - sn * r); const a = base / 2; const b = track / 2;
    const fl = h(a, -b); const fr = h(a, b); const rl = h(-a, -b); const rr = h(-a, b); const k = dt ? Math.min(1, dt * 12) : 1; const y = (fl + fr + rl + rr) / 4;
    const nose = Math.atan2(fl + fr - rl - rr, 4 * a); const side = Math.atan2(fr + rr - fl - rl, 4 * b); const twist = (fl - fr - rl + rr) / 4;
    // the camera and the traveler's place follow a little more softly than the wheels
    pitch += (nose - pitch) * k; tilt += (side - tilt) * k; high = high === null || !dt ? y : high + (y - high) * Math.min(1, dt * 20);
    root.position.set(S.x, y, S.z); root.rotation.set(nose, S.yaw, side, 'YXZ'); under.lay(S.x, S.z, S.yaw);
    // the wheels stay on the road; the body moves on its springs, which also feel what is too small to be drawn
    let up = 0; let nod = 0; let sway = 0;
    if (on && w > 0.85) {
      const way = S.way; const turned = way ? Math.cos(turnTo(drive_.way.yaw(way.s), S.yaw)) >= 0 ? 1 : -1 : 1; loose = way || feel.paved !== 0 ? 0 : 1; const feet_ = WHEELS.map((n, i) => { const f = i < 2 ? a : -a; const r = i % 2 ? b : -b; const l = way && drive_.way.width(way.s).rail ? 0 : way || feel.paved === 0 ? ground.loose(way ? way.side + r * turned : 0, S.lot) : 0; loose = Math.max(loose, l); if (dt) dust.wheel(i, dt, S.x - sn * f + cs * r, S.z - cs * f - sn * r, l, S, way ? way.s : 0); return ground.height(way ? way.s + f * turned : S.roll * (v.drive?.wheel ?? 0.31) + f, way ? way.side + r * turned : r, l); });
      // (the ground a little evened out: it is drawn in flat pieces, and their edges would rattle the car)
      const g = [[a, -b], [a, b], [-a, -b], [-a, b]].map(([f, r], i) => (h(f - 1.6, r) + 2 * [fl, fr, rl, rr][i] + h(f + 1.6, r)) / 4 + feet_[i]);
      springs.step(dt, [(g[0] + g[1] + g[2] + g[3]) / 4, Math.atan2(g[0] + g[1] - g[2] - g[3], 4 * a), Math.atan2(g[1] + g[3] - g[0] - g[2], 4 * b)]); up = clamp(springs.now[0] - y, -0.05, 0.05); nod = clamp(springs.now[1] - nose, -0.03, 0.03); sway = clamp(springs.now[2] - side, -0.03, 0.03);
    } else { springs.reset(); loose = 0; }
    const hum = on && w > 0.9 ? 0.0012 * Math.sin(performance.now() * 0.05) : 0; body.rotation.set(nod - S.dive, 0, sway - S.lean); body.position.y = hum + up;
    if (parts) {
      body.updateMatrix(); _inv.copy(body.matrix).invert(); const way = v.modelTurn ? 1 : -1;
      for (const n of WHEELS) {
        const [there, back] = parts.up[n]; const q = _w.copy(parts.rest[n]); if (FRONT.includes(n)) q.premultiply(_q.setFromAxisAngle(UP, S.steer)); q.multiply(_q.setFromAxisAngle(AXLE, way * S.roll));
        _m.makeTranslation(0, n === 'wheel_fl' || n === 'wheel_rr' ? twist : -twist, 0).multiply(there).multiply(_n.compose(parts.at[n], q, ONE)); _m.premultiply(_inv).premultiply(back).decompose(parts[n].position, parts[n].quaternion, _a);
      }
      parts.steering.quaternion.copy(parts.rest.steering).multiply(_q.setFromAxisAngle(FORE, S.steer * ratio * (v.modelTurn ? -1 : 1)));
    }
    root.updateMatrixWorld(true);
  };
  const P = Object.fromEntries(['saddle', 'pedal_l', 'pedal_r', 'grip_l', 'grip_r'].map((n) => [n, new THREE.Vector3()]));
  const pose = (dt) => {
    const t = performance.now() / 1000; const k = w * w * (3 - 2 * w); body.updateWorldMatrix(true, false); const M = body.matrixWorld;
    player.root.position.lerpVectors(from.p, _p.set(...seat).applyMatrix4(M).addScaledVector(_a.set(0, 1, 0).transformDirection(M), -seat[1] * 0.5), k); body.getWorldQuaternion(_q); player.root.quaternion.copy(from.q).slerp(_q.multiply(HALF), k);
    if (w < 1 || !parts) poseCharacter(player.rig, { stride: 0, phase: 0, t, idle: 0, dt, ground: (a, b) => hm.ground(a, b) }); if (!parts) return;
    P.saddle.set(...seat).applyMatrix4(M); P.pedal_l.set(feet[0] - 0.09, feet[1], feet[2]).applyMatrix4(M); P.pedal_r.set(feet[0] + 0.09, feet[1], feet[2] - 0.02).applyMatrix4(M);
    // the hands go round with the wheel as far as arms do, then they slide back
    const a = clamp(S.steer * ratio, -1.1, 1.1); parts.steering.getWorldPosition(_a); const S0 = parts.steering.parent; S0.getWorldQuaternion(_q).multiply(parts.rest.steering);
    for (const [n, s] of [['grip_l', -1], ['grip_r', 1]]) { const g = (s > 0 ? 0.2 : Math.PI - 0.2) + a; P[n].copy(_r.set(Math.cos(g) * rim, Math.sin(g) * rim, 0).applyQuaternion(_q)).add(_a); RAILS[n.slice(-1)].set(Math.sin(g) * -s, Math.cos(g) * s, 0).applyQuaternion(_q); }
    if (hold === undefined) hold = v.hold !== false && player.rig?.ok ? createHold(player.rig, player.root, 0.0165) : null; hold?.close(k);      // the hands close round the wheel
    poseCycle(player.rig, { saddle: P.saddle, pedals: { l: P.pedal_l, r: P.pedal_r }, grips: { l: P.grip_l, r: P.grip_r }, hold, rails: RAILS, w: k, t, lean: v.lean ?? 0.02, look: -S.steer * 1.2 });
  };
  // ---- in the place of walking (player.js calls it)
  const drive = (dt, input) => {
    if (leaving && Math.abs(S.v) < 0.4) { leaving = on = false; S.v = 0; out(); }
    w = clamp(w + (on ? dt : -dt) / 0.8, 0, 1); if (!on && w === 0) { finish(); return; }
    const before = S.yaw; const still = !on || held || leaving || w < 0.85; drive_.step(dt, still ? { x: 0, y: S.v > 0.05 ? -1 : S.v < -0.05 ? 1 : 0 } : input, { share: v.share?.(S.x, S.z) ?? 1 });
    lay(dt); player.position.set(S.x, high, S.z); player.heading = S.yaw; player.speed = Math.abs(S.v); player.ride.push = input.y > 0.1 ? 1 : 0; pose(dt); was = turnTo(before, S.yaw);
  };
  // ---- the camera, in place of the walker's
  const setLens = (f) => { if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); } };
  const see = (dt, force) => {
    const set = player.eyeHold; if (!player.eye) ahead_ = false; const in_ = player.eye && !set && w > 0.6; const front = in_ && ahead_; const free = set || player.dragging || performance.now() - player.lastLook < 1400;
    // it looks a little into the bend ahead, and follows softly, so the car is seen to turn
    let ahead = 0; if (S.way && drive_.way && Math.abs(S.v) > 3 && !S.lot) { const t = drive_.way.yaw(S.way.s + S.dir * (6 + S.v * 0.8)) + (S.dir > 0 ? 0 : Math.PI); const d = turnTo(S.yaw, t); if (Math.abs(d) < 0.9) ahead = clamp(d * (in_ ? 0.35 : 0.6), -0.4, 0.4); }
    if (force) { player.camYaw = set ? player.camYaw : S.yaw + ahead; } else if (free) { if (!set) player.camYaw += was; } else { const k = in_ ? 5 : 1.6 + Math.min(2.2, Math.abs(S.v) * 0.16); player.camYaw += turnTo(player.camYaw, S.yaw + ahead) * Math.min(1, dt * k); player.camPitch += (view.down - player.camPitch) * Math.min(1, dt * 1.2); }
    const yaw = player.camYaw; const down = player.camPitch; const alive = motion() && !set; const quick = alive ? openness(S.v, v.drive?.top ?? 19.5) : Math.min(1, Math.abs(S.v) / (v.drive?.top ?? 19.5)); const more = alive ? feel.widen : 5;
    // the picture trembles a little with the speed, more on loose ground
    if (force) lagging.reset(); const back = lagging.step(dt, S.v); trembling = alive && !held ? feel.shake * Math.min(1, Math.abs(S.v) / 14) * (1 + 1.6 * loose) : 0; const now = performance.now() / 1000; const shiver = (n, hz) => trembling * uneven(now * hz, n * 17.3);
    if (in_) { _p.set(...(front ? hood : eye)).applyMatrix4(body.matrixWorld); if (!alive) _p.y -= springs.S.up; camera.position.copy(_p); const own_ = alive ? 0.5 : 0; camera.rotation.set(pitch - S.dive * 0.6 - (down - view.down) - 0.03 + springs.S.pitch * own_ + shiver(1, 9) * 0.0012, yaw, springs.S.tilt * own_ + shiver(2, 7) * 0.0012, 'YXZ'); }
    else {
      const nearer = alive ? 1 - feel.near * (1 - Math.tan(view.fov * Math.PI / 360) / Math.tan((view.fov + more * quick) * Math.PI / 360)) : 1; const far = player.camDist * (camera.aspect < 0.8 ? 1.12 : 1) * nearer + (alive ? back : 0); const c = Math.cos(down); const x = S.x + Math.sin(yaw) * far * c; const z = S.z + Math.cos(yaw) * far * c; const lift = view.up + (Math.sin(down) - Math.sin(view.down)) * far - Math.sin(pitch) * far * Math.cos(turnTo(S.yaw, yaw)); const y = Math.max(high + Math.max(0.5, lift), hm.sample(x, z) + 0.7);
      camera.position.set(x, y, z); camera.rotation.set(-Math.max(down, Math.atan2(y - high - 2.6, far)) + pitch * Math.cos(turnTo(S.yaw, yaw)) * 0.8 + shiver(1, 8) * 0.0022, yaw, shiver(2, 6) * 0.0028, 'YXZ'); camera.position.y += springs.S.up * (alive ? 0.4 : 0) + shiver(3, 7) * 0.008;
    }
    const want = in_ ? opening(view.inside + (alive ? more * 0.6 * quick : 0), view.wide + 6, camera.aspect) : opening(view.fov + more * quick, view.wide + (alive ? more * 0.5 * quick : 0), camera.aspect); lens = force || (front ? 2 : in_) !== inside || !lens ? want : lens + (want - lens) * Math.min(1, dt * 3); setLens(lens); inside = front ? 2 : in_; player.hide(in_ && !front, true); camera.updateMatrixWorld(); if (alive && !held && on && !leaving) aim(camera, S.yaw, pitch, drawnOut(feel, S.v), feel); else still();
  };
  // ---- in and out
  const beside = () => { for (const s of [door, -door]) { const x = S.x + Math.cos(S.yaw) * s; const z = S.z - Math.sin(S.yaw) * s; if (hm.walkable(x, z)) return [x, z]; } return [S.x + Math.cos(S.yaw) * door, S.z - Math.sin(S.yaw) * door]; };
  const out = () => { const [x, z] = beside(); from.p.set(x, hm.ground(x, z), z); from.q.setFromAxisAngle(UP, S.yaw + Math.PI); };
  const finish = () => { hold?.close(0);
    still(); springs.reset(); lagging.reset(); dial.show(null);
    const [x, z] = beside(); player.ride = null; player.hide(false); player.root.rotation.set(0, 0, 0); player.blob.visible = true; player.speed = 0; player.position.set(x, hm.ground(x, z), z); S.v = 0; lay(0);
    if (keep) { player.camDist = keep.dist; camera.fov = keep.fov; camera.updateProjectionMatrix(); player.setEye(keep.eye); } keep = null; document.body.classList.remove('riding', 'driving'); player.update(0.016, true); dispatchEvent(new CustomEvent('t3d-view', { detail: player.eye }));
  };
  lay(0);
  const turnView = () => { const to = nextView(!player.eye ? 'behind' : ahead_ ? 'bonnet' : 'inside'); ahead_ = to === 'bonnet'; player.setEye(to !== 'behind'); };
  const near = () => Math.hypot(player.position.x - S.x, player.position.z - S.z);
  const api = {
    id: v.id, root, S, drive: drive_, on: () => on, get at() { return root.position; },
    // may one get in here? (ride.js asks instead of looking at stretches)
    here: () => ({ mount: near() < (v.reach ?? 4), keep: true, room: Infinity }),
    go() {
      if (on) return; on = true; leaving = false; w = 0; from.p.copy(player.root.position); from.q.copy(player.root.quaternion); player.setStance('stand'); player.crouchW = player.sitW = 0; keep = keep || { dist: player.camDist, fov: camera.fov, eye: player.eye }; player.setEye(false); player.camDist = view.dist; player.camPitch = view.down; player.blob.visible = false; lens = 0;
      player.ride = { car: true, own: api, drive, view: see, nextView: turnView, floor: (x, z) => hm.sample(x, z), push: 0 }; document.body.classList.add('riding', 'driving'); dispatchEvent(new CustomEvent('t3d-view', { detail: player.eye }));
    },
    // brakes first, then the traveler gets out
    stop() { if (on) leaving = true; },
    end() { if (player.ride?.own === api) { on = leaving = false; w = 0; finish(); } },
    idle(dt, blocked) { held = Boolean(blocked); if (held) still(); else dust.step(dt); dial.show(on && !leaving && w > 0.85 ? S.v : null); },
    put(x, z, yaw) { drive_.set(x, z, yaw); high = null; springs.reset(); lagging.reset(); dust.clear(); lay(0); }, settle() { w = 1; }, keepPlace: () => [S.x, S.z, S.yaw].map((n) => +n.toFixed(2)),
    reset() { this.end(); drive_.set(...home); high = null; lay(0); },
  };
  return api;
}
