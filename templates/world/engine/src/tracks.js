// Marks that wheels and runners leave behind in snow, sand or mud: narrow dark strips laid on the ground, the oldest go first.
// lines: [{ x, width }], metres to the right of the middle. One mesh, one draw, nothing to load.
import * as THREE from 'three/webgpu';
import { attribute, abs, float, smoothstep, uniform, varying } from 'three/tsl';

export function createTracks(scene, heightmap, { lines = [{ x: 0, width: 0.12 }], color = '#5d6b80', strength = 0.4, step = 0.28, keep = 700 } = {}) {
  const L = lines.length; const verts = keep * L * 4; const pos = new Float32Array(verts * 3); const side = new Float32Array(verts); const born = new Float32Array(verts).fill(-1); const idx = [];
  for (let i = 0; i < keep * L; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); for (let k = 0; k < 4; k++) side[a + k] = k % 2 ? 1 : -1; }
  const g = new THREE.BufferGeometry(); const P = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage); const B = new THREE.BufferAttribute(born, 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', P); g.setAttribute('edge', new THREE.BufferAttribute(side, 1)); g.setAttribute('born', B); g.setIndex(idx);
  const now = uniform(0); const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); m.fog = false; m.color.set(color);
  const age = now.sub(varying(attribute('born', 'float'))); m.opacityNode = smoothstep(0.45, 1, abs(varying(attribute('edge', 'float')))).oneMinus().mul(smoothstep(float(keep * 0.7), float(keep), age).oneMinus()).mul(strength);
  const mesh = new THREE.Mesh(g, m); mesh.name = 'tracks'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.visible = false; scene.add(mesh);
  let last = null; let n = 0;
  const cut = (x, z, yaw) => lines.map((l) => [-1, 1].map((s) => { const o = l.x + (s * l.width) / 2; const px = x + Math.cos(yaw) * o; const pz = z - Math.sin(yaw) * o; return [px, heightmap.ground(px, pz) + 0.02, pz]; }));
  return {
    mesh,
    add(x, z, yaw) {
      if (last && Math.hypot(x - last.x, z - last.z) < step) return; const c = cut(x, z, yaw);
      if (last && Math.hypot(x - last.x, z - last.z) < step * 6) {
        const slot = n % keep; for (let l = 0; l < L; l++) { const a = (slot * L + l) * 4; [last.c[l][0], last.c[l][1], c[l][0], c[l][1]].forEach((q, k) => { pos.set(q, (a + k) * 3); born[a + k] = n; }); }
        n += 1; now.value = n; P.needsUpdate = B.needsUpdate = true; mesh.visible = true;
      }
      last = { x, z, c };
    },
    lift() { last = null; },
    clear() { born.fill(-1e6); B.needsUpdate = true; last = null; mesh.visible = false; },
  };
}
