// The sea near a coast, as numbers (no three.js, so it can be tested in Node): for every cell how far it is to the land, and whether that
// land is a beach, where waves run out on a wide strip, or rock, where they break in a narrow one.
// height(x, z): the ground above the sea; box [x0, z0, x1, z1], cell: metres. Returns { data (two bytes a cell: distance, beach), nx, nz }
export const REACH = 200;                                      // metres kept; the byte is the square root, so the first metres are fine
export const encode = (d) => Math.round(Math.sqrt(Math.min(1, d / REACH)) * 255);
export const decode = (b) => (b / 255) ** 2 * REACH;
export function shoreMap({ height, box: [x0, z0, x1, z1], cell = 4, beach = 2.2 }) {
  const nx = Math.max(2, Math.round((x1 - x0) / cell) + 1); const nz = Math.max(2, Math.round((z1 - z0) / cell) + 1); const n = nx * nz; const h = new Float32Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = height(x0 + i * cell, z0 + j * cell);
  // the nearest cell of land, handed on from cell to cell in two sweeps
  const near = new Int32Array(n).fill(-1); for (let k = 0; k < n; k++) if (h[k] > 0) near[k] = k;
  const far = (k, i, j) => { if (k < 0) return Infinity; const a = (k % nx) - i; const b = Math.floor(k / nx) - j; return a * a + b * b; };
  const pass = (from, to, by, off) => { for (let j = from; j !== to; j += by) for (const dir of [1, -1]) for (let i = dir > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += dir) { const k = j * nx + i; let d = far(near[k], i, j); for (const [a, b] of [[-dir, 0], ...off]) { const p = i + a; const q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const m = near[q * nx + p]; const e = far(m, i, j); if (e < d) { d = e; near[k] = m; } } } };
  pass(0, nz, 1, [[0, -1], [-1, -1], [1, -1]]); pass(nz - 1, -1, -1, [[0, 1], [-1, 1], [1, 1]]);
  // how steeply the land rises behind the edge: its mean height within some 14 m
  const r = Math.max(1, Math.round(14 / cell)); const flat = new Map(); const low = (k) => { let v = flat.get(k); if (v === undefined) { const i = k % nx; const j = Math.floor(k / nx); let s = 0; let c = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const p = i + a; const q = j + b; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const y = h[q * nx + p]; if (y > 0) { s += y; c++; } } v = c > r * 2 ? Math.max(0, Math.min(1, 1.4 - s / c / beach)) : 0; flat.set(k, v); } return v; };
  // beach runs over into rock little by little, or the surf would change along a straight line
  let share = new Float32Array(n); for (let k = 0; k < n; k++) share[k] = near[k] < 0 ? 0 : low(near[k]);
  const w = Math.max(1, Math.round(24 / cell)); const blur = (src, step, lines, len, go) => { const out = new Float32Array(n); for (let q = 0; q < lines; q++) { const o = q * step; let sum = 0; for (let i = -w; i <= w; i++) sum += src[o + Math.max(0, i) * go]; for (let i = 0; i < len; i++) { out[o + i * go] = sum / (w * 2 + 1); sum += src[o + Math.min(len - 1, i + w + 1) * go] - src[o + Math.max(0, i - w) * go]; } } return out; };
  for (let t = 0; t < 2; t++) share = blur(blur(share, nx, nz, nx, 1), 1, nx, nz, nx);
  const data = new Uint8Array(n * 2); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; const m = near[k]; data[k * 2] = m < 0 ? 255 : encode(Math.sqrt(far(m, i, j)) * cell); data[k * 2 + 1] = Math.round(share[k] * 255); }
  return { data, nx, nz };
}

// a small square of open water that repeats without a seam: slopes along x and z, a lace of foam, and (alpha) soft patches. Bytes, 128 is level
export function ripples({ size = 256, waves = 72, seed = 5, wind = 0.6 } = {}) {
  let s = seed; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); const T = Math.PI * 2; const list = [];
  while (list.length < waves) { const kx = Math.round((rnd() - 0.5) * 44); const kz = Math.round((rnd() - 0.5) * 44); const k = Math.hypot(kx, kz); if (k < 2) continue; const along = Math.abs(Math.cos(Math.atan2(kz, kx) - wind)); if (rnd() > 0.15 + 0.85 * along * along) continue; list.push([kx, kz, 1 / k ** 1.05, rnd() * T]); }
  const lace = Array.from({ length: 26 }, () => { const a = rnd() * T; const k = 2 + rnd() * 9; return [Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), rnd() * T]; });
  const wave = new Float32Array(size); for (let i = 0; i < size; i++) wave[i] = Math.sin((i / size) * T); const at = (kx, kz, i, j, ph) => wave[(((kx * i + kz * j + Math.round((ph / T) * size)) % size) + size) % size];
  const sx = new Float32Array(size * size); const sz = new Float32Array(size * size); const f = new Float32Array(size * size); const soft = new Float32Array(size * size); let v = 0;
  const clouds = [[1, 1, 1], [2, -1, 0.9], [-1, 2, 0.9], [3, 1, 0.7], [1, -3, 0.7], [3, -3, 0.5], [4, 2, 0.45], [-2, 5, 0.4], [5, 4, 0.3]].map(([a, b, k]) => [a, b, k, rnd() * T]);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) { const o = j * size + i; for (const [kx, kz, a, p] of list) { const c = at(kx, kz, i, j, p) * a; sx[o] += c * kx; sz[o] += c * kz; } let q = 0; let w = 0; lace.forEach(([kx, kz, p], n) => { const c = at(kx, kz, i, j, p); if (n % 2) q += c; else w += c; }); f[o] = 1 - Math.min(1, Math.min(Math.abs(q), Math.abs(w)) / 2.4); let y = 0; for (const [kx, kz, k, p] of clouds) y += at(kx, kz, i, j, p) * k; soft[o] = y; v += sx[o] ** 2 + sz[o] ** 2; }
  const g = 1 / Math.sqrt(v / (size * size)); const data = new Uint8Array(size * size * 4); const b = (x) => Math.max(0, Math.min(255, Math.round(128 + x * 42)));      // a mean slope of 1 becomes 42
  for (let o = 0; o < size * size; o++) data.set([b(sx[o] * g), b(sz[o] * g), Math.round(f[o] * 255), Math.max(0, Math.min(255, Math.round(128 + soft[o] * 52)))], o * 4);
  return { data, size };
}
