// A photographed sky that also lights the land: what one sees overhead, the ambient light on every surface and the haze in
// front of far hills all come from the same pictures (public/sky, made by tools/sky/make_sky.py). Shared by all landmarks.
//
// A landmark switches it on in its own settings; without `photo` it keeps the computed sky:
//   look.photo = {
//     skies: [                       // from the highest sun to the lowest; the height of the game's sun picks and mixes two neighbours
//       { name: 'syferfontein-18' }, // at: the height of the game's sun (degrees) this picture stands for; default: as photographed
//       { name: 'my-sky', sun: [222.9, 17.5] },      // a picture of the game's own: where the sun stands in it, [degrees from north by east, degrees high] (sky-sun.js)
//       { name: 'syferfontein-6', gain: 1, tint: '#FFFFFF', top: '#FFFFFF' },   // gain, tint: brightness and colour; top: colour overhead (deeper blue: '#7F92B0'),
//                                  // topGain: brightness overhead alone (1; 4 = four times: a picture that is nearly black up there, or one held down by `seen`);
//                                  // for the eye only; topLight 0..1: how much of it also colours the light in the shade (default 0: as photographed)
//                                  // seen: how bright the sky itself looks (0.2 = much dimmer); light and haze stay as they are
//       { night: true, at: -9 },   // the last one: a clear night, computed, not photographed (nothing to download). at: dark from this height of the sun on.
//                                  // zenith, low: colours overhead and near the roofs (deep blue, about twice as bright below); glow: the lamps of a town on the
//                                  // lowest air, glowShare 0..1; stars: how many (24; a town with lamps shows a handful). gain, tint, seen as above
//                                  // light: how much more it gives to the land than it shows (5): eyes and cameras open up in the dark. Only for `night`
//     ],
//     ambient: 1,                    // strength of the light the sky gives
//     ground: '#B98058',             // colour of the land: its light comes back from below
//     haze: { density: 0.00058, gain: 1, tint: '#FFFFFF' },       // colour: the sky just above the horizon, in the same direction
//     disc: 1,                       // size of the sun, 1 = as in nature; 0 = none (covered sky)
//     halo: 1,                       // ice crystals in the air: the 22 degree ring, two mock suns and the bright bands round the sun.
//                                    // Strength; leave it out where there is never any. While playing: setHalo(strength)
//   }
// Try pictures without changing a file: ?sky=syferfontein-18,syferfontein-6 (or ?sky=off).
import * as THREE from 'three/webgpu';
import { Fn, abs, acos, atan, asin, clamp, color, densityFogFactor, dot, exp, float, fog, fract, max, mix, normalize, normalWorld, cameraPosition, pmremTexture, positionWorld, renderGroup, screenCoordinate, sin, smoothstep, sqrt, texture, uniform, uniformArray, vec2, vec3 } from 'three/tsl';
import SUNS from './skies.json';
import { sunOf } from './sky-sun.js';

const BASE = import.meta.env.BASE_URL;
const RAD = Math.PI / 180; const TAU = Math.PI * 2;
const RING = 32;                                            // haze colours round the horizon
const EW = 128; const EH = 64;                              // the ambient light's picture
const TOP = [5 * Math.PI / 180, 60 * Math.PI / 180];          // between these heights the colour goes over to `top`
const LOW = [2, 10];                                       // rows of the small copy the haze is taken from: 0.7 to 3.5 degrees above the horizon
const decode = (v) => { const c = v / 255; const e = Math.min(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4, 0.95); return e / (1 - e); };
const DECODE = Float32Array.from({ length: 256 }, (_, v) => decode(v));
const half = THREE.DataUtils.toHalfFloat; const WHITE = new THREE.Color(1, 1, 1);

// Light from all sides in nine colours (spherical harmonics, up to the second order): exact enough for anything that does not
// shine, and it reads no picture. A material may read 16 pictures at most, and rock with its scans and shadows already does.
const BASIS = [() => 1, (x, y) => y, (x) => x, (x, y, z) => z, (x, y, z) => x * z, (x, y) => x * y, (x, y, z) => y * z, (x, y, z) => x * x - z * z, (x, y) => 3 * y * y - 1];
const NORM = [1 / (4 * Math.PI), ...Array(3).fill(3 / (4 * Math.PI)), ...Array(3).fill(15 / (4 * Math.PI)), 15 / (16 * Math.PI), 5 / (16 * Math.PI)];      // of the basis squared
const SPREAD = [1, ...Array(3).fill(2 / 3), ...Array(5).fill(1 / 4)];                                   // a matt surface gathers light from half of all sides
function toHarmonics(rgb) {
  const out = Array.from({ length: 9 }, () => [0, 0, 0]);
  for (let y = 0; y < EH; y++) {
    const el = ((y + .5) / EH - .5) * Math.PI; const w = Math.cos(el) * (Math.PI / EH) * (TAU / EW);
    for (let x = 0; x < EW; x++) {
      const b = ((x + .5) / EW - .25) * TAU; const d = [Math.sin(b) * Math.cos(el), Math.sin(el), -Math.cos(b) * Math.cos(el)];
      for (let i = 0; i < 9; i++) { const f = BASIS[i](...d) * NORM[i] * SPREAD[i] * w; for (let c = 0; c < 3; c++) out[i][c] += rgb[(y * EW + x) * 3 + c] * f; }
    }
  }
  return out;
}
// Halos: light bent by small ice crystals. Where they stand follows from the crystal alone (index of ice 1.31, faces at 60 and
// 90 degrees) and the height of the sun h, so nothing here is drawn by eye:
// the mock suns' distance along the horizon, and the height of the arc round the zenith (none above h = 32 degrees)
const ICE = 1.31;
export const mockSun = (h) => { const s = Math.sin(h) ** 2; return 2 * Math.asin(Math.min(1, Math.sqrt((ICE * ICE - s) / (1 - s)) / 2)) - Math.PI / 3; };
export const zenithArc = (h) => { const s = ICE * ICE - Math.cos(h) ** 2; return s <= 1 ? Math.asin(Math.sqrt(s)) : 9; };
// d: where one looks; el, side: its height and its distance from the sun along the horizon (radians). Returns the light to add,
// 1 = as bright as the sky on average. Red bends least, so it lies on the side of the sun
const haloLight = (S, d, el, side) => {
  const deg = 180 / Math.PI; const wide = side.mul(max(sqrt(max(float(1).sub(d.y.mul(d.y)), 0)), .05)).mul(deg).toVar();
  const band = (x, soft, tail) => smoothstep(-soft, soft, x).mul(exp(max(x, 0).div(-tail)));
  const y = el.sub(S.el).mul(deg).toVar(); const away = acos(clamp(dot(d, S.sun), -1, 1)).mul(deg).toVar();
  const ring = band(vec3(away).sub(vec3(21.7, 22.05, 22.5)), .45, 2.4).mul(.85);
  const x = vec3(side.sub(S.mock).mul(deg)).sub(vec3(-.35, 0, .5)).toVar();
  const dogs = band(x, .5, 1.3).add(band(x, .5, 7).mul(.16)).mul(exp(y.mul(y).mul(-.7))).mul(4.4);
  const level = exp(y.mul(y).mul(-5)).mul(smoothstep(6, 30, wide)).mul(mix(.28, .08, smoothstep(.5, 2.6, side)));
  const wing = vec3(y.sub(22).sub(wide.mul(wide).mul(.004))).sub(vec3(-.3, .05, .5));
  const tangent = band(wing, .4, 1.5).mul(exp(wide.mul(wide).mul(-.012))).mul(1.15);
  const over = vec3(el.sub(S.zenith).mul(deg)).sub(vec3(-.55, 0, .55)); const arc = exp(over.mul(over).mul(-1.6)).mul(exp(side.mul(side).mul(-1.9))).mul(.55);
  return ring.add(dogs).add(level).add(tangent).add(arc).mul(smoothstep(-.01, .02, el));
};
class SkyLightNode extends THREE.Node {
  static get type() { return 'SkyLightNode'; }
  constructor(coef, turn, gain) { super('vec3'); Object.assign(this, { coef, turn, gain }); }
  setup(builder) {
    const v = vec3(builder.context.getUV ? builder.context.getUV(this, builder) : normalWorld).toVar(); const { coef, turn } = this;
    const x = v.x.mul(turn.x).add(v.z.mul(turn.y)).toVar(); const z = v.z.mul(turn.x).sub(v.x.mul(turn.y)).toVar(); const y = v.y;            // seen from the sun's side
    const terms = [float(1), y, x, z, x.mul(z), x.mul(y), y.mul(z), x.mul(x).sub(z.mul(z)), y.mul(y).mul(3).sub(1)];
    return max(terms.reduce((sum, t, i) => { const part = coef.element(i).rgb.mul(t); return sum ? sum.add(part) : part; }, null), vec3(0)).mul(this.gain);
  }
}
// the same light as a picture, for the few things that mirror the sky (water, wet rock, metal, glazed tiles)
function lightTexture() {
  const t = new THREE.DataTexture(new Uint16Array(EW * EH * 4).fill(half(1)), EW, EH, THREE.RGBAFormat, THREE.HalfFloatType);
  t.colorSpace = THREE.LinearSRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}

// A clear night: deep blue overhead, paler towards the roofs, and there a breath of the town's lamps. The same all round, so no
// picture is needed; kept in half floats, because eight bits would show as steps in the dark.
export function nightColour(el, { zenith = '#19253F', low = '#34435F', glow = '#FFB27A', glowShare = .16 } = {}, out = [0, 0, 0]) {
  const [z, l, g] = [zenith, low, glow].map((c) => new THREE.Color(c)); const t = Math.max(0, 1 - el / (Math.PI / 2)) ** 2.6; const near = glowShare * Math.exp(-el / .16); const bright = l.r * .2126 + l.g * .7152 + l.b * .0722;
  ['r', 'g', 'b'].forEach((c, i) => { out[i] = z[c] + (l[c] - z[c]) * t + g[c] * bright * 2.2 * near; }); return out;
}
// the last light is some twenty times as bright as the night, so half of each would still look like day: it goes by equal steps for the eye
export const nightfall = (go) => 1 - (Math.exp(-3.2 * go) - Math.exp(-3.2)) / (1 - Math.exp(-3.2));
function nightPicture(def) {
  const W = 4; const H = 256; const px = new Uint16Array(W * H * 4); const rows = [];
  for (let y = 0; y < H; y++) { const c = nightColour((y + .5) / H * Math.PI / 2, def); rows.push(c); for (let x = 0; x < W; x++) { for (let i = 0; i < 3; i++) px[(y * W + x) * 4 + i] = half(c[i] / (1 + c[i])); px[(y * W + x) * 4 + 3] = half(1); } }
  const view = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.HalfFloatType); view.colorSpace = THREE.LinearSRGBColorSpace;
  view.minFilter = view.magFilter = THREE.LinearFilter; view.wrapS = THREE.RepeatWrapping; view.needsUpdate = true;
  return { view, at: (x, y, c) => rows[y][c], sun: [0, .02 / RAD] };
}
// a few stars, brighter ones fewer, none near the roofs; always the same ones
function starField(n, share) {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const m = new THREE.NodeMaterial(); m.transparent = true; m.depthWrite = false; m.fog = false; m.lights = false; m.blending = THREE.AdditiveBlending;
  const stars = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 6), m, n); const o = new THREE.Object3D(); const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const y = .3 + .68 * rnd(); const b = rnd() * TAU; const w = Math.sqrt(1 - y * y); const big = rnd() ** 3;
    o.position.set(Math.sin(b) * w, y, -Math.cos(b) * w).multiplyScalar(8800); o.lookAt(0, 0, 0); o.scale.setScalar(8 + 6 * big); o.updateMatrix(); stars.setMatrixAt(i, o.matrix);
    const warm = rnd(); stars.setColorAt(i, c.setRGB(.8 + .2 * warm, .9, 1.1 - .3 * warm).multiplyScalar(.25 + .9 * big));
  }
  m.colorNode = vec3(share); stars.renderOrder = -9; stars.frustumCulled = false; stars.visible = false; return stars;
}

// one picture: the sky itself, the ring of haze colours, and the light it gives from every side (with the land below)
async function photograph(def, tier) {
  const { name } = def; const sun = sunOf(def, SUNS);
  const img = await createImageBitmap(await (await fetch(`${BASE}sky/${name}-${tier}.webp`)).blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' });
  const view = new THREE.Texture(img); view.flipY = false; view.colorSpace = THREE.SRGBColorSpace; view.generateMipmaps = false;
  view.minFilter = view.magFilter = THREE.LinearFilter; view.wrapS = THREE.RepeatWrapping; view.needsUpdate = true;
  const cv = new OffscreenCanvas(EW * 2, 256); const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, EW * 2, 256);
  const px = g.getImageData(0, 0, EW * 2, 256).data;        // row 0 = horizon, last row = straight up
  return { view, at: (x, y, c) => DECODE[px[(y * EW * 2 + x) * 4 + c]], sun };
}
async function loadSky(def, { tier, ground }) {
  const { view, at, sun } = def.night ? nightPicture(def) : await photograph(def, tier);
  const tint = new THREE.Color(def.tint ?? '#FFFFFF').multiplyScalar(def.gain ?? 1); const tc = [tint.r, tint.g, tint.b];
  const top = new THREE.Color(def.top ?? '#FFFFFF').multiplyScalar(def.topGain ?? 1); const topc = [top.r, top.g, top.b].map((v) => 1 + (v - 1) * (def.topLight ?? 0));      // what reaches the land

  // haze: the lowest degrees of the sky, smoothed along the horizon so that a bright spot does not draw a beam on the land
  const raw = new Float32Array(RING * 3); const n = EW * 2 / RING;
  for (let i = 0; i < RING; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let x = 0; x < n; x++) for (let y = LOW[0]; y < LOW[1]; y++) s += at(i * n + x, y, c); raw[i * 3 + c] = s / (n * (LOW[1] - LOW[0])) * tc[c]; }
  const ring = new Float32Array(RING * 3);
  for (let i = 0; i < RING; i++) for (let c = 0; c < 3; c++) ring[i * 3 + c] = [[-2, .1], [-1, .22], [0, .36], [1, .22], [2, .1]].reduce((s, [d, w]) => s + raw[((i + d + RING) % RING) * 3 + c] * w, 0);

  // light: the picture turned so that its sun stands at -z (the scene turns it to where the game's sun is), land in the lower half
  const [sunAz, sunEl] = sun; const mean = [0, 0, 0]; let weight = 0; let light = null;
  const up = new Float32Array(EW * EH / 2 * 3);
  for (let y = 0; y < EH / 2; y++) {
    const el = (y + .5) / (EH / 2) * Math.PI / 2; const w = Math.sin(el) * Math.cos(el); const high = THREE.MathUtils.smoothstep(el, ...TOP); const rows = 256 / (EH / 2);
    for (let x = 0; x < EW; x++) {
      for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < rows; j++) s += at(x * 2, y * rows + j, c) + at(x * 2 + 1, y * rows + j, c); const v = s / rows / 2 * tc[c] * (1 + (topc[c] - 1) * high); up[(y * EW + x) * 3 + c] = v; mean[c] += v * w; }
      weight += w;
    }
  }
  for (let c = 0; c < 3; c++) mean[c] /= weight;
  if (def.night) {                                         // more light than one sees, and less blue: all the small lamps of the place have a part in it
    const f = def.light ?? 5; const soft = (v, i) => { const l = v[i] * .2126 + v[i + 1] * .7152 + v[i + 2] * .0722; [.86, .98, 1.28].forEach((k, c) => { v[i + c] = (v[i + c] * .35 + l * k * .65) * f; }); };
    soft(mean, 0); for (let i = 0; i < up.length; i += 3) soft(up, i);
  }
  {
    const all = light = new Float32Array(EW * EH * 3); const land = [ground.r, ground.g, ground.b];
    for (let y = 0; y < EH; y++) for (let x = 0; x < EW; x++) for (let c = 0; c < 3; c++) {
      // three.js reads u = atan2(z, x) / 2pi + 0.5: compass bearing b (from -z, clockwise) lies at u = b / 2pi + 0.25
      const b = ((x + .5) / EW - .25) * TAU + sunAz * RAD; const sx = Math.floor(((b / TAU) % 1 + 1) % 1 * EW) % EW;
      const v = y < EH / 2 ? mean[c] * land[c] : up[((y - EH / 2) * EW + sx) * 3 + c];
      all[(y * EW + x) * 3 + c] = v;
    }
  }
  return { ...def, at: def.at ?? sunEl, sunAz, sunEl, view, ring, light, sh: toHarmonics(light), mean };
}

// the settings of a landmark, or what the address bar asks for
export function photoOf(look, search = location.search) {
  const want = new URLSearchParams(search).get('sky'); if (!want) return look.photo || null; if (want === 'off') return null;
  const skies = want.split(',').filter((n) => SUNS[n]).map((name) => ({ name }));
  return skies.length ? { haze: { density: look.fog?.density }, ground: look.hemi?.ground, ...look.photo, skies } : look.photo || null;
}

// Loads what is needed at the start. attach() then puts it into the scene; hazeAt(direction) can be used by materials before that.
export async function loadRealSky({ photo, quality, sunDir }) {
  const u = (v) => uniform(v).setGroup(renderGroup);
  const S = { k: u(0), azA: u(0), azB: u(0), elA: u(0), elB: u(0), el: u(0), az: u(0), sun: u(sunDir.clone()), mean: u(new THREE.Color(1, 1, 1)), disc: u(photo.disc ?? 1), discColor: u(new THREE.Color(1, 1, 1)), tintA: u(new THREE.Color(1, 1, 1)), tintB: u(new THREE.Color(1, 1, 1)), topA: u(new THREE.Color(1, 1, 1)), topB: u(new THREE.Color(1, 1, 1)),
    ambient: u(1), haze: u(new THREE.Color(photo.haze?.tint ?? '#FFFFFF').multiplyScalar(photo.haze?.gain ?? 1)), density: u(photo.haze?.density ?? .0005), mist: u(new THREE.Color(1, 1, 1)), mistShare: u(0), night: u(0),
    veil: u(0), veilColor: u(new THREE.Color(1, 1, 1)), halo: u(photo.halo ?? 0), haloColor: u(new THREE.Color(1, 1, 1)), mock: u(.4), zenith: u(9) };
  const veil = { share: 0, tint: new THREE.Color('#E8ECEF'), gain: 2.2 };
  const ground = new THREE.Color(photo.ground ?? '#8A8A80'); const env = !quality.low;
  const dull = new THREE.Color(photo.groundVeiled ?? ground);      // the land with no sun on it, where `ground` holds the sun's light too
  const opts = { tier: quality.tier, ground };
  const defs = photo.skies.map((d) => ({ ...d, name: d.night ? 'night' : d.name, at: d.at ?? (d.night ? -9 : sunOf(d, SUNS)[1]) })).sort((a, b) => b.at - a.at); const skies = defs.map(() => null);
  const height = () => Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)) / RAD;
  const need = () => { const h = height(); let i = 0; while (i < defs.length - 1 && h <= defs[i + 1].at) i++; return i; };      // the picture at or above the sun's height
  const load = async (i) => { if (i < defs.length && !skies[i]) skies[i] = await loadSky(defs[i], opts); };
  const first = need(); await Promise.all([load(first), height() < defs[first].at ? load(first + 1) : null]);

  const blank = skies[first]; const viewA = texture(blank.view); const viewB = texture(blank.view);
  viewA.mergeable = viewB.mergeable = false;                // both begin with the same picture; three.js would make one of them for good, and no two skies would ever mix
  // the haze colours round the compass, north first, clockwise; mixed and turned here, so that materials only read numbers
  const ring = uniformArray(Array.from({ length: RING }, () => new THREE.Vector4()), 'vec4').setGroup(renderGroup);
  const bearing = (d) => atan(d.x, d.z.negate());           // compass bearing in radians: 0 north (-z), clockwise
  const at = (b, az) => b.sub(S.az).add(az).div(TAU);
  const hazeAt = Fn(([d]) => {
    const x = bearing(d).div(TAU).add(1).mul(RING).toVar(); const i = x.floor(); const n = i.toInt();
    return mix(mix(mix(ring.element(n.mod(RING)).rgb, ring.element(n.add(1).mod(RING)).rgb, x.sub(i)).mul(S.haze), vec3(S.mist), S.mistShare), vec3(S.veilColor), S.veil);
  });

  const coef = uniformArray(Array.from({ length: 9 }, () => new THREE.Vector4()), 'vec4').setGroup(renderGroup); const turn = u(new THREE.Vector2(1, 0));
  let hemi = null; let sun = null; let mirror = null; let light = null; let hemi0 = 1; let dome = null; let stars = null; let root = null; let pair = ''; let mixed = -1; let veiled = 0; let turned = null;
  const attach = (scene, lights) => {
    ({ sun, hemi } = lights); hemi0 = hemi.intensity || 1;
    // ---- what one sees overhead
    const m = new THREE.NodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.fog = false; m.lights = false;      // no light and no contact shade on the sky
    const overhead = (d, plain = false) => {
      const b = bearing(d).toVar(); const el = asin(clamp(d.y, -1, 1)).toVar();
      const e = max(el, 0).toVar(); const side = abs(b.sub(S.az).add(Math.PI * 3).mod(TAU).sub(Math.PI)).toVar();
      // near the sun the picture is pulled up or down a little, so that its glow stays round the game's own sun
      const g = max(S.el, .02); const pull = mix(clamp(e.div(g), 0, 1), smoothstep(0, 1, float(1).sub(clamp(e.sub(g).div(.9), 0, 1))), smoothstep(0, .001, e.sub(g))).mul(float(1).sub(smoothstep(.2, 1.7, side)));
      const high = smoothstep(...TOP, e).toVar(); const look = (map, az, elSun, tint, top) => { const v = clamp(e.add(clamp(elSun.sub(g), -.14, .14).mul(pull)).div(Math.PI / 2), .001, .9995); const c = map.sample(vec2(at(b, az), v)).rgb.min(.95); return c.div(float(1).sub(c)).mul(tint).mul(mix(vec3(1), vec3(top), high)); };
      const sky = mix(look(viewA, S.azA, S.elA, S.tintA, S.topA), look(viewB, S.azB, S.elB, S.tintB, S.topB), S.k).toVar();
      // the lowest degrees run into the haze on the land, so far hills and sky meet without an edge
      const low = hazeAt(d).toVar(); sky.assign(mix(low, sky, smoothstep(0, 7 * RAD, el)));
      sky.assign(mix(sky, vec3(S.mist), S.mistShare.mul(exp(e.mul(-5)))));
      if (photo.halo !== undefined && !plain) {
        // a little darker inside the ring, as in nature
        const c = dot(d, S.sun); sky.mulAssign(float(1).sub(smoothstep(.9272, .9455, c).mul(float(1).sub(smoothstep(.97, .998, c))).mul(S.halo.mul(.1))));
        sky.addAssign(haloLight(S, d, el, side).mul(vec3(S.haloColor)).mul(S.halo));
      }
      sky.assign(mix(sky, vec3(S.veilColor), S.veil)); return sky;
    };
    api.skyAt = Fn(([d]) => overhead(d.toVar(), true));      // the sky's colour in a direction, without the sun: what a sea mirrors (sea.js)
    m.colorNode = Fn(() => {
      const d = normalize(positionWorld.sub(cameraPosition)).toVar(); const sky = overhead(d).toVar();
      // the sun itself, a disc of half a degree
      const off = sqrt(max(float(2).sub(dot(d, S.sun).mul(2)), 0)); const r = S.disc.mul(.0047);
      // behind blown snow or cloud: no disc any more, only a paler place without an edge
      sky.addAssign(vec3(S.veilColor).mul(exp(off.mul(off).mul(-60)).mul(.55).add(exp(off.mul(off).mul(-700)).mul(.6))).mul(S.veil.mul(float(1).sub(S.veil.mul(.6)))));
      // a grain finer than one step of the screen, so that the dark blue shows no bands
      if (defs.some((x) => x.night)) sky.mulAssign(fract(sin(dot(screenCoordinate.xy, vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5).mul(S.night.mul(.07)).add(1));
      return sky.add(vec3(S.discColor).mul(float(1).sub(smoothstep(r.mul(.85), r.mul(1.15), off))).mul(S.disc.greaterThan(0).select(14, 0)).mul(float(1).sub(smoothstep(0, .6, S.veil))));
    })();
    dome = new THREE.Mesh(new THREE.SphereGeometry(9000, 48, 24), m); dome.renderOrder = -10; dome.frustumCulled = false; dome.isPhotoSky = true; scene.add(dome);
    const dark = defs.find((d) => d.night); if (dark && dark.stars !== 0) { stars = starField(dark.stars ?? 24, S.night.mul(S.night).mul(float(1).sub(S.veil))); dome.add(stars); }

    // ---- the haze on the land
    scene.fogNode = fog(hazeAt(normalize(positionWorld.sub(cameraPosition))), densityFogFactor(S.density));

    // ---- the light from the sky. The old hemisphere light is out, but stays as the handle others turn (sunset, going indoors):
    // its strength, compared with the start, scales the sky's light
    scene.environmentNode = new SkyLightNode(coef, turn, S.ambient); hemi.visible = false;
    scene.userData.realSky = api; root = scene; update();
  };

  const update = () => {
    if (!root) return;
    const h = height(); let i = need(); while (i > 0 && !skies[i]) i--; if (!skies[i]) i = first;
    const a = skies[i]; const b = skies[i + 1] || a; const go = b === a ? 0 : THREE.MathUtils.clamp((a.at - h) / Math.max(a.at - b.at, .01), 0, 1); const k = b.night && !a.night ? nightfall(go) : go;
    if (pair !== a.name + b.name) {
      pair = a.name + b.name; viewA.value = a.view; viewB.value = b.view; mixed = -1;
      S.azA.value = a.sunAz * RAD; S.azB.value = b.sunAz * RAD; S.elA.value = a.sunEl * RAD; S.elB.value = b.sunEl * RAD;
      for (const [s, t, o] of [[a, S.tintA, S.topA], [b, S.tintB, S.topB]]) { t.value.set(s.tint ?? '#FFFFFF').multiplyScalar((s.gain ?? 1) * (s.seen ?? 1)); o.value.set(s.top ?? '#FFFFFF').multiplyScalar(s.topGain ?? 1); }
    }
    S.k.value = k; S.night.value = a.night ? 1 : b.night ? go : 0; if (stars) stars.visible = S.night.value > .02; S.el.value = h * RAD; S.az.value = Math.atan2(sunDir.x, -sunDir.z); S.sun.value.copy(sunDir); S.discColor.value.copy(sun.color);
    root.environmentRotation.y = -S.az.value; turn.value.set(Math.cos(S.az.value), Math.sin(S.az.value));
    // the even grey-white of blown snow or thick cloud: as bright all over as the sky is on average, times gain; its light comes from all of the sky alike
    const q = veil.share; const grey = [0, 1, 2].reduce((s, c) => s + (a.mean[c] * (1 - k) + b.mean[c] * k) * [.2126, .7152, .0722][c], 0);
    const flat = [veil.tint.r, veil.tint.g, veil.tint.b].map((c) => c * grey * veil.gain); const land = [dull.r, dull.g, dull.b]; const o = 1 - q;
    S.veil.value = q; S.veilColor.value.setRGB(...flat); S.haloColor.value.copy(sun.color).lerp(WHITE, .6).multiplyScalar(grey); S.mock.value = mockSun(h * RAD); S.zenith.value = zenithArc(h * RAD);
    if (mixed < 0 || Math.abs(k - mixed) > .04 || ((k === 0 || k === 1) && k !== mixed) || Math.abs(q - veiled) > .04 || ((q === 0 || q === 1) && q !== veiled)) {
      mixed = k; veiled = q; turned = null;
      const even = (i, c) => (i === 0 ? flat[c] * (1 + land[c]) / 2 : i === 1 ? flat[c] * (1 - land[c]) / 2 : 0);
      coef.array.forEach((v, i) => v.set(...[0, 1, 2].map((c) => (a.sh[i][c] * (1 - k) + b.sh[i][c] * k) * o + even(i, c) * q), 1));
      if (light) { const px = light.image.data; const low = px.length / 2; for (let i = 0, j = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++, j++) px[i + c] = half((a.light[j] * (1 - k) + b.light[j] * k) * o + flat[c] * (i < low ? land[c] : 1) * q); light.needsUpdate = true; light.needsPMREMUpdate = true; }
    }
    if (turned === null || Math.abs(turned - S.az.value) > .002) {
      turned = S.az.value;
      const of = (s, i, c) => { const x = ((i / RING + (s.sunAz * RAD - turned) / TAU) % 1 + 1) % 1 * RING - .5; const n = Math.floor(x); const f = x - n; return s.ring[((n + RING) % RING) * 3 + c] * (1 - f) + s.ring[((n + 1) % RING) * 3 + c] * f; };
      ring.array.forEach((v, i) => v.set(...[0, 1, 2].map((c) => of(a, i, c) * (1 - k) + of(b, i, c) * k), 1));
    }
    const share = hemi.intensity / hemi0 * (photo.ambient ?? 1); S.ambient.value = share; S.mean.value.setRGB(...[0, 1, 2].map((c) => ((a.mean[c] * (1 - k) + b.mean[c] * k) * o + flat[c] * q) * share * Math.PI));
  };
  const api = {
    attach, update, hazeAt, photo, S, get mesh() { return dome; },
    // the pictures for later in the day come once the game is running
    later: () => defs.reduce((p, _, i) => p.then(() => load(i)), Promise.resolve()).then(update).catch((e) => console.warn('sky', e)),
    // a mist of its own colour: share 0..1 of it over the colours of the sky
    setMist: (c, density, share = 1) => { S.mist.value.set(c); S.mistShare.value = share; if (density !== undefined) S.density.value = density; },
    // an even grey-white in place of the picture, 0..1; { tint, gain }: its colour and brightness (1 = the picture's average). game.js dims the sun with it
    setVeil: (share, { tint, gain } = {}) => { veil.share = THREE.MathUtils.clamp(share, 0, 1); if (tint) veil.tint.set(tint); if (gain) veil.gain = gain; },
    setHalo: (v) => { S.halo.value = v; },
    // for a material that mirrors the sky: m.envNode = sky.mirror() (one more picture in its shader; null on older phones)
    mirror: () => { if (!env) return null; if (!mirror) { light = lightTexture(); mirror = pmremTexture(light).mul(S.ambient); mixed = -1; update(); } return mirror; },
    ready: () => skies.filter(Boolean).map((s) => s.name),
  };
  return api;
}
