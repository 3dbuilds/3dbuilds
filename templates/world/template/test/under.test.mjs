// The dark under the wheels: it lies on the ground, turns with the ride, and is where the wheels are.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu'; import { corners, createUnder, knots, KNOTS, look, net, spread } from '../../engine/src/under.js';
const mid = (o, i) => [0, 1, 2].map((c) => (o[i * 12 + c] + o[i * 12 + 3 + c] + o[i * 12 + 6 + c] + o[i * 12 + 9 + c]) / 4);
test('one patch at each wheel, on sloping ground too, whichever way it stands', () => {
  const ground = (x, z) => 5 + x * 0.3 - z * 0.1; const spots = [[0.5, 0, 0.3, 0.15], [-0.5, 0.2, 0.3, 0.15]];
  for (const yaw of [0, 1.1, -2.4]) { const o = corners(spots, 10, 20, yaw, ground); for (let i = 0; i < o.length; i += 3) assert.ok(Math.abs(o[i + 1] - ground(o[i], o[i + 2]) - 0.025) < 1e-5); const f = mid(o, 0); assert.ok(Math.hypot(f[0] - (10 - Math.sin(yaw) * 0.5), f[2] - (20 - Math.cos(yaw) * 0.5)) < 1e-5, 'ahead'); const r = mid(o, 1); assert.ok(Math.hypot(r[0] - (10 + Math.sin(yaw) * 0.5 + Math.cos(yaw) * 0.2), r[2] - (20 + Math.cos(yaw) * 0.5 - Math.sin(yaw) * 0.2)) < 1e-5, 'behind, to the right'); }
});
test('a patch may be turned, as under a ski set at an angle: to the left like the ride itself', () => {
  const flat = () => 0; const same = (a, b) => a.forEach((n, i) => assert.ok(Math.abs(n - b[i]) < 1e-5));
  same(corners([[0, 0, 0.8, 0.1, 0.3]], 3, 4, 0.5, flat), corners([[0, 0, 0.8, 0.1]], 3, 4, 0.8, flat)); same(corners([[0.4, 0.2, 0.8, 0.1, 0]], 3, 4, 0.5, flat), corners([[0.4, 0.2, 0.8, 0.1]], 3, 4, 0.5, flat));
  const a = mid(corners([[0.4, 0.2, 0.8, 0.1, 0.3]], 3, 4, 0.5, flat), 0); same(a, mid(corners([[0.4, 0.2, 0.8, 0.1]], 3, 4, 0.5, flat), 0));
});
test('its colour and strength are the game\'s to choose; nothing said, it is as it was', () => {
  for (const u of [undefined, true, null]) assert.deepEqual(look(u), { color: '#040405', strength: 1, lift: 0.025 }); assert.deepEqual(look({ color: '#9DB8D6', strength: 0.6, lift: 0.006 }), { color: '#9DB8D6', strength: 0.6, lift: 0.006 }); assert.equal(look({ lift: -1 }).lift, 0.025); assert.ok(Math.abs(corners([[0, 0, 1, 1]], 0, 0, 0, () => 5, undefined, 0.006)[1] - 5.006) < 1e-5); assert.equal(look({ strength: 7 }).strength, 1); assert.equal(look({ strength: -1 }).strength, 0); assert.equal(look({ strength: 'x' }).strength, 1);
});
test('the patches move with what the game says now, never more than there were', () => {
  const scene = new THREE.Scene(); globalThis.document ??= { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  const u = createUnder(scene, { ground: () => 0 }, { blob: {} }, [[0, -0.2, 0.8, 0.1], [0, 0.2, 0.8, 0.1]], { color: '#9DB8D6', strength: 0.5 }); const at = () => [...u.mesh.geometry.attributes.position.array];
  u.lay(0, 0, 0); const first = at(); assert.equal(u.mesh.material.opacity, 0.5); assert.equal(u.mesh.material.color.getHexString(), '9db8d6'); u.lay(0, 0, 0, 1, [[0, -0.2, 0.8, 0.1, -0.4], [0, 0.2, 0.8, 0.1, 0.4]]); assert.notDeepEqual(at(), first); u.lay(0, 0, 0); assert.deepEqual(at(), first);
  u.lay(0, 0, 0, 1, [[0, 0, 1, 1], [0, 0, 1, 1], [0, 0, 1, 1]]); assert.equal(at().length, 24); u.lay(0, 0, 0, 1, []); assert.ok(at().every((n, i) => (i % 3 === 1 ? true : Math.abs(n) < 1e-9)));
});
test('the dark under the boots follows a step: every knot lies on the ground, and none hangs down from an edge', () => {
  const lift = 0.03; const step = (x, z) => (z < 0 ? 0.18 : 0); for (const h of [0, 0.7, -2.5]) { const o = knots(0, 0.1, h, 0.62, 0.78, step); let high = 0; for (let i = 0; i < o.length; i += 3) { assert.ok(Math.abs(o[i + 1] - step(o[i], o[i + 2]) - lift) < 1e-6); high += o[i + 1] > 0.1; } assert.ok(high > 5 && high < KNOTS * KNOTS - 5); }
  const edge = knots(0, 0.1, 0, 0.62, 0.78, (x, z) => (z < 0 ? -9 : 0)); for (let i = 1; i < edge.length; i += 3) assert.ok(Math.abs(edge[i] - lift) < 1e-6);
  // as large as before, and long the way one looks: heading 0 looks towards -z, a quarter turn to the left towards -x
  const size = (o, a) => { let [lo, hi] = [Infinity, -Infinity]; for (let i = a; i < o.length; i += 3) { lo = Math.min(lo, o[i]); hi = Math.max(hi, o[i]); } return hi - lo; }; const flat = () => 0; assert.ok(Math.abs(size(knots(3, 4, 0, 0.62, 0.78, flat), 2) - 0.78) < 1e-5); assert.ok(Math.abs(size(knots(3, 4, Math.PI / 2, 0.62, 0.78, flat), 0) - 0.78) < 1e-5);
});
test('who stands still costs nothing, and the net faces up', () => {
  const mesh = new THREE.Mesh(net()); let asked = 0; const ground = () => { asked += 1; return 1; }; assert.ok(spread(mesh, 1, 2, 0, 0.6, 0.8, ground)); asked = 0; assert.equal(spread(mesh, 1, 2, 0, 0.6, 0.8, ground), false); assert.equal(asked, 1); assert.ok(spread(mesh, 1.1, 2, 0, 0.6, 0.8, ground));
  const p = mesh.geometry.attributes.position; const [a, b, c] = [0, 1, 2].map((i) => new THREE.Vector3().fromBufferAttribute(p, mesh.geometry.index.getX(i))); assert.ok(b.sub(a).cross(c.sub(a)).y > 0);
});
