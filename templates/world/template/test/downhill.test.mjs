// The sample for a long road: what lies in its folder is what its land/ gives, and one can ride it from end to end.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { layOut, prepare } from '../../tools/long/cut_long.mjs'; import { farPoints, write } from '../../engine/src/long/pack.js'; import { farSheet } from '../../engine/src/long/cut.js';
const at = (f) => new URL(`../../examples/downhill/${f}`, import.meta.url); const file = (f) => gunzipSync(readFileSync(at(`public/places/downhill/v1/long/${f}.gz`)));
const { default: height } = await import(at('land/heights.mjs')); const things = await import(at('land/things.mjs')); const { routes } = JSON.parse(readFileSync(at('land/route.json'), 'utf8')); const made = JSON.parse(readFileSync(at('land/road.json'), 'utf8')); const p = prepare(routes[0].points, height);
const change = JSON.parse(readFileSync(at('change.json'), 'utf8'));
test('trees and ground agree: no tree on the rock or in the lake, and the road leads through every stretch', async () => {
  const { stretchAt } = await import('../../engine/src/country/stretches.js'); const { stretches, water } = change.level; const laid = layOut(things, p); const F = new Float32Array(laid.forest); const w = 6; let n = 0;
  for (let i = 0; i < F.length; i += w) { const [, x, y, z] = F.subarray(i, i + 4); n += 1; assert.equal(stretchAt(stretches, y + 0.3).cover, 'forest', `${x}, ${z}: ${y}`); assert.ok(y + 0.3 > water.altitude || Math.hypot(x - water.at[0], z - water.at[1]) > water.size); } assert.ok(n > 1000, `${n} trees`);
  assert.deepEqual([...new Set(made.road.map((q) => stretchAt(stretches, q[1]).name))].sort(), stretches.map((s) => s.name).sort());
});

test('the files are those that land/ gives: nobody forgot to cut again', () => {
  const laid = layOut(things, p); assert.deepEqual(made, JSON.parse(JSON.stringify({ ...p.road, counts: laid.counts, forest: laid.ranges })), 'road.json'); const same = (name, data) => assert.ok(Buffer.from(data).equals(file(name)), `${name}: run the command in land/README.md`);
  laid.blocks.forEach((b, k) => same(`${k}-things.bin`, b)); same('forest.bin', laid.forest); same('far.bin', write(farPoints(farSheet(p.cut)), p.high, p.slope));
});
test('the road: downhill on the whole, nowhere too steep or too tight, and dry', () => {
  const R = made.road; const LAKE = { level: change.level.water.altitude }; assert.ok(R[0][1] - R.at(-1)[1] > 200); assert.ok(R.every((q) => q[1] > LAKE.level + 3)); for (let i = 12; i < R.length; i++) { let l = 0; for (let q = i - 11; q <= i; q++) l += Math.hypot(R[q][0] - R[q - 1][0], R[q][2] - R[q - 1][2]); const g = (R[i - 12][1] - R[i][1]) / l; assert.ok(g > -0.05 && g < 0.22, `${i * 4} m: ${g.toFixed(2)}`); }
  for (let i = 4; i < R.length - 4; i++) { const a = Math.atan2(R[i][0] - R[i - 4][0], R[i][2] - R[i - 4][2]); const b = Math.atan2(R[i + 4][0] - R[i][0], R[i + 4][2] - R[i][2]); assert.ok(Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) < 16 / 20, `curve at ${i * 4} m`); }
});
test('a tree on the road, or outside its block, is refused by name', () => {
  const lay = (f) => () => layOut({ default: f }, p); const [x, , z] = made.road[20]; assert.throws(lay(({ block, add }) => { if (!block) add('tree', x, z, 9); }), /a tree stands on the road/); assert.throws(lay(({ add }) => add('tree', 1e5, 0, 9)), /outside the squares of block 0/); assert.throws(lay(({ add }) => add('bush', x, z, 1)), /there is no "bush"/);
});

test('no end of the world: in every direction something far off is as high as the top of the road', () => {
  const top = Math.max(...made.road.map((q) => q[1])); const n = 7; for (let k = 0; k < made.beyond.length; k += n) assert.ok(Math.max(...made.beyond.slice(k, k + n)) > top, `spoke ${k / n}: ${made.beyond.slice(k, k + n)} below ${top}`);
});

test('a long way without stretches, as older games have none, is forest all over', async () => {
  const { bandsOf, grows, stretchAt } = await import('../../engine/src/country/stretches.js'); const { longRules } = await import('../../engine/src/country/rules.js');
  assert.deepEqual(bandsOf(undefined), []); assert.deepEqual(bandsOf([]), []); assert.equal(stretchAt(undefined, 900).cover, 'forest'); assert.ok(grows(undefined, 'trees', 1200, Math.random, 60));
  const { rules, check } = longRules({ people: ['m3'], vehicle: { type: 'group', of: {} } }); assert.equal(rules.level.of.stretches.optional, true); assert.deepEqual(check({ level: { gates: 5 } }), []);
  const two = [{ name: 'Rock', above: 900, cover: 'rock' }, { name: 'Forest', above: 900, cover: 'forest' }]; assert.equal(check({ level: { gates: 5, stretches: two } }).length, 1);
});
