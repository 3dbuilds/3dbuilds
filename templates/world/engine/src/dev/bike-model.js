// A plain bicycle made of simple shapes: to try the riding out before a landmark has its own model, and to show which named parts
// a model needs (see bike.js). Front to -z, wheels on y = 0, metres, for a rider of 1.55 m.
import * as THREE from 'three/webgpu';
import { attribute, vertexColor } from 'three/tsl';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRIP, handlebar } from './handlebar.js';

export function devBike({ frame = '#E9E4D6', fork = '#E0A526', dark = '#26282B', tyre = 0.12 } = {}) {
  const M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }); const paint = M(frame, 0.45); const front = M(fork, 0.45); const black = M(dark, 0.85); const steel = M('#9aa0a6', 0.35, 0.8);
  const g = new THREE.Group(); const Y = new THREE.Vector3(0, 1, 0); const V = (...a) => new THREE.Vector3(...a);
  const tube = (into, a, b, r, mat) => { const d = b.clone().sub(a); const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 10), mat); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.normalize()); into.add(m); return m; };
  const node = (name, into, p) => { const o = new THREE.Group(); o.name = name; o.position.copy(p); into.add(o); return o; };
  const wheel = (name, into, p) => { const w = node(name, into, p); const t = new THREE.Mesh(new THREE.TorusGeometry(0.33 - tyre / 2, tyre / 2, 10, 36), black); t.rotation.y = Math.PI / 2; w.add(t); const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 10), steel); hub.rotation.z = Math.PI / 2; w.add(hub); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; tube(w, V(0, 0, 0), V(0, Math.cos(a) * 0.22, Math.sin(a) * 0.22), 0.0025, steel); } return w; };
  const R = V(0, 0.33, 0.51); const F = V(0, 0.33, -0.51); const crankAt = V(0, 0.29, 0.1); const seatTop = V(0, 0.72, 0.27); const head = V(0, 0.7, -0.33); const low = V(0, 0.56, -0.37);
  wheel('wheel_r', g, R); tube(g, crankAt, V(0, 0.62, 0.225), 0.018, paint); tube(g, crankAt, low, 0.024, paint); tube(g, V(0, 0.6, 0.22), head, 0.02, paint); tube(g, V(0, 0.62, 0.225), seatTop, 0.013, steel);
  for (const s of [-1, 1]) { tube(g, crankAt.clone().add(V(s * 0.04, 0, 0)), R.clone().add(V(s * 0.08, 0, 0)), 0.011, paint); tube(g, V(s * 0.015, 0.6, 0.22), R.clone().add(V(s * 0.08, 0, 0)), 0.009, paint); }
  const saddle = node('saddle', g, seatTop); const pad = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.15, 6, 12), black); pad.rotation.x = Math.PI / 2; pad.scale.set(1.15, 1, 0.55); pad.position.set(0, -0.03, -0.02); saddle.add(pad);
  const crank = node('crank', g, crankAt); const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.006, 6, 24), steel); ring.rotation.y = Math.PI / 2; ring.position.x = 0.05; crank.add(ring); tube(crank, V(-0.09, 0, 0), V(0.09, 0, 0), 0.012, steel);
  for (const [n, s] of [['pedal_l', -1], ['pedal_r', 1]]) { tube(crank, V(s * 0.08, 0, 0), V(s * 0.09, s * 0.15, 0), 0.01, steel); const p = node(n, crank, V(s * 0.14, s * 0.15, 0)); const plate = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.07), black); p.add(plate); }
  // the bars turn round the head tube: a group whose own y runs along it
  const bars = node('bars', g, low); bars.quaternion.setFromUnitVectors(Y, head.clone().sub(low).normalize()); const inv = bars.quaternion.clone().invert(); const L = (p) => p.clone().sub(low).applyQuaternion(inv);
  tube(bars, L(low), L(V(0, 0.86, -0.28)), 0.02, paint); wheel('wheel_f', bars, L(F)).quaternion.copy(inv);
  for (const s of [-1, 1]) { tube(bars, L(low.clone().add(V(s * 0.08, 0.02, 0))), L(F.clone().add(V(s * 0.08, 0, 0))), 0.013, front); }
  const grip = Object.fromEntries([['l', -1], ['r', 1]].map(([k, s]) => [k, node(`grip_${k}`, bars, L(V(s * GRIP.x, GRIP.y, GRIP.z)))])); handlebar(bars, L, grip);
  tube(bars, L(low.clone().add(V(-0.08, 0.02, 0))), L(low.clone().add(V(0.08, 0.02, 0))), 0.016, front);
  return joined(g);
}

// Everything that does not turn by itself becomes one mesh: a bicycle of 47 pieces would cost 47 draw calls, and as many again for its shadow. Colour, roughness and
// metal are kept on the points, so one material does for all. What is left: the frame with the saddle, the bars with the grips, two wheels, the crank, two pedals
const TURNS = ['wheel_f', 'wheel_r', 'crank', 'pedal_l', 'pedal_r', 'bars'];
function joined(root) {
  const mat = new THREE.MeshStandardNodeMaterial(); const look = attribute('look', 'vec2'); mat.colorNode = vertexColor(); mat.roughnessNode = look.x; mat.metalnessNode = look.y; root.updateMatrixWorld(true);
  const parts = new Map([[root, []]]); root.traverse((o) => { if (TURNS.includes(o.name)) parts.set(o, []); }); const meshes = []; root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  for (const m of meshes) {
    let own = m.parent; while (!parts.has(own)) own = own.parent; const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(own.matrixWorld.clone().invert().multiply(m.matrixWorld)); const n = g.attributes.position.count; const c = m.material.color;
    g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); g.setAttribute('look', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => (i % 2 ? m.material.metalness : m.material.roughness)), 2)); g.deleteAttribute('uv'); parts.get(own).push(g); m.removeFromParent();
  }
  for (const [own, list] of parts) if (list.length) { const m = new THREE.Mesh(mergeVertices(mergeGeometries(list)), mat); m.name = `${own.name || 'frame'}_mesh`; own.add(m); }
  return root;
}

export function devSledge() {
  const g = new THREE.Group(); const orange = new THREE.MeshStandardMaterial({ color: '#E8862E', roughness: 0.6 }); const cloth = new THREE.MeshStandardMaterial({ color: '#3B3D42', roughness: 0.95 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 1.5), orange); hull.position.y = 0.09; g.add(hull); const load = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.9, 6, 14), cloth); load.rotation.x = Math.PI / 2; load.position.y = 0.3; g.add(load);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 6), cloth); b.rotation.x = Math.PI / 2 + 0.14; b.position.set(s * 0.12, 0.24, -1.33); g.add(b); } return g;
}
