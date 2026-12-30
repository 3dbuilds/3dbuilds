// The conifer of the low quality: no heavier than before, whole from every side, and it stands where the old one stood.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import * as THREE from 'three/webgpu';
import { boughTree, drawBough, FULL, PLAIN, plainUv } from '../../engine/src/country/boughs.js'; import { conifer } from '../../engine/src/country/things.js'; import { seeded } from '../../engine/src/materials.js';
const count = (g) => g.index.count / 3;
test('as many triangles as asked for, never more than the tree it replaces', () => {
  for (const s of [8, 21, 55]) { const g = boughTree(seeded(s), 56); assert.equal(count(g), 56); assert.ok(count(g) <= count(conifer(seeded(s), 7, 8))); assert.equal(count(boughTree(seeded(s), 40)), 40); }
});
test('one metre high and standing on the ground, with a trunk, and no shape is turned inside out or empty', () => {
  const g = boughTree(seeded(8), 56); g.computeBoundingBox(); const { min, max } = g.boundingBox; assert.ok(max.y > 0.97 && max.y <= 1.001); assert.ok(min.y > -0.05 && min.y <= 0); assert.ok(max.x - min.x > 0.3 && max.x - min.x < 0.75);
  for (const n of ['position', 'color', 'normal', 'uv']) assert.ok([...g.attributes[n].array].every(Number.isFinite), n); const c = g.attributes.color; let trunk = 0; for (let i = 0; i < c.count; i++) trunk += c.getX(i) === 0; assert.equal(trunk, 12);
});
test('from any side the crown has no level without boughs', () => {
  const g = boughTree(seeded(21), 56); const p = g.attributes.position; const v = [0, 1, 2].map(() => new THREE.Vector3());
  for (let y = 0.1; y < 0.95; y += 0.02) { let boughs = 0; for (let i = 12; i < g.index.count; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(p, g.index.getX(i + k))); const ys = v.map((q) => q.y); if (Math.min(...ys) < y && Math.max(...ys) > y) boughs++; } assert.ok(boughs >= 3, `${y.toFixed(2)}: ${boughs}`); }
});
test('the picture of a bough: whole near the trunk, twigs with gaps further out, nothing at its sides', () => {
  const n = 128; const d = drawBough(n); const at = (u, v) => d[(Math.floor(v * n) * n + Math.floor(u * n)) * 4 + 3]; assert.equal(at(...FULL), 255); assert.equal(at(...PLAIN), 255); assert.ok(at(0.02, 0.2) === 0 && at(0.98, 0.1) === 0);
  let held = 0; let all = 0; for (let y = 0.4; y < 0.95; y += 1 / n) for (let x = 0.5 - y * 0.4; x < 0.5 + y * 0.4; x += 1 / n) { all++; held += at(x, y) > 100; } assert.ok(held / all > 0.35 && held / all < 0.85, String(held / all)); assert.deepEqual(drawBough(32), drawBough(32));
});
test('plain trees that share the material point at a whole spot; high and mid trees are the old ones', () => {
  const g = plainUv(conifer(seeded(1), 3, 5)); assert.deepEqual([...g.attributes.uv.array.slice(0, 2)].map((v) => +v.toFixed(3)), PLAIN);
  const look = readFileSync(new URL('../../engine/src/country/look.js', import.meta.url), 'utf8'); assert.match(look, /if \(quality\.low\) \{\n    const v = vertexColor\(\); const p = texture\(boughPicture\(\)/);
});
