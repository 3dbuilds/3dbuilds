// Cuts a long way into the files the game loads piece by piece (engine/src/long).
//   node tools/long/cut_long.mjs <route.json> <heights.mjs> <folder> [--half 3] [--smooth 60] [--things things.mjs] [--road road.json] [--kind road] [--beside 9] [--steep 0.45] [--grade 8]
// --half        metres from the middle to the edge
// --beside      metres beyond the edge where one may still go (9; on a piste 15, soft snow)
// --steep       up to which slope one may walk there: 0.45 is 45 metres up in 100
// --grade       the steepest the road may be, in metres up per 100 along it. Needed for hairpins on a mountainside: between two bends the land falls faster than any road does.
//               Two legs of a road may lie 25 metres apart, one 25 metres above the other, middle to middle: between them stands a face of rock, and beside both the ground is level for 3 metres
// --kind piste  a slope to ski down: the land keeps its own shape, nothing is evened out and nothing painted, and steep ground beside it is open to a ride that manages it
//               (`steep` of the vehicle). It may be wider here and narrower there: a third number at a point of route.json, [x, z, half]; between two points it changes evenly.
//               The soft snow too: [x, z, half, left, right], metres on the left and on the right as one goes down, 0 for none. null in any place: as the option says
// route.json    { "routes": [{ "id": 0, "points": [[x, z], …] }] }: metres, x to the east, z to the south, in the direction one travels. The first route is used
// heights.mjs   export default (x, z) => metres above the sea, at any point of the land. It has to answer up to 1,300 metres beside the road; further out,
//               up to 5.5 kilometres, NaN means "not known" and plain hills are put there
// things.mjs    export default ({ block, squares, random, near, high, add }) => { … add('tree' | 'stone' | 'grass' | 'clump' | 'flowers' | 'fern' | 'log' | 'roots', x, z, size) … }, called once for every block; near(x, z): metres to the middle of the road; edge(x, z): metres to its edge, below 0 on it;
//               foot(x, z): 0 to 1, how much the place lies at the foot of a face of rock, where broken stone belongs
//               export const forest = ({ box, random, near, high, add }) => { … add(x, z, size) … }, the trees further off, outside the blocks (near is more than 60 metres there)
// What change.json beside the land folder says about banks and about mountains on the horizon (scenery.banks, scenery.far; process/scenery.md) is cut in too: no option needed for it
// Writes far.bin.gz, <k>.bin.gz, road.json (what the game needs to know: place.js hands it to openLong) and list.json (what each block weighs).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { blockSheet, cut, edgeOf, FAR, farSheet } from '../../engine/src/long/cut.js';
import { beyond, RINGS } from '../../engine/src/long/beyond.js';
import { blockPoints, farPoints, write } from '../../engine/src/long/pack.js';
import { BACK, banksOf, behindBank } from '../../engine/src/kit/cutting.js';
import { farOf } from './far.mjs';

const RIM = 1200;      // metres of land beside the road in squares of 64; beyond it, rings (engine/src/long/beyond.js)
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Heights no steeper than `most` (metres per metre) at points `gap` metres apart, as near to the given ones as that allows */
export function noSteeper(up, most, gap = 4) {
  const pass = (list, sign) => { const out = list.map((v) => v * sign); for (let i = 1; i < out.length; i++) out[i] = Math.min(out[i], out[i - 1] + most * gap); for (let i = out.length - 2; i >= 0; i--) out[i] = Math.min(out[i], out[i + 1] + most * gap); return out.map((v) => v * sign); };
  const [low, high] = [pass(up, 1), pass(up, -1)]; return low.map((v, i) => (v + high[i]) / 2);
}
const REACH = 38;      // metres beside the road the land is led to it
/** Does the road come back so close beside itself that the land between belongs to both? */
export const comesBack = (road) => road.some((p, i) => { for (let j = i + 8; j < road.length; j++) { const d = Math.hypot(road[j][0] - p[0], road[j][2] - p[2]); if (d < REACH * 2 && (j - i) * 4 > d * 3 && (j - i) * 4 > 60) return true; } return false; });
/** The land beside a road that comes back: every piece of road within reach draws it towards its own height, the nearer the more, and right beside the road it alone counts.
 *  With the nearest piece only, the height would jump where one leg becomes nearer than the other */
export function between(road, land, near, half) {
  const CELL = 16; const cells = new Map(); const flat = half + 3;
  for (let i = 0; i < road.length - 1; i++) for (const t of [0.25, 0.75]) { const q = [0, 1, 2].map((n) => road[i][n] + (road[i + 1][n] - road[i][n]) * t); const k = Math.floor(q[0] / CELL) * 65536 + Math.floor(q[2] / CELL); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
  const R = Math.ceil(REACH / CELL);
  return (x, z) => {
    const n = near(x, z, REACH + 6); const y = land(x, z); if (!n) return y; if (n.d <= flat) return road[n.i][1] + (road[n.i + 1][1] - road[n.i][1]) * n.t;
    let sum = y; let all = 1; const [ci, cj] = [Math.floor(x / CELL), Math.floor(z / CELL)];
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const q of cells.get((ci + a) * 65536 + cj + b) || []) { const d = Math.hypot(q[0] - x, q[2] - z); if (d >= REACH) continue; const e = Math.max(1e-6, ease(flat, REACH, d)); const w = (1 - e) / e / 4; sum += w * q[1]; all += w; }
    return sum / all;
  };
}
/** points: [[x, z], …]; dem(x, z). The road: a point every 4 metres, its height evened out over `smooth` metres; the land runs into it from both sides. */
export function prepare(points, dem, { half = 3, smooth = 60, rim = RIM, kind = 'road', beside, steep, grade, wide = kind === 'piste' ? Math.max(40, (beside ?? 15) + 15) : 60, long = 400, close = kind === 'piste' ? beside ?? 15 : 12, banks = null } = {}) {
  if (!['road', 'piste'].includes(kind)) throw new Error(`--kind ${kind}: there is road and piste`);
  const piste = kind === 'piste'; if (!piste && points.some((p) => p.length > 2)) throw new Error('A width at a point of the route, [x, z, half], is for a piste: add --kind piste');
  for (const [name, v, most] of [['--half', half, 60], ['--beside', beside, 40], ['--steep', steep, 3], ['--grade', grade, 30], ...points.map((p, i) => [`the width at point ${i} of the route`, p[2], 60])]) if (v != null && !(v > 0 && v <= most)) throw new Error(`${name} is ${v}, it has to be more than 0 and at most ${most}`);
  points.forEach((p, i) => [3, 4].forEach((q) => { if (p[q] != null && !(p[q] >= 0 && p[q] <= 40)) throw new Error(`the soft snow at point ${i} of the route is ${p[q]}, it has to be 0 to 40`); }));
  const even = [points[0].slice(0, 2)]; const halves = [points[0][2] ?? half]; let left = 4; for (let i = 1; i < points.length; i++) { let [x, z] = points[i - 1]; const [bx, bz] = points[i]; let l = Math.hypot(bx - x, bz - z); const all = l; const [ha, hb] = [points[i - 1][2] ?? half, points[i][2] ?? half]; while (l >= left) { x += ((bx - x) * left) / l; z += ((bz - z) * left) / l; even.push([x, z]); l -= left; halves.push(hb + ((ha - hb) * l) / all); left = 4; } left -= l; }
  // a point of route.json without a number takes the option's; between two points everything changes evenly
  const softs = piste && points.some((p) => p[3] != null || p[4] != null) ? [] : null; if (softs) close = Math.max(...points.flatMap((p) => [p[3] ?? beside ?? 15, p[4] ?? beside ?? 15])); if (softs) wide = Math.max(wide, close + 15);
  if (softs) { const run = [0]; for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); let i = 1; even.forEach((_, k) => { while (i < points.length - 1 && run[i] < k * 4) i++; const t = Math.min(1, (k * 4 - run[i - 1]) / (run[i] - run[i - 1] || 1)); softs.push([3, 4].map((q) => { const [a, b] = [points[i - 1][q] ?? beside ?? 15, points[i][q] ?? beside ?? 15]; return Math.round((a + (b - a) * t) * 100) / 100; })); }); }
  const known = (x, z) => { const y = dem(x, z); if (!Number.isFinite(y)) throw new Error(`No height at ${x.toFixed(0)}, ${z.toFixed(0)}. The elevation data has to cover the whole land.`); return y; };
  let up = even.map(([x, z]) => known(x, z)); const w = Math.max(1, Math.round(smooth / 8)); for (let turn = 0; turn < (piste ? 0 : 2); turn++) up = up.map((_, i) => { let s = 0; let n = 0; for (let q = Math.max(0, i - w); q <= Math.min(up.length - 1, i + w); q++) { s += up[q]; n += 1; } return s / n; });
  if (grade && !piste) up = noSteeper(up, grade / 100);
  const r2 = (v) => Math.round(v * 100) / 100; // a piste: [x, y, z, half, height at its left edge, at its right edge], for what stands on both sides
  const sides = (i) => { const [ax, az] = even[Math.max(0, i - 1)]; const [bx, bz] = even[Math.min(even.length - 1, i + 1)]; const l = Math.hypot(bx - ax, bz - az) || 1; const d = halves[i] + 1.5; const [x, z] = even[i]; return [-1, 1].map((s) => r2(known(x - ((bz - az) / l) * d * s, z + ((bx - ax) / l) * d * s))); };
  const road = even.map(([x, z], i) => [r2(x), r2(up[i]), r2(z), ...(piste ? [r2(halves[i]), ...sides(i), ...(softs ? softs[i] : [])] : [])]); const most = piste ? Math.max(...road.map((q) => q[3])) : half; const xs = road.map((p) => p[0]); const zs = road.map((p) => p[2]);
  const box = [Math.floor((Math.min(...xs) - rim) / FAR), Math.floor((Math.min(...zs) - rim) / FAR), Math.ceil((Math.max(...xs) + rim) / FAR), Math.ceil((Math.max(...zs) + rim) / FAR)].map((v) => v * FAR); const c = cut(road, { box, wide, long, close });
  const back = !piste && comesBack(road); const level = piste ? known : back ? between(road, known, c.index.near, half) : (x, z) => { const n = c.index.near(x, z, 40); const y = known(x, z); if (!n) return y; const on = 1 - ease(half + 2, 38, n.d); return (road[n.i][1] + (road[n.i + 1][1] - road[n.i][1]) * n.t) * on + y * (1 - on); };
  // a bank: behind it the land stands higher than the road (kit/cutting.js)
  if (banks?.length) { if (piste) throw new Error('scenery.banks: a slope to ski down has none; they are for roads'); for (const [i, b] of banks.entries()) { if (b.to > c.index.length) throw new Error(`scenery.banks.${i}.to: the road is ${Math.round(c.index.length)} metres long`); const s = b.side === 'left' ? -1 : 1; for (let m = b.from; m <= b.to; m += 8) { const k = Math.min(road.length - 2, Math.round(m / 4)); const [p, q] = [road[k], road[k + 1]]; const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; for (const o of [half + 14, half + 30, half + 45]) { const n = c.index.near(p[0] - ((q[2] - p[2]) / l) * o * s, p[2] + ((q[0] - p[0]) / l) * o * s, 60); if (n && Math.abs(n.run - m) > 100) throw new Error(`scenery.banks.${i}: at metre ${Math.round(m)} another piece of the road (metre ${Math.round(n.run)}) lies too close behind the bank. Let it end before the bend, or take the other side`); } } } }
  const bankAt = banks?.length ? banksOf(banks) : null; const high = !bankAt ? level : (x, z) => { const y = level(x, z); const n = c.index.near(x, z, 92); return n ? behindBank(bankAt, n, road[n.i][1] + (road[n.i + 1][1] - road[n.i][1]) * n.t, y, half) : y; };
  const slope = (x, z) => { const a = (high(x + 1, z) - high(x - 1, z)) / 2; const b = (high(x, z + 1) - high(x, z - 1)) / 2; const l = Math.hypot(a, 1, b); return [-a / l, 1 / l, -b / l]; };
  const out = beyond(box, dem, Math.max(...road.map((q) => q[1]))); const own = { ...(piste && { kind }), ...(back && { back }), ...(bankAt && { banks }), ...((piste || beside !== undefined) && { beside: beside ?? 15 }), ...(steep !== undefined && { steep }) };
  // a weak phone gets the soft snow beside a wide piste in coarse squares: another sheet, far-low.bin
  if (piste && most > 25) own.low = { close: 0 }; if (piste) { const heavy = (d) => Math.max(...d.blocks.map((_, k) => blockSheet(d, k).index.length / 3)); own.ground = { fine: heavy(c), low: own.low ? heavy(cut(road, { box, wide, long, ...own.low })) : heavy(c) }; }
  const onBank = (x, z) => { const n = bankAt && c.index.near(x, z, half + BACK + 2); return Boolean(n) && n.d > half + 1 && n.d < half + BACK + 0.4 && bankAt(n.run, n.side).on > 0.05; };      // on its face nothing stands
  return { onBank, road: { road, box, wide, long, close, half: most, beyond: out.heights, ...own }, cut: c, high, slope, madeUp: out.madeUp };
}
const KINDS = ['tree', 'stone', 'grass', 'clump', 'flowers', 'fern', 'log', 'roots'];      // from clump on: engine/src/country/undergrowth.js, size 1 as in nature
/** 0 to 1: how much a point lies at the foot of a face, where broken stone gathers: flat itself, and within 7 metres the land stands well above it */
export function footOf(high) {
  return (x, z) => { const y = high(x, z); let most = 0; for (let n = 0; n < 8; n++) { const [a, b] = [Math.cos((n * Math.PI) / 4), Math.sin((n * Math.PI) / 4)]; for (const r of [3, 7]) most = Math.max(most, (high(x + a * r, z + b * r) - y) / r); } if (most < 0.8) return 0; const own = Math.hypot(high(x + 1, z) - high(x - 1, z), high(x, z + 1) - high(x, z - 1)) / 2; return ease(0.8, 1.6, most) * (1 - ease(0.6, 1, own)); };
}
/** What stands on the land: { blocks: [buffer …], counts: [[trees, stones, tufts, and those of undergrowth.js if there are any] …], forest: buffer, ranges: [[first, count] …] of every block's trees in it } */
export function layOut({ default: lay, forest }, { cut: c, high, road, onBank = () => false }) {
  let q = 1; const random = () => ((q = (q * 16807) % 2147483647) / 2147483647); const near = (x, z) => c.index.near(x, z)?.d ?? 999; const edge = (x, z) => { const n = c.index.near(x, z); return n ? n.d - edgeOf(road.road, n, road.half) : 999; }; const foot = footOf(high); const trees = []; const ranges = []; const counts = [];
  const blocks = c.blocks.map((b, k) => {
    q = 7919 * (k + 1); const out = KINDS.map(() => []); const mine = new Set(b.squares.map(([i, j]) => `${i},${j}`));
    lay({ block: k, squares: b.squares.map(([i, j]) => [i * 16, j * 16]), random, near, edge, high, foot, add(kind, x, z, size) { const n = KINDS.indexOf(kind); if (n < 0) throw new Error(`things.mjs: there is no "${kind}". There are: ${KINDS.join(', ')}`); if (!mine.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`)) throw new Error(`things.mjs: ${kind} at ${Math.round(x)}, ${Math.round(z)} is outside the squares of block ${k}`); if ((n < 2 || kind === 'log') && edge(x, z) < size * (n ? 0.5 : 0.1)) throw new Error(`things.mjs: a ${kind} stands on the road at ${Math.round(x)}, ${Math.round(z)}`); if (onBank(x, z)) return; out[n].push([n, x, high(x, z) - (n ? 0.02 : 0.15), z, random() * 6.283, size]); } });
    ranges.push([trees.length, out[0].length]); trees.push(...out[0]); const many = out.map((l) => l.length); while (many.length > 3 && !many.at(-1)) many.pop(); counts.push(many); return new Float32Array(out.flat(2)).buffer;
  });
  q = 4177; forest?.({ box: road.box, random, near, edge, high, add(x, z, size) { if (c.of(Math.floor(x / 16), Math.floor(z / 16)) < 0) trees.push([0, x, high(x, z) - 0.3, z, random() * 6.283, size]); } });
  return { blocks, counts, forest: new Float32Array(trees.flat()).buffer, ranges };
}
async function main() {
  const { positionals: [route, heights, folder], values: v } = parseArgs({ allowPositionals: true, options: { things: { type: 'string' }, road: { type: 'string' }, half: { type: 'string', default: '3' }, smooth: { type: 'string', default: '60' }, kind: { type: 'string', default: 'road' }, beside: { type: 'string' }, grade: { type: 'string' }, steep: { type: 'string' } } });
  if (!folder) throw new Error('usage: node tools/long/cut_long.mjs <route.json> <heights.mjs> <folder> [--half 3] [--smooth 60] [--kind piste] [--beside 15] [--steep 0.45] [--grade 8]');
  const { routes } = JSON.parse(readFileSync(route, 'utf8')); const { default: dem } = await import(pathToFileURL(resolve(heights)).href); const beside = join(dirname(resolve(route)), '../change.json'); const scenery = (existsSync(beside) && JSON.parse(readFileSync(beside, 'utf8')).scenery) || {};
  const p = prepare(routes[0].points, dem, { banks: scenery.banks, half: Number(v.half), smooth: Number(v.smooth), kind: v.kind, ...(v.beside && { beside: Number(v.beside) }), ...(v.steep && { steep: Number(v.steep) }), ...(v.grade && { grade: Number(v.grade) }) });
  mkdirSync(folder, { recursive: true }); const put = (name, data) => { const z = gzipSync(new Uint8Array(data), { level: 9 }); writeFileSync(join(folder, `${name}.gz`), z); return { file: `${name}.gz`, bytes: z.length }; };
  const sheet = farSheet(p.cut); const far = { ...put('far.bin', write(farPoints(sheet), p.high, p.slope)), triangles: sheet.index.length / 3 };
  if (p.road.low) { const f = put('far-low.bin', write(farPoints(farSheet(cut(p.road.road, { ...p.road, ...p.road.low }))), p.high, p.slope)); far.low = f; }
  const blocks = p.cut.blocks.map((b, k) => ({ block: k, route: routes[0].id ?? 0, from: Math.round(b.from), to: Math.round(b.to), files: [put(`${k}.bin`, write(blockPoints(p.cut, k), p.high, p.slope))], triangles: blockSheet(p.cut, k).index.length / 3 }));
  if (v.things) {
    const laid = layOut(await import(pathToFileURL(resolve(v.things)).href), p); laid.blocks.forEach((data, k) => { blocks[k].files.push(put(`${k}-things.bin`, data)); blocks[k].things = laid.counts[k]; }); const f = put('forest.bin', laid.forest); far.bytes += f.bytes; far.files = ['far.bin.gz', f.file]; Object.assign(p.road, { counts: laid.counts, forest: laid.ranges });
  }
  if (scenery.far) { const { lie, heights: h, shape } = farOf(scenery.far, { box: p.road.box, dem, road: p.road.road, seed: scenery.seed, made: !existsSync(join(dirname(resolve(heights)), 'elevation.json')) }); const f = put('far-land.bin', h.buffer); far.bytes += f.bytes; far.files = [...(far.files || ['far.bin.gz']), f.file]; p.road.far = { ...scenery.far, lie, shape }; }
  const own = v.road || join(folder, 'road.json'); mkdirSync(dirname(own), { recursive: true }); writeFileSync(own, JSON.stringify(p.road)); writeFileSync(join(folder, 'list.json'), `${JSON.stringify({ metres: Math.round(p.cut.index.length), far, blocks }, null, 1)}\n`);
  const y = p.road.road.map((q) => q[1]); console.log(`${Math.round(p.cut.index.length)} metres of road from ${Math.round(y[0])} to ${Math.round(y.at(-1))} metres above the sea, in ${blocks.length} blocks; ${((far.bytes + blocks.reduce((s, b) => s + b.files.reduce((n, f) => n + f.bytes, 0), 0)) / 1e6).toFixed(2)} MB in all`);
  if (p.madeUp) console.log(`The heights end before the horizon: ${Math.round(p.madeUp * 100)} % of the points between ${RIM / 1000} and ${(RIM + RINGS.at(-1)) / 1000} kilometres beside the road are made up, a plain range of hills. For a real place let heights.mjs answer further out, coarse data is enough.`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().catch((e) => { console.error(e.message); process.exit(1); });
