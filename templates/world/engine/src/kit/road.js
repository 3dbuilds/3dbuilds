// An old road, set by four numbers (scenery.road): cracks, mended places, worn lines, and an edge that breaks off under gravel. All of it is drawn into the material of the road, so it costs no triangles and nothing to load.
import * as THREE from 'three/webgpu';
import { abs, color, float, floor, fract, hash, max, min, mix, smoothstep, step, texture, vec2, vec3 } from 'three/tsl';

export const SHEET = 8;      // metres one picture of cracks covers
/** Two kinds of cracks in one picture that repeats without a seam. Red: a net of small pieces, as where water got under the tar; green: single long ones that wander and fork. 0: none, 255: open. Without a browser too (tests) */
export function cracksOf(size, seed = 5) {
  const out = new Uint8Array(size * size * 4); let s0 = seed; const rnd = () => ((s0 = (s0 * 16807) % 2147483647) / 2147483647); const M = 30; const px = Array.from({ length: M * M }, () => [0.12 + rnd() * 0.76, 0.12 + rnd() * 0.76]); const m = SHEET / size;
  // the net: points strewn over the picture, and a crack wherever the way to two of them is the same
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const wave = 0.16 * Math.sin((y / size) * 6.2832 * 7 + 3 * Math.sin((x / size) * 6.2832 * 2)); const u = (x / size) * M + wave; const v = (y / size) * M + 0.16 * Math.sin((x / size) * 6.2832 * 6 + 2 * Math.sin((y / size) * 6.2832 * 3)); const i = Math.floor(u); const j = Math.floor(v); let a = 9; let b = 9;
    for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) { const [cx, cy] = px[(((j + q) % M) + M) % M * M + (((i + p) % M) + M) % M]; const d = Math.hypot(i + p + cx - u, j + q + cy - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    out[(y * size + x) * 4] = 255 * Math.min(1, Math.max(0, 1 - ((b - a) * (SHEET / M)) / 0.022)); out[(y * size + x) * 4 + 3] = 255;
  }
  const dot = (x, y, r, k) => { const n = Math.ceil(r / m) + 1; const [cx, cy] = [Math.round(x / m), Math.round(y / m)]; for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const v = 255 * k * Math.min(1, Math.max(0, 1.4 - (Math.hypot((cx + a) * m - x, (cy + b) * m - y) / r))); const o = ((((cy + b) % size) + size) % size * size + (((cx + a) % size) + size) % size) * 4 + 1; if (v > out[o]) out[o] = v; } };
  const walk = (x, y, way, long, r, forks) => { let turn = way; for (let d = 0; d < long; d += m) { if (rnd() < 0.09) turn = way + (rnd() - 0.5) * 1.9; x += Math.cos(turn) * m; y += Math.sin(turn) * m; const end = Math.min(1, (long - d) / 0.7, d / 0.2 + 0.3); dot(x, y, Math.max(m * 0.8, r * (0.6 + 0.8 * rnd()) * end), 0.55 + 0.45 * end); if (forks && rnd() < m * 0.55) walk(x, y, turn + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.8), 0.4 + rnd() * 1.7, r * 0.7, forks - 1); } };
  for (let i = 0; i < 7; i++) walk(rnd() * SHEET, rnd() * SHEET, (i % 3 ? 0 : Math.PI / 2) + (rnd() - 0.5) * 0.7, 2.5 + rnd() * 5, 0.013, 2);
  return out;
}
let made = null;
const sheetOf = (low) => { const size = low ? 512 : 1024; if (made?.image.width === size) return made; const t = new THREE.DataTexture(cracksOf(size), size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = low ? 4 : 8; t.needsUpdate = true; made = t; return t; };

/** way: metres from the middle, run: along the road, half: half of the tar; N: the engine's unevenness; away: metres from the camera; grain: brightness of the gravel photograph, 1 is the middle; set: { cracks, patches, lines, shoulder }, 0 … 1 each.
 *  on(tar, photo): the road with it; line: how much of the painted lines is left; edge: metres the tar ends sooner here; strip(earth, gravel): the ground beside the road; over: gravel and dust that lie on the tar; rise: metres up or down */
export function oldRoad({ way, run, half, N, away, grain: g, set: { cracks, patches, lines, shoulder }, low }) {
  const uv = vec2(way, run); const t = sheetOf(low); const net = texture(t, uv.mul(1 / SHEET)).r; const long = max(texture(t, uv.mul(1 / SHEET).add(vec2(0.37, 0.11))).g, texture(t, vec2(way.mul(0.83).add(3.1), run.mul(0.61)).mul(1 / SHEET)).g.mul(smoothstep(0.42, 0.56, texture(N, vec2(0.71, run.mul(1 / 71))).r)));
  // the net lies in places, more under the wheels and at the edge; single cracks nearly everywhere, but not all the way alike
  const place = texture(N, uv.mul(vec2(1 / 26, 1 / 47))).r.mul(0.66).add(texture(N, uv.mul(1 / 5.7).add(0.3)).g.mul(0.34)); const tired = smoothstep(0.5, 0.1, abs(abs(way).sub(half * 0.6))).mul(0.05).add(smoothstep(half - 0.9, half, abs(way)).mul(0.07));
  const inNet = smoothstep(0.74 - 0.27 * cracks, 0.82 - 0.24 * cracks, place.add(tired)); const some = smoothstep(0.66 - 0.42 * cracks, 0.76 - 0.42 * cracks, texture(N, vec2(way.mul(1 / 60).add(0.2), run.mul(1 / 83))).r); const near = smoothstep(110, 25, away);
  const open = cracks > 0 ? max(net.mul(inNet).mul(0.85), long.mul(some)).mul(near) : float(0); const sunk = cracks > 0 ? inNet.mul(0.2) : float(0);      // from further off the net is only a darker place
  // mended: laid in with new tar at different times, a seam of bitumen round each
  const row = hash(floor(way.mul(1 / 2.15)).add(40)).mul(5); const q = uv.mul(vec2(1 / 2.15, 1 / 6.3)).add(vec2(0, row)); const cell = floor(q); const inside = fract(q); const h = hash(cell.x.mul(57).add(cell.y).add(900)); const h2 = hash(cell.x.mul(31).add(cell.y.mul(17)).add(77)); const wide = h2.mul(0.5).add(0.05);      // not all fill their field
  const rim = min(min(inside.x, inside.x.oneMinus()).mul(2.15), min(inside.y.sub(wide.mul(0.6)), inside.y.oneMinus().sub(wide.mul(0.4))).mul(6.3)).add(g.sub(1).mul(0.04)); const laid = step(1 - 0.42 * patches, h); const mended = laid.mul(smoothstep(0.03, 0.06, rim)); const seam = laid.mul(smoothstep(-0.02, 0.03, rim)).mul(smoothstep(0.12, 0.06, rim));
  const cracked = open.mul(mended.mul(0.85).oneMinus());
  // bright where wheels run, dark drops between them
  const lane = half * 0.48; const wheels = smoothstep(0, 0.42, abs(abs(abs(way).sub(lane)).sub(0.74))).oneMinus(); const oil = smoothstep(0.5, 0, abs(abs(way).sub(lane))).mul(smoothstep(0.35, 0.65, texture(N, vec2(way.mul(0.03), run.mul(1 / 43))).r)); const damp = smoothstep(0.66, 0.74, texture(N, uv.mul(vec2(1 / 40, 1 / 63))).r);
  const ragged = texture(N, vec2(run.mul(1 / 13), 0.17)).r.sub(0.5).mul(1.15).add(texture(N, vec2(run.mul(1 / 2.9), 0.6)).g.sub(0.5).mul(0.34)); const edge = max(ragged.add(0.16), 0).mul(shoulder * 0.95);
  // from the edge inwards: loose stones first, then only dust
  const drift = texture(N, uv.mul(vec2(1 / 3.1, 1 / 7.7))).r.mul(0.6).add(texture(N, uv.mul(1 / 0.9)).g.mul(0.4)); const inwards = abs(way).sub(half - 1.25 * shoulder).div(1.25 * shoulder + 0.01); const over = shoulder > 0 ? smoothstep(0.62, 0.95, inwards.mul(0.62).add(drift.mul(0.62))) : float(0);
  return { edge, over, open: cracked, rise: float(0).sub(cracked.mul(0.016)).add(mended.mul(0.007)).add(over.mul(0.008)),
    line: smoothstep(0.02, 0.2, texture(N, uv.mul(1 / 1.9)).g.mul(0.55).add(texture(N, uv.mul(vec2(1 / 7, 1 / 31))).r.mul(0.45)).sub(0.2 + 0.36 * lines)).mul(open.mul(0.8).oneMinus()).mul(mended.mul(patches * 0.8).oneMinus()),
    on(tar, photo) {
      const lit = photo.dot(vec3(0.2126, 0.7152, 0.0722)); const old = mix(tar, tar.mul(1.3), wheels.mul(0.5)).mul(oil.mul(0.24).oneMinus()).mul(damp.mul(0.2).oneMinus()).mul(sunk.oneMinus());
      const fresh = mix(color('#3D3D3C'), color('#555350'), h2).mul(lit.mul(0.4).add(0.6)); return mix(mix(old, fresh, mended.mul(0.86)), color('#1B1A19'), max(seam.mul(0.75), cracked.mul(0.86)));
    },
    /** gravel right beside the tar, thinning out into the ground of the land */
    strip: (earth, gravel) => { if (!(shoulder > 0)) return earth; const out = abs(way).sub(half); const reach = texture(N, vec2(run.mul(1 / 19), 0.8)).r.mul(1.7).add(0.35).mul(shoulder); return mix(gravel, earth, smoothstep(0, 1, out.add(drift.sub(0.5).mul(0.9)).div(reach.add(0.15)))); } };
}
/** What each number is where only some are given; wear: the one number for all of it (scenery.wear) */
export const roadOf = (s) => { const w = s.wear ?? 0.5; return { cracks: w, patches: w, lines: w * 0.8, shoulder: 0.5, ...s.road }; };
