// Tall grass in tufts, two crossed cards each: thick in some patches, gone in others, never spread evenly.
import * as THREE from 'three/webgpu';
import { noise3 } from '../stone.js';
import { Near } from './scans.js';
import { pose } from './stones.js';

const shape = (c, kinds) => { const pos = []; const uvs = []; const nor = []; const idx = []; const g = new THREE.BufferGeometry(); for (let q = 0; q < 2; q++) { const a = q * 1.45 + c * 0.6; const [x, z] = [Math.cos(a) * 0.5, Math.sin(a) * 0.5]; const n = pos.length / 3; pos.push(-x, -0.04, -z, x, -0.04, z, -x, 0.96, -z, x, 0.96, z); uvs.push(c / kinds, 1, (c + 1) / kinds, 1, c / kinds, 0, (c + 1) / kinds, 0); for (let i = 0; i < 4; i++) nor.push(0, 1, 0); idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g; };

/** mat: from tuftMaterial; high(x, z): the FINE height of the ground; kinds: how many tufts the picture holds side by side */
export function tufts({ mat, tier, high, rnd, kinds = 4 }) {
  const low = tier === 'low'; const shapes = Array.from({ length: kinds }, (_, c) => shape(c, kinds)); const all = [];
  /**
   * One stretch, one mesh. at: [x, y, z] of its middle. areas: [{ tries, pick() → [x, z, more] or null, free(x, z), size: [least, more] } …]: pick proposes a place, more makes the patches there thicker (about 0 to 0.2), free may refuse it.
   */
  function stretch({ at: [cx, cy, cz], kind, areas, seen = low ? 90 : 160 }) {
    const spots = []; for (const { tries, pick, free, size = [0.26, 0.48] } of areas) for (let i = 0; i < tries; i++) { const p = pick(); if (!p) continue; const [x, z, more = 0] = p; const patch = noise3(x / 13, z / 13, 3) + 0.6 * noise3(x / 3.6, z / 3.6, 6) + more; if (patch < -0.12 + rnd() * 0.34 || (free && !free(x, z))) continue; spots.push([x, z, (size[0] + rnd() ** 1.5 * size[1]) * (0.8 + patch * 0.6)]); }
    if (!spots.length) return; const s = new THREE.InstancedMesh(shapes[((kind % kinds) + kinds) % kinds], mat, spots.length); spots.forEach(([x, z, k], i) => s.setMatrixAt(i, pose(x - cx, high(x, z) - cy, z - cz, rnd() * 6.283, 0, 0, k * 1.25, k, k * 1.25))); s.name = 'tufts'; s.receiveShadow = true; s.computeBoundingSphere(); const l = new Near(); l.position.set(cx, cy, cz); l.addLevel(s, 0);
    if (!low) { const t = new THREE.InstancedMesh(s.geometry, mat, Math.ceil(spots.length * 0.36)); t.instanceMatrix = s.instanceMatrix; t.name = 'tufts-far'; t.receiveShadow = true; t.boundingSphere = s.boundingSphere; l.addLevel(t, 50); } l.addLevel(new THREE.Object3D(), seen); all.push(l);
  }
  return { stretch, all };
}
