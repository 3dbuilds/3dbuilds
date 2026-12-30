// Contact sheets of a figure in chosen poses, and a tremble test, for the dev server only (nothing imports this file):
//   const F = await import('/src/dev/figure.js'); await F.sheet('name', F.WALK_SHEET); F.tremble([x, z], 14)
// The sheet is saved to .cache/social/raw/<name>.png.
import { poseCharacter } from '../character.js';

const { player, world, camera, renderer, game } = window.__t3d; const hm = world.heightmap; const V = player.position.constructor;
const ground = (x, z) => hm.ground(x, z); const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
let hold = false; { const u = game.update; game.update = (...a) => (hold ? undefined : u(...a)); }
export const pause = (on) => { hold = on; };

const S = Math.PI / 2; const six = [0, 1, 2, 3, 4, 5]; const at = (stride, view, name) => six.map((k) => ({ pose: { stride, phase: k * Math.PI / 3 }, view, label: `${name} ${k}` }));
export const STAND_SHEET = [{ view: 0, label: 'front' }, { view: Math.PI, label: 'back' }, { view: S, label: 'side' }, { view: 0, y: 0.35, dist: 2, label: 'front' }, { view: Math.PI, y: 0.35, dist: 2, label: 'back' }, { view: S, y: 0.35, dist: 2, label: 'side' }];
export const WALK_SHEET = [...STAND_SHEET, ...at(1, S, 'walk'), ...at(1, 0, 'walk'), ...at(1, Math.PI, 'walk'), ...at(2.25, S, 'run')];

// rig and root: another figure than the traveler (a person of the landmark, a visitor)
export async function sheet(name, list, { w = 300, h = 420, cols = 6, spot = null, heading = 0, rig = player.rig, root = player.root } = {}) {
  hold = true; const [x, z] = spot || [player.position.x, player.position.z];
  const keep = [root.position.clone(), root.rotation.y, camera.aspect, camera.fov];
  root.position.set(x, hm.ground(x, z), z); root.rotation.y = heading + Math.PI; root.visible = true;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = 30; camera.updateProjectionMatrix();
  const c = document.createElement('canvas'); c.width = w * cols; c.height = h * Math.ceil(list.length / cols); const g = c.getContext('2d'); const view = document.getElementById('view');
  const draw = () => { renderer._nodes?.nodeFrame.update(); window.__t3d.pipelineRender(); };
  for (let i = 0; i < list.length; i++) {
    const o = list[i]; const pose = { stride: 0, phase: 0, t: 5, idle: 1, ...o.pose };
    for (let k = 0; k < (o.settle ?? 70); k++) { root.updateMatrixWorld(true); poseCharacter(rig, { ...pose, dt: 1 / 60, ground }); }
    root.updateMatrixWorld(true);
    const a = heading + Math.PI + (o.view ?? 0); const d = o.dist ?? 4.2; const y = root.position.y + (o.y ?? 0.95);
    camera.position.set(x + Math.sin(a) * d, y + (o.up ?? 0.15), z + Math.cos(a) * d); camera.lookAt(x, y, z); camera.updateMatrixWorld(true);
    for (let k = 0; k < 2; k++) { draw(); await sleep(30); } draw();
    g.drawImage(view, (i % cols) * w, Math.floor(i / cols) * h, w, h); g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(o.label || '', (i % cols) * w + 6, Math.floor(i / cols) * h + 18);
  }
  [camera.aspect, camera.fov] = [keep[2], keep[3]]; camera.updateProjectionMatrix(); root.position.copy(keep[0]); root.rotation.y = keep[1]; hold = false;
  const b = await new Promise((r) => { c.toBlob(r, 'image/png'); }); await fetch(`/__capture/${name}.png`, { method: 'POST', body: b }); return [name, c.width, c.height];
}

// standing still all over a piece of ground: where does a joint still jump from frame to frame after it had time to settle?
export function tremble([cx, cz], range = 14, { rig = player.rig, root = player.root, limit = 0.0008 } = {}) {
  hold = true; const v = new V(); const y = (b, k) => { rig.bones[b].getWorldPosition(v); return v.getComponent(k); };
  const bad = []; let n = 0; let worst = 0; let off = 0;
  for (let dx = -range; dx <= range; dx++) for (let dz = -range; dz <= range; dz++) {
    const x = cx + dx + 0.37; const z = cz + dz + 0.21; if (!hm.walkable(x, z)) continue;
    const h = ((((dx * 7 + dz * 13) % 8) + 8) % 8) * Math.PI / 4; root.position.set(x, hm.ground(x, z), z); root.rotation.y = h; rig.fb = 0; rig.fp = { l: 0, r: 0 };
    let last = null; let m = 0;
    for (let i = 0; i < 150; i++) {
      root.updateMatrixWorld(true); poseCharacter(rig, { stride: 0, phase: 0, t: 5 + i / 60, idle: 1, dt: 1 / 60, ground }); if (i < 90) continue;
      root.updateMatrixWorld(true); const now = [y('foot_l', 1), y('foot_r', 1), y('pelvis', 1), y('calf_l', 0), y('calf_l', 2), y('calf_r', 0), y('calf_r', 2)];
      if (last) now.forEach((q, j) => { m = Math.max(m, Math.abs(q - last[j])); }); last = now;
    }
    // how far the higher sole ends up from the ground
    const gap = [0, 2].map((k) => Math.min(...[k, k + 1].map((j) => { const s = rig.soles[j]; v.copy(s.p).applyMatrix4(s.bone.matrixWorld); return v.y - ground(v.x, v.z); })));
    n++; worst = Math.max(worst, m); off = Math.max(off, Math.max(...gap)); if (m > limit) bad.push([+x.toFixed(1), +z.toFixed(1), +(m * 1000).toFixed(1)]);
  }
  hold = false; return { spots: n, trembling: bad.length, worstMm: +(worst * 1000).toFixed(2), footOffMm: +(off * 1000).toFixed(0), list: bad.sort((a, b) => b[2] - a[2]).slice(0, 8) };
}
