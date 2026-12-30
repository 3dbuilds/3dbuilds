// What the sample consists of: the ground as far as one sees, the needle, the rail, stones and grass.
import * as THREE from 'three/webgpu';
import { makeStone } from '@engine/stone.js';
import { seeded } from '@engine/materials.js';
import { sample } from './land.js';

// lines of a grid: even inside, then wider and wider apart out to the horizon
function lines(half, step, far, grow) { const out = []; for (let v = -half; v <= half + 1e-6; v += step) out.push(v); let v = half; let s = step; const more = []; while (v < far) { s *= grow; v += s; more.push(v); } return [...more.map((q) => -q).reverse(), ...out, ...more]; }

function groundMesh(land, material, grow, step) {
  const { meta } = land; const X = lines(100, step, 3200, grow); const Z = lines(75, step, 3200, grow); const n = X.length; const count = n * Z.length;
  const pos = new Float32Array(count * 3); const way = new Float32Array(count); const idx = [];
  Z.forEach((z, j) => X.forEach((x, i) => {
    const k = j * n + i; const inside = Math.abs(x) <= 100 && Math.abs(z) <= 75; pos.set([x, inside ? sample(land, x, z) : land.around(x, z), z], k * 3);
    way[k] = inside ? sample({ meta, height: land.near }, x, z) : 60;
    if (i && j) idx.push(k - n - 1, k - 1, k - n, k - n, k - 1, k);
  }));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('way', new THREE.BufferAttribute(way, 1)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.name = 'ground'; m.receiveShadow = true; m.frustumCulled = false; return m;
}

// a box with its grain along the length, for posts and bars
function beam(length, thick, deep) { const g = new THREE.BoxGeometry(length, thick, deep, 6, 1, 1); const p = g.attributes.position; const uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) + length, p.getY(i) + p.getZ(i) * 1.7); return g; }

// one tuft: narrow blades that lean outwards
function tuft(rnd, blades) {
  const pos = []; const col = []; const idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd() * 6.283; const r = 0.13 * Math.sqrt(rnd()); const x = Math.cos(a) * r; const z = Math.sin(a) * r; const h = 0.2 + rnd() * 0.26; const lean = 0.05 + rnd() * 0.2; const to = a + (rnd() - 0.5) * 1.6; const w = 0.006 + rnd() * 0.006; const own = rnd(); const side = rnd() * 6.283; const k = pos.length / 3;
    for (const [t, wide] of [[0, 1], [0.55, 0.8], [1, 0]]) for (const s of wide ? [-1, 1] : [0]) { const out = lean * t * t; pos.push(x + Math.cos(to) * out + Math.cos(side) * w * wide * s, h * t * (1 - 0.15 * t), z + Math.sin(to) * out + Math.sin(side) * w * wide * s); col.push(0.5, t, own); }
    idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k + 2, k + 3, k + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); return g;
}

// the same blades from further off: one triangle for each instead of three, straight from its foot to its tip
function thin(g) {
  const idx = []; for (let k = 0; k < g.attributes.position.count; k += 5) idx.push(k, k + 1, k + 4); const far = new THREE.BufferGeometry(); for (const n of ['position', 'color', 'normal']) far.setAttribute(n, g.attributes[n]); far.setIndex(idx); return far;
}

export function build({ scene, heightmap, mats, colliders, extra }, land, toStone, level) {
  const { quality } = extra; const { route, stone, lookout } = land; const rnd = seeded(level.seed); const contacts = scene.userData.contacts;
  const ground = groundMesh(land, mats.ground, { high: 1.1, mid: 1.14 }[quality.tier] || 1.2, { high: 1, mid: 1.25 }[quality.tier] || 2.5); scene.add(ground);
  const height = (x, z) => heightmap.sample(x, z); const near = (x, z) => sample({ meta: land.meta, height: land.near }, x, z);
  const M = new THREE.Matrix4(); const Q = new THREE.Quaternion(); const E = new THREE.Euler(); const P = new THREE.Vector3(); const K = new THREE.Vector3();
  const put = (x, y, z, yaw, sx, sy = sx, sz = sx, tilt = 0) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(tilt, yaw, tilt * 0.6)), K.set(sx, sy, sz)).clone();
  const many = (geo, mat, list, name, cast) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((q, i) => m.setMatrixAt(i, q)); m.castShadow = cast; m.receiveShadow = true; m.name = name; m.computeBoundingSphere(); scene.add(m); return m; };

  // ---- the needle: narrow at the top, with a shoulder two thirds up, and what has fallen off it round its foot
  const H = stone.height; const deep = 5;                                   // metres of it in the ground
  const needle = new THREE.Mesh(makeStone({ size: [10, H + deep, 8.5], seed: 5, detail: quality.low ? 24 : 46, square: 4.4, breaks: 16, bite: 0.74, bed: 3.4, ledge: 1.1, wear: 0.26,
    shape: (p) => { const t = Math.min(1, Math.max(0, p.y / (H + deep) + 0.5)); const k = 1.02 - 0.36 * t ** 1.6 - (t > 0.66 ? 0.13 * Math.min(1, (t - 0.66) / 0.05) : 0); p.x = p.x * k + 1.1 * Math.sin(t * 2.6) - 0.4; p.z *= k; } }), mats.rock);
  needle.position.set(stone.position[0], stone.position[1] - deep + (H + deep) / 2, stone.position[2]); needle.castShadow = needle.receiveShadow = true; needle.name = 'needle'; scene.add(needle); colliders.push(needle);

  // ---- stones: four shapes, each used many times
  const shapes = [1, 2, 3, 4].map((seed) => makeStone({ size: [1, 0.72, 0.85], seed: seed * 13, detail: quality.low ? 3 : 5, square: 3, breaks: 13, bite: 0.5, bed: 0.3, ledge: 0.05, wear: 0.09 })); const spots = shapes.map(() => []); const feet = [];
  const lay = (x, z, s, tilt = 0.25) => { const yaw = rnd() * 6.283; const flat = 0.75 + rnd() * 0.35; const kind = Math.floor(rnd() * 4); spots[kind].push(put(x, around0(x, z) + s * flat * 0.2, z, yaw, s, s * flat, s, (rnd() - 0.5) * tilt)); return yaw; };
  const around0 = (x, z) => (Math.abs(x) < 100 && Math.abs(z) < 75 ? height(x, z) : land.around(x, z));
  for (let i = 0, tries = 0; i < level.stones && tries < level.stones * 23; tries++) {
    const q = route[Math.floor(rnd() * route.length)]; const a = rnd() * 6.283; const r = 2.4 + rnd() ** 1.6 * 9; const x = q[0] + Math.cos(a) * r; const z = q[2] + Math.sin(a) * r; const s = 0.3 + rnd() ** 2 * 0.9;
    if (near(x, z) < 2 + s * 0.6 || Math.hypot(x - lookout[0], z - lookout[2]) < 5) continue;
    const yaw = lay(x, z, s); i++; if (s > 0.4) heightmap.block(x, z, s * 0.42, s * 0.36, yaw); feet.push({ x, z, a: s * 0.42, b: s * 0.36, yaw });
  }
  for (let i = 0; i < 46; i++) { const a = rnd() * 6.283; const r = 4.5 + rnd() ** 1.5 * 13; lay(stone.position[0] + Math.cos(a) * r, stone.position[2] + Math.sin(a) * r, 0.5 + rnd() ** 2 * 2.8, 0.7); }
  shapes.forEach((g, i) => spots[i].length && many(g, mats.boulder, spots[i], `stones-${i}`, !quality.low));

  // ---- the rail: across the view, two metres beyond the end of the path
  const ahead = [-Math.sin(toStone), -Math.cos(toStone)]; const mid = [lookout[0] + ahead[0] * 2, lookout[2] + ahead[1] * 2]; const u = [-ahead[1], ahead[0]]; const yaw = Math.atan2(-u[1], u[0]); const rail = new THREE.Group(); rail.name = 'rail';
  const post = beam(1.5, 0.12, 0.12); const spot = (d) => { const x = mid[0] + u[0] * d; const z = mid[1] + u[1] * d; return [x, height(x, z), z]; };
  for (const d of [-3, -1, 1, 3]) { const [x, y, z] = spot(d); const m = new THREE.Mesh(post, mats.wood); m.rotation.set(0, yaw, Math.PI / 2, 'YXZ'); m.position.set(x, y + 0.3, z); rail.add(m); feet.push({ x, z, a: 0.06, b: 0.06, yaw }); }
  for (const d of [-2, 0, 2]) { const a = spot(d - 1); const b = spot(d + 1); const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const bar = beam(long + 0.14, 0.09, 0.055);
    for (const h of [0.52, 0.96]) { const m = new THREE.Mesh(bar, mats.wood); m.rotation.set(0, yaw, Math.asin((b[1] - a[1]) / long), 'YXZ'); m.position.set((a[0] + b[0]) / 2 - ahead[0] * 0.085, (a[1] + b[1]) / 2 + h, (a[2] + b[2]) / 2 - ahead[1] * 0.085); rail.add(m); } }
  rail.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); scene.add(rail); heightmap.block(mid[0], mid[1], 3.15, 0.14, yaw);
  contacts.add(feet);

  // ---- grass: thick beside the path, thinner further off, none on it. In squares, so what is behind one costs nothing
  const want = Math.round(({ high: 8000, mid: 6500 }[quality.tier] || 2800) * level.grass); const kinds = [0, 1, 2].map(() => tuft(rnd, quality.low ? 6 : 8)); const thins = kinds.map(thin); const fields = new Map(); let set = 0;
  for (let tries = 0; set < want && tries < want * 5; tries++) {
    const q = route[Math.floor(rnd() * route.length)]; const a = rnd() * 6.283; const r = 1.2 + rnd() ** 1.35 * 21; const x = q[0] + Math.cos(a) * r; const z = q[2] + Math.sin(a) * r; if (Math.abs(x) > 98 || Math.abs(z) > 73) continue;
    const d = near(x, z); if (d < 1.05 + rnd() * 0.9) continue; const slope = Math.hypot(height(x + 0.5, z) - height(x - 0.5, z), height(x, z + 0.5) - height(x, z - 0.5)); if (slope > 0.75) continue;
    if (0.5 + 0.5 * Math.sin(x * 0.31 + 1.7 * Math.sin(z * 0.23)) * Math.cos(z * 0.37) < rnd() * 0.75) continue;
    const s = (0.65 + rnd() * 0.85) * (d < 2 ? 0.6 : 1); const [i, j] = [Math.floor(x / 20), Math.floor(z / 20)]; const k = `${i},${j}`; if (!fields.has(k)) fields.set(k, { x: i * 20 + 10, z: j * 20 + 10, kind: Math.abs(i * 7 + j * 13) % 3, list: [] }); fields.get(k).list.push(put(x, height(x, z) - 0.02, z, rnd() * 6.283, s)); set++;
  }
  // a square is drawn from near by only: further off nobody sees single blades
  for (const { x, z, kind, list } of fields.values()) { const y = around0(x, z); const at = list.map((q) => q.clone().premultiply(M.makeTranslation(-x, -y, -z))); const m = many(kinds[kind], mats.blades, at, 'grass', false); const lod = new THREE.LOD(); lod.name = 'grass'; lod.position.set(x, y, z); lod.addLevel(m, 0); lod.addLevel(many(thins[kind], mats.blades, at, 'grass', false), 30); lod.addLevel(new THREE.Object3D(), quality.low ? 42 : 62); scene.add(lod); }
  return { ground, needle, rail };
}
