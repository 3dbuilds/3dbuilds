// One long sculling oar on a pin at the stern, as on the boats of the Chinese water towns: the blade goes down into the water behind,
// the handle comes up to the one who stands before the pin and pushes it from side to side.
//   { model,                      an Object3D: the pin at its origin, the handle along -z, the blade along +z, lying level
//     pivot: [x, y, z],           the pin on the boat, metres, bow at -z
//     tilt: 0.42, swing: 0.17,    how steeply it lies; how far it goes to each side (radians)
//     roll: 0.45,                 how far the blade turns over at the end of each stroke
//     grips: [1.0, 1.35] }        where the two hands hold it, metres before the pin
import * as THREE from 'three/webgpu';
import { poseScull } from './character.js';

export function createOar({ model, pivot, tilt = 0.42, swing = 0.17, roll = 0.45, grips = [1.0, 1.35] }) {
  const root = new THREE.Group(); root.name = 'oar'; root.rotation.order = 'YXZ'; root.position.set(...pivot); if (model) root.add(model);
  const at = [new THREE.Vector3(), new THREE.Vector3()]; let phase = 0; let effort = 0;
  const lay = () => { const s = Math.sin(phase); root.rotation.set(tilt + 0.02 * effort * Math.cos(phase * 2), swing * effort * s, roll * effort * Math.cos(phase)); };
  lay();
  return {
    root, phase: () => phase,
    // drive 0..1: how hard it is worked; speed: of the boat, m/s. The hands keep the handle when nobody sculls.
    step(dt, drive, speed = 0) { effort += (drive - effort) * Math.min(1, dt * 2.5); phase += dt * (1.3 + 0.75 * speed) * Math.min(1, effort * 3); lay(); },
    // after step(), and after the figure has been put in its place in a standing pose
    hold(rig, t) { root.updateWorldMatrix(true, true); grips.forEach((g, i) => at[i].set(0, 0.02, -g).applyMatrix4(root.matrixWorld)); poseScull(rig, { grips: at, t }); },
  };
}
