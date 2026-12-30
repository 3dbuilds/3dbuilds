// A bicycle helmet made of simple shapes, and a way to put something on a figure's head. Made for this template, MIT like the rest of it.
//   import { helmet, putOn } from '@engine/dev/helmet.js';      in place.js, createTrail(ctx):  putOn(ctx.player.root, helmet({ color: '#C8452F' }));
import * as THREE from 'three/webgpu';

/** For a head one unit wide, its middle at 0, front to +z like the figures. */
export function helmet({ color = '#C8452F', dark = '#1E2022' } = {}) {
  const g = new THREE.Group(); g.name = 'helmet'; const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.38 }); const black = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.85, side: THREE.DoubleSide });
  const dome = new THREE.SphereGeometry(0.62, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.5); const p = dome.attributes.position;
  // longer than wide, lower in front, a tail at the back
  for (let i = 0; i < p.count; i++) { let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const low = 1 - y / 0.62; z *= 1.2; if (z < 0) z -= 0.1 * low; y -= low * (z > 0 ? 0.02 : 0.14 * Math.min(1, -z / 0.6)); p.setXYZ(i, x, y, z); }
  dome.computeVertexNormals(); g.add(new THREE.Mesh(dome, shell)); const inner = new THREE.Mesh(dome.clone().scale(0.95, 0.95, 0.95), black); g.add(inner);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) { const vent = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.5, 4, 8), black); const h = Math.sqrt(Math.max(0, 0.62 ** 2 - x * x)); vent.scale.set(1, 1, 0.5); vent.rotation.x = Math.PI / 2; vent.position.set(x, h * 0.985, -0.02); g.add(vent); }
  const peak = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.66, 0.03, 24, 1, false, -0.75, 1.5), black); peak.scale.z = 1.32; peak.position.y = 0.03; g.add(peak);
  for (const s of [-1, 1]) { const strap = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.62, 0.06), black); strap.position.set(s * 0.5, -0.27, 0.12); strap.rotation.z = s * -0.18; g.add(strap); }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return g;
}

/** Puts `thing` on the head of a figure: as wide as the head is, wherever its joints lie. up: how far above the middle of the head, in head widths. */
export function putOn(root, thing, { up = 0.2, back = 0.02, size = 1.06 } = {}) {
  root.updateMatrixWorld(true); let bone = null; root.traverse((o) => { if (o.isBone && o.name === 'head') bone = o; }); if (!bone) { console.warn('putOn: the figure has no joint called head'); return null; }
  const box = new THREE.Box3(); const v = new THREE.Vector3(); const toRoot = root.matrixWorld.clone().invert();
  root.traverse((o) => { if (!o.isSkinnedMesh) return; const k = o.skeleton.bones.indexOf(bone); const { position: p, skinIndex: i, skinWeight: w } = o.geometry.attributes; if (k < 0) return;
    for (let n = 0; n < p.count; n++) { let has = 0; for (let c = 0; c < 4; c++) if (i.getComponent(n, c) === k) has += w.getComponent(n, c); if (has > 0.9) box.expandByPoint(v.fromBufferAttribute(p, n).applyMatrix4(o.bindMatrix).applyMatrix4(o.skeleton.boneInverses[k]).applyMatrix4(bone.matrixWorld).applyMatrix4(toRoot)); } });
  const wide = box.max.x - box.min.x; const mid = box.getCenter(new THREE.Vector3()); const m = new THREE.Matrix4().compose(new THREE.Vector3(mid.x, box.max.y - wide * (0.62 - up), mid.z - wide * back), new THREE.Quaternion(), new THREE.Vector3().setScalar(wide * size));
  thing.matrixAutoUpdate = false; thing.matrix.copy(bone.matrixWorld.clone().invert().multiply(root.matrixWorld).multiply(m)); bone.add(thing); return thing;
}
