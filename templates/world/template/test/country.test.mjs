// The open country of the driving and the riding sample: whatever its settings make, one can drive it from end to end.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { makeCountry, sample } from '../../engine/src/country/land.js';
import { groundMesh } from '../../engine/src/country/things.js';
import { problems } from '../../engine/src/change.js';
import { load } from '../change.mjs'; import { fileURLToPath } from 'node:url';

for (const name of ['drive', 'cycle']) {
  const at = new URL(`../../examples/${name}/`, import.meta.url); const { game, book } = await load(fileURLToPath(at)); const own = game.values; const { way } = await import(new URL('rules.js', at));
  const faults = (edit) => { const v = structuredClone(own); edit(v); return problems({ ...game, values: v }, book); };
  test(`${name}: its own values pass, on other hills too`, () => { for (const seed of [own.level.seed, 1, 77, 4242]) for (const hills of [0, own.level.hills]) assert.deepEqual(faults((v) => { v.level.seed = seed; v.level.hills = hills; }).filter((f) => f.at !== 'level.sight'), []); });
  test(`${name}: a bad road is named`, () => {
    const says = (edit, words) => { const f = faults(edit); assert.ok(f.some((q) => words.test(q.say)), JSON.stringify(f)); };
    says((v) => { const r = v.level.road; r.splice(2, 0, [r[1][0] + 30, r[1][1] + 40]); }, /too sharply/); says((v) => { v.level.road[1] = [v.level.road[0][0] + 3, v.level.road[0][1]]; }, /less than 20 metres/);
    says((v) => { v.level.road = v.level.road.slice(0, 4).map(([x, z]) => [x / 4, z / 4 ]); }, /metres long|less than 20/); says((v) => { const r = v.level.road; v.level.sight.at = [r[4][0], r[4][1]]; }, /from the road/); says((v) => { v.level.road = [[-300, 0], [300, 0], [300, 60], [250, 60], [-300, 20]]; }, /too sharply|back to itself/);
  });
  const land = makeCountry(own.level, way);
  test(`${name}: the road is no steeper than it may be, and one can stand on all of it`, () => {
    for (let i = 1; i < land.road.length; i++) { const [a, b] = [land.road[i - 1], land.road[i]]; assert.ok(Math.abs(b[1] - a[1]) / Math.hypot(b[0] - a[0], b[2] - a[2]) < way.grade * 1.05); assert.ok(Math.abs(sample(land, b[0], b[2]) - b[1]) < 0.12, `height at ${b}`); assert.equal(land.walk[Math.round((land.meta.originZ - b[2]) / 2) * land.meta.nx + Math.round((b[0] - land.meta.originX) / 2)], 1); }
    assert.equal(land.gates.length, own.level.gates); assert.ok(land.gates.every((m) => m > land.start + 20 && m < land.end - 20));
  });
  test(`${name}: the ground has no holes and no folds, and is where one walks`, () => {
    const g = groundMesh(land, null, 1.2).geometry; const p = g.attributes.position.array; const ix = g.index.array; let area = 0;
    for (let t = 0; t < ix.length; t += 3) { const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]].map((i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); assert.ok(up > 0); area += up / 2; }
    let most = -1e9; for (let i = 0; i < p.length; i += 3) most = Math.max(most, p[i]); assert.ok(Math.abs(area - (2 * most) ** 2) / area < 1e-6, 'covered once');
    for (let i = 0; i < p.length; i += 3) if (Math.abs(p[i]) < 380 && Math.abs(p[i + 2]) < 380 && sample({ meta: land.meta, height: land.near }, p[i], p[i + 2]) < way.half + 2) assert.ok(Math.abs(p[i + 1] - sample(land, p[i], p[i + 2])) < 0.01);
  });
}

test('the ground has no seam: every edge belongs to two triangles, except along its outer rim', async () => {
  for (const name of ['drive', 'cycle']) {
    const at = new URL(`../../examples/${name}/`, import.meta.url); const { game } = await load(fileURLToPath(at)); const { way } = await import(new URL('rules.js', at));
    const g = groundMesh(makeCountry(game.values.level, way), null, 1.2).geometry; const ix = g.index.array; const p = g.attributes.position.array; const far = Math.max(...Array.from({ length: p.length / 3 }, (_, i) => Math.abs(p[i * 3]))); const edges = new Map();
    for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[ix[i], ix[i + 1]], [ix[i + 1], ix[i + 2]], [ix[i + 2], ix[i]]]) { const k = a < b ? `${a},${b}` : `${b},${a}`; edges.set(k, (edges.get(k) || 0) + 1); }
    const rim = (i, j) => [0, 2].some((c) => Math.abs(p[i * 3 + c]) === far && p[i * 3 + c] === p[j * 3 + c]);
    const open = [...edges].filter(([k, n]) => n !== 2 && !rim(...k.split(',').map(Number))); assert.equal(open.length, 0, `${name}: ${open.length} open edges`);
  }
});

test('one is brought back before the ground is closed: from the road outwards one can ride as far as turnBack', async () => {
  const { ROAM } = await import('../../engine/src/country/land.js'); for (const name of ['drive', 'cycle']) {
    const at = new URL(`../../examples/${name}/`, import.meta.url); const { game } = await load(fileURLToPath(at)); const { way } = await import(new URL('rules.js', at)); const l = makeCountry(game.values.level, way); const off = way.half + ROAM - 4; let open = 0; let all = 0;
    for (let n = 0; n < l.near.length; n++) if (l.near[n] > off && l.near[n] < off + 2) { all += 1; open += l.walk[n]; } assert.ok(open / all > 0.9, `${name}: ${open} of ${all}`);
  }
});

test('a lake covers low land inside its edge only: what lies lower further away stays dry and open', async () => {
  const { underWater } = await import('../../engine/src/country/lake.js'); const water = { level: 100, at: [200, 0], size: 50 };
  assert.equal(underWater(water, 210, 10, 98), true); assert.equal(underWater(water, 210, 10, 101), false); assert.equal(underWater(water, 210, 10, 100.2, 0.3), true); assert.equal(underWater(water, 0, 0, 90), false, 'lower than the water, but not in the lake'); assert.equal(underWater(null, 210, 10, 98), false);
});
