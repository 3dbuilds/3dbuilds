// Blocks of layered rock for things the game builds itself (a rock-art wall, fallen blocks, the sides of a rock window).
// A block is a rounded box broken along flat faces, set in beds of different width, worn and grooved; its surface is one
// piece with soft shading.
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const cell = (x, y, z, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.19) * 43758.5453; return v - Math.floor(v); };
const ease = (t) => t * t * (3 - 2 * t);
// smooth noise in -1..1, and four octaves of it
export const noise3 = (x, y, z, s = 0) => {
  const X = Math.floor(x); const Y = Math.floor(y); const Z = Math.floor(z); const u = ease(x - X); const v = ease(y - Y); const w = ease(z - Z);
  const m = (a, b, k) => a + (b - a) * k; const c = (i, j, k) => cell(X + i, Y + j, Z + k, s);
  return m(m(m(c(0, 0, 0), c(1, 0, 0), u), m(c(0, 1, 0), c(1, 1, 0), u), v), m(m(c(0, 0, 1), c(1, 0, 1), u), m(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
};
const fbm = (x, y, z, s, n = 4) => { let f = 1; let a = 0.5; let t = 0; for (let i = 0; i < n; i++) { t += a * noise3(x * f, y * f, z * f, s + i); f *= 2.03; a *= 0.5; } return t; };

/** size [w, h, d] in metres. square: 2 = a ball, 6 = nearly a box. breaks: how many flat fracture faces, bite: how deep they cut (1 = not at all). bed: mean height of
 *  a layer (0 = none), ledge: how far layers step in and out. wear: depth of the unevenness. shape(p): last word on each point. */
export function makeStone({ size: [w, h, d], seed = 1, detail = 20, square = 3.6, breaks = 7, bite = 0.7, bed = 0.5, ledge = 0.1, wear = 0.09, shape = null }) {
  const ico = new THREE.IcosahedronGeometry(1, detail); ico.deleteAttribute('uv'); ico.deleteAttribute('normal');
  const geo = mergeVertices(ico, 1e-5); const at = geo.attributes.position; const n = new THREE.Vector3(); const p = new THREE.Vector3();
  const rnd = (i) => cell(i, seed, 3.7, 11);
  const faces = Array.from({ length: breaks }, (_, i) => {
    const a = rnd(i) * Math.PI * 2; const y = rnd(i + 40) * 0.9 - 0.25; const c = Math.sqrt(1 - Math.min(1, y * y));
    const m = new THREE.Vector3(Math.cos(a) * c, y, Math.sin(a) * c);
    return { m, k: (Math.abs(m.x) * w + Math.abs(m.y) * h + Math.abs(m.z) * d) / 2 * (bite + rnd(i + 80) * 0.18) };
  });
  // the beds: heights of the joints, and how far each layer stands out
  const beds = []; if (bed) for (let y = -h, i = 0; y < h; i++) { const t = bed * (0.45 + rnd(i + 120) * 1.3); beds.push([y, y + t, (rnd(i + 160) - 0.5) * ledge]); y += t; }
  for (let i = 0; i < at.count; i++) {
    n.fromBufferAttribute(at, i).normalize();
    const r = (Math.abs(n.x) ** square + Math.abs(n.y) ** square + Math.abs(n.z) ** square) ** (-1 / square);
    p.set(n.x * r * w / 2, n.y * r * h / 2, n.z * r * d / 2);
    const big = fbm(p.x * 0.42 + seed, p.y * 0.42, p.z * 0.42, seed, 3); p.addScaledVector(n, big * Math.min(w, h, d) * 0.16);
    for (const { m, k } of faces) { const over = p.dot(m) - k; if (over > 0) p.addScaledVector(m, -over * 0.92); }
    if (bed) {
      const y = p.y + fbm(p.x * 0.3, seed, p.z * 0.3, seed + 5, 2) * bed * 0.5;          // the beds are not quite level
      const j = beds.findIndex((b) => y >= b[0] && y < b[1]);
      if (j >= 0) {
        const [a, b, out] = beds[j]; const e = Math.min(y - a, b - y); const flat = 1 - Math.abs(n.y) ** 3; const broken = 0.5 + 0.5 * noise3(p.x * 0.9, j * 3.1, p.z * 0.9, seed + 9);
        const push = out * Math.min(1, e / 0.05) - (e < 0.045 ? (1 - e / 0.045) * ledge * 0.55 * broken : 0);
        const l = Math.hypot(n.x, n.z) || 1; p.x += (n.x / l) * push * flat; p.z += (n.z / l) * push * flat;
      }
    }
    p.addScaledVector(n, (fbm(p.x * 1.5, p.y * 2.6, p.z * 1.5, seed + 21, 4)) * wear);
    if (shape) shape(p, n);
    at.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A bent bar of rock through the points [x, y, z, radius]: the ring of a small natural arch, thicker at its feet. depth: how
 *  much thicker it is front to back than across. */
export function makeSpan(points, { seed = 1, along = 72, round = 22, depth = 1.35, wear = 0.09 } = {}) {
  const path = new THREE.CatmullRomCurve3(points.map((q) => new THREE.Vector3(q[0], q[1], q[2]))); const reach = points.map((q) => q[3]);
  const tube = new THREE.TubeGeometry(path, along, 1, round, false); tube.deleteAttribute('uv'); tube.deleteAttribute('normal');
  const raw = tube.attributes.position; const c = new THREE.Vector3(); const p = new THREE.Vector3(); const n = new THREE.Vector3();
  for (let i = 0; i < raw.count; i++) {
    const t = Math.floor(i / (round + 1)) / along; path.getPointAt(t, c); p.fromBufferAttribute(raw, i); n.copy(p).sub(c).normalize();
    const u = path.getUtoTmapping(t) * (reach.length - 1); const j = Math.min(reach.length - 2, Math.floor(u)); const r = reach[j] + (reach[j + 1] - reach[j]) * (u - j);
    const sq = (Math.abs(n.x) ** 3 + Math.abs(n.y) ** 3 + Math.abs(n.z) ** 3) ** (-1 / 3);                    // a little squarish, not a pipe
    p.copy(c).addScaledVector(n, r * sq); p.z = c.z + (p.z - c.z) * depth;
    p.addScaledVector(n, fbm(p.x * 0.9 + seed, p.y * 0.9, p.z * 0.9, seed, 2) * wear * 2.4 + fbm(p.x * 2.1, p.y * 3.4, p.z * 2.1, seed + 7, 4) * wear);
    raw.setXYZ(i, p.x, p.y, p.z);
  }
  const geo = mergeVertices(tube, 1e-4); geo.computeVertexNormals(); return geo;
}
