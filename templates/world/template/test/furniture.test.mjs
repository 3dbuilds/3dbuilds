// What stands beside a road (engine/src/kit/furniture.js): it stands on the ground, faces the right way, weighs little, and one set is one mesh.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu';
import { beam, COLORS, furniture, furnitureMaterial, SHOWS } from '../../engine/src/kit/furniture.js';
const mats = { noise: new THREE.Texture() }; const zero = new THREE.Matrix4(); const boxOf = (set) => { const g = set.mesh().geometry; g.computeBoundingBox(); return g.boundingBox; };
const things = [['bench', 800], ['table', 1100], ['board', 1300, { road: [[0, 0], [50, 20], [80, 90]] }], ['bin', 1300], ...SHOWS.map((shows) => ['sign', 400, { shows }]), ['milestone', 150], ['timber', 150], ['pole', 260]];
test('a beam is closed, faces outwards and is as large as asked for', () => {
  for (const cut of [0, 0.01, 9]) { const { pos, nor } = beam(0.2, 1, 0.4, cut); let volume = 0; for (let i = 0; i < pos.length; i += 9) { const [a, b, c] = [0, 3, 6].map((k) => new THREE.Vector3(...pos.slice(i + k, i + k + 3))); volume += a.dot(b.clone().cross(c)) / 6; const n = b.clone().sub(a).cross(c.clone().sub(a)); assert.ok(n.length() > 1e-9, 'no empty face'); assert.ok(n.normalize().dot(new THREE.Vector3(...nor.slice(i, i + 3))) > 0.999); }
    assert.ok(volume > 0.03 && volume <= 0.0800001, String(volume)); for (const [k, v] of [[0, 0.1], [1, 0.5], [2, 0.2]]) assert.ok(Math.abs(Math.max(...pos.filter((_, i) => i % 3 === k)) - v) < 1e-9); if (!cut) { assert.equal(pos.length / 9, 12); assert.ok(Math.abs(volume - 0.08) < 1e-9); } else assert.equal(pos.length / 9, 44); }
});
test('everything stands on the ground, is made of whole numbers and weighs little', () => {
  for (const [name, most, options] of things) for (const plain of [false, true]) { const set = furniture(mats, { plain })[name](zero, options); const g = set.mesh().geometry; for (const a of Object.values(g.attributes)) assert.ok(a.array.every(Number.isFinite), name); for (const a of ['normal', 'color', 'grain']) assert.equal(g.attributes[a].count, g.attributes.position.count);
    const { min, max } = boxOf(set); assert.ok(min.y < 0.001 && min.y >= -0.31, `${name} ${min.y}`); assert.ok(max.y > 0.2 && max.y < 2.8, name); assert.ok(set.triangles < (plain ? most / 2 + 90 : most), `${name} ${set.triangles}`); }
});
test('one set is one mesh with the one material, where the frames put it, and the same every time', () => {
  const at = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(100, 20, -30); const set = furniture(mats).bench(at).bin(at); const b = boxOf(set); assert.ok(b.min.x > 98 && b.max.x < 102 && b.min.y > 19.6 && b.max.y < 21.2 && b.max.x - b.min.x > 1.7, 'the bench lies along x now');
  assert.equal(set.mesh().material, furniture(mats).pole(zero).mesh().material); assert.equal(furnitureMaterial(mats), set.mesh().material); assert.notEqual(furnitureMaterial({ noise: mats.noise }), furnitureMaterial(mats)); const again = furniture(mats).bench(at).bin(at).mesh().geometry; assert.deepEqual(again.attributes.color.array, set.mesh().geometry.attributes.color.array);
});
test('an arrow points the way it says for whoever comes, and round the same bend from behind', () => {
  const red = new THREE.Color(COLORS.red); const tip = (shows, front) => { const g = furniture(mats).sign(zero, { shows }).mesh().geometry; const { position: p, normal: n, color: c } = g.attributes; const xs = []; for (let i = 0; i < p.count; i++) if (Math.abs(c.getX(i) - red.r) < 1e-6 && Math.abs(n.getZ(i) - (front ? 1 : -1)) < 1e-3) xs.push([p.getX(i), p.getY(i)]); assert.ok(xs.length > 6); return xs.reduce((a, q) => (Math.abs(q[1] - 1.5) < 0.01 && Math.abs(q[0]) > Math.abs(a[0]) ? q : a), [0, 0])[0]; };
  assert.ok(tip('right', true) > 0.2 && tip('left', true) < -0.2); assert.ok(tip('right', false) > 0.2 && tip('left', false) < -0.2, 'the same way in the land'); assert.throws(() => furniture(mats).sign(zero, { shows: 'moose' }), /There are: parking/);
});
test('the map on the board keeps to its sheet, however the road runs', () => {
  for (const road of [[[0, 0], [9000, 1]], [[0, 0], [1, 9000]], [[5, 1400, 5], [900, 1200, 700], [-400, 1000, 300]], [[3, 3], [3, 3]]]) { const red = new THREE.Color(COLORS.red); const { position: p, color: c } = furniture(mats).board(zero, { road, here: 0.5 }).mesh().geometry.attributes; for (let i = 0; i < p.count; i++) if (Math.abs(c.getX(i) - red.r) < 1e-6) assert.ok(p.getY(i) > 0.92 && p.getY(i) < 1.6 && p.getZ(i) > -0.26 && p.getZ(i) < 0.64 && p.getX(i) > 0.02); } furniture(mats).board(zero);
});
