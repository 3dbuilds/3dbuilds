// A common raven, built from numbers: 63 cm from beak to tail, 1.25 m across the wings. The body is one smooth form, the wings and the
// tail are single feathers laid over each other, so that the outline is right from a few metres away: heavy curved beak, shaggy
// throat, wedge tail, and open fingers at the wing tips. Looks to -z, stands on y = 0.
//   const g = createRaven(); g.userData: fold(on) wings closed or open, flap(angle), peck(0..1), head, open
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// How light each point is, as a factor on the colour: black plumage reads by the light edges of its feathers
let seed = 7; const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function tone(g, f) { const n = g.attributes.position.count; const c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const v = f(i); c[i * 3] = v; c[i * 3 + 1] = v; c[i * 3 + 2] = v * 1.06; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }

// a tube through rings { y, z, x, w, h }: w and h are half the width and half the height there
function loft(rings, around = 14) {
  const pos = []; const idx = []; const n = rings.length;
  rings.forEach((r, i) => {
    const a = rings[Math.max(0, i - 1)]; const b = rings[Math.min(n - 1, i + 1)]; const dy = b.y - a.y; const dz = b.z - a.z; const l = Math.hypot(dy, dz) || 1;      // each ring stands square to the line
    for (let k = 0; k < around; k++) { const t = k / around * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t); pos.push((r.x || 0) + c * r.w, r.y + s * r.h * -dz / l * -1, r.z + s * r.h * dy / l * -1); }
  });
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < around; k++) { const a = i * around + k; const b = i * around + (k + 1) % around; idx.push(a, b, a + around, b, b + around, a + around); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return tone(g, () => 0.8 + dice() * 0.3);
}

// one feather from `at` towards `to`: a long leaf with a raised shaft, `side` is the way across it, `round` how blunt its tip is
const TIP = [0, 0.22, 0.48, 0.72, 0.86, 0.94, 0.985, 1];        // closer together towards the tip, so that it is round
const V = (x, y, z) => new THREE.Vector3(x, y, z);
function feather(at, to, side, width, { round = 0.6, sag = 0, lift = 0.18 } = {}) {
  const along = to.clone().sub(at); const across = side.clone().normalize(); const up = along.clone().normalize().cross(across).normalize(); const pos = []; const idx = [];
  for (let i = 0; i < TIP.length; i++) {
    const t = TIP[i]; const w = width * 0.5 * Math.min(1, 0.45 + t * 1.6) * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - round) / (1 - round)) ** 2)); const p = at.clone().addScaledVector(along, t); p.y -= sag * t * t;
    for (const [s, h] of [[-1, 0], [0, 1], [1, 0]]) { const q = p.clone().addScaledVector(across, s * w).addScaledVector(up, h * w * lift); pos.push(q.x, q.y, q.z); }
    if (i) { const a = (i - 1) * 3; for (const k of [0, 1]) idx.push(a + k, a + k + 1, a + k + 3, a + k + 1, a + k + 4, a + k + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const own = 0.75 + dice() * 0.5; return tone(g, (i) => own * (i % 3 === 1 ? 0.55 + TIP[Math.floor(i / 3)] * 0.35 : 1.0 + TIP[Math.floor(i / 3)] * 0.9));
}
const lerp = (a, b, t) => a + (b - a) * t;

let parts = null;
function build() {
  // ---- standing: the back slopes down to the tail. All of it hangs on the hips at y = 0.2
  const body = [loft([{ y: 0.36, z: -0.165, w: 0.034, h: 0.036 }, { y: 0.345, z: -0.14, w: 0.056, h: 0.056 }, { y: 0.315, z: -0.10, w: 0.074, h: 0.076 }, { y: 0.28, z: -0.045, w: 0.086, h: 0.088 }, { y: 0.247, z: 0.02, w: 0.084, h: 0.082 },
    { y: 0.216, z: 0.09, w: 0.066, h: 0.062 }, { y: 0.19, z: 0.155, w: 0.042, h: 0.036 }, { y: 0.174, z: 0.205, w: 0.024, h: 0.016 }, { y: 0.168, z: 0.225, w: 0.004, h: 0.003 }])];
  const thighs = []; for (const s of [-1, 1]) thighs.push(loft([{ x: s * 0.042, y: 0.235, z: 0.01, w: 0.032, h: 0.036 }, { x: s * 0.044, y: 0.175, z: 0.018, w: 0.026, h: 0.03 }, { x: s * 0.043, y: 0.125, z: 0.03, w: 0.011, h: 0.012 }, { x: s * 0.043, y: 0.115, z: 0.032, w: 0.002, h: 0.002 }], 8));      // feathered thighs
  // tail: a wedge, the middle feathers the longest
  for (let i = -3; i <= 3; i++) { const l = 0.235 - Math.abs(i) * 0.022; const a = i * 0.075; body.push(feather(V(i * 0.007, 0.186 - Math.abs(i) * 0.002, 0.18), V(i * 0.007 + Math.sin(a) * l, 0.186 - l * 0.36, 0.18 + Math.cos(a) * l * 0.93), V(1, 0, 0), 0.036, { round: 0.78, lift: 0.1 })); }
  // ---- head: turns on the neck at y = 0.35, z = -0.15
  const head = [loft([{ y: -0.03, z: 0.03, w: 0.036, h: 0.036 }, { y: 0.0, z: 0.0, w: 0.05, h: 0.05 }, { y: 0.032, z: -0.028, w: 0.046, h: 0.05 }, { y: 0.056, z: -0.052, w: 0.043, h: 0.045 }, { y: 0.064, z: -0.082, w: 0.036, h: 0.037 }, { y: 0.062, z: -0.108, w: 0.025, h: 0.027 }, { y: 0.059, z: -0.124, w: 0.015, h: 0.018 }])];
  for (let r = 0; r < 3; r++) for (let i = -2; i <= 2; i++) { const a = i * 0.42 + (r % 2) * 0.2; const y = 0.026 - r * 0.02; const z = -0.068 + r * 0.02; head.push(feather(V(Math.sin(a) * 0.03, y, z - Math.cos(a) * 0.006), V(Math.sin(a) * 0.036, y - 0.044, z - 0.014 + r * 0.004), V(Math.cos(a), 0, Math.sin(a)), 0.02, { round: 0.3, lift: 0.3 })); }      // shaggy throat
  const beak = [loft([{ y: 0.064, z: -0.106, w: 0.017, h: 0.018 }, { y: 0.062, z: -0.13, w: 0.0145, h: 0.0175 }, { y: 0.059, z: -0.155, w: 0.0115, h: 0.015 }, { y: 0.053, z: -0.177, w: 0.008, h: 0.011 }, { y: 0.045, z: -0.192, w: 0.004, h: 0.006 }, { y: 0.039, z: -0.198, w: 0.0008, h: 0.001 }], 10)];
  const eyes = [-1, 1].map((s) => new THREE.SphereGeometry(0.0062, 8, 6).translate(s * 0.0345, 0.07, -0.082));
  // ---- legs: they stay where they are when the body bends down
  const legs = [];
  for (const s of [-1, 1]) {
    const bar = (a, b, r0, r1) => { const d = b.clone().sub(a); const g = new THREE.CylinderGeometry(r1, r0, d.length(), 6).translate(0, d.length() / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); legs.push(g.translate(a.x, a.y, a.z)); };
    const foot = V(s * 0.045, 0.008, 0.008); bar(V(s * 0.043, 0.13, 0.03), foot, 0.007, 0.0055);
    for (const a of [-0.5, 0, 0.5]) { const mid = foot.clone().add(V(Math.sin(a) * 0.032, 0.002, -Math.cos(a) * 0.032)); bar(foot, mid, 0.0055, 0.0045); bar(mid, foot.clone().add(V(Math.sin(a) * 0.056, -0.006, -Math.cos(a) * 0.056)), 0.0045, 0.0015); }
    bar(foot, foot.clone().add(V(0, -0.005, 0.038)), 0.005, 0.0015);
  }
  // ---- wing closed: small feathers at the shoulder, then longer ones, the long flight feathers underneath reaching over the tail
  const closed = [];
  for (const s of [-1, 1]) {
    const row = (n, from0, from1, len0, len1, wide, off, drop) => { for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; const at = V(s * lerp(from0[0], from1[0], t) + s * off, lerp(from0[1], from1[1], t), lerp(from0[2], from1[2], t)); const l = lerp(len0, len1, t); const to = at.clone().add(V(-s * l * 0.10, -l * (drop + t * 0.1), l * 0.9)); closed.push(feather(at, to, V(s * 0.25, 1, 0.42), wide, { round: 0.62, lift: 0.22 * -s })); } };
    row(6, [0.066, 0.262, 0.03], [0.05, 0.215, 0.05], 0.30, 0.22, 0.042, 0.004, 0.32);          // primaries
    row(6, [0.078, 0.315, -0.04], [0.074, 0.222, 0.0], 0.20, 0.15, 0.046, 0.007, 0.34);         // secondaries
    row(6, [0.074, 0.335, -0.085], [0.076, 0.228, -0.055], 0.12, 0.09, 0.044, 0.011, 0.36);     // coverts
    row(5, [0.062, 0.346, -0.115], [0.070, 0.25, -0.095], 0.075, 0.06, 0.038, 0.012, 0.38);     // shoulder
  }
  // ---- wing open, the right one (+x), turning at the shoulder: arm, coverts, twelve feathers behind the arm, eight open fingers
  const open = []; const arm = [V(0, 0, 0), V(0.15, 0.012, -0.035), V(0.30, 0.008, -0.012)];
  const onArm = (t) => (t < 0.5 ? arm[0].clone().lerp(arm[1], t * 2) : arm[1].clone().lerp(arm[2], t * 2 - 1));
  open.push(loft([0, 0.25, 0.5, 0.75, 1].map((t) => { const p = onArm(t); return { x: 0, y: p.y, z: p.x, w: lerp(0.02, 0.009, t), h: lerp(0.022, 0.009, t), k: p.z }; }).map((r) => ({ y: r.y, z: r.z, w: r.w, h: r.h, x: r.k })), 8).rotateY(Math.PI / 2).scale(1, 1, -1));
  for (let i = 0; i < 11; i++) { const t = i / 10; const at = onArm(t * 0.98); open.push(feather(at, at.clone().add(V(0.02 + t * 0.045, -0.006, 0.20 - t * 0.01)), V(1, 0, 0), 0.05, { round: 0.75, lift: 0.08 })); }
  for (let i = 0; i < 11; i++) { const t = i / 10; const at = onArm(t).add(V(0, 0.006, -0.004)); open.push(feather(at, at.clone().add(V(0.012 + t * 0.02, 0, 0.10)), V(1, 0, 0), 0.046, { round: 0.55, lift: 0.12 })); }
  for (let i = 0; i < 9; i++) { const t = i / 8; const a = lerp(1.32, 0.05, t); const l = lerp(0.23, 0.31, Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.62)) * (i === 8 ? 0.86 : 1); const at = arm[2].clone().add(V(-0.012 + t * 0.012, -i * 0.0006, 0.004 - t * 0.012)); open.push(feather(at, at.clone().add(V(Math.cos(a) * l, 0.018 * t, Math.sin(a) * l)), V(-Math.sin(a), 0, Math.cos(a)), 0.044, { round: 0.72, sag: -0.02 * t, lift: 0.08 })); }
  const one = (list) => mergeGeometries(list.map((g) => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') q.deleteAttribute(k); if (!q.attributes.color) tone(q, () => 1); return q; }));
  const right = one(open); const left = right.clone(); left.scale(-1, 1, 1);
  { const p = left.attributes.position; const n = left.attributes.normal; const c = left.attributes.color; for (const a of [p, n, c]) for (let i = 0; i < a.count; i += 3) { const x = a.getX(i + 1); const y = a.getY(i + 1); const z = a.getZ(i + 1); a.setXYZ(i + 1, a.getX(i + 2), a.getY(i + 2), a.getZ(i + 2)); a.setXYZ(i + 2, x, y, z); } }      // mirrored: the faces turn round
  const plumage = new THREE.MeshPhysicalMaterial({ color: 0x3b3d48, roughness: 0.55, specularIntensity: 0.28, vertexColors: true, side: THREE.DoubleSide }); const horn = new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.36 }); const eye = new THREE.MeshStandardMaterial({ color: 0x1a0f08, roughness: 0.08 });
  return { body: one(body), head: one(head), beak: one([...beak]), eyes: one(eyes), legs: one(legs), thighs: one(thighs), closed: one(closed), right, left, plumage, horn, eye };
}

const HIP = 0.2; const NECK = V(0, 0.35, -0.15); const SHOULDER = V(0.045, 0.325, -0.07);
export function createRaven({ shadow = true } = {}) {
  const P = parts ||= build(); const g = new THREE.Group(); const lean = new THREE.Group(); lean.position.y = HIP; const inner = new THREE.Group(); inner.position.y = -HIP; lean.add(inner);
  const add = (geo, mat, to) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = shadow; to.add(m); return m; };
  add(P.body, P.plumage, inner); const legs = add(P.legs, P.horn, g); const thighs = add(P.thighs, P.plumage, g); const closed = add(P.closed, P.plumage, inner);
  const head = new THREE.Group(); head.position.copy(NECK); add(P.head, P.plumage, head); add(P.beak, P.horn, head); add(P.eyes, P.eye, head); inner.add(head);
  const wing = (geo, s) => { const w = new THREE.Group(); w.position.set(SHOULDER.x * s, SHOULDER.y, SHOULDER.z); add(geo, P.plumage, w); w.rotation.order = 'ZXY'; inner.add(w); return w; };
  const wr = wing(P.right, 1); const wl = wing(P.left, -1); let open = false;
  const u = g.userData = { head,
    fold(on) { open = !on; closed.visible = on; wl.visible = wr.visible = !on; legs.visible = thighs.visible = on; lean.rotation.x = on ? 0 : -0.42; head.rotation.x = on ? 0 : 0.3; for (const w of [wl, wr]) w.rotation.x = 0.42; },      // in the air the back is level, the legs are drawn in
    flap(a) { wr.rotation.z = a; wl.rotation.z = -a; },
    peck(v) { if (open) return; lean.rotation.x = -0.75 * v; head.rotation.x = -0.55 * v; },
  };
  u.fold(true); lean.add(inner); g.add(lean); return g;
}
