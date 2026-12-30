// Scanned rocks and plants, packed by tools/make_scans.py: loading them, and their two materials. Nothing here knows which scans they are or what place they stand in.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, color, float, int, length, mix, normalMap, normalWorldGeometry, positionLocal, positionWorld, sin, smoothstep, texture, time, uv, vec2, vec3 } from 'three/tsl';

/** The far or the near version by the eye that looks at the picture; the camera the shadows are drawn with stands far off and would take the near stones, and their shadows, away */
export class Near extends THREE.LOD { update(camera) { if (!camera.isOrthographicCamera) super.update(camera); } }

/** What a stretch of road takes with it when it goes, or the graphics card would keep the shapes of every stretch one has ever driven through. The scans themselves stay: all stretches use the same */
export function letGo(objects) { for (const o of objects) o.traverse((m) => { if (!m.isMesh) return; if (m.isInstancedMesh) m.dispose(); if (!m.geometry.userData.shared) m.geometry.dispose(); }); }

/** One picture with several square photographs under each other → an array texture that repeats */
export async function sheets(url, srgb) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); const w = b.width; const n = b.height / w; const all = new Uint8Array(w * w * 4 * n);
  const c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d', { willReadFrequently: true }); for (let k = 0; k < n; k++) { g.drawImage(b, 0, -k * w); all.set(g.getImageData(0, 0, w, w).data, k * w * w * 4); await new Promise((ok) => setTimeout(ok)); } b.close();
  const t = new THREE.DataArrayTexture(all, w, w, n); t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}

/** The shapes in rocks.bin → (name, size) → geometry; userData.box is its width, height and depth */
export function readShapes(bin) {
  const n = new DataView(bin).getUint32(0, true); const list = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))); const at = 4 + n; const shapes = new Map();
  for (const q of list) { let o = at + q.at; const p = new Int16Array(bin.slice(o, (o += q.verts * 6))); const nor = new Int16Array(bin.slice(o, (o += q.verts * 6))); const t = new Uint16Array(bin.slice(o, (o += q.verts * 4))); const idx = new Uint16Array(bin.slice(o, o + q.index * 2)); const pos = Float32Array.from(p, (v) => (v / 32767) * q.far);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(nor, (v) => v / 32767), 3)); g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(t, (v) => v / 65535), 2)); g.setAttribute('layer', new THREE.BufferAttribute(new Float32Array(q.verts).fill(q.layer), 1)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData = { box: q.box, shared: true }; shapes.set(`${q.name}:${q.size}`, g); }
  return (name, size = 0) => { const g = shapes.get(`${name}:${size}`); if (!g) throw new Error(`no scan "${name}" in size ${size}; there are: ${[...new Set(list.map((q) => q.name))].join(', ')}`); return g; };
}

/** folder: where rocks.bin, rock-high/low/relief.webp and tufts.webp lie. A weak device gets the small pictures and no relief */
export async function loadScans({ folder, low = false }) {
  const get = async (f) => { const r = await fetch(`${folder}${f}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r; };
  const [bin, colour, relief, tufts] = await Promise.all([get('rocks.bin').then((r) => r.arrayBuffer()), sheets(`${folder}rock-${low ? 'low' : 'high'}.webp`, true), low ? null : sheets(`${folder}rock-relief.webp`, false), get('tufts.webp').then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))]);
  const t = new THREE.Texture(tufts); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; t.needsUpdate = true; return { colour, relief, tufts: t, shape: readShapes(bin) };
}

/** N: the engine's picture of unevenness. stain: what streaks of rust and lichen do to the colour; lying: earth and dead leaves on what lies flat; bright: all of it */
export function scanMaterial(scans, { N, stain = [1.1, 1, 0.88], lying = '#85795F', bright = 1 }) {
  const layer = int(attribute('layer', 'float').add(0.5)); const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92, side: THREE.DoubleSide }); let c = texture(scans.colour, uv()).depth(layer).rgb; const p = positionWorld;
  c = mix(c, c.mul(vec3(...stain)), smoothstep(0.5, 0.75, texture(N, vec2(p.x.add(p.z).mul(1 / 63), p.y.mul(1 / 190))).r).mul(0.6)); c = mix(c, color(lying).mul(c.g.mul(1.6).add(0.35)), smoothstep(0.72, 0.95, normalWorldGeometry.y).mul(0.55)); m.colorNode = c.mul(bright);
  if (scans.relief) { const r = texture(scans.relief, uv()).depth(layer).rgb; const xy = r.xy.mul(2).sub(1); m.normalNode = normalMap(vec3(r.xy, float(1).sub(xy.dot(xy)).max(0.05).sqrt().mul(0.5).add(0.5)), vec2(1.25)); m.roughnessNode = r.z.mul(0.35).add(0.62); }
  return m;
}

/** tones: two colours the patches change between; aged: the colour of the oldest ones; wind: how far the tips move, in metres */
export function tuftMaterial(scans, { N, tones = ['#7E8A4C', '#9A9A58'], aged = '#8A7A4A', wind = 0.05 }) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1, side: THREE.DoubleSide }); const t = texture(scans.tufts, uv()); const p = positionWorld; const v = uv().y.oneMinus(); const tone = texture(N, p.xz.mul(1 / 23)).r; const away = length(positionWorld.sub(cameraPosition));
  // the single stalks stand out against each other, the foot lies in the shade of the others, and every patch has its own age
  const l = t.g.div(0.5); const old = texture(N, p.xz.mul(1 / 7.3)).g; const own = mix(mix(color(tones[0]), color(tones[1]), smoothstep(0.35, 0.6, tone)), color(aged), smoothstep(0.58, 0.72, old).mul(0.6));
  m.colorNode = own.mul(l.mul(l).mul(0.75).add(0.3)).mul(smoothstep(0, 0.85, v).mul(0.72).add(0.34)); m.opacityNode = t.a.mul(smoothstep(30, 90, away).mul(0.6).add(1)); m.alphaTest = 0.36; m.normalNode = cameraViewMatrix.transformDirection(vec3(0.25, 0.94, 0.22));      // lit like the ground it stands on, from both sides: a card's own normal turns half of them black
  const w = sin(time.mul(2.3).add(p.x.mul(0.7)).add(p.z.mul(0.9))).mul(0.5).add(0.6); m.positionNode = positionLocal.add(vec3(-wind, 0, -wind * 0.6).mul(v.mul(v)).mul(w)); return m;
}
