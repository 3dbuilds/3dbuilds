// Draws the others in a race room: a figure on the same ride as one's own, a ring in their colour, and their name, which is always to be read: colours alone do not tell people apart.
//   const o = createOthers({ scene, player, loadModel, heightmap, vehicle, figure: 'w1.glb', tier, camera }); o.update(dt, room.others(), { since }); o.clear()
// Nearby they are whole figures, further off a plain shape, beyond that only the name. How many: LOOK. How clearly: see.js. The ride is the game's own: bike.js's model, or what ownRide() was given,
// built once more for each. Its step() is never called for them: show(S, dt), body(S) and pose() get the same S as one's own, with v, yaw, lean, air, act, how and side as they came over the line.
import * as THREE from 'three/webgpu';
import { attribute, dot, fract, materialColor, mix, screenCoordinate, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { poseCharacter, poseCycle, setupCharacter } from '../character.js';
import { footShadow } from '../contact.js';
import { clarity, ghostly, stack, whole } from './see.js';

/** near: metres within which a figure is whole; most: how many of them at once; plain: metres within which the plain shape is drawn */
export const LOOK = { low: { near: 34, most: 4, plain: 220, shadow: false }, mid: { near: 50, most: 5, plain: 320, shadow: false }, high: { near: 90, most: 7, plain: 450, shadow: true } };
/** eight colours, chosen by numbers so that any two stay apart, also for the three kinds of weak colour sight; the first ones differ most. The name is what counts */
export const COLOURS = ['#E69F00', '#56B4E9', '#25242C', '#FFE14D', '#C0271F', '#009E73', '#F4F1EA', '#B45AA8']; const GHOST = '#E8F2F6';
const UP = new THREE.Vector3(0, 1, 0); const FORE = new THREE.Vector3(0, 0, 1); const AXLE = new THREE.Vector3(1, 0, 0); const HALF = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI); const WHEEL = 0.33;
const grain = fract(fract(dot(screenCoordinate.xy.floor(), vec2(0.06711056, 0.00583715))).mul(52.9829189));
const NODE = { MeshStandardMaterial: THREE.MeshStandardNodeMaterial, MeshPhysicalMaterial: THREE.MeshPhysicalNodeMaterial, MeshBasicMaterial: THREE.MeshBasicNodeMaterial, MeshLambertMaterial: THREE.MeshLambertNodeMaterial };
// a thing thins out grain by grain (no sorting, no see-through insides): its materials are copied once for each racer
const thins = (thing, seen, own) => thing.traverse((o) => {
  const m = o.material; if (!o.isMesh || !m || Array.isArray(m)) return;
  if (!own.has(m)) { let c; if (m.isNodeMaterial) c = m.clone(); else { const Kind = NODE[m.type]; if (!Kind) return; c = new Kind(); for (const k in m) if (k !== 'uuid' && k !== 'type' && k !== 'id' && typeof m[k] !== 'function' && !k.startsWith('is')) c[k] = m[k]; } const g = grain.lessThan(seen); c.maskNode = m.maskNode ? m.maskNode.and(g) : g; own.set(m, c); }
  o.material = own.get(m);
});

// Somebody riding, in a few strokes: coat with arms, head, legs, a board. Sits as one sits on this ride: hips, feet and hands as its body() gives them; without them, as on a bicycle
const stick = (a, b, r) => { const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)]; const l = Math.max(0.01, p.distanceTo(q)); return new THREE.CapsuleGeometry(r, l, 1, 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize())).translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2); };
export function plainRider({ hips = [0, 0.86, 0.12], feet = { l: [-0.13, 0.3, -0.05], r: [0.13, 0.3, -0.05] }, hands = { l: [-0.25, 0.98, -0.42], r: [0.25, 0.98, -0.42] }, lean = 0.42, long = 1.6 } = {}) {
  const [x, y, z] = hips; const neck = [x, y + 0.5 * Math.cos(lean), z - 0.5 * Math.sin(lean)]; const head = [x, neck[1] + 0.2, neck[2] - 0.04]; const coat = [stick([x, y + 0.08, z], neck, 0.15)]; const rest = [new THREE.SphereGeometry(0.115, 8, 6).translate(...head)];
  for (const [side, w] of [['l', -1], ['r', 1]]) {
    const h = hands[side]; const shoulder = [x + w * 0.17, neck[1] - 0.04, neck[2]]; const elbow = [(shoulder[0] + h[0]) / 2 + w * 0.07, (shoulder[1] + h[1]) / 2 - 0.05, (shoulder[2] + h[2]) / 2]; coat.push(stick(shoulder, elbow, 0.05), stick(elbow, h, 0.045));
    const f = feet[side]; const far = Math.hypot(f[1] - y, f[2] - z); const knee = [(x + f[0]) / 2 + w * 0.05, (y + f[1]) / 2 + Math.sqrt(Math.max(0, 0.2 - (far * far) / 4)) * 0.75, (z + f[2]) / 2 - 0.08]; rest.push(stick([x + w * 0.08, y, z], knee, 0.07), stick(knee, f, 0.055));
  }
  rest.push(new THREE.BoxGeometry(0.3, 0.06, long).translate(0, Math.max(0.05, Math.min(feet.l[1], y) - 0.08), 0)); const flat = (l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g))); return { coat: flat(coat), rest: flat(rest), head };
}

// The coat in the racer's colour, without touching the figure's file: whatever hangs on the trunk and the upper arms is cloth; its pattern and folds stay, as light and dark. Face, hands and legs keep theirs
const CLOTH = /^(spine_0[1-3]|clavicle_[lr]|upperarm_[lr])$/;
export function dye(mesh, colour) {
  const g = mesh.geometry; const si = g.attributes.skinIndex; const sw = g.attributes.skinWeight; if (!si || !sw || !mesh.skeleton) return null; const on = mesh.skeleton.bones.map((b) => CLOTH.test(b.name)); const cloth = new Float32Array(si.count); let any = 0;
  for (let i = 0; i < si.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (on[si.getComponent(i, c)]) w += sw.getComponent(i, c); cloth[i] = w; any += w; } g.setAttribute('cloth', new THREE.BufferAttribute(cloth, 1)); if (!any) return null; const c = uniform(new THREE.Color(colour));
  return (base) => { const light = dot(base.rgb, vec3(0.2126, 0.7152, 0.0722)); return vec4(mix(base.rgb, c.mul(light.mul(1.3).add(0.22)), smoothstep(0.55, 0.8, attribute('cloth', 'float')).mul(0.85)), base.a); };
}

/** One's own coat in one's own colour, too; gives back what puts the old one on again */
export function dyeOwn(root, colour) { const undo = []; root.traverse((o) => { if (!o.isSkinnedMesh || !o.material?.isNodeMaterial || o.name === 'shadow_figure' || o.material.transparent) return; const f = dye(o, COLOURS[colour % COLOURS.length]); if (!f) return; const m = o.material; const c = m.clone(); c.colorNode = f(m.colorNode ? vec4(m.colorNode) : materialColor); o.material = c; undo.push(() => { o.material = m; c.dispose(); }); }); return () => { while (undo.length) undo.pop()(); }; }

export function createOthers({ scene, player, loadModel, heightmap: hm, vehicle: v, figure, tier = 'high', camera, dom = document }) {
  const look = LOOK[tier] || LOOK.high; const size = player.bodyScale; const list = new Map(); let had = new Set(); let busy = false; let closed = false;
  const names = dom.createElement('div'); names.id = 'racers'; names.setAttribute('aria-hidden', 'true'); const css = dom.createElement('style');
  css.textContent = '#racers{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:2}#racers p{position:absolute;left:0;top:0;margin:0;padding:3px 9px 3px 7px;display:flex;gap:6px;align-items:center;white-space:nowrap;font:700 14px/1.2 var(--book,serif);color:#fff;background:rgba(20,16,26,.62);border-radius:99px;will-change:transform}#racers i{width:10px;height:10px;border-radius:50%;box-shadow:0 0 0 1.5px rgba(255,255,255,.85)}#racers .away,#racers .ghost{opacity:.65}#racers .ghost i{background:none!important;border:1.5px dashed #fff;box-shadow:none}body:not(.playing) #racers,body.photo #racers,body.ended #racers{display:none}'; dom.head.append(css); dom.body.append(names);
  const ringShape = new THREE.RingGeometry(0.62, 0.78, 28).rotateX(-Math.PI / 2);
  let shape = plainRider(); const reshape = (move) => {
    if (shape.own || !move?.body) return; const b = move.body({ v: 0, yaw: 0, lean: 0, drift: 0, air: 0, on: true, x: 0, y: 0, z: 0, fallen: 0, act: '', how: 0, side: 0 }); if (![b.hips, b.feet.l, b.feet.r, b.hands.l, b.hands.r].every(Array.isArray)) return;
    shape = plainRider({ hips: b.hips, feet: b.feet, hands: b.hands, lean: b.lean ?? 0.2, long: move.size?.length ?? 1.2 }); shape.own = true; for (const p of list.values()) { p.plain.children[0].geometry = shape.coat; p.plain.children[1].geometry = shape.rest; }
  };
  const cast = (o, on) => o.traverse((m) => { if (m.isMesh) { m.castShadow = on && look.shadow; m.receiveShadow = true; } });

  const make = (o) => {
    const p = { seat: o.seat, colour: o.colour, seen: uniform(1), k: 1, own: new Map(), warm: 0, root: new THREE.Group(), tilt: new THREE.Group(), person: new THREE.Group(), pitch: 0, roll: 0, crank: 0, was: null, rig: null, ride: null, loading: false, tries: o.ghost ? 9 : 0, ghost: Boolean(o.ghost), S: { v: 0, yaw: 0, lean: 0, drift: 0, air: 0, on: true, x: 0, y: 0, z: 0, fallen: 0, act: '', how: 0, side: 0 } };
    p.root.name = `racer-${o.seat}`; p.root.add(p.tilt); p.root.visible = p.person.visible = false; scene.add(p.root, p.person);
    const colour = o.ghost ? GHOST : COLOURS[o.colour % COLOURS.length]; const skin = new THREE.MeshBasicNodeMaterial({ color: colour, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }); p.ring = new THREE.Mesh(ringShape, skin); p.ring.renderOrder = 1; p.ring.visible = false; scene.add(p.ring);
    const coat = new THREE.MeshStandardNodeMaterial({ color: colour, roughness: 0.9 }); coat.maskNode = grain.lessThan(p.seen); const dark = new THREE.MeshStandardNodeMaterial({ color: '#3A3733', roughness: 0.9 }); dark.maskNode = coat.maskNode; p.plain = new THREE.Group(); p.plain.add(new THREE.Mesh(shape.coat, coat), new THREE.Mesh(shape.rest, dark)); p.plain.scale.setScalar(size); p.plain.visible = false; p.tilt.add(p.plain);
    p.label = dom.createElement('p'); const dotted = dom.createElement('i'); dotted.style.background = colour; const b = dom.createElement('b'); b.dir = 'auto'; p.text = b; p.label.append(dotted, b); p.label.classList.toggle('ghost', p.ghost); names.append(p.label); list.set(o.seat, p); return p;
  };
  const remove = (p) => { list.delete(p.seat); p.gone = true; p.label.remove(); scene.remove(p.root, p.person, p.ring); p.ring.material.dispose(); for (const m of p.own.values()) m.dispose(); p.shade?.({ visible: false, position: p.root.position }); };

  // what one rides, built again for this racer. A bicycle: its model with the named parts; a ride of the game's own: what its maker returns
  const mount = async (p) => {
    if (v.create?.make) {
      const move = v.create.make({ scene, player, vehicle: v, tier, size, ground: (x, z) => hm.ground(x, z), load: loadModel }); move.object.scale.multiplyScalar(size); return { object: move.object, move };
    }
    if (v.kind !== 'bike') return null; const src = v.model?.isObject3D ? v.model.clone(true) : await loadModel(v.model); if (v.model?.isObject3D) src.scale.setScalar(1); const shell = new THREE.Group(); shell.rotation.y = v.modelTurn || 0; shell.scale.setScalar(size); shell.add(src);
    const parts = {}; for (const n of ['wheel_f', 'wheel_r', 'crank', 'pedal_l', 'pedal_r', 'bars', 'grip_l', 'grip_r', 'saddle']) { const o = src.getObjectByName(n); if (!o) return { object: shell }; parts[n] = o; } return { object: shell, parts, rest: Object.fromEntries(Object.entries(parts).map(([n, o]) => [n, o.quaternion.clone()])) };
  };
  const load = async (p) => {
    p.loading = busy = true; p.tries += 1;
    try {
      const [body, ride] = await Promise.all([loadModel(figure), mount(p)]); if (p.gone || closed) return; const holder = new THREE.Group(); holder.scale.setScalar(size); holder.add(body); p.person.add(holder); holder.updateMatrixWorld(true);
      p.rig = setupCharacter(body, { real: true }); p.head = p.rig.bones?.head;
      body.traverse((o) => { if (!o.isSkinnedMesh || !o.material?.isNodeMaterial || o.name === 'shadow_figure' || o.material.transparent) return; const f = dye(o, COLOURS[p.colour % COLOURS.length]); if (f) o.material.colorNode = f(o.material.colorNode ? vec4(o.material.colorNode) : materialColor); }); const skins = new Set(); body.traverse((o) => { if (o.isMesh && o.material?.isNodeMaterial && o.name !== 'shadow_figure') skins.add(o.material); }); for (const m of skins) m.maskNode = m.maskNode ? m.maskNode.and(grain.lessThan(p.seen)) : grain.lessThan(p.seen);
      body.traverse((o) => { if (o.isMesh) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.4); o.frustumCulled = true; if (!look.shadow) o.castShadow = false; } }); p.shade = footShadow(scene, hm, player.blob);
      if (ride) { cast(ride.object, true); thins(ride.object, p.seen, p.own); p.tilt.add(ride.object); p.ride = ride; reshape(ride.move); }
    } catch (err) { console.warn(`racer ${p.seat}: ${err.message}`); setTimeout(() => { p.loading = false; }, 4000); } finally { busy = false; }
  };

  const _q = new THREE.Quaternion(); const _lean = new THREE.Quaternion(); const _v = new THREE.Vector3(); const _n = new THREE.Vector3();
  // where it stands and how it is turned. The height that came over the line counts; on the ground it is laid onto the ground drawn here, unless that is not there in full yet
  const lay = (p, o, dt) => {
    const { S } = p; const g = hm.ground(o.x, o.z); const near = Number.isFinite(g) && Math.abs(o.y - g) < 1.2; const y = !o.air && near ? g : Math.max(o.y, near ? g : -Infinity); const dx = -Math.sin(o.yaw); const dz = -Math.cos(o.yaw); const a = 0.55 * size; let want = p.pitch;
    if (!o.air && near) want = Math.atan2(hm.ground(o.x + dx * a, o.z + dz * a) - hm.ground(o.x - dx * a, o.z - dz * a), 2 * a); else if (p.was && Math.abs(o.v) > 1 && dt > 0) { const d = Math.hypot(o.x - p.was.x, o.z - p.was.z); if (d > 0.02) want = Math.atan2(y - p.was.y, d) * 0.6; }
    p.pitch += (want - p.pitch) * Math.min(1, dt * (o.air ? 4 : 12)); p.was = { x: o.x, y, z: o.z }; Object.assign(S, { v: o.v, yaw: o.yaw, lean: o.lean, act: o.act, how: o.how, side: o.side || 0, x: o.x, y: near ? g : y, z: o.z, air: o.air ? Math.max(0, y - (near ? g : y)) / size : 0 });
    p.root.position.set(o.x, y, o.z); p.root.rotation.set(p.pitch, o.yaw, 0, 'YXZ'); p.tilt.rotation.z = -o.lean;
    p.ring.position.set(o.x, (near ? g : y) + 0.04, o.z); p.ring.quaternion.setFromUnitVectors(UP, near ? _n.set(-(hm.ground(o.x + 0.5, o.z) - hm.ground(o.x - 0.5, o.z)), 1, -(hm.ground(o.x, o.z + 0.5) - hm.ground(o.x, o.z - 0.5))).normalize() : _n.copy(UP));
  };
  const world = (p) => (q) => (q.isObject3D ? q.getWorldPosition(new THREE.Vector3()) : p.tilt.localToWorld(new THREE.Vector3(...q).multiplyScalar(size)));
  const pose = (p, o, dt) => {
    const { S, ride } = p; const t = performance.now() / 1000 + p.seat * 1.7; ride?.move?.show?.(S, dt);
    if (ride?.parts) { const way = v.modelTurn ? 1 : -1; p.roll += (o.v / WHEEL) * dt; if (o.v > 0.4) p.crank += (o.v / WHEEL / 2.2) * dt; const spin = (n, axis, a) => ride.parts[n].quaternion.copy(ride.rest[n]).multiply(_q.setFromAxisAngle(axis, a)); spin('wheel_f', AXLE, way * p.roll); spin('wheel_r', AXLE, way * p.roll); spin('crank', AXLE, way * p.crank); spin('pedal_l', AXLE, -way * p.crank); spin('pedal_r', AXLE, -way * p.crank); }
    p.root.updateMatrixWorld(true); p.person.position.copy(p.root.position); p.root.getWorldQuaternion(_q); p.person.quaternion.copy(_q).multiply(_lean.setFromAxisAngle(FORE, p.tilt.rotation.z)).multiply(HALF); p.person.updateMatrixWorld(true); const at = world(p); const { rig } = p;
    if (ride?.parts) { const q = ride.parts; poseCycle(rig, { saddle: at(q.saddle), pedals: { l: at(q.pedal_l), r: at(q.pedal_r) }, grips: { l: at(q.grip_l), r: at(q.grip_r) }, t, lean: v.lean ?? 0.42 }); return; }
    if (!ride?.move?.body) poseCharacter(rig, { stride: 0, phase: 0, t, idle: 0, dt, ground: (a, b) => hm.ground(a, b) }); else { const b = ride.move.body(S); poseCycle(rig, { saddle: at(b.hips), pedals: { l: at(b.feet.l), r: at(b.feet.r) }, grips: { l: at(b.hands.l), r: at(b.hands.r) }, t, lean: b.lean ?? 0.2, look: b.look ?? 0 }); }
    ride?.move?.pose?.(rig, { S, w: 1, t, dt, world: at });
  };

  return {
    /** all: everybody else, from room.others(); since: seconds since the start, null outside a race; roster: who is in the room, also those of whom there is no news yet: while one waits in the
     *  lobby their figures are fetched, and drawn once with every dot left out, so that the graphics chip has made its programs before anybody moves */
    update(dt, all, { since = null, roster = all } = {}) {
      const me = player.position; const lens = camera.position; for (const p of [...list.values()]) if (!roster.some((o) => o.seat === p.seat)) remove(p); let next = null; camera.getWorldDirection(_v);
      // whole figures go to those one sees first: whoever is behind the lens counts as further away
      for (const o of all) { o.far = Math.hypot(o.x - lens.x, o.y - lens.y, o.z - lens.z); } had = whole(all.filter((o) => !o.ghost).map((o) => ({ seat: o.seat, far: o.far * (((o.x - lens.x) * _v.x + (o.z - lens.z) * _v.z) / Math.max(o.far, 0.1) > 0.45 ? 1 : 3) })), look, had);
      for (const o of roster) if (!all.some((q) => q.seat === o.seat)) { const p = list.get(o.seat) || make(o); if (!p.rig && !p.loading && p.tries < 3) next ||= { p, far: 1e4 }; const show = p.rig && p.warm < 3; if (show) { p.warm += 1; p.seen.value = -1; p.root.position.copy(lens).addScaledVector(_v, 5); p.person.position.copy(p.root.position); p.ring.position.copy(p.root.position); p.ring.material.opacity = 0.001; } p.root.visible = p.person.visible = p.ring.visible = p.plain.visible = Boolean(show); if (p.ride) p.ride.object.visible = Boolean(show); p.label.style.display = 'none'; p.was = null; } const tags = [];
      for (const o of all) {
        const p = list.get(o.seat) || make(o); p.warm = 3; if (p.text.textContent !== o.name) { p.text.textContent = o.name; p.wide = 0; } p.label.classList.toggle('away', !o.here); lay(p, o, dt);
        const to = Math.min(o.ghost ? ghostly(me, o) : 1, clarity({ me, yaw: player.heading, lens, other: o, since })); p.k += (to - p.k) * Math.min(1, dt * 8); p.seen.value = p.k > 0.985 ? 1.01 : p.k; const full = had.has(o.seat) && Boolean(p.rig); if (!p.rig && !p.loading && p.tries < 3 && (!next || o.far < next.far)) next = { p, far: o.far };
        p.root.visible = o.far < look.plain && p.k > 0.02; p.person.visible = full && p.root.visible; p.plain.visible = !full; if (p.ride) p.ride.object.visible = full; p.ring.visible = !o.ghost && o.far < 90 && !o.air && p.root.visible; p.ring.material.opacity = 0.85 * p.k; if (full && p.root.visible) pose(p, o, dt); p.shade?.(p.person, o.yaw);
        // a hand's breadth above the head, wherever that is
        if (full && p.head) { p.head.getWorldPosition(_v); _v.y += 0.24 * size; } else p.tilt.localToWorld(_v.set(...shape.head).multiplyScalar(size)).add(_n.set(0, 0.16 * size, 0)); _v.project(camera); const on = _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.1; p.label.hidden = !on; p.label.style.display = on ? '' : 'none'; if (on) { p.wide ||= p.label.offsetWidth; tags.push({ p, x: ((_v.x + 1) / 2) * innerWidth, y: ((1 - _v.y) / 2) * innerHeight, w: p.wide, far: o.far }); }
      }
      if (next && !busy) load(next.p); stack(tags, 24); for (const n of tags) { const s = Math.min(1, Math.max(0.78, 1.1 - n.far / 160)); n.p.label.style.transform = `translate(${n.x.toFixed(1)}px,${n.up.toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(3)})`; }
    },
    /** is there nothing left to load? The room waits for it before it says ready */
    get loaded() { return [...list.values()].every((p) => (p.rig && p.warm >= 3) || (!p.rig && p.tries >= 3)); }, get list() { return [...list.values()]; },
    clear() { for (const p of [...list.values()]) remove(p); had = new Set(); }, close() { closed = true; for (const p of [...list.values()]) remove(p); names.remove(); css.remove(); },
  };
}
