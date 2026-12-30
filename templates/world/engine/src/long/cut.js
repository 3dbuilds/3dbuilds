// A long way in pieces: which square of the land belongs to which stretch of the road, and the triangles of each piece. Numbers only, no imports:
// the tool that cuts the files, the worker that builds the ground and the tests all use this one file, so they cannot disagree.
//
// The land is a sheet of squares of 64 metres (far). Those the road comes near are cut into squares of 16. A square of 16 within `wide` metres of the
// road belongs to a block: the stretch of `long` metres its nearest point of the road lies in. A block is drawn finely once its file is here, coarsely
// until then; its squares always meet their neighbours on the same points, whichever of the two is shown, so there is never a gap.
export const FAR = 64; export const BIG = 16; export const PART = 8; export const STEP = BIG / PART;      // STEP: metres between two points of the fine ground
const ROUGH = 4;                                                                                           // parts of a fine square away from the road

/** road: [[x, y, z], …] a point every few metres. Returns a lookup: near(x, z) → { d: metres beside the road, side, run: metres along it, past: metres beyond its end (below 0: before its start), off: metres beside its straight continuation there } */
export function roadIndex(road, cell = 32) {
  const run = [0]; for (let i = 1; i < road.length; i++) run.push(run[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][2] - road[i - 1][2]));
  const grid = new Map(); const key = (i, j) => i * 65536 + j;
  road.forEach((p, i) => { if (i === road.length - 1) return; const k = key(Math.floor(p[0] / cell), Math.floor(p[2] / cell)); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const near = (x, z, reach = 96) => {
    const ci = Math.floor(x / cell); const cj = Math.floor(z / cell); let d = Infinity; let out = null; const rings = Math.ceil(reach / cell) + 1;
    for (let r = 0; r <= rings && (r - 1) * cell < d; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      for (const i of grid.get(key(ci + a, cj + b)) || []) {
        const [ax, , az] = road[i]; const [bx, , bz] = road[i + 1]; const ux = bx - ax; const uz = bz - az; const l2 = ux * ux + uz * uz || 1; const f = ((x - ax) * ux + (z - az) * uz) / l2; const t = Math.min(1, Math.max(0, f)); const e = Math.hypot(x - ax - ux * t, z - az - uz * t);
        if (e < d) { d = e; out = { d: e, side: Math.sign(ux * (z - az) - uz * (x - ax)) || 1, run: run[i] + (run[i + 1] - run[i]) * t, i, t, past: (i === road.length - 2 && f > 1) || (i === 0 && f < 0) ? (f - t) * Math.sqrt(l2) : 0, off: Math.abs(ux * (z - az) - uz * (x - ax)) / Math.sqrt(l2) }; }
      }
    }
    return out && out.d <= reach ? out : null;
  };
  return { near, run, length: run[run.length - 1] };
}

/** Metres from the middle to the edge where near() found `n`. A piste says it at every point of its road, [x, y, z, half, …]; a road is `half` wide all along */
export const edgeOf = (road, n, half = 0) => (road[n.i].length > 3 ? road[n.i][3] + (road[n.i + 1][3] - road[n.i][3]) * n.t : half);

/** Metres of soft snow beyond the edge, on the side of `n`: [x, y, z, half, left height, right height, soft left, soft right] says it for each side, otherwise it is `beside` everywhere */
export const softOf = (road, n, beside) => { const q = n.side > 0 ? 7 : 6; return road[n.i].length > 6 ? road[n.i][q] + (road[n.i + 1][q] - road[n.i][q]) * n.t : beside; };

/** On a piste `wide` and `close` count from its edge, on a road from its middle.
 *  box: [x0, z0, x1, z1] in whole FARs. Returns { blocks: [{ from, to, squares: [[i, j], …] }], of(i, j) → block or -1, part(i, j), cut(I, J) } */
export function cut(road, { box, wide = 60, long = 400, close = 12, id = 0 }) {
  const index = roadIndex(road); const reach = wide + (road[0].length > 3 ? Math.max(...road.map((p) => p[3])) : 0); const count = Math.max(1, Math.round(index.length / long)); const each = index.length / count;
  const blocks = Array.from({ length: count }, (_, k) => ({ route: id, from: k * each, to: (k + 1) * each, squares: [] })); const own = new Map(); const fine = new Map(); const K = (i, j) => i * 65536 + j; const touched = new Set(); const Q = FAR / BIG;
  for (let j = box[1] / BIG; j < box[3] / BIG; j++) for (let i = box[0] / BIG; i < box[2] / BIG; i++) {
    const n = index.near((i + 0.5) * BIG, (j + 0.5) * BIG, reach); if (!n) continue; const d = n.d - edgeOf(road, n); if (d > wide) continue; const k = Math.min(count - 1, Math.floor(n.run / each));
    own.set(K(i, j), k); fine.set(K(i, j), d < close + BIG * 0.71 ? PART : ROUGH); blocks[k].squares.push([i, j]); touched.add(K(Math.floor(i / Q), Math.floor(j / Q)));
  }
  return { box, index, blocks, reach, of: (i, j) => own.get(K(i, j)) ?? -1, part: (i, j) => fine.get(K(i, j)) ?? 1, cut: (I, J) => touched.has(K(I, J)) };
}

// Triangles of one square whose sides carry more points than its inside. sides: parts of the north (-z), east, south, west edge, each a multiple of `part`.
// point(x, z) gives the number of a corner, middle(a, b, c, d, x, z) that of a point inside one cell.
function patch(x0, z0, size, part, sides, point, middle, idx) {
  const s = size / part;
  for (let b = 0; b < part; b++) for (let a = 0; a < part; a++) {
    const x = x0 + a * s; const z = z0 + b * s; const more = [b ? 1 : sides[0] / part, a < part - 1 ? 1 : sides[1] / part, b < part - 1 ? 1 : sides[2] / part, a ? 1 : sides[3] / part];
    const p = point(x, z); const q = point(x + s, z); const r = point(x, z + s); const t = point(x + s, z + s);
    if (more.every((m) => m === 1)) { idx.push(p, r, q, q, r, t); continue; }
    const rim = []; const along = (n, fx, fz) => { for (let k = 1; k < n; k++) rim.push(point(fx(k / n), fz(k / n))); };
    rim.push(p); along(more[3], () => x, (f) => z + s * f); rim.push(r); along(more[2], (f) => x + s * f, () => z + s); rim.push(t); along(more[1], () => x + s, (f) => z + s * (1 - f)); rim.push(q); along(more[0], (f) => x + s * (1 - f), () => z);
    const c = middle(p, q, r, t, x + s / 2, z + s / 2); rim.forEach((v, k) => idx.push(c, v, rim[(k + 1) % rim.length]));
  }
}
const AROUND = [[0, -1], [1, 0], [0, 1], [-1, 0]];      // north, east, south, west

/** The coarse sheet: { points: [x, z, …], index, ranges: [[start, count], …] of each block's squares }. Where a point is a middle, `mid` holds its four corners. */
export function farSheet(c) {
  const points = []; const mid = new Map(); const known = new Map(); const index = []; const Q = FAR / BIG; const [x0, z0, x1, z1] = c.box;
  const point = (x, z) => { const k = `${x},${z}`; let n = known.get(k); if (n === undefined) { n = points.length / 2; points.push(x, z); known.set(k, n); } return n; };
  const middle = (p, q, r, t, x, z) => { const n = points.length / 2; points.push(x, z); mid.set(n, [p, q, r, t]); return n; };
  const inside = (I, J) => I >= x0 / FAR && J >= z0 / FAR && I < x1 / FAR && J < z1 / FAR; const lists = c.blocks.map(() => []); const rest = [];
  // the points on a side between two squares of 16: as many as the finer of the two has when both are drawn finely, if they can be drawn differently
  const side = (i, j, [a, b]) => (c.of(i, j) === c.of(i + a, j + b) ? 1 : Math.max(c.part(i, j), c.part(i + a, j + b)));
  for (let J = z0 / FAR; J < z1 / FAR; J++) for (let I = x0 / FAR; I < x1 / FAR; I++) {
    if (!c.cut(I, J)) {
      // its neighbours may be cut into squares of 16, whose own sides may carry finer points still
      const sides = AROUND.map(([a, b]) => (inside(I + a, J + b) && c.cut(I + a, J + b) ? (Array.from({ length: Q }, (_, k) => { const i = I * Q + (a ? (a > 0 ? Q : -1) : k); const j = J * Q + (b ? (b > 0 ? Q : -1) : k); return c.part(i, j); }).some((p) => p > 1) ? Q * PART : Q) : 1));
      patch(I * FAR, J * FAR, FAR, 1, sides, point, middle, rest); continue;
    }
    for (let j = J * Q; j < (J + 1) * Q; j++) for (let i = I * Q; i < (I + 1) * Q; i++) {
      const sides = AROUND.map((d) => side(i, j, d)); const [ai, aj] = [i - I * Q, j - J * Q];
      // beside a whole square of 64 with a finely divided side
      AROUND.forEach(([a, b], n) => { const out = (a < 0 && ai === 0) || (a > 0 && ai === Q - 1) || (b < 0 && aj === 0) || (b > 0 && aj === Q - 1); if (out && inside(I + a, J + b) && !c.cut(I + a, J + b)) { let any = false; for (let k = 0; k < Q; k++) any ||= c.part(a ? i : I * Q + k, b ? j : J * Q + k) > 1; if (any) sides[n] = PART; } });
      const k = c.of(i, j); patch(i * BIG, j * BIG, BIG, 1, sides, point, middle, k < 0 ? rest : lists[k]);
    }
  }
  const ranges = lists.map((l) => { const at = index.length; for (const v of l) index.push(v); return [at, l.length]; }); const at = index.length; for (const v of rest) index.push(v);
  return { points, mid, index, ranges, rest: [at, rest.length] };
}

/** The fine ground of block k: { points: [x, z, …], mid, index }, on the same points along its rim as the coarse sheet. */
export function blockSheet(c, k) {
  const points = []; const mid = new Map(); const known = new Map(); const index = []; const Q = FAR / BIG;
  const point = (x, z) => { const key = `${x},${z}`; let n = known.get(key); if (n === undefined) { n = points.length / 2; points.push(x, z); known.set(key, n); } return n; };
  const middle = (p, q, r, t, x, z) => { const n = points.length / 2; points.push(x, z); mid.set(n, [p, q, r, t]); return n; };
  for (const [i, j] of c.blocks[k].squares) {
    const part = c.part(i, j);
    const sides = AROUND.map(([a, b]) => { let p = Math.max(part, c.part(i + a, j + b)); const I = Math.floor((i + a) / Q); const J = Math.floor((j + b) / Q); if (!c.cut(I, J)) p = PART; return p; });
    patch(i * BIG, j * BIG, BIG, part, sides, point, middle, index);
  }
  return { points, mid, index };
}
