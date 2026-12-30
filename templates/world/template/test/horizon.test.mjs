// The far land of a small map: made up as ever, or the real one where the land says it knows it.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { MeshBasicMaterial } from 'three/webgpu';
import { ground, makeCountry } from '../../engine/src/country/land.js'; import { groundMesh } from '../../engine/src/country/things.js';
const { level } = JSON.parse(readFileSync(new URL('../../examples/cycle/change.json', import.meta.url), 'utf8')); const land = makeCountry(level, { half: 1.7, grade: 0.07 }); const mesh = (l, grow = 1.15) => groundMesh(l, new MeshBasicMaterial(), grow).geometry;
test('without the mark the ground is what it always was, byte for byte', () => {
  const g = mesh(land); const h = createHash('sha256'); for (const n of ['position', 'normal', 'way']) h.update(new Uint8Array(g.attributes[n].array.buffer)); assert.equal(h.digest('hex'), 'e629d8069c843542f9dd7c595c3de689131b5f56b69690336c936e7624665c0c');
});
test('with it the far ground is wild() alone, and the square itself does not change', () => {
  const real = { ...land, horizon: true, wild: (x, z) => 100 + x * 0.05 - z * 0.02 }; for (const [x, z] of [[381, 0], [-900, 700], [2500, -3300]]) assert.equal(ground(real, x, z), 100 + x * 0.05 - z * 0.02); assert.notEqual(ground(land, 2500, -3300), land.wild(2500, -3300)); assert.equal(ground(real, 20, 30), ground(land, 20, 30));
});
test('it is asked no further out than it says, on every level, and a hole in it is an error with the place', () => {
  for (const grow of [1.15, 1.2]) { let far = 0; mesh({ ...land, horizon: true, wild: (x, z) => { far = Math.max(far, Math.abs(x), Math.abs(z)); return 0; } }, grow); assert.ok(far > 3600 && far <= 4300, `${far}`); } assert.throws(() => ground({ ...land, horizon: true, wild: () => NaN }, 1200, -800), /no height at 1200, -800/);
});
