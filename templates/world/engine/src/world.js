import { softShadow } from './softshadow.js';
import { SHADOW_LAYER } from './character.js';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createSurface } from './surface.js';
import { goes } from './steep.js';
import { createContacts } from './contact.js';
import { createSlimShadows } from './slim.js';
import { isVisitor } from './scalp.js';
import { loadRealSky, photoOf } from './realsky.js';
import {
  createSkyMaterial, createCloudMaterial, sunDirection, seeded, createCardMaterial, createFarTerrainMaterial, createDustMotes,
} from './materials.js';

// The CDN does not compress .glb and .bin files, so tools/place/pack.py stores gzip copies next to them.
// Browsers that can decompress a stream fetch those; others fetch the plain file.
const CAN_GUNZIP = typeof DecompressionStream === 'function';
async function fetchBuffer(url, packed) {
  if (CAN_GUNZIP && packed) {
    try {
      const r = await fetch(packed);
      if (r.ok) {
        const buf = await r.arrayBuffer();
        const b = new Uint8Array(buf);
        if (b[0] !== 0x1f || b[1] !== 0x8b) return buf;            // the server already took the gzip off
        return await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }
    } catch (err) { /* fall back to the plain file */ }
  }
  return (await fetch(url)).arrayBuffer();
}

async function loadGLB(loader, url, packed = false) {
  const buf = await fetchBuffer(url, packed ? `${url}.gz` : null);
  return new Promise((resolve, reject) => loader.parse(buf, url.slice(0, url.lastIndexOf('/') + 1), (g) => resolve(g.scene), reject));
}

// height.q.gz: heights quantised to millimetres, delta coded along the grid in byte planes (see tools/place/pack.py)
function unpackHeights(buf, n, { lo, step, planes }) {
  const b = new Uint8Array(buf);
  const out = new Float32Array(n);
  let q = 0;
  for (let i = 0; i < n; i++) {
    let z = 0;
    for (let k = 0; k < planes; k++) z += b[k * n + i] * 2 ** (8 * k);
    q += (z % 2) ? -(z + 1) / 2 : z / 2;                             // undo the zigzag, then the running sum
    out[i] = lo + q * step;
  }
  return out;
}

function loadTexture(url) {
  return new Promise((resolve, reject) => new THREE.TextureLoader().load(url, resolve, undefined, reject));
}

// A place may have a second level somewhere (a tower roof above its rooms): manifest.heightmap.layers. Both levels hold the
// stairs, so changing over halfway up (`low`, a world height) is seamless. The player is on one level at a time (track);
// everyone else passes their own height, so they do not change level when the player does.
export class Heightmap {
  constructor(meta, height, walk, layers = []) {
    Object.assign(this, meta);
    this.height = height;
    this.walk = walk;
    this.layers = layers;
    this.on = null;
  }

  // inside this map, its outermost cells not counted
  has(x, z) {
    const [i, j] = this.cellOf(x, z);
    return i >= 1 && j >= 1 && i < this.nx - 2 && j < this.ny - 2;
  }

  levelAt(x, z, y) {
    if (!this.layers.length) return null;
    if (y === undefined) return this.on && this.on.has(x, z) ? this.on : null;
    return this.layers.find((l) => y > l.low && l.has(x, z)) || null;
  }

  // every frame, before the player moves
  track(p) {
    if (this.on) { if (p.y < this.on.low - 0.15 || !this.on.has(p.x, p.z)) this.on = null; }
    else this.on = this.levelAt(p.x, p.z, p.y);
  }

  // the player is put somewhere: pick the level by height (no height: the lower one) and return the ground there
  settle(x, z, y) {
    this.on = Number.isFinite(y) ? this.levelAt(x, z, y + 0.3) : null;
    return this.sample(x, z);
  }

  cellOf(x, z) {
    return [(x - this.originX) / this.cell, (this.originZ - z) / this.cell];
  }

  sample(x, z, y) {
    const level = this.levelAt(x, z, y);
    if (level) return level.sample(x, z);
    let [fi, fj] = this.cellOf(x, z);
    fi = Math.min(Math.max(fi, 0), this.nx - 1.001);
    fj = Math.min(Math.max(fj, 0), this.ny - 1.001);
    const i = Math.floor(fi); const j = Math.floor(fj);
    const u = fi - i; const v = fj - j;
    const h = this.height; const nx = this.nx;
    const a = h[j * nx + i]; const b = h[j * nx + i + 1];
    const c = h[(j + 1) * nx + i]; const d = h[(j + 1) * nx + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }

  // the ground as drawn (surface.js), for whatever has to touch it: boots, a seat, a shadow
  ground(x, z, y) {
    const h = this.sample(x, z, y);
    return this.surface && !this.levelAt(x, z, y) ? this.surface.at(x, z, h) : h;
  }

  // something that stands on the ground (a boulder, a cairn, a booth): a box nobody walks through, turned by `yaw`
  block(x, z, halfWidth, halfDepth, yaw = 0) {
    const b = [x, z, halfWidth, halfDepth, Math.cos(yaw), Math.sin(yaw)]; const far = Math.hypot(halfWidth, halfDepth);
    this.blocks = this.blocks || new Map();
    for (let i = Math.floor((x - far) / 8); i <= Math.floor((x + far) / 8); i++) for (let j = Math.floor((z - far) / 8); j <= Math.floor((z + far) / 8); j++) {
      const k = i * 8192 + j; if (this.blocks.has(k)) this.blocks.get(k).push(b); else this.blocks.set(k, [b]);
    }
  }

  solid(x, z) {
    const near = this.blocks && this.blocks.get(Math.floor(x / 8) * 8192 + Math.floor(z / 8));
    if (near) for (const [bx, bz, hw, hd, c, s] of near) {
      const dx = x - bx; const dz = z - bz;
      if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hd) return true;
    }
    return false;
  }

  walkable(x, z, y) {
    const level = this.levelAt(x, z, y);
    if (level) return level.walkable(x, z);
    if (this.solid(x, z)) return false;
    const [fi, fj] = this.cellOf(x, z);
    const i = Math.round(fi); const j = Math.round(fj);
    if (i < 0 || j < 0 || i >= this.nx || j >= this.ny) return false;
    return goes(this.walk[j * this.nx + i], this.steep);
  }
}

function buildClouds(scene, quality) {
  const rnd = seeded(41);
  const mat = createCloudMaterial();
  const group = new THREE.Group();
  const sphere = new THREE.IcosahedronGeometry(1, quality.low ? 2 : 3);
  const specs = [];
  // a few long, flat clouds low over the snow range and some puffs higher up
  for (let k = 0; k < 13; k++) {
    const ang = rnd() * Math.PI * 2;
    const dist = 2600 + rnd() * 3600;
    specs.push({ x: Math.cos(ang) * dist, z: Math.sin(ang) * dist, y: 620 + rnd() * 900, len: 420 + rnd() * 700,
      thick: 70 + rnd() * 110, puffs: 9 + Math.floor(rnd() * 8), yaw: rnd() * Math.PI });
  }
  for (const s of specs) {
    const count = s.puffs;
    const mesh = new THREE.InstancedMesh(sphere, mat, count);
    const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const p = new THREE.Vector3(); const sc = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1) - 0.5;
      const bell = Math.cos(f * Math.PI) ** 0.7;
      const r = s.thick * (0.55 + 0.75 * bell) * (0.8 + rnd() * 0.5);
      p.set(f * s.len + (rnd() - 0.5) * 60, r * 0.42 + (rnd() - 0.2) * s.thick * 0.35 * bell, (rnd() - 0.5) * s.thick * 1.6);
      sc.set(r * (1.2 + rnd() * 0.5), r * 0.62, r * (1.0 + rnd() * 0.4));
      m4.compose(p, q, sc);
      mesh.setMatrixAt(i, m4);
    }
    mesh.position.set(s.x, s.y, s.z);
    mesh.rotation.y = s.yaw;
    mesh.frustumCulled = false;
    mesh.userData.drift = 2 + rnd() * 3;
    group.add(mesh);
  }
  scene.add(group);
  return group;
}

// place: the landmark module (src/places/<name>/index.js): where its files are, its materials, plants and light
// resume: the spot { x, z, … } the player goes on from, or null. A hint only: a newer one may come from the cloud a moment later
export async function loadWorld(scene, renderer, quality, place, onProgress = () => {}, resume = null) {
  const PLACE_URL = import.meta.env.BASE_URL + place.dataUrl;
  const manifest = await (await fetch(`${PLACE_URL}manifest.json`)).json();
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // a landmark that builds its scene in code loads its own files here; what it returns goes on to materials() and createTrail(),
  // and its `heightmap`, if any, is used instead of the manifest's
  const own = place.prepare ? place.prepare({ url: PLACE_URL, manifest, quality, resume }) : null;
  if (own) own.catch(() => {});                          // reported where it is awaited, below
  // where the sun stands; a photographed sky (see realsky.js) starts loading with the rest, and without it the computed one is used
  const cs = manifest.colorScript;
  const el = THREE.MathUtils.degToRad(cs.sunElevationDeg);
  const az = THREE.MathUtils.degToRad(cs.sunAzimuthDeg);
  const sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  sunDirection.value.copy(sunDir);
  const look = place.look[quality.look];
  const photo = quality.look === 'R' ? photoOf(look) : null;
  const skyLoading = photo ? loadRealSky({ photo, quality, sunDir }).catch((e) => { console.warn('sky', e); return null; }) : null;
  const names = Object.entries(manifest.models);
  let done = 0;
  const tick = (label) => { done += 1; onProgress(done / (names.length + 3), label); };

  const [brush, heightBuf, walkBuf] = await Promise.all([
    manifest.textures.brush ? loadTexture(PLACE_URL + manifest.textures.brush) : new THREE.Texture(),
    (async () => {
      if (manifest.heightmap.own) return new ArrayBuffer(0);
      const pk = manifest.heightmap.packed;
      const n = manifest.heightmap.nx * manifest.heightmap.ny;
      if (CAN_GUNZIP && pk) {
        try {
          const raw = await fetchBuffer(null, PLACE_URL + pk.file);
          if (raw.byteLength === n * pk.planes) return unpackHeights(raw, n, pk).buffer;
        } catch (err) { /* plain file below */ }
      }
      return (await fetch(PLACE_URL + manifest.heightmap.file)).arrayBuffer();
    })(),
    manifest.heightmap.own ? new ArrayBuffer(0) : fetchBuffer(PLACE_URL + manifest.heightmap.walk, manifest.heightmap.packed && PLACE_URL + manifest.heightmap.packed.walk),
  ]);
  const paint = {};
  await Promise.all(place.textures.paint.map(async (k) => {
    if (!manifest.textures[k]) return;
    const t = await loadTexture(PLACE_URL + manifest.textures[k]);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = quality.low ? 4 : 8;
    paint[k] = t;
  }));
  // scanned CC0 materials for the realistic look; the low tier skips normal and roughness maps
  const scan = {};
  if (quality.look === 'R') {
    const want = quality.tier === 'low' ? place.textures.scanLow : place.textures.scan;
    await Promise.all(want.map(async (k) => {
      const file = manifest.textures[`scan_${k}`];
      if (!file) return;
      const t = await loadTexture(PLACE_URL + file);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = k.endsWith('D') ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.anisotropy = quality.tier === 'high' ? 8 : 4;
      scan[k] = t;
    }));
  }
  // plant card atlases (realistic look)
  const cards = {};
  if (quality.look === 'R') {
    await Promise.all(place.textures.atlas.map(async (k) => {
      const file = manifest.textures[`atlas_${k}`];
      if (!file) return;
      const t = await loadTexture(PLACE_URL + file);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      cards[k] = t;
    }));
  }
  // Plant cards in two layers: upright crossing planes for the body, and a ring of planes leaning outwards for
  // the spreading outer twigs. Normals point away from the plant's core, so the whole clump shades like a
  // rounded volume with a lit side and a shaded side instead of flat boards.
  const cardGeo = (w, h, planes, layered = !quality.low) => {
    const pos = []; const uvs = []; const idx = [];
    const quad = (p0, p1, p2, p3) => {
      const b = pos.length / 3;
      pos.push(...p0, ...p1, ...p2, ...p3);
      uvs.push(0.02, 0.02, 0.98, 0.02, 0.98, 0.98, 0.02, 0.98);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    for (let i = 0; i < planes; i++) {
      const a = (Math.PI * i) / planes; const cx = Math.cos(a) * w / 2; const cz = Math.sin(a) * w / 2;
      quad([-cx, 0, -cz], [cx, 0, cz], [cx, h, cz], [-cx, h, -cz]);
    }
    if (layered) {
      const n = planes + 1; const lean = 0.62; const hw = w * 0.36; const len = h * 0.82;
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * (i + 0.5)) / n; const ox = Math.cos(a); const oz = Math.sin(a);
        const tx = -oz * hw; const tz = ox * hw;                       // across the plane
        const bx = ox * w * 0.08; const bz = oz * w * 0.08;            // foot, just off the centre
        const ux = ox * Math.sin(lean) * len; const uy = Math.cos(lean) * len; const uz = oz * Math.sin(lean) * len;
        quad([bx - tx, 0, bz - tz], [bx + tx, 0, bz + tz], [bx + tx + ux, uy, bz + tz + uz], [bx - tx + ux, uy, bz - tz + uz]);
      }
    }
    const nrm = [];
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i]; const y = pos[i + 1] - h * 0.22; const z = pos[i + 2];
      const l = Math.hypot(x, y, z) || 1;
      nrm.push(x / l, y / l, z / l);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    return g;
  };
  const cardSpec = {};
  for (const [name, c] of Object.entries(place.cards)) {
    if (cards[c.atlas]) cardSpec[name] = { geo: cardGeo(c.width, c.height, c.planes), mat: createCardMaterial(cards[c.atlas], { sway: c.sway }), shadow: c.shadow };
  }
  brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
  brush.colorSpace = THREE.NoColorSpace;
  brush.anisotropy = quality.low ? 2 : 8;
  tick('textures');
  const { layers: levelFiles = [], ...ground } = manifest.heightmap;
  const levels = await Promise.all(levelFiles.map(async (l) => {
    const [h, w] = await Promise.all([l.file, l.walk].map((f) => fetchBuffer(PLACE_URL + f, null)));
    return new Heightmap(l, new Float32Array(h), new Uint8Array(w));
  }));
  const extra = await own;
  const realSky = skyLoading ? await skyLoading : null;
  const heightmap = (extra && extra.heightmap) || new Heightmap(ground, new Float32Array(heightBuf), new Uint8Array(walkBuf), levels);

  const real = quality.look === 'R';
  const mats = place.materials({ brush, paint, scan, quality, real, extra });

  // people with fewer triangles on phones (lighten.js)
  const people = async (root, file = '') => (quality.lod ? (await import('./lighten.js')).lighten(root, quality.tier, isVisitor(file)) : root);
  const scenes = {};
  await Promise.all(names.map(async ([key, file]) => {
    const useLod = quality.lod && (manifest.lod || []).includes(key);
    scenes[key] = await loadGLB(loader, PLACE_URL + (useLod ? file.replace('.glb', '.lod.glb') : file), !!(manifest.heightmap.packed && manifest.heightmap.packed.models));
    if (key === 'character' && !(manifest.light || []).includes(key)) await people(scenes[key]);      // manifest.light: models that come with their own lighter files for mid and low, and are not thinned again
    tick(key);
  }));

  // ---- static geometry
  const colliders = [];
  const setup = (root, fn) => root.traverse((o) => { if (o.isMesh) fn(o); });
  // the landmark's solid parts: which material, and whether the camera and sight lines stop at them
  for (const [key, part] of Object.entries(place.solids)) {
    setup(scenes[key], (o) => {
      o.material = mats[part.material]; o.castShadow = part.ground ? !quality.low : true; o.receiveShadow = true;
      if (!part.ground) colliders.push(o);
    });
  }
  if (scenes.backdrop) setup(scenes.backdrop, (o) => {
    if (o.name.startsWith('farterrain')) { o.material = createFarTerrainMaterial({ ...manifest.farTerrain, light: place.look.far, air: realSky }); o.frustumCulled = false; }
    else if (o.name.startsWith('mountains')) { o.material = mats.mountain; o.frustumCulled = false; }
    else { o.material = mats.far; }
    o.castShadow = false; o.receiveShadow = false;
  });
  for (const part of [...Object.keys(place.solids).map((key) => scenes[key]), scenes.backdrop]) if (part) scene.add(part);
  // built things on the approach (cabin, bridge, signs, trees): plain glTF materials, they only need shadows
  if (scenes.structures) {
    setup(scenes.structures, (o) => {
      o.castShadow = o.name !== 'water'; o.receiveShadow = true;
      if (o.name !== 'water' && !o.name.startsWith('leaf')) colliders.push(o);
    });
    scene.add(scenes.structures);
  }

  // where the landmark's ground is a model of its own, boots and seats rest on what is drawn, not on the coarse heightmap
  if (Object.values(place.solids).some((part) => part.ground)) {
    const drawn = [];
    for (const key of [...Object.keys(place.solids), 'structures']) if (scenes[key]) setup(scenes[key], (o) => { if (o.name !== 'water' && !o.name.startsWith('leaf')) drawn.push(o); });
    heightmap.surface = createSurface(drawn, heightmap);
  }

  // lower desert continues to the horizon as one large painted disc
  const floor = new THREE.Mesh(new THREE.CircleGeometry(9000, 96), mats.ground);
  floor.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(98 * 3).map((_, i) => (i % 3 === 1 ? 0 : 0.5)), 3));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = manifest.floorY ?? -41.5;
  floor.receiveShadow = false;
  if (!manifest.farTerrain) scene.add(floor);

  // ---- instanced props
  const lib = {};
  for (const child of scenes.props ? scenes.props.children : []) lib[child.name] = child;
  const matFor = (mesh) => {
    const n = (mesh.material && mesh.material.name) || '';
    if (n === 'rock') return mats.rock;
    return mats[n] || mats.rock;
  };
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const p = new THREE.Vector3(); const s = new THREE.Vector3();
  const e = new THREE.Euler();
  const rnd = seeded(99);
  let instanceCount = 0;
  // what one cannot walk through: stones higher than the knee, cairns, trunks.
  // The way itself stays open: a stone that lies right on the trail is left out, a cairn or a tree there is only not solid
  const way = (manifest.route && manifest.route.points) || [];
  const onWay = (x, z, r) => way.some((a, i) => {
    const b = way[i + 1]; if (!b) return false;
    const ux = b[0] - a[0]; const uz = b[2] - a[2]; const k = THREE.MathUtils.clamp(((x - a[0]) * ux + (z - a[2]) * uz) / (ux * ux + uz * uz || 1), 0, 1);
    return Math.hypot(a[0] + ux * k - x, a[2] + uz * k - z) < r;
  });
  const box = new THREE.Box3(); const size = new THREE.Vector3();
  const stand = (name, geos, items, mats4) => {
    const trunk = /^juniper/.test(name); if (!trunk && !/^(boulder|cairn)/.test(name)) return;
    box.makeEmpty(); for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
    items.forEach((it, i) => {
      mats4[i].decompose(p, q, s); size.copy(box.max).multiply(s); const low = box.min.y * s.y;
      const hw = trunk ? 0.2 * it[4] : ((box.max.x - box.min.x) / 2) * s.x * 0.74; const hd = trunk ? 0.2 * it[4] : ((box.max.z - box.min.z) / 2) * s.z * 0.74;
      const foot = Math.min(...[[hw, 0], [-hw, 0], [0, hd], [0, -hd]].map(([a, b]) => heightmap.sample(it[0] + a, it[2] + b)));      // on a slope it stands highest above the lower side
      if (it[1] + size.y - foot < 0.45 || size.y - low < 0.4) return;
      if (onWay(it[0], it[2], Math.max(hw, hd) + 0.45)) { if (/^boulder/.test(name)) mats4[i].makeScale(0, 0, 0); return; }
      heightmap.block(it[0], it[2], hw, hd, it[3]);
    });
  };
  // what stands on the ground darkens it round its foot (contact.js)
  const contacts = createContacts(scene, heightmap, place.contacts); scene.userData.contacts = contacts;
  const touch = (name, geos, items, mats4) => {
    const kind = /^juniper/.test(name) ? 'trunk' : /^(boulder|cairn)/.test(name) ? 'rock' : name === 'shrub' ? 'bush' : /^pebble/.test(name) ? 'rock' : /^(grass|flower)$/.test(name) && !quality.low ? 'tuft' : null; if (!kind) return;
    box.makeEmpty(); for (const g of geos) { g.computeBoundingBox(); box.union(g.boundingBox); }
    const spread = { trunk: 0, rock: 0.82, bush: 0.5, tuft: 0.3 }[kind]; const least = quality.low ? 0.14 : 0.06;
    const feet = items.map((it, i) => {
      mats4[i].decompose(p, q, s); if (!s.x) return { a: 0 };
      const w = kind === 'trunk' ? 0.2 * it[4] : ((box.max.x - box.min.x) / 2) * s.x * spread; const d = kind === 'trunk' ? w : ((box.max.z - box.min.z) / 2) * s.z * spread; if (w < least) return { a: 0 };
      if (kind !== 'trunk' && it[1] + box.max.y * s.y < heightmap.ground(it[0], it[2]) + (/^pebble/.test(name) ? 0.03 : 0.08)) return { a: 0 };      // sunk in the ground
      return { x: it[0], z: it[2], a: w, b: d, yaw: it[3], i, strength: /^pebble/.test(name) ? 0.7 : { bush: 0.75, tuft: 0.6 }[kind] || 1, reach: kind === 'bush' ? Math.min(0.6, w) : undefined };
    });
    contacts.add(feet); return feet;
  };
  for (const [name, list] of Object.entries(manifest.instances)) {
    const src = lib[name];
    if (!src || !list.length) continue;
    let items = list;
    if (quality.low && place.plants.halfOnLow.test(name)) items = list.filter((_, i) => i % 2 === 0);
    const every = real && place.plants.sparse[name];                              // keep one in so many
    if (every) items = list.filter((_, i) => i % every === 0);
    const parts = [];
    src.traverse((o) => { if (o.isMesh) parts.push(o); });
    const card = cardSpec[name];
    const rocky = name.startsWith('boulder') || name.startsWith('pebble');
    // stones on a wall steeper than about 45 degrees stuck out of the rock face in mid-air: leave them out, and set
    // pebbles that float on the ground's own height
    if (rocky) {
      const grad = (x, z) => Math.hypot(heightmap.sample(x + 0.5, z) - heightmap.sample(x - 0.5, z), heightmap.sample(x, z + 0.5) - heightmap.sample(x, z - 0.5));
      items = items.filter((it) => grad(it[0], it[2]) < 1.0)
        .map((it) => (it[1] > heightmap.sample(it[0], it[2]) + 0.02 ? [it[0], heightmap.sample(it[0], it[2]), it[2], it[3], it[4]] : it));
    }
    const mats4 = items.map((it) => {
      p.set(it[0], it[1], it[2]);
      e.set(rocky ? (rnd() - 0.5) * 0.5 : 0, it[3], rocky ? (rnd() - 0.5) * 0.5 : 0);
      q.setFromEuler(e);
      const sc = it[4];
      if (rocky) s.set(sc * (0.85 + rnd() * 0.4), sc * (0.8 + rnd() * 0.35), sc * (0.85 + rnd() * 0.4));
      else s.setScalar(sc);
      return new THREE.Matrix4().compose(p, q, s);
    });
    stand(name, card ? [card.geo] : parts.map((o) => o.geometry), items, mats4);
    const feet = touch(name, card ? [card.geo] : parts.map((o) => o.geometry), items, mats4) || [];
    if (card) {
      const im = new THREE.InstancedMesh(card.geo, card.mat, items.length);
      mats4.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = card.shadow && !quality.low;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.name = `inst_${name}`; for (const c of feet) c.of = im;
      scene.add(im);
    }
    for (const part of card ? [] : parts) {
      const im = new THREE.InstancedMesh(part.geometry, matFor(part), items.length);
      mats4.forEach((mm, i) => im.setMatrixAt(i, mm));
      im.instanceMatrix.needsUpdate = true;
      const big = place.plants.castsShadow.test(name);
      im.castShadow = big || (!quality.low && place.plants.castsShadowUnlessLow.test(name));
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.name = `inst_${name}`; for (const c of feet) c.of = im;
      scene.add(im);
    }
    instanceCount += items.length;
  }

  // ---- sky, clouds, light
  let sky = null; let clouds = null;
  if (realSky) {
    if (!quality.low) scene.add(createDustMotes());
  } else if (real) {
    // physically based sky: Rayleigh and Mie scattering for the real sun position
    sky = new SkyMesh();
    sky.scale.setScalar(9000);
    sky.turbidity.value = look.sky.turbidity;
    sky.rayleigh.value = look.sky.rayleigh;
    sky.mieCoefficient.value = look.sky.mie;
    sky.mieDirectionalG.value = look.sky.mieG;
    sky.sunPosition.value.copy(sunDir);
    sky.material.fog = false;
    sky.cloudSpeed.value = 0.00007;                 // clouds drift visibly over a minute
    if (!quality.low) scene.add(createDustMotes());
  } else {
    sky = new THREE.Mesh(new THREE.SphereGeometry(9500, 48, 24), createSkyMaterial());
    clouds = buildClouds(scene, quality);
  }
  if (sky) { sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky); }

  const sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity);
  const focus = new THREE.Vector3().fromArray(manifest.shadowFocus ?? [-22, 0, 8]);
  sun.position.copy(focus).addScaledVector(sunDir, 260);
  sun.target.position.copy(focus);
  sun.castShadow = true;
  const sm = quality.shadowSize;
  sun.shadow.mapSize.set(sm, sm);
  const cam = sun.shadow.camera;
  cam.layers.enable(SHADOW_LAYER);      // the figures' shadows are bodies of their own (character.js)
  // manifest.shadow (optional): { half, step, follow, bias, normalBias }; see main.js for step and follow
  const sh = manifest.shadow?.half ?? manifest.shadowHalf ?? 120;
  cam.left = -sh; cam.right = sh; cam.top = sh; cam.bottom = -sh; cam.near = 20; cam.far = 560;
  sun.shadow.bias = manifest.shadow?.bias ?? -0.001;
  sun.shadow.normalBias = manifest.shadow?.normalBias ?? 0.16;
  sun.shadow.radius = real ? 2.6 : 1.0;
  if (real && quality.tier !== 'low') sun.shadow.filterNode = softShadow(quality.tier === 'high');      // no dots along the edge; phones keep the five samples
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(look.hemi.sky, look.hemi.ground, look.hemi.intensity);
  scene.add(hemi);
  if (realSky) { realSky.attach(scene, { sun, hemi }); sky = realSky.mesh; }
  const slim = createSlimShadows(scene, heightmap, { sunDir, sun, hemi, sky: realSky }); scene.userData.slim = slim;       // poles and canes

  tick('scene');
  // models that come later, while the player walks (people on the trail)
  const loadModel = async (file) => people(await loadGLB(loader, PLACE_URL + file, false), file);

  // marks of wear and weather (marks.js): fetched when a landmark first asks for them
  let markReady = null;
  const marks = () => (markReady ||= Promise.all([import('./marks.js'), new THREE.TextureLoader().loadAsync(`${import.meta.env.BASE_URL}marks/marks.webp`)]).then(([{ createMarks }, map]) => createMarks(scene, heightmap, map, { sun: sunDirection })));
  scene.userData.marks = marks;                         // for the landmark's own code, like contacts and slim
  return { manifest, heightmap, colliders, characterSource: scenes.character, loadModel, contacts, slim, marks, sky, realSky, clouds, sun, hemi, sunDir, instanceCount, mats, extra };
}
