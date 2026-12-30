// Shared materials: far terrain, plants, sky, clouds and dust in the air, and the helpers a landmark's own rock,
// brick or snow is built with. TSL node materials: the same code runs on WebGPU and on the WebGL2 fallback.
import * as THREE from 'three/webgpu';
import { matt } from './matt.js';
import {
  Fn, float, vec2, vec3, color, texture, mix, smoothstep, sin, abs, max, dot, normalize, pow, clamp, positionWorld, positionLocal, positionView, normalView, normalWorld, normalWorldGeometry, normalLocal, vertexColor, time, cameraPosition, instanceIndex, hash, uniform, transformNormalToView, uv, mx_noise_float, cameraViewMatrix, cameraProjectionMatrix, vec4, fract,
} from 'three/tsl';

export const sunDirection = uniform(new THREE.Vector3(0, 1, 0));

export function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const triWeights = Fn(() => {
  const n = abs(normalWorldGeometry);
  const w = pow(n, vec3(5.0));
  return w.div(w.x.add(w.y).add(w.z));
});

export function triSample(tex, scale) {
  const p = positionWorld.mul(scale);
  const w = triWeights();
  const sx = texture(tex, p.zy).rgb;
  const sy = texture(tex, p.xz).rgb;
  const sz = texture(tex, p.xy).rgb;
  return sx.mul(w.x).add(sy.mul(w.y)).add(sz.mul(w.z));
}

// Perturb the view-space normal from a scalar height (Mikkelsen's unparametrised bump mapping).
export const bumpFromHeight = Fn(([h, scale]) => {
  const dH = vec2(h.dFdx(), h.dFdy()).mul(scale);
  const sx = positionView.dFdx().normalize();
  const sy = positionView.dFdy().normalize();
  const n = normalView;
  const r1 = sy.cross(n);
  const r2 = n.cross(sx);
  const det = sx.dot(r1);
  const grad = det.sign().mul(dH.x.mul(r1).add(dH.y.mul(r2)));
  return det.abs().mul(n).sub(grad).normalize();
});

/**
 * Real far terrain (USGS elevation, see SOURCES.md). The mesh is log-compressed in distance beyond r0, so the
 * aerial haze is computed from the true distance, not the on-screen one. Colours are baked per vertex.
 */
export function createFarTerrainMaterial({ r0 = 700, r1 = 2500, scale = 0.85, fogColor = '#B9C6DA', fogDensity = 0.00058, light = {}, air = null } = {}) {      // air: the photographed sky, if there is one (realsky.js)
  const { sun: sunTint = [1.0, 0.62, 0.35], sunPower = 5.6, ground = [0.48, 0.21, 0.1], sky = [0.55, 0.63, 0.81], skyPower = 1.9 } = light;
  const m = new THREE.MeshBasicNodeMaterial();
  m.fog = false;
  const n = normalize(normalWorld);
  // break up the smooth elevation grid: mottled ground, and bedding lines where the land is steep
  const pw = positionWorld;
  const n1 = mx_noise_float(pw.mul(0.017));
  const n2 = mx_noise_float(pw.mul(0.093).add(7.3));
  const steep = smoothstep(0.12, 0.5, float(1).sub(n.y));
  const beds = sin(pw.y.mul(1.3).add(n1.mul(2.5))).mul(0.5).add(0.5);
  const detail = pw.xz.length().mul(-1 / 2600).exp();
  const albedo = vertexColor().rgb.mul(float(1).add(n1.mul(0.2).add(n2.mul(0.12)).mul(detail)))
    .mul(float(1).sub(steep.mul(beds).mul(0.3).mul(detail)));
  const ndl = clamp(dot(n, sunDirection), 0, 1);
  // same light as the scene: warm low sun plus sky / ground bounce
  const sun = vec3(...sunTint).mul(sunPower).mul(ndl);
  const amb = air ? mix(vec3(...ground).mul(air.S.mean), vec3(air.S.mean), n.y.mul(0.5).add(0.5)) : mix(vec3(...ground), vec3(...sky), n.y.mul(0.5).add(0.5)).mul(skyPower);
  const lit = albedo.mul(sun.add(amb)).mul(1 / Math.PI);
  const gr = positionWorld.xz.length().div(scale);
  const real = mix(gr, float(r0).add(float(r1).mul(gr.sub(r0).div(r1).exp().sub(1))), smoothstep(r0 - 1, r0, gr));
  const x = real.mul(scale);
  const nearFog = float(1).sub(x.min(600).mul(air ? air.S.density : fogDensity).pow(2).negate().exp());
  const farFog = float(1).sub(float(1).sub(nearFog).mul(x.sub(600).max(0).div(52000).negate().exp()));
  m.colorNode = mix(lit, air ? air.hazeAt(normalize(pw.sub(cameraPosition))) : color(fogColor), farFog);
  return m;
}

function swayNode(amount) {
  const phase = hash(instanceIndex).mul(6.283);
  const g = vertexColor().g;
  const t = time.mul(1.25).add(phase);
  const gust = sin(time.mul(0.31).add(phase.mul(0.5))).mul(0.5).add(0.5);
  const sway = sin(t).mul(0.6).add(sin(t.mul(2.3).add(1.3)).mul(0.4)).mul(g.mul(g)).mul(amount).mul(mix(0.35, 1.0, gust));
  return positionLocal.add(vec3(sway, 0, sway.mul(0.6)));
}

// plant: { base, tip, sway, doubleSide, clump (rounded, darker inside), glow (a little light of its own) }
export function createFoliageMaterial(plant, real = false) {
  const m = matt(new THREE.MeshStandardNodeMaterial());
  m.metalness = 0;
  m.roughness = 0.9;
  const g = vertexColor().g;
  const tint = vertexColor().b;
  const base = color(plant.base); const tip = color(plant.tip); const sway = plant.sway;
  if (plant.doubleSide) m.side = THREE.DoubleSide;
  let col = mix(base, tip, smoothstep(0.0, 1.0, g));
  col = col.mul(mix(0.85, 1.15, tint));
  if (plant.clump) {
    // soft dabs of light on the outside of each clump, darker inside
    const outward = clamp(dot(normalize(normalLocal), vec3(0, 1, 0)).mul(0.5).add(0.5), 0, 1);
    col = col.mul(mix(0.6, 1.18, smoothstep(0.2, 0.85, outward)));
  }
  m.colorNode = col;
  if (plant.glow) m.emissiveNode = col.mul(real ? 0.04 : 0.16);
  m.positionNode = swayNode(sway);
  return m;
}

// Painted gradient sky with a soft sun glow.
export function createSkyMaterial() {
  const m = new THREE.MeshBasicNodeMaterial();
  m.side = THREE.BackSide;
  m.fog = false;
  m.depthWrite = false;
  const dir = normalize(positionWorld.sub(cameraPosition));
  const y = dir.y;
  const zenith = color('#2F66B6');
  const mid = color('#5C98D6');
  const horizon = color('#CFDCEC');
  let col = mix(horizon, mid, smoothstep(0.0, 0.3, y));
  col = mix(col, zenith, smoothstep(0.22, 0.8, y));
  const sunAmt = max(dot(dir, sunDirection), 0);
  const warm = color('#F7C79A');
  col = mix(col, warm, pow(sunAmt, 3.0).mul(0.55).mul(smoothstep(0.5, 0.0, y)));
  col = col.add(color('#FFE2B8').mul(pow(sunAmt, 90.0).mul(1.1)));
  col = col.add(color('#FFF4DC').mul(smoothstep(0.9993, 0.9997, sunAmt).mul(6.0)));
  // warm band right at the horizon away from the sun too, like dust in the air
  col = mix(col, color('#E7D3C2'), smoothstep(0.07, -0.02, y).mul(0.6));
  m.colorNode = col;
  return m;
}

export function createCloudMaterial() {
  const m = new THREE.MeshBasicNodeMaterial();
  m.fog = false;
  const n = normalize(normalWorldGeometry);
  const lit = clamp(dot(n, sunDirection).mul(0.6).add(0.5), 0, 1);
  const under = smoothstep(-0.9, 0.3, n.y);
  let col = mix(color('#8E8CC2'), color('#FFF3DF'), smoothstep(0.15, 0.85, lit));
  col = mix(color('#7F7DB4'), col, mix(0.55, 1.0, under));
  col = mix(col, color('#FFD9A8'), pow(lit, 3.0).mul(0.35));
  m.colorNode = mix(col, color('#B7C6E6'), 0.18);
  return m;
}

// Alpha-cut plant cards from a 2x2 atlas; each instance picks one cell.
export function createCardMaterial(atlas, { sway = 0.03, tint = 1.0 } = {}) {
  const m = matt(new THREE.MeshStandardNodeMaterial());
  m.metalness = 0;
  m.roughness = 0.95;
  m.side = THREE.DoubleSide;
  m.alphaTest = 0.45;
  const idx = hash(instanceIndex).mul(3.999).floor();
  const cell = vec2(idx.mod(2), idx.div(2).floor());
  const tex = texture(atlas, uv().add(cell).mul(0.5));
  const shade = mix(0.82, 1.1, hash(instanceIndex.add(17)));
  // darker towards the foot and the core, where twigs shade each other
  const inner = mix(0.6, 1.0, smoothstep(0.0, 0.55, uv().y));
  m.colorNode = tex.rgb.mul(shade).mul(inner).mul(vec3(1.12, 1.0, 0.72)).mul(tint);
  m.opacityNode = tex.a;
  // the geometry's normals point away from the plant's core: the clump gets a lit and a shaded side.
  // A share of "up" and of the sun direction keeps the far side from going black.
  m.normalNode = transformNormalToView(normalize(normalWorldGeometry.mul(0.8).add(vec3(0, 0.4, 0)).add(sunDirection.mul(0.2))));
  const phase = hash(instanceIndex).mul(6.283);
  const t = time.mul(1.1).add(phase);
  const bend = sin(t).mul(0.6).add(sin(t.mul(2.3).add(1.3)).mul(0.4)).mul(uv().y.mul(uv().y)).mul(sway);
  m.positionNode = positionLocal.add(vec3(bend, 0, bend.mul(0.6)));
  return m;
}

// Dust motes drifting in the low sun: tiny camera-facing quads that wrap around the camera in a box.
export function createDustMotes(count = 90, box = 16) {
  const m = new THREE.MeshBasicNodeMaterial();
  m.transparent = true; m.depthWrite = false; m.blending = THREE.AdditiveBlending; m.fog = false;
  const i = instanceIndex;
  const seed = vec3(hash(i), hash(i.add(101)), hash(i.add(202)));
  const drift = vec3(time.mul(0.11), time.mul(0.018).add(sin(time.mul(0.6).add(seed.x.mul(6.28))).mul(0.02)), time.mul(0.05));
  const cell = fract(seed.add(drift.div(box)).sub(cameraPosition.div(box))).sub(0.5).mul(box);
  const centre = cameraPosition.add(cell);
  const view = cameraViewMatrix.mul(vec4(centre, 1));
  const size = mix(0.008, 0.02, hash(i.add(303)));
  m.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionLocal.xy.mul(size), 0, 0)));
  const d = uv().sub(0.5).length();
  const fade = smoothstep(box * 0.5, box * 0.3, cell.length()).mul(smoothstep(0.6, 1.6, cell.length()));
  const twinkle = sin(time.mul(1.7).add(seed.z.mul(40))).mul(0.35).add(0.65);
  m.colorNode = vec3(1.0, 0.82, 0.6).mul(smoothstep(0.5, 0.1, d)).mul(fade).mul(twinkle).mul(0.55);
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, count);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}
