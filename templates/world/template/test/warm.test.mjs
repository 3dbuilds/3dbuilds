// One thing of every kind is drawn behind the loading picture, and everything is as before afterwards.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu'; import { kindOf, warm } from '../../engine/src/warm.js';
const box = new THREE.BoxGeometry(); const mat = () => new THREE.MeshStandardMaterial(); const mesh = (g, m, more = {}) => Object.assign(new THREE.Mesh(g, m), more);
test('one of a kind is drawn wherever it is, the others are left alone, and it can be undone', () => {
  const s = new THREE.Scene(); const [a, b] = [mat(), mat()]; const list = [mesh(box, a), mesh(new THREE.SphereGeometry(), a), mesh(box, b), mesh(box, a, { castShadow: true }), new THREE.InstancedMesh(box, a, 3), mesh(box, a, { visible: false })]; s.add(...list); const back = warm(s); assert.deepEqual(list.map((o) => o.frustumCulled), [false, true, false, false, false, true]); assert.equal(back.kinds, 4); back(); assert.ok(list.every((o) => o.frustumCulled)); assert.equal(list[5].visible, false);
});
test('the hidden shapes of a thing with several are drawn too, and hidden again', () => {
  const s = new THREE.Scene(); const lod = new THREE.LOD(); const [near, far] = [mesh(box, mat()), mesh(box, mat())]; lod.addLevel(near, 0); lod.addLevel(far, 30); far.visible = false; const same = new THREE.LOD(); const twin = mesh(box, near.material); same.addLevel(twin, 0); s.add(lod, same); const back = warm(s); assert.equal(lod.autoUpdate, false); assert.equal(near.visible, true); assert.equal(far.visible, true); assert.equal(twin.visible, false, 'one of this kind is enough'); back(); assert.deepEqual([near.visible, far.visible, twin.visible, lod.autoUpdate], [true, false, true, true]);
});
test('a thing that was never culled stays so', () => { const s = new THREE.Scene(); const m = mesh(box, mat(), { frustumCulled: false }); s.add(m); warm(s)(); assert.equal(m.frustumCulled, false); assert.equal(kindOf(m), kindOf(m.clone())); });
test('a long way: one of every kind that stands anywhere on it is there from the beginning, of the same kind as what comes later', async () => {
  globalThis.requestAnimationFrame ??= (f) => setTimeout(f, 0); const { thingsOf } = await import('../../engine/src/long/things.js'); const mats = { needles: mat(), boulder: mat(), blades: mat(), wood: mat() }; const tree = [0, 5, 0, 5, 0, 8]; const stone = [1, 9, 0, 5, 0, 1];
  for (const low of [false, true]) {
    const scene = new THREE.Scene(); const things = thingsOf({ scene, mats, quality: { low, tier: low ? 'low' : 'mid' }, forest: new Float32Array(tree).buffer, ranges: [[0, 0], [0, 1]], counts: [[0, 1, 0], [2, 1, 0]] }); const kinds = new Set(things.samples.children.map(kindOf));
    assert.equal(things.samples.children.length, low ? 2 : 3, 'tree, trunk and stone; no grass, since there is none'); assert.equal(things.samples.parent, scene); const later = await things(1, new Float32Array([...tree, ...tree, ...stone]).buffer); assert.ok(later.meshes.length >= 2); for (const m of later.meshes) assert.ok(kinds.has(kindOf(m)), m.name);
    assert.equal(thingsOf({ scene, mats, quality: { low, tier: 'mid' }, forest: new Float32Array(tree).buffer, ranges: [[0, 1]] }).samples.children.length, 0, 'without counts nothing is known ahead');
  }
});
