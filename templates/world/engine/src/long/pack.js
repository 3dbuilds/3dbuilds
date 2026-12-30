// The files of a long way: heights and slopes in small whole numbers. Used by the tool that writes them and by the worker that reads them.
//   far.bin        the coarse sheet, every point of farSheet() that is not a middle
//   <k>.bin        block k: 9 × 9 points for each of its squares, in the order of cut()
// Each: heights as Int32 steps from the point before, in centimetres; then the slope as two Int8 (x and z of the normal, 127 = 1).
// They are kept gzipped (<name>.gz): the steps are small, so little of the 32 bits is left.
import { BIG, PART, STEP } from './cut.js';

/** list: [x, z, …]; high(x, z) → metres; slope(x, z) → [nx, ny, nz] */
export function write(list, high, slope) {
  const n = list.length / 2; const out = new ArrayBuffer(n * 6); const h = new Int32Array(out, 0, n); const s = new Int8Array(out, n * 4); let was = 0;
  for (let i = 0; i < n; i++) { const [x, z] = [list[i * 2], list[i * 2 + 1]]; const y = Math.round(high(x, z) * 100); h[i] = y - was; was = y; const v = slope(x, z); s[i * 2] = Math.round(v[0] * 127); s[i * 2 + 1] = Math.round(v[2] * 127); }
  return out;
}
export function read(buffer) {
  const n = buffer.byteLength / 6; const h = new Int32Array(buffer, 0, n); const s = new Int8Array(buffer, n * 4); const high = new Float32Array(n); const normal = new Float32Array(n * 3); let y = 0;
  for (let i = 0; i < n; i++) { y += h[i]; high[i] = y / 100; const a = s[i * 2] / 127; const b = s[i * 2 + 1] / 127; normal[i * 3] = a; normal[i * 3 + 1] = Math.sqrt(Math.max(0.01, 1 - a * a - b * b)); normal[i * 3 + 2] = b; }
  return { high, normal };
}
export const SIDE = PART + 1;
/** The points of block k in the order of its file. */
export function blockPoints(c, k) { const list = []; for (const [i, j] of c.blocks[k].squares) for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) list.push(i * BIG + a * STEP, j * BIG + b * STEP); return list; }
export const farPoints = (sheet) => { const list = []; for (let i = 0; i < sheet.points.length / 2; i++) if (!sheet.mid.has(i)) list.push(sheet.points[i * 2], sheet.points[i * 2 + 1]); return list; };
