// The visitors' scalps under their hair and hats. When a figure is thinned out (lighten.js), hair and hat sink in between the points that
// are left, and the skin right below came through like a bald patch. So the skin that hair or hat covers is drawn in towards the middle of
// the head first. Works on the visitors' own texture layout (TILE in tools/blender/build_walkers.py): the tile says what a point belongs to.
// Only those: other people's models are called 'walker' too, but their texture is laid out in another way.
export const isVisitor = (file) => /(^|\/)people\/v1\/[^/]+\.glb$/.test(file);
const TILE = { head: [512, 0, 384, 704], skin: [0, 512, 320, 320], hair: [512, 704, 320, 320], hat: [320, 704, 192, 128] };
const EDGE = { seen: [0.014, 0.034], guess: [0.02, 0.045] };              // metres, with and without the texture at hand
export const partOf = (u, v) => { for (const k in TILE) { const [x, y, w, h] = TILE[k]; if (u * 1024 >= x && u * 1024 <= x + w && v * 1024 >= y && v * 1024 <= y + h) return k; } return null; };

// where the hair in the texture is see-through: (u, v) => true. Null where the picture cannot be read; then the whole hair mesh counts
export function seeThrough(image) {
  try {
    const [x, y, w, h] = TILE.hair; const k = image.width / 1024; const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(image, x * k, y * k, w * k, h * k, 0, 0, w, h); const { data } = g.getImageData(0, 0, w, h);
    return (u, v) => { const a = Math.floor(u * 1024 - x); const b = Math.floor(v * 1024 - y); return a >= 0 && b >= 0 && a < w && b < h && data[(b * w + a) * 4 + 3] < 107; };      // the same limit as alphaTest in character.js
  } catch { return null; }
}

const at = { u: 0, v: 0 };               // where in the triangle the last ray went through
// distance along the ray from o in direction d to the triangle a b c, or 0
export function hit(o, d, p, a, b, c) {
  const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]; const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
  const q = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]]; const det = e1[0] * q[0] + e1[1] * q[1] + e1[2] * q[2]; if (Math.abs(det) < 1e-12) return 0;
  const t = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]]; const u = (t[0] * q[0] + t[1] * q[1] + t[2] * q[2]) / det; if (u < 0 || u > 1) return 0;
  const r = [t[1] * e1[2] - t[2] * e1[1], t[2] * e1[0] - t[0] * e1[2], t[0] * e1[1] - t[1] * e1[0]]; const v = (d[0] * r[0] + d[1] * r[1] + d[2] * r[2]) / det; if (v < 0 || u + v > 1) return 0; at.u = u; at.v = v;
  return Math.max(0, (e2[0] * r[0] + e2[1] * r[1] + e2[2] * r[2]) / det);
}

// the head: its middle, its top, and which part of the figure every point belongs to
function headOf(pos, uv) {
  const part = []; for (let i = 0; i < uv.length / 2; i++) part.push(partOf(uv[i * 2], uv[i * 2 + 1]));
  let top = -Infinity; let x = 0; let z = 0; let n = 0; const skin = (i) => part[i] === 'head' || part[i] === 'skin';
  for (let i = 0; i < part.length; i++) if (skin(i)) top = Math.max(top, pos[i * 3 + 1]);
  for (let i = 0; i < part.length; i++) if (skin(i) && pos[i * 3 + 1] > top - 0.12) { x += pos[i * 3]; z += pos[i * 3 + 2]; n++; }
  return { mid: [x / n, top - 0.1, z / n], top, part, skin };
}

// the head and what lies over it: `covered` tells whether hair or hat lies beyond a distance
export function cover(pos, uv, index, clear = null) {
  const { mid, top, part, skin } = headOf(pos, uv); const over = []; for (let i = 0; i < index.length; i += 3) if (part[index[i]] === 'hair' || part[index[i]] === 'hat') over.push(index[i] * 3, index[i + 1] * 3, index[i + 2] * 3);
  // each triangle's middle direction and how wide it looks from there, so that a ray tests only the few it can meet
  const see = new Float32Array(over.length / 3 * 4); for (let i = 0, k = 0; i < over.length; i += 3, k += 4) {
    const v = [0, 1, 2].map((c) => { const w = [0, 1, 2].map((a) => pos[over[i + c] + a] - mid[a]); const l = Math.hypot(...w) || 1; return w.map((e) => e / l); });
    const m = [0, 1, 2].map((a) => v[0][a] + v[1][a] + v[2][a]); const l = Math.hypot(...m); if (l < 0.5) { see[k + 3] = -2; continue; }
    for (let a = 0; a < 3; a++) see[k + a] = m[a] / l; see[k + 3] = Math.min(...v.map((w) => w[0] * see[k] + w[1] * see[k + 1] + w[2] * see[k + 2])) - 1e-4;
  }
  // sorted by height angle, so that a ray looks only at the triangles of its own band
  const BANDS = 36; const band = (e) => Math.min(BANDS - 1, Math.max(0, Math.floor((e / Math.PI + 0.5) * BANDS))); const bands = Array.from({ length: BANDS }, () => []);
  for (let k = 0; k < see.length; k += 4) {
    if (see[k + 3] < 0) { for (const l of bands) l.push(k); continue; }
    const e = Math.asin(Math.max(-1, Math.min(1, see[k + 1]))); const w = Math.acos(Math.min(1, see[k + 3])) + 1e-3; for (let i = band(e - w); i <= band(e + w); i++) bands[i].push(k);
  }
  /** is there hair or hat farther out than `r` in direction d? */
  const covered = (d, r) => { const [x, y, z] = d; for (const k of bands[band(Math.asin(Math.max(-1, Math.min(1, y))))]) {
    if (x * see[k] + y * see[k + 1] + z * see[k + 2] < see[k + 3]) continue; const i = k / 4 * 3; if (hit(mid, d, pos, over[i], over[i + 1], over[i + 2]) <= r) continue;
    if (clear) { const [a, b, c] = [over[i] / 3 * 2, over[i + 1] / 3 * 2, over[i + 2] / 3 * 2]; const w = 1 - at.u - at.v; if (clear(uv[a] * w + uv[b] * at.u + uv[c] * at.v, uv[a + 1] * w + uv[b + 1] * at.u + uv[c + 1] * at.v)) continue; }
    return true;
  } return false; };
  return { mid, top, part, skin, covered };
}

// draws the covered scalp in by `depth` metres; points at the edge of the hair, the face and the ears stay where they are. Returns how many moved
export function tuckScalp(pos, uv, index, depth, clear = null) {
  const { mid, top, skin, part, covered } = cover(pos, uv, index, clear); if (!part.includes('hair')) return 0;
  const key = (i) => `${Math.round(pos[i * 3] * 1e5)},${Math.round(pos[i * 3 + 1] * 1e5)},${Math.round(pos[i * 3 + 2] * 1e5)}`;      // points doubled along texture seams move together
  const spots = new Map();
  for (let i = 0; i < part.length; i++) {
    if (!skin(i) || pos[i * 3 + 1] < top - 0.2) continue; const k = key(i); if (spots.has(k)) { spots.get(k).ids.push(i); continue; }
    const d = [pos[i * 3] - mid[0], pos[i * 3 + 1] - mid[1], pos[i * 3 + 2] - mid[2]]; const r = Math.hypot(...d); const u = d.map((c) => c / r);
    const face = u[2] > 0.55 && d[1] < 0.035;
    spots.set(k, { ids: [i], u, r, under: !face && covered(u, r - 0.004) });
  }
  // little by little from the hairline: nothing within edge[0] of skin that is out in the open, all of it from edge[1]. The hair's own mesh is
  // wider than the hair one sees, so without the texture the hairline is only a guess
  const edge = clear ? EDGE.seen : EDGE.guess;
  const inner = [...spots.values()].filter((s) => s.under); const open = [...spots.values()].filter((s) => !s.under).map((s) => s.u.map((c) => c * s.r)); let moved = 0;
  for (const s of inner) {
    const [x, y, z] = s.u.map((c) => c * s.r); let q = edge[1] * edge[1]; for (const o of open) { const h = (x - o[0]) * (x - o[0]) + (y - o[1]) * (y - o[1]) + (z - o[2]) * (z - o[2]); if (h < q) q = h; }
    const d = Math.sqrt(q);
    const k = Math.min(1, Math.max(0, (d - edge[0]) / (edge[1] - edge[0]))); if (!k) continue; moved++;
    const r = Math.max(0.02, s.r - depth * k); for (const i of s.ids) for (let c = 0; c < 3; c++) pos[i * 3 + c] = mid[c] + s.u[c] * r;
  }
  return moved;
}

// the points of the face, from the chin to the brows, and of the hair over the forehead (1) that stay when a figure is thinned out: a few points
// less there and the mouth goes crooked and the forehead comes through the hairline
export function facePoints(pos, uv, index) {
  const { mid, top, part, skin } = headOf(pos, uv); const keep = new Uint8Array(pos.length / 3); let faces = 0;
  for (let i = 0; i < keep.length; i++)
    if (skin(i) && pos[i * 3 + 2] > mid[2] + 0.035 && pos[i * 3 + 1] > mid[1] - 0.16 && pos[i * 3 + 1] < mid[1] + 0.03) keep[i] = 1;
    else if (part[i] === 'hair' && pos[i * 3 + 2] > mid[2] + 0.045 && pos[i * 3 + 1] > mid[1] && pos[i * 3 + 1] < top + 0.02) keep[i] = 1;
  for (let i = 0; i < index.length; i += 3) if (keep[index[i]] && keep[index[i + 1]] && keep[index[i + 2]]) faces++;
  return { keep, faces };
}
