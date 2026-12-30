// The land beyond the edge of the coarse sheet, out to where the haze takes it: rings of points further and further apart. Without them one looks past the end of the
// world as soon as the road is higher than the land around it. The cutter works the heights out (tools/long/cut_long.mjs), the game only hangs them up.
import { FAR } from './cut.js';

export const RINGS = [200, 500, 900, 1400, 2000, 2700, 4200];      // metres beyond the edge
/** The points on the edge of the sheet, once round, where its own corners are; and from each the way out */
export function spokes([x0, z0, x1, z1]) {
  const edge = []; for (let x = x0; x < x1; x += FAR) edge.push([x, z0]); for (let z = z0; z < z1; z += FAR) edge.push([x1, z]); for (let x = x1; x > x0; x -= FAR) edge.push([x, z1]); for (let z = z1; z > z0; z -= FAR) edge.push([x0, z]);
  const c = [(x0 + x1) / 2, (z0 + z1) / 2]; return edge.map(([x, z]) => { const l = Math.hypot(x - c[0], z - c[1]); return { x, z, out: [(x - c[0]) / l, (z - c[1]) / l] }; });
}
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const SLOPE = 0.4;      // no made-up land is steeper than this from one spoke to the next
/** dem(x, z): the real height, NaN where nobody knows it. top: the highest point of the road. Where the data ends the land runs on from its last height and rises to a range
 *  a little higher than the road, so that there is a horizon from everywhere. Returns { heights: whole metres, spoke by spoke, ring by ring, madeUp: 0 … 1 } */
export function beyond(box, dem, top) {
  const all = spokes(box); const n = RINGS.length; const heights = []; const real = [];
  all.forEach(({ x, z, out }, k) => {
    let last = dem(x, z); let from = 600; let known = true; const a = (k / all.length) * 6.28318; const ridge = 90 + 60 * Math.sin(3 * a + 1) + 40 * Math.sin(7 * a + 2) + 28 * Math.sin(17 * a) + 18 * Math.sin(31 * a + 4);
    for (const d of RINGS) {
      const y = known ? dem(x + out[0] * d, z + out[1] * d) : NaN; known &&= Number.isFinite(y); real.push(known); if (known) { last = y; from = Math.max(600, d); heights.push(y); continue; }
      const full = Math.max(2700, Math.min(RINGS[n - 1], from + 1400)); heights.push(last + (Math.max(last, top + 20) + Math.max(0, ridge) * (d > 2700 ? 1.6 : 1) - last) * ease(from, full, d));
    }
  });
  // Beside each other one spoke may have real heights and the next hills, or their data ends at different places: that would be a wall. So the hills grow out of the real land
  // gently, first up to what stands beside them, then down; what is real stays as it is.
  RINGS.forEach((d, r) => {
    const at = all.map(({ x, z, out }) => [x + out[0] * d, z + out[1] * d]); const m = all.length; const go = (fit) => { for (const way of [1, -1]) for (let q = 0; q < 2 * m; q++) { const k = (((way * q) % m) + m) % m; const b = (k - way + m) % m; if (!real[k * n + r]) heights[k * n + r] = fit(heights[k * n + r], heights[b * n + r], SLOPE * Math.hypot(at[k][0] - at[b][0], at[k][1] - at[b][1])); } };
    const lifted = all.map((_, k) => (real[k * n + r] ? heights[k * n + r] : -Infinity)); for (const way of [1, -1]) for (let q = 0; q < 2 * m; q++) { const k = (((way * q) % m) + m) % m; const b = (k - way + m) % m; if (!real[k * n + r]) lifted[k] = Math.max(lifted[k], lifted[b] - SLOPE * Math.hypot(at[k][0] - at[b][0], at[k][1] - at[b][1])); }
    lifted.forEach((y, k) => { heights[k * n + r] = Math.max(heights[k * n + r], y); }); go((y, beside, most) => Math.min(y, beside + most));
  });
  return { heights: heights.map(Math.round), madeUp: real.filter((v) => !v).length / real.length };
}
/** { position, index } of the rings; at(x, z): the height of the sheet at one of its corners */
export function beyondMesh(box, heights, at) {
  const all = spokes(box); const w = RINGS.length + 1; const position = new Float32Array(all.length * w * 3); const index = [];
  all.forEach(({ x, z, out }, n) => { for (let r = 0; r < w; r++) { const d = r ? RINGS[r - 1] : 0; position.set([x + out[0] * d, r ? heights[n * (w - 1) + r - 1] : at(x, z), z + out[1] * d], (n * w + r) * 3); } });
  for (let n = 0; n < all.length; n++) for (let r = 0; r < w - 1; r++) { const p = n * w + r; const q = ((n + 1) % all.length) * w + r; index.push(p, q, p + 1, p + 1, q, q + 1); }
  return { position, index };
}
