// The gates and the finish as one sees them: two posts, a cloth between them with the gate's number, a checkered one at the finish. And the way back to a gate that was missed.
//   const m = createMarks({ race, way, heightmap, scene, half }); m.update(player position); m.point({ gate, text, camera }) on every frame while one is missed, m.point(null) when not
// half(x, z) → metres from the middle of the way to its edge. A game that builds gates of its own says race.posts: false. The posts stop nobody: what counts is beside() of the game (gates.js).
import * as THREE from 'three/webgpu';
import { pointer } from './see.js';

const HIGH = 4.6; const CLOTH = 1.2; const RED = '#C8341F';
// long: how many times longer than high the cloth is, so that nothing on it is drawn out
function picture(draw, long, dom) { const c = dom.createElement('canvas'); c.height = 96; c.width = Math.round(Math.min(4096, 96 * long) / 32) * 32; draw(c.getContext('2d'), c.width); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const number = (n) => (g, w) => { g.fillStyle = RED; g.fillRect(0, 0, w, 96); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, w, 5); g.fillRect(0, 91, w, 5); g.font = '700 78px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [0.2, 0.5, 0.8]) g.fillText(String(n), w * x, 51); };
const checks = (g, w) => { for (let i = 0; i < w / 32; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#1D1A24' : '#FBFAF6'; g.fillRect(i * 32, j * 32, 32, 32); } };

export function createMarks({ race, way, heightmap, scene, half, dom = document }) {
  const list = []; const wood = new THREE.MeshStandardNodeMaterial({ color: '#F3EFE6', roughness: 0.7 }); const post = new THREE.CylinderGeometry(0.09, 0.11, HIGH + 1.2, 10); post.translate(0, (HIGH + 1.2) / 2 - 1.2, 0);
  if (race.posts !== false) [...(race.gates || []), race.finish].forEach((s, i, all) => {
    const [x, , z] = way.at(s); const yaw = way.yaw(s); const wide = (half?.(x, z) ?? way.width(s).half) + 0.8; const map = picture(i === all.length - 1 ? checks : number(i + 1), (wide * 2) / CLOTH, dom); const skin = new THREE.MeshStandardNodeMaterial({ map, emissive: '#FFFFFF', emissiveMap: map, emissiveIntensity: 0.3, roughness: 0.9 });
    const feet = [-1, 1].map((k) => { const m = new THREE.Mesh(post, wood); m.position.set(x + Math.cos(yaw) * wide * k, 0, z - Math.sin(yaw) * wide * k); m.castShadow = true; m.name = 'race-post'; scene.add(m); return m; });
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1, CLOTH), skin); cloth.position.set(x, 0, z); cloth.scale.x = wide * 2; cloth.name = 'race-cloth'; const behind = new THREE.Mesh(cloth.geometry, skin); behind.rotation.y = Math.PI; behind.position.z = -0.01; cloth.add(behind); scene.add(cloth);      // read from behind too: that is how one comes back to it
    list.push({ x, z, yaw, wide, feet, cloth, map, skin });
  });
  const tag = dom.createElement('p'); tag.id = 'race-back'; tag.hidden = true; const arrow = dom.createElement('i'); arrow.textContent = '➤'; const words = dom.createElement('b'); words.dir = 'auto'; tag.append(arrow, words); dom.body.append(tag); let turn = 0; const v = new THREE.Vector3();
  // the ground of a long way comes in pieces, finer as one gets near: the posts are set on it again and again
  const set = (p) => { for (const g of list) { if (p && Math.hypot(g.x - p.x, g.z - p.z) > 400) continue; const [a, b] = g.feet.map((m) => { m.position.y = heightmap.ground(m.position.x, m.position.z); return m.position.y; }); g.cloth.position.y = (a + b) / 2 + HIGH - CLOTH / 2 - 0.05; g.cloth.rotation.set(0, g.yaw, Math.atan2(b - a, g.wide * 2), 'YXZ'); g.cloth.scale.x = Math.hypot(g.wide * 2, b - a); } }; set();
  return {
    list, update(p) { if (turn++ % 20 === 0) set(p); },
    /** gate: metres along the way, or null for none; text(metres to it) → what stands beside the arrow */
    point(to) {
      if (!to) { tag.hidden = true; return; } const [x, , z] = way.at(to.gate); const { camera } = to; v.set(x, heightmap.ground(x, z) + HIGH + 0.5, z); const far = Math.hypot(x - to.from.x, z - to.from.z); v.applyMatrix4(camera.matrixWorldInverse); const back = { x: v.x, z: v.z }; v.applyMatrix4(camera.projectionMatrix);
      const at = pointer({ ...back, sx: v.x, sy: v.y, w: innerWidth, h: innerHeight }); tag.hidden = false; const s = to.text(Math.round(far)); if (words.textContent !== s) words.textContent = s; arrow.style.transform = `rotate(${(at.turn - Math.PI / 2).toFixed(3)}rad)`; tag.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,-50%)`;
    },
    close() { tag.remove(); for (const g of list) { scene.remove(...g.feet, g.cloth); g.cloth.geometry.dispose(); g.map.dispose(); g.skin.dispose(); } post.dispose(); wood.dispose(); },
  };
}
