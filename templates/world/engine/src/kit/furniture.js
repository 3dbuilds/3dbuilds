// What people put up beside a road: signs, a bench, a table, a board with a map, a litter bin, a milestone, timbers, snow poles. Made here out of planks, posts and plates; no files, one material, one picture call for all that is put together.
//   const set = furniture(ctx.mats, { plain: low }); set.bench(frame); set.sign(frame, { shows: 'parking' }); ctx.scene.add(set.mesh('lay-by'));
// frame: a THREE.Matrix4 of the spot: x to the right, y up, z back towards whoever comes; its zero lies on the ground. Legs and posts reach 30 centimetres into it, for ground that is not quite level.
// One set for each place, so that what is out of the picture is not drawn. plain: fewer edges, for weak devices.
import * as THREE from 'three/webgpu';
import { attribute, color, mix, normalWorldGeometry, positionWorld, smoothstep, texture, vec2 } from 'three/tsl';

export const PAINT = 0; export const WOOD = 1; export const STONE = 2;
export const COLORS = { white: '#E4E1D8', red: '#AE2F24', steel: '#868D91', dark: '#33393B', blue: '#1F5192', wood: '#7C634A', green: '#36523F', stone: '#BDB8AC', paper: '#DCD6BF', yellow: '#D9A62B' };
const UNDER = 0.3; const linear = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, new THREE.Color(v)]));
const chance = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A box with its edges taken off, as flat faces: { pos, nor } */
export function beam(w, h, d, cut) {
  const half = [w / 2, h / 2, d / 2]; const pos = []; const nor = []; const c = Math.min(cut, ...half.map((v) => v * 0.45));
  const face = (...p) => { const [a, b, q] = p.map((v) => new THREE.Vector3(...v)); const n = b.clone().sub(a).cross(q.clone().sub(a)).normalize(); if (n.dot(a.clone().add(b).add(q)) < 0) { p.reverse(); n.negate(); } for (let i = 2; i < p.length; i++) for (const v of [p[0], p[i - 1], p[i]]) { pos.push(...v); nor.push(n.x, n.y, n.z); } };
  // the corner on the sides s, moved in from every side but `on`
  const at = (s, on) => half.map((v, i) => s[i] * (i === on ? v : v - c)); const both = [-1, 1];
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3; const e = (a + 2) % 3; for (const s of both) { const q = (x, y) => { const v = []; v[a] = s; v[b] = x; v[e] = y; return at(v, a); }; face(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)); }
    if (c > 0) for (const x of both) for (const y of both) { const q = (s, on) => { const v = []; v[a] = s; v[b] = x; v[e] = y; return at(v, on); }; face(q(-1, b), q(1, b), q(1, e), q(-1, e)); } }
  if (c > 0) for (const x of both) for (const y of both) for (const z of both) face(at([x, y, z], 0), at([x, y, z], 1), at([x, y, z], 2)); return { pos, nor };
}
/** The corners of a plate with round corners */
const rounded = (w, h, r) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([x, y], k) => [0, 1, 2, 3].map((i) => { const t = (k + i / 3) * Math.PI / 2; return [x * (w / 2 - r) + Math.cos(t) * r, y * (h / 2 - r) + Math.sin(t) * r]; }));
const CHEVRON = [[-0.24, 0.3], [0.02, 0.3], [0.28, 0], [0.02, -0.3], [-0.24, -0.3], [0.02, 0]];
const P = [[[-0.14, -0.2], [-0.065, -0.2], [-0.065, 0.2], [-0.14, 0.2]], [[-0.065, 0.2], [0.05, 0.2], [0.11, 0.17], [0.14, 0.12], [0.14, 0.05], [0.11, 0], [0.05, -0.03], [-0.065, -0.03], [-0.065, 0.035], [0.035, 0.035], [0.065, 0.06], [0.065, 0.11], [0.035, 0.135], [-0.065, 0.135]]];
/** What a sign can show */
export const SHOWS = ['parking', 'left', 'right', 'bends', 'steep'];

const shared = new WeakMap();
/** The one material of all of it. mats: what createMaterials() gave */
export function furnitureMaterial(mats) {
  if (shared.has(mats)) return shared.get(mats); const { noise } = mats; const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide }); const g = attribute('grain', 'vec3'); const base = attribute('color', 'vec3'); const p = positionWorld; const up = smoothstep(0.4, 0.95, normalWorldGeometry.y);
  const wood = smoothstep(0.5, 0.6, g.z).mul(smoothstep(1.5, 1.4, g.z)); const stone = smoothstep(1.5, 1.6, g.z);
  // wood: rings drawn out along the plank, fine lines in them, and grey where rain and sun reach it
  const ring = texture(noise, vec2(g.x.mul(0.09), g.y.mul(1.7))).r; const line = texture(noise, vec2(g.x.mul(0.31), g.y.mul(9))).g; const plank = mix(base, color('#8E8980'), up.mul(0.45).add(0.12)).mul(ring.mul(0.75).add(0.6)).mul(line.mul(0.7).add(0.62));
  // paint: dust and rain marks; stone: speckles and lichen
  const mark = texture(noise, vec2(p.x.add(p.z).mul(0.9), p.y.mul(0.22))).r; const paint = base.mul(mark.mul(0.32).add(0.82)); const speck = texture(noise, vec2(p.x.add(p.z), p.y.add(p.z.mul(0.4))).mul(3.1)).g; const rock = base.mul(speck.mul(0.7).add(0.62));
  m.colorNode = mix(mix(paint, plank, wood), rock, stone); m.roughnessNode = mix(mix(mark.mul(0.25).add(0.42), 0.88, wood), 0.95, stone); m.name = 'furniture'; shared.set(mats, m); return m;
}

export function furniture(mats, { plain = false, seed = 1 } = {}) {
  const pos = []; const nor = []; const col = []; const grain = []; const rnd = chance(seed); const one = new THREE.Vector3(); let frame = new THREE.Matrix4(); const turn = new THREE.Matrix3(); const own = new THREE.Matrix4(); const all = new THREE.Matrix4(); const euler = new THREE.Euler();
  /** Puts a part, given about its own middle, at a place in the frame. look: [colour, WOOD | PAINT | STONE]; r: how it is turned, x, y, z */
  const add = (part, [name, kind = PAINT], [x, y, z], r = [0, 0, 0], along = 1) => {
    own.makeRotationFromEuler(euler.set(...r)).setPosition(x, y, z); all.multiplyMatrices(frame, own); turn.setFromMatrix4(all); const tone = kind === WOOD ? 0.8 + rnd() * 0.35 : 1; const c = linear[name]; const from = rnd() * 40; const [a, b] = [0, 1, 2].filter((i) => i !== along);
    for (let i = 0; i < part.pos.length; i += 3) { grain.push(part.pos[i + along] + from, part.pos[i + a] + part.pos[i + b] + from * 0.37, kind); one.set(part.pos[i], part.pos[i + 1], part.pos[i + 2]).applyMatrix4(all); pos.push(one.x, one.y, one.z); one.set(part.nor[i], part.nor[i + 1], part.nor[i + 2]).applyMatrix3(turn).normalize(); nor.push(one.x, one.y, one.z); col.push(c.r * tone, c.g * tone, c.b * tone); }
  };
  const taken = (g) => { const q = g.index ? g.toNonIndexed() : g; return { pos: q.attributes.position.array, nor: q.attributes.normal.array }; };
  const box = (w, h, d, look, at, r) => add(beam(w, h, d, plain ? 0 : look[1] === WOOD ? 0.008 : 0.004), look, at, r, [w, h, d].indexOf(Math.max(w, h, d)));
  const pole = (top, foot, h, look, at, r, sides = 12) => add(taken(new THREE.CylinderGeometry(top, foot, h, plain ? 6 : sides)), look, at, r, 1);
  const flat = (points, look, at, r) => add(taken(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))))), look, at, r, 0);
  const plate = (points, thick, look, at, r) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: false }); add(taken(g.translate(0, 0, -thick / 2)), look, at, r, 0); };
  const bolt = (at, r) => { if (!plain) pole(0.014, 0.014, 0.012, ['dark'], at, r, 6); };
  const wood = ['wood', WOOD]; const steel = ['steel']; const side = Math.PI / 2;
  // a tube in the ground with a cap, and what is written on both faces of the plate it carries
  const post = (h, r = 0.032, x = 0) => { pole(r, r, h + UNDER, steel, [x, (h - UNDER) / 2, 0]); pole(r + 0.004, r + 0.004, 0.03, ['dark'], [x, h, 0]); };
  const faces = (draw) => { for (const back of [0, 1]) draw(back ? -1 : 1, (points, look, y, off) => flat(points, look, [0, y, (back ? -1 : 1) * off], [0, back * Math.PI, 0])); };
  const kinds = {
    /** Bench to sit on, facing the way of x. long: metres */
    bench({ long = 1.8, back = true } = {}) {
      for (const s of [-1, 1]) { const z = s * (long / 2 - 0.28); box(0.07, 0.42 + UNDER, 0.06, ['dark'], [0.17, (0.42 - UNDER) / 2, z]); box(0.07, 0.42 + UNDER, 0.06, ['dark'], [-0.17, (0.42 - UNDER) / 2, z]); box(0.48, 0.05, 0.06, ['dark'], [0, 0.405, z]); if (back) box(0.05, 0.52, 0.055, ['dark'], [-0.265, 0.64, z], [0, 0, 0.2]); }
      for (const [k, x] of [-0.17, 0, 0.17].entries()) { box(0.15, 0.045, long + (k - 1) * 0.012, wood, [x, 0.455, 0]); for (const s of [-1, 1]) bolt([x, 0.48, s * (long / 2 - 0.28)]); }
      if (back) for (const y of [0.63, 0.81]) { const x = -0.235 - (y - 0.63) * 0.2; box(0.04, 0.14, long, wood, [x, y, 0], [0, 0, 0.2]); }
    },
    /** Table with a bench on both long sides, all of one piece */
    table({ long = 1.9 } = {}) {
      for (let k = 0; k < 5; k++) box(0.145, 0.045, long + (k % 2 ? 0.014 : -0.008), wood, [(k - 2) * 0.153, 0.75, 0]); for (const s of [-1, 1]) for (const k of [0, 1]) box(0.135, 0.045, long, wood, [s * (0.66 + k * 0.145), 0.45, 0]);
      for (const s of [-1, 1]) { const z = s * (long / 2 - 0.34); box(1.68, 0.1, 0.05, wood, [0, 0.375, z]); box(0.74, 0.09, 0.05, wood, [0, 0.682, z]); for (const q of [-1, 1]) { box(0.1, 1.13, 0.05, wood, [q * 0.44, 0.24, z + s * 0.052], [0, 0, q * 0.5]); for (const y of [0.375, 0.675]) bolt([q * (0.515 - (y - 0.15) * 0.546), y, z + s * 0.082], [side, 0, 0]); } box(0.05, 0.08, 0.62, wood, [0, 0.52, s * (long / 2 - 0.62)], [s * -0.42, 0, 0]); }
    },
    /** Board with a map under a small roof; it is read from the side of x. road: [[x, z] or [x, y, z] …], drawn on the map as it runs, with a red spot where one stands (here: 0 to 1 along it) */
    board({ road = null, here = 0 } = {}) {
      for (const s of [-1, 1]) { box(0.11, 2.15 + UNDER, 0.11, wood, [0, (2.15 - UNDER) / 2, s * 0.82]); box(0.09, 0.09, 0.42, wood, [0, 1.95, s * 0.68], [s * -0.7, 0, 0]); } box(0.1, 0.12, 2.0, wood, [0, 2.16, 0]);
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) box(0.2, 0.025, 2.2 - k * 0.012, wood, [s * (0.09 + k * 0.155), 2.30 - k * 0.075 + (k % 2) * 0.004, 0], [0, 0, s * -0.45]); box(0.09, 0.03, 2.22, wood, [0, 2.352, 0]);
      box(0.035, 1.06, 1.5, ['green'], [0, 1.32, 0]); for (const y of [0.8, 1.84]) box(0.06, 0.06, 1.54, wood, [0, y, 0]); const sheet = (w, h, look, y, z, off) => box(0.004, h, w, look, [0.018 + off, y, z]); sheet(1.36, 0.92, ['paper'], 1.32, 0, 0.002); sheet(1.36, 0.13, ['blue'], 1.715, 0, 0.005);
      if (!plain) { for (const [w, y] of [[0.3, 1.52], [0.34, 1.46], [0.27, 1.40], [0.33, 1.34], [0.22, 1.28]]) sheet(w, 0.016, ['steel'], y, -0.44 + (0.34 - w) / 2, 0.005); sheet(0.36, 0.26, ['green'], 1.06, -0.44, 0.005); sheet(0.55, 0.035, ['white'], 1.715, 0.3, 0.009); }
      // z runs to the left for whoever reads it
      sheet(0.88, 0.66, ['white'], 1.26, 0.19, 0.005); if (!(road?.length > 1)) return; const steps = plain ? 24 : 90; const line = Array.from({ length: steps }, (_, i) => { const p = road[Math.round((i / (steps - 1)) * (road.length - 1))]; return [p[0], p.at(-1)]; }); const low = [0, 1].map((k) => Math.min(...line.map((p) => p[k]))); const high = [0, 1].map((k) => Math.max(...line.map((p) => p[k])));
      const size = Math.min(0.76 / Math.max(1, high[0] - low[0]), 0.54 / Math.max(1, high[1] - low[1])); const on = ([x, z]) => [1.26 - (z - (low[1] + high[1]) / 2) * size, 0.19 - (x - (low[0] + high[0]) / 2) * size]; const spots = line.map(on);
      for (let i = 1; i < spots.length; i++) { const [a, b] = [spots[i - 1], spots[i]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-4) add(beam(0.003, 0.013, l + 0.008, 0), ['red'], [0.027, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [-Math.atan2(b[0] - a[0], b[1] - a[1]), 0, 0], 2); }
      const [y, z] = spots[Math.round(Math.min(1, Math.max(0, here)) * (spots.length - 1))]; pole(0.026, 0.026, 0.006, ['blue'], [0.03, y, z], [0, 0, side]);
    },
    /** Litter bin: staves round a can, under a lid on three stays */
    bin() {
      pole(0.2, 0.2, 0.74, ['dark'], [0, 0.44, 0]); const n = plain ? 8 : 15; for (let k = 0; k < n; k++) { const t = (k / n) * Math.PI * 2; box((Math.PI * 2 * 0.225) / n - 0.014, 0.74, 0.022, wood, [Math.sin(t) * 0.222, 0.46, Math.cos(t) * 0.222], [0, t, 0]); }
      for (const y of [0.2, 0.7]) pole(0.239, 0.239, 0.028, steel, [0, y, 0], undefined, 24); pole(0.05, 0.05, 0.4 + UNDER, steel, [0, (0.4 - UNDER) / 2, 0]); for (let k = 0; k < 3; k++) { const t = (k / 3) * Math.PI * 2 + 0.4; pole(0.009, 0.009, 0.26, steel, [Math.sin(t) * 0.19, 0.92, Math.cos(t) * 0.19], undefined, 6); }
      pole(0.262, 0.262, 0.02, ['green'], [0, 1.03, 0], undefined, 24); pole(0.07, 0.262, 0.07, ['green'], [0, 1.075, 0], undefined, 24);
    },
    /** Sign on a post, the same on both faces: shows: 'parking', 'left' or 'right' (arrow plates round a bend, as seen by whoever comes; the back points the other way round the same bend), 'bends', 'steep' */
    sign({ shows = 'parking', high } = {}) {
      if (!SHOWS.includes(shows)) throw new Error(`furniture: a sign cannot show "${shows}". There are: ${SHOWS.join(', ')}`); const arrow = shows === 'left' || shows === 'right'; const h = high ?? (arrow ? 1.5 : 2.1); const thick = 0.014; const off = thick / 2;
      if (shows === 'parking' || arrow) { const w = arrow ? 0.8 : 0.62; post(h + w / 2 + 0.02); const z = 0.045; const moved = frame; frame = frame.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, z)); plate(rounded(w, w, 0.05), thick, ['white'], [0, h, 0]);
        faces((s, face) => { if (!arrow) face(rounded(w - 0.05, w - 0.05, 0.035), ['blue'], h, off + 0.002); for (const q of arrow ? [CHEVRON.map(([x, y]) => [x * (shows === 'right' ? s : -s), y])] : P) face(q, [arrow ? 'red' : 'white'], h, off + 0.004); }); if (!plain) for (const y of [-0.2, 0.2]) box(0.09, 0.03, 0.05, steel, [0, h + y, -0.03]); frame = moved; return; }
      const tri = (r) => [90, 210, 330].flatMap((a) => [-1, 0, 1].map((k) => { const t = (a / 180) * Math.PI; const c = [Math.cos(t) * (r - 0.05), Math.sin(t) * (r - 0.05)]; const q = t + k * 0.9; return [c[0] + Math.cos(q) * 0.05, c[1] + Math.sin(q) * 0.05]; })); post(h + 0.5); const moved = frame; frame = frame.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.045)); plate(tri(0.52), thick, ['red'], [0, h, 0]);
      const thing = shows === 'steep' ? [[[-0.19, -0.13], [0.19, -0.13], [0.19, 0.06]]] : [[[-0.09, -0.15], [-0.04, -0.15], [-0.04, -0.05], [-0.09, -0.02]], [[-0.09, -0.02], [-0.04, -0.05], [0.07, 0.03], [0.02, 0.07]], [[0.02, 0.07], [0.07, 0.03], [0.07, 0.12], [0.02, 0.12]], [[-0.015, 0.11], [0.105, 0.11], [0.045, 0.2]]];
      flat(tri(0.41), ['white'], [0, h, off + 0.002]); for (const q of thing) flat(q, ['dark'], [0, h - 0.02, off + 0.004]); flat(tri(0.5), steel, [0, h, -off - 0.002]); frame = moved;
    },
    /** Milestone with a round head and a red band; bands: 1 or 2 */
    milestone({ bands = 1 } = {}) {
      const w = 0.32; const round = Array.from({ length: plain ? 5 : 11 }, (_, i) => { const t = (i / (plain ? 4 : 10)) * Math.PI; return [(Math.cos(t) * w) / 2, 0.62 + (Math.sin(t) * w) / 2]; }); plate([[-w / 2, -UNDER], [w / 2, -UNDER], ...round], 0.2, ['stone', STONE], [0, 0, 0]); for (let k = 0; k < bands; k++) box(w + 0.008, 0.07, 0.208, ['red'], [0, 0.58 - k * 0.12, 0]);
    },
    /** Timber lying on the ground across the way of x, to stop at, held by two pins */
    timber({ long = 2.6 } = {}) { pole(0.13, 0.135, long, wood, [0, 0.11, 0], [side, 0, 0], 10); for (const s of [-1, 1]) pole(0.014, 0.014, 0.3, steel, [0, 0.13, s * (long / 2 - 0.3)], undefined, 6); },
    /** Snow pole, red and black by turns, so that the road is found under snow */
    pole({ high = 2.6 } = {}) { const n = Math.round(high / 0.45); for (let k = 0; k < n; k++) pole(0.03, 0.03, high / n, [k % 2 ? 'red' : 'yellow'], [0, (k + 0.5) * (high / n), 0], undefined, 8); pole(0.03, 0.03, UNDER, ['dark'], [0, -UNDER / 2, 0], undefined, 8); },
  };
  const put = Object.fromEntries(Object.entries(kinds).map(([name, make]) => [name, (at, options) => { frame = at; make(options); return put; }]));
  /** Everything put so far as one mesh */
  put.mesh = (name = 'furniture') => { const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col], ['grain', grain]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); const m = new THREE.Mesh(g, furnitureMaterial(mats)); m.name = name; m.castShadow = m.receiveShadow = true; return m; };
  /** How many triangles that is */
  Object.defineProperty(put, 'triangles', { get: () => pos.length / 9 }); return put;
}
