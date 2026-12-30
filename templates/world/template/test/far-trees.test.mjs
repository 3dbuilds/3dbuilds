// Trees further off are whole trees, a long road has a proper end, and a road may have no gates.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs'; import * as THREE from 'three/webgpu';
import { gatesOver, plainConifer } from '../../engine/src/country/things.js'; import { thingsOf } from '../../engine/src/long/things.js'; import { seeded } from '../../engine/src/materials.js'; import { countryRules, longRules } from '../../engine/src/country/rules.js';

// how wide the shape is at a height, seen from one side: every triangle cut level at this height
const seen = (g, y, yaw) => {
  const p = g.attributes.position; const ix = g.index.array; let least = Infinity; let most = -Infinity; const c = Math.cos(yaw); const s = Math.sin(yaw);
  for (let i = 0; i < ix.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const [m, n] = [ix[i + a], ix[i + b]]; const [u, v] = [p.getY(m), p.getY(n)]; if ((u - y) * (v - y) > 0 || u === v) continue; const t = (y - u) / (v - u); const at = (p.getX(m) + (p.getX(n) - p.getX(m)) * t) * c + (p.getZ(m) + (p.getZ(n) - p.getZ(m)) * t) * s; least = Math.min(least, at); most = Math.max(most, at); }
  return [least, most];
};
for (const [rings, sides] of [[2, 4], [3, 5], [4, 6], [5, 6]]) test(`a tree further off, ${rings} rings of ${sides}: no gap from the lowest boughs to the tip, from any side`, () => {
  const g = plainConifer(seeded(3), rings, sides); g.computeBoundingBox(); assert.ok(g.boundingBox.min.y < 0.1 && g.boundingBox.max.y > 0.99);
  for (let yaw = 0; yaw < Math.PI; yaw += 0.2) for (let y = 0.12; y < 0.97; y += 0.01) { const [a, b] = seen(g, y, yaw); assert.ok(b - a > 0.012 * (1 - y) + 0.001 && a < 0.01 && b > -0.01, `at ${y.toFixed(2)}, from ${yaw.toFixed(1)}: ${a} to ${b}`); }
  const low = seen(g, 0.2, 0); const high = seen(g, 0.8, 0); assert.ok(low[1] - low[0] > (high[1] - high[0]) * 1.5, 'wider below than above');
});
test('the trees of a block leave the far mesh when the block arrives, and nobody else does', () => {
  const mat = () => new THREE.MeshStandardMaterial(); const mats = { needles: mat(), boulder: mat(), blades: mat(), wood: mat() }; const scene = new THREE.Scene();
  const trees = [[0, 5, 0, 5, 0, 8], [0, 9, 0, 9, 0, 8], [0, 60, 0, 40, 0, 8], [0, 2000, 0, 5, 0, 8]]; thingsOf({ scene, mats, quality: { low: false, tier: 'high' }, forest: new Float32Array(trees.flat()).buffer, ranges: [[0, 2]], road: [[0, 0, 0], [100, 0, 0], [200, 0, 0]] });
  const [near, far] = ['forest', 'forest-far'].map((n) => scene.getObjectByName(n)); assert.deepEqual([near.count, far.count], [3, 1]); assert.ok(near.geometry.index.count > far.geometry.index.count);
  const x = (m, i) => m.instanceMatrix.array[i * 16 + 12]; assert.deepEqual([x(near, 0), x(near, 1), x(near, 2), x(far, 0)], [5, 9, 60, 2000]);
});
test('no gates: allowed by the rules, and nothing is put up', () => {
  for (const { rules } of [longRules({ people: ['m3'], vehicle: {} }), countryRules({ people: ['m3'], vehicle: {}, long: [100, 200], bend: 9 })]) assert.equal(rules.level.of.gates.min, 0);
  const scene = new THREE.Scene(); assert.deepEqual(gatesOver({ scene, land: { gates: [] }, mats: {} }), []); assert.equal(scene.children.length, 0);
});
test('no gates: the first task is the end of the road, in the small country and on a long way', () => { for (const f of ['country', 'long']) assert.match(readFileSync(new URL(`../../engine/src/${f}/place.js`, import.meta.url), 'utf8'), /\.\.\.\(steps\.length \? \[\{ id: 'gates'/); });
test('the ground of a long road can be made with and without its round end, paved, track and piste', async () => {
  const { createMaterials } = await import('../../engine/src/country/look.js'); for (const road of ['paved', 'track', 'piste']) for (const roadEnd of [undefined, 6]) assert.ok(createMaterials({ tier: 'mid', low: false, ...(roadEnd && { roadEnd }) }, { road, half: 3.5, long: 900 }).ground.isMaterial);
});
