// Guard rails and marker posts beside a long road (engine/src/long/roadside.js).
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { Group, Vector3 } from 'three/webgpu';
import { planOf, railsOf, railsToDrive, roadside, shapeOf } from '../../engine/src/long/roadside.js';
// a road round a wide bend to the left: 1 000 metres on a circle of 300
const R = 300; const road = { length: 1000, start: 20, end: 980, half: () => 3, at: (m) => [-R + Math.cos(m / R) * R, 50 - m * 0.05, -Math.sin(m / R) * R], yaw: (m) => m / R }; const high = (x, z) => 40 + x * 0.02 + z * 0.01;
const away = (x, z) => Math.hypot(x + R, z) - R;      // metres to the right of the road

test('what is asked for is checked, and says what is wrong', () => {
  assert.deepEqual(railsOf([{ from: 1, to: 9, side: 'both' }, { from: 20, to: 30, side: 'left' }], 100), [{ from: 1, to: 9, side: -1 }, { from: 1, to: 9, side: 1 }, { from: 20, to: 30, side: -1 }]);
  assert.throws(() => railsOf([{ from: 9, to: 1, side: 'left' }], 100), /rails\[0\]: from and to/); assert.throws(() => railsOf([{ from: 1, to: 200, side: 'left' }], 100), /0 to 100/); assert.throws(() => railsOf([{ from: 1, to: 20, side: 'rechts' }], 100), /'left', 'right' or 'both'/); assert.throws(() => roadside({ posts: { every: 0.5 }, road }), /2 metres/); assert.throws(() => roadside({ posts: { every: 25, side: 'up' }, road }), /posts: side/);
  assert.equal(roadside({ road }), null); assert.ok(Math.abs(railsToDrive(railsOf([{ from: 1, to: 9, side: 'right' }], 100), 3)[0][2] - 2.46) < 1e-9);
});
test('posts stay away where they are told to, on that side only', () => {
  const at = (except) => planOf([], { every: 25, side: 'both', except }, { from: 0, to: 200 }).posts.map(String); const [all, some] = [at(), at([{ from: 6, to: 50, side: 'right' }])]; assert.deepEqual(all.filter((q) => !some.includes(q)), ['25,1', '50,1']);
  assert.throws(() => roadside({ posts: { every: 25, except: [{ from: 60, to: 6 }] }, road }), /posts\.except\[0\]: from and to/); assert.throws(() => roadside({ posts: { every: 25, except: [{ from: 6, to: 5000 }] }, road }), /0 to 1000/);
});
test('cut into blocks nothing is missing and nothing stands twice', () => {
  const list = railsOf([{ from: 130, to: 555, side: 'right' }, { from: 700, to: 720, side: 'left' }], 1000); const posts = { every: 25, side: 'both' }; const all = planOf(list, posts, { from: 0, to: 1000, start: 20, end: 980 }); const cut = [[0, 333.3], [333.3, 666.6], [666.6, 1000]].map(([from, to]) => planOf(list, posts, { from, to, start: 20, end: 980 }));
  assert.deepEqual(cut.flatMap((p) => p.posts), all.posts); assert.equal(new Set(all.posts.map(String)).size, all.posts.length); assert.ok(!all.posts.some(([m, s]) => s === 1 && m >= 130 && m <= 555)); assert.ok(all.posts.some(([m, s]) => s === -1 && m === 300));
  const long = cut.flatMap((p) => p.rails).filter((r) => r.side === 1); assert.deepEqual(long.map((r) => [r.at[0], r.at.at(-1), r.first, r.last]), [[130, 333.3, true, false], [333.3, 555, false, true]]);
});
test('it stands on the ground beside the road, on its side, its faces look outwards, and it weighs what it says', () => {
  for (const side of ['left', 'right']) for (const low of [false, true]) {
    const s = side === 'right' ? 1 : -1; const it = roadside({ rails: [{ from: 100, to: 300, side }], posts: { every: 25, side }, road }); const block = { from: 0, to: 400 }; const g = shapeOf(it.plan(block), { ...road, high, low }); const p = g.attributes.position; const n = g.attributes.normal; const v = (i, a = p) => new Vector3().fromBufferAttribute(a, i);
    for (let i = 0; i < p.count; i++) { const q = v(i); const o = away(q.x, q.z) * s; assert.ok(o > 3.25 && o < 4.25, `${o} m from the middle`); const h = q.y - high(q.x, q.z); assert.ok(h > -0.55 && h < 1, `${h}`); assert.ok(Math.abs(v(i, n).length() - 1) < 1e-5); }
    const I = g.index.array; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [v(I[t]), v(I[t + 1]), v(I[t + 2])]; assert.ok(b.sub(a).cross(c.sub(a)).dot(v(I[t], n)) > 0, `triangle ${t / 3} looks the wrong way`); }
    assert.equal(I.length / 3, it.triangles(block, low));
  }
});
test('it comes with its block as something solid, on the block\'s own ground, and goes with it', async () => {
  const it = roadside({ rails: [{ from: 100, to: 300, side: 'right' }], posts: 25, road }); let ground = null; let gone = 0; const samples = new Group(); const things = Object.assign(async () => ({ object: new Group(), blocks: [[0, 0, 1, 1, 0]], dispose() { gone += 1; } }), { samples });
  const all = it.join(things, { blocks: [{ from: 0, to: 400 }, { from: 400, to: 1000 }], high: (x, z) => { assert.ok(ground, 'asked for the ground before it was there'); return ground(x, z); } });
  assert.equal(all.samples, samples); assert.equal(samples.children.length, 1, 'one is drawn ahead'); const near = await all(0, null); assert.equal(near.object.children.length, 0); assert.equal(near.blocks.length, 1 + 50);
  for (const [x, z, , half] of near.blocks.slice(1)) { assert.ok(Math.abs(away(x, z) - 3.4) < 0.05); assert.ok(Math.abs(half - 2) < 0.05); }
  ground = high; near.steps.forEach((f) => f()); const [mesh] = near.object.children; assert.equal(mesh.name, 'roadside-0'); assert.equal(mesh.material, samples.children[0].material); let freed = 0; mesh.geometry.addEventListener('dispose', () => { freed += 1; }); near.dispose(); assert.equal(freed, 1); assert.equal(gone, 1);
});
