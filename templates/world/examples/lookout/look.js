// What the sample is made of: grass, earth, rock and wood. One picture of random unevenness, worked out here, serves them all.
import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, cameraViewMatrix, color, float, length, max, mix, normalWorldGeometry, positionLocal, positionWorld, sin, smoothstep, texture, time, vec2, vec3, vec4, vertexColor } from 'three/tsl';
import { bumpFromHeight, triWeights } from '@engine/materials.js';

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

export function createMaterials(quality) {
  const N = unevenness(quality.low ? 256 : 512); const away = length(positionWorld.sub(cameraPosition));
  const flat = positionWorld.xz; const turned = vec2(flat.x.mul(0.8).add(flat.y.mul(0.6)), flat.y.mul(0.8).sub(flat.x.mul(0.6)));        // two directions, so the repeat does not show
  // the colour of the meadow at a place: straw, with greener and barer patches. The blades (things.js) take the same
  // (far off the small repeats would show as a grid, so larger ones take over there)
  const far = smoothstep(90, 420, away); const wide = mix(texture(N, flat.mul(1 / 61)).r, texture(N, turned.mul(1 / 890)).r, far); const mid = mix(texture(N, turned.mul(1 / 13)).r, texture(N, flat.mul(1 / 1630)).g, far);
  const meadow = mix(mix(color('#8E8250'), color('#6C6E3C'), smoothstep(0.38, 0.72, wide)), color('#A08E60'), smoothstep(0.55, 0.85, mid).mul(0.6));

  const ground = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  {
    const fine = mix(texture(N, turned.mul(1 / 1.9)), vec4(0.5), smoothstep(60, 200, away)); const close = texture(N, flat.mul(1 / 0.83)); const way = attribute('way', 'float');
    const edge = way.add(mid.sub(0.5).mul(1.5)).add(fine.g.sub(0.5).mul(0.9)); const path = smoothstep(0.75, 1.55, edge).oneMinus();
    const steep = float(1).sub(normalWorldGeometry.y); const rock = smoothstep(0.17, 0.3, steep.add(mid.sub(0.5).mul(0.16)).add(fine.r.sub(0.5).mul(0.08)));
    const grass = meadow.mul(fine.g.mul(0.5).add(close.g.mul(0.5)).mul(0.7).add(0.55)); const bare = smoothstep(0.66, 0.8, fine.r.mul(0.6).add(mid.mul(0.4))).mul(0.55);
    const pebbles = smoothstep(0.12, 0.6, close.b); const earth = mix(color('#5A4937'), color('#8B7455'), pebbles.mul(0.55).add(fine.r.mul(0.45))).mul(close.g.mul(0.4).add(0.8));
    const stone = mix(color('#6E675C'), color('#9A9284'), fine.r.mul(0.6).add(mid.mul(0.4))).mul(close.g.mul(0.35).add(0.82));
    ground.colorNode = mix(mix(mix(grass, earth, bare), earth, path), stone, rock);
    ground.roughnessNode = mix(float(0.95), float(0.86), rock);
    const seen = smoothstep(6, 45, away).oneMinus();                        // the small relief is not worked out where nobody sees it
    const relief = mix(fine.g.mul(0.03).add(close.g.mul(0.02)), pebbles.mul(0.012).add(fine.g.mul(0.012)), path).add(mid.mul(0.1));
    if (!quality.low) ground.normalNode = bumpFromHeight(relief.mul(seen), float(1));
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
    m.colorNode = mix(mix(base, color('#4B463F'), wet), color('#8F8F6E'), lichen.mul(max(normalWorldGeometry.y, 0.25)));
    if (!quality.low) m.normalNode = bumpFromHeight(small.r.mul(0.05).add(grain.g.mul(0.025)).add(small.b.mul(0.02)).mul(scale).mul(smoothstep(30, 160, away).oneMinus()), float(1));
    return m;
  };
  const rock = rockOf(1); const boulder = rockOf(0.35); boulder.emissiveNode = boulder.colorNode.mul(0.09);      // the lit grass round a small stone throws light onto its dark side

  // weathered wood, with the grain along the longest side (uv.x: along, in metres)
  const wood = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.88 });
  { const uv = attribute('uv', 'vec2'); const g = texture(N, vec2(uv.x.mul(0.12), uv.y.mul(1.7))); const l = texture(N, vec2(uv.x.mul(0.5), uv.y.mul(4))); wood.colorNode = mix(color('#5F5346'), color('#9C8D78'), g.g.mul(0.6).add(l.r.mul(0.4))); if (!quality.low) wood.normalNode = bumpFromHeight(g.g.mul(0.012), float(1)); }

  // blades of grass: dark at the foot, straw at the tip, moving in the wind. vertex colour: green = height in the tuft, blue = its own shade
  const blades = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92, side: THREE.DoubleSide });
  { const v = vertexColor(); const wind = sin(time.mul(1.3).add(positionWorld.x.mul(0.35)).add(positionWorld.z.mul(0.22))).mul(0.7).add(sin(time.mul(2.9).add(positionWorld.x.mul(1.1))).mul(0.3));
    blades.colorNode = meadow.mul(mix(float(0.6), float(1.35), v.g)).mul(v.b.mul(0.5).add(0.75));
    blades.normalNode = cameraViewMatrix.transformDirection(vec3(0, 1, 0));                // both sides take the light the ground takes
    blades.positionNode = positionLocal.add(vec3(1, 0, 0.5).mul(wind.mul(v.g.mul(v.g)).mul(0.045))); }

  return { ground, rock, boulder, wood, blades };
}
