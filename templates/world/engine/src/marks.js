// Marks of wear and weather: water streaks under a ledge, rust below a pipe, damp rising from the ground, stains, moss, cracks, and what
// feet, tyres and tracked vehicles leave in snow, sand and mud. One picture for all of them (mask and relief, no colour), so a landmark
// can put down thousands: one draw for each of its two kinds, darkening and pale. They take the light of the surface they lie on.
//   const marks = await world.marks();                              loads the picture the first time
//   marks.add('streaks', [{ at: [x, y, z], normal: [nx, ny, nz], w: 1.4, h: 2, turn: 0, strength: 0.6, color: '#3a3226', flip: true }])
//       on a wall, `at` is the middle of the TOP edge for what runs down (streaks, drips, rust) and of the BOTTOM edge for `damp`;
//       everything else has its middle there. w, h: metres.
//   marks.ground('stain', [{ x, z, w, h, yaw, strength, color }])    lies on the ground and follows it
//   marks.along('tyre', [[x, z], ...], { width: 0.12, strength })    one after the other along a path: tyre, belt, skidoo, skis, churned
//   marks.along('boots', [[x, z], ...], { strength, color, relief })  one print for each step, eight different ones, no two alike; pits that show
//       by their light and shade: keep the colour close to the ground's. deep: true in snow, with a bluish colour
//   marks.scatter('streaks', wall, { every: 1.6, seed: 1, ... })     a line of them under a ledge: wall = { from: [x, y, z], to: [x, y, z], normal }
//   marks.update()                                                   after the last add
// pale: true (salt, lime, snow, dust) lightens instead of darkening. relief: how deep it looks in low sun, 0 to 1 (prints and tracks have it).
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, float, length, mix, positionWorld, smoothstep, texture, vec2, vec3, varying } from 'three/tsl';
import { pieces, seeded, steps } from './marks-layout.js';

export const KINDS = ['streaks', 'streaks2', 'damp', 'drip', 'drip2', 'runs', 'stain', 'moss', 'crack', 'boots', 'tyre', 'skidoo', 'belt', 'skis', 'churned', 'flakes'];
const RELIEF = { boots: 0.8, tyre: 0.7, skidoo: 0.8, belt: 0.9, skis: 0.5, churned: 0.8, crack: 0.5, flakes: 0.5 };       // the rest are flat
const HANG = new Set(['streaks', 'streaks2', 'drip', 'drip2', 'runs']); const RISE = new Set(['damp']);
const LONG = { tyre: 4, skidoo: 1.6, belt: 1.1, skis: 2, churned: 1.2 };                                            // length of one picture for each metre of its width

export function createMarks(scene, heightmap, map, { sun, sunLight = float(1), far = 90 } = {}) {
  map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; const COLS = 4; const PAD = 0.012; const lists = { dark: [], pale: [] }; const meshes = [];
  const make = (pale) => {
    const m = pale ? new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.95 }) : new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true });
    m.polygonOffset = true; m.polygonOffsetFactor = -3; m.polygonOffsetUnits = -3; if (!pale) m.fog = false;
    const at = varying(attribute('cell', 'vec2')); const look = varying(attribute('look', 'vec3')); const tint = varying(attribute('tint', 'vec3')); const px = varying(attribute('sideways', 'vec3')); const py = varying(attribute('upwards', 'vec3'));
    const s = texture(map, at); const away = length(positionWorld.sub(cameraPosition)); const seen = smoothstep(far * 0.55, far, away).oneMinus(); const mask = s.r.mul(look.x).mul(seen).clamp(0, 1);
    // relief: the slope of the mark against the sun. Along the surface only, so it is strong in low sun and gone at noon
    const slope = vec2(s.g.sub(0.5), s.b.sub(0.5)).mul(2); const lit = sun.dot(px).mul(slope.x).add(sun.dot(py).mul(slope.y)).mul(look.y).mul(seen).mul(sunLight);
    if (pale) { m.colorNode = tint.mul(float(1).add(lit.mul(0.8))); m.opacityNode = mask; } else { m.colorNode = mix(vec3(1), tint, mask).mul(float(1).add(lit.mul(1.6)).clamp(0.35, 1.9)); m.opacityNode = float(1); }
    return m;
  };
  const mats = {};
  // one flat or draped piece: corners (or a grid of points), cell, colour
  const put = (list, kind, grid, nx, nz, { strength = 0.7, color = '#2b241b', relief, flip = false, part }, X, Y) => list.push({ grid, nx, nz, part, cell: KINDS.indexOf(kind), strength, color, relief: relief ?? RELIEF[kind] ?? 0, flip, X, Y });
  const known = (kind) => { if (!KINDS.includes(kind)) throw new Error(`marks: no kind "${kind}", there are ${KINDS.join(', ')}`); }; const which = (o) => (o.pale ? lists.pale : lists.dark);
  const draped = (kind, o, corner) => {      // a grid laid on the ground; corner(u, v) → [x, z], u to the right, v ahead, both 0..1
    const [w, h] = [o.w, o.h]; const nx = Math.min(12, Math.max(1, Math.ceil(w / 0.4))); const nz = Math.min(12, Math.max(1, Math.ceil(h / 0.4))); const g = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = corner(i / nx, j / nz); g.push(x, (o.y ?? heightmap.ground(x, z, o.near)) + 0.018, z); }
    const a = corner(0, 0); const b = corner(1, 0); const c = corner(0, 1); const n = (p, q) => new THREE.Vector3(q[0] - p[0], 0, q[1] - p[1]).normalize(); put(which(o), kind, g, nx, nz, o, n(a, b), n(a, c));
  };
  const N = new THREE.Vector3(); const R = new THREE.Vector3(); const U = new THREE.Vector3(); const UP = new THREE.Vector3(0, 1, 0);
  const api = {
    kinds: KINDS, count: () => lists.dark.length + lists.pale.length,
    add(kind, items) {
      known(kind); for (const o of [items].flat()) {
        N.set(...o.normal).normalize(); R.crossVectors(Math.abs(N.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : UP, N).normalize(); U.crossVectors(N, R).normalize(); if (o.turn) { R.applyAxisAngle(N, o.turn); U.applyAxisAngle(N, o.turn); }
        const lift = HANG.has(kind) ? [-1, 0] : RISE.has(kind) ? [0, 1] : [-0.5, 0.5]; const g = [];
        for (const v of lift) for (const u of [-0.5, 0.5]) for (let k = 0; k < 3; k++) g.push(o.at[k] + N.getComponent(k) * 0.006 + R.getComponent(k) * u * o.w + U.getComponent(k) * v * o.h);
        put(which(o), kind, g, 1, 1, o, R.clone(), U.clone());
      } return api;
    },
    ground(kind, items) { known(kind); for (const o of [items].flat()) { const c = Math.cos(o.yaw || 0); const s = Math.sin(o.yaw || 0); const q = { h: o.w, ...o }; draped(kind, q, (u, v) => { const a = (u - 0.5) * q.w; const b = (v - 0.5) * q.h; return [q.x + a * c - b * s, q.z - a * s - b * c]; }); } return api; },
    along(kind, path, o) {
      known(kind);
      if (kind === 'boots') {      // deep: true for snow: larger, deeper, without the pattern of the sole
        const deep = o.deep ? 1 : 0; const max = o.strength ?? 0.7; const relief = o.relief ?? (deep ? 1.3 : RELIEF.boots);
        return api.ground(kind, steps(path, { seed: o.seed }).map((p) => { const n = deep && p.which < 2 ? p.which + 2 : p.which; const size = p.size * (deep ? 1.16 : 1);
          return { ...o, x: p.x, z: p.z, yaw: p.yaw, w: 0.2 * size, h: 0.4 * size, flip: !p.left, part: [n % 4, Math.floor(n / 4), 4, 2], strength: max * (0.5 + 0.5 * p.k) * (deep ? 1.9 : 1), relief: relief * (0.35 + 0.65 * p.k) }; }));
      }
      const w = o.width; const list = pieces(path, w * (LONG[kind] || 1)); const right = list.map((p) => [Math.cos(p.yaw), -Math.sin(p.yaw)]);
      list.forEach((p, i) => {      // the joints share their direction, so a bend has no gaps
        const j = (k) => { const a = right[Math.max(0, Math.min(list.length - 1, k - 1))]; const b = right[Math.min(list.length - 1, k)]; const x = a[0] + b[0]; const z = a[1] + b[1]; const l = Math.hypot(x, z) || 1; return [x / l, z / l]; }; const r0 = j(i); const r1 = j(i + 1);
        draped(kind, { ...o, w, h: p.l }, (u, v) => { const e = (u - 0.5) * w; return [p.a[0] + (p.b[0] - p.a[0]) * v + (r0[0] + (r1[0] - r0[0]) * v) * e, p.a[1] + (p.b[1] - p.a[1]) * v + (r0[1] + (r1[1] - r0[1]) * v) * e]; });
      }); return api;
    },
    scatter(kind, wall, { every = 1.5, seed = 1, w = [0.8, 1.8], h = [0.6, 2], strength = [0.3, 0.75], ...o } = {}) {
      const rnd = seeded(seed); const d = wall.to.map((v, k) => v - wall.from[k]); const L = Math.hypot(...d); const pick = (r) => (Array.isArray(r) ? r[0] + (r[1] - r[0]) * rnd() : r); const items = [];
      for (let s = every * rnd(); s < L; s += every * (0.5 + rnd())) { const ww = pick(w); if (s < ww / 2 || s > L - ww / 2) continue; items.push({ ...o, at: wall.from.map((v, k) => v + (d[k] * s) / L), normal: wall.normal, w: ww, h: pick(h), strength: pick(strength), flip: rnd() < 0.5 }); }
      return api.add(kind, items);
    },
    clear() { lists.dark.length = lists.pale.length = 0; api.update(); },
    update() {
      for (const o of meshes) { scene.remove(o); o.geometry.dispose(); } meshes.length = 0; const c = new THREE.Color();
      for (const [name, list] of Object.entries(lists)) {
        if (!list.length) continue; mats[name] ||= make(name === 'pale');
        const cells = new Map(); for (const q of list) { const k = `${Math.floor(q.grid[0] / 60)},${Math.floor(q.grid[2] / 60)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(q); }
        for (const items of cells.values()) {
          const pos = []; const cell = []; const look = []; const tint = []; const X = []; const Y = []; const nor = []; const idx = [];
          for (const q of items) {
            const base = pos.length / 3; const cx = q.cell % COLS; const cy = Math.floor(q.cell / COLS); c.set(q.color); const n = N.crossVectors(q.X, q.Y); pos.push(...q.grid);
            for (let j = 0; j <= q.nz; j++) for (let i = 0; i <= q.nx; i++) { const u = PAD + (1 - 2 * PAD) * (q.flip ? 1 - i / q.nx : i / q.nx); const v = PAD + (1 - 2 * PAD) * (j / q.nz); const [px, py, across, up] = q.part || [0, 0, 1, 1]; cell.push((cx + (px + u) / across) / COLS, 1 - (cy + 1 - (py + v) / up) / COLS); look.push(q.strength, q.relief, 0); tint.push(c.r, c.g, c.b); const f = q.flip ? -1 : 1; X.push(q.X.x * f, q.X.y * f, q.X.z * f); Y.push(q.Y.x, q.Y.y, q.Y.z); nor.push(n.x, n.y, n.z); }
            for (let j = 0; j < q.nz; j++) for (let i = 0; i < q.nx; i++) { const a = base + j * (q.nx + 1) + i; idx.push(a, a + 1, a + q.nx + 1, a + 1, a + q.nx + 2, a + q.nx + 1); }
          }
          const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', pos, 3], ['normal', nor, 3], ['cell', cell, 2], ['look', look, 3], ['tint', tint, 3], ['sideways', X, 3], ['upwards', Y, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(idx); g.computeBoundingSphere();
          const o = new THREE.Mesh(g, mats[name]); o.name = 'marks'; o.renderOrder = 1; o.receiveShadow = name === 'pale'; scene.add(o); meshes.push(o);
        }
      }
      return api;
    },
  };
  return api;
}
