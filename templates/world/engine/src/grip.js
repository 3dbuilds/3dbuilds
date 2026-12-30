// Hands that close round a bar. The figures have one bone for the whole hand and none for the fingers, so a hand on a handlebar would lie on it stretched out.
// Here the points of the fingers are bent once into a hook round the bar and the thumb is laid under it; hold.close(0 … 1) goes from the one to the other.
//   const hold = createHold(rig, root)            null when the figure has fingers of its own bones, or a hand this cannot read: then nothing changes
//   vehicle.hold: false                           leaves the hands as they are, for gloves or a figure that already grip
//   hold.place(side, grip, inward, fwd, up, r)    → { wrist, turn }: where the hand bone belongs, in world space, so that the bar (radius r) lies in the hook
import * as THREE from 'three/webgpu';

const FINGER = /thumb|index|middle|ring|pinky|finger/i; const step = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/** The shape of one hand from its points [x, y, z] in the frame of its bone (y runs from the wrist to the finger tips) → numbers for bend(), or null.
 *  How the palm lies in that frame differs from figure to figure, so it is read from the points: the fingers lie side by side, and the thumb stands out */
export function readHand(points, left) {
  if (points.length < 60) return null; const len = Math.max(...points.map((p) => p[1])); if (!(len > 0)) return null; const mean = (l, f) => l.reduce((s, p) => s + f(p), 0) / Math.max(1, l.length);
  const fingers = points.filter((p) => p[1] > len * 0.68 && p[1] < len * 0.92); const mx = mean(fingers, (p) => p[0]); const mz = mean(fingers, (p) => p[2]); let xx = 0; let xz = 0; let zz = 0; for (const p of fingers) { const a = p[0] - mx; const b = p[2] - mz; xx += a * a; xz += a * b; zz += b * b; }
  const across = 0.5 * Math.atan2(2 * xz, xx - zz); let ux = -Math.sin(across); let uz = Math.cos(across); const s = left ? 1 : -1;      // u: out of the palm; t: from the little finger to the thumb, at right angles to u
  const out = points.reduce((m, p) => { const d = Math.hypot(p[0] - mx, p[2] - mz); return p[1] > len * 0.3 && p[1] < len * 0.85 && d > m[0] ? [d, p] : m; }, [0, null])[1]; if (!out) return null;
  const cut = (p) => [p[0] * ux + p[2] * uz, p[1], (p[2] * ux - p[0] * uz) * s]; const [, , ct] = cut([mx, 0, mz]); let o = cut(out); if (o[2] < ct) { ux = -ux; uz = -uz; o = cut(out); }
  const all = points.map(cut); const c0 = cut([mx, 0, mz])[2]; const row = all.filter((p) => p[1] > len * 0.68 && p[1] < len * 0.92); const wide = Math.max(...row.map((p) => p[2])); const narrow = Math.min(...row.map((p) => p[2])); if (o[2] < c0 || o[0] < mean(row, (p) => p[0]) - len * 0.1) return null;      // the thumb is on its own side and not behind the hand
  // the middle line of the fingers as they are, in rows along the hand, and half their thickness
  const v0 = len * 0.55; const N = 6; const line = []; let half = 0; const slim = all.filter((p) => p[2] < narrow + (wide - narrow) * 0.85);
  for (let i = 0; i <= N; i++) { const v = v0 + ((len - v0) * i) / N; const near = slim.filter((p) => Math.abs(p[1] - v) < (len - v0) / N); if (!near.length) return null; line.push([mean(near, (p) => p[0]), v]); }
  { const near = slim.filter((p) => Math.abs(p[1] - v0) < len * 0.05).map((p) => p[0]).sort((a, b) => a - b); half = Math.min(len * 0.11, (near[Math.floor(near.length * 0.9)] - near[Math.floor(near.length * 0.1)]) / 2); }
  const run = [0]; for (let i = 1; i <= N; i++) run.push(run[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  // the thumb stands out in front of the palm: where it begins, and the line it runs along
  const u0 = line[0][0]; const root = u0 + half * 1.3; const thumb = all.filter((p) => p[0] > root && p[1] < len * 0.8); if (thumb.length < 8 || Math.max(...thumb.map((p) => p[0])) < u0 + half * 2.6) return null; const tu = mean(thumb, (p) => p[0]); const tv = mean(thumb, (p) => p[1]); const slope = Math.max(0, Math.min(1.5, thumb.reduce((q, p) => q + (p[0] - tu) * (p[1] - tv), 0) / thumb.reduce((q, p) => q + (p[0] - tu) ** 2, 1e-9)));
  return { len, ux, uz, s, wide, narrow, v0, line, run, half, u0, root, slope, tv: tv - slope * (tu - root) };
}
/** Where the bar (radius r, in the hand's own measure) lies in the closed hand: [towards the palm, along the hand] */
export const barIn = (h, r) => [h.u0 + r + h.half, h.v0];
/** One point and its normal, open → closed */
export function bend(h, r, [x, y, z], [nx, ny, nz]) {
  const u = x * h.ux + z * h.uz; const t = (z * h.ux - x * h.uz) * h.s; let nu = nx * h.ux + nz * h.uz; const nt = (nz * h.ux - nx * h.uz) * h.s; const thumb = u > h.root && y < h.len * 0.8;
  let U = u; let V = y; let T = t; let nv = ny;
  if (y > h.v0 && !thumb) {      // the fingers: the way along them becomes an arc round the bar
    const f = Math.min(h.line.length - 1.001, ((y - h.v0) / (h.len - h.v0)) * (h.line.length - 1)); const i = Math.floor(f); const [a, b] = [h.line[i], h.line[i + 1]]; const c = a[0] + (b[0] - a[0]) * (f - i); const s = h.run[i] + (h.run[i + 1] - h.run[i]) * (f - i); const slope = Math.atan2(b[0] - a[0], b[1] - a[1]) * step(f);
    const R = r + h.half; const angle = Math.min(s / R, 3.6); const off = R - (u - c) * Math.cos(slope); const [bu, bv] = barIn(h, r); const q = angle - slope;
    U = bu - Math.cos(angle) * off; V = bv + Math.sin(angle) * off; [nu, nv] = [nu * Math.cos(q) + nv * Math.sin(q), nv * Math.cos(q) - nu * Math.sin(q)];
  }
  if (thumb) {      // the thumb: under the bar on the wrist's side of it and round, beside the forefinger. A little shorter, so that it does not meet the finger tips
    const [bu, bv] = barIn(h, r); const R = r + h.half * 0.7; const tilt = Math.atan(h.slope); const d = u - h.root; const s = (d / Math.cos(tilt)) * 0.8; const off = (y - (h.tv + h.slope * d)) * Math.cos(tilt); const first = Math.max(1e-4, bu - h.root); const a = Math.max(0, s - first) / R; const flat = Math.min(1, s / first);
    const cu = s < first ? h.root + s : bu + Math.sin(a) * R; const cv = s < first ? h.tv + (bv - R - h.tv) * flat : bv - Math.cos(a) * R; U = cu - Math.sin(a) * off; V = cv + Math.cos(a) * (off + (y - (h.tv + h.slope * d) - off) * (1 - flat)); T = t + s * 0.4; const q = a - tilt * flat; [nu, nv] = [nu * Math.cos(q) - nv * Math.sin(q), nv * Math.cos(q) + nu * Math.sin(q)];
  }
  const back = (a, b, c) => [a * h.ux - c * h.s * h.uz, b, a * h.uz + c * h.s * h.ux]; return [back(U, V, T), back(nu, nv, nt)];
}

const _m = new THREE.Matrix4(); const _u = new THREE.Vector3(); const _v = new THREE.Vector3(); const _t = new THREE.Vector3(); const _p = new THREE.Vector3(); const _s = new THREE.Vector3(); const AX = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
export function createHold(rig, root, radius = 0.0165) { if (rig.hold === undefined) rig.hold = readHold(rig, root, radius); return rig.hold; }      // one for each figure: a bicycle and a car bend the same hands
function readHold(rig, root, radius) {
  const meshes = []; root.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.normal) meshes.push(o); }); const hands = {}; const moved = []; let now = 0;
  if (meshes.some((o) => o.skeleton.bones.some((b) => FINGER.test(b.name)))) return null;
  for (const side of ['l', 'r']) {
    const bone = rig.bones[`hand_${side}`]; if (!bone) return null; const seen = new Set(); const found = [];
    for (const o of meshes) {
      const k = o.skeleton.bones.indexOf(bone); const { position: P, normal: N, skinIndex: si, skinWeight: sw } = o.geometry.attributes; if (k < 0 || o.name === 'shadow_figure' || seen.has(P)) continue; seen.add(P); const into = new THREE.Matrix4().multiplyMatrices(o.skeleton.boneInverses[k], o.bindMatrix); const turn = new THREE.Matrix3().getNormalMatrix(into);
      for (let i = 0; i < si.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === k) w += sw.getComponent(i, c); if (w > 0.5) found.push({ P, i, into, p: _p.fromBufferAttribute(P, i).applyMatrix4(into).toArray(), n: _s.fromBufferAttribute(N, i).applyMatrix3(turn).normalize().toArray() }); }
    }
    const h = readHand(found.map((f) => f.p), side === 'l'); if (!h) return null; hands[side] = h; moved.push([h, found]);
  }
  // the figure gets points of its own: another visitor may be drawn from the same ones
  const own = new Map(); for (const o of meshes) if (o.name !== 'shadow_figure' && moved.some(([, l]) => l.some((f) => f.P === o.geometry.attributes.position))) {
    const { position: P, normal: N } = o.geometry.attributes; if (!own.has(P)) { const copy = (a) => { const out = new THREE.Float32BufferAttribute(new Float32Array(a.count * 3), 3); for (let i = 0; i < a.count; i++) out.setXYZ(i, a.getX(i), a.getY(i), a.getZ(i)); return out; }; own.set(P, { P: copy(P), N: copy(N) }); }
    const g = new THREE.BufferGeometry(); g.setIndex(o.geometry.index); for (const [n, a] of Object.entries(o.geometry.attributes)) g.setAttribute(n, a); for (const gr of o.geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex); g.setAttribute('position', own.get(P).P); g.setAttribute('normal', own.get(P).N); g.boundingBox = o.geometry.boundingBox; g.boundingSphere = o.geometry.boundingSphere; o.geometry = g;
  }
  const points = moved.flatMap(([h, list]) => list.map((f) => { const [p, n] = bend(h, radius, f.p, f.n); const back = f.into.clone().invert(); const to = own.get(f.P); return { ...to, i: f.i, a: [0, 1, 2].map((c) => to.P.getComponent(f.i, c)), b: _p.fromArray(p).applyMatrix4(back).toArray(), na: [0, 1, 2].map((c) => to.N.getComponent(f.i, c)), nb: _s.fromArray(n).transformDirection(back).toArray() }; }));
  return {
    hands,
    close(k) {
      if (Math.abs(k - now) < 0.004 && !(k !== now && (k === 0 || k === 1))) return; now = k; const L = (a, b, c) => a[c] + (b[c] - a[c]) * k;
      for (const q of points) { q.P.setXYZ(q.i, L(q.a, q.b, 0), L(q.a, q.b, 1), L(q.a, q.b, 2)); _p.set(L(q.na, q.nb, 0), L(q.na, q.nb, 1), L(q.na, q.nb, 2)).normalize(); q.N.setXYZ(q.i, _p.x, _p.y, _p.z); } for (const { P, N } of own.values()) { P.needsUpdate = true; N.needsUpdate = true; }
    },
    place(side, grip, inward, fwd, up) {
      const h = hands[side]; _t.copy(inward).normalize(); _v.copy(fwd).addScaledVector(up, -0.32); _v.addScaledVector(_t, -_v.dot(_t)).normalize(); _u.crossVectors(_v, _t).multiplyScalar(side === 'l' ? 1 : -1); const size = rig.bones[`hand_${side}`].getWorldScale(_s).x; const [bu, bv] = barIn(h, radius);
      AX[0].copy(_u).multiplyScalar(h.ux).addScaledVector(_t, -h.s * h.uz); AX[1].copy(_v); AX[2].copy(_u).multiplyScalar(h.uz).addScaledVector(_t, h.s * h.ux); _m.makeBasis(...AX); const mid = ((h.wide + h.narrow) / 2) * size;
      return { wrist: grip.clone().addScaledVector(_u, -bu * size).addScaledVector(_v, -bv * size).addScaledVector(_t, -mid), turn: new THREE.Quaternion().setFromRotationMatrix(_m) };
    },
  };
}
