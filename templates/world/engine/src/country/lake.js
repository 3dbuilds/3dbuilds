// A lake: water: { level: metres, at: [x, z], size: metres from the middle to the edge }. Two halves that need no second picture of the scene while one plays:
// - what one sees through the water is the ground itself. It knows how far below the water it lies, and look.js colours it by that: pale at the shore, deep further out,
//   with a dark wet line above (drowned)
// - what one sees in the water is one picture of everything round the lake, taken from its middle behind the loading picture (createLake), read as if it hung on a ball round it
import * as THREE from 'three/webgpu';
import { cameraPosition, color, cubeTexture, dot, exp, float, length, min, mix, normalize, positionWorld, reflect, smoothstep, sqrt, texture, time, uniform, vec2, vec3 } from 'three/tsl';

/** Does the lake cover the ground here? Low land beyond its edge stays dry */
export const underWater = (water, x, z, y, over = 0) => Boolean(water) && y < water.level + over && Math.hypot(x - (water.at?.[0] ?? 0), z - (water.at?.[1] ?? 0)) < (water.size ?? 1200);

/** For the ground: { below: 0 … 1 lies under water, deep: 0 … 1 how much of the bed the water swallows, wet: 0 … 1 the damp line at the shore }. ragged: unevenness, 0 … 1 */
export function drowned(water, ragged) {
  const [x, z] = water.at ?? [0, 0]; const size = water.size ?? 1200; const inside = smoothstep(size, size - 2, length(positionWorld.xz.sub(vec2(x, z)))); const d = float(water.level).sub(positionWorld.y);
  return { below: smoothstep(-0.02, 0.06, d).mul(inside), deep: exp(d.max(0).mul(-0.42)).oneMinus(), wet: smoothstep(-0.26, -0.05, d.add(ragged.sub(0.5).mul(0.16))).mul(inside) };
}
export const BED = { shallow: '#7C8668', deep: '#10262A' };

/** What nobody can tell in a lake: it would only need programs of its own for that one picture. Trees, rock, and whatever a game puts up itself are seen in it */
export const SMALL = /^(grass|tufts|strewn|undergrowth|clump|flowers|fern|log|roots|stone|under|drive-dust|signs|lay-by|walker)(-|$)/;
/** The six sides of a cube, each drawn into `side` first */
function sides(renderer, scene, eye, side, target) {
  if (eye.coordinateSystem !== renderer.coordinateSystem) { eye.coordinateSystem = renderer.coordinateSystem; eye.updateCoordinateSystem(); } eye.updateMatrixWorld(); const was = renderer.getRenderTarget(); const t = target.texture; renderer.initRenderTarget(target);
  try { eye.children.forEach((camera, k) => { renderer.setRenderTarget(side); renderer.render(scene, camera); t.mipmapsAutoUpdate = k === 5; renderer.copyTextureToTexture(side.texture, t, null, new THREE.Vector3(0, 0, k)); }); } finally { t.mipmapsAutoUpdate = true; renderer.setRenderTarget(was); }
}
/** → the mesh, already in the scene. take(): takes the picture, when the land stands and before the game is seen. Call it at every update until it returns true: while the chip's programs are
 *  still being made (making.js) things are missing in it */
export function createLake({ scene, renderer, water, noise, low, ao = false }) {
  const [x, z] = water.at ?? [0, 0]; const size = water.size ?? 1200; const taken = uniform(0);
  const target = new THREE.CubeRenderTarget(low ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  // Without shade in corners (mid, low) each side is drawn as the scene itself is, with the same smoothing of edges, and copied: the chip's programs are then the very same ones. three cannot smooth a cube itself.
  // With it (high) they differ anyway, and on WebGL there is nothing to gain
  const side = !ao && renderer.backend?.isWebGPUBackend && renderer.samples > 1 ? new THREE.RenderTarget(target.width, target.height, { type: THREE.HalfFloatType, samples: renderer.samples }) : null;
  const away = length(positionWorld.sub(cameraPosition)); const flat = positionWorld.xz; const t = time.mul(0.012);
  // small waves: two pictures sliding over each other; far off they are smaller than a dot and only soften the picture
  const a = texture(noise, flat.mul(1 / 5).add(vec2(t, t.mul(0.6)))); const b = texture(noise, vec2(flat.y, flat.x).mul(1 / 1.9).sub(vec2(t.mul(1.7), t))); const calm = smoothstep(8, 260, away);
  const n = normalize(vec3(a.g.add(b.r).sub(1).mul(mix(0.055, 0.012, calm)), 1, a.r.add(b.g).sub(1).mul(mix(0.055, 0.012, calm))));
  const look = normalize(positionWorld.sub(cameraPosition)); const r = reflect(look, n); const up = normalize(vec3(r.x, r.y.abs().add(calm.mul(0.045)), r.z));      // far off one sees the near sides of the waves, and in them the sky higher up
  const from = positionWorld.sub(vec3(x, water.level, z)); const s = dot(from, up); const far = size * 1.35; const along = sqrt(s.mul(s).sub(dot(from, from)).add(far * far).max(0)).sub(s);      // where the look meets the ball
  const mirrored = cubeTexture(target.texture, from.add(up.mul(along))).level(calm.mul(1.6)).rgb; const sky = cubeTexture(target.texture, normalize(vec3(up.x, 0.7, up.z))).level(4).rgb;
  // where the wind ruffles it, far off, it shows the sky and not the hills: that is how one tells a lake from the dark land behind it. In streaks, broader than waves
  const gust = smoothstep(0.35, 0.65, texture(noise, vec2(flat.x.add(flat.y.mul(0.3)).mul(1 / 900), flat.y.mul(1 / 260))).r); const seen = min(mix(mirrored, sky, calm.mul(gust.mul(0.45).add(0.3))), vec3(3));      // no more than 3: the sun itself would glitter over the whole screen
  const share = dot(look.negate(), n).max(0).oneMinus().pow(5).mul(0.98).add(0.02);
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true }); m.colorNode = mix(color('#6F8790'), seen, taken); m.opacityNode = share.mul(0.93).add(0.05);
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(size, 64), m); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, water.level, z); mesh.name = 'water'; scene.add(mesh);
  return { mesh, take(...hide) {
    const eye = new THREE.CubeCamera(1, 12000, target); eye.position.set(x, water.level + 1.5, z); const small = []; scene.traverse((o) => { if (SMALL.test(o.name)) small.push(o); }); const were = [mesh, ...hide, ...small].map((o) => [o, o.visible]); for (const [o] of were) o.visible = false;
    const draft = scene.userData.making === true; scene.userData.draft = draft; try { if (side) sides(renderer, scene, eye, side, target); else eye.update(renderer, scene); } finally { scene.userData.draft = false; for (const [o, v] of were) o.visible = v; } taken.value = 1; if (!draft) side?.dispose(); return !draft;
  } };
}
