// Skies for other weather out of the clear one: clouds worked out in the computer and laid before the photographed blue, so sun and picture agree as they do there. No photograph of clouds, nothing to download.
//   node tools/sky/make_weather.mjs <cloudy | overcast> <out folder> [width 8192]      needs dwebp and cwebp (libwebp)
// A ray goes out for every point of the picture through a layer of air some kilometres up; where the air is wet it takes light away, and what the cloud shows is the light that comes to it from the sun through the rest of the cloud.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

const RAD = Math.PI / 180; const EARTH = 6371; const N = 96;
// kilometres; cover: about 0 … 1 of the sky; worn: how ragged the edges are; thick: how fast light is lost in a cloud, per kilometre; sun, sky: light on it; blue: what is left of the photographed blue between the clouds; size: kilometres from cloud to cloud
export const WEATHERS = {
  cloudy: { from: 1.6, to: 2.8, cover: 0.46, thick: 26, size: 2.5, worn: 0.3, sun: [2.7, 2.6, 2.45], sky: [0.34, 0.4, 0.5], free: 11, blue: 1, seed: 4 },
  overcast: { from: 1.2, to: 2.3, cover: 1.02, thick: 7, size: 3.4, worn: 0.34, sun: [1.5, 1.5, 1.5], sky: [0.3, 0.325, 0.36], free: 0, blue: 0.4, seed: 9 },
};
const SUN = [215.0, 28.3];      // in clear-high.webp (engine/src/kit/settings.js, SKIES)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)); const ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Two cubes of numbers that repeat: large round heaps, and the small ones on their edges */
function cubes(seed) {
  const hash = (x, y, z, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(s + seed * 31, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const value = (u, v, w, n, s) => { const [x, y, z] = [u * n, v * n, w * n]; const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]; const [a, b, c] = [x - i, y - j, z - k].map((t) => t * t * (3 - 2 * t)); let out = 0; for (let q = 0; q < 8; q++) { const [p, r, t] = [q & 1, (q >> 1) & 1, q >> 2]; out += hash((i + p) % n, (j + r) % n, (k + t) % n, s) * (p ? a : 1 - a) * (r ? b : 1 - b) * (t ? c : 1 - c); } return out; };
  const heaps = (u, v, w, n, s) => { const [x, y, z] = [u * n, v * n, w * n]; const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]; let d = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const [p, q, r] = [(i + a + n) % n, (j + b + n) % n, (k + c + n) % n]; const e = (i + a + hash(p, q, r, s) - x) ** 2 + (j + b + hash(p, q, r, s + 7) - y) ** 2 + (k + c + hash(p, q, r, s + 13) - z) ** 2; if (e < d) d = e; } return 1 - Math.min(1, Math.sqrt(d)); };
  const large = new Float32Array(new SharedArrayBuffer(N ** 3 * 4)); const small = new Float32Array(new SharedArrayBuffer(N ** 3 * 4));
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const [u, v, w] = [x / N, y / N, z / N]; const i = (z * N + y) * N + x; const soft = value(u, v, w, 4, 1) * 0.55 + value(u, v, w, 8, 2) * 0.3 + value(u, v, w, 16, 3) * 0.15; const h = heaps(u, v, w, 5, 4) * 0.62 + heaps(u, v, w, 10, 5) * 0.26 + heaps(u, v, w, 20, 6) * 0.12; large[i] = soft * 0.5 + h * 0.5; small[i] = heaps(u, v, w, 6, 8) * 0.55 + heaps(u, v, w, 12, 9) * 0.3 + heaps(u, v, w, 24, 10) * 0.15; }
  return { large, small };
}
const read = (cube, x, y, z) => { x = (x - Math.floor(x)) * N; y = (y - Math.floor(y)) * N; z = (z - Math.floor(z)) * N; const i = x | 0; const j = y | 0; const k = z | 0; const a = x - i; const b = y - j; const c = z - k; const i1 = (i + 1) % N; const j0 = (j % N) * N; const j1 = ((j + 1) % N) * N; const k0 = (k % N) * N * N; const k1 = ((k + 1) % N) * N * N; const l = i % N;
  return ((cube[k0 + j0 + l] * (1 - a) + cube[k0 + j0 + i1] * a) * (1 - b) + (cube[k0 + j1 + l] * (1 - a) + cube[k0 + j1 + i1] * a) * b) * (1 - c) + ((cube[k1 + j0 + l] * (1 - a) + cube[k1 + j0 + i1] * a) * (1 - b) + (cube[k1 + j1 + l] * (1 - a) + cube[k1 + j1 + i1] * a) * b) * c; };

/** Rows of the picture: how much of the blue behind is left and what the clouds add, four numbers a point */
function rows({ kind, w, h, from, to, large, small }) {
  const W = WEATHERS[kind]; const out = new Float32Array((to - from) * w * 4); const az = SUN[0] * RAD; const el = SUN[1] * RAD; const s = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; const deep = W.to - W.from;
  // wet or not, 0 … 1. A cloud has a flat foot and a round head
  const wet = (x, up, z, fine) => { const t = (up - W.from) / deep; if (t <= 0 || t >= 1) return 0; const k = 1 / (W.size * 4); const over = read(large, x * k * 0.31 + 0.2, 0.5, z * k * 0.31); let v = read(large, x * k, up * k * 1.5, z * k) + (over - 0.45) * 0.5; const shape = kind === 'overcast' ? ease(0, 0.12, t) * ease(1, 0.5, t) : ease(0, 0.08, t) * ease(1, 0.2, t); v = v - (0.72 - W.cover * 0.36) - (1 - shape) * 0.28; if (v <= 0) return 0; if (fine) { const f = read(small, x * k * 4.3, up * k * 4.3, z * k * 4.3) * 0.62 + read(small, x * k * 13.7 + 0.3, up * k * 13.7, z * k * 13.7) * 0.38; v -= (1 - f) * W.worn * (1 - Math.min(1, v * 3.2)) - W.worn * 0.32; if (v <= 0) return 0; } return Math.min(1, v * 7); };
  const shell = (up, dy) => { const b = EARTH * dy; return Math.sqrt(b * b + 2 * EARTH * up + up * up) - b; };
  for (let r = from; r < to; r++) for (let c = 0; c < w; c++) {
    const e = (1 - (r + 0.5) / h) * Math.PI / 2; const a = ((c + 0.5) / w) * Math.PI * 2; const d = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; const near = shell(W.from, d[1]); const far = Math.min(shell(W.to, d[1]), near + 14); const steps = 64; const step = (far - near) / steps; const jolt = (((Math.imul(r, 1973) ^ Math.imul(c, 9277)) >>> 0) % 997) / 997;
    const cos = d[0] * s[0] + d[1] * s[1] + d[2] * s[2]; const g = (k) => (1 - k * k) / (1 + k * k - 2 * k * cos) ** 1.5; const glow = 0.5 * Math.min(3.2, g(0.62)) + 0.62 * g(-0.12); const gap = W.free ? ease(Math.cos(W.free * 1.7 * RAD), Math.cos(W.free * 0.6 * RAD), cos) : 0;
    let left = 1; let R = 0; let G = 0; let B = 0;
    for (let i = 0; i < steps && left > 0.01; i++) {
      const t = near + (i + jolt) * step; const x = d[0] * t; const z = d[2] * t; const up = d[1] * t + (x * x + z * z) / (2 * EARTH); let v = wet(x, up, z, true) * (1 - gap); if (v <= 0) continue;
      let before = 0; let l = 0.05; for (let q = 0, m = 0; q < 6; q++) { m += l; before += wet(x + s[0] * m, up + s[1] * m, z + s[2] * m, q < 2) * l; l *= 1.75; }
      const T = before * W.thick; const lit = (Math.exp(-T) + 0.42 * Math.exp(-T * 0.22) + 0.16 * Math.exp(-T * 0.06)) * (1 - 0.75 * Math.exp(-v * 5)) * glow; const high = clamp((up - W.from) / deep); const under = 0.42 + 0.58 * high;
      const gone = 1 - Math.exp(-v * W.thick * step); const k = left * gone; R += k * (W.sun[0] * lit + W.sky[0] * under); G += k * (W.sun[1] * lit + W.sky[1] * under); B += k * (W.sun[2] * lit + W.sky[2] * under); left *= 1 - gone;
    }
    const air = Math.exp(-near / 42); const q = ((r - from) * w + c) * 4; out[q] = R * air; out[q + 1] = G * air; out[q + 2] = B * air; out[q + 3] = 1 - (1 - left) * air;      // far clouds go under in the haze
  }
  return out;
}

if (!isMainThread) { parentPort.postMessage(rows(workerData)); } else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, out, width = '8192'] = process.argv.slice(2); if (!WEATHERS[kind] || !out) { console.error(`node tools/sky/make_weather.mjs <${Object.keys(WEATHERS).join(' | ')}> <out folder> [width]`); process.exit(1); }
  const home = resolve(dirname(fileURLToPath(import.meta.url)), '../..'); const clear = ['engine/public/sky', '../../engine/public/sky'].map((p) => join(home, p, 'clear-high.webp')).find((p) => { try { readFileSync(p); return true; } catch { return false; } }); const tmp = mkdtempSync(join(tmpdir(), 'sky-'));
  try {
    execFileSync('dwebp', ['-quiet', '-ppm', clear, '-o', join(tmp, 'clear.ppm')]); const ppm = readFileSync(join(tmp, 'clear.ppm')); const head = /^P6\s+(\d+)\s+(\d+)\s+255\s/.exec(ppm.subarray(0, 40).toString('latin1')); const [bw, bh] = [Number(head[1]), Number(head[2])]; const blue = ppm.subarray(head[0].length);
    const w = Number(width); const h = w / 4; const { large, small } = cubes(WEATHERS[kind].seed); const parts = Math.max(1, Math.min(8, availableParallelism() - 2)); const cut = Array.from({ length: parts * 4 + 1 }, (_, i) => Math.round((i * h) / (parts * 4))); const done = []; let next = 0;
    await Promise.all(Array.from({ length: parts }, async () => { while (next < parts * 4) { const i = next++; done[i] = await new Promise((ok, no) => { const k = new Worker(new URL(import.meta.url), { workerData: { kind, w, h, from: cut[i], to: cut[i + 1], large, small } }); k.once('message', ok); k.once('error', no); }); } }));
    const linear = (v) => { const c = v / 255; const e = Math.min(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, 0.95); return e / (1 - e); }; const LIN = Float32Array.from({ length: 256 }, (_, v) => linear(v)); const back = (v) => { const e = v / (1 + v); return 255 * (e <= 0.0031308 ? e * 12.92 : 1.055 * e ** (1 / 2.4) - 0.055); };
    const { blue: share } = WEATHERS[kind]; const grey = [0.5, 0.53, 0.57]; const bytes = Buffer.alloc(w * h * 3); let row = 0;
    for (const part of done) for (let q = 0; q < part.length; q += 4) { const p = q / 4; const x = p % w; const y = row + Math.floor(p / w); const at = (Math.min(bh - 1, Math.floor(((y + 0.5) / h) * bh)) * bw + Math.floor(((x + 0.5) / w) * bw)) * 3; const noise = (Math.random() - 0.5) * 1.1; for (let c = 0; c < 3; c++) bytes[(y * w + x) * 3 + c] = clamp(Math.round(back((LIN[blue[at + c]] * share + grey[c] * (1 - share)) * part[q + 3] + part[q + c]) + noise), 0, 255); if (p === part.length / 4 - 1) row += part.length / 4 / w; }
    const file = join(tmp, 'sky.ppm'); writeFileSync(file, Buffer.concat([Buffer.from(`P6\n${w} ${h}\n255\n`), bytes]));
    for (const [name, wide, q] of [['high', 8192, 72], ['mid', 4096, 72], ['low', 2048, 66]]) { const to = Math.min(w, wide); execFileSync('cwebp', ['-quiet', '-m', '6', '-q', String(q), '-resize', String(to), String(to / 4), file, '-o', join(out, `${kind}-${name}.webp`)]); }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}
