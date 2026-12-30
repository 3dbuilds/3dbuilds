// Through his own eyes the traveler is not drawn, but his shadow stays, also when he is made of one single part.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu';
import { setupCharacter, SHADOW_LAYER } from '../../engine/src/character.js';
const figure = (parts) => {
  const root = new THREE.Group(); const bone = new THREE.Bone(); bone.name = 'spine_01'; root.add(bone); const skeleton = new THREE.Skeleton([bone]);
  for (let i = 0; i < parts; i++) { const g = new THREE.CylinderGeometry(0.2, 0.2, 1.5, 24, 20); const n = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(n * 4).map((_, k) => (k % 4 ? 0 : 1)), 4)); const m = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial()); m.castShadow = true; root.add(m); m.bind(skeleton); }
  return root;
};
for (const parts of [1, 2]) test(`a figure of ${parts} part${parts > 1 ? 's' : ''} has one shadow figure on the layer of the sun's camera`, () => {
  const root = figure(parts); setupCharacter(root); const all = []; root.traverse((o) => { if (o.isMesh) all.push(o); }); const own = all.filter((o) => o.name === 'shadow_figure');
  assert.equal(own.length, 1); assert.ok(own[0].castShadow && own[0].layers.isEnabled(SHADOW_LAYER)); assert.ok(own[0].geometry.drawRange.count > 0); assert.ok(all.every((o) => o === own[0] || !o.castShadow), 'nothing throws its shadow twice');
});
