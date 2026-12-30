// What the open country is made of: grass, earth, a road, rock, wood and trees. One picture of random unevenness, worked out here, serves them all.
//   createMaterials(quality, { road: 'paved' | 'track' | 'piste', half, long, bands, water })      half its width, its length; the ground brings `way`, `wide` and `run` (things.js)
import * as THREE from 'three/webgpu';
import { abs, attribute, Discard, Fn, cameraPosition, cameraViewMatrix, color, float, fract, length, max, min, mix, normalWorldGeometry, positionLocal, positionWorld, sin, smoothstep, step, texture, time, normalize, vec2, vec3, vec4, vertexColor, faceDirection } from 'three/tsl';
import { grainOf, photographed } from './photo.js';
import { bumpFromHeight, triWeights } from '../materials.js';
import { BED, drowned } from './lake.js';
import { matt } from '../matt.js';
import { boughPicture } from './boughs.js';
import { meadowOf, shotGround } from '../kit/ground.js';
import { oldRoad } from '../kit/road.js';
import { roadWear } from '../kit/wear.js';

// a picture that repeats without a seam. Red: large soft shapes; green: fine grain; blue: small stones lying close
function unevenness(size) {
  const out = new Uint8Array(size * size * 4);
  const rnd = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const soft = (u, v, n, s) => {
    const x = u * n; const y = v * n; const i = Math.floor(x); const j = Math.floor(y); const f = x - i; const g = y - j; const a = f * f * (3 - 2 * f); const b = g * g * (3 - 2 * g); const q = (p, r) => rnd(p % n, r % n, s);
    return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
  };
  const sum = (u, v, n, octaves, s) => { let t = 0; let w = 0.5; let all = 0; for (let k = 0; k < octaves; k++) { t += w * soft(u, v, n << k, s + k); all += w; w *= 0.55; } return t / all; };
  const N = 22;                                                              // stones across the picture
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size; const v = y / size; const o = (y * size + x) * 4; const cx = Math.floor(u * N); const cy = Math.floor(v * N); let d1 = 9; let d2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const i = (cx + a + N) % N; const j = (cy + b + N) % N; const d = Math.hypot(cx + a + rnd(i, j, 71) - u * N, cy + b + rnd(i, j, 72) - v * N); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    out[o] = 255 * Math.min(1, Math.max(0, (sum(u, v, 4, 5, 1) - 0.5) * 1.9 + 0.5)); out[o + 1] = 255 * Math.min(1, Math.max(0, (sum(u, v, 28, 3, 20) - 0.5) * 1.7 + 0.5));
    out[o + 2] = 255 * Math.min(1, (d2 - d1) * 1.5); out[o + 3] = 255;
  }
  const t = new THREE.DataTexture(out, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

export function createMaterials(quality, { road = 'paved', half = 3, long = 1000, bands = [], water = null, photos = null } = {}) {
  const N = unevenness(quality.low ? 256 : 512); const away = length(positionWorld.sub(cameraPosition));
  const flat = positionWorld.xz; const turned = vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6)));        // two directions, so the repeat does not show
  // the colour of the meadow at a place: straw, with greener and barer patches. The blades (things.js) take the same
  // (far off the small repeats would show as a grid, so larger ones take over there)
  const far = smoothstep(90, 420, away); const wide = mix(texture(N, flat.mul(1 / 61)).r, texture(N, turned.mul(1 / 890)).r, far); const mid = mix(texture(N, turned.mul(1 / 13)).r, texture(N, flat.mul(1 / 1630)).g, far);
  const shots = photos?.shots || null;      // the photographed ground of the scenery (kit/dress.js), with the colours of its land
  const meadow = shots?.grass ? meadowOf(shots.grass, wide, mid) : mix(mix(color('#8E8250'), color('#6C6E3C'), smoothstep(0.38, 0.72, wide)), color('#A08E60'), smoothstep(0.55, 0.85, mid).mul(0.6));

  const ground = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); const real = photos && photographed(photos, { N, wide, mid, away, low: quality.low });      // photo.js; without it the ground is drawn from noise alone
  {
    const fine = mix(texture(N, turned.mul(1 / 1.9)), vec4(0.5), smoothstep(60, 200, away)); const close = texture(N, flat.mul(1 / 0.83)); 
    const G = shots?.colour ? shotGround(shots, { N, wide, mid, away, flat, turned, real, low: quality.low }) : null;
    const line = max(abs(attribute('way', 'float')), attribute('wide', 'float').sub(2)); const run = attribute('run', 'float');      // from the middle of the road, whichever side; along it
    // quality.roadEnd: the road begins and ends in a circle of this radius (long/place.js). `way` then counts from the edge there as well, so that paving and edge line go round
    const last = quality.roadEnd && long / 2 - quality.roadEnd; const out = last && abs(run.sub(long / 2)); const round = last && length(vec2(line, out.sub(last))).sub(quality.roadEnd - half); const way = last ? out.lessThan(last).select(min(line, round), round) : line;
    const edge = way.add(mid.sub(0.5).mul(1.5)).add(fine.g.sub(0.5).mul(0.9)); const path = smoothstep(half - 0.1, half + (road === 'paved' ? 1.3 : 0.8), edge).oneMinus().mul(smoothstep(-13, -9, run)).mul(smoothstep(long + 1, long + 5, run).oneMinus());
    const steep = float(1).sub(normalWorldGeometry.y); const rock = smoothstep(0.17, 0.3, steep.add(mid.sub(0.5).mul(0.16)).add(fine.r.sub(0.5).mul(0.08)));
    const grass = G ? meadow.mul(G.grass) : meadow.mul(fine.g.mul(0.5).add(close.g.mul(0.5)).mul(real ? 0.4 : 0.7).add(real ? 0.73 : 0.55)).mul(real ? real.grass : 1); const bare = smoothstep(0.66, 0.8, fine.r.mul(0.6).add(mid.mul(0.4))).mul(0.55);
    const pebbles = smoothstep(0.12, 0.6, close.b); const earth = mix(color('#5A4937'), color('#8B7455'), pebbles.mul(0.55).add(fine.r.mul(0.45))).mul(close.g.mul(0.4).add(0.8)).mul(G ? G.bare : real ? real.gravel : 1);
    const stone = real ? mix(shots?.stone ? color(shots.stone).mul(0.5) : color('#756E63'), shots?.stone ? color(shots.stone) : color('#A39B8D'), mid.mul(0.6).add(wide.mul(0.4))).mul(real.rock) : mix(color('#6E675C'), color('#9A9284'), fine.r.mul(0.6).add(mid.mul(0.4))).mul(close.g.mul(0.35).add(0.82));
    // broken stone between the grass and the foot of a face
    const scree = real && smoothstep(0.13, 0.25, steep.add(mid.sub(0.5).mul(0.08)).add(fine.r.sub(0.5).mul(0.1)).sub(real.tufts.mul(0.3))).mul(smoothstep(80, 400, away).mul(0.6).oneMinus()); const rubble = real && mix(color('#4F4A3F'), color('#968F7D'), real.pieces.mul(0.75).add(fine.r.mul(0.25))).mul(G ? G.loose : real.gravel);
    // asphalt: grey, patched, lighter where the wheels run, a broken line in the middle and a worn one at each edge. A track: earth, with grass between the ruts
    const worn = fine.r.mul(0.5).add(close.g.mul(0.5)); const wheels = smoothstep(0, 0.34, abs(abs(abs(way).sub(half * 0.5)).sub(0.72))).oneMinus();
    const T = G && road === 'paved' ? G.tar(attribute('way', 'float'), run) : null; const aged = T && shots.road ? oldRoad({ way: attribute('way', 'float'), run, half, N, away, grain: G.gravel.dot(vec3(0.2126, 0.7152, 0.0722)), set: shots.road, low: quality.low }) : null; const old = aged || (T && shots.wear) ? aged || roadWear({ way: attribute('way', 'float'), run, half, N, grain: G.gravel.dot(vec3(0.2126, 0.7152, 0.0722)), away, mended: shots.wear * 0.34 }) : null; const fresh = T ? mix(color('#4F4F4E'), color('#6E6C67'), wheels.mul(0.45).add(mid.mul(0.5))).mul(T.colour) : mix(color('#4A4A49'), color('#6A6863'), worn.mul(0.6).add(wheels.mul(0.28)).add(mid.mul(0.2))); const tar = aged ? aged.on(fresh, T.colour) : old ? mix(fresh, old.on(fresh, T.colour), Math.min(1, shots.wear * 2)) : fresh; const dash = step(fract(run.mul(1 / 9)), 0.42).mul(smoothstep(0.055, 0.075, line).oneMinus()).mul(last ? step(out, last - quality.roadEnd) : 1);
    const side = smoothstep(0.05, 0.07, abs(way.sub(half - 0.28))).oneMinus(); const paint = max(dash, side).mul(smoothstep(0.2, 0.55, worn)).mul(0.85).mul(aged ? aged.line : 1);
    // a piste: firm snow, combed along the way down; further off the lines run together into a plain white
    const comb = sin(way.mul(18)).mul(smoothstep(8, 40, away).oneMinus()); const combed = color('#EAF0F6').mul(comb.mul(0.035).add(mid.mul(0.06)).add(0.95));
    const crown = smoothstep(0.05, half * 0.3, way.add(fine.g.sub(0.5).mul(0.5))).oneMinus().mul(0.75);
    const paved = smoothstep(half - 0.06, half + 0.1, way.add(fine.g.sub(0.5).mul(0.22)).add(aged ? aged.edge : 0)).oneMinus().mul(aged ? aged.over.oneMinus() : 1); const way_ = road === 'paved' ? mix(aged && rubble ? aged.strip(earth, rubble) : earth, mix(tar, color('#D9D4C6'), paint), paved) : road === 'piste' ? combed : mix(earth, grass, crown);
    // higher up another ground: bands: [{ above: metres, color, rough, deep }, …], from low to high; the border is ragged, steep places stay bare rock (deep: far fewer, as under snow)
    let cover = mix(grass, earth, bare); let dull = float(0.95); let bareRock = rock; const up = positionWorld.y.add(mid.sub(0.5).mul(26)).add(fine.r.sub(0.5).mul(9));
    for (const b of bands) { const on = smoothstep(b.above - 5, b.above + 5, up); cover = mix(cover, G && !b.deep ? (b.grass && shots.grass ? mix(color(b.color), meadow, 0.6) : color(b.color)).mul(b.grass ? G.grass : G.bare) : color(b.color).mul(fine.g.mul(0.16).add(close.g.mul(0.1)).add(0.87)).mul(!real || b.deep ? 1 : (b.grass ? real.grass : real.gravel).mul(wide.mul(0.3).add(mid.mul(0.24)).add(fine.r.mul(0.3)).add(0.58))), on); dull = mix(dull, float(b.rough ?? 0.95), on); if (b.deep) bareRock = bareRock.mul(on.mul(0.75).oneMinus()); }
    ground.cover = cover;      // kit/peaks.js puts its own rock on it
    if (real) cover = mix(cover.mul(bands.some((b) => b.deep) ? mix(real.far, float(1), smoothstep(bands.find((b) => b.deep).above - 5, bands.find((b) => b.deep).above + 5, up)) : real.far), rubble, scree.mul(bareRock.div(rock.add(1e-3)).min(1)));
    const top = mix(mix(cover, way_, path), stone, bareRock.mul(path.oneMinus())); const matt = mix(mix(dull, float(0.86), bareRock), float(road === 'track' ? 0.95 : 0.8), path);
    if (G) ground.aoNode = float(0.5);      // flat ground gets less of the light other ground throws back than what stands on it: shadows on it stay deep
    if (water) {      // a lake: damp at the shore, then the bed, paler or darker by how deep it lies (lake.js)
      const w = drowned(water, fine.g); const bed = mix(color(BED.shallow).mul(close.b.mul(0.5).add(0.6)), color(BED.deep), w.deep);
      ground.colorNode = mix(top.mul(w.wet.mul(0.5).oneMinus()), bed, w.below); ground.roughnessNode = mix(mix(matt, float(0.5), w.wet), float(1), w.below);
    } else { ground.colorNode = top; ground.roughnessNode = matt; }
    const seen = smoothstep(6, 45, away).oneMinus();                        // the small relief is not worked out where nobody sees it
    const relief = mix(fine.g.mul(0.03).add(close.g.mul(0.02)), road === 'paved' ? close.g.mul(0.004) : road === 'piste' ? comb.mul(0.004).add(close.g.mul(0.003)) : pebbles.mul(0.012).add(fine.g.mul(0.012)), path).add(mid.mul(0.1)).add(old ? old.rise.mul(paved) : 0);
    const carved = real && mix(mix(real.rises.grass, real.rises.scree, scree), real.rises.rock.mul(smoothstep(60, 260, away).oneMinus()), rock).mul(path.oneMinus()).mul(real.clear);
    const lie = G?.lies && mix(mix(G.lies, G.stones, max(scree, path)).mul(mix(float(1), float(0.35), rock)), T ? T.pit : G.stones, road === 'track' ? path : T ? paved : float(0)).mul(smoothstep(60, 900, away).mul(0.9).oneMinus());
    if (!quality.low) ground.normalNode = lie ? normalize(bumpFromHeight(relief.mul(seen).mul(path.mul(0.8).oneMinus()).add(carved.mul(mix(seen, float(1), rock))), float(1)).add(cameraViewMatrix.transformDirection(vec3(lie.x, 0.0001, lie.y.negate())).mul(length(lie)))) : bumpFromHeight(real ? relief.mul(seen).add(carved.mul(mix(seen, float(1), rock))) : relief.mul(seen), float(1));
  }

  // rock in beds: colour by height, dark where water runs down, pale on top. Seen from three sides, so nothing is stretched
  const rockOf = (scale) => {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.86 }); const w = triWeights();
    const tri = (s) => { const p = positionWorld.mul(1 / (s * scale)); return texture(N, p.zy).mul(w.x).add(texture(N, p.xz).mul(w.y)).add(texture(N, p.xy).mul(w.z)); };
    const big = tri(11); const small = tri(2.3); const grain = tri(0.7);
    const beds = texture(N, vec2(big.r.mul(0.06).add(0.3), positionWorld.y.mul(1 / (17 * scale)).add(big.r.mul(0.05)))).r;
    const run = texture(N, vec2(positionWorld.x.add(positionWorld.z).mul(1 / (6 * scale)), positionWorld.y.mul(1 / (70 * scale)))).g;      // long and thin, from above
    const wall = abs(normalWorldGeometry.y).oneMinus();
    const base = mix(mix(color('#7A7266'), color('#A2988A'), beds), color('#8C7B66'), smoothstep(0.5, 0.8, big.r).mul(0.6)).mul(small.r.mul(0.45).add(0.72)).mul(grain.g.mul(0.3).add(0.85));
    const wet = smoothstep(0.55, 0.75, run).mul(wall).mul(0.42); const lichen = smoothstep(0.62, 0.78, small.g.mul(0.5).add(big.g.mul(0.5))).mul(0.4);
    m.colorNode = mix(mix(photos ? base.mul(grainOf(photos)) : base, color('#4B463F'), wet), color('#8F8F6E'), lichen.mul(max(normalWorldGeometry.y, 0.25)));
    if (!quality.low) m.normalNode = bumpFromHeight(small.r.mul(0.05).add(grain.g.mul(0.025)).add(small.b.mul(0.02)).mul(scale).mul(smoothstep(30, 160, away).oneMinus()), float(1));
    return m;
  };
  const rock = rockOf(1); const boulder = rockOf(0.35); boulder.emissiveNode = boulder.colorNode.mul(0.09);      // the lit grass round a small stone throws light onto its dark side

  // weathered wood, with the grain along the longest side (uv.x: along, in metres)
  const wood = matt(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.88 }));
  { const uv = attribute('uv', 'vec2'); const g = texture(N, vec2(uv.x.mul(0.12), uv.y.mul(1.7))); const l = texture(N, vec2(uv.x.mul(0.5), uv.y.mul(4))); wood.colorNode = mix(color('#5F5346'), color('#9C8D78'), g.g.mul(0.6).add(l.r.mul(0.4))); if (!quality.low) wood.normalNode = bumpFromHeight(g.g.mul(0.012), float(1)); }

  // blades of grass: dark at the foot, straw at the tip, moving in the wind. vertex colour: green = height in the tuft, blue = its own shade
  const blades = matt(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92, side: THREE.DoubleSide }));
  { const v = vertexColor(); const wind = sin(time.mul(1.3).add(positionWorld.x.mul(0.35)).add(positionWorld.z.mul(0.22))).mul(0.7).add(sin(time.mul(2.9).add(positionWorld.x.mul(1.1))).mul(0.3));
    blades.colorNode = (shots ? meadow.mul(1.7) : meadow).mul(mix(float(0.6), float(1.35), v.g)).mul(v.b.mul(0.5).add(0.75));
    blades.normalNode = cameraViewMatrix.transformDirection(vec3(0, 1, 0));                // both sides take the light the ground takes
    blades.positionNode = positionLocal.add(vec3(1, 0, 0.5).mul(wind.mul(v.g.mul(v.g)).mul(0.045))); }

  // trees: needles darker inside and below, lighter at the tips, each tree a little different; the trunk is wood
  const needles = matt(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.9, side: THREE.DoubleSide }));
  { const v = vertexColor(); const own = texture(N, positionWorld.xz.mul(1 / 47)).r; const grain = texture(N, vec2(positionWorld.x.add(positionWorld.z), positionWorld.y).mul(1 / 1.7)).g;
    needles.colorNode = mix(mix(color('#22301C'), color('#3E5130'), own), color('#6E7B43'), v.g.mul(0.55)).mul(grain.mul(0.7).add(0.6)).mul(v.b.mul(0.5).add(0.6)); needles.emissiveNode = needles.colorNode.mul(faceDirection.lessThan(0).select(float(0.5), float(0.2))).add(color('#0F140D')); }      // light that comes through the boughs: a tree against the sun is dark, not black, and neither is a bough seen from below
  // low: the boughs of boughs.js. What the picture leaves out is thrown away in the colour, which the shadow does not ask (shadows.js): it stays that of whole boughs and needs no program of its own.
  // Far off, where twigs are smaller than a point of the screen, the boughs become whole
  if (quality.low) {
    const v = vertexColor(); const p = texture(boughPicture(), attribute('uv', 'vec2')); const own = texture(N, positionWorld.xz.mul(1 / 47)).r; const inside = smoothstep(0.03, 0.15, v.b);      // of the trunk: its foot stands free and is wood, higher up it is the dark between the boughs
    needles.colorNode = Fn(() => { Discard(p.a.lessThan(mix(float(0.5), float(0.2), smoothstep(70, 170, away)))); return mix(mix(color('#4C3D2E'), color('#2A2119'), inside), mix(mix(color('#22301C'), color('#3E5130'), own), color('#77874A'), p.g.mul(v.g.mul(0.5).add(0.35))).mul(p.g.mul(0.75).add(0.55)).mul(v.b.mul(0.5).add(0.6)), v.r); })();
    needles.emissiveNode = color('#0F140D').add(color('#1A2412').mul(p.g).mul(v.r)).add(color('#251D16').mul(v.r.oneMinus()).mul(inside.oneMinus()));      // a trunk in the shade is dark, not black
  }
  const paint = (c) => new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.75, color: c }); const cloth = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.85, side: THREE.DoubleSide, color: '#C8452F' });
  return { noise: N, shots, ground, rock, boulder, wood, blades, needles, white: paint('#E4E0D4'), red: paint('#B8382A'), cloth };
}
