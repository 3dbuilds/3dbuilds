// The bicycle of the template rolls down a hill without pedalling.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { createCycle } from '../../engine/src/cycling.js';
const run = (c, seconds, input, rise = 0) => { for (let i = 0; i < seconds * 60; i++) c.step(1 / 60, input, { rise }); return c.S.v; };

test('let go downhill it keeps rolling, faster where it is steeper; on the level it rolls out; standing it stays; the brake holds it', () => {
  const at = (rise) => { const c = createCycle({ speed: 6 }); run(c, 5, { y: 1 }, rise); return run(c, 30, {}, rise); };
  assert.ok(at(-0.05) > 1.5 && at(-0.1) > at(-0.05) && at(-0.2) < 8); assert.equal(at(0), 0); assert.equal(at(0.05), 0);
  const c = createCycle({ speed: 6 }); assert.equal(run(c, 5, {}, -0.1), 0); run(c, 1, { y: 1 }, -0.1); assert.ok(run(c, 10, {}, -0.1) > 3); assert.equal(run(c, 3, { y: -1 }, -0.1), 0); assert.equal(run(c, 5, {}, -0.1), 0);
});

test('what it meets: full into a tree at speed is a fall, slowly a stop, a shoulder only grazes, the edge of the ground is an edge, and a free road is free', async () => {
  const { meets } = await import('../../engine/src/cycling.js'); const tree = (cx, cz, r = 0.4) => (x, z) => Math.hypot(x - cx, z - cz) < r; const all = () => true; const b = { x: 0, z: 0, yaw: 0, dt: 1 / 60 };
  assert.equal(meets({ ...b, v: 8 }, tree(0, -1.3), all), 'fall'); assert.equal(meets({ ...b, v: 2 }, tree(0, -1.2), all), 'stop'); assert.equal(meets({ ...b, v: 8 }, tree(0.7, -0.6), all), 'graze'); assert.equal(meets({ ...b, v: 8 }, tree(0, -5), all), null); assert.equal(meets({ ...b, v: 8 }, tree(0, 1.2), all), null, 'behind');
  assert.equal(meets({ ...b, v: 8 }, () => false, (x, z) => z > -0.3), 'edge'); assert.equal(meets({ ...b, v: 8 }, () => false, () => false), 'lost'); assert.equal(meets({ ...b, v: 8 }, () => false, (x, z) => z < -3), null, 'who stands outside may come back');
  // at any speed and frame rate nothing is jumped over
  for (const v of [4, 9, 16]) for (const dt of [1 / 120, 1 / 60, 1 / 25]) { let z = 6; let hit = null; while (!hit && z > -6) { hit = meets({ x: 0, z, yaw: 0, v, dt }, tree(0, 0, 0.35), all); if (!hit) z -= v * dt; } assert.equal(hit, 'fall', `${v} m/s at ${dt}`); assert.ok(z > 0.9); }
});
