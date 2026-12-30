// What stands in the open country (land.js): the ground as far as one sees, the road, trees, stones, grass, posts, the gates to pass and the rail at the end.
import * as THREE from 'three/webgpu';
import { underWater } from './lake.js';
import { strew, undergrowth } from './undergrowth.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeStone } from '../stone.js';
import { seeded } from '../materials.js';
import { boughTree } from './boughs.js';
import { ground, sample } from './land.js';

const mesh = (pos, more, idx, material, name) => {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const [k, [a, n]] of Object.entries(more)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx);
  const m = new THREE.Mesh(g, material); m.name = name; m.receiveShadow = true; return m;
};
// the slope of the ground itself, so that the road and the meadow beside it take the light alike
const upright = (land, x, z, e = 2) => { const a = ground(land, x - e, z) - ground(land, x + e, z); const b = ground(land, x, z - e) - ground(land, x, z + e); const l = Math.hypot(a, 2 * e, b); return [a / l, (2 * e) / l, b / l]; };

// the ground in one piece: squares of 8 metres, wider and wider apart out to the horizon; near the road each is cut into 16, on the very points one walks on.
//   way: metres from the middle of the road, left of it below 0; wide: the same without a side (that alone is of use far from the road); run: metres along the road
const BIG = 8; const PART = 4;
export function groundMesh(land, material, grow) {
  const lines = []; for (let v = -380; v <= 380; v += BIG) lines.push(v); { let v = 380; let s = BIG; while (v < 3600) { s *= grow; v += s; lines.push(v); lines.unshift(-v); } }
  const near = { meta: land.meta, height: land.near }; const inside = (x, z) => Math.abs(x) <= 380 && Math.abs(z) <= 380; const n = lines.length; const R = land.road; const last = R.length - 1;
  // the nearest stretch of road is looked for among those in the same part of the land
  const parts = new Map(); const key = (x, z) => `${Math.round(x / 40)},${Math.round(z / 40)}`; R.forEach((p, i) => { if (i === last) return; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const k = key(p[0] + a * 40, p[2] + b * 40); if (!parts.has(k)) parts.set(k, []); parts.get(k).push(i); } });
  const along = (x, z) => {
    let best = 1e9; let out = [60, 60, -99];
    for (const i of parts.get(key(x, z)) || []) { const [ax, , az] = R[i]; const [bx, , bz] = R[i + 1]; const ux = bx - ax; const uz = bz - az; const l = Math.hypot(ux, uz); const f = ((x - ax) * ux + (z - az) * uz) / (l * l); const t = Math.min(1, Math.max(0, f)); const d = Math.hypot(x - ax - ux * t, z - az - uz * t);
      if (d < best) { best = d; const past = (i === 0 && f < 0) || (i === last - 1 && f > 1); const side = (ux * (z - az) - uz * (x - ax)) / l; out = [past ? side : Math.sign(side) * d, d, (i + (past ? f : t)) * l]; } }
    return out;
  };
  const pos = []; const nor = []; const way = []; const wide = []; const run = []; const idx = []; const known = new Map();
  const add = (y, x, z, v, w) => { pos.push(x, y, z); nor.push(...v); way.push(w[0]); wide.push(w[1]); run.push(w[2]); return way.length - 1; };
  const point = (x, z) => { const k = `${x},${z}`; if (!known.has(k)) known.set(k, add(ground(land, x, z), x, z, upright(land, x, z), inside(x, z) ? along(x, z) : [60, 60, -99])); return known.get(k); };
  const fine = (i, j) => { const [x, z] = [lines[i], lines[j]]; if (i < 0 || j < 0 || i > n - 2 || j > n - 2 || !inside(x, z) || !inside(x + BIG, z + BIG)) return false; return sample(near, x + BIG / 2, z + BIG / 2) < land.half + 11; };
  // on the seam between cut and whole squares a point lies on the straight edge of the whole one, or there would be a crack
  const between = (x0, z0, x1, z1, t) => { const k = `${x0},${z0},${x1},${z1},${t}`; if (!known.has(k)) { const [a, b] = [point(x0, z0), point(x1, z1)]; const mix = (l, w) => Array.from({ length: w }, (_, q) => l[a * w + q] * (1 - t) + l[b * w + q] * t); const p = mix(pos, 3); known.set(k, add(p[1], p[0], p[2], mix(nor, 3), [mix(way, 1)[0], mix(wide, 1)[0], mix(run, 1)[0]])); } return known.get(k); };
  for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
    const [x0, x1, z0, z1] = [lines[i], lines[i + 1], lines[j], lines[j + 1]]; const cut = fine(i, j) ? PART : 1;
    const at = (a, b) => { const x = x0 + ((x1 - x0) * a) / cut; const z = z0 + ((z1 - z0) * b) / cut; if (cut > 1) { if (a % cut && b % cut === 0 && !fine(i, b ? j + 1 : j - 1)) return between(x0, z, x1, z, a / cut); if (b % cut && a % cut === 0 && !fine(a ? i + 1 : i - 1, j)) return between(x, z0, x, z1, b / cut); } return point(x, z); };
    if (cut === 1) {      // a whole square beside a cut one takes that one's points along the shared edge: a corner that ends in the middle of an edge lets single points of the sky through
      const edge = (cutBeside, x, z, X, Z, back) => { if (!cutBeside) return []; const list = Array.from({ length: PART - 1 }, (_, q) => between(x, z, X, Z, (q + 1) / PART)); return back ? list.reverse() : list; };
      const rim = [point(x0, z0), ...edge(fine(i - 1, j), x0, z0, x0, z1), point(x0, z1), ...edge(fine(i, j + 1), x0, z1, x1, z1), point(x1, z1), ...edge(fine(i + 1, j), x1, z0, x1, z1, true), point(x1, z0), ...edge(fine(i, j - 1), x0, z0, x1, z0, true)];
      if (rim.length > 4) { const c = point((x0 + x1) / 2, (z0 + z1) / 2); rim.forEach((p, k) => idx.push(c, p, rim[(k + 1) % rim.length])); continue; }
    }
    for (let b = 0; b < cut; b++) for (let a = 0; a < cut; a++) { const [p, q, r, s] = [at(a, b), at(a + 1, b), at(a, b + 1), at(a + 1, b + 1)]; idx.push(p, r, q, q, r, s); }
  }
  const m = mesh(pos, { normal: [nor, 3], way: [way, 1], wide: [wide, 1], run: [run, 1] }, idx, material, 'ground'); m.frustumCulled = false; return m;
}

// a conifer: a trunk and rings of hanging boughs, each ring narrower. green: towards the tip of a bough, blue: higher up
export function conifer(rnd, rings, sides) {
  const pos = []; const col = []; const nor = []; const idx = []; const tall = 1; const lean = (rnd() - 0.5) * 0.03;
  for (let r = 0; r < rings; r++) {
    const t = r / rings; const y = 0.13 + 0.87 * t ** 0.92; const wide = (0.21 * (1 - t) ** 0.85 + 0.018) * (0.88 + rnd() * 0.24); const drop = (1.1 / rings) * (0.8 + 0.9 * (1 - t)); const turn = rnd() * 6.283; const top = pos.length / 3;
    pos.push(lean * y, Math.min(tall, y + 0.1), 0); col.push(1, 0.1, 0.45 + 0.55 * t); nor.push(0, 1, 0);
    for (let s = 0; s < sides; s++) { const a = turn + (s / sides) * 6.283; const out = s % 2 ? 1 : 0.5; const w = wide * out * (0.8 + rnd() * 0.4); const x = Math.cos(a) * w; const z = Math.sin(a) * w; pos.push(x + lean * y, y - drop * (out - 0.35) + (rnd() - 0.5) * 0.02, z); col.push(1, s % 2 ? 1 : 0.05, 0.35 + 0.65 * t); const l = Math.hypot(x, 0.6 * wide, z) || 1; nor.push(x / l, (0.6 * wide) / l, z / l); idx.push(top, top + 1 + ((s + 1) % sides), top + 1 + s); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// the same tree from further off, with far fewer triangles: every ring reaches up past the lower edge of the next one, so that it stays one tree without gaps from any side.
// Every second point is drawn in, as the boughs of a full tree are; with an odd number of sides, or fewer than six, all are equally wide: a plain cone
export function plainConifer(rnd, rings, sides) {
  const pos = []; const col = []; const nor = []; const idx = []; const ragged = sides >= 6 && sides % 2 === 0; const each = 0.93 / rings;
  for (let r = 0; r < rings; r++) {
    const t = r / rings; const foot = 0.06 + each * r; const wide = (0.2 * (1 - t) ** 0.85 + 0.02) * (0.94 + rnd() * 0.12); const turn = rnd() * 6.283; const top = pos.length / 3; const peak = r === rings - 1 ? 1 : Math.min(1, foot + each * 2);
    pos.push(0, peak, 0); col.push(1, 0.1, 0.45 + 0.55 * t); nor.push(0, 1, 0);
    for (let s = 0; s < sides; s++) { const a = turn + (s / sides) * 6.283; const out = ragged && s % 2 ? 0.62 : 1; const x = Math.cos(a) * wide * out; const z = Math.sin(a) * wide * out; pos.push(x, foot + (1 - out) * each * 0.8, z); col.push(1, out === 1 ? 0.8 : 0.05, 0.35 + 0.65 * t); const l = Math.hypot(x, 0.6 * wide, z); nor.push(x / l, (0.6 * wide) / l, z / l); idx.push(top, top + 1 + ((s + 1) % sides), top + 1 + s); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
export function tuft(rnd, blades) {
  const pos = []; const col = []; const nor = []; const idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283; const r = 0.16 * Math.sqrt(rnd()); const x = Math.cos(a) * r; const z = Math.sin(a) * r; const h = 0.22 + rnd() * 0.3; const lean = 0.05 + rnd() * 0.22; const to = a + (rnd() - 0.5) * 1.6; const w = 0.008 + rnd() * 0.008; const own = rnd(); const side = to + 1.571; const k = pos.length / 3;
    for (const [t, wide] of [[0, 1], [0.55, 0.8], [1, 0]]) for (const s of wide ? [-1, 1] : [0]) { const out = lean * t * t; pos.push(x + Math.cos(to) * out + Math.cos(side) * w * wide * s, h * t * (1 - 0.15 * t), z + Math.sin(to) * out + Math.sin(side) * w * wide * s); col.push(1, t, own); nor.push(0, 1, 0); }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

/** level: that part of change.json. posts: metres between the posts beside the road, 0: none. Returns { gates: [[x, y, z], …] } */
// several boxes or poles of one material as one mesh
const joinedIn = (scene) => (list, mat, name) => { const m = new THREE.Mesh(mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g))), mat); m.name = name; m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const placed = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => geo.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));

/** The gates of a road: two poles and a strip of cloth over it. land: at(m), yaw(m), half, gates; high(x, z, m): the ground. Returns their places, none for a road without gates */
export function gatesOver({ scene, land, mats, high, heightmap }) {
  if (!land.gates.length) return [];
  const joined = joinedIn(scene);
  const poles = []; const cloths = [];
  const gates = land.gates.map((m) => {
    const p = land.at(m); const yaw = land.yaw(m); const wide = (land.piste ? p[3] : land.half) + 1.5; const [l, r] = land.piste ? [p[4], p[5]] : [p[1], p[1]];      // on a piste each pole stands on its own ground
    for (const s of [-1, 1]) { const x = p[0] + Math.cos(yaw) * wide * s; const z = p[2] - Math.sin(yaw) * wide * s; poles.push(placed(new THREE.CylinderGeometry(0.06, 0.075, 5.3, 10), x, (land.piste ? (s < 0 ? l : r) : high(x, z, m)) + 2.45, z)); heightmap?.block(x, z, 0.12, 0.12, yaw); }
    const strip = new THREE.PlaneGeometry(wide * 2, 0.72, 24, 2); const q = strip.attributes.position; for (let i = 0; i < q.count; i++) { const t = q.getX(i) / wide; q.setY(i, q.getY(i) - 0.22 * (1 - t * t)); q.setZ(i, 0.07 * Math.sin(t * 7) * (1 - t * t)); if (land.piste) q.setY(i, q.getY(i) + (l + r) / 2 - p[1] + ((r - l) / 2) * t); }
    strip.computeVertexNormals(); cloths.push(placed(strip, p[0], p[1] + 4.55, p[2], 0, yaw)); return p;
  });
  joined(poles, mats.wood, 'gate-poles'); joined(cloths, mats.cloth, 'gate-cloths');
  return gates;
}

export function build({ scene, heightmap, mats, colliders, extra }, land, level, { posts = 40, treesBelow = Infinity, grassBelow = Infinity, water = null, plants = null, detail = {} } = {}) {
  const { quality } = extra; const low = quality.low; const fine = { needle: low ? 24 : 46, stones: low ? 3 : 5, ...detail[quality.tier] }; const rnd = seeded(level.seed); const near = (x, z) => sample({ meta: land.meta, height: land.near }, x, z); const high = (x, z) => ground(land, x, z);
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const K = new THREE.Vector3();
  const put = (x, y, z, yaw, sx, sy = sx, sz = sx, tilt = 0) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, tilt * 0.6)), K.set(sx, sy, sz)).clone();
  const many = (geo, mat, list, name, cast) => { if (!list.length) return null; const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = cast; m.receiveShadow = true; m.name = name; m.computeBoundingSphere(); scene.add(m); return m; };
  // things laid out in squares: only what is in the picture is drawn
  // (one shape to a square where `mixed` is not set: a third of the draw calls)
  const fields = (list, size, kinds, mat, name, cast, mixed = false) => { const by = new Map(); for (const q of list) { const i = Math.floor(q.x / size); const j = Math.floor(q.z / size); const kind = mixed ? q.kind : (((i * 7 + j * 13) % kinds.length) + kinds.length) % kinds.length; const k = `${kind},${Math.floor(q.x / size)},${Math.floor(q.z / size)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(q.m); } for (const [k, l] of by) many(kinds[Number(k[0])], mat, l, name, cast); };

  scene.add(groundMesh(land, mats.ground, low ? 1.2 : 1.15));

  const wet = (x, z, y) => underWater(water, x, z, y, 0.3);

  // ---- the needle of rock, if the land has one
  const { position: [nx, ny, nz], height: H } = land.sight || { position: [0, 0, 0], height: 0 }; const deep = 6; let needle = null;
  if (land.sight) {
  needle = new THREE.Mesh(makeStone({ size: [H * 0.3, H + deep, H * 0.26], seed: 5, detail: fine.needle, square: 4.4, breaks: 16, bite: 0.74, bed: 3.4, ledge: 1.1, wear: 0.26,
    shape: (p) => { const t = Math.min(1, Math.max(0, p.y / (H + deep) + 0.5)); const k = 1.02 - 0.36 * t ** 1.6 - (t > 0.66 ? 0.13 * Math.min(1, (t - 0.66) / 0.05) : 0); p.x = p.x * k + 1.1 * Math.sin(t * 2.6) - 0.4; p.z *= k; } }), mats.rock);
  needle.position.set(nx, ny - deep + (H + deep) / 2, nz); needle.castShadow = needle.receiveShadow = true; needle.name = 'needle'; scene.add(needle); colliders.push(needle); heightmap.block(nx, nz, H * 0.13, H * 0.11); }

  // ---- stones beside the road and round the needle's foot
  const shapes = [1, 2, 3, 4].map((seed) => makeStone({ size: [1, 0.72, 0.85], seed: seed * 13, detail: fine.stones, square: 3, breaks: 13, bite: 0.5, bed: 0.3, ledge: 0.05, wear: 0.09 })); const stones = [];
  const lay = (x, z, s) => { const flat = 0.75 + rnd() * 0.35; const yaw = rnd() * 6.283; stones.push({ x, z, kind: Math.floor(rnd() * 4), m: put(x, high(x, z) + s * flat * 0.2, z, yaw, s, s * flat, s, (rnd() - 0.5) * 0.3) }); if (s > 0.5) heightmap.block(x, z, s * 0.42, s * 0.36, yaw); };
  const beside = (least, spread, pow) => { const m = rnd() * land.length; const p = land.at(m); const yaw = land.yaw(m); const o = (rnd() < 0.5 ? -1 : 1) * (least + rnd() ** pow * spread); return [p[0] + Math.cos(yaw) * o, p[2] - Math.sin(yaw) * o]; };
  for (let i = 0; i < level.stones; i++) { const [x, z] = beside(land.half + 3, 34, 1.6); if (near(x, z) > land.half + 2.6 && !wet(x, z, high(x, z))) lay(x, z, 0.35 + rnd() ** 2 * 1.7); }
  if (land.sight) for (let i = 0; i < 40; i++) { const a = rnd() * 6.283; const r = H * 0.13 + rnd() ** 1.5 * 15; lay(nx + Math.cos(a) * r, nz + Math.sin(a) * r, 0.6 + rnd() ** 2 * 3); }
  fields(stones, low ? 260 : 180, shapes, mats.boulder, 'stones', !low);

  // ---- trees: in groves, some near the road and many further off, none before the needle
  const kinds = [0, 1, 2].map(() => conifer(rnd, low ? 7 : 14, low ? 8 : 14)); const plain = [0, 1].map(() => conifer(rnd, low ? 5 : 8, 8));      // plain: further from the road than one ever gets
  if (low) { kinds.forEach((g, i) => { kinds[i] = boughTree(seeded(31 + i), 56); }); plain.forEach((g, i) => { plain[i] = boughTree(seeded(41 + i), 40); }); }      // made after the others, not in their place: the next numbers of rnd say where the trees stand
  const trunk = new THREE.CylinderGeometry(0.008, 0.02, 0.5, low ? 5 : 7, 1); trunk.translate(0, 0.2, 0); const trees = []; const trunks = []; const [ex, , ez] = land.at(land.end);
  const grove = (x, z) => 0.5 + 0.5 * Math.sin(x / 34 + level.seed) * Math.cos(z / 41 - level.seed * 0.7);
  for (let tries = 0; trees.length < level.trees && tries < level.trees * 12; tries++) {
    const [x, z] = rnd() < 0.62 ? beside(land.half + 7, 70, 1.3) : [(rnd() - 0.5) * 730, (rnd() - 0.5) * 730]; if (Math.abs(x) > 368 || Math.abs(z) > 368 || near(x, z) < land.half + 6 || grove(x, z) < rnd() * 0.85) continue; { const y = high(x, z); if (wet(x, z, y) || y > treesBelow - rnd() ** 2 * 60) continue; } if (land.sight && Math.hypot(x - nx, z - nz) < H * 0.3 + 6) continue;      // thinner towards the tree line
    if (land.sight) { const ux = nx - ex; const uz = nz - ez; const l = Math.hypot(ux, uz); const t = ((x - ex) * ux + (z - ez) * uz) / l; const o = Math.abs((x - ex) * uz - (z - ez) * ux) / l; if (t > -8 && t < l + 20 && o < 9 + t * 0.22) continue; }
    const h = 6 + rnd() ** 1.4 * 11; const yaw = rnd() * 6.283; const fat = h * (0.85 + rnd() * 0.35); const m = put(x, high(x, z) - 0.15, z, yaw, fat, h, fat); trees.push({ x, z, kind: Math.floor(rnd() * 3), m, far: near(x, z) > 38 }); trunks.push({ x, z, kind: 0, m }); heightmap.block(x, z, 0.35, 0.35, 0);
  }
  fields(trees.filter((q) => !q.far), low ? 150 : 110, kinds, mats.needles, 'trees', true); fields(trees.filter((q) => q.far), low ? 380 : 260, plain, mats.needles, 'trees-far', !low); fields(trunks, 380, [trunk], mats.wood, 'trunks', false);

  // ---- clumps, flowers, ferns, fallen trunks beside the road, and roots under the trees near it (undergrowth.js)
  if (plants) {
    const { reach = 16, roots = true, ...per100 } = plants; const R = land.road; const xs = R.map((q) => q[0]); const zs = R.map((q) => q[2]); const grows = (x, z, kind) => { const d = near(x, z) - land.half; const room = { log: 2.4, fern: 0.9 }[kind] || 0.35; if (d < room || d > reach) return 0; const y = high(x, z); if (wet(x, z, y) || y > grassBelow) return 0; const shade = grove(x, z); return (1 - (d / reach) ** 2) * (kind === 'fern' || kind === 'log' ? shade : kind === 'flowers' ? 1.1 - shade : 1); };
    const list = strew({ box: [Math.min(...xs) - reach, Math.min(...zs) - reach, Math.max(...xs) + reach, Math.max(...zs) + reach], per100: low ? Object.fromEntries(Object.entries(per100).map(([k, v]) => [k, k === 'log' ? v : v * 0.4])) : per100, seed: level.seed + 3, grows });
    for (const q of list) if (q.kind === 'log') heightmap.block(q.x, q.z, 0.2 * q.size, 1.7 * q.size, q.turn);
    if (roots) for (const t of trees) if (!t.far && near(t.x, t.z) < land.half + 22) list.push({ kind: 'roots', x: t.x, z: t.z, size: 0.7 + rnd() * 0.5 });
    undergrowth({ scene, quality, noise: mats.noise, high, plants: list, seed: level.seed });
  }

  // ---- posts beside the road
  if (posts) { const post = new THREE.BoxGeometry(0.11, 0.95, 0.11); const band = new THREE.BoxGeometry(0.118, 0.14, 0.118); const a = []; const b = [];
    for (let m = land.start + 20; m < land.end - 10; m += posts) for (const s of [-1, 1]) { const p = land.at(m); const yaw = land.yaw(m); const o = s * (land.half + 1.1); const x = p[0] + Math.cos(yaw) * o; const z = p[2] - Math.sin(yaw) * o; const y = high(x, z); a.push({ x, z, kind: 0, m: put(x, y + 0.4, z, yaw, 1) }); b.push({ x, z, kind: 0, m: put(x, y + 0.72, z, yaw, 1) }); }
    fields(a, 380, [post], mats.white, 'posts', false); fields(b, 380, [band], mats.red, 'bands', false); }

  const joined = joinedIn(scene); const gates = gatesOver({ scene, land, mats, high, heightmap });

  // ---- the end of the road: a rail across the view
  { const e = land.at(land.end + 9); const yaw = land.sight ? Math.atan2(-(nx - e[0]), -(nz - e[2])) : land.yaw(land.end); const half = 5; const at = (d) => [e[0] + Math.cos(yaw) * d - Math.sin(yaw) * 2.5, e[2] - Math.sin(yaw) * d - Math.cos(yaw) * 2.5]; const parts = [];
    for (let d = -half; d <= half; d += 2.5) { const [x, z] = at(d); parts.push(placed(new THREE.BoxGeometry(0.14, 1.5, 0.14), x, high(x, z) + 0.3, z, 0, yaw)); }
    for (let d = -half; d < half; d += 2.5) { const [ax, az] = at(d); const [bx, bz] = at(d + 2.5); const ay = high(ax, az); const by = high(bx, bz); const bar = new THREE.BoxGeometry(2.6, 0.1, 0.06); const p = bar.attributes.position; const uv = bar.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + d, p.getY(i) + p.getZ(i) * 1.7);
      for (const h of [0.5, 0.94]) parts.push(placed(bar, (ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2, 0, yaw, Math.asin((by - ay) / Math.hypot(bx - ax, by - ay, bz - az)))); }
    joined(parts, mats.wood, 'rail'); const [mx, mz] = at(0); heightmap.block(mx, mz, half + 0.2, 0.16, yaw); }

  // ---- grass beside the road
  const want = Math.round(({ high: 11, mid: 7 }[quality.tier] || 3) * land.length * level.grass); const tufts = [0, 1, 2].map(() => tuft(rnd, low ? 5 : 7)); const grass = [];
  for (let tries = 0; grass.length < want && tries < want * 4; tries++) { const [x, z] = beside(land.half + 0.25, 13, 1.6); const d = near(x, z); if (d < land.half + 0.2 + rnd() * 0.5) continue; { const y = high(x, z); if (wet(x, z, y) || y > grassBelow) continue; } if (0.5 + 0.5 * Math.sin(x * 0.31 + 1.7 * Math.sin(z * 0.23)) * Math.cos(z * 0.37) < rnd() * 0.6) continue; const s = (0.7 + rnd()) * (d < land.half + 1.2 ? 0.55 : 1); grass.push({ x, z, kind: grass.length % 3, m: put(x, high(x, z) - 0.02, z, rnd() * 6.283, s) }); }
  // each square is drawn from near by only: further off nobody sees single blades
  const far = low ? 55 : 80; const size = low ? 45 : 40; const by = new Map(); for (const q of grass) { const i = Math.floor(q.x / size); const j = Math.floor(q.z / size); const k = `${i},${j}`; if (!by.has(k)) by.set(k, { x: (i + 0.5) * size, z: (j + 0.5) * size, kind: Math.abs(i * 7 + j * 13) % 3, l: [] }); by.get(k).l.push(q.m); }
  for (const { x, z, kind, l } of by.values()) { const y = high(x, z); const m = many(tufts[kind], mats.blades, l.map((q) => q.clone().premultiply(M.makeTranslation(-x, -y, -z))), 'grass', false); const lod = new THREE.LOD(); lod.name = 'grass'; lod.position.set(x, y, z); lod.addLevel(m, 0); lod.addLevel(new THREE.Object3D(), far); scene.add(lod); }
  return { needle, gates };
}
