// The picture at speed: what is close beside the road is drawn out along the way the car goes, what lies ahead not at all. From some way
// off everything stays clear (`clear`, by the picture's own depth): hills, sea and cliffs are what one drives there for. The car and its driver stay sharp: their materials leave a mark in the picture's alpha, which nothing else uses (`keepClear`).
// Only landmarks with a car have this in their picture (main.js), and while the car stands or is slow it is skipped on the graphics card.
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, dot, float, interleavedGradientNoise, length, max, min, mix, output, screenCoordinate, screenUV, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';

const go = uniform(0); const fore = uniform(new THREE.Vector3(0, 0, -1)); const right = uniform(new THREE.Vector3(1, 0, 0)); const up = uniform(new THREE.Vector3(0, 1, 0)); const lens = uniform(new THREE.Vector2(1, 1)); const room = uniform(new THREE.Vector3(1 / 7, 1 / 2.6, 1 / 26)); const until = uniform(new THREE.Vector2(25, 80)); const calm = uniform(0.25);
const MOST = 0.045;          // of half the picture: nothing is drawn out further, so signs can still be read

// picture: the texture of the scene pass; viewZ: its depth (getViewZNode); steps: how many times the picture is read
export const rush = (picture, viewZ, steps) => Fn(() => {
  const here = picture.sample(screenUV).toVar(); const open = here.a.clamp(0, 1);          /* (light that is added on top, such as a lamp's glow, adds to the alpha as well) */ const result = here.rgb.toVar();
  If(go.notEqual(0), () => {
    const p = vec2(screenUV.x.mul(2).sub(1), float(1).sub(screenUV.y.mul(2))); const ray = vec3(p.div(lens), -1);
    // the road as a wide low passage: how near its side or its floor is in this direction (1 / metres)
    const h = dot(ray, up); const near = length(vec2(dot(ray, right).mul(room.x), h.mul(select(h.lessThan(0), room.y, room.z))));
    const flow = p.mul(fore.z.negate()).sub(fore.xy.mul(lens)).mul(near).mul(go).toVar(); const l = length(flow).max(1e-5).toVar();
    flow.mulAssign(min(1, float(MOST).div(l)).mul(smoothstep(0.004, 0.016, l)));
    // whole up to until.x metres, nothing from until.y on; a little less on what stands up beside the road: a wall of rock fills half the picture
    const z = viewZ.negate().toVar(); const stands = smoothstep(0.3, 1.2, h.mul(z).add(float(1).div(room.y)));
    flow.mulAssign(until.y.sub(z.mul(length(ray))).div(until.y.sub(until.x)).clamp(0, 1).mul(float(1).sub(stands.mul(calm))));
    const way = vec2(flow.x.mul(0.5), flow.y.mul(-0.5)).toVar(); const first = interleavedGradientNoise(screenCoordinate.xy); const sum = vec4(0).toVar();
    Loop(steps, ({ i }) => { const c = picture.sample(screenUV.add(way.mul(float(i).add(first).div(steps).sub(0.5)))).level(0); const a = c.a.clamp(0, 1); sum.addAssign(vec4(c.rgb.mul(a), a)); });
    result.assign(mix(here.rgb, sum.rgb.div(max(sum.a, 1e-3)), open.mul(min(1, sum.a))));
  });
  return vec4(result, 1);
})();

const _q = new THREE.Quaternion(); const _v = new THREE.Vector3();
// every frame, once the camera stands: which way the car goes (yaw, pitch) and how far while the shutter is open (metres)
export function aim(camera, yaw, pitch, metres, { side, floor, sky, clear, wall }) {
  go.value = metres; if (!metres) return; _q.copy(camera.quaternion).invert(); const e = camera.projectionMatrix.elements; lens.value.set(e[0], e[5]); room.value.set(1 / side, 1 / floor, 1 / sky); until.value.set(clear[0], Math.max(clear[1], clear[0] + 0.01)); calm.value = wall;
  fore.value.copy(_v.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(_q)); right.value.copy(_v.set(Math.cos(yaw), 0, -Math.sin(yaw)).applyQuaternion(_q)); up.value.crossVectors(right.value, fore.value);
}
export const still = () => { go.value = 0; };
export const moving = () => go.value;

// these stay sharp. See-through parts keep the mark of what is behind them; hair with soft edges needs its alpha itself and is left as it is
export function keepClear(root) {
  root.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
    if (m.userData.clear || m.outputNode || m.alphaToCoverage) continue; m.userData.clear = true;
    if (m.transparent) { const light = m.blending === THREE.AdditiveBlending; if (!light && m.blending !== THREE.NormalBlending || m.premultipliedAlpha) continue; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = light ? THREE.OneFactor : THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; } else m.outputNode = vec4(output.rgb, 0);
    m.needsUpdate = true;
  } });
}
