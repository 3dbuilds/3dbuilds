// Turns the files of a long way into what is drawn and walked on. Runs in a worker (worker.js): nothing here needs the page.
import { blockSheet, cut, edgeOf, farSheet, softOf, BIG, STEP } from './cut.js';
import { read, SIDE } from './pack.js';
import { mark } from '../steep.js';

/** Which way every point of a sheet looks, from the triangles that are drawn. Between hairpins the land at one point (a ledge, a face) says nothing of a sheet with points 16 metres and more apart: the light would be wrong there, dark patches */
export function facing({ position: p, normal: n, index }) {
  n.fill(0); for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]; const [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]; const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]); if (l) { n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } else n[i + 1] = 1; }
}
/** back: the road comes back beside itself (cut_long.mjs). Its bends are too tight for the coarse sheet, which would paint a dark patch there: it shows no road, the blocks do */
export function createGround({ road, box, wide, long, close, half, beside = 9, steep = 0.45, back = false }) {
  const c = cut(road, { box, wide, long, close });
  // a piste is not equally wide everywhere: its edge always counts as `half` metres from the middle, so that the picture of the ground (country/look.js) knows one width
  const piste = road[0].length > 3; const more = (n) => (piste ? half - edgeOf(road, n) : 0);
  const along = (x, z) => { const n = c.index.near(x, z, c.reach + BIG); if (!n) return [c.reach, c.reach, -99]; const m = more(n); return [n.side * ((n.past ? n.off : n.d) + m), n.d + m, n.run + n.past]; };
  const own = road[0].length > 6; const softAt = (x, z) => { const n = own && c.index.near(x, z, c.reach + BIG); return n ? softOf(road, n, beside) : beside; };
  // positions, normals and the distance from the road for every point of a sheet; a middle takes the mean of its four corners
  const dress = (sheet, at) => {
    const n = sheet.points.length / 2; const position = new Float32Array(n * 3); const normal = new Float32Array(n * 3); const way = new Float32Array(n); const beyond = new Float32Array(n); const run = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = sheet.points[i * 2]; const z = sheet.points[i * 2 + 1]; const m = sheet.mid.get(i); position[i * 3] = x; position[i * 3 + 2] = z;
      if (!m) { const [y, a, b, d] = at(x, z, i); position[i * 3 + 1] = y; normal.set([a, b, d], i * 3); }
      [way[i], beyond[i], run[i]] = along(x, z);
    }
    for (const [i, m] of sheet.mid) for (let q = 0; q < 3; q++) { if (q === 1) position[i * 3 + 1] = m.reduce((s, v) => s + position[v * 3 + 1], 0) / 4; normal[i * 3 + q] = m.reduce((s, v) => s + normal[v * 3 + q], 0) / 4; }
    return { position, normal, way, wide: beyond, run, index: new Uint32Array(sheet.index) };
  };
  return {
    cut: c,
    far(buffer) {
      const sheet = farSheet(c); const f = read(buffer); let q = 0; const out = dress(sheet, () => { const k = q; q += 1; return [f.high[k], f.normal[k * 3], f.normal[k * 3 + 1], f.normal[k * 3 + 2]]; });
      if (q !== f.high.length) throw new Error('far.bin does not fit this road: cut the files again');
      if (back) for (let i = 0; i < out.way.length; i++) { const least = half + 4; if (Math.abs(out.way[i]) < least) out.way[i] = out.way[i] < 0 ? -least : least; out.wide[i] = Math.max(out.wide[i], least); }
      if (back) facing(out);
      return { ...out, ranges: sheet.ranges };
    },
    block(k, buffer) {
      const { squares } = c.blocks[k]; const f = read(buffer); if (f.high.length !== squares.length * SIDE * SIDE) throw new Error(`block ${k} does not fit this road: cut the files again`);
      const where = new Map(squares.map(([i, j], n) => [i * 65536 + j, n]));
      const at = (x, z) => { let i = Math.floor(x / BIG); let j = Math.floor(z / BIG); let n = where.get(i * 65536 + j);
        if (n === undefined && x % BIG === 0) { n = where.get((i - 1) * 65536 + j); if (n !== undefined) i -= 1; } if (n === undefined && z % BIG === 0) { n = where.get(i * 65536 + j - 1); if (n !== undefined) j -= 1; } if (n === undefined) { i -= 1; j -= 1; n = where.get(i * 65536 + j); }
        const p = n * SIDE * SIDE + ((z - j * BIG) / STEP) * SIDE + (x - i * BIG) / STEP; return [f.high[p], f.normal[p * 3], f.normal[p * 3 + 1], f.normal[p * 3 + 2]]; };
      // where one may go: the road and a little beside it, not where it is steep. Beside a piste steep ground is open to a ride that manages it (steep.js)
      const walk = new Uint8Array(f.high.length); let p = 0;
      for (const [i, j] of squares) for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++, p++) { const [x, z] = [i * BIG + a * STEP, j * BIG + b * STEP]; const d = Math.abs(along(x, z)[1]); const soft = softAt(x, z); const y = f.normal[p * 3 + 1]; const s = Math.sqrt(1 - y * y) / y; walk[p] = d < half + 2 || (d < half + soft && s < steep) ? 1 : piste && d < half + soft ? mark(s) : 0; }
      return { ...dress(blockSheet(c, k), at), high: f.high, walk };
    },
  };
}
