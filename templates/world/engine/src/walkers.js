// Other visitors on the trail: in ones, twos and threes, like the passers-by in a cycling game. They
// walk a stretch of the real trail and back, stop to look at the view, go in single file where it is narrow and make
// room for the traveler. Nobody talks and no task needs them (those people are in npc.js). Every person is a grown-up
// with a face, build and clothes of their own (tools/blender/build_walkers.py) and is at one place only once.
//
// A landmark lists its groups in `walkers`: { groups: [{ who, at, to, ... }] }, or a function of the manifest that
// returns the groups. Distances are metres along the trail. `?alone` in the address leaves everyone out.
//   who: names of files in public/people/v1/   at, to: the stretch they walk (no `to`: they stay where they are)
//   path: [[x, z] or [x, y, z], ...]: a line of their own instead of the trail (an alley, a bridge, the far bank); `at` and `to` are then metres
//          along it, without them they walk all of it; stay: true: they stay at `at`. Give y where one can stand on two levels
//   pace: metres a second   side: metres to the right of the trail   look: [x, z] they face while standing   sit: true
//   photo: true: standing, they raise a phone now and then and take a picture of what they look at
//   oneWay: true: they only go from `at` to `to`; at the end they wait and start again while the traveler is far from both
//   stance: { arms, elbows, weight, toes }: how they hold themselves, see character.js
//   how: 'ski': they glide on skis. gear: (name, i) => ({ ski, pole, sled?, bar?, waist? }), models made by the landmark:
//          ski: faces +z, its origin on top under the ball of the foot; pole: its origin at the grip, hangs down (-y);
//          sled: faces +z, its origin on the ground at the front, where the two lines hold it; bar: metres from the waist to it
//   how: 'drive': one person on a snowmobile or the like. gear: () => ({ vehicle, saddle, rests, grips, helmet? }): the vehicle faces +z,
//          its origin on the ground under its middle; saddle [x, y, z]; rests, grips { l: [x, y, z], r: [...] } for feet and hands
// Where one sees far down a straight street the landmark says how far people are shown: walkers: () => ({ groups, far: { show, load, fade, restart } }),
// all in metres from the traveler. show: nearer than this they are in the picture (95, on phones 55); load: nearer than this their files are fetched
// (show + 25); fade: over this many metres before `show`, and for a second after being put somewhere new, they thin out grain by grain instead of
// being there or gone from one picture to the next (0: as before); restart: a oneWay party starts again when the traveler is this far from both ends (show)
import * as THREE from 'three/webgpu';
import { uniform, screenCoordinate, vec2, dot, fract } from 'three/tsl';
import { setupCharacter, poseCharacter, poseCycle, poseSki, poseShoot } from './character.js';
import { tow } from './cycling.js';
import { glide } from './gait.js';
import { phaseStep } from './gait.js';
import { footShadow } from './contact.js';
import { track } from './track.js';

const FOLDER = '../../../people/v1/';     // from the landmark's own folder
const BODY = 1.15;                        // the same scale as the traveler (player.js)
const clamp = THREE.MathUtils.clamp;
// A visitor who comes between the lens and the traveler thins out, grain by grain, instead of filling the picture: whole at
// two metres from the lens, gone at one. Looking through the traveler's own eyes they may come nearer.
const grain = fract(fract(dot(screenCoordinate.xy.floor(), vec2(0.06711056, 0.00583715))).mul(52.9829189));
const NEAR = { behind: [1.1, 2], eye: [0.45, 0.8] };
// What a visitor holds, wears or rides thins out with them: the same grain, on skins of their own, since things are shared by everybody.
const thins = (thing, seen, own) => thing.traverse((o) => {
  const m = o.material; if (!o.isMesh || !m?.isNodeMaterial) return;
  if (!own.has(m)) { const c = m.clone(); const g = grain.lessThan(seen); c.maskNode = m.maskNode ? m.maskNode.and(g) : g; own.set(m, c); }
  o.material = own.get(m);
});
const angle = (d) => Math.atan2(Math.sin(d), Math.cos(d));

export function createWalkers({ scene, loadModel, heightmap, player, route, cum, groups = [], low = false, far }) {
  const SHOW_AT = far?.show ?? (low ? 55 : 95); const LOAD_AT = far?.load ?? (far?.show ? far.show + 25 : low ? 75 : 120); const FADE = far?.fade || 0; const RESTART = far?.restart ?? SHOW_AT;
  const trail = track(route, { cum });

  const list = []; const parties = [];
  // on phones every second group stays at home
  groups.filter((g, i) => !low || i % 2 === 0).forEach((entry, gi) => {
    const line = entry.path ? track(entry.path, { ground: (x, z) => heightmap.ground(x, z) }) : trail;
    const g = entry.path ? { ...entry, at: entry.at ?? 0, to: entry.stay ? 0 : entry.to ?? line.length } : entry;
    const party = { g, line, s: g.at + (g.to ? (g.to - g.at) * ((gi * 0.37 + 0.2) % 1) : 0), dir: g.back ? -1 : 1, rest: g.to ? 0 : Infinity, speed: 0, wait: 0, people: [] };
    g.who.forEach((name, i) => {
      const root = new THREE.Group(); root.visible = false; scene.add(root);
      const p = { name, i, party, root, rig: null, tries: 0, loading: false, placed: false, lane: 0, lag: 0, dodge: 0, heading: 0, stride: 0, phase: i * 1.7 + gi, idle: Math.random() * 6, shown: 0 };
      party.people.push(p); list.push(p);
    });
    parties.push(party);
  });

  // ---- people with something under them: skis and a sledge, or a snowmobile
  const V = () => new THREE.Vector3(); const line = new THREE.CylinderGeometry(0.005, 0.005, 1, 5); line.translate(0, 0.5, 0); const rope = new THREE.MeshStandardNodeMaterial({ color: '#2a2c30', roughness: 0.9 }); const up = new THREE.Vector3(0, 1, 0);
  const equip = (p) => {
    const g = p.party.g; const k = g.gear(p.name, p.i); const e = p.gear = { k, pts: { a: { l: V(), r: V() }, b: { l: V(), r: V() }, s: V() }, sled: null }; const cast = (o) => o.traverse((m) => { if (m.isMesh) { m.castShadow = !low; m.receiveShadow = true; } });
    if (g.how === 'drive') { cast(k.vehicle); thins(k.vehicle, p.seen, p.own); p.root.add(k.vehicle); if (k.helmet && p.rig.bones.head) { thins(k.helmet, p.seen, p.own); const h = p.rig.bones.head; k.helmet.scale.multiplyScalar(1 / (h.getWorldScale(V()).x || 1)); h.add(k.helmet); } return; }
    e.ski = { l: k.ski, r: k.ski.clone() }; e.pole = { l: k.pole, r: k.pole.clone() }; for (const o of [e.ski.l, e.ski.r, e.pole.l, e.pole.r]) { cast(o); thins(o, p.seen, p.own); p.root.add(o); }
    if (k.sled) { cast(k.sled); k.sled.visible = false; scene.add(k.sled); e.sled = { root: k.sled, at: { x: 0, z: 0, yaw: 0 }, fresh: true, lines: [-1, 1].map((side) => { const m = new THREE.Mesh(line, rope); m.userData.side = side; m.visible = false; scene.add(m); return m; }) }; }
  };
  const show = (p, on) => { const e = p.gear?.sled; if (e) { e.root.visible = on; for (const m of e.lines) m.visible = on; if (!on) e.fresh = true; } };
  const world = (p, a, to) => p.root.localToWorld(to.set(...a));
  const drive = (p, now) => {
    const { k, pts } = p.gear; const r = p.root.position; const s = Math.sin(p.heading); const c = Math.cos(p.heading); const h = (d) => heightmap.ground(r.x + s * d, r.z + c * d, r.y + 0.6);
    p.root.rotation.set(-Math.atan2(h(1) - h(-1), 2), p.heading, 0, 'YXZ'); p.root.updateMatrixWorld(true);
    poseCycle(p.rig, { saddle: world(p, k.saddle, pts.s), pedals: { l: world(p, k.rests.l, pts.a.l), r: world(p, k.rests.r, pts.a.r) }, grips: { l: world(p, k.grips.l, pts.b.l), r: world(p, k.grips.r, pts.b.r) }, t: now + p.phase, lean: 0.3 });
  };
  const ski = (p, dt, speed, now) => {
    const e = p.gear; const { pts } = e; const r = p.root.position; const s = Math.sin(p.heading); const c = Math.cos(p.heading); p.glide = (p.glide ?? p.i * 2) + glide.rate(speed) * dt; const g = glide.at(p.glide, Math.min(1, speed / 0.5)); const tall = p.rig.legLen * BODY;
    const h = (x, z) => heightmap.ground(r.x + c * x + s * z, r.z - s * x + c * z, r.y + 0.6) - r.y;
    for (const [side, sgn] of [['l', 1], ['r', -1]]) {
      const q = g[side]; const o = e.ski[side]; o.position.set(sgn * 0.115, h(sgn * 0.115, q.foot) + 0.012, q.foot); o.rotation.x = -Math.atan2(h(sgn * 0.115, q.foot + 0.5) - h(sgn * 0.115, q.foot - 0.5), 1);
      const hand = [sgn * (0.3 + 0.02 * q.up), tall * 1.13 + q.hand * 0.1, 0.16 + q.hand]; const tip = [sgn * 0.36, h(sgn * 0.36, q.tip) + q.up * 0.09, q.tip];
      const pole = e.pole[side]; pole.position.set(...hand); pole.quaternion.setFromUnitVectors(up, pts.s.set(hand[0] - tip[0], hand[1] - tip[1], hand[2] - tip[2]).normalize());
      pts.a[side].set(sgn * 0.115, o.position.y + 0.02, q.foot); pts.b[side].set(...hand);
    }
    p.root.updateMatrixWorld(true); for (const side of ['l', 'r']) { p.root.localToWorld(pts.a[side]); p.root.localToWorld(pts.b[side]); }
    poseSki(p.rig, { skis: pts.a, grips: pts.b, heel: { l: g.l.heel, r: g.r.heel }, lean: e.sled ? 0.3 : 0.18, twist: g.l.hand * 0.5, t: now + p.phase });
    const d = e.sled; if (!d) return; const bar = e.k.bar || 1.9; const waist = tall * (e.k.waist || 1.06);
    if (d.fresh) { d.at.x = r.x - s * bar; d.at.z = r.z - c * bar; d.at.yaw = p.heading; d.fresh = false; }
    tow(d.at, r.x, r.z, bar); const y = heightmap.ground(d.at.x, d.at.z, r.y + 0.6); const a = Math.atan2(r.x - d.at.x, r.z - d.at.z); const f = heightmap.ground(d.at.x - Math.sin(a), d.at.z - Math.cos(a), r.y + 0.6); d.root.position.set(d.at.x, y, d.at.z); d.root.rotation.set(-Math.atan2(y - f, 1), a, 0, 'YXZ');
    for (const m of d.lines) { const x = m.userData.side; const from = pts.s.set(d.at.x + Math.cos(a) * x * 0.16, y + 0.12, d.at.z - Math.sin(a) * x * 0.16); m.position.copy(from); const to = _to.set(r.x + c * x * 0.17, r.y + waist, r.z - s * x * 0.17).sub(from); m.scale.set(1, to.length(), 1); m.quaternion.setFromUnitVectors(up, to.normalize()); }
  };
  const _to = V();
  // a phone, held level; one shape for everybody
  const phoneShape = new THREE.BoxGeometry(0.15, 0.074, 0.009); const phoneSkin = new THREE.MeshStandardNodeMaterial({ color: '#15171b', roughness: 0.35, metalness: 0.2 });
  const phone = (p) => { if (!p.phone) { p.phone = new THREE.Mesh(phoneShape, phoneSkin); thins(p.phone, p.seen, p.own); p.root.add(p.phone); } };
  let chosen = null; let shown = null;
  const shoot = (p, dt, still) => {
    if (p === shown) return;
    // up for about five seconds, down for eight, everybody at a time of their own
    const up = still && (p.idle + p.phase * 0.7 + p.i * 5) % 13 < 5 ? 1 : 0; p.snap = (p.snap || 0) + (up - (p.snap || 0)) * Math.min(1, dt * 4.5);
    if (p.snap < 0.01) { if (p.phone) p.phone.visible = false; return; }
    const at = poseShoot(p.rig, { w: p.snap * p.snap * (3 - 2 * p.snap) }); if (!at) return;
    phone(p);
    p.phone.visible = p.snap > 0.3; p.phone.position.copy(p.root.worldToLocal(at)); p.phone.rotation.x = 0.06;
  };

  let busy = false;                       // one download at a time, the nearest person first
  const load = async (p) => {
    p.loading = busy = true; p.tries += 1;
    try {
      const body = await loadModel(`${FOLDER}${p.name}.glb`);
      const holder = new THREE.Group(); holder.scale.setScalar(BODY); holder.add(body); p.root.add(holder); holder.updateMatrixWorld(true);
      p.rig = setupCharacter(body, { real: true }); p.seen = uniform(1); p.own = new Map(); const skins = new Set(); body.traverse((o) => { if (o.isMesh && o.material?.isNodeMaterial && o.name !== 'shadow_figure') skins.add(o.material); }); for (const m of skins) m.maskNode = grain.lessThan(p.seen);
      p.shade = footShadow(scene, heightmap, player.blob);
      if (p.party.g.gear) equip(p);
      p.rig.stance = p.party.g.stance;
      p.rig.heel = 0.1;                    // longer legs than the traveler's: sitting, the heels come down to the rock
      body.traverse((o) => { if (o.isMesh) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.3); o.frustumCulled = true; if (low) o.castShadow = false; } });
    } catch (err) {
      console.warn(`visitor ${p.name}: ${err.message}`);
      setTimeout(() => { p.loading = false; }, 8000);
    }
    busy = false;
  };

  const update = (dt) => {
    const now = performance.now() / 1000; const px = player.position.x; const py = player.position.y; const pz = player.position.z;
    for (const q of parties) {
      const { g } = q;
      if (q.rest > 0) { q.rest -= dt; q.speed += (0 - q.speed) * Math.min(1, dt * 4); if (q.rest <= 0) { if (!g.oneWay) q.dir = q.s > (g.at + g.to) / 2 ? -1 : 1; else { const off = (s) => { const o = q.line.at(s); return Math.hypot(px - o[0], pz - o[2]) > RESTART; }; if (off(q.s) && off(g.at)) { q.s = g.at; for (const p of q.people) { p.placed = false; p.born = 0; } } else q.rest = 4; } } } else {
        // the traveler stands in the way: wait a moment, then pass at the side
        const blocked = q.people.some((p) => p.blocked); q.wait = blocked ? q.wait + dt : Math.max(0, q.wait - dt);
        const goal = blocked && q.wait < 2.5 ? 0 : (g.pace || 1.2);
        q.speed += (goal - q.speed) * Math.min(1, dt * 3);
      }
      q.s += q.dir * q.speed * dt;
      if (q.rest <= 0 && (q.dir > 0 ? q.s >= g.to : q.s <= g.at)) { q.s = clamp(q.s, g.at, g.to); q.rest = 9 + Math.random() * 12; }
    }
    let nearest = null; let nd = LOAD_AT;
    for (const p of list) {
      const { party: q } = p; const { g } = q;
      const { at } = q.line; const [tx, tz] = q.line.run(q.s);
      const c = at(q.s); const away = Math.hypot(px - c[0], pz - c[2]);
      if (!p.rig) { if (!p.loading && p.tries < 3 && away < nd) { nd = away; nearest = p; } continue; }
      p.root.visible = away < SHOW_AT || p === shown;
      if (!p.root.visible) { p.placed = false; p.born = 0; p.shade(p.root); show(p, false); continue; }
      // side by side where the trail is wide enough, one behind the other where it is not
      const n = q.people.length; const want = (g.side || 0) + (n > 1 && !g.apart ? (p.i % 2 ? -0.48 : 0.48) : 0);
      p.lag = p.placed ? p.lag + (-q.dir - p.lag) * Math.min(1, dt * 1.6) : -q.dir;          // which way "behind" is: turns over gently at the ends
      const back = (abreast) => (g.apart ? p.i * g.apart : p.i * 0.3 + (1 - abreast) * p.i * 0.95) * p.lag;                // apart: metres between them, in single file
      const free = (l) => { const o = at(q.s + back(1)); return heightmap.walkable(o[0] - tz * l, o[2] + tx * l); };
      const lane = !g.to || free(want) ? want : free(want * 0.5) ? want * 0.5 : 0;
      p.lane = p.placed ? p.lane + (lane - p.lane) * Math.min(1, dt * 1.5) : lane;
      const o = at(q.s + back(want ? clamp(p.lane / want, 0, 1) : 1));
      let x = o[0] - tz * p.lane; let z = o[2] + tx * p.lane;
      // make room for the traveler
      const dx = px - x; const dz = pz - z; const d = Math.hypot(dx, dz); const level = Math.abs(py - o[1]) < 2;
      const side = dx * -tz + dz * tx;                                             // the traveler is on this side
      const push = level && d < 1.7 && !g.sit && g.how !== 'drive' ? (side > 0 ? -1 : 1) * 0.85 * (1 - d / 1.7) : 0;
      p.dodge += (push - p.dodge) * Math.min(1, dt * 5);
      if (Math.abs(p.dodge) > 0.01 && heightmap.walkable(x - tz * p.dodge, z + tx * p.dodge)) { x -= tz * p.dodge; z += tx * p.dodge; }
      p.blocked = level && d < (g.how === 'drive' ? 6 : 1.4) && (dx * tx + dz * tz) * q.dir > 0.35;
      const y = heightmap.ground(x, z, o[1] + 0.6);
      if (!p.placed) p.root.position.set(x, y, z);
      else p.root.position.set(x, p.root.position.y + (y - p.root.position.y) * Math.min(1, dt * 11), z);
      // walking: along the trail; standing: towards the view (or out over the drop), the two of a pair a little towards each other
      const still = q.rest > 0;
      const look = g.look ? Math.atan2(g.look[0] - x, g.look[1] - z) : Math.atan2(-tz, tx) + (n > 1 ? (p.i % 2 ? 0.5 : -0.5) : 0) * (p.lane > 0 ? 1 : -1);
      const face = still ? look : Math.atan2(tx * q.dir, tz * q.dir);
      p.heading = p.placed ? p.heading + angle(face - p.heading) * Math.min(1, dt * 3.2) : face;
      p.root.rotation.y = p.heading; p.placed = true;
      // the steps match the length of the legs, so the feet do not slide
      p.stride += (q.speed / 1.6 - p.stride) * Math.min(1, dt * 6); p.phase += dt * phaseStep(p.stride * 1.6, p.rig.legLen);
      p.idle += dt;
      // never a face right in the lens
      const cam = player.camera; if (cam) { const [gone, whole] = player.eye ? NEAR.eye : NEAR.behind; const v = cam.position; const h = clamp(v.y, p.root.position.y, p.root.position.y + 1.8);
        const k = clamp((Math.hypot(v.x - x, v.y - h, v.z - z) - gone) / (whole - gone), 0, 1); p.seen.value = k * k * (3 - 2 * k); if (k <= 0 && p !== shown) p.root.visible = false; }
      if (FADE) { p.born = Math.min(1, (p.born || 0) + dt); p.seen.value *= Math.min(p.born, clamp((SHOW_AT - away) / FADE, 0, 1)); }
      p.shade(p.root, p.heading, { sit: g.sit });
      // far away the pose runs at half the rate
      show(p, p.root.visible); if (g.how === 'drive') { drive(p, now); continue; }
      if (g.how === 'ski') { ski(p, dt, q.speed, now); continue; }
      p.skip = !p.skip; if (away > 40 && p.skip) continue;
      poseCharacter(p.rig, { stride: p.stride, phase: p.phase, t: now + p.phase * 0.1 + p.i * 3, idle: p.idle, dt, sit: g.sit ? 1 : 0, ground: (gx, gz) => heightmap.ground(gx, gz, p.root.position.y + 0.5) });
      if (g.photo) shoot(p, dt, still);
    }
    if (nearest && !busy) load(nearest);
  };
  // who is close to the traveler (nobody is walked through, player.js)
  // The first visitor to come into the picture would make it stand still (warm.js). So one is fetched while the loading picture is still up: first() → a promise, kept whatever happens;
  // sample(true): this one is drawn wherever they stand, with a phone in the hand if anybody has one; sample(false): as always
  const first = () => { let p = null; let d = Infinity; for (const q of list) { const o = q.party.line.at(q.party.s); const e = Math.hypot(player.position.x - o[0], player.position.z - o[2]); if (e < d) { d = e; p = q; } } chosen = p; return p ? load(p) : Promise.resolve(); };
  const sample = (on) => { const p = chosen; if (!p?.rig) return false; shown = on ? p : null; p.root.visible = on; if (on && groups.some((g) => g.photo)) phone(p); if (p.phone) p.phone.visible = on; return on; };
  const near = (far) => list.filter((p) => p.rig && p.root.visible && p.root.position.distanceTo(player.position) < far);
  return { near, update, list, parties, first, sample };
}
