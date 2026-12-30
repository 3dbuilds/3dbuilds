// Trees, stones and grass of a long way, block by block. tools/long/cut_long.mjs lays them out (land/things.mjs) and writes where they stand.
// All trees of the land also stand in two light meshes of plain shapes: a block that arrives takes its own out and puts the full ones there, so that no tree comes out of nothing.
import * as THREE from 'three/webgpu';
import { conifer, plainConifer, tuft } from '../country/things.js';
import { boughTree, plainUv } from '../country/boughs.js';
import { seeded } from '../materials.js';
import { makeStone } from '../stone.js';
import { plantMaterial, shapes as plantShapes } from '../country/undergrowth.js';

export const KINDS = ['tree', 'stone', 'grass', 'clump', 'flowers', 'fern', 'log', 'roots']; const LOG = 6; const SEEN = { high: 130, low: 100 }; const EACH = 6;      // numbers for one thing: kind, x, y, z, turn, size
const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const P = new THREE.Vector3(); const K = new THREE.Vector3(); const UP = new THREE.Vector3(0, 1, 0);
const put = (f, i, fat = 1) => M.compose(P.set(f[i + 1], f[i + 2], f[i + 3]), Q.setFromAxisAngle(UP, f[i + 4]), K.set(f[i + 5] * fat, f[i + 5], f[i + 5] * fat));
// a trunk lies along the slope
const E = new THREE.Euler(); const along = (f, i, high) => { const [x, z, a] = [f[i + 1], f[i + 3], f[i + 4]]; const [dx, dz] = [Math.sin(a), Math.cos(a)]; return M.compose(P.set(x, f[i + 2], z), Q.setFromEuler(E.set(-Math.atan2(high(x + dx, z + dz) - high(x - dx, z - dz), 2), a, 0, 'YXZ')), K.setScalar(f[i + 5])); };
const share = (tier) => ({ high: 0.8, mid: 0.45 }[tier] || 0.35);      // of the grass
const shapesOf = (low, seed = 8) => { const rnd = seeded(seed); const tree = conifer(rnd, low ? 7 : 14, low ? 8 : 14); return [low ? boughTree(seeded(seed + 31), 56) : tree, makeStone({ size: [1, 0.72, 0.85], seed: 13, detail: low ? 2 : 3, square: 3, breaks: 13, bite: 0.5, bed: 0.3, ledge: 0.05, wear: 0.09 }), tuft(rnd, low ? 4 : 6)]; };
const thinned = (q) => q >= 2 && q < LOG;      // grass, clumps, flowers and ferns: fewer on a weaker device
const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/** counts: per block, how many of each kind (road.json). ground: what the ground of a block weighs, twice its triangles or so. Returns weigh(k): its triangles, for openLong */
export function weighing(counts, tier, ground = 26000) { const each = shapesOf(tier === 'low').map(triangles); if (counts?.some((c) => c.length > 3)) { const p = plantShapes(tier === 'low'); each.push(...KINDS.slice(3).map((n) => triangles(p[n][0]))); } return (k) => ground + (counts?.[k] || []).reduce((s, n, q) => s + n * each[q] * (thinned(q) ? share(tier) : 1) * (q === 0 ? 1.8 : 1), 0); }      // a tree is drawn again for its shadow

/** forest: the contents of forest.bin; ranges: [[first, count] …], the trees of each block in it (road.json); counts: per block, how many of each kind. With counts one of every kind there is
 *  road: its points, to know which trees one passes; bare(x, z): nothing but trees grows here (the turning places at both ends of the road)
 *  anywhere on the way is drawn behind the loading picture (warm.js), too small to see: the first tree may stand far down the way, and its programs would be made there, while one rides */
export function thingsOf({ scene, mats, quality, forest, ranges, counts = null, high = () => 0, road = [], bare = () => false }) {
  let plants = null; const plant = (q, k) => { plants ||= { mat: plantMaterial(mats.noise), of: plantShapes(quality.low) }; const l = plants.of[KINDS[q]]; return [l[k % l.length], plants.mat]; };
  const { low } = quality; const three = [8, 21, 55].map((s) => shapesOf(low, s)); const kinds = [mats.needles, mats.boulder, mats.blades]; const trunk = new THREE.CylinderGeometry(0.008, 0.02, 0.5, 5, 1); trunk.translate(0, 0.2, 0);
  const F = new Float32Array(forest); const all = F.length / EACH; const own = Math.max(0, ...ranges.map(([first, count]) => first + count));
  // two shapes: one for the trees of the blocks and what else one passes within sight of single boughs, a still plainer one for the rest of the land
  const line = road.filter((p, i) => i % Math.max(1, Math.round(40 / (Math.hypot(road[1][0] - road[0][0], road[1][2] - road[0][2]) || 40))) === 0 || i === road.length - 1); const seen = low ? SEEN.low : SEEN.high; const close = (n) => n < own || line.some((p) => (p[0] - F[n * EACH + 1]) ** 2 + (p[2] - F[n * EACH + 3]) ** 2 < seen * seen);
  const at = [[], []]; for (let n = 0; n < all; n++) at[close(n) ? 0 : 1].push(n);      // the trees of the blocks come first in both: `ranges` holds for the first mesh
  const [far] = at.map((list, k) => { const shape = k ? plainConifer(seeded(3), low ? 2 : 3, low ? 4 : 5) : plainConifer(seeded(3), 4, 6); const m = new THREE.InstancedMesh(low ? plainUv(shape) : shape, mats.needles, list.length); m.name = k ? 'forest-far' : 'forest'; m.frustumCulled = false; m.receiveShadow = false; list.forEach((n, i) => m.setMatrixAt(i, put(F, n * EACH, 1.15))); if (list.length) scene.add(m); return m; }); const whole = far.instanceMatrix.array.slice();
  const stand = (k, on) => { const [first, count] = ranges[k]; if (!count) return; if (on) far.instanceMatrix.array.set(whole.subarray(first * 16, (first + count) * 16), first * 16); else far.instanceMatrix.array.fill(0, first * 16, (first + count) * 16); far.instanceMatrix.addUpdateRange(first * 16, count * 16); far.instanceMatrix.needsUpdate = true; };
  const pause = () => new Promise((ok) => requestAnimationFrame(ok));
  // what decides the program has to be the same for the one that is drawn ahead and for all that come later: made in one place
  const many = (q, k, n) => { const [shape, mat] = q > 2 ? plant(q, k) : [three[k % 3][q], kinds[q]]; const m = new THREE.InstancedMesh(shape, mat, n); m.name = `${KINDS[q]}-${k}`; m.castShadow = q === 0; m.receiveShadow = true; return m; };
  const trunks = (m, k) => { const t = new THREE.InstancedMesh(trunk, mats.wood, m.count); t.name = `trunk-${k}`; t.instanceMatrix.copy(m.instanceMatrix); t.receiveShadow = true; return t; };
  const samples = new THREE.Group(); samples.name = 'one-of-each'; scene.add(samples);
  for (const q of KINDS.keys()) { if (!counts?.some((c) => c[q] > 0)) continue; const m = many(q, 0, 1); m.setMatrixAt(0, M.makeScale(1e-3, 1e-3, 1e-3)); m.computeBoundingSphere(); samples.add(m); if (q === 0 && !low) { const t = trunks(m, 0); t.boundingSphere = m.boundingSphere; samples.add(t); } }
  return Object.assign(async (k, buffer) => {      // nothing laid out: buffer is empty
    const f = new Float32Array(buffer); const by = KINDS.map(() => []); for (let i = 0; i < f.length; i += EACH) if (!f[i] || !bare(f[i + 1], f[i + 3])) by[f[i]].push(i); const object = new THREE.Group(); object.name = `things-${k}`; const blocks = [];      // neighbouring blocks have other trees
    for (const [q, list] of by.entries()) {
      if (!list.length) continue; await pause(); const n = thinned(q) ? Math.ceil(list.length * share(quality.tier)) : list.length; const m = many(q, k, n);
      for (let a = 0; a < n; a++) { const i = list[a]; m.setMatrixAt(a, q === LOG ? along(f, i, high) : put(f, i)); const s = f[i + 5]; if (q === 0) blocks.push([f[i + 1], f[i + 3], 0.35, 0.35, 0]); else if (q === LOG) blocks.push([f[i + 1], f[i + 3], s * 0.2, s * 1.7, f[i + 4]]); else if (q === 1 && s > 0.5) blocks.push([f[i + 1], f[i + 3], s * 0.42, s * 0.36, f[i + 4]]); }
      m.computeBoundingSphere(); object.add(m);
      if (q === 0 && !low) { const t = trunks(m, k); t.boundingSphere = m.boundingSphere; object.add(t); }
    }
    return { object, blocks, shown: (on) => stand(k, !on), dispose() { stand(k, true); this.meshes.forEach((m) => m.dispose()); }, meshes: [...object.children] };
  }, { samples });
}
