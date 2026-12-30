// Rock where rock comes out of a slope, out of scans: a long ridge, with a hole in it if wanted; bands across a slope with broken stone under them; blocks in groups, sunk a third into the ground; stone in a cut bank;
// blocks that frame a view and never stand in it. In metres; x east, z south; bearings in degrees, 0 north, 90 east. The caller says where; which scan serves for what is said once, in kinds.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { noise3 } from '../stone.js';
import { crag } from './crag.js';
import { Near } from './scans.js';

export const pose = (x, y, z, yaw, pitch, roll, sx, sy = sx, sz = sx) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(sx, sy, sz));
export const facing = (bearing) => Math.PI - (bearing * Math.PI) / 180;      // the yaw at which a rock faces this bearing

/**
 * scans: from loadScans; mat: from scanMaterial; tier: high, mid, low; high(x, z): the FINE height of the ground (see heights.js); rnd: seeded, 0 … 1.
 * crags: from cragMaterial, for rock that has grown in one piece (crag.js); a function of the place's name if places differ.
 * kinds: { wall, cliff: large faces of rock; slab: a flat face; block, round, flat: single blocks; rubble: [small stones] } → names of scans
 */
export function stones({ scans, mat, crags = mat, tier, high, rnd, kinds }) {
  const low = tier === 'low'; const by3 = ([h, m, l]) => (low ? l : tier === 'mid' ? m : h); const rubble = (i) => kinds.rubble[i % kinds.rubble.length]; const anyRubble = () => kinds.rubble[Math.floor(rnd() * kinds.rubble.length)]; const box = (name) => scans.shape(name).userData.box;
  const many = new Map(); const put = (name, size, where, m, shadow = false) => { const k = `${name}:${size}:${where}:${shadow}`; if (!many.has(k)) many.set(k, { name, size, shadow, where, list: [] }); many.get(k).list.push(m); };
  const rocks = []; const grown = new Map(); const grow = (where, shadow, o) => { const k = `${where}:${shadow}`; if (!grown.has(k)) grown.set(k, { where, shadow, list: [] }); grown.get(k).list.push(crag({ high, rnd, ...o })); rocks.push(o); };
  /** which way the ground falls here: [x, z, how steep] */
  const down = (x, z) => { const e = 5; const gx = (high(x + e, z) - high(x - e, z)) / (2 * e); const gz = (high(x, z + e) - high(x, z - e)) / (2 * e); const l = Math.hypot(gx, gz) || 1; return [-gx / l, -gz / l, l]; };

  /**
   * line: [[x, z, height of the rock there] …] along the crest; face: the bearing its good side looks to; front: [x, z] to where its stone falls, follows from face if not given. One piece of rock with cracks, and before it a second, lower one here and there.
   * hole: { at: [x, z], up: how high its middle lies over the ground, size: half its width }. block: how wide a block between two cracks is. Returns the middle of the hole
   */
  function ridge({ line, face, front = [Math.sin((face * Math.PI) / 180), -Math.cos((face * Math.PI) / 180)], hole = null, block = Math.max(...line.map((q) => q[2])) / 8, where = 'ridge' }) {
    const S = Math.max(...line.map((q) => q[2])) / 96; const [fx, fz] = front; const crest = (t) => { const i = Math.min(line.length - 2, Math.floor(t)); const f = t - i; const [p, q] = [line[i], line[i + 1]]; return [0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * f); };
    grow(where, false, { line, face, block, deep: 17 * S, sink: 9 * S, uneven: 0.3, broken: 0.78, round: 0.9, ragged: 0.6, hole });
    // buttresses: lower rock that stands out before the face, in stretches, each of its own height and turned its own way; none before the hole
    for (let t = 0.3; t < line.length - 1.2;) { const span = 0.8 + 1.3 * rnd(); const own = []; const o = (15 + 13 * rnd()) * S; const tall = 0.24 + 0.3 * rnd(); for (let k = 0; k <= 4; k++) { const [x, z, h] = crest(Math.min(line.length - 1, t + (span * k) / 4)); own.push([x + fx * (o + 6 * S * rnd()), z + fz * (o + 6 * S * rnd()), h * tall * [0.45, 0.95, 1, 0.8, 0.35][k]]); } const free = !hole || own.every(([x, z, h]) => Math.hypot(x - o * fx - hole.at[0], z - o * fz - hole.at[1]) > hole.size + 8 * S || h < hole.up - hole.size); if (free) grow(where, false, { line: own, face: face + (rnd() - 0.5) * 30, block: block * (0.6 + 0.3 * rnd()), deep: 10 * S, sink: 6 * S, uneven: 0.4, broken: 0.7, round: 0.9, ragged: 0.5 }); t += span + (rnd() < 0.5 ? 0.15 : 0.7 * rnd()); }
    // what has come down from it: broken stone in fans on the side one looks at, and at its foot the large pieces
    const fans = by3([300, 210, 110]); for (let i = 0; i < fans; i++) { const [x0, z0] = crest(rnd() * (line.length - 1.6)); const f = (24 + rnd() ** 1.5 * 170) * S; const [x, z] = [x0 + f * fx + (rnd() - 0.5) * 18 * S, z0 + f * fz + (rnd() - 0.5) * 18 * S]; if (noise3(x / 38, z / 38, 5) + 0.3 * rnd() < 0.02) continue; const s = (1.2 + rnd() ** 3 * 6) * S * (1 - f / (300 * S)); put(rubble(i), 1, where, pose(x, high(x, z) - s * 0.2, z, rnd() * 6.3, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, s)); }
    return hole && new THREE.Vector3(hole.at[0], high(...hole.at) + hole.up, hole.at[1]);
  }

  /**
   * A band of rock across the slope round (x, z): outcrops that follow one line, broken off by grass and coming up again, thinning out at both ends, and broken stone below. It leans: at one end lower down the slope than at the other.
   * count: how many blocks; key: another number, another line; far: on a hill some hundred metres off. free(x, z, room): is there room for it?
   */
  function band({ x: cx, z: cz, long, tall, count, key, j = key, far = false, where, shadow = false, free = null, room = 0, roomUnder = 0 }) {
    const [dx, dz] = down(cx, cz); const [sx, sz] = [-dz, dx]; const face = (Math.atan2(dx, -dz) * 180) / Math.PI; const lean = (key % 2 ? 1 : -1) * (0.12 + 0.2 * rnd()); const spot = (u) => { const v = u * lean + long * 0.09 * noise3(u / (long * 0.3), key, 4); return [cx + sx * u + dx * v, cz + sz * u + dz * v]; };
    const size = (u) => (0.5 + 0.5 * noise3(u / (long * 0.17), key, 8) + 0.35) * (1 - Math.abs((2 * u) / long) ** 2.4);
    for (let u = -long / 2; u < long / 2;) { const w = long * (0.12 + 0.24 * rnd()); const own = []; for (let k = 0; k <= 5; k++) { const a = u + (w * k) / 5; const [x, z] = spot(a); own.push([x + (rnd() - 0.5) * tall * 0.3, z + (rnd() - 0.5) * tall * 0.3, Math.min(tall, w * 0.42) * Math.max(0.12, size(a)) * [0.2, 0.7, 1, 0.85, 0.6, 0.15][k]]); }
      if (own[2][2] > tall * 0.25 && (!free || own.every(([x, z]) => free(x, z, room)))) grow(where, shadow, { line: own, face: face + (rnd() - 0.5) * 36, block: Math.max(tall * 0.42, (long / count) * 0.5) * (0.7 + 0.5 * rnd()), deep: tall * (0.65 + 0.3 * rnd()), sink: tall * 0.45, uneven: 0.35, round: 0.7, broken: 0.4, facets: far ? 0.4 : 0.85, lean: 0.14, jut: 0.4 }); u += w * (0.82 + 0.75 * rnd() ** 2); }
    // thick below the band, thinner as it goes down
    const U = far ? { most: [30, 18, 9], from: 3, reach: 45, pow: 1.6, size: [0.6, 1.9, 2], thin: [1.1, 80] } : { most: [46, 32, 16], from: 0.8, reach: 20, pow: 1.8, size: [0.18, 0.9, 3], thin: [1.15, 40] }; const scree = by3(U.most);
    for (let i = 0; i < scree; i++) { const u = (rnd() - 0.5) * long; if (size(u) < 0.3) continue; const v = U.from + tall * 0.5 + rnd() ** U.pow * U.reach; const [a, b] = spot(u); const [x, z] = [a + dx * v, b + dz * v]; if (free && !free(x, z, roomUnder)) continue; const s = (U.size[0] + rnd() ** U.size[2] * U.size[1]) * (U.thin[0] - v / U.thin[1]); put(rubble(i * 3 + j), 1, where, pose(x, high(x, z) - s * 0.24, z, rnd() * 6.3, (rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6, s), shadow && s > 0.45); }
  }
  /** An outcrop where one wants it, say beside the road: line, [[x, z, height] …], and the bearing it looks to. The rest as in crag.js */
  const outcrop = ({ line, face, where, shadow = true, ...more }) => { const tall = Math.max(...line.map((q) => q[2])); grow(where, shadow, { line, face, block: tall * 0.42, deep: tall * 0.85, sink: tall * 0.5, uneven: 0.28, round: 0.65, broken: 0.45, facets: 0.9, lean: 0.14, jut: 0.3, ...more }); };

  /** One large block and what broke off it: never a single stone by itself. big: its size; count: how many, or a function that is asked before each; fine: none, the first, or all of them near by */
  function group({ x: cx, z: cz, big, count, head, where, fine = 'none', shadow = false, spread = 1.5 }) {
    const most = typeof count === 'function' ? count : () => count; for (let i = 0; i < most(); i++) { const a = rnd() * 6.3; const r = i ? big * (0.7 + rnd() * spread) : 0; const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; const s = i ? big * (0.2 + 0.35 * rnd()) : big; const name = i ? anyRubble() : head; const b = box(name); const k = (s * 1.5) / Math.max(...b); put(name, fine === 'all' || (fine === 'first' && !i) ? 0 : 1, where, pose(x, high(x, z) - b[1] * k * 0.33, z, rnd() * 6.3, (rnd() - 0.5) * 0.35, (rnd() - 0.5) * 0.35, k), shadow && s > 0.3); }
  }

  /** Blocks left and right of a view from (x, z), never in it, and only where one sees them: a slope that falls away hides what stands behind its shoulder. list: [[bearing, metres off, height, how many] …] */
  function frame({ x: ex, z: ez, eye = 1.65, list, free = null, room = 0, where }) {
    const spot = (deg, r) => [ex + Math.sin((deg * Math.PI) / 180) * r, ez - Math.cos((deg * Math.PI) / 180) * r]; const top = high(ex, ez) + eye; const shows = (deg, r) => { const [x, z] = spot(deg, r); const y = high(x, z) + 0.25; for (let t = 0.12; t < 0.96; t += 0.06) { const [a, b] = spot(deg, r * t); if (high(a, b) > top + (y - top) * t) return false; } return true; };
    const most = (deg, r) => { let q = r; while (q > 5 && !shows(deg, q)) q -= 0.5; return q; };
    for (const [deg, r, tall, n] of list) { const q = most(deg, r); for (let i = 0; i < n + (low ? 4 : 13); i++) { const big = i < n; const w = deg + (big ? ((i - n / 2) * 60 * tall) / q : ((rnd() - 0.5) * 420) / q); const [x, z] = spot(w, Math.max(4, Math.min(most(w, r), q + (rnd() - 0.6) * (big ? 2 : 7)))); if (free && !free(x, z, room)) continue; const s = big ? tall * (0.6 + 0.6 * rnd()) : 0.1 + rnd() ** 2 * 0.34; const name = big ? kinds[['round', 'block', 'flat'][i % 3]] : rubble(i); const k = big ? s / box(name)[1] : s; put(name, low || !big ? 1 : 0, where, pose(x, high(x, z) - s * (big ? 0.32 : 0.2), z, rnd() * 6.3, (rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, k * (big ? 1.4 : 1), k, k), big || s > 0.25); } }
  }

  /** Stone in the face of a cut bank, where the digger met it; closed stones, for one also looks down on them from the slope, and a scanned slab is hollow behind. from, to: metres along the way; spot(m, right) → [x, y, z]; yaw(m): the way's; foot: metres from its middle to the foot of the bank; half: to its edge; cut(m): 0 … 1, how deep it is cut */
  function bank({ from, to, spot, yaw, half, foot, cut, where }) {
    for (let m = from; m < to; m += 5 + rnd() * 13) { if (cut(m) < 0.8) continue; const n = 1 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) { const q = m + i * 1.9 + rnd(); const up = rnd() * 0.7; const s = 0.6 + rnd() * 0.95; const b = box(kinds.block); const k = s / Math.max(b[1], 0.7 * Math.max(b[0], b[2])); const o = foot + 0.45 + up * 0.7 + rnd() * 0.3 + Math.max(0, b[2] * k * 0.75 - 0.8) * 0.4; const [x, , z] = spot(q, o); const y0 = spot(q, half)[1];      // a flat broad scan is taken by its breadth, or it would hang out over the road
      put(kinds.block, 1, where(q), pose(x, y0 - 0.1 + up, z, yaw(q) - Math.PI / 2 + (rnd() - 0.5) * 0.5, -0.05, (rnd() - 0.5) * 0.4, k * 1.15, k * 1.2, k * 0.75), true); } }
  }

  /** All the stone of one place becomes one mesh; from some way off a coarser one without the small pieces takes its turn. steps(where) → [[from how many metres on, which shape, the least height of a piece] …]; an endless height: nothing any more. levels(where) → [[from how many metres on, which level of crag.js, 3: nothing] …] */
  function finish({ steps = () => (tier === 'high' ? [[80, 1, 0.55], [180, 2, 1.4]] : [[60, 1, 0.7], [200, 2, 1.6]]), levels = () => (tier === 'high' ? [[0, 0], [90, 1], [300, 2]] : tier === 'mid' ? [[0, 0], [60, 1], [200, 2]] : [[0, 1], [70, 2]]) } = {}) {
    const all = new THREE.Group(); all.name = 'rocks'; const places = new Map(); for (const { name, size, shadow, where, list } of many.values()) { const k = `${where}:${shadow}`; if (!places.has(k)) places.set(k, { where, shadow, parts: [] }); places.get(k).parts.push({ name, size, list }); }
    const join = (parts, coarse, least = 0.55) => { const out = []; for (const { name, size, list } of parts) for (const m of list) { if (coarse && m.getMaxScaleOnAxis() * box(name)[1] < least) continue; const g = scans.shape(name, coarse || size).clone(); g.userData = {}; out.push(g.applyMatrix4(m)); } return out.length ? mergeGeometries(out) : null; };
    for (const [k, { where, shadow, parts }] of places) { const g = join(parts, 0); g.computeBoundingSphere(); const c = g.boundingSphere.center.clone(); const mesh = (q, cast) => { q.translate(-c.x, -c.y, -c.z); q.computeBoundingSphere(); const m = new THREE.Mesh(q, mat); m.name = `rock-${k}`; m.castShadow = cast && !low; m.receiveShadow = true; return m; }; const l = new Near(); l.position.copy(c); l.addLevel(mesh(g, shadow), 0); for (const [d, shape, least] of steps(where)) { const f = join(parts, shape, least); l.addLevel(f ? mesh(f, false) : new THREE.Object3D(), d); } all.add(l); }
    for (const [k, { where, shadow, list }] of grown) { const m = typeof crags === 'function' ? crags(where) : crags; const l = new Near(); let c; const mesh = (level) => { const g = mergeGeometries(list.map((f) => f(level))); if (!c) { g.computeBoundingSphere(); c = g.boundingSphere.center.clone(); l.position.copy(c); } g.translate(-c.x, -c.y, -c.z); g.computeBoundingSphere(); const q = new THREE.Mesh(g, m); q.name = `rock-crag-${k}`; q.castShadow = shadow; q.receiveShadow = true; return q; };
      const plan = levels(where); plan.forEach(([d, level]) => l.addLevel(level > 2 ? new THREE.Object3D() : mesh(level), d)); all.add(l); }
    return all;
  }
  return { ridge, band, outcrop, group, frame, bank, finish, down, pieces: () => [...many.values()], rocks: () => rocks };      // rocks: what was given to crag.js for each, for whoever has to count them or keep a wheel off
}
