// A room too small to walk in (a tent one metre high): the camera stands at one spot, the traveler does not walk, and one uses
// the things in the room by a press on them (or by E, as everywhere). Dragging turns the look a little.
//   act.room({ eye: [x, y, z], aim: [x, y, z], fov: 52, wide: 64, look: [0.5, 0.25] })     in;  act.room(null)     out
// eye, aim: where the camera stands and looks; fov: upright angle; wide: the least angle across, for phones held upright;
// look: how far one may turn to each side and up or down, in radians.
// What can be pressed is the task's own: { press: true, touch: [x, y, z] } or one `touch` for every step.
import * as THREE from 'three/webgpu';
import { clamp, gaze, opening, tapped, turnTo } from './room-view.js';

export function createRoom({ player, dom, dot, free, use }) {
  let room = null; let fov0 = 0; let down = null; let spot = null;
  const v = new THREE.Vector3(); const camera = player.camera;
  const lens = (f) => { if (Math.abs(camera.fov - f) > 1e-3) { camera.fov = f; camera.updateProjectionMatrix(); } };
  const set = (r) => {
    if (r && !room) fov0 = camera.fov;
    if (!r && room) { lens(fov0); player.camYaw = player.heading; }
    room = r ? { fov: 52, wide: 60, look: [0.45, 0.22], ...r, ...gaze(r.eye, r.aim), yaw0: player.camYaw, pitch0: player.camPitch } : null;
    player.still = Boolean(room); spot = null; dot.classList.remove('show');
  };
  // the thing the task asks for, on the screen: null when there is none or it is out of sight
  const place = (o) => {
    const p = o?.press && o.touch ? (Array.isArray(o.touch[0]) ? o.touch[o.step || 0] : o.touch) : null; if (!p) return null;
    v.set(...p).project(camera); if (v.z > 1 || Math.abs(v.x) > 0.98 || Math.abs(v.y) > 0.98) return null;
    const b = dom.getBoundingClientRect(); return [b.left + (v.x + 1) / 2 * b.width, b.top + (1 - v.y) / 2 * b.height];
  };
  dom.addEventListener('pointerdown', (e) => { down = room && e.isPrimary ? { at: [e.clientX, e.clientY], t: performance.now() } : null; });
  dom.addEventListener('pointerup', (e) => {
    if (!room || !down || !e.isPrimary) return;
    if (free() && tapped({ down: down.at, up: [e.clientX, e.clientY], ms: performance.now() - down.t, spot })) use(); down = null;
  });
  return {
    set, on: () => Boolean(room),
    // the camera, after the traveler's own has been set
    update: (o) => {
      if (!room) return;
      player.locked = true; player.speed = 0; player.eyeHold = true;
      // the look comes back to the edge of what is allowed, so dragging on does not wind up
      const dy = clamp(turnTo(room.yaw0, player.camYaw), -room.look[0], room.look[0]); const dp = clamp(player.camPitch - room.pitch0, -room.look[1], room.look[1]);
      player.camYaw = room.yaw0 + dy; player.camPitch = room.pitch0 + dp;
      lens(opening(room.fov, room.wide, camera.aspect));
      camera.position.set(...room.eye); camera.rotation.set(room.tilt - dp, room.yaw + dy, 0, 'YXZ'); camera.updateMatrixWorld();
      spot = free() ? place(o) : null; dot.classList.toggle('show', Boolean(spot));
      if (spot) dot.style.transform = `translate(${spot[0].toFixed(1)}px, ${spot[1].toFixed(1)}px)`;
    },
  };
}
