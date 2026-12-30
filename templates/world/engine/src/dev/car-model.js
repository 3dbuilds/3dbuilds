// A plain open car made of simple shapes: to try the driving out before a landmark has its own model, and to show which named parts
// a model needs (see car.js). Front to -z, wheels on y = 0, metres: 4.2 long, 1.65 wide, wheelbase 2.45. No real make.
import * as THREE from 'three/webgpu';

export function devCar({ paint = '#C4483A' } = {}) {
  const M = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: 0.05 }); const red = M(paint, 0.45); const dark = M('#3E3B39', 0.85); dark.emissiveIntensity = 0.14;      // never quite black, also with the sun ahead
  const seat = M('#C9A77C', 0.85); const steel = M('#B9BBBD', 0.35, 0.6);
  const named = (m, name) => { m.name = name; return m; }; named(red, 'paint'); named(dark, 'trim'); named(seat, 'inside'); named(steel, 'chrome'); const tyres = named(dark.clone(), 'tyres'); const rims = named(steel.clone(), 'rims');      // the names vehicle.colors knows
  const g = new THREE.Group(); const add = (geo, mat, x, y, z, into = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); into.add(m); return m; }; const box = (w, h, d, ...rest) => add(new THREE.BoxGeometry(w, h, d), ...rest);
  box(1.3, 0.42, 1.45, red, 0, 0.6, -1.35); box(1.3, 0.42, 1.35, red, 0, 0.62, 1.4); for (const s of [-1, 1]) { box(0.14, 0.5, 1.4, red, s * 0.755, 0.52, 0.03); box(0.2, 0.2, 0.7, red, s * 0.72, 0.78, -1.24); box(0.2, 0.2, 0.7, red, s * 0.72, 0.78, 1.24); }
  box(1.4, 0.06, 1.5, dark, 0, 0.25, 0.03); box(1.4, 0.2, 0.2, dark, 0, 0.74, -0.55); for (const s of [-1, 1]) { box(0.48, 0.14, 0.5, seat, s * 0.37, 0.43, 0.25); box(0.48, 0.55, 0.12, seat, s * 0.37, 0.72, 0.55).rotation.x = -0.2; box(0.03, 0.42, 0.03, steel, s * 0.68, 1.0, -0.55).rotation.x = 0.4; } box(1.38, 0.03, 0.03, steel, 0, 1.19, -0.47);
  const steering = new THREE.Group(); steering.name = 'steering'; steering.position.set(-0.37, 0.76, -0.2); steering.rotation.x = -0.45; g.add(steering); add(new THREE.TorusGeometry(0.19, 0.014, 8, 32), dark, 0, 0, 0, steering); for (const a of [0, 2.1, -2.1]) box(0.02, 0.18, 0.012, steel, Math.sin(a) * 0.09, -Math.cos(a) * 0.09, 0, steering).rotation.z = a;
  for (const [n, x, z] of [['wheel_fl', -1, -1], ['wheel_fr', 1, -1], ['wheel_rl', -1, 1], ['wheel_rr', 1, 1]]) { const w = new THREE.Group(); w.name = n; w.position.set(x * 0.68, 0.31, z * 1.225); g.add(w); add(new THREE.CylinderGeometry(0.31, 0.31, 0.17, 28), tyres, 0, 0, 0, w).rotation.z = Math.PI / 2; for (const a of [0, 1.05, 2.1]) box(0.18, 0.05, 0.4, rims, 0, 0, 0, w).rotation.x = a; }
  return g;
}
// along the walking route of any landmark, as if it were a road
export const devRoad = (route) => { const p = [route[0]]; for (const q of route) { const l = p[p.length - 1]; if (Math.hypot(q[0] - l[0], q[2] - l[2]) > 1.5) p.push(q); } return { points: p, half: 3.2, lane: 1.8 }; };
