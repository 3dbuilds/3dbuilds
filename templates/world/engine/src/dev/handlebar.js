// The handlebar of the plain bicycle: a bent tube in its clamp, ribbed rubber grips, two brake levers and their cables. It is in the middle of the picture the whole
// ride long when one looks through the rider's eyes, so it is finer than the rest. Dark, but no black: black swallows the light from the ground.
//   handlebar(into, L, grip)    into: the group that turns; L: a point of the bicycle → a point in it; grip: { l, r } the groups in the middle of each grip
import * as THREE from 'three/webgpu';

export const GRIP = { x: 0.25, y: 0.897, z: -0.205, r: 0.0165 };
export function handlebar(into, L, grip) {
  const M = (color, roughness, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness }); const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const metal = M('#43474C', 0.42, 0.35); const rubber = M('#45474B', 0.95); const ring = M('#8C9299', 0.4, 0.6); const lever = M('#A4A9AF', 0.38, 0.6); const cable = M('#34363A', 0.7);
  const add = (g, m, to = into) => { const o = new THREE.Mesh(g, m); to.add(o); return o; }; const pipe = (points, r, m, along = 24, round = 14) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => L(V(...p)))), along, r, round), m);
  const { x, y, z, r } = GRIP;
  pipe([[-x - 0.055, y, z], [-x + 0.06, y, z], [-0.13, 0.889, -0.226], [-0.075, 0.868, -0.272], [-0.03, 0.863, -0.284], [0.03, 0.863, -0.284], [0.075, 0.868, -0.272], [0.13, 0.889, -0.226], [x - 0.06, y, z], [x + 0.055, y, z]], 0.0112, metal, 56);
  // the stem: a cap on the steerer and a clamp round the bar with its bolts
  const lies = (g, m, p, to = into) => { const o = add(g, m, to); o.position.copy(p); o.rotation.z = Math.PI / 2; return o; };
  lies(new THREE.CylinderGeometry(0.0195, 0.0195, 0.05, 18), metal, L(V(0, 0.863, -0.284))); for (const s of [-1, 1]) for (const d of [-1, 1]) { const b = add(new THREE.SphereGeometry(0.0042, 8, 6), ring); b.position.copy(L(V(s * 0.016, 0.863 + 0.0175, -0.284 + d * 0.0095))); }
  // ribs run round the grip; a ring holds it at either end
  const ribs = [[0.0005, -0.06], [r, -0.06]]; for (let i = 0; i < 15; i++) { const a = -0.054 + i * 0.0072; ribs.push([r, a], [r, a + 0.0038], [r - 0.0019, a + 0.0046], [r - 0.0019, a + 0.0064]); } ribs.push([r, 0.056], [r, 0.06], [0.0005, 0.06]);
  for (const [side, s] of [['l', -1], ['r', 1]]) {
    const g = grip[side]; lies(new THREE.LatheGeometry(ribs.map(([a, b]) => new THREE.Vector2(a, b)), 18), rubber, V(0, 0, 0), g); for (const e of [-0.0585, 0.0585]) lies(new THREE.CylinderGeometry(r + 0.0016, r + 0.0016, 0.006, 18), e * s > 0 ? rubber : ring, V(e, 0, 0), g);
    // the brake: a band round the bar, the lever before the fingers, the cable in a bow to the head tube
    lies(new THREE.CylinderGeometry(0.0158, 0.0158, 0.013, 14), metal, V(-s * 0.076, 0, 0), g); pipe([[s * (x - 0.076), y - 0.003, z - 0.008], [s * (x - 0.072), y - 0.007, z - 0.034], [s * (x - 0.06), y - 0.009, z - 0.046]], 0.0066, metal, 8, 10);
    pipe([[s * (x - 0.066), y - 0.009, z - 0.044], [s * (x - 0.035), y - 0.012, z - 0.056], [s * (x + 0.005), y - 0.014, z - 0.057], [s * (x + 0.04), y - 0.016, z - 0.061]], 0.0045, lever, 16, 10);
    pipe([[s * (x - 0.078), y - 0.006, z - 0.03], [s * (x - 0.115), y + 0.004, z - 0.07], [s * 0.075, y - 0.01, z - 0.135], [s * 0.028, y - 0.09, z - 0.165], [s * 0.016, y - 0.2, z - 0.155]], 0.0026, cable, 26, 7);
  }
}
