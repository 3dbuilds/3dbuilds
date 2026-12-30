// A place of gravel beside the road, such as a lay-by: broken stone out of the photographs of the ground, for a flat shape of the game's own that lies a hand's breadth over the land.
//   new THREE.Mesh(shape, gravel(ctx.mats))      ctx.mats: what createMaterials() gave; it needs no uv
import * as THREE from 'three/webgpu';
import { color, mix, positionWorld, smoothstep, texture, vec2 } from 'three/tsl';
import { GRAVEL, shotsOf } from './ground.js';

/** colors: [dark, light] of the stone. Twice in different sizes, so that no repeat shows; without photographs only light and dark */
export function gravel({ noise, shots }, { colors = ['#6F675A', '#9A9180'] } = {}) {
  const material = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const at = positionWorld.xz.div(3);
  const tone = mix(color(colors[0]), color(colors[1]), texture(noise, at.mul(0.23)).r.mul(0.6).add(texture(noise, at).g.mul(0.4))); const shot = shots?.colour && shotsOf(shots).shot;
  material.colorNode = shot ? tone.mul(mix(shot(GRAVEL, at.mul(1.5)), shot(GRAVEL, vec2(at.y, at.x).mul(0.83).add(0.4)), smoothstep(0.42, 0.58, texture(noise, at.mul(0.61)).g))) : tone; return material;
}
