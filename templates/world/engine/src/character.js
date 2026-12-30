// The traveler: a figure with a skeleton and skin weights. This file dresses its materials and animates the bones procedurally.
import * as THREE from 'three/webgpu';
import {
  float, vec3, mix, smoothstep, sin, abs, clamp, positionGeometry, positionWorld, normalGeometry, mx_noise_float, uniform, texture, uv,
} from 'three/tsl';
import { bumpFromHeight } from './materials.js';
import * as figure from './figure-parts.js';
import { RUN, makeWalk, walkAt, makeGait, gaitAt, runShare, easedLift } from './gait.js';

const fbm = (p) => mx_noise_float(p).mul(0.55).add(mx_noise_float(p.mul(2.3).add(11.7)).mul(0.3))
  .add(mx_noise_float(p.mul(5.1).add(3.1)).mul(0.15));

// Patterns are keyed to the rest-pose position so they stay put on the cloth while the skeleton moves.
// Woven cloth: two thread directions picked by the surface normal, faded out with distance so it never shimmers.
function weave(freq, twill = 0.0) {
  const p = positionGeometry.mul(freq);
  const n = abs(normalGeometry);
  const u = mix(p.x, p.z, smoothstep(0.45, 0.55, n.x)).add(p.y.mul(twill));
  const v = mix(p.y, p.z, smoothstep(0.6, 0.7, n.y));
  const h = sin(u).mul(sin(v.mul(1.0))).mul(0.5).add(sin(u.mul(0.5).add(v.mul(0.5))).mul(0.25));
  const fade = clamp(float(1.0).sub(u.fwidth().mul(0.55)), 0, 1);
  return h.mul(fade);
}

// World height of the character's feet, so trail dust can settle on what is near the ground.
export const feetY = uniform(0);

// Trail dust on the traveler's footwear: the landmark's ground colour (set before anyone is dressed).
export const trailDust = { color: [0.50, 0.25, 0.14] };

function make(kind, real, src) {
  if (kind === 'walker') {                    // the other visitors: one texture for everything, its alpha cuts hair and brows
    const w = new THREE.MeshStandardNodeMaterial({ map: src.map, roughness: 0.86, metalness: 0, alphaTest: 0.42, side: THREE.DoubleSide });
    if (w.map) w.map.anisotropy = 4;
    return w;
  }
  const P = positionGeometry;
  const m = new THREE.MeshPhysicalNodeMaterial(); m.userData.figure = true; if (src?.side === THREE.DoubleSide) m.side = THREE.DoubleSide;      // cloth that is seen from inside too, as the model says
  m.metalness = 0;
  const mottle = fbm(P.mul(9.0));
  const fine = mx_noise_float(P.mul(140.0));
  const dustCol = vec3(...trailDust.color);
  const dustMask = smoothstep(0.42, 0.02, positionWorld.y.sub(feetY)).mul(float(0.6).add(fbm(P.mul(14.0)).mul(0.5)));
  const map = src?.map || null;
  const set = (base, { rough = 0.85, sheen = 0, sheenCol = [1, 1, 1], wv = null, bump = 0.0, vary = 0.12, dusty = 0.0, wear = 0.0 }) => {
    // garments from the base body carry their own painted folds and seams: the texture gives the colour
    let col = (map ? texture(map, uv()).rgb.mul(vec3(...base)) : vec3(...base)).mul(float(1).add(mottle.mul(vary))).mul(float(1).add(fine.mul(0.04)));
    if (wear) col = mix(col, col.mul(1.6).add(0.03), smoothstep(0.25, 0.75, fbm(P.mul(23.0))).mul(wear));
    if (dusty) col = mix(col, dustCol, dustMask.mul(dusty));
    m.colorNode = col;
    m.roughnessNode = float(rough).add(mottle.mul(0.06));
    if (sheen) { m.sheen = sheen; m.sheenRoughness = 0.55; m.sheenColor = new THREE.Color(...sheenCol); }
    if (src?.normalMap) { m.normalMap = src.normalMap; m.normalScale = new THREE.Vector2(1, 1); }
    else if (real && (wv || bump)) {
      let h = fbm(P.mul(46.0)).mul(bump);
      if (wv) h = h.add(wv);
      m.normalNode = bumpFromHeight(h, float(0.0016));
    }
  };
  const cutout = (tint, rough) => {            // hair, brows and lashes: the texture's alpha cuts the shape
    m.map = map; m.color.set(...tint); m.roughness = rough; m.side = THREE.DoubleSide;
    m.alphaTest = 0.42; m.alphaToCoverage = true;
  };
  switch (kind) {
    case 'cloth': set([1, 1, 1], { rough: 0.9, sheen: 0.4, sheenCol: [1, 1, 1], wv: weave(1500), bump: 0.5, vary: 0.1, dusty: 0.25 }); m.side = THREE.DoubleSide; break;      // any garment: its own picture gives the colour
    case 'hair': cutout([1, 1, 1], 0.6); break;
    case 'hair_cards': cutout([1.25, 1.2, 1.15], 0.5); m.sheen = 0.5; m.sheenRoughness = 0.4; m.sheenColor = new THREE.Color(1.0, 0.6, 0.35); break;
    case 'brow': m.map = map; m.transparent = true; m.depthWrite = false; m.roughness = 0.8; break;
    case 'lash': m.map = map; m.transparent = true; m.depthWrite = false; m.roughness = 0.8; m.color.set(0.25, 0.2, 0.18); break;
    case 'skin': {
      // the photo skin is quite saturated: under the warm desert sun it goes orange, so pull it a little towards neutral
      const tex = texture(map, uv()).rgb;
      const lum = tex.dot(vec3(0.3, 0.55, 0.15));
      m.colorNode = mix(vec3(lum), tex, 0.72).mul(1.12).mul(float(1).add(mottle.mul(0.04)));
      m.roughnessNode = float(0.56).add(mottle.mul(0.05));
      m.sheen = 0.25; m.sheenRoughness = 0.45; m.sheenColor = new THREE.Color(0.9, 0.5, 0.4);     // soft warm edge, stands in for skin scattering
      break;
    }
    case 'eye': m.map = map; m.roughness = 0.12; m.clearcoat = 1; m.clearcoatRoughness = 0.04;
      m.emissiveNode = texture(map, uv()).rgb.mul(0.22); break;     // eyes sit deep in shadow: keep them alive
    case 'part': {              // a figure's parts (figure-parts.js): each has its own colour, normal and roughness textures
      // tint multiplies the part's colour: the hook for recolouring an outfit per player later (white = as painted)
      const tint = uniform(new THREE.Color(1, 1, 1));
      m.userData.tint = tint;
      // The textures come with lighting removed and are correct as data (sRGB colour, metalness near 0). Under
      // this scene's low warm sun and red bounce light, saturated skin goes red and dark brown hair goes black, so
      // skin is pulled a little toward neutral and hair is lifted.
      const part = figure.partOf(src.name); const skin = figure.skin(part); const hairPart = figure.hair(part);
      let col = texture(map, uv()).rgb;
      if (skin) col = mix(vec3(col.dot(vec3(0.3, 0.59, 0.11))), col, 0.78).mul(vec3(1.2, 1.26, 1.3));
      else if (hairPart) col = col.mul(vec3(2.3, 2.2, 2.1));
      else col = col.mul(1.25);
      col = col.mul(tint);
      const low = figure.dust(part);
      if (low) col = mix(col, dustCol, dustMask.mul(low));
      m.colorNode = col;
      if (src.normalMap) { m.normalMap = src.normalMap; m.normalScale = new THREE.Vector2(1, 1); }
      if (src.roughnessMap) { m.roughnessMap = src.roughnessMap; m.roughness = 1; } else m.roughness = 0.8;
      if (skin) { m.sheen = 0.15; m.sheenRoughness = 0.5; m.sheenColor = new THREE.Color(1, 0.9, 0.85); }
      else if (figure.cloth(part)) { m.sheen = 0.3; m.sheenRoughness = 0.6; m.sheenColor = new THREE.Color(1, 0.95, 0.9); }
      if (figure.metal(part)) { m.metalness = 0.35; m.roughnessMap = null; m.roughness = 0.35; }
      break;
    }
    case 'steel': m.colorNode = vec3(0.6, 0.62, 0.64).mul(float(1).add(mx_noise_float(P.mul(vec3(40, 900, 40))).mul(0.08))); m.metalness = 0.55; m.roughness = 0.32; break;
    default: if (map) m.map = map; else m.color.copy(src?.color ?? new THREE.Color(0.5, 0.5, 0.5)); m.roughness = 0.8;
  }
  return m;
}

// How far the toes of a figure point outward as it was modelled, in radians, for the left and the right foot: the long axis
// of the sole. Every figure has its own; the pose turns the feet from there to straight ahead.
function toesOut(source, bones) {
  const out = { l: 0, r: 0 }; const inv = source.matrixWorld.clone().invert(); const v = new THREE.Vector3();
  for (const side of ['l', 'r']) {
    const pts = []; const low = v.setFromMatrixPosition(bones[`foot_${side}`].matrixWorld).applyMatrix4(inv).y * 0.7;
    source.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const at = o.skeleton.bones.indexOf(bones[`foot_${side}`]); if (at < 0) return;
      const g = o.geometry; const p = g.attributes.position; const si = g.attributes.skinIndex; const sw = g.attributes.skinWeight;
      for (let i = 0; i < p.count; i++) {
        let w = 0; for (let c = 0; c < 4; c++) if (si.getComponent(i, c) === at) w += sw.getComponent(i, c);
        if (w > 0.6 && p.getY(i) < low) pts.push(p.getX(i), p.getZ(i));
      }
    });
    const n = pts.length / 2; if (n < 12) continue;
    let mx = 0; let mz = 0; for (let i = 0; i < n; i++) { mx += pts[2 * i] / n; mz += pts[2 * i + 1] / n; }
    let a = 0; let b = 0; let c = 0; for (let i = 0; i < n; i++) { const x = pts[2 * i] - mx; const z = pts[2 * i + 1] - mz; a += x * x; b += x * z; c += z * z; }
    out[side] = THREE.MathUtils.clamp(0.5 * Math.atan2(2 * b, c - a) * (side === 'l' ? 1 : -1), -0.7, 0.7);      // away from straight ahead (+z), outward
  }
  return out;
}

const BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r',
  'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r',
  'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
const _q = new THREE.Quaternion(); const _e = new THREE.Euler(); const _v = new THREE.Vector3(); const _p = new THREE.Vector3();

/** Dress the loaded GLB and return the rig: the bones with their rest pose, in the model's own axes. */
// Only shadow cameras look at this layer (world.js switches it on for the sun).
export const SHADOW_LAYER = 2;

// Fewer triangles for a shape that is only seen as a shadow: the corners within one small cube become one, and what has shrunk to a line
// falls away. The vertices stay, only the index gets shorter, so the skin follows the bones as before.
export function coarser(position, index, cell) {
  const cubes = new Map(); const home = new Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i); const y = position.getY(i); const z = position.getZ(i); const key = `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
    let c = cubes.get(key); if (!c) cubes.set(key, c = { n: 0, x: 0, y: 0, z: 0, best: i, d: Infinity }); c.n += 1; c.x += x; c.y += y; c.z += z; home[i] = c;
  }
  for (let i = 0; i < position.count; i++) { const c = home[i]; const d = (position.getX(i) - c.x / c.n) ** 2 + (position.getY(i) - c.y / c.n) ** 2 + (position.getZ(i) - c.z / c.n) ** 2; if (d < c.d) { c.d = d; c.best = i; } }
  const out = []; const seen = new Set();
  for (let i = 0; i < index.length; i += 3) {
    const a = home[index[i]].best; const b = home[index[i + 1]].best; const c = home[index[i + 2]].best; if (a === b || b === c || a === c) continue;
    const key = [a, b, c].sort((p, q) => p - q).join(); if (!seen.has(key)) { seen.add(key); out.push(a, b, c); }
  }
  return out;
}

// The figure is dressed in up to 27 parts with pictures of their own, and each was drawn a second time for the shadow. A shadow
// needs no pictures: all parts on the same skeleton go into one figure that only the shadow camera sees. A part that is
// switched off (visible = false) is left out of the shadow too. Returns the check to run once a frame.
const _box = new THREE.Box3();
function oneShadow(source) {
  const parts = []; let first = null;
  source.traverse((o) => {
    if (!o.isSkinnedMesh || !o.castShadow || !o.geometry.index || !o.geometry.attributes.skinIndex) return;
    if (!first) first = o; else if (o.skeleton !== first.skeleton || o.parent !== first.parent || !o.bindMatrix.equals(first.bindMatrix) || !o.matrix.equals(first.matrix)) return;
    parts.push(o);
  });
  if (!parts.length) return null;      // one part alone gets a shadow figure as well: through his own eyes he is not drawn, and the sun would not see him either
  const total = parts.reduce((n, o) => n + o.geometry.attributes.position.count, 0);
  const pos = new Float32Array(total * 3); const si = new Uint16Array(total * 4); const sw = new Float32Array(total * 4);
  const faces = []; let at = 0; const box = new THREE.Box3(); for (const o of parts) box.union(_box.setFromBufferAttribute(o.geometry.attributes.position)); const cell = box.getSize(new THREE.Vector3()).length() / 72;      // about 2.5 cm
  for (const o of parts) {
    const { position: p, skinIndex: a, skinWeight: b } = o.geometry.attributes;
    for (let i = 0; i < p.count; i++) for (let c = 0; c < 4; c++) { if (c < 3) pos[(at + i) * 3 + c] = p.getComponent(i, c); si[(at + i) * 4 + c] = a.getComponent(i, c); sw[(at + i) * 4 + c] = b.getComponent(i, c); }
    faces.push(Uint32Array.from(coarser(p, o.geometry.index.array, cell), (v) => v + at)); at += p.count;
    o.castShadow = false;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(faces.reduce((n, f) => n + f.length, 0)), 1));
  const mesh = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  mesh.name = 'shadow_figure'; mesh.castShadow = true; mesh.frustumCulled = false; mesh.layers.set(SHADOW_LAYER);
  mesh.position.copy(first.position); mesh.quaternion.copy(first.quaternion); mesh.scale.copy(first.scale);
  first.parent.add(mesh); mesh.bind(first.skeleton, first.bindMatrix);
  let worn = '';
  const check = () => {
    const now = parts.map((o) => (o.visible ? 1 : 0)).join(''); if (now === worn) return; worn = now;
    let n = 0; parts.forEach((o, i) => { if (o.visible) { geo.index.array.set(faces[i], n); n += faces[i].length; } });
    geo.setDrawRange(0, n); geo.index.needsUpdate = true;
  };
  check();
  return check;
}

// What one sees of oneself sitting down: the forearms with the hands, and the legs. Parts that are nothing else stay as they are (`whole`);
// of a part that is more than that, such as a jacket, a second mesh is made of those faces only (`cut`: [part, its piece]).
const LIMB = /^(lowerarm|hand|thumb|index|middle|ring|pinky|thigh|calf|foot|ball)_/;
// Where a sleeve is cut off at the elbow one would look into it: the hole is closed with triangles between its own rim points (joined by place, since a seam in the
// picture splits points in two)
export function closeHoles(index, position) {
  const id = new Map(); const at = new Map(); const key = (i) => { if (!id.has(i)) { const k = [0, 1, 2].map((c) => Math.round(position.getComponent(i, c) * 1e4)).join(); if (!at.has(k)) at.set(k, i); id.set(i, at.get(k)); } return id.get(i); };
  const next = new Map(); const seen = new Set(); for (let i = 0; i < index.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) seen.add(`${key(index[i + a])},${key(index[i + b])}`);
  for (const e of seen) { const [a, b] = e.split(',').map(Number); if (a !== b && !seen.has(`${b},${a}`)) next.set(b, a); }      // the rim, run the other way round
  const out = []; while (next.size) { const [first] = next.keys(); const loop = []; let v = first; while (next.has(v)) { loop.push(v); const n = next.get(v); next.delete(v); v = n; } if (v === first && loop.length > 2 && loop.length < 200) for (let i = 1; i < loop.length - 1; i++) out.push(loop[0], loop[i], loop[i + 1]); }
  return out;
}
// On a bicycle one looks along the arm to the shoulder as well: there everything below the neck belongs to it (body)
const ABOVE = /^(neck|head)/;
export function limbsOf(root, close = false, body = false) {
  const whole = new Set(); const cut = []; const parts = []; root.traverse((o) => { if (o.isSkinnedMesh && o.name !== 'shadow_figure' && o.geometry.index) parts.push(o); });
  for (const o of parts) {
    const { skinIndex: si, skinWeight: sw } = o.geometry.attributes; const limb = o.skeleton.bones.map((b) => body ? !ABOVE.test(b.name) : LIMB.test(b.name)); const own = new Uint8Array(si.count);
    for (let i = 0; i < si.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (limb[si.getComponent(i, c)]) w += sw.getComponent(i, c); own[i] = w > 0.5 ? 1 : 0; }
    const all = o.geometry.index.array; const some = []; for (let i = 0; i < all.length; i += 3) if (own[all[i]] && own[all[i + 1]] && own[all[i + 2]]) some.push(all[i], all[i + 1], all[i + 2]);
    if (some.length === all.length) whole.add(o); if (!some.length || some.length === all.length) continue;
    const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(o.geometry.attributes)) g.setAttribute(k, v); if (close) some.push(...closeHoles(some, o.geometry.attributes.position)); g.setIndex(some);
    const m = new THREE.SkinnedMesh(g, o.material); m.name = `${o.name}_limb`; m.userData.limb = true; m.frustumCulled = false; m.receiveShadow = o.receiveShadow; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.visible = false;
    o.parent.add(m); m.bind(o.skeleton, o.bindMatrix); cut.push([o, m]);
  }
  return { whole, cut };
}

export function setupCharacter(source, { real = true } = {}) {
  const cache = {};
  const bones = {};
  const modules = {};        // module name -> its meshes: separate parts on one skeleton, for outfits later
  source.updateMatrixWorld(true);
  const rootInv = source.getWorldQuaternion(new THREE.Quaternion()).invert();
  source.traverse((o) => {
    if (o.isBone && BONES.includes(o.name)) bones[o.name] = o;
    if (o.isMesh) {
      const name = o.material?.name || 'none';
      const part = figure.partOf(name);
      cache[name] ||= make(part === null ? name : 'part', real, o.material);
      o.material = cache[name];
      if (part !== null) (modules[part] ||= []).push(o);
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      if (name === 'brow' || name === 'lash') { o.castShadow = false; o.renderOrder = 2; }
      if (name === 'eye') { o.receiveShadow = false; o.castShadow = false; }
    }
  });
  // The boots are skinned to the foot bone alone, so a bent ankle swung the stiff boot top away from the sock and
  // showed the inside of the boot. Hand the top of each boot over to the shin bit by bit (none below 13 cm, almost
  // all at the collar), the way a laced boot top moves with the leg.
  for (const side of ['l', 'r']) {
    for (const o of figure.boots(side).flatMap((n) => modules[n] || [])) {
      const g = o.geometry; const si = g.attributes.skinIndex; const sw = g.attributes.skinWeight; const p = g.attributes.position;
      const calf = o.skeleton?.bones.findIndex((b) => b.name === `calf_${side}`);
      const foot = o.skeleton?.bones.findIndex((b) => b.name === `foot_${side}`);
      if (!(calf >= 0 && foot >= 0) || !si || !sw) continue;
      for (let i = 0; i < si.count; i++) {
        const k = THREE.MathUtils.smoothstep(p.getY(i), 0.13, 0.215) * 0.92;
        si.setXYZW(i, foot, calf, 0, 0);
        sw.setXYZW(i, 1 - k, k, 0, 0);
      }
      si.needsUpdate = true; sw.needsUpdate = true;
    }
  }
  // A good part of the shorts below the hip joint hangs on the spine in the model, so when the thighs came up (sitting,
  // crouching) a flap of cloth stayed behind and hung down. From the hip joint down the cloth goes over to the thighs,
  // each half to its own, blended in the middle.
  const inModel = (b) => source.worldToLocal(b.getWorldPosition(new THREE.Vector3()));
  for (const name of figure.legwear) for (const o of modules[name] || []) {
    if (!bones.thigh_l) continue;
    const g = o.geometry; const si = g.attributes.skinIndex; const sw = g.attributes.skinWeight; const p = g.attributes.position;
    const at = (n) => o.skeleton?.bones.findIndex((b) => b.name === n);
    const legs = [at('thigh_l'), at('thigh_r')]; const calves = [at('calf_l'), at('calf_r')];
    if (legs.some((i) => !(i >= 0)) || !si || !sw) continue;
    const hip = inModel(bones.thigh_l); const v = new THREE.Vector3();
    for (let i = 0; i < si.count; i++) {
      v.fromBufferAttribute(p, i);
      const k = THREE.MathUtils.smoothstep(hip.y - v.y, 0.0, 0.09); if (k <= 0) continue;
      const left = THREE.MathUtils.smoothstep(v.x * Math.sign(hip.x), -0.03, 0.03);
      const w = new Map();
      for (let c = 0; c < 4; c++) {
        const b = si.getComponent(i, c); const x = sw.getComponent(i, c); if (!x) continue;
        const own = legs.includes(b) || calves.includes(b); w.set(b, (w.get(b) || 0) + (own ? x : x * (1 - k)));
        if (!own) { w.set(legs[0], (w.get(legs[0]) || 0) + x * k * left); w.set(legs[1], (w.get(legs[1]) || 0) + x * k * (1 - left)); }
      }
      const top = [...w].filter((e) => e[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4); const sum = top.reduce((a, e) => a + e[1], 0);
      while (top.length < 4) top.push([0, 0]);
      si.setXYZW(i, ...top.map((e) => e[0])); sw.setXYZW(i, ...top.map((e) => e[1] / sum));
    }
    si.needsUpdate = true; sw.needsUpdate = true;
  }
  const shade = oneShadow(source);
  const rest = {};
  const wpos = (b) => b.getWorldPosition(new THREE.Vector3());
  for (const [k, b] of Object.entries(bones)) {
    const qm = rootInv.clone().multiply(b.getWorldQuaternion(new THREE.Quaternion()));       // rest orientation in model axes
    const qp = rootInv.clone().multiply(b.parent.getWorldQuaternion(new THREE.Quaternion()));
    rest[k] = { toModel: source.matrixWorld.clone().invert().multiply(b.matrixWorld), q: b.quaternion.clone(), p: b.position.clone(), qm, qmInv: qm.clone().invert(), qpInv: qp.invert(),
      s: b.parent.getWorldScale(new THREE.Vector3()).x };
  }
  const rig = { bones, rest, modules, shade, ok: BONES.every((n) => bones[n]) };
  if (rig.ok) {
    // the base body stands with arms and legs spread: measure how far, so the pose can bring them in
    const d = wpos(bones.lowerarm_l).sub(wpos(bones.upperarm_l)).applyQuaternion(rootInv);
    rig.armSpread = Math.atan2(Math.abs(d.x), -d.y);
    const l = wpos(bones.foot_l).sub(wpos(bones.thigh_l)).applyQuaternion(rootInv);
    rig.legSpread = Math.atan2(Math.abs(l.x), -l.y);
    const fa = wpos(bones.hand_l).sub(wpos(bones.lowerarm_l)).normalize();
    rig.elbowBend = Math.acos(THREE.MathUtils.clamp(fa.dot(wpos(bones.lowerarm_l).sub(wpos(bones.upperarm_l)).normalize()), -1, 1));
    rig.thighLen = wpos(bones.thigh_l).distanceTo(wpos(bones.calf_l)); rig.shinLen = wpos(bones.calf_l).distanceTo(wpos(bones.foot_l));
    rig.legLen = rig.thighLen + rig.shinLen;
    // heel and toe of each sole, kept in the foot bone's own space: the pose reads them back to keep the lower
    // foot exactly on the ground instead of sinking in when a boot tips
    const origin = source.getWorldPosition(new THREE.Vector3());
    const fwdW = new THREE.Vector3(0, 0, 1).applyQuaternion(rootInv.clone().invert());
    rig.source = source;
    rig.soles = [];
    for (const side of ['l', 'r']) {
      const f = wpos(bones[`foot_${side}`]); f.y = origin.y;
      for (const d of [-0.05, 0.17]) rig.soles.push({ bone: bones[`foot_${side}`], p: bones[`foot_${side}`].worldToLocal(f.clone().addScaledVector(fwdW, d)) });
    }
    rig.toeOut = toesOut(source, bones);
    // the figures are modelled with soft knees (the traveler's are bent by 16 degrees): the pose counts from a straight leg
    const lean = (from, to) => { const q = wpos(bones[to]).sub(wpos(bones[from])).applyQuaternion(rootInv); return Math.atan2(q.z, -q.y); };
    rig.restThigh = (lean('thigh_l', 'calf_l') + lean('thigh_r', 'calf_r')) / 2;
    rig.restKnee = rig.restThigh - (lean('calf_l', 'foot_l') + lean('calf_r', 'foot_r')) / 2;
    const legs = { thigh: rig.thighLen, shin: rig.shinLen, ankle: Math.max(0.04, wpos(bones.foot_l).y - origin.y) };
    rig.walk = makeWalk(legs); rig.run = makeGait(RUN, legs);
  }
  return rig;
}

// Rotate a bone away from its rest pose by angles given in the model's own axes: x to its left, y up, z forward.
// fwd swings the far end forward, yaw turns to the left, roll tips the top towards the model's right.
function turn(rig, name, fwd = 0, yaw = 0, roll = 0) {
  const b = rig.bones[name]; const r = rig.rest[name];
  _e.set(-fwd, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  b.quaternion.copy(r.q).multiply(r.qmInv).multiply(_q).multiply(r.qm);
}

// sitting, as shares of the leg's length: the seat's roundness and how far
// in front of the hip bone its lowest point is, how high the ankle, the thigh and the hand lie above the
// rock they rest on, and how far below level (radians) the leg points in the pose itself. Fitted to the traveler; a
// person with other proportions may bring a `rig.heel` of their own
const SEAT = { round: 0.05, front: 0.09, heel: 0.16, thigh: 0.07, hand: 0.1, fall: 0.17 };
const TOES = 0.06;                            // standing and walking, the toes point this far outward (about 3 degrees)
// How a figure holds itself, all optional: rig.stance, from `stance` in place.js (the traveler) or in a group of `walkers`. Angles in radians.
//   arms: how far the upper arms stand off the body (0.17)   elbows: how far they are bent, standing (0.27)
//   weight: which leg carries the body, standing: 0 both, up to 3 one leg, up to -3 the other (0)   toes: [left, right], how far they point outward (0.06)
const holds = (rig) => ({ arms: 0.17, elbows: 0.27, weight: 0, toes: [TOES, TOES], ...rig.stance });
const _g = [0, 0, 0, 0]; const _r = [0, 0, 0, 0]; const lerp = THREE.MathUtils.lerp;
const lowestSeat = (sit, seat, lowest) => lowest * (1 - sit) + seat * sit;

/**
 * Procedural walk and idle on the skeleton.
 * say: 0..1 talking with the hands. give: 0..1 the right arm reaches out. nod: 0..1 the head goes down.
 * stride: 0 standing, 1 walking, about 2 running. phase: walk cycle angle, the left foot comes down at 0, the right one at half. t: seconds. idle: seconds standing.
 */
export function poseCharacter(rig, { stride, phase, t, idle, crouch = 0, sit = 0, climb = 0, air = 0, airH = 0, squat = 0, swing: armSwing = 0, ground = null, ride = null, say = 0, give = 0, nod = 0, dt = 1 / 60 }) {
  if (rig.shade) rig.shade();
  if (!rig.ok) return;
  // on a board: w how far into the stance, push 0..1 the kick, swing 0..1 its progress, deck the board's height
  const rw = ride ? ride.w : 0; const push = ride ? ride.push : 0;
  const sweep = ride ? 0.5 - ride.swing : 0;                  // the kicking leg: from in front of the body to behind it
  const still = 1 - Math.max(crouch, sit);                    // the walk fades out while crouching or sitting
  stride *= still;
  const s = Math.min(stride, 2.3);
  const w = Math.min(s, 1);                                   // blend between idle and walk
  const run = Math.max(0, s - 1);
  // the left foot comes down at phase 0, the right one half a cycle later (gait.js); slow walking takes smaller steps
  const step = Math.sqrt(w); const fast = runShare(s);
  const sn = Math.cos(phase) * step; const cs = -Math.sin(phase) * step;        // 1 with the left leg in front, 1 with it swinging through
  const breathe = Math.sin(t * 1.5);
  const own = holds(rig);
  const shift = (Math.sin(t * 0.37) + own.weight) * (1 - w);  // slow weight shift while standing
  // uneven ground: each foot reaches for the ground under it. Heights come from last frame's foot positions,
  // relative to the ground under the body; the hips go down to the lower foot and the higher leg bends to match.
  // All of this is read back from the frame before, and on a sharp edge such a loop can go round for ever (the legs of someone
  // standing on a slope trembled). So it follows softly, and a second after the last movement it stops: `hold` goes to 0.
  const reach = { l: 0, r: 0 }; const tilt = { l: [0, 0], r: [0, 0] };
  let drop = 0;
  const q = rig.calm || (rig.calm = { t: 0, x: 0, y: 0, z: 0, a: 0, p: 0, reach: { l: 0, r: 0 }, tilt: { l: [0, 0], r: [0, 0] } });
  if (rig.source.parent) {
    const m = rig.source.matrixWorld.elements; const a = m[8] + m[10] * 2; const p = stride + crouch + sit * 2 + climb + air + squat + (ride ? 1 + ride.w : 0);
    if (Math.abs(m[12] - q.x) + Math.abs(m[13] - q.y) + Math.abs(m[14] - q.z) + Math.abs(a - q.a) * 0.3 + Math.abs(p - q.p) > 0.004) { q.t = 0; q.x = m[12]; q.y = m[13]; q.z = m[14]; q.a = a; q.p = p; } else q.t += dt;
  }
  const hold = 1 - THREE.MathUtils.smoothstep(q.t, 0.6, 1.2); const soft = hold * lerp(0.2, 1, step);
  if (ground && rig.source.parent) {
    const m = rig.source.matrixWorld.elements;
    const bx = m[12], bz = m[14];
    const n = Math.hypot(m[8], m[10]) || 1; const fx = m[8] / n, fz = m[10] / n;      // forward on the ground
    const g0 = ground(bx, bz);
    const flat = 1 - Math.max(crouch, sit);
    for (const side of ['l', 'r']) {
      _p.setFromMatrixPosition(rig.bones[`foot_${side}`].matrixWorld);
      const gx = ground(_p.x, _p.z);
      q.reach[side] += (THREE.MathUtils.clamp(gx - g0, -0.24, 0.16) * flat * (1 - air) - q.reach[side]) * soft; reach[side] = q.reach[side];   // further down: a foot on a lower step reaches it
      // slope under the boot: rise per metre forward and to the left
      const e = 0.12;
      const up = (ground(_p.x + fx * e, _p.z + fz * e) - ground(_p.x - fx * e, _p.z - fz * e)) / (2 * e);
      const left = (ground(_p.x + fz * e, _p.z - fx * e) - ground(_p.x - fz * e, _p.z + fx * e)) / (2 * e);
      const n2 = q.tilt[side]; n2[0] += (THREE.MathUtils.clamp(Math.atan(up), -0.3, 0.3) * flat - n2[0]) * soft; n2[1] += (THREE.MathUtils.clamp(Math.atan(left), -0.25, 0.25) * flat - n2[1]) * soft;
      tilt[side] = n2;
    }
    drop = Math.max(0, -Math.min(reach.l, reach.r));
  }
  // what is left after that (the estimate above is rough) is settled from the last frames: rig.fb > 0 when the right
  // boot was floating above the left one, < 0 for the left one. The floating side's hips go down, the other knee bends.
  const fb = rig.fb || 0;
  drop += Math.abs(fb);
  const fbLift = { l: Math.max(0, fb), r: Math.max(0, -fb) };
  let flight = 0;
  const leg = (side, sgn, u) => {
    // standing: straight, with the knee just off its stop. Angles are counted from the straight leg, then from the pose of the model
    const g = walkAt(rig.walk, u, step, _g); const r = fast > 0 ? gaitAt(rig.run, u, _r) : g;
    const stand = Math.max(0, 1 - step / 0.4);
    let thigh = lerp(g[0], r[0], fast) + 0.02 * stand - rig.restThigh * still;
    let knee = lerp(g[1], r[1], fast) + 0.05 * stand - rig.restKnee * still;
    let foot = knee - thigh + lerp(g[2], r[2], fast);
    flight = r === g ? 0 : r[3] * fast;
    // jump: knees dip before the take-off and on landing (the hips come down with them below), legs tuck up in the air
    thigh += 0.5 * squat; knee += 0.95 * squat; foot += 0.45 * squat;
    thigh += 0.7 * air; knee += 1.35 * air; foot += 0.45 * air;
    // scrambling up steep rock: knees well bent, feet flat on the slope
    thigh += 0.45 * climb; knee += 0.55 * climb; foot += 0.2 * climb;
    // lift this foot by its share of the uneven ground: a knee bend k with the thigh forward k/2 shortens the leg
    // by legLen * (1 - cos(k/2))
    let ankle = 0;                                               // extra ankle turn for the ground, capped below
    // kicking: the left knee bends as much as the right foot needs to reach the ground beside the board
    const kick = side === 'l' ? push * Math.max(0, (ride?.deck || 0) - 0.04) + push * rig.legLen * (1 - Math.cos(sweep)) : 0;
    // (standing, it follows slowly: on a sharp edge the ground under a boot can differ a lot within a centimetre)
    rig.lift = rig.lift || { l: 0, r: 0 };
    rig.lift[side] += (Math.max(0, reach[side] + drop - Math.abs(fb) + fbLift[side]) - rig.lift[side]) * hold * lerp(0.1, 1, Math.min(1, step * 2));
    const lift = Math.min(0.26, easedLift(rig.lift[side]) + kick);   // at most 20 cm: the knee never folds right up
    if (lift > 1e-5) {
      // exact two-segment leg: the hip-to-ankle distance for the current knee bend, shortened by the lift, gives the
      // new knee bend (law of cosines); the thigh turns forward by the change of the hip angle so the foot stays under
      const a = rig.thighLen, b = rig.shinLen;
      const dist = (kb) => Math.sqrt(a * a + b * b + 2 * a * b * Math.cos(kb));
      const bend = (d) => Math.PI - Math.acos(THREE.MathUtils.clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      const hipA = (d) => Math.acos(THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
      const d0 = dist(Math.max(0, knee + rig.restKnee * still)); const d1 = Math.max(d0 * 0.72, d0 - lift);
      const dk = bend(d1) - bend(d0); const dh = hipA(d1) - hipA(d0);
      thigh += dh; knee += dk; ankle += dk - dh;
    }
    // toes follow the ground up or down the slope, at most about 20 degrees off level: more tips the boot off the sock
    ankle += tilt[side][0] + ((rig.fp && rig.fp[side]) || 0);
    foot += THREE.MathUtils.clamp(ankle, -0.4, 0.4);
    // crouch: deep squat, feet flat; sit on the ground: legs out in front, toes up
    // (a gentler squat than a full one: past about 1.3 / 1.9 this mesh tears at the shorts and socks)
    thigh = thigh * (1 - crouch - sit) + 1.25 * crouch + 1.5 * sit;
    knee = knee * (1 - crouch - sit) + 1.9 * crouch + 0.2 * sit;
    // sitting on a slope: the legs tilt up (boots uphill) or down (downhill) until the heels rest on the rock
    const sk = ((rig.sk && rig.sk[side]) || 0) * sit;
    thigh += sk; knee += 0.6 * Math.max(0, sk); foot -= 0.3 * Math.max(0, sk);
    foot = foot * (1 - crouch - sit) + (1.9 - 1.25) * crouch - 0.25 * sit;
    let wide = 0;
    if (rw) {
      // knees soft, feet over the two axles; for a kick the right leg sweeps back along the ground
      const stand = rw * (1 - push);
      thigh += 0.26 * stand; knee += 0.5 * stand; foot += 0.24 * stand;
      wide = sgn * (0.04 * stand + (side === 'r' ? 0.1 * push : 0));
      if (side === 'r') { thigh += sweep * push; knee += 0.4 * Math.max(0, -sweep) * push; foot -= sweep * push * 0.7; }
    }
    const close = wide - sgn * (Math.max(0, rig.legSpread - 0.035) + 0.045) * (1 - 0.6 * crouch) * (1 - rw * (1 - push));   // (sign checked: this way the ankles come in)   // bring the feet under the hips (apart in a squat)
    // feet straight ahead, a hint outward: half of the turn from the hip, the rest in the ankle, from how this figure was modelled
    const toes = rig.toeOut[side] - own.toes[side === 'l' ? 0 : 1]; const toeIn = -sgn * toes * 0.5;
    turn(rig, `thigh_${side}`, thigh, toeIn * (1 - crouch * 0.5), close - shift * 0.02 + sgn * 0.12 * sit);
    turn(rig, `calf_${side}`, -knee, 0, 0);
    turn(rig, `foot_${side}`, foot, -sgn * toes * 0.5 * (1 - sit), -close - tilt[side][1]);
  };
  leg('l', 1, phase / (2 * Math.PI)); leg('r', -1, phase / (2 * Math.PI) + 0.5);
  // talking: the right hand comes up and moves with the words, the left one a little; giving or taking something, the right arm reaches out
  const hand = (side, talk, reachOut) => (side === 'r' ? say * (1 - give) * talk + give * reachOut : say * (1 - give) * talk * 0.35);
  const arm = (side, sgn, ph) => {
    const sw = -Math.sin(ph) * (0.4 + 0.12 * run) * step;
    const down = sgn * (Math.max(0, rig.armSpread - own.arms) - 0.05 * w - 0.012 * breathe);
    const rest = 1 - crouch - sit;
    // scrambling: hands reach forward and down to the rock, one after the other with the steps
    const reachUp = climb * (0.12 + 0.3 * Math.sin(ph));
    // crouch: forearms rest on the knees; sit: hands on the ground behind, arms straight
    turn(rig, `upperarm_${side}`, (sw + 0.03 * breathe * (1 - w) - 0.05) * rest + 0.25 * crouch + (((rig.hk && rig.hk[side]) || 0) - 0.6) * sit + 0.35 * air - 0.22 * run * (1 - air) + hand(side, 0.3, 0.72) + (armSwing > 0 ? 0.95 : 0.55) * armSwing + reachUp, 0,
      -down * rest - sgn * (0.18 * crouch + 0.28 * sit + 0.25 * air) + sgn * (0.3 * rw + 0.12 * push));
    // the base pose has the elbows bent forward about 45 degrees: straighten them, then add the walk's own bend
    turn(rig, `lowerarm_${side}`, -Math.max(0, rig.elbowBend - own.elbows) + ((0.14 + 1.05 * run) * w + 0.55 * w * Math.max(0, sw)) * rest + 1.25 * crouch + 0.3 * air + 0.15 * climb + hand(side, 0.95 + 0.2 * Math.sin(t * 4.1) + 0.12 * Math.sin(t * 6.7 + 1), 0.42), 0, 0);
    turn(rig, `hand_${side}`, -0.1, 0, 0);
  };
  arm('l', 1, phase + Math.PI / 2); arm('r', -1, phase - Math.PI / 2);        // each arm goes with the other leg
  // hips drop as the legs spread so the stance foot stays on the ground
  const hips = rig.bones.pelvis; const hr = rig.rest.pelvis;
  _v.set(shift * 0.012, -drop - 0.03 * step - rig.legLen * (1 - Math.cos(Math.max(0, rig.legSpread - 0.035))), 0);
  hips.position.copy(hr.p).add(_v.applyQuaternion(hr.qpInv).divideScalar(hr.s));
  turn(rig, 'pelvis', 0, -sn * 0.1, -cs * 0.03 - shift * 0.022);
  // put the lower sole on the ground under that foot (on a slope the uphill boot must not sink in): the drop above
  // is only a first guess. Sitting, the seat goes down to the ground as well.
  rig.source.updateWorldMatrix(true, true);
  const base = _v.setFromMatrixPosition(rig.source.matrixWorld).y;
  let lowest = Infinity; const gap = [Infinity, Infinity]; const ends = [];
  for (const [i, sole] of rig.soles.entries()) {
    const p = _p.copy(sole.p).applyMatrix4(sole.bone.matrixWorld);
    const g = ground ? ground(p.x, p.z) : base;
    lowest = Math.min(lowest, p.y - g);
    gap[i >> 1] = Math.min(gap[i >> 1], p.y - g);              // soles 0,1 left boot; 2,3 right boot (heel, toe)
    ends.push(p.y - g);
  }
  // settle the two boots level with the ground over a few frames while standing; walking, the swing foot is meant to
  // be off the ground, so the correction only fades out
  if (ground) {
    const settle = (1 - w) * (1 - air) * (1 - Math.max(crouch, sit)) * (1 - rw);
    // and each sole flat on the rock: heel higher than the toe turns the toes up (foot angle down), and back
    rig.fp = rig.fp || { l: 0, r: 0 };
    for (const [k, side] of [[0, 'l'], [2, 'r']]) {
      const e = (ends[k] - ends[k + 1]) / 0.22;                  // heel minus toe over the sole length
      rig.fp[side] = THREE.MathUtils.clamp(rig.fp[side] * (1 - 0.04 * (1 - settle)) + 0.12 * settle * hold * e, -0.3, 0.3);   // soft gain: a stronger one made the feet tremble
    }
    rig.fb = THREE.MathUtils.clamp((rig.fb || 0) * (1 - 0.04 * (1 - settle)) + 0.1 * settle * hold * (gap[1] - gap[0]), -0.15, 0.15);
  }
  if (ground && sit > 0) {
    // sitting: the seat rests on the ground under the hips, not on the height the boots give. It is round, about 4 cm
    // from the hip joint to the trousers, so on a slope it touches uphill of the middle; each half on its own ground
    const pe = rig.bones.pelvis.matrixWorld.elements;
    const sm = rig.source.matrixWorld.elements; const sn2 = Math.hypot(sm[8], sm[10]) || 1;
    const fx = sm[8] / sn2, fz = sm[10] / sn2;                  // forward on the ground; (fz, -fx) points to the left
    const round = rig.legLen * SEAT.round; const front = SEAT.front / SEAT.round; let hip = -Infinity;
    for (const side of [-0.6, 0.6]) for (const d of [-0.8, -0.4, 0, 0.4, 0.8]) {
      hip = Math.max(hip, ground(pe[12] + (fx * (d + front) + fz * side) * round, pe[14] + (fz * (d + front) - fx * side) * round) + round * Math.sqrt(1 - d * d));
    }
    const seat = pe[13] - hip;
    // the legs lie along the rock in front: turned up or down until the heels rest on it and the thighs do not cut
    // through it, worked out from the ground directly (a feedback loop lagged and flung the legs up while sitting down)
    const reach = rig.legLen * 0.92;
    rig.sk = rig.sk || { l: 0, r: 0 };
    for (const [sgn, side] of [[1, 'l'], [-1, 'r']]) {
      const at = (k, up) => (ground(pe[12] + (fx * k + fz * sgn * 0.13) * reach, pe[14] + (fz * k - fx * sgn * 0.13) * reach) + up * rig.legLen - hip) / (k * reach);
      const rise = Math.atan(Math.max(at(1, rig.heel ?? SEAT.heel), at(0.45, SEAT.thigh))) + SEAT.fall;
      const want = THREE.MathUtils.clamp(rise > 0 ? rise / 0.7 : rise, -0.6, 0.75);      // turned up, the knee bends too and takes back a part
      rig.sk[side] += (want - rig.sk[side]) * 0.25;
    }
    // the hands behind find the ground from the last frames: further back is higher
    rig.hk = rig.hk || { l: 0, r: 0 };
    for (const side of ['l', 'r']) {
      const h = rig.bones[`hand_${side}`].matrixWorld.elements;
      const off = h[13] - lowestSeat(sit, seat, lowest) - ground(h[12], h[14]) - rig.legLen * SEAT.hand;
      rig.hk[side] = THREE.MathUtils.clamp(rig.hk[side] + 0.35 * sit * sit * hold * off, -0.75, 0.6);
    }
    lowest = lowestSeat(sit, seat, lowest);
  } else if (rig.sk) { rig.sk.l *= 0.9; rig.sk.r *= 0.9; if (rig.hk) { rig.hk.l *= 0.9; rig.hk.r *= 0.9; } }
  if (ride) lowest = gap[0] - ride.deck * rw;                   // the left foot never leaves the deck
  if (hold < 1 && !airH) lowest = rig.low + (lowest - rig.low) * lerp(0.06, 1, hold);       // standing still: no jump over an edge in the ground
  rig.low = lowest;
  lowest -= airH + flight;
  hips.position.add(_v.set(0, -lowest, 0).applyQuaternion(hr.qpInv).divideScalar(hr.s));
  // (measured: on this rig a positive 'fwd' turn of the spine bones tips the chest back, so lean is applied negated)
  const lean = ((0.05 + 0.12 * run) * w - 0.008 * breathe) * (1 - crouch - sit) + 0.28 * crouch - 0.22 * sit + 0.3 * squat + 1.05 * climb;   // lean into the walk; forward in a squat, back when sitting
  const look0 = ride ? ride.sideways * 0.13 : 0;              // riding, the chest turns a little to where the board goes
  turn(rig, 'spine_01', -lean * 0.5, look0 + sn * 0.07, cs * 0.012 + shift * 0.008);
  turn(rig, 'spine_02', -lean * 0.3, look0 + sn * 0.07, cs * 0.012 + shift * 0.008);
  turn(rig, 'spine_03', -(lean * 0.2 + 0.012 * breathe), look0 + sn * 0.06, cs * 0.008);
  turn(rig, 'clavicle_l', 0, 0, -0.03 - 0.012 * breathe);
  turn(rig, 'clavicle_r', 0, 0, 0.03 + 0.012 * breathe);
  const look = ride ? ride.sideways * 0.6 : idle > 2.5 ? Math.sin((idle - 2.5) * 0.45) * 0.42 * Math.min(1, (idle - 2.5) * 0.5) : 0;
  turn(rig, 'neck_01', lean * 0.5 + 0.25 * climb, look * 0.35 - sn * 0.05, 0);
  turn(rig, 'head', -(0.04 + 0.08 * run) * w * 0.5 + Math.abs(look) * 0.08 - 0.01 * breathe + 0.16 * nod + say * 0.035 * Math.sin(t * 5.3), look * 0.65 - sn * 0.05 + say * 0.05 * Math.sin(t * 2.3), 0);
}

// Sitting on something with the knees bent (a boat's seat, a sledge, a car): the figure's origin is the top of the seat under
// it. knees: how far they bend. row 0..1: both hands move a paddle. say: talking with the hands.
export function poseSeat(rig, { t, knees = 1.2, row = 0, phase = 0, say = 0, lean = 0 }) {
  if (!rig.ok) return;
  const breathe = Math.sin(t * 1.5); const sn = Math.sin(phase); const cs = Math.cos(phase);
  for (const [side, sgn] of [['l', 1], ['r', -1]]) {
    const thigh = 1.4 - rig.restThigh; turn(rig, `thigh_${side}`, thigh, -sgn * 0.08, sgn * 0.07); turn(rig, `calf_${side}`, -(knees - rig.restKnee), 0, 0); turn(rig, `foot_${side}`, knees - rig.restKnee - thigh, 0, 0);
    const far = side === 'r' ? 1 : -1; const talk = side === 'r' ? say : say * 0.35;                  // the paddle: the upper hand pushes while the lower one pulls
    const up = 0.16 + 0.012 * breathe + row * (0.68 + 0.3 * sn * far) + talk * 0.25; const bend = 0.72 + row * (0.2 - 0.25 * sn * far) + talk * (0.5 + 0.2 * Math.sin(t * 4.1));
    turn(rig, `upperarm_${side}`, up, 0, -sgn * (Math.max(0, rig.armSpread - 0.2) - 0.12 * row)); turn(rig, `lowerarm_${side}`, -Math.max(0, rig.elbowBend - 0.27) + bend, 0, -sgn * 0.22 * (1 - row)); turn(rig, `hand_${side}`, -0.25 * (1 - row), 0, 0);
  }
  const hips = rig.bones.pelvis; const hr = rig.rest.pelvis; hips.position.copy(hr.p); turn(rig, 'pelvis', -0.06, 0, 0); rig.source.updateWorldMatrix(true, true);
  const e = rig.source.matrixWorld.elements; const up = _v.set(e[4], e[5], e[6]); const n = up.length() || 1; up.divideScalar(n); const m = rig.bones.pelvis.matrixWorld.elements;
  const high = (m[12] - e[12]) * up.x + (m[13] - e[13]) * up.y + (m[14] - e[14]) * up.z; const want = rig.legLen * 0.12;      // the hip joint lies a little above the seat
  hips.position.add(_v.set(0, want - high, 0).applyQuaternion(hr.qpInv).divideScalar(hr.s));
  const l = lean - 0.04 + 0.1 * row * cs + 0.008 * breathe;
  for (const [name, k] of [['spine_01', 0.45], ['spine_02', 0.3], ['spine_03', 0.25]]) turn(rig, name, -l * k, row * 0.05 * sn, 0);
  turn(rig, 'clavicle_l', 0, 0, -0.03); turn(rig, 'clavicle_r', 0, 0, 0.03); if (rig.bones.neck_01) turn(rig, 'neck_01', 0, 0, 0); turn(rig, 'head', 0.02 * breathe, Math.sin(t * 0.31) * 0.12, 0);
  rig.fb = 0; if (rig.calm) rig.calm.t = 0;
}

// Standing at the back of a boat with one long oar: laid over the standing pose. effort 0..1.
export function poseRower(rig, { phase, effort, t }) {
  if (!rig.ok) return;
  const sn = Math.sin(phase) * effort; const cs = Math.cos(phase) * effort;
  for (const [side, sgn] of [['l', 1], ['r', -1]]) { turn(rig, `upperarm_${side}`, 0.62 + 0.38 * sn, sgn * 0.1, -sgn * 0.02); turn(rig, `lowerarm_${side}`, -Math.max(0, rig.elbowBend - 0.27) + 0.75 - 0.42 * sn, 0, sgn * 0.3); turn(rig, `hand_${side}`, -0.15, 0, 0); }
  const lean = 0.06 + 0.12 * sn; for (const [name, k] of [['spine_01', 0.5], ['spine_02', 0.3], ['spine_03', 0.2]]) turn(rig, name, -lean * k, 0.1 + 0.05 * cs, 0);
  turn(rig, 'head', -0.02, -0.1 + Math.sin(t * 0.23) * 0.2, 0);
}

// A two-part limb reaches for a point: upper, lower, end are bone names, target and bend (the way the elbow or knee points) in
// world space. Works from whatever pose the limb is in, so it can follow a pedal, a handlebar or an oar.
const _a = new THREE.Vector3(); const _b = new THREE.Vector3(); const _c = new THREE.Vector3(); const _d = new THREE.Vector3(); const _n = new THREE.Vector3(); const _w = new THREE.Quaternion(); const _pq = new THREE.Quaternion(); const _rq = new THREE.Quaternion();
const aimBone = (bone, from, to) => {      // turn the bone in world space so that `from` points along `to`
  _rq.setFromUnitVectors(from.normalize(), to.normalize()); bone.getWorldQuaternion(_w); bone.parent.getWorldQuaternion(_pq); bone.quaternion.copy(_pq.invert().multiply(_rq.multiply(_w))); bone.updateWorldMatrix(false, true);
};
export function reach(rig, upper, lower, end, target, bend) {
  const U = rig.bones[upper]; const L = rig.bones[lower]; const E = rig.bones[end]; U.updateWorldMatrix(true, true);
  _a.setFromMatrixPosition(U.matrixWorld); _b.setFromMatrixPosition(L.matrixWorld); _c.setFromMatrixPosition(E.matrixWorld); const l1 = _a.distanceTo(_b); const l2 = _b.distanceTo(_c);
  _d.copy(target).sub(_a); const d = THREE.MathUtils.clamp(_d.length(), Math.abs(l1 - l2) + 1e-3, (l1 + l2) * 0.998); _d.normalize();
  const along = (l1 * l1 + d * d - l2 * l2) / (2 * d); const out = Math.sqrt(Math.max(0, l1 * l1 - along * along)); _n.copy(bend).addScaledVector(_d, -bend.dot(_d)).normalize();
  const knee = _d.clone().multiplyScalar(along).addScaledVector(_n, out).add(_a); const goal = _d.clone().multiplyScalar(d).add(_a);
  aimBone(U, _b.sub(_a), knee.clone().sub(_a)); _b.setFromMatrixPosition(L.matrixWorld); _c.setFromMatrixPosition(E.matrixWorld); aimBone(L, _c.sub(_b), goal.sub(_b));
}

// On a bicycle. All points in world space: saddle (its top), pedals {l, r}, grips {l, r}; foot 0..1: the left foot is on the ground at `down`.
// w 0..1 blends from the pose the figure stands in (getting on and off).
const LIMBS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...['l', 'r'].flatMap((s) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, `thigh_${s}`, `calf_${s}`, `foot_${s}`])];
const _sq = new THREE.Quaternion(); const _fwd = new THREE.Vector3(); const _left = new THREE.Vector3(); const _up = new THREE.Vector3(); const _t = new THREE.Vector3(); const _s = new THREE.Vector3();
// rails {l, r}: which way the bar runs in each hand, towards the thumb; without them from one grip to the other
export function poseCycle(rig, { saddle, pedals, grips, hold = null, rails = null, down = null, foot = 0, w = 1, t, lean = 0.42, look = 0, bob = 0 }) {
  if (!rig.ok) return; const from = w < 1 ? LIMBS.map((n) => rig.bones[n]?.quaternion.clone()) : null; const hipsFrom = w < 1 ? rig.bones.pelvis.position.clone() : null;
  const src = rig.source; const hips = rig.bones.pelvis; const hr = rig.rest.pelvis; hips.position.copy(hr.p); const breathe = Math.sin(t * 1.9);
  turn(rig, 'pelvis', -0.22, 0, bob * 0.03);                                  // (forward turns of the trunk are negative on this rig, see poseCharacter)
  for (const [name, k] of [['spine_01', 0.4], ['spine_02', 0.3], ['spine_03', 0.3]]) turn(rig, name, -(lean - 0.22) * k + 0.008 * breathe, 0, -bob * 0.012);
  turn(rig, 'neck_01', lean * 0.5, look * 0.3, 0); turn(rig, 'head', lean * 0.38, look * 0.6, 0); turn(rig, 'clavicle_l', 0.08, 0, -0.03); turn(rig, 'clavicle_r', 0.08, 0, 0.03);
  src.updateWorldMatrix(true, true); const e = src.matrixWorld.elements; _left.set(e[0], e[1], e[2]); const size = _left.length() || 1; _left.divideScalar(size); _up.set(e[4], e[5], e[6]).normalize(); _fwd.set(e[8], e[9], e[10]).normalize();
  // the hip joint a little above the middle of the saddle
  _t.copy(saddle).addScaledVector(_up, rig.legLen * 0.1); _s.setFromMatrixPosition(hips.matrixWorld); _t.sub(_s); hips.position.add(_v.set(_t.dot(_left), _t.dot(_up), _t.dot(_fwd)).applyQuaternion(hr.qpInv).divideScalar(hr.s)); src.updateWorldMatrix(true, true);
  const ankle = rig.ankleUp ?? (rig.ankleUp = Math.max(0.05, rig.thighLen * 0.2)); const knee = _fwd.clone().addScaledVector(_up, 0.35); const elbow = _up.clone().multiplyScalar(-0.75);
  for (const [side, sgn] of [['l', 1], ['r', -1]]) {
    _t.copy(pedals[side]).addScaledVector(_up, ankle).addScaledVector(_fwd, -ankle * 0.9); if (side === 'l' && foot > 0 && down) _t.lerp(_s.copy(down).addScaledVector(_up, ankle * 0.9), foot);
    reach(rig, `thigh_${side}`, `calf_${side}`, `foot_${side}`, _t.clone(), knee.clone().addScaledVector(_left, sgn * 0.12));
    const f = rig.bones[`foot_${side}`]; f.parent.getWorldQuaternion(_pq); src.getWorldQuaternion(_w); f.quaternion.copy(_pq.invert().multiply(_w).multiply(rig.rest[`foot_${side}`].qm));      // the sole stays level
    if (hold) {      // the hand closes round the bar (grip.js): the wrist goes where that wants it, and the hand turns with the bar
      const h = hold.place(side, grips[side], rails ? _t.copy(rails[side]) : _t.copy(grips[side === 'l' ? 'r' : 'l']).sub(grips[side]), _fwd, _up); reach(rig, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, h.wrist, elbow.clone().addScaledVector(_left, sgn * 0.8).addScaledVector(_fwd, -0.3));
      const b = rig.bones[`hand_${side}`]; b.parent.getWorldQuaternion(_pq); b.quaternion.copy(_pq.invert().multiply(h.turn));
    } else reach(rig, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, _t.copy(grips[side]).addScaledVector(_fwd, -0.055).addScaledVector(_up, 0.025).clone(), elbow.clone().addScaledVector(_left, sgn * 0.8).addScaledVector(_fwd, -0.3));
  }
  if (from) { LIMBS.forEach((n, i) => { const b = rig.bones[n]; if (b) { _sq.copy(b.quaternion); b.quaternion.copy(from[i]).slerp(_sq, w); } }); hips.position.lerpVectors(hipsFrom, hips.position.clone(), w); }
  rig.fb = 0; if (rig.calm) rig.calm.t = 0;
}

// On cross-country skis, with a pole in each hand. All points in world space: skis {l, r} (where the ball of the foot stands on the
// ski), grips {l, r} (the tops of the poles). heel {l, r}: 0..1 how far the heel is off the ski. lean: into the harness of a sledge.
export function poseSki(rig, { skis, grips, heel, lean = 0.2, twist = 0, t }) {
  if (!rig.ok) return;
  const src = rig.source; const hips = rig.bones.pelvis; const hr = rig.rest.pelvis; hips.position.copy(hr.p); const breathe = Math.sin(t * 2.1);
  turn(rig, 'pelvis', -lean * 0.45, twist * 0.5, 0);
  for (const [name, k] of [['spine_01', 0.25], ['spine_02', 0.18], ['spine_03', 0.12]]) turn(rig, name, -lean * k + 0.008 * breathe, -twist * 0.45, 0);
  turn(rig, 'neck_01', lean * 0.4, 0, 0); turn(rig, 'head', lean * 0.35, Math.sin(t * 0.21) * 0.1, 0); turn(rig, 'clavicle_l', 0.05, 0, -0.03); turn(rig, 'clavicle_r', 0.05, 0, 0.03);
  src.updateWorldMatrix(true, true); const e = src.matrixWorld.elements; _left.set(e[0], e[1], e[2]).normalize(); _up.set(e[4], e[5], e[6]).normalize(); _fwd.set(e[8], e[9], e[10]).normalize();
  // the hips go down until the leg that is stretched out most can still reach its ski
  const ankle = rig.ankleUp ?? (rig.ankleUp = Math.max(0.05, rig.thighLen * 0.2)); _s.setFromMatrixPosition(hips.matrixWorld);
  const low = Math.min(...['l', 'r'].map((side) => { _t.copy(skis[side]).sub(_s); const ahead = _t.dot(_fwd); const len = rig.legLen * (rig.source.parent?.scale.y || 1) * 0.985; return _t.dot(_up) + ankle + Math.sqrt(Math.max(0.01, len * len - ahead * ahead)); }));
  hips.position.add(_v.set(0, Math.min(0, low) - 0.03, 0).applyQuaternion(hr.qpInv).divideScalar(hr.s)); src.updateWorldMatrix(true, true);
  const knee = _fwd.clone(); const elbow = _up.clone().multiplyScalar(-0.8);
  for (const [side, sgn] of [['l', 1], ['r', -1]]) {
    const up = heel?.[side] || 0; _t.copy(skis[side]).addScaledVector(_up, ankle + up * 0.07).addScaledVector(_fwd, -ankle * 0.9 + up * 0.02);
    reach(rig, `thigh_${side}`, `calf_${side}`, `foot_${side}`, _t.clone(), knee.clone().addScaledVector(_left, sgn * 0.06));
    const f = rig.bones[`foot_${side}`]; f.parent.getWorldQuaternion(_pq); src.getWorldQuaternion(_w); _w.multiply(_sq.setFromAxisAngle(_v.set(1, 0, 0), up * 0.5)); f.quaternion.copy(_pq.invert().multiply(_w).multiply(rig.rest[`foot_${side}`].qm));
    reach(rig, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, _t.copy(grips[side]).addScaledVector(_fwd, -0.03).clone(), elbow.clone().addScaledVector(_left, sgn * 0.5).addScaledVector(_fwd, -0.5));
  }
  rig.fb = 0; if (rig.calm) rig.calm.t = 0;
}

// Standing at a sculling oar (oar.js): both hands on its handle, laid over the standing pose. grips: two points in world space. The feet
// stay where they are; the hips and the back follow the handle away from the body and back.
const _grip = new THREE.Vector3(); const _feet = { l: new THREE.Vector3(), r: new THREE.Vector3() };
export function poseScull(rig, { grips, t }) {
  if (!rig.ok) return; const src = rig.source; src.updateWorldMatrix(true, true); const e = src.matrixWorld.elements; _left.set(e[0], e[1], e[2]).normalize(); _up.set(e[4], e[5], e[6]).normalize(); _fwd.set(e[8], e[9], e[10]).normalize();
  const arm = rig.armLen ?? (rig.armLen = ['upperarm_r', 'lowerarm_r', 'hand_r'].map((n) => new THREE.Vector3().setFromMatrixPosition(rig.bones[n].matrixWorld)).reduce((sum, p, i, all) => (i ? sum + p.distanceTo(all[i - 1]) : 0), 0));
  _s.setFromMatrixPosition(rig.bones.spine_03.matrixWorld); _grip.copy(grips[0]).add(grips[1]).multiplyScalar(0.5).sub(_s); const away = THREE.MathUtils.clamp(_grip.dot(_fwd) - arm * 0.62, -0.25, 0.5); const aside = THREE.MathUtils.clamp(_grip.dot(_left), -0.4, 0.4);
  for (const [side, sgn] of [['l', 1], ['r', -1]]) _feet[side].setFromMatrixPosition(rig.bones[`foot_${side}`].matrixWorld).addScaledVector(_left, sgn * arm * 0.13).addScaledVector(_fwd, sgn * arm * 0.2);      // one foot before the other
  const hips = rig.bones.pelvis; const hr = rig.rest.pelvis; const k = Math.abs(away); hips.position.add(_v.set(aside * 0.15, -0.055 - 0.1 * k, away * 0.36).applyQuaternion(hr.qpInv).divideScalar(hr.s));      // the weight goes from one foot to the other
  const lean = 0.07 + 0.62 * away; for (const [name, w] of [['spine_01', 0.45], ['spine_02', 0.3], ['spine_03', 0.25]]) turn(rig, name, -lean * w, aside * 0.5 * w, 0);      // (forward is negative on this rig)
  turn(rig, 'neck_01', lean * 0.4, 0, 0); turn(rig, 'head', lean * 0.3, 0.15 * Math.sin(t * 0.23), 0); for (const [side, sgn] of [['l', -1], ['r', 1]]) turn(rig, `clavicle_${side}`, 0.12 * Math.max(0, away) * 2, 0, sgn * 0.03);
  src.updateWorldMatrix(true, true); const knee = _fwd.clone(); const elbow = _up.clone().multiplyScalar(-1);
  const [L, R] = grips[0].dot(_left) > grips[1].dot(_left) ? grips : [grips[1], grips[0]];
  for (const [side, sgn, grip] of [['l', 1, L], ['r', -1, R]]) {
    reach(rig, `thigh_${side}`, `calf_${side}`, `foot_${side}`, _feet[side].clone(), knee.clone().addScaledVector(_left, sgn * 0.15)); const f = rig.bones[`foot_${side}`]; f.parent.getWorldQuaternion(_pq); src.getWorldQuaternion(_w); f.quaternion.copy(_pq.invert().multiply(_w).multiply(rig.rest[`foot_${side}`].qm));
    reach(rig, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, _t.copy(grip).addScaledVector(_fwd, -0.065).addScaledVector(_up, 0.04).addScaledVector(_left, sgn * 0.01).clone(), elbow.clone().addScaledVector(_left, sgn * 0.75).addScaledVector(_fwd, -0.25));
    // the palm lies on the handle: the hand turns at the wrist from the line of the forearm towards the grip
    const hand = rig.bones[`hand_${side}`]; turn(rig, `hand_${side}`, 0, 0, 0); hand.updateWorldMatrix(true, false); const wrist = new THREE.Vector3().setFromMatrixPosition(hand.matrixWorld); const from = wrist.clone().sub(_a.setFromMatrixPosition(rig.bones[`lowerarm_${side}`].matrixWorld)); aimBone(hand, from, _c.copy(grip).sub(wrist).normalize().addScaledVector(_up, -0.15).clone());
  }
}

// Taking a picture: both hands hold a phone or a small camera in front of the face, laid over whatever pose the figure is in. w 0..1: how
// far it is raised. Returns the middle between the hands (world space, reused), where the thing they hold belongs.
const ARMS = ['l', 'r'].flatMap((s) => [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`]); const _m = new THREE.Vector3();
export function poseShoot(rig, { w = 1, up = -0.08, ahead = 0.34 }) {
  if (!rig.ok || !rig.bones.head) return null;
  const from = ARMS.map((n) => rig.bones[n].quaternion.clone()); const src = rig.source; src.updateWorldMatrix(true, true);
  const e = src.matrixWorld.elements; _left.set(e[0], e[1], e[2]).normalize(); _up.set(e[4], e[5], e[6]).normalize(); _fwd.set(e[8], e[9], e[10]).normalize();
  _m.setFromMatrixPosition(rig.bones.head.matrixWorld).addScaledVector(_up, 0.1 + up).addScaledVector(_fwd, ahead);
  for (const [side, sgn] of [['l', 1], ['r', -1]]) reach(rig, `upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`, _t.copy(_m).addScaledVector(_left, sgn * 0.085).addScaledVector(_up, -0.07).addScaledVector(_fwd, -0.05).clone(), _up.clone().multiplyScalar(-1).addScaledVector(_left, sgn * 0.45));
  ARMS.forEach((n, i) => { const b = rig.bones[n]; _sq.copy(b.quaternion); b.quaternion.copy(from[i]).slerp(_sq, w); }); src.updateWorldMatrix(true, true);
  return _m.setFromMatrixPosition(rig.bones.hand_l.matrixWorld).add(_s.setFromMatrixPosition(rig.bones.hand_r.matrixWorld)).multiplyScalar(0.5).addScaledVector(_up, 0.075).addScaledVector(_fwd, 0.05);
}
