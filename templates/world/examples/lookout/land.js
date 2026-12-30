// The ground of the sample: a small made-up hill with a path to a lookout. Everything is worked out from numbers, there are no files.
// No imports, so it can be tested in Node. Metres; x to the east, z to the south, y up.
//   makeLand(level) → { meta, height, walk, near, route, length, spawn, lookout, stone, around }      near: metres to the middle of the path
// level: that part of change.json, which says where the path runs and how high the hill is
// meta, height and walk are what the engine's Heightmap takes: row j lies at z = originZ - j * cell.
const W = 200; const D = 150; const CELL = 1;
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

const HALF = 1.6;                                    // metres to each side that are quite level

// a smooth line through the bends (Catmull-Rom), one point about every metre
function line(p) {
  const out = []; const at = (i) => p[Math.min(p.length - 1, Math.max(0, i))];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; const n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]));
    for (let k = 0; k < n; k++) { const t = k / n; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
  }
  out.push(p[p.length - 1]); return out;
}

// the hill without the path, with slow uneven waves so that it does not look turned on a lathe
const shape = ({ at, height, wide, deep }) => (x, z) => {
  const waves = 0.5 * Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) + 0.25 * Math.sin(x * 0.23 - z * 0.19);
  const hill = height * Math.exp(-(((x - at[0]) / wide) ** 2) - ((z - at[1]) / deep) ** 2);          // in the sample it hides the north until one is round it
  const terrace = 12 * Math.exp(-(((x + 14) / 42) ** 2) - ((z + 12) / 20) ** 2);
  const drop = 16 * smooth(-28, -52 - 700 * smooth(60, 500, Math.abs(x)), z);                                              // the ground falls away behind the lookout
  return 1 + hill + terrace * 0.8 + waves - drop;
};

export function makeLand(level) {
  const { start, top, sight } = level; const wild = shape(level.hill); const way = line(level.path); const far = [0];
  for (let i = 1; i < way.length; i++) far.push(far[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
  const long = far[far.length - 1]; const levelAt = (m) => start + (top - start) * smooth(0, 1, m / long);
  const nx = W / CELL + 1; const ny = D / CELL + 1; const originX = -W / 2; const originZ = D / 2;
  const height = new Float32Array(nx * ny); const walk = new Uint8Array(nx * ny); const near = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = originX + i * CELL; const z = originZ - j * CELL; let best = Infinity; let k = 0;
    way.forEach(([a, b], q) => { const d = Math.hypot(a - x, b - z); if (d < best) { best = d; k = q; } });
    const on = 1 - smooth(HALF + 0.8, 17, best); const n = j * nx + i;
    height[n] = levelAt(far[k]) * on + wild(x, z) * (1 - on); near[n] = best;
  }
  // one may leave the path a little, but not where it is steep, and never up to the edge of the ground
  for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) {
    const n = j * nx + i; const slope = Math.hypot(height[n + 1] - height[n - 1], height[n + nx] - height[n - nx]) / (2 * CELL);
    walk[n] = near[n] <= HALF + 0.8 || (near[n] < 7 && slope < 0.55) ? 1 : 0;
  }
  const meta = { nx, ny, cell: CELL, originX, originZ };
  const land = { meta, height, walk, near }; const on = ([x, z]) => [x, sample(land, x, z), z];
  const route = way.map(on); const last = route[route.length - 1];
  return { ...land, route, length: long, spawn: { position: route[2], yaw: Math.atan2(route[2][0] - route[8][0], route[2][2] - route[8][2]) }, lookout: last,
    around: around(wild), stone: { position: [sight.at[0], sample(land, ...sight.at) - 1, sight.at[1]], height: sight.height } };      // the sight: a tall stone in the valley to the north
}

// the height between the points of the grid, as the engine's Heightmap works it out
export function sample({ meta, height }, x, z) {
  const fi = Math.min(Math.max((x - meta.originX) / meta.cell, 0), meta.nx - 1.001); const fj = Math.min(Math.max((meta.originZ - z) / meta.cell, 0), meta.ny - 1.001);
  const i = Math.floor(fi); const j = Math.floor(fj); const u = fi - i; const v = fj - j; const n = j * meta.nx + i;
  return (height[n] * (1 - u) + height[n + 1] * u) * (1 - v) + (height[n + meta.nx] * (1 - u) + height[n + meta.nx + 1] * u) * v;
}

// the land all round, as far as one sees: the same ground, and hills that begin a good way off. Only for the eye, nobody gets there
const around = (wild) => (x, z) => {
  const r = Math.hypot(x, z); const a = Math.atan2(x, -z);                              // a: 0 is north
  const ridge = 0.5 + 0.5 * Math.sin(a * 5 + 0.6) * Math.cos(a * 3 - 1.1) + 0.22 * Math.sin(a * 13 + r * 0.004);
  const near = smooth(170, 620, r) * (14 + 26 * ridge); const back = smooth(600, 1900, r) * (40 + 95 * (0.5 + 0.5 * Math.sin(a * 4 - 0.5)) + 26 * Math.sin(a * 11 + 2));
  const roll = smooth(110, 260, r) * (3 * Math.sin(x * 0.019 + 1) * Math.cos(z * 0.023) + 1.4 * Math.sin(x * 0.047 - z * 0.031));
  return wild(x, z) + near + back + roll;
};
