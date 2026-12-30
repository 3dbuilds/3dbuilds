// What grows and lies beside a road (scenery.verge): grass, low shrubs and stones, thick by the road and thinner the further off, in patches with bare places between; and the gravel along the edge of an old road (scenery.road.shoulder).
// Every hundred metres of road have their own; from some way off fewer of them are drawn. Grass and shrubs are flat pictures, stones the small scans in their coarsest shape. No shadows of their own: there are too many.
import * as THREE from 'three/webgpu';
import { noise3 } from '../stone.js';
import { Near } from './scans.js';
import { pose } from './stones.js';

/** Metres beyond the edge for a random number: half of them within a seventh of the reach */
export const outward = (r, reach) => reach * r ** 2.8;

/** Four low shrubs side by side, drawn here and not loaded: twigs that fork, small leaves at their ends, light on top and dark inside. Green: how bright; alpha: where there is something */
export function shrubPicture(size = 256) {
  const c = document.createElement('canvas'); c.width = size * 4; c.height = size; const g = c.getContext('2d'); let s0 = 77; const rnd = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647); const grey = (v) => { const q = Math.round(255 * Math.min(1, Math.max(0, v))); return `rgb(${q},${q},${q})`; }; const leaves = [];
  for (let k = 0; k < 4; k++) {
    g.save(); g.beginPath(); g.rect(k * size, 0, size, size); g.clip(); const x0 = (k + 0.5) * size; const bare = k === 3;
    const twig = (x, y, way, long, thick, depth) => { const [a, b] = [x + Math.cos(way) * long, y - Math.sin(way) * long]; g.strokeStyle = grey(0.38 + 0.16 * rnd()); g.lineWidth = Math.max(1.2, thick); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + a) / 2 + (rnd() - 0.5) * long * 0.3, (y + b) / 2, a, b); g.stroke(); if (depth < 3) for (let i = 0, n = 2 + Math.floor(rnd() * 2); i < n; i++) twig(a, b, way + (rnd() - 0.5) * 1.5, long * (0.6 + 0.25 * rnd()), thick * 0.65, depth + 1); if (depth > 0) for (let i = 0; i < (bare ? 2 : 9); i++) leaves.push([k, a + (rnd() - 0.5) * size * 0.1, b + (rnd() - 0.5) * size * 0.1, rnd() * 3.2]); };
    for (let i = 0; i < 9; i++) twig(x0 + (rnd() - 0.5) * size * 0.2, size, Math.PI * (0.14 + 0.72 * ((i + rnd()) / 9)), size * (0.15 + 0.07 * rnd()), size / 70, 0);
    // from the back to the front, so that what lies on top is lighter
    leaves.sort((p, q) => q[1] - p[1] || 0); for (const [q, x, y, turn] of leaves.splice(0)) { if (q !== k) continue; const up = 1 - y / size; const wide = (x - x0) / (size * 0.43); const bulge = 0.8 + 0.2 * Math.sin(k * 2.1 + wide * 5); if (wide * wide + ((up - 0.26) / (0.56 * bulge)) ** 2 > 0.7 + 0.3 * rnd() || (up < 0.12 && rnd() < 0.7)) continue;      // a round crown, thin at the foot
      g.fillStyle = grey(0.4 + 0.55 * up + 0.22 * rnd()); g.beginPath(); g.ellipse(Math.min((k + 1) * size - 5, Math.max(k * size + 5, x)), Math.max(5, y), size * (0.012 + 0.012 * rnd()), size * 0.0085, turn, 0, 6.3); g.fill(); }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t;
}

/** Stones strewn: one mesh for each shape. spots: [[x, y, z, size] …], the largest first; from `half` metres off the larger half, from `gone` metres off none */
export function strewn({ spots, shapes, mat, at: [cx, cy, cz], rnd, half, gone, low = false }) {
  const out = []; const by = shapes.map(() => []); spots.forEach((p, i) => by[i % shapes.length].push(p));
  by.forEach((list, k) => {
    if (!list.length) return; const m = new THREE.InstancedMesh(shapes[k], mat, list.length); const b = shapes[k].userData.box; const most = Math.max(...b); list.forEach(([x, y, z, s], i) => m.setMatrixAt(i, pose(x - cx, y - cy - (b[1] / most) * s * 0.22, z - cz, rnd() * 6.283, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.7, s / most))); m.name = 'strewn'; m.receiveShadow = !low; m.computeBoundingSphere();
    const l = new Near(); l.position.set(cx, cy, cz); l.addLevel(m, 0); const n = Math.ceil(list.length * 0.4); const f = new THREE.InstancedMesh(shapes[k], mat, n); f.instanceMatrix = m.instanceMatrix; f.name = 'strewn-far'; f.receiveShadow = !low; f.boundingSphere = m.boundingSphere; l.addLevel(f, half); l.addLevel(new THREE.Object3D(), gone); out.push(l);
  }); return out;
}
/** Is this a place where stones or shrubs gather? They stand in groups with nothing between them */
export const gathers = (x, z, key, share) => noise3(x / 17, z / 17, key) + 0.55 * noise3(x / 5.1, z / 5.1, key + 3) > 0.42 - 0.62 * share;
