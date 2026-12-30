// The conifer of the low quality: as few triangles as a stack of eight-sided cones needs, but every triangle is one bough of its own, and a picture drawn here cuts it into twigs and needles.
//   const g = boughTree(seeded(8), 56)      attributes as conifer() in things.js, and `uv`: where on the picture of a bough
//   const t = boughPicture()                alpha: where there is something; green: how light, the rib dark and the young tips bright
//   plainUv(g)                              for trees in plain shapes that share the material: every point on one spot of the picture, a corner no bough reaches, as light as boughs are on the whole
import * as THREE from 'three/webgpu';
import { seeded } from '../materials.js';

const TAU = Math.PI * 2; export const FULL = [0.5, 0.03]; export const PLAIN = [0.05, 0.05]; const CORE = 4;
/** `count` triangles in all: four for the trunk and the dark inside, the others boughs in rings, fewer towards the top. 1 high, the foot at 0 */
export function boughTree(rnd, count = 56) {
  const pos = []; const col = []; const nor = []; const uv = []; const idx = [];
  const add = (p, c, n, t) => { pos.push(...p); col.push(...c); const l = Math.hypot(...n) || 1; nor.push(n[0] / l, n[1] / l, n[2] / l); uv.push(...t); return pos.length / 3 - 1; };
  // red 0: the trunk. It goes up into the boughs as the dark that is seen between them
  for (let s = 0; s < CORE; s++) { const [a, b] = [(s / CORE) * TAU, ((s + 1) / CORE) * TAU]; const at = (t) => [Math.cos(t) * 0.04, -0.02, Math.sin(t) * 0.04]; const top = add([0, 0.99, 0], [0, 0, 0.5], [Math.cos((a + b) / 2), 0.2, Math.sin((a + b) / 2)], FULL); idx.push(top, add(at(b), [0, 0, 0], [Math.cos(b), 0, Math.sin(b)], FULL), add(at(a), [0, 0, 0], [Math.cos(a), 0, Math.sin(a)], FULL)); }
  const boughs = count - CORE; const rings = Math.max(3, Math.round(boughs / 7.5)); let left = boughs; let turn = rnd() * TAU;
  for (let r = 0; r < rings; r++) {
    const t = r / (rings - 1); const n = r === rings - 1 ? left : Math.min(left, Math.round((boughs / rings) * (1.24 - 0.48 * t))); left -= n; turn += 0.5 * (TAU / n) + rnd() * 0.3;
    for (let s = 0; s < n; s++) {
      const a = turn + ((s + (rnd() - 0.5) * 0.35) / n) * TAU; const [c, d] = [Math.cos(a), Math.sin(a)]; const long = (0.21 * (1 - t) ** 0.8 + 0.035) * (0.72 + rnd() * 0.5); const y = Math.min(1, 0.24 + 0.76 * t ** 0.8 + (rnd() - 0.5) * 0.07 * (1 - t)); const fall = Math.max(0.05, long * (0.62 + 0.3 * (1 - t))) + 0.03 * (1 - t) + 0.09;
      const wide = Math.tan(Math.PI / n) * long * 1.7; const roll = (rnd() - 0.5) * 0.06 * (1 - t); const foot = Math.max(0.045, y - fall); const n0 = [c, 0.75, d];
      const i = add([0, y, 0], [1, 0.05, 0.3 + 0.5 * t], n0, [0.5, 0]); const j = add([c * long - d * wide, foot + roll, d * long + c * wide], [1, 1, 0.4 + 0.6 * t], [c - d * 0.5, 0.75, d + c * 0.5], [0, 1]); const k = add([c * long + d * wide, foot - roll, d * long - c * wide], [1, 1, 0.4 + 0.6 * t], [c + d * 0.5, 0.75, d - c * 0.5], [1, 1]); idx.push(i, j, k);
    }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', pos, 3], ['color', col, 3], ['normal', nor, 3], ['uv', uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex(idx); return g;
}
export function plainUv(g) { const n = g.attributes.position.count; const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) a.set(PLAIN, i * 2); g.setAttribute('uv', new THREE.BufferAttribute(a, 2)); return g; }

/** The points of the picture, red, green, blue, alpha. A bough hangs from (0.5, 0) and is as wide as the picture at 1; without three, so it can be tested */
export function drawBough(size = 128, seed = 4) {
  const rnd = seeded(seed); const out = new Uint8Array(size * size * 4); for (let i = 0; i < size * size; i++) out[i * 4 + 1] = 90;
  const dot = (u, v, r, light) => { const x = u * size; const y = v * size; const R = r * size; for (let b = Math.max(0, Math.floor(y - R - 1)); b <= Math.min(size - 1, y + R + 1); b++) for (let a = Math.max(0, Math.floor(x - R - 1)); a <= Math.min(size - 1, x + R + 1); a++) { const k = Math.min(1, Math.max(0, R + 0.5 - Math.hypot(a + 0.5 - x, b + 0.5 - y))); const o = (b * size + a) * 4; if (k * 255 > out[o + 3]) out[o + 3] = k * 255; if (k > 0.4) out[o + 1] = 255 * light; } };
  const line = (u, v, way, long, r0, r1, l0, l1) => { const n = Math.ceil(long * size * 1.4); for (let i = 0; i <= n; i++) { const t = i / n; dot(u + Math.sin(way) * long * t, v + Math.cos(way) * long * t, r0 + (r1 - r0) * t, l0 + (l1 - l0) * t); } };
  for (let y = 0; y < size * 0.1; y++) for (let x = 0; x < size * 0.1; x++) { const o = (y * size + x) * 4; out[o + 1] = 125; out[o + 3] = 255; }      // PLAIN
  // full near the trunk
  for (let v = 0; v < 0.2; v += 0.5 / size) line(0.5 - v * 0.46, v, Math.PI / 2, v * 0.92, 0.012, 0.012, 0.25, 0.25);
  const twig = (u, v, way, long) => { const n = Math.max(3, Math.round(long * 34)); for (let i = 0; i < n; i++) { const t = i / n; const x = u + Math.sin(way) * long * t; const y = v + Math.cos(way) * long * t; for (const s of [-1, 1]) line(x, y, way + s * (0.75 + rnd() * 0.3), 0.042 * (1.1 - 0.5 * t) * (0.8 + rnd() * 0.4), 0.009, 0.005, 0.32 + 0.25 * t, 0.6 + 0.35 * t); } line(u, v, way, long + 0.02, 0.011, 0.006, 0.28, 0.7); };
  for (let v = 0.1; v < 0.86; v += 0.115) for (const s of [-1, 1]) twig(0.5, v + rnd() * 0.02, s * (0.72 + rnd() * 0.2), Math.min((1 - v) * 0.98, 0.08 + v * 0.62) * (0.85 + rnd() * 0.2));
  twig(0.5, 0.05, 0, 0.9); return out;
}
export function boughPicture(size = 128) { const t = new THREE.DataTexture(drawBough(size), size, size); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }
