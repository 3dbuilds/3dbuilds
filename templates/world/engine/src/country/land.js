// Open country with a road through it, for games in which one drives or rides. Everything is worked out from numbers, there are no files.
// No imports, so it runs in Node too (rules.js asks it whether a road is any good). Metres; x to the east, z to the south, y up.
//   makeCountry(level, { half, grade }) → { meta, height, walk, near, road, length, run, at, yaw, spawn, end, gates, sight, wild }
// level: { road: [[x, z], …] the bends, hills: metres, gates: how many, sight: { at, height }, seed, … }
// half: half the width of the road; grade: the steepest it may climb (0.08: 8 in 100). The road follows the ground, evened out.
const SIZE = 760; const CELL = 2; const REACH = 40; const STEP = 2; export const ROAM = 24;      // metres beside the road one may go
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// a smooth line through the bends (Catmull-Rom), then one point every STEP metres
function line(p) {
  const fine = []; const at = (i) => p[Math.min(p.length - 1, Math.max(0, i))];
  for (let i = 0; i < p.length - 1; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; const n = Math.max(2, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1])));
    for (let k = 0; k < n; k++) { const t = k / n; fine.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3))); }
  }
  fine.push(p[p.length - 1]); const out = [fine[0]]; let left = STEP;
  for (let i = 1; i < fine.length; i++) {
    let [x, z] = fine[i - 1]; const [bx, bz] = fine[i]; let l = Math.hypot(bx - x, bz - z);
    while (l >= left) { const k = left / l; x += (bx - x) * k; z += (bz - z) * k; out.push([x, z]); l -= left; left = STEP; } left -= l;
  }
  return out;
}

// the hills before there was a road: long waves over each other, laid out by the seed
function hillsOf({ hills, seed }) {
  const r = (n) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return (v - Math.floor(v)) * 6.283; }; const [a, b, c, d, e, f] = [1, 2, 3, 4, 5, 6].map(r);
  return (x, z) => hills * (0.5 * Math.sin(x / 92 + a) * Math.cos(z / 108 + b) + 0.32 * Math.sin(x / 51 - z / 63 + c) + 0.18 * Math.cos(z / 37 + x / 88 + d)) + Math.min(1, hills / 8) * (0.35 * Math.sin(x / 13 + e) * Math.cos(z / 11 + f));
}

export function makeCountry(level, { half = 3, grade = 0.08 } = {}) {
  const wild = hillsOf(level); const way = line(level.road); const n = way.length; const length = (n - 1) * STEP;
  // the road's height: the hills, evened out over about 60 metres, and nowhere steeper than `grade`
  let up = way.map(([x, z]) => wild(x, z));
  for (let k = 0; k < 3; k++) { const w = 7; up = up.map((_, i) => { let s = 0; let m = 0; for (let q = -w; q <= w; q++) { const j = Math.min(n - 1, Math.max(0, i + q)); s += up[j]; m++; } return s / m; }); }
  for (let k = 0; k < 40; k++) { const most = grade * STEP; let moved = 0; for (let i = 1; i < n; i++) { const d = up[i] - up[i - 1]; const over = Math.abs(d) - most; if (over > 1e-4) { const s = (Math.sign(d) * over) / 2; up[i] -= s; up[i - 1] += s; moved = Math.max(moved, over); } } if (moved < 1e-3) break; }
  { const most = grade * STEP; for (let i = 1; i < n; i++) up[i] = Math.min(up[i - 1] + most, Math.max(up[i - 1] - most, up[i])); }
  const road = way.map(([x, z], i) => [x, up[i], z]);

  const nx = SIZE / CELL + 1; const ny = nx; const originX = -SIZE / 2; const originZ = SIZE / 2; const meta = { nx, ny, cell: CELL, originX, originZ };
  const near = new Float32Array(nx * ny).fill(99); const level_ = new Float32Array(nx * ny); const span = Math.ceil(REACH / CELL);
  for (let q = 0; q < n - 1; q++) {
    const [ax, ay, az] = road[q]; const [bx, by, bz] = road[q + 1]; const ci = Math.round((ax - originX) / CELL); const cj = Math.round((originZ - az) / CELL);
    for (let j = Math.max(0, cj - span); j <= Math.min(ny - 1, cj + span); j++) for (let i = Math.max(0, ci - span); i <= Math.min(nx - 1, ci + span); i++) {
      const x = originX + i * CELL; const z = originZ - j * CELL; const ux = bx - ax; const uz = bz - az; const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz)));
      const d = Math.hypot(x - ax - ux * t, z - az - uz * t); const c = j * nx + i; if (d < near[c]) { near[c] = d; level_[c] = ay + (by - ay) * t; }
    }
  }
  const height = new Float32Array(nx * ny); const walk = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = j * nx + i; const on = 1 - smooth(half + 2.4, REACH - 4, near[c]); height[c] = level_[c] * on + wild(originX + i * CELL, originZ - j * CELL) * (1 - on); }
  // one may leave the road a little, but not where it is steep, and never up to the edge of the ground
  for (let j = 2; j < ny - 2; j++) for (let i = 2; i < nx - 2; i++) { const c = j * nx + i; const slope = Math.hypot(height[c + 1] - height[c - 1], height[c + nx] - height[c - nx]) / (2 * CELL); walk[c] = near[c] < half + 2 || (near[c] < half + ROAM && slope < 0.45) ? 1 : 0; }

  const at = (m) => { const f = Math.min(n - 1.001, Math.max(0, m / STEP)); const i = Math.floor(f); return road[i].map((v, k) => v + (road[i + 1][k] - v) * (f - i)); };
  const yaw = (m, reach = 4) => { const a = at(m - reach); const b = at(m + reach); return Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])); };
  const land = { meta, height, walk, near, road, length, at, yaw, wild }; const START = 14; const END = length - 16; const [sx, sz] = level.sight.at;
  return { ...land, half, start: START, end: END, spawn: { position: at(START), yaw: yaw(START) }, gates: Array.from({ length: level.gates }, (_, i) => START + ((END - START) * (i + 1)) / (level.gates + 1)),
    sight: { position: [sx, ground(land, sx, sz) - 1, sz], height: level.sight.height } };
}

// the height between the points of the grid, as the engine's Heightmap works it out; beyond the grid the hills go on
export function sample({ meta, height }, x, z) {
  const fi = Math.min(Math.max((x - meta.originX) / meta.cell, 0), meta.nx - 1.001); const fj = Math.min(Math.max((meta.originZ - z) / meta.cell, 0), meta.ny - 1.001);
  const i = Math.floor(fi); const j = Math.floor(fj); const u = fi - i; const v = fj - j; const n = j * meta.nx + i;
  return (height[n] * (1 - u) + height[n + 1] * u) * (1 - v) + (height[n + meta.nx] * (1 - u) + height[n + meta.nx + 1] * u) * v;
}
// land.horizon: true says that wild() knows the real land out to the horizon (about 3,600 metres from the middle): then no hills are made up on top of it
export function ground(land, x, z) {
  if (Math.abs(x) < SIZE / 2 && Math.abs(z) < SIZE / 2) return sample(land, x, z);
  if (land.horizon) { const y = land.wild(x, z); if (!Number.isFinite(y)) throw new Error(`land.horizon: wild() has no height at ${x.toFixed(0)}, ${z.toFixed(0)}. It has to answer everywhere out to the horizon, about 4,300 metres each way`); return y; }
  const r = Math.hypot(x, z); const a = Math.atan2(x, -z); const ridge = 0.5 + 0.5 * Math.sin(a * 5 + 0.6) * Math.cos(a * 3 - 1.1) + 0.22 * Math.sin(a * 13 + r * 0.004);
  return land.wild(x, z) + smooth(420, 1000, r) * (22 + 40 * ridge) + smooth(950, 2600, r) * (60 + 130 * (0.5 + 0.5 * Math.sin(a * 4 - 0.5)) + 34 * Math.sin(a * 11 + 2));
}

/** What is wrong with a road, as [{ at, say }]. bend: the tightest curve that can be driven, metres; long: [least, most]. */
export function roadFaults(level, { half, grade, bend = 16, long = [300, 2400] }) {
  const out = []; const no = (at, say) => out.push({ at, say }); const p = level.road;
  p.forEach((a, i) => { const b = p[i - 1]; if (b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 20) no(`level.road.${i}`, 'is less than 20 metres from the bend before it'); });
  if (out.length) return out;
  const { road, length, sight, near, meta, at, ...rest } = makeCountry(level, { half, grade });
  if (length < long[0] || length > long[1]) no('level.road', `is ${length.toFixed(0)} metres long, it must be ${long[0]} to ${long[1]}`);
  let tight = Infinity; let where = null; const k = 4;
  for (let i = k; i < road.length - k; i++) { const [a, b, c] = [road[i - k], road[i], road[i + k]]; const [x1, z1, x2, z2] = [b[0] - a[0], b[2] - a[2], c[0] - b[0], c[2] - b[2]]; const turn = Math.abs(Math.atan2(x1 * z2 - z1 * x2, x1 * x2 + z1 * z2)); const r = (k * STEP) / Math.max(1e-6, turn); if (r < tight) { tight = r; where = b; } }
  if (tight < bend) no('level.road', `bends too sharply near ${where[0].toFixed(0)}, ${where[2].toFixed(0)}: a curve of ${tight.toFixed(0)} metres, at least ${bend} is needed`);
  let close = null; for (let i = 0; i < road.length && !close; i += 4) for (let j = i + 40; j < road.length; j += 4) if (Math.hypot(road[i][0] - road[j][0], road[i][2] - road[j][2]) < 45) { close = road[i]; break; }
  if (close) no('level.road', `comes back to itself near ${close[0].toFixed(0)}, ${close[2].toFixed(0)}: two parts must be 45 metres apart`);
  const [x, , z] = sight.position; const gap = Math.min(...road.map((q) => Math.hypot(q[0] - x, q[2] - z))); if (gap < 22) no('level.sight.at', `is ${gap.toFixed(0)} metres from the road, it must be 22 or more`);
  const e = at(rest.end); const far = Math.hypot(e[0] - x, e[2] - z); if (far > 160) no('level.sight.at', `is ${far.toFixed(0)} metres from the end of the road, it must be 160 or less`);
  let hidden = false; const top = sight.position[1] + sight.height * 0.75; for (let t = 0.03; t < 0.95; t += 0.01) if (sample({ meta, height: rest.height }, e[0] + (x - e[0]) * t, e[2] + (z - e[2]) * t) > e[1] + 1.6 + (top - e[1] - 1.6) * t) hidden = true;
  if (hidden) no('level.sight', 'cannot be seen from the end of the road, a hill hides it');
  return out;
}
