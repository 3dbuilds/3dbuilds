// Vehicles on the trail: a landmark lists what can be ridden and on which stretches. The button lights
// up by itself where a vehicle may be used; the player chooses (B, or the button). One button for all of them: it shows the one
// that can be used here (kind: 'bike' is in bike.js, 'car' in car.js, which main.js loads and hands over as `create`; without a kind it is the skateboard below; a `create` of the game's own: own-ride.js). Nothing is ever locked: a grey button says why when it is pressed.
//
// place.vehicles = [{ id: 'skateboard', model, wheels, wheelRadius, straps, deck, stow: { bone, position, turn },
//   speed: { flat, down, up }, slow, halfWidth, stretches: [{ path: [[x, y, z], ...] }], areas: [{ corners, stop }] }]
import * as THREE from 'three/webgpu';
import { t } from './i18n/index.js';
import { createGuided } from './guided.js';
import { createBike } from './bike.js';
import { makerOf, nameOf, whole, worded } from './own-ride.js';
import { recolor, waiting } from './left.js';

const UP = new THREE.Vector3(0, 1, 0);
const LEVEL = 3;            // metres: a stretch on another level (a roof above, a road below) does not count

// where on a polyline: metres from its start (negative before it, more than its length past it) and metres to the side
export function along(path, x, z) {
  let best = { side: Infinity, at: 0, y: 0, length: 0 }; let run = 0; const last = path.length - 2;
  for (let i = 0; i <= last; i++) {
    const [ax, ay, az] = path[i]; const [bx, by, bz] = path[i + 1];
    const l = Math.hypot(bx - ax, bz - az) || 1e-6; const ux = (bx - ax) / l; const uz = (bz - az) / l;
    let f = (x - ax) * ux + (z - az) * uz;
    if (i > 0) f = Math.max(0, f);
    if (i < last) f = Math.min(l, f);
    const side = Math.hypot(x - ax - ux * f, z - az - uz * f);
    if (side < best.side) best = { side, at: run + f, y: ay + (by - ay) * Math.min(1, Math.max(0, f / l)) };
    run += l;
  }
  best.length = run;
  return best;
}

export function inside(corners, x, z) {
  let sign = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]; const b = corners[(i + 1) % corners.length];
    const c = (b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0]);
    if (Math.abs(c) < 1e-9) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
}

// Metres to the edge of a piece of ground of any shape, [[x, z], ...]; less than nothing inside it.
export function outside(shape, x, z) {
  let d = Infinity; let within = false;
  for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
    const [ax, az] = shape[j]; const [bx, bz] = shape[i]; const ux = bx - ax; const uz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t));
    if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) within = !within;
  }
  return within ? -d : d;
}

// May this vehicle be used here? `mount`: the button is lit. `keep`: already riding, it may go on. `room`: metres left before
// it must be put away (the caller slows it down over the last few).
export function rideable(v, x, y, z) {
  if (v.anywhere) {                                          // everywhere but where it must keep out: circles [x, z, radius] and shapes [[x, z], ...]
    let room = Infinity; for (const k of v.keepOff || []) room = Math.min(room, Array.isArray(k[0]) ? outside(k, x, z) : Math.hypot(x - k[0], z - k[1]) - k[2]);
    return { mount: room > (v.slow ?? 3), keep: room > 0, room };
  }
  for (const a of v.areas || []) {
    if (Math.abs(a.corners[0][1] - y) > LEVEL || !inside(a.corners, x, z)) continue;
    const room = a.stop ? Math.hypot(a.stop[0] - x, a.stop[2] - z) - 0.9 : Infinity;
    return { mount: room > v.slow, keep: room > 0, room };
  }
  for (const s of v.stretches || []) {
    const p = along(s.path, x, z);
    if (Math.abs(p.y - y) > LEVEL || p.side > v.halfWidth + 0.8) continue;
    const room = Math.min(p.at, p.length - p.at) + v.slow;      // the ground stays level for `slow` metres past each end
    if (room <= 0) continue;
    return { mount: room > v.slow && p.side <= v.halfWidth, keep: true, room };
  }
  return { mount: false, keep: false, room: 0 };
}

// all vehicles of a landmark: those the player rides alone have the button, guided ones (guided.js) are moved on by the landmark's trail code
export function createRides({ vehicles = [], onStop, onEnd, people, ...with_ }) {
  const list = vehicles.filter((v) => v.kind === 'guided').map((vehicle) => createGuided({ ...with_, vehicle, people, onStop, onEnd }));
  const free = createFreeRides({ ...with_, vehicles: vehicles.filter((v) => v.kind !== 'guided') }); const get = (id) => list.find((g) => g.id === id); const on = () => list.find((g) => g.on());
  // the button and B also stop and board a guided vehicle that lets one off on the way (guided.js `hop`)
  const btn = document.getElementById('ride'); const hops = vehicles.some((v) => v.hop); let own = null; let told = null;
  const press = () => { if (own) { if (!with_.blocked()) own.hop(); } else free.toggle(); };
  if (btn && vehicles.length) {
    addEventListener('keydown', (e) => { if (e.code !== 'KeyB' || e.repeat || e.metaKey || e.ctrlKey || e.target?.closest?.('input, textarea, select')) return; press(); });
    btn.addEventListener('click', () => { press(); btn.blur(); });
  }
  const paint = () => {
    const was = own; own = list.find((g) => g.can()) || null; if (!own) { if (was) { btn.classList.remove('lit', 'on'); btn.hidden = free.none; free.paint(); } return; }
    btn.hidden = false; const seated = own.on(); if (own !== was) { btn.textContent = t(`ride.${own.id}`); btn.title = t(`ride.${own.id}.title`); }
    btn.classList.toggle('on', seated); btn.classList.toggle('lit', !seated && !with_.blocked()); btn.setAttribute('aria-pressed', String(seated));
    if (seated && told !== own && !with_.blocked()) { told = own; with_.hint(t(`ride.${own.id}.${btn.matches('body.touch *') ? 'hint.touch' : 'hint'}`), 7000); }
  };
  return {
    ...free, guided: list, get,
    update(dt) { free.update(dt); for (const g of list) g.idle(dt); if (hops && btn) paint(); },
    // for a fixed view: seated on it, standing still. { id, at, side } for a guided one, { id } for a bike or a board, at the traveler's spot
    seat(o, yaw) { free.end(); on()?.leave(null); if (!o) return; const g = get(o.id); if (g) { g.board({ at: o.at || 0, side: o.side || 0 }); g.course.S.hold = 'view'; } else free.seat(o.id, yaw); },
    // where the traveler is, for the saved game: on it, or having left it standing on the way
    kept: () => { const s = (on() || list.find((g) => g.state().parked))?.state(); return s ? { id: s.id, at: s.at, side: s.side, ...(!s.on && { off: true }) } : undefined; },
    riding: () => on()?.id || free.riding(), keep: () => free.keep?.(), back: (o, road) => free.back?.(o, road),
    board: (id, o) => { free.end(); return get(id)?.board(o); }, leave: (to, face) => on()?.leave(to, face), release: (stop) => { for (const g of list) g.release(stop); },
    restart() { told = null; free.restart(); for (const g of list) g.restart(); },
    saved: () => { const s = on()?.state(); return s ? { id: s.id, at: s.at, side: s.side } : undefined; },
  };
}

// blocked: a menu, a talk or a set scene is on, nothing can be ridden off.  away: the traveler is somewhere else (a set scene): off at once
function createFreeRides({ scene, player, vehicles = [], loadModel, blocked, away = () => false, hint, onFirst }) {
  const btn = document.getElementById('ride');
  if (!vehicles.length || !btn) return { none: true, update() {}, stop() {}, end() {}, restart() {}, toggle() {}, paint() {}, seat() {}, move() {}, riding: () => null, here: () => ({ mount: false }) };
  btn.hidden = false;
  const items = vehicles.map((v) => {
    const { colors } = v; if (colors) { if (v.model?.isObject3D) recolor(v.model, colors); }
    const it = { v, here: { mount: false, keep: false, room: 0 }, told: false }; const own = makerOf(v, { bike: createBike }); const say = own ? `ride.${nameOf(v)}` : 'ride'; worded(v, t);
    it.name = t(own ? say : `ride.${v.id}`); it.text = (k) => t(`${say}.${k}`);
    it.ride = whole(v, (own || createBoard)({ scene, player, vehicle: v, loadModel: colors ? (file) => loadModel(file).then((m) => recolor(m, colors)) : loadModel, here: (p) => rideable(v, p.x, p.y, p.z) })); return it;
  });
  let shown = null; let painted = null; let used = false; let last = null; const on = () => items.find((i) => i.ride.on());
  const show = (it) => {
    shown = it; if (it !== painted) { painted = it; btn.textContent = it.name; btn.title = it.text('title'); }
    const riding = Boolean(on()); btn.classList.toggle('on', riding); btn.setAttribute('aria-pressed', String(riding)); if (!riding && !player.ride) document.body.classList.remove('riding');
  };
  const stop = () => { on()?.ride.stop(); show(shown); };
  const end = () => { for (const i of items) if (i.ride.on() || player.ride?.own === i.ride) { if (i.ride.end) i.ride.end(); else i.ride.stop(); } show(shown); };
  const toggle = () => {
    if (on()) { const i = on(); const p = player.position; if (i.v.leave && !i.v.leave(p.x, p.z)) { hint(i.text('stay'), 4500); return undefined; } return stop(); }      // not here: in the soft snow beside a piste
    if (blocked() || player.ride) return undefined;                     // seated in a boat, or still getting off
    if (!shown.here.mount) { hint(shown.text('no'), 4500); return undefined; }
    shown.ride.go(); last = shown; if (!used) { used = true; onFirst(shown.v.id); }
    // the line that said how to get on has done its work: it stays a moment for the keys it names, then goes
    const line = document.getElementById('hint'); const said = line?.textContent; if (said) setTimeout(() => { if (line.textContent === said) line.classList.remove('show'); }, 2500);
    document.body.classList.add('riding'); return show(shown);
  };
  show(items[0]);
  const update = (dt) => {
    const p = player.position; const no = blocked(); if (away()) end();
    for (const i of items) i.here = i.ride.here?.() || rideable(i.v, p.x, p.y, p.z);
    show(on() || items.find((i) => i.here.mount) || shown); const lit = shown.here.mount && !no && !(player.ride && !on());
    btn.classList.toggle('lit', lit);
    if (lit && !shown.told && !on()) { shown.told = true; hint(shown.text(btn.matches('body.touch *') ? 'hint.touch' : 'hint'), 7000); }
    for (const i of items) i.ride.idle(dt, no);
  };
  // brought to another spot while riding (game.js `turnBack`): a board stands under the feet anyway
  const move = (x, z, yaw) => { const i = on(); if (i?.ride.put) i.ride.put(x, z, yaw); };
  // for the saved game: the one that is ridden, or was last, and where it stands. back(): there it is again. A save from before this was kept (o undefined): what cannot be brought along on foot, a car, waits on the road near by. road: [[x, y, z], …]
  const keep = () => { const i = on() || last || items[0]; const at = i.ride.keepPlace?.(); return { id: i.v.id, ...(on() === i && { on: true }), ...(at && { at }) }; };
  const back = (o, road) => {
    if (o) { const i = items.find((k) => k.v.id === o.id); if (!i) return; last = i; if (o.on) seat(o.id, o.at?.[2], o.at); else if (o.at) i.ride.put?.(...o.at); return; }
    const p = player.position; const at = waiting(road, p.x, p.z); if (at) for (const i of items) if (i.ride.keepPlace && i.ride.here && !i.ride.here().mount) i.ride.put?.(...at);
  };
  const seat = (id, yaw, at) => { const i = items.find((k) => k.v.id === id); if (!i) return; last = i; const p = player.position; if (at) i.ride.put?.(...at); else i.ride.put?.(p.x, p.z, yaw ?? player.heading); i.ride.go(); i.ride.settle?.(); i.told = true; const line = document.getElementById('hint'); if (line && [i.text('hint'), i.text('hint.touch')].includes(line.textContent)) line.classList.remove('show'); };      // seated already: nobody has to be told how to get on
  return { update, stop, end, toggle, move, seat, keep, back, paint() { painted = null; show(shown); }, restart() { end(); last = null; for (const i of items) i.ride.reset?.(); show(shown); }, riding: () => on()?.v.id || null, here: () => shown.here };
}

// the skateboard: stood on; put away, it hangs on the backpack
function createBoard({ scene, player, vehicle: v, loadModel, here: where }) {
  let on = false; let board = null; let stowed = null; const root = new THREE.Group(); root.visible = false; scene.add(root);

  loadModel(v.model).then((model) => {
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    model.scale.setScalar(player.bodyScale);
    const wheels = v.wheels.map((n) => model.getObjectByName(n)).filter(Boolean);
    const packed = model.clone(true);
    for (const n of v.straps) { const s = model.getObjectByName(n); if (s) s.visible = false; }
    root.add(model); board = { model, wheels };
    // put away: it hangs on the pack and moves with the back. stow.position is in the body's own metres, standing at rest
    const bone = player.rig.ok && player.rig.bones[v.stow.bone];
    if (!bone) return;
    const rest = player.rig.rest[v.stow.bone];
    packed.scale.setScalar(1);
    stowed = new THREE.Group(); stowed.add(packed);
    const inBody = new THREE.Matrix4().makeRotationY(v.stow.turn).setPosition(...v.stow.position);
    stowed.applyMatrix4(rest.toModel.clone().invert().multiply(inBody));
    bone.add(stowed);
    stowed.visible = !on;
  }).catch((err) => console.warn(`${v.id}: ${err.message}`));

  const show = () => { root.visible = on; if (stowed) stowed.visible = !on; document.body.classList.toggle('riding', on); };
  const stop = () => { if (!on) return; on = false; player.ride = null; player.speed = Math.min(player.speed, 1.6); show(); };
  const go = () => { on = true; player.setStance('stand'); player.ride = { speed: v.speed, limit: Infinity, deck: v.deck * player.bodyScale, w: 0, push: 0 }; show(); };
  const q = new THREE.Quaternion(); const n = new THREE.Vector3();
  const idle = (dt, blocked) => {
    if (!on) return; const p = player.position; const here = where(p);
    if (blocked || !here.keep || player.stance !== 'stand') { stop(); return; }
    // slow down towards the end of the stretch, but only when heading for it
    const near = here.room < v.slow && here.room < (player.ride.room ?? Infinity) - 1e-4;
    if (near || here.room >= v.slow) player.ride.limit = here.room < v.slow ? 1.3 + (v.speed.flat - 1.3) * Math.max(0, here.room / v.slow) : Infinity;
    player.ride.room = here.room;
    const hm = player.heightmap; const e = 0.35;
    n.set(hm.sample(p.x - e, p.z) - hm.sample(p.x + e, p.z), 2 * e, hm.sample(p.x, p.z - e) - hm.sample(p.x, p.z + e)).normalize();
    root.position.set(p.x, p.y, p.z);
    root.quaternion.setFromUnitVectors(UP, n).multiply(q.setFromAxisAngle(UP, player.heading + Math.PI));
    if (board) for (const w of board.wheels) w.rotation.x += (player.speed * dt) / (v.wheelRadius * player.bodyScale);
  };
  return { on: () => on, go, stop, idle };
}
