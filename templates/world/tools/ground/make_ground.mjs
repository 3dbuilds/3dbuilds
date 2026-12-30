// The fine detail of photographed ground, for a long road with `photo: true` (engine/src/country/photo.js).
//   node tools/ground/make_ground.mjs <folder with the photographs> <folder to write to>        needs ffmpeg and cwebp
// Only light and dark is taken, not the colour: the game's own colours stay, so one file serves a green meadow and a bare pass. What is larger than a part of the picture is evened out,
// or one would see the picture come again and again. The pictures stand one under the other in one grey file, because a picture in colour would mix its channels when it is made small.
import { execFileSync } from 'node:child_process'; import { mkdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';

// all from Poly Haven, CC0. even: pixels (of 1024) beyond which light and dark are evened out; spread: how strong the detail comes out
const LAYERS = [['withered_grass', 60, 0.13], ['gravelly_sand', 60, 0.12], ['worn_rock_natural_01', 60, 0.12], ['rock_face_03', 230, 0.14], ['rock_boulder_cracked', 120, 0.14]];
const [, , from, to] = process.argv; if (!to) { console.error('node tools/ground/make_ground.mjs <photographs> <out>'); process.exit(1); }
const names = (n) => [`${n}_diff_2k.jpg`, `${n}_diff_1k.jpg`, `${n}-d.jpg`, `${n}_d.jpg`];
const S = 1024;
function read(n) { let last; for (const f of names(n)) try { return Float32Array.from(execFileSync('ffmpeg', ['-v', 'error', '-i', join(from, f), '-vf', `scale=${S}:${S}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }), (v) => ((v + 0.5) / 255) ** 2.2); } catch (e) { last = e; } throw last; }
// a soft average that goes on over the edges, since the pictures do
function soft(a, r) { let q = a; for (let pass = 0; pass < 3; pass++) for (const [step, line] of [[1, S], [S, 1]]) { const out = new Float32Array(S * S); for (let l = 0; l < S; l++) { let sum = 0; const at = (i) => q[l * line + ((i + S * 4) % S) * step]; for (let i = -r; i <= r; i++) sum += at(i); for (let i = 0; i < S; i++) { out[l * line + i * step] = sum / (2 * r + 1); sum += at(i + r + 1) - at(i - r); } } q = out; } return q; }
const all = Buffer.alloc(S * S * LAYERS.length);
LAYERS.forEach(([n, even, spread], k) => {
  const a = read(n); const wide = soft(a, Math.round(even / 2)); const d = a.map((v, i) => Math.log(v / wide[i])); let m = 0; for (const v of d) m += v; m /= d.length; let s = 0; for (const v of d) s += (v - m) ** 2; s = Math.sqrt(s / d.length);
  const out = d.map((v) => Math.min(1, Math.max(0, 0.5 + ((v - m) / s) * spread))); let mean = 0; for (const v of out) mean += v; mean /= out.length; for (let i = 0; i < out.length; i++) all[k * S * S + i] = Math.round(Math.min(1, Math.max(0, out[i] + 0.5 - mean)) * 255);
});
mkdirSync(to, { recursive: true }); const raw = join(tmpdir(), `ground-${process.pid}.pgm`); writeFileSync(raw, Buffer.concat([Buffer.from(`P5\n${S} ${S * LAYERS.length}\n255\n`), all]));
try { for (const [name, size, q] of [['ground.webp', S, 50], ['ground-low.webp', S / 2, 55]]) execFileSync('cwebp', ['-quiet', '-q', String(q), '-m', '6', '-resize', String(size), String(size * LAYERS.length), raw, '-o', join(to, name)]); } finally { rmSync(raw); }
