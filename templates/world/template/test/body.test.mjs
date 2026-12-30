// What one sees of oneself: forearms and legs in a car, on a bicycle everything below the neck. And leaves that do not shine.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three/webgpu'; import { limbsOf } from '../../engine/src/character.js'; import { matt } from '../../engine/src/matt.js';
const figure = () => {
  const names = ['spine_01', 'upperarm_l', 'lowerarm_l', 'head']; const bones = names.map((n) => Object.assign(new THREE.Bone(), { name: n })); const root = new THREE.Group(); root.add(...bones); const n = names.length * 3; const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => (i * 7) % 11), 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : Math.floor(i / 12))), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4)); g.setIndex(Array.from({ length: n }, (_, i) => i));
  const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); root.add(m); m.bind(new THREE.Skeleton(bones)); return root;
};
const drawn = (...a) => [...new Set([...limbsOf(figure(), ...a).cut[0][1].geometry.index.array].map((i) => ['spine', 'upperarm', 'lowerarm', 'head'][Math.floor(i / 3)]))].sort();
test('in a car only the forearm is drawn, on a bicycle all but the head', () => { assert.deepEqual(drawn(), ['lowerarm']); assert.deepEqual(drawn(true, true), ['lowerarm', 'spine', 'upperarm']); });
test('a matt material is told apart from one that shines, and stays the same object', () => { const a = new THREE.MeshStandardNodeMaterial(); const b = new THREE.MeshStandardNodeMaterial(); const key = b.customProgramCacheKey(); assert.equal(matt(b), b); assert.notEqual(b.customProgramCacheKey(), key); assert.equal(a.customProgramCacheKey(), key); });
