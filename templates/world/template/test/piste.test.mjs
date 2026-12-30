// A piste on a long way: a slope with its own width, soft snow beside it, and its own shape. And every road that was there before stays what it was, to the byte.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs';
import { prepare } from '../../tools/long/cut_long.mjs'; import { blockPoints, farPoints, write } from '../../engine/src/long/pack.js'; import { blockSheet, cut, farSheet, BIG } from '../../engine/src/long/cut.js'; import { createGround } from '../../engine/src/long/ground.js';
const land = (f) => new URL(`../../examples/downhill/land/${f}`, import.meta.url);

// made with version 0.1.0-dev.82, before there were pistes: files, open ground and triangles of the sample's road, as it is and 2.4 metres narrow
const WAS = { 3: 'd799b03de91bd944086206ddc997edf3c153a7bed99b41a43938954c82c169f0', 2.4: '477fe6d0064061d1de4b287916a21ffc175761b0d89f1e0ae2a00b36c7ee56b7' };
test('a road cut as before gives the same files, the same open ground and the same triangles, byte for byte', async () => {
  const { mountain: height } = await import(land('heights.mjs')); const { routes } = JSON.parse(readFileSync(land('route.json'), 'utf8'));
  for (const half of [3, 2.4]) {
    const p = prepare(routes[0].points, height, { half }); const h = createHash('sha256'); const g = createGround(p.road); h.update(JSON.stringify(p.road)); h.update(new Uint8Array(write(farPoints(farSheet(p.cut)), p.high, p.slope)));
    p.cut.blocks.forEach((_, k) => { const file = write(blockPoints(p.cut, k), p.high, p.slope); h.update(new Uint8Array(file)); const b = g.block(k, file); for (const n of ['walk', 'way', 'wide', 'run', 'index']) h.update(new Uint8Array(b[n].buffer)); }); assert.equal(h.digest('hex'), WAS[half], `half ${half}`);
  }
});
const mid = (z) => Math.sin(z / 260) * 140; const flank = (d) => (d > 18 ? 0.8 * (d - 18) : 0); const dem = (x, z) => 2900 - z * 0.27 + 6 * Math.sin(x / 47) - flank(x - mid(z)); const pts = []; for (let z = 0; z <= 1600; z += 20) pts.push([mid(z), z, z < 800 ? 12 : 30]);
const p = prepare(pts, dem, { kind: 'piste' }); const { road } = p; const g = createGround(road); const blocks = p.cut.blocks.map((_, k) => g.block(k, write(blockPoints(p.cut, k), p.high, p.slope)));
const each = (f) => p.cut.blocks.forEach((b, k) => { let q = 0; for (const [i, j] of b.squares) for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++, q++) f(i * BIG + c * 2, j * BIG + r * 2, blocks[k].walk[q]); });
test('a piste keeps the shape of the land and has its own width at every point', () => {
  assert.equal(road.kind, 'piste'); assert.equal(road.half, 30); assert.equal(road.beside, 15); for (const [x, y, z, half, left, right] of road.road) { assert.ok(Math.abs(y - dem(x, z)) < 0.03); assert.ok(half >= 12 && half <= 30); assert.ok(Number.isFinite(left + right)); } assert.equal(road.road[10][3], 12); assert.equal(road.road.at(-5)[3], 30);
  assert.equal(p.high(3, 500), dem(3, 500));
});
test('open: the piste itself whatever its slope, gentle soft snow for everybody, steep soft snow only for a ride that manages it, and nothing beyond', async () => {
  const { goes, mark } = await import('../../engine/src/steep.js'); const { edgeOf } = await import('../../engine/src/long/cut.js'); const seen = { on: 0, soft: 0, steep: 0, out: 0 };
  each((x, z, w) => { const n = p.cut.index.near(x, z, 120); if (!n || n.past) return; const d = n.d - edgeOf(road.road, n); if (d < 1.9) { seen.on++; assert.equal(w, 1); } else if (d > 15.1) { seen.out++; assert.equal(w, 0); } else if (d > 2.1 && d < 14.9) { if (w === 1) seen.soft++; else { seen.steep++; assert.ok(w > 1); assert.equal(goes(w), false, 'not on foot'); assert.equal(goes(w, 1.2), true); } } });
  for (const [k, n] of Object.entries(seen)) assert.ok(n > 200, `${k}: ${n}`); assert.equal(goes(mark(0.8), 0.8), true); assert.equal(goes(mark(0.86), 0.8), false); assert.equal(goes(0, 9), false); assert.equal(goes(1), true);
});
test('no gap between a piste and the land, in the light sheet for weak phones neither, and that one is lighter', () => {
  const small = { ...road, ...road.low }; assert.deepEqual(road.low, { close: 0 }); assert.ok(road.ground.low < road.ground.fine); assert.equal(prepare(pts.map(([x, z]) => [x, z]), dem, { kind: 'piste', half: 20 }).road.low, undefined, 'a narrow one needs none');
  for (const r of [road, small]) {
    const c = cut(r.road, r); const far = farSheet(c); const fine = c.blocks.map((_, k) => blockSheet(c, k)); for (let round = 0; round < 4; round++) { const edges = new Map(); const add = (s, from, count, tag) => { const name = (i) => (s.mid.has(i) ? `${tag}${i}` : `${s.points[i * 2]},${s.points[i * 2 + 1]}`); for (let i = from; i < from + count; i += 3) for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) { const [m, n] = [name(s.index[i + u]), name(s.index[i + v])]; const k = m < n ? `${m}|${n}` : `${n}|${m}`; edges.set(k, (edges.get(k) || 0) + 1); } };
      add(far, ...far.rest, 'f'); fine.forEach((s, k) => ((k + round) % 2 || round === 3 ? add(s, 0, s.index.length, `b${k}-`) : add(far, ...far.ranges[k], 'f'))); const [x0, z0, x1, z1] = r.box; const open = [...edges].filter(([k, n]) => { if (n === 2) return false; const [a, b] = k.split('|').map((s) => s.split(',').map(Number)); return !(n === 1 && ((a[0] === b[0] && (a[0] === x0 || a[0] === x1)) || (a[1] === b[1] && (a[1] === z0 || a[1] === z1)))); }); assert.equal(open.length, 0, `${open.slice(0, 2)}`); }
  }
});
test('what cannot be is said in words', () => {
  assert.throws(() => prepare(pts, dem), /is for a piste: add --kind piste/); assert.throws(() => prepare(pts, dem, { kind: 'river' }), /there is road and piste/); assert.throws(() => prepare([[0, 0, 80], [0, 99]], dem, { kind: 'piste' }), /width at point 0 of the route is 80/); assert.throws(() => prepare([[0, 0], [0, 99]], dem, { beside: -1 }), /--beside is -1/);
  assert.deepEqual([prepare([[0, 0], [0, 99]], dem, { beside: 12, steep: 0.6 }).road].map(({ beside, steep, kind }) => ({ beside, steep, kind })), [{ beside: 12, steep: 0.6, kind: undefined }]);
});
test('soft snow of its own width at a point, left and right apart; without it nothing changes', async () => {
  const { edgeOf, softOf } = await import('../../engine/src/long/cut.js'); const flat = (x, z) => 2900 - z * 0.2; const line = (more) => Array.from({ length: 41 }, (_, i) => [0, i * 20, 20, ...more(i)]);      // it leads to +z: right is -x
  const plain = prepare(line(() => []), flat, { kind: 'piste' }); assert.equal(plain.road.road[0].length, 6); assert.equal(JSON.stringify(prepare(line(() => [null, null]), flat, { kind: 'piste' }).road), JSON.stringify(plain.road));
  const q = prepare(line((i) => (i < 20 ? [null, 0] : [5, 24])), flat, { kind: 'piste' }); const R = q.road.road; assert.deepEqual(R[10].slice(6), [15, 0]); assert.deepEqual(R.at(-3).slice(6), [5, 24]); assert.equal(q.road.close, 24);
  const g = createGround(q.road); let left = 0; let right = 0; let odd = 0; q.cut.blocks.forEach((b, k) => { const { walk } = g.block(k, write(blockPoints(q.cut, k), q.high, q.slope)); let n = 0; for (const [i, j] of b.squares) for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++, n++) { const [x, z] = [i * BIG + c * 2, j * BIG + r * 2]; const at = q.cut.index.near(x, z, 90); if (!at || at.past) continue; const d = at.d - edgeOf(R, at); assert.equal(Math.sign(-x) || 1, x ? at.side : 1); const soft = softOf(R, at, 15);
    if (d > 2.1 && Math.abs(d - soft) > 0.1 && (walk[n] > 0) !== d < soft) odd++; if (walk[n] && z > 40 && z < 360) { if (x > 0) left = Math.max(left, x - 20); else right = Math.max(right, -x - 20); } } }); assert.equal(odd, 0); assert.equal(left, 14); assert.equal(right, 0);
  assert.throws(() => prepare([[0, 0, 20, 50, 0], [0, 99, 20]], flat, { kind: 'piste' }), /soft snow at point 0 of the route is 50/);
});
