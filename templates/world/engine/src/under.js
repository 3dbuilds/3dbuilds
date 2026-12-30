// The dark right under what stands on the ground: one soft patch below each wheel or runner. With a low sun the real shadow falls far to one side, and a bicycle
// without this seems to float. The traveler has the same under the boots (player.js); it is not drawn while riding.
//   const under = createUnder(scene, heightmap, player, [[f, s, long, wide, turn], …], look)     metres: f ahead of the middle, s to its right, how far the patch reaches along and across;
//                                                                                         turn, if any: radians to the left of where the ride looks, as for a ski set at an angle
//   under.lay(x, z, yaw, k, spots)     k: how dark, 0 to 1 (less in the air); spots: where the patches are now, if they move. As many as at first: one more is not drawn, a missing one is gone
// vehicles: [{ under: false }] leaves it out, for a game that draws its own; [{ under: { color: '#9DB8D6', strength: 0.6 } }] another colour, on snow say, and how much of it, 0 to 1;
// lift: metres above the ground, 0.025 if left out. Under something as thin as a ski less, 0.006 say, or it lies on top of it.
import * as THREE from 'three/webgpu';

/** The corners of the patches on the ground, x, y, z one after the other, into `out`; no drawing, so it can be tested */
export function corners(spots, x, z, yaw, ground, out = new Float32Array(spots.length * 12), lift = 0.025) {
  const [fx, fz] = [-Math.sin(yaw), -Math.cos(yaw)]; let n = 0;
  for (const [f, s, long, wide, turn = 0] of spots) for (const [a, b] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) { const c = Math.cos(turn); const q = Math.sin(turn); const u = f + a * long * c + b * wide * q; const v = s - a * long * q + b * wide * c; const px = x + fx * u - fz * v; const pz = z + fz * u + fx * v; out[n++] = px; out[n++] = ground(px, pz) + lift; out[n++] = pz; }
  return out;
}
/** What a vehicle says about it: the colour and how strong; nothing said, nearly black and all of it */
export function look(under) { const { color = '#040405', strength = 1, lift = 0.025 } = under && typeof under === 'object' ? under : {}; return { color, strength: Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : 1, lift: Number.isFinite(lift) && lift >= 0 ? lift : 0.025 }; }
/** As many patches as there were at first, whatever is given now: a missing one has no size */
export const asMany = (spots, n) => Array.from({ length: n }, (_, i) => spots[i] || [0, 0, 0, 0]);
// strongest where it touches, gone at the edge
let picture = null; const soft = () => { if (picture) return picture; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [t, a] of [[0, 0.88], [0.5, 0.72], [0.75, 0.34], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${a})`); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (picture = new THREE.CanvasTexture(c)); };
export function createUnder(scene, hm, player, spots, under) {
  if (!spots?.length || !player.blob) return { lay() {}, mesh: null }; const g = new THREE.BufferGeometry(); const pos = new THREE.BufferAttribute(new Float32Array(spots.length * 12), 3); pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pos);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(spots.flatMap(() => [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(spots.flatMap(() => [0, 0, 1, 0, 0, 1, 1, 1]), 2)); g.setIndex(spots.flatMap((_, i) => [0, 1, 2, 1, 3, 2].map((q) => q + i * 4)));
  const { color, strength, lift } = look(under);
  const mat = new THREE.MeshBasicMaterial({ map: soft(), color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, side: THREE.DoubleSide, forceSinglePass: true }); mat.fog = false; const mesh = new THREE.Mesh(g, mat); mesh.name = 'under'; mesh.renderOrder = 1; mesh.frustumCulled = false; scene.add(mesh);
  return { mesh, lay(x, z, yaw, k = 1, now = spots) { corners(now.length === spots.length ? now : asMany(now, spots.length), x, z, yaw, (a, b) => hm.ground(a, b), pos.array, lift); pos.needsUpdate = true; mat.opacity = k * strength; mesh.visible = k > 0.01; } };
}

// ---- the dark under the boots (player.js, and footShadow() in contact.js for everybody else): a small net, every knot of it on the ground, so that a step does not cut a piece off it
export const KNOTS = 7;      // along each side
/** The knots, x, y, z one after the other. The net is `wide` across and `long` along the way one looks. Nothing hangs further than `reach` below or above the middle: at an edge it stays where one stands */
export function knots(x, z, heading, wide, long, ground, out = new Float32Array(KNOTS * KNOTS * 3), lift = 0.03, reach = 0.45) {
  const [c, s] = [Math.cos(heading), Math.sin(heading)]; const mid = ground(x, z); let n = 0;
  for (let j = 0; j < KNOTS; j++) for (let i = 0; i < KNOTS; i++) { const u = (i / (KNOTS - 1) - 0.5) * wide; const v = (0.5 - j / (KNOTS - 1)) * long; const px = x + u * c - v * s; const pz = z - u * s - v * c; const y = ground(px, pz); out[n++] = px; out[n++] = (Math.abs(y - mid) > reach ? mid : y) + lift; out[n++] = pz; }
  return out;
}
/** A shape for one such net; every person needs one of their own */
export function net() { const g = new THREE.PlaneGeometry(1, 1, KNOTS - 1, KNOTS - 1); g.attributes.position.setUsage(THREE.DynamicDrawUsage); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); return g; }
/** Lays the net of `mesh` (its shape from net(), itself unturned at the middle of the world); nothing is done while nobody has moved */
export function spread(mesh, x, z, heading, wide, long, ground) {
  const now = [x, z, heading, wide, long, ground(x, z)]; const was = mesh.userData.laid; if (was && now.every((v, i) => Math.abs(v - was[i]) < 1e-4)) return false; mesh.userData.laid = now;
  const p = mesh.geometry.attributes.position; knots(x, z, heading, wide, long, ground, p.array); p.needsUpdate = true; return true;
}
