// What grows and lies on the ground near a path: clumps of grass, flowers, ferns, fallen trunks and the roots of trees. Made here from triangles, no pictures, no files.
//   const plants = strew({ box: [x0, z0, x1, z1], per100: { clump: 14, flowers: 3, fern: 4, log: 0.05 }, seed: 7, grows: (x, z, kind) => 0 … 1 })
//   undergrowth({ scene, quality, noise: mats.noise, high: (x, z) => metres, plants })
// per100: how many on 100 square metres; grows: how well a kind does at a place, 0 is not at all (on the path, in the water, above the tree line).
// A list of one's own does as well: plants = [{ kind, x, z, size, turn }]. size 1 is as in nature: a clump 0.5 metres high, a fern 0.7, a flower 0.35, a trunk 3.4 long; roots suit a tree 10 high.
// Everything in a square of 20 metres is one draw call, and is left out further off than one can tell it from the ground.
import * as THREE from 'three/webgpu';
import { attribute, cameraViewMatrix, float, mix, normalLocal, positionLocal, positionWorld, sin, smoothstep, step, texture, time, vec2, vec3 } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { matt } from '../matt.js';
import { seeded } from '../materials.js';

export const PLANTS = ['clump', 'flowers', 'fern', 'log', 'roots'];
const SQUARE = 20; const TAU = Math.PI * 2; const rgb = (c) => new THREE.Color(c).toArray(); const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const GREEN = { foot: rgb('#2C3318'), blade: rgb('#66702F'), straw: rgb('#A79A5A'), leaf: rgb('#4C6128'), fern: rgb('#3C5426'), young: rgb('#67793A'), dry: rgb('#8A6A38') }; const BARK = { dark: rgb('#3B3128'), light: rgb('#7C6E5C'), moss: rgb('#55682F'), wood: rgb('#A88C62') };
const PETALS = ['#E9E4D2', '#D8B23A', '#9A7FC0', '#D9798F'].map(rgb);

const sheet = () => {
  const p = []; const c = []; const n = []; const s = []; const b = []; const idx = [];
  return { add(at, col, nor, sway = 0, bark = [0, 0]) { p.push(...at); c.push(...col); n.push(...nor); s.push(sway); b.push(...bark); return p.length / 3 - 1; }, tri(...k) { idx.push(...k); }, at: (i) => p.slice(i * 3, i * 3 + 3),
    done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('tint', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('sway', new THREE.Float32BufferAttribute(s, 1)); g.setAttribute('bark', new THREE.Float32BufferAttribute(b, 2)); g.setIndex(idx); return g; } };
};
// a leaf or blade: a strip that rises and bends over. from: its foot; to: the way it leans; long, wide: metres; rise: how steeply it starts; droop: how far it bends over
const strip = (g, { from, to, long, wide, rise, droop, parts, colours, sway }) => {
  const [cx, cz] = [Math.cos(to), Math.sin(to)]; let [x, y, z] = from; let last = null;
  for (let i = 0; i <= parts; i++) {
    const t = i / parts; const w = wide * (i === parts ? 0 : Math.sin(Math.PI * (0.28 + 0.62 * t))); const col = blend(blend(colours[0], colours[1], Math.min(1, t * 2)), colours[2], Math.max(0, t * 2 - 1)); const nor = [cx * -0.25, 0.94, cz * -0.25]; const bend = sway * t * t;
    const row = w ? [-1, 1].map((q) => g.add([x - cz * w * q, y, z + cx * w * q], col, nor, bend)) : [g.add([x, y, z], col, nor, bend)];
    if (last) { if (row.length === 2) { g.tri(last[0], last[1], row[0]); g.tri(last[1], row[1], row[0]); } else g.tri(last[0], last[1], row[0]); } last = row; const a = rise - droop * t; x += (cx * Math.cos(a) * long) / parts; z += (cz * Math.cos(a) * long) / parts; y += (Math.sin(a) * long) / parts;
  }
};
const clump = (rnd, low) => {
  const g = sheet(); const dry = rnd() * 0.5; for (let i = 0, n = low ? 9 : 24; i < n; i++) { const a = rnd() * TAU; const r = 0.19 * Math.sqrt(rnd()); const old = rnd() < dry; strip(g, { from: [Math.cos(a) * r, -0.03, Math.sin(a) * r], to: a + (rnd() - 0.5) * 0.9, long: 0.34 + rnd() * 0.36, wide: (low ? 0.013 : 0.008) + rnd() * 0.005, rise: 1.5 - rnd() * 0.35, droop: 0.5 + rnd() * 1.2, parts: low ? 2 : 3, colours: [GREEN.foot, old ? GREEN.straw : GREEN.blade, old ? GREEN.straw : blend(GREEN.blade, GREEN.straw, rnd() * 0.7)], sway: 0.05 }); } return g.done();
};
const flowers = (rnd, low, petal) => {
  const g = sheet(); for (let i = 0, n = low ? 3 : 6; i < n; i++) {
    const a = rnd() * TAU; const r = 0.2 * Math.sqrt(rnd()); const [x, z] = [Math.cos(a) * r, Math.sin(a) * r]; const h = 0.2 + rnd() * 0.18; const lean = rnd() * TAU; const [tx, tz] = [x + Math.cos(lean) * 0.05, z + Math.sin(lean) * 0.05];
    const foot = [0, 1, 2].map((k) => g.add([x + Math.cos((k * TAU) / 3) * 0.004, -0.02, z + Math.sin((k * TAU) / 3) * 0.004], GREEN.foot, [0, 1, 0])); const top = g.add([tx, h, tz], GREEN.leaf, [0, 1, 0], 0.03); foot.forEach((v, k) => g.tri(v, foot[(k + 1) % 3], top));
    for (let k = 0; k < (low ? 2 : 4); k++) strip(g, { from: [x, 0, z], to: rnd() * TAU, long: 0.09 + rnd() * 0.07, wide: 0.014, rise: 0.9, droop: 1, parts: 2, colours: [GREEN.foot, GREEN.leaf, GREEN.young], sway: 0.01 });
    const eye = g.add([tx, h + 0.004, tz], rgb('#B98A22'), [0, 1, 0], 0.03); const wide = 0.016 + rnd() * 0.01; const count = 5; const turn = rnd() * TAU; for (let k = 0; k < count; k++) { const b = turn + (k / count) * TAU; const e = [-0.5, 0.5].map((q) => g.add([tx + Math.cos(b + q) * wide, h + 0.008, tz + Math.sin(b + q) * wide], blend(petal, [1, 1, 1], rnd() * 0.15), [0, 1, 0], 0.03)); g.tri(eye, e[1], e[0]); }
  } return g.done();
};
const fern = (rnd, low) => {
  const g = sheet(); const n = low ? 5 : 8; const off = rnd() * TAU; const brown = rnd() < 0.25;
  for (let i = 0; i < n; i++) {
    const to = off + (i / n) * TAU + (rnd() - 0.5) * 0.5; const long = 0.55 + rnd() * 0.35; const [cx, cz] = [Math.cos(to), Math.sin(to)]; const pairs = low ? 5 : 9; const old = brown && rnd() < 0.6; let x = 0; let y = 0; let z = 0; let before = null;
    for (let k = 0; k <= pairs; k++) {
      const t = k / pairs; const a = 1.25 - 1.55 * t; const col = old ? blend(GREEN.dry, GREEN.straw, t * 0.5) : blend(GREEN.fern, GREEN.young, t * 0.8); const w = k ? 0.17 * long * Math.sin(Math.PI * (0.16 + 0.84 * t)) * 1.9 : 0; const nor = [cx * 0.3, 0.9, cz * 0.3]; const rib = g.add([x, y, z], blend(col, GREEN.foot, 0.35), nor, 0.03 * t * t);
      // two leaflets at every joint, pointing on towards the tip and hanging a little
      if (before !== null && k < pairs) for (const q of [-1, 1]) { const tip = g.add([x - cz * w * q + cx * w * 0.55, y - w * 0.3, z + cx * w * q + cz * w * 0.55], col, nor, 0.03 * t * t); if (q > 0) g.tri(before, tip, rib); else g.tri(before, rib, tip); }
      before = rib; const l = long / pairs; x += cx * Math.cos(a) * l; z += cz * Math.cos(a) * l; y += Math.sin(a) * l;
    }
  } return g.done();
};
// a round thing along a line of points [x, y, z, radius]; moss on what looks up. bark: [round it, along it], from 1 on, for its furrows; 0 on leaves
const limb = (g, line, sides, rnd, moss, end = null) => {
  let gone = 1; const rows = line.map(([x, y, z, r], i) => { if (i) gone += Math.hypot(x - line[i - 1][0], y - line[i - 1][1], z - line[i - 1][2]); const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]]; const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const u = new THREE.Vector3(0, 1, 0).cross(d); if (u.lengthSq() < 1e-3) u.set(1, 0, 0); u.normalize(); const v = d.clone().cross(u);
    return Array.from({ length: sides }, (_, s) => { const t = (s / sides) * TAU; const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(v, Math.sin(t)); const k = r * (0.88 + rnd() * 0.22); return g.add([x + n.x * k, y + n.y * k, z + n.z * k], blend(blend(BARK.dark, BARK.light, rnd() * 0.8), BARK.moss, Math.max(0, n.y - 0.35) * moss * (0.4 + rnd())), n.toArray(), 0, [1 + Math.min(s, sides - s) / sides, gone]); }); });
  for (let i = 1; i < rows.length; i++) for (let s = 0; s < sides; s++) { const t = (s + 1) % sides; g.tri(rows[i - 1][s], rows[i - 1][t], rows[i][s]); g.tri(rows[i - 1][t], rows[i][t], rows[i][s]); }
  // cut ends: points of their own, looking outwards
  if (end) for (const [i, next] of [[0, 1], [rows.length - 1, rows.length - 2]]) { const [a, b] = [line[i], line[next]]; const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); const n = [0, 1, 2].map((q) => (a[q] - b[q]) / l); const mid = g.add(a.slice(0, 3), blend(end, BARK.dark, 0.3), n); const rim = rows[i].map((v) => g.add(g.at(v), blend(end, BARK.dark, rnd() * 0.5), n)); rim.forEach((v, s) => { const w = rim[(s + 1) % sides]; if (i) g.tri(mid, v, w); else g.tri(mid, w, v); }); }
};
const log = (rnd, low) => {
  const g = sheet(); const r = 0.17 + rnd() * 0.05; const n = low ? 4 : 7; const bow = (rnd() - 0.5) * 0.25; limb(g, Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [bow * Math.sin(t * Math.PI), r * (0.72 - 0.1 * t), (t - 0.5) * 3.4, r * (1 - 0.28 * t)]; }), low ? 6 : 10, rnd, 1.3, BARK.wood);
  for (let k = 0; k < (low ? 1 : 3); k++) { const z = -0.8 + k * 0.9 + rnd() * 0.3; const a = rnd() < 0.5 ? -1 : 1; limb(g, [[0, r * 0.8, z, 0.05], [a * 0.22, r * 1.3, z + 0.1, 0.035], [a * (0.36 + rnd() * 0.2), r * (1.5 + rnd()), z + 0.18, 0.012]], low ? 3 : 5, rnd, 0.3); } return g.done();
};
const roots = (rnd, low) => {
  const g = sheet(); const n = low ? 4 : 7; const off = rnd() * TAU; for (let i = 0; i < n; i++) { let a = off + (i / n) * TAU + (rnd() - 0.5) * 0.5; const long = 0.7 + rnd() * 0.8; const parts = low ? 3 : 5; const line = []; let [x, z] = [Math.cos(a) * 0.08, Math.sin(a) * 0.08]; for (let k = 0; k <= parts; k++) { const t = k / parts; line.push([x, 0.16 * (1 - t) ** 2.6 + 0.02 - 0.08 * t + (k && k < parts ? (rnd() - 0.5) * 0.03 : 0), z, 0.055 * (1 - t) ** 0.7 + 0.008]); a += (rnd() - 0.5) * 1.3; x += (Math.cos(a) * long) / parts; z += (Math.sin(a) * long) / parts; } limb(g, line, low ? 4 : 6, rnd, 0.8); } return g.done();
};

/** The shapes, three of each kind (flowers: one of each colour): { clump: [geometry …], … }. Also what tools/long and engine/src/long use */
export function shapes(low = false, seed = 5) { const rnd = seeded(seed); const three = (f) => [0, 1, 2].map(() => f(rnd, low)); return { clump: three(clump), flowers: PETALS.map((c) => flowers(rnd, low, c)), fern: three(fern), log: three(log), roots: three(roots) }; }

/** One material for all of them: the colour is in the points, leaves move in the wind and do not shine */
export function plantMaterial(noise) {
  const m = matt(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95, side: THREE.DoubleSide })); const own = texture(noise, positionWorld.xz.mul(1 / 23)).r; const c = attribute('tint', 'vec3'); // bark is furrowed along the wood, darker in the furrows, with moss in patches
  const b = attribute('bark', 'vec2'); const furrow = texture(noise, vec2(b.x.mul(2.2), b.y.mul(0.16))).g; const patch = texture(noise, b.mul(vec2(0.4, 0.31))).r; const wood = smoothstep(0.32, 0.68, furrow).mul(0.95).add(0.4).mul(patch.mul(0.7).add(0.65));
  m.colorNode = c.mul(own.mul(0.5).add(0.75)).mul(mix(float(1), wood, step(0.5, b.x))); m.emissiveNode = c.mul(0.05); m.normalNode = cameraViewMatrix.transformDirection(normalLocal);
  const wind = sin(time.mul(1.3).add(positionWorld.x.mul(0.35)).add(positionWorld.z.mul(0.22))).mul(0.7).add(sin(time.mul(2.9).add(positionWorld.x.mul(1.1))).mul(0.3)); m.positionNode = positionLocal.add(vec3(1, 0, 0.5).mul(wind.mul(attribute('sway', 'float')))); return m;
}

/** Lays them out: thick in some places, thin in others, as they grow. See the top of this file */
export function strew({ box: [x0, z0, x1, z1], per100, seed = 1, grows = () => 1 }) {
  for (const k of Object.keys(per100)) if (!PLANTS.includes(k)) throw new Error(`undergrowth: there is no "${k}". There are: ${PLANTS.join(', ')}`);
  const rnd = seeded(seed); const out = []; const area = ((x1 - x0) * (z1 - z0)) / 100;
  for (const [n, [kind, much]] of Object.entries(per100).entries()) { const [a, b] = [rnd() * 9, rnd() * 9]; const together = (x, z) => 0.5 + 0.5 * Math.sin(x * 0.29 + a + 1.7 * Math.sin(z * 0.21 + n)) * Math.cos(z * 0.33 + b); for (let i = Math.round(area * much * 2); i > 0; i--) { const x = x0 + rnd() * (x1 - x0); const z = z0 + rnd() * (z1 - z0); const luck = rnd(); const size = 0.7 + rnd() * 0.6; const turn = rnd() * TAU; if (luck < together(x, z) * grows(x, z, kind)) out.push({ kind, x, z, size, turn }); } }
  return out;
}

/** Puts them into the scene. see: metres one sees them from. Returns { object, plants, triangles } */
export function undergrowth({ scene, quality, noise, mat = plantMaterial(noise), high, plants, seed = 5, see = quality.low ? 38 : 65 }) {
  const all = shapes(quality.low, seed); const rnd = seeded(seed + 1); const object = new THREE.Group(); object.name = 'undergrowth'; const by = new Map(); let triangles = 0; const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler();
  for (const p of plants) { if (!all[p.kind]) throw new Error(`undergrowth: there is no "${p.kind}". There are: ${PLANTS.join(', ')}`); const k = `${Math.floor(p.x / SQUARE)},${Math.floor(p.z / SQUARE)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(p); }
  for (const [k, list] of by) {
    const [i, j] = k.split(',').map(Number); const [cx, cz] = [(i + 0.5) * SQUARE, (j + 0.5) * SQUARE]; const cy = high(cx, cz);
    const parts = list.map(({ kind, x, z, size = 1, turn = rnd() * TAU }) => { const g = all[kind][Math.floor(rnd() * all[kind].length)].clone(); const lies = kind === 'log'; const [dx, dz] = [Math.sin(turn), Math.cos(turn)]; const tip = lies ? -Math.atan2(high(x + dx, z + dz) - high(x - dx, z - dz), 2) : 0; return g.applyMatrix4(M.compose(new THREE.Vector3(x - cx, high(x, z) - cy, z - cz), Q.setFromEuler(E.set(tip, turn, 0, 'YXZ')), new THREE.Vector3(size, size, size))); });
    const g = mergeGeometries(parts); parts.forEach((q) => q.dispose()); triangles += g.index.count / 3; const m = new THREE.Mesh(g, mat); m.name = 'undergrowth'; m.receiveShadow = true; const lod = new THREE.LOD(); lod.position.set(cx, cy, cz); lod.addLevel(m, 0); lod.addLevel(new THREE.Object3D(), see); object.add(lod);
  }
  scene.add(object); return { object, plants: plants.length, triangles };
}
