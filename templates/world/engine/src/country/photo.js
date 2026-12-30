// Photographed ground: the fine light and dark of grass, broken stone and rock faces, laid over the colours of look.js. Only a long road that says `photo: true` loads it (long/place.js).
//   const photos = await loadPhotos({ low });   createMaterials(quality, { …, photos })
// The file (public/ground, made by tools/ground/make_ground.mjs) is grey, five pictures one under the other: grass, gravel, stone, a rock face, cracks. A picture of the first three covers 2 metres,
// so there are 512 points to a metre close by, 256 on a weak device. 0.5 is the middle: far off, where a picture shrinks to its average, only the game's own colour is left.
import * as THREE from 'three/webgpu';
import { abs, clamp, dFdx, dFdy, float, floor, fract, length, mix, normalWorldGeometry, positionWorld, pow, sin, smoothstep, texture, vec2 } from 'three/tsl';
import { triWeights } from '../materials.js';

export const NEAR = 2;      // metres a picture of grass, gravel or stone covers
const FACE = 7;             // and one of a rock face

const sheet = (data, size, format) => { const t = new THREE.DataTexture(data, size, size, format); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
/** Two sheets out of the five grey pictures: { near: grass, gravel, stone, cracks; face }. grey: one byte a point, size × size × 5 */
export function sheetsOf(grey, size) {
  const n = size * size; const near = new Uint8Array(n * 4); const face = new Uint8Array(n);
  for (let i = 0; i < n; i++) { near[i * 4] = grey[i]; near[i * 4 + 1] = grey[n + i]; near[i * 4 + 2] = grey[2 * n + i]; near[i * 4 + 3] = grey[4 * n + i]; face[i] = grey[3 * n + i]; }
  return { near: sheet(near, size, THREE.RGBAFormat), face: sheet(face, size, THREE.RedFormat) };
}
export async function loadPhotos({ low = false, base = import.meta.env.BASE_URL } = {}) {
  const r = await fetch(`${base}ground/ground${low ? '-low' : ''}.webp`); if (!r.ok) throw new Error(`ground: ${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); const { width: w, height: h } = b;
  const c = document.createElement('canvas'); c.width = w; c.height = w; const g = c.getContext('2d', { willReadFrequently: true }); const grey = new Uint8Array(w * h);
  for (let k = 0; k < h / w; k++) { g.drawImage(b, 0, -k * w); const d = g.getImageData(0, 0, w, w).data; const o = k * w * w; for (let i = 0; i < w * w; i++) grey[o + i] = d[i * 4]; await new Promise((ok) => setTimeout(ok)); }
  b.close(); return sheetsOf(grey, w);
}

const drawn = new WeakSet();
/** Photographs that were loaded and then not given to the materials change nothing in the picture: say so, it is easily forgotten in a place that writes its own materials() */
export function unused(photos) {
  if (!photos || drawn.has(photos)) return null;
  return 'photo: true loaded the ground photographs, but the materials did not take them, so the ground looks as before. In place.js: materials: ({ quality, extra }) => createMaterials(quality, { …, photos: extra?.photos })';
}
const strong = (v, by) => clamp(v.sub(0.5).mul(by).add(1), 0.35, 1.8);
/** The grain of stone on a thing that is seen from all sides */
export const grainOf = (photos) => { const w = triWeights(); const p = positionWorld.mul(1 / NEAR); return strong(texture(photos.near, p.zy).b.mul(w.x).add(texture(photos.near, p.xz).b.mul(w.y)).add(texture(photos.near, p.xy).b.mul(w.z)), 1.7); };

/** What the ground of look.js needs of it. N: its noise; wide, mid: its large patches; away: metres to the eye. Every value is a factor around 1 or a share from 0 to 1 */
export function photographed(photos, { N, wide, mid, away, low }) { drawn.add(photos);
  const flat = positionWorld.xz; const uv = flat.mul(1 / NEAR);
  // the picture jumps to another part of itself from patch to patch, and the two parts run into each other: no row of the same tufts (after Inigo Quilez, "texture repetition")
  const k = texture(N, flat.mul(1 / 43)).r.mul(9); const [i, f] = [floor(k), fract(k)]; const jump = (n) => vec2(sin(n.mul(3.1)), sin(n.mul(7.3))).mul(3.7); const [dx, dy] = [dFdx(uv), dFdy(uv)];
  const a = texture(photos.near, uv.add(jump(i))).grad(dx, dy); const b = texture(photos.near, uv.add(jump(i.add(1)))).grad(dx, dy); const top = mix(a, b, smoothstep(0.25, 0.75, f.sub(a.r.sub(b.r).mul(0.3))));
  // rock is seen from the side, or it would be drawn out down the face
  const side = pow(abs(normalWorldGeometry.xz), vec2(4)); const x = side.x.div(side.x.add(side.y).add(1e-5)); const p = positionWorld;
  const from = (t, s, lift = 0) => mix(texture(t, p.xy.mul(1 / s).add(lift)), texture(t, p.zy.mul(1 / s).add(lift)), x);
  const near = from(photos.near, NEAR * 1.3); const face = from(photos.face, FACE).r; const large = low ? float(0.5) : from(photos.face, FACE * 5.3, 0.37).r;
  const crack = smoothstep(0.24, 0.42, from(photos.near, 5.1, 0.61).a).oneMinus();
  // beds: layers of the mountain, a little tilted and bent, each with its own tone; a thin dark joint below each
  const level = p.y.add(p.x.mul(0.09)).sub(p.z.mul(0.05)).add(wide.sub(0.5).mul(5)).add(mid.sub(0.5).mul(1.2)).add(face.sub(0.5).mul(0.8)); const bed = level.mul(1 / 2.4); const n = floor(bed); const tone = fract(sin(n.mul(12.9898)).mul(4375.85)); const part = fract(bed);
  const joint = smoothstep(0, 0.09, part).mul(smoothstep(0.93, 1, part).oneMinus()).oneMinus().mul(smoothstep(0.3, 0.7, tone)); const fade = smoothstep(120, 600, away).oneMinus();
  // broken stone at the foot: pieces of two sizes lying over one another, so no net of gaps shows, in gravel
  const [big, small] = [texture(N, flat.mul(1 / 4.1).add(top.b.mul(0.012))), texture(N, vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6))).mul(1 / 1.7).add(top.g.mul(0.02)))]; const lies = smoothstep(0.45, 0.6, big.g); const pieces = mix(smoothstep(0.02, 0.5, small.b), smoothstep(0.02, 0.6, big.b), lies.mul(0.7)).mul(0.55).add(top.b.mul(0.6)).sub(0.05);
  // relief finer than a point of the screen would come out as black dots: gone before that
  const point = length(abs(dFdx(p)).add(abs(dFdy(p)))); const clear = smoothstep(0.02, 0.14, point).oneMinus();
  // hillsides far off: the same rock face, hundreds of metres wide, as hollows, gullies and worn places
  const hill = texture(photos.face, vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6))).mul(1 / 310)).r; const slopes = low ? hill : hill.add(texture(photos.face, flat.mul(1 / 770)).r).mul(0.5);
  return {
    clear, far: mix(float(1), strong(slopes, low ? 1.5 : 2.2), smoothstep(30, 200, away)),
    tufts: top.r.sub(0.5),
    grass: strong(top.r, 3), gravel: strong(top.g, 1.8), pieces,
    rock: strong(face, 1.5).mul(strong(large, 1.1)).mul(strong(near.b, 1.2)).mul(tone.sub(0.5).mul(0.62).mul(fade).add(1)).mul(joint.mul(0.55).mul(fade).oneMinus()).mul(crack.mul(0.5).oneMinus()),
    rises: { grass: top.r.mul(0.035), scree: pieces.mul(0.07).add(top.g.mul(0.012)), rock: face.mul(0.16).add(large.mul(0.5)).add(near.b.mul(0.02)).sub(joint.mul(0.1)).sub(crack.mul(0.07)) },
  };
}
