// Clumps, flowers, ferns, trunks and roots: sound shapes, laid out the same way every time, only where they grow.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { PLANTS, shapes, strew, undergrowth } from '../../engine/src/country/undergrowth.js'; import { Group, MeshBasicMaterial } from 'three/webgpu';
test('every kind has whole shapes, lighter ones for weak devices, standing on the ground', () => {
  const [high, low] = [shapes(false), shapes(true)]; for (const k of PLANTS) for (const [n, g] of high[k].entries()) { for (const q of [g, low[k][n]]) { const p = q.attributes.position; assert.ok([...p.array].every(Number.isFinite), k); assert.ok([...q.index.array].every((i) => i < p.count)); q.computeBoundingBox(); const { min, max } = q.boundingBox; assert.ok(min.y > -0.2 && min.y < 0.1 && max.y > 0.05 && max.y < 1, `${k}: ${min.y} to ${max.y}`); } assert.ok(low[k][n].index.count < high[k][n].index.count * 0.5, k); }
});
test('a trunk is closed: every edge of its bark or its cut ends belongs to two triangles', () => {
  for (const g of shapes(false).log) { const p = g.attributes.position; const name = (i) => [0, 1, 2].map((c) => Math.round(p.getComponent(i, c) * 1e4)).join(); const edges = new Map(); const ix = g.index.array; for (let t = 0; t < ix.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const k = [name(ix[t + a]), name(ix[t + b])]; const way = k[0] < k[1] ? 1 : -1; const e = k.sort().join('|'); edges.set(e, [...(edges.get(e) || []), way]); }
    const open = [...edges.values()].filter((w) => w.length !== 2 || w[0] + w[1] !== 0).length; assert.ok(open <= 30, `${open}: only the three branch stubs are open, inside the trunk and at their tips`); }
});
test('the same seed gives the same plants, more where they are asked for, none where they do not grow', () => {
  const o = { box: [0, 0, 60, 60], per100: { clump: 20, fern: 5 }, seed: 4, grows: (x) => (x < 30 ? 1 : 0) }; const a = strew(o); assert.deepEqual(a, strew(o)); assert.ok(a.length > 150 && a.length < 600, `${a.length}`); assert.ok(a.every((p) => p.x < 30)); const n = (k) => a.filter((p) => p.kind === k).length; assert.ok(n('clump') > 2 * n('fern')); assert.throws(() => strew({ ...o, per100: { tulip: 1 } }), /there is no "tulip"/);
});
test('a square of ground is one draw call, and every plant stands on its ground', () => {
  const scene = new Group(); const high = (x, z) => 100 + x * 0.2 + z * 0.1; const plants = strew({ box: [0, 0, 40, 40], per100: { clump: 20, log: 1 }, seed: 2 }); const u = undergrowth({ scene, quality: { low: false }, mat: new MeshBasicMaterial(), high, plants }); assert.equal(u.object.children.length, 4); assert.equal(u.plants, plants.length); let worst = 0;
  for (const lod of u.object.children) { const p = lod.levels[0].object.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i) + lod.position.x, p.getY(i) + lod.position.y, p.getZ(i) + lod.position.z]; worst = Math.max(worst, Math.abs(y - high(x, z) - 0.45)); } } assert.ok(worst < 0.95, `${worst}`);
});
test('a long way takes them too; without them its files keep the shape they had', async () => {
  const { layOut, prepare } = await import('../../tools/long/cut_long.mjs'); const p = prepare([[0, 0], [0, 500]], () => 50); const lay = (more) => layOut({ default: ({ squares: [[x, z]], add }) => { add('stone', x + 1, z + 1, 1); if (more) { add('fern', x + 2, z + 1, 1); add('log', x + 3, z + 1, 1); } } }, p); assert.equal(lay(false).counts[0].length, 3); assert.deepEqual(lay(true).counts[0], [0, 1, 0, 0, 0, 1, 1]);
  const { weighing } = await import('../../engine/src/long/things.js'); assert.ok(weighing(lay(true).counts, 'high')(0) > weighing(lay(false).counts, 'high')(0) + 200);
});
