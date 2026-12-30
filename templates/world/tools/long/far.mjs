// The mountains on the horizon of a long road, out of a few numbers: scenery.far in change.json. Called by cut_long.mjs; writes no file itself.
//   "far": { "high": 1800, "from": 5000, "around": [290, 80] }      metres over the road, metres from it where they begin, between which bearings (clockwise; left out: all round)
// Where heights.mjs knows the land, that is what one sees; the made-up mountains stand where it says nothing more, and before that only where they are higher.
import { measure, rings } from '../../engine/src/kit/rings.js';

const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TO = 48000;      // metres to the last ring
const HIDDEN = 260;           // metres the far land goes on under the near one

/** Metres beyond the edge of the box, below 0 inside it */
export const beyondBox = ([x0, z0, x1, z1], x, z) => { const [a, b] = [Math.max(x0 - x, x - x1), Math.max(z0 - z, z - z1)]; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
/** Ranges with crests, side valleys and lower hills before them, 0 … 1. seed: a whole number */
export function range(seed) {
  const dot = (i, j) => { let h = Math.imul(i + seed * 101, 374761393) ^ Math.imul(j - seed * 37, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1; };
  const soft = (x, z) => { const i = Math.floor(x); const j = Math.floor(z); const u = ease(0, 1, x - i); const v = ease(0, 1, z - j); return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v; };
  return (x, z) => {
    const [a, b] = [x + 1500 * soft(x / 5200, z / 5200 + 40), z + 1500 * soft(x / 5200 + 70, z / 5200)]; let [u, v] = [a / 6800, b / 6800]; let y = 0; let all = 0; let size = 1; let last = 1;
    for (let k = 0; k < 6; k++) { const r = (1 - Math.min(1, Math.sqrt(soft(u, v) ** 2 + 0.0015) * 1.7)) ** 1.6; y += size * r * last; all += size; last = Math.min(1, 0.25 + r * 1.1); size *= 0.48; [u, v] = [u * 1.92 + v * 0.62 + 3.1, v * 1.92 - u * 0.62 + 7.7]; }
    return (y / all) * (0.62 + 0.38 * (0.5 + 0.9 * soft(x / 15000 + 9, z / 15000)));
  };
}
/** Mountains as frost and ice leave them, 0 … 1: sharp crests that meet in summits, side ridges between gullies, single groups that stand out and gaps between them. seed: a whole number */
export function peaks(seed, wide = 5200, octaves = 7) {
  const turn = (i, j) => { let h = Math.imul(i + seed * 101, 374761393) ^ Math.imul(j - seed * 37, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 1103515245); return (((h ^ (h >>> 15)) >>> 0) / 4294967296) * Math.PI * 2; };
  // slopes strewn over a grid, evened out between them: about -0.7 … 0.7, and 0 along winding lines, which are the crests
  const waves = (x, z) => { const i = Math.floor(x); const j = Math.floor(z); const [a, b] = [x - i, z - j]; const g = (p, q) => { const w = turn(i + p, j + q); return Math.cos(w) * (a - p) + Math.sin(w) * (b - q); }; const [u, v] = [a, b].map((t) => t * t * t * (t * (t * 6 - 15) + 10)); return (g(0, 0) * (1 - u) + g(1, 0) * u) * (1 - v) + (g(0, 1) * (1 - u) + g(1, 1) * u) * v; };
  return (x, z) => {
    let [u, v] = [(x + 1100 * waves(x / 4700, z / 4700 + 40) + 260 * waves(x / 1150 + 5, z / 1150)) / wide, (z + 1100 * waves(x / 4700 + 70, z / 4700) + 260 * waves(x / 1150, z / 1150 + 9)) / wide]; let y = 0; let all = 0; let size = 1; let last = 1;
    for (let k = 0; k < octaves; k++) { const r = (1 - Math.min(1, Math.abs(waves(u, v)) * 2.1)) ** 2; y += size * r * last; all += size; last = Math.min(1, r * 1.5 + 0.12); size *= 0.52; [u, v] = [u * 1.62 + v * 1.18 + 3.1, v * 1.62 - u * 1.18 + 7.7]; }
    if (octaves < 7) return y / all;
    const massif = ease(-0.45, 0.62, waves(x / 9300 + 9, z / 9300) + 0.35 * waves(x / 3700 + 31, z / 3700)); const up = 1.3 * ((y / all) * (0.32 + 0.68 * massif) + 0.12 * massif) ** 1.2; return up < 0.8 ? up : 0.8 + 0.2 * (1 - Math.exp((0.8 - up) / 0.2));      // runs out towards 1, never cut off flat
  };
}
/** How much of the mountains stands at a bearing, 0 … 1 */
export const sector = (around) => { if (!around) return () => 1; const turn = (v) => ((v % 360) + 360) % 360; const wide = turn(around[1] - around[0]) || 360; return (bearing) => { const q = turn(bearing - around[0]); return q <= wide ? 1 : 1 - ease(0, 14, Math.min(q - wide, 360 - q)); }; };

/** far: scenery.far; box: of the near land; dem(x, z): metres above the sea or NaN; road: [[x, y, z] …] → { lie, heights: Int16Array of quarter metres } */
/** made: the land was made up, not measured: then its slopes get ridges and gullies of their own as well, for a made-up mountain is smooth */
export function farOf(far, { box, dem, road, seed = 1, made = false }) {
  const [x0, z0, x1, z1] = box; const lie = rings({ centre: [(x0 + x1) / 2, (z0 + z1) / 2], from: Math.round(Math.min(x1 - x0, z1 - z0) / 2 - 120), to: TO, grow: 1.044 }); const [cx, cz] = lie.centre; const n = lie.around;
  const base = Math.min(...road.map((q) => q[1])); const shape = peaks(far.seed ?? seed); const part = sector(far.around); const rough = made ? peaks((far.seed ?? seed) + 50, 1500, 5) : null; const known = new Float64Array(n).fill(base); const heard = new Uint8Array(n).fill(1); const begin = far.from ?? 5000;
  // measure asks ring by ring, from the inside out, so the last height known in every direction is at hand
  let k = 0; const heights = measure(lie, (x, z) => {
    const i = k++ % n; const d = beyondBox(box, x, z); let y = heard[i] ? dem(x, z) : NaN; if (Number.isFinite(y)) known[i] = y; else if (d > 0) { heard[i] = 0; if (known[i] > base) known[i] += (base - known[i]) * 0.045; y = known[i]; } else y = known[i];
    if (d < 0) return y - 4 + Math.max(d, -HIDDEN) * 0.05;      // it dips under the near land
    const share = part((Math.atan2(x - cx, -(z - cz)) * 180) / Math.PI) * ease(begin * 0.75, begin * 1.7 + 1500, d); if (rough) { const up = ease(40, 420, y - base) * ease(150, 1600, d) * (1 - share); if (up > 0) y += (rough(x, z) - 0.32) * 260 * up; }
    if (share > 0) y = Math.max(y, y + (base + far.high * shape(x, z) - y) * share);
    return Math.max(-8000, Math.min(8000, y));
  });
  return { lie, heights, shape: 2 };      // shape: which mountains these are, for the game to draw them (kit/peaks.js); road.json from before has none
}
