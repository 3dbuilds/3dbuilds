// Contact shadows: the ground darkens in a narrow band round everything that stands on it (rocks, bushes, posts, benches, people),
// so nothing looks as if it floats. Drawn as soft patches laid on the ground, on every quality tier, without a texture.
// `scene.userData.contacts` is there for every landmark:
//   contacts.add([{ x, z, y?, a, b, yaw?, round?, reach?, strength? }])   a, b: half width and half depth of the foot in metres,
//                                                                          round: 1 oval, 0 a box; reach: how far the dark runs out
//   contacts.under(object, { ... })                                        the same, with the foot measured from the model
import * as THREE from 'three/webgpu';
import { net, spread } from './under.js';
import { attribute, uniform, abs, max, min, length, smoothstep, vec2, vec3, cameraPosition, positionWorld, varying } from 'three/tsl';

const CELL = 70;                                                      // one mesh per square of this size, so what is out of view costs nothing
export function createContacts(scene, heightmap, { color = '#160E09', strength = 0.62, far = 55 } = {}) {
  const list = []; let dirty = false; const meshes = []; const S = { strength: uniform(strength), color: uniform(new THREE.Color(color)) };
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); m.fog = false;
  {
    const f = varying(attribute('foot', 'vec4')); const s = varying(attribute('soft', 'vec3'));           // foot: place in metres from the middle, half sizes; soft: round, reach, strength
    const r = min(f.z, f.w).mul(s.x); const q = abs(f.xy).sub(f.zw).add(r);
    const out = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)).sub(r);                               // metres outside the foot (below 0: under the thing)
    const k = smoothstep(0, 1, out.div(s.y).oneMinus().clamp(0, 1)); const away = length(positionWorld.sub(cameraPosition));
    m.colorNode = vec3(S.color); m.opacityNode = k.mul(k).mul(s.z).mul(S.strength).mul(smoothstep(far * 0.6, far, away).oneMinus());
  }
  const build = () => {
    for (const o of meshes) { scene.remove(o); o.geometry.dispose(); } meshes.length = 0;
    // things a landmark took away again (an instance shrunk to nothing) leave no mark; `of` and `i` name the instance
    const there = (c) => !c.of || Math.hypot(...c.of.instanceMatrix.array.slice(c.i * 16, c.i * 16 + 3)) > 1e-3;
    const cells = new Map(); for (const c of list.filter(there)) { const k = `${Math.floor(c.x / CELL)},${Math.floor(c.z / CELL)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(c); }
    for (const items of cells.values()) {
      const pos = []; const foot = []; const soft = []; const idx = [];
      for (const c of items) {
        const reach = c.reach ?? THREE.MathUtils.clamp(0.75 * Math.min(c.a, c.b), 0.05, 0.45); const w = c.a + reach; const h = c.b + reach; const co = Math.cos(c.yaw || 0); const si = Math.sin(c.yaw || 0);
        const nx = Math.min(24, Math.max(2, Math.ceil(w * 2 / 0.4))); const nz = Math.min(24, Math.max(2, Math.ceil(h * 2 / 0.4))); const base = pos.length / 3;
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
          const u = (i / nx * 2 - 1) * w; const v = (j / nz * 2 - 1) * h; const x = c.x + u * co + v * si; const z = c.z - u * si + v * co;
          pos.push(x, (c.flat ? c.y : heightmap.ground(x, z, c.y)) + 0.025, z); foot.push(u, v, c.a, c.b); soft.push(c.round ?? 1, reach, c.strength ?? 1);
        }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = base + j * (nx + 1) + i; idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('foot', new THREE.Float32BufferAttribute(foot, 4));
      g.setAttribute('soft', new THREE.Float32BufferAttribute(soft, 3)); g.setIndex(idx); g.computeBoundingSphere();
      const o = new THREE.Mesh(g, m); o.name = 'contacts'; o.renderOrder = 1; scene.add(o); meshes.push(o);
    }
  };
  const api = {
    S, list,
    add(items) { for (const c of [items].flat()) if (c.a > 0 && c.b > 0) list.push(c); dirty = true; return api; },
    // measure the foot of a model: the points of it that are within `lift` metres of the ground, in the model's own directions
    under(object, { lift = 0.14, ...more } = {}) {
      object.updateWorldMatrix(true, true); const yaw = more.yaw ?? new THREE.Euler().setFromQuaternion(object.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y; const co = Math.cos(yaw); const si = Math.sin(yaw);
      const v = new THREE.Vector3(); let a0 = Infinity; let a1 = -Infinity; let b0 = Infinity; let b1 = -Infinity; let y = Infinity;
      object.traverse((o) => { const p = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position; if (!p) return; const step = Math.max(1, Math.floor(p.count / 4000));
        for (let i = 0; i < p.count; i += step) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); const g = more.flat ? more.y : heightmap.ground(v.x, v.z, v.y + 0.3); if (v.y > g + lift || v.y < g - 1.5) continue;
          const a = v.x * co - v.z * si; const b = v.x * si + v.z * co; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); y = Math.min(y, v.y); } });
      if (a1 < a0) return api; const a = (a0 + a1) / 2; const b = (b0 + b1) / 2;
      return api.add({ x: a * co + b * si, z: -a * si + b * co, y: y + 0.3, a: Math.max(0.03, (a1 - a0) / 2), b: Math.max(0.03, (b1 - b0) / 2), yaw, round: 0.2, ...more });
    },
    update() { if (dirty) { dirty = false; build(); } },
  };
  return api;
}

// the soft disc under a person: the traveler's own (player.js), for everybody else who walks or stands about
export function footShadow(scene, heightmap, like) {
  const root = new THREE.Group(); const disc = new THREE.Mesh(net(), like.material.clone()); disc.renderOrder = 1; disc.frustumCulled = false; root.add(disc); root.visible = false; scene.add(root);
  return (person, heading, { sit = false } = {}) => {
    root.visible = person.visible; if (!person.visible) return; const { x, y, z } = person.position;
    spread(disc, x, z, heading, sit ? 0.87 : 0.62, sit ? 1.17 : 0.78, (a, b) => heightmap.ground(a, b, y + 0.5));
  };
}
