// Guard rails and marker posts beside a long road, block by block.
//   rails: [{ from: 420, to: 560, side: 'right' }]     metres along the road from its start; left and right as seen from the start towards the end, whichever way one drives; or 'both'
//   posts: { every: 25, side: 'both', except: [{ from: 6, to: 46, side: 'right' }] }      a number alone is `every`; none where `except` says, a car park for one, nor on a side where a rail stands
// A rail is solid for whoever walks or rides, and a car scrapes along it (driving.js). Posts are only to look at. All of one block is one mesh in one material.
import * as THREE from 'three/webgpu';

const OUT = 0.4; const STEP = 4; const POST = 1.1;      // metres: from the edge of the paving to the rail, between two posts of the rail, from the edge to a marker post
const SIDES = { left: [-1], right: [1], both: [-1, 1] }; const sidesOf = (side = 'both', what) => { const s = SIDES[side]; if (!s) throw new Error(`${what}: side has to be 'left', 'right' or 'both', not ${JSON.stringify(side)}`); return s; };

/** What was asked for, each side for itself: [{ from, to, side: -1 | 1 }]. length: metres of road */
export function railsOf(rails, length, name = 'rails') {
  return rails.flatMap(({ from, to, side }, i) => { const what = `${name}[${i}]`; if (!(from >= 0 && to > from && to <= length + 1)) throw new Error(`${what}: from and to are metres along the road, 0 to ${Math.floor(length)}, and from is the smaller one`); return sidesOf(side, what).map((s) => ({ from, to: Math.min(to, length), side: s })); });
}
/** For driving.js: how far the middle of a car `wide` metres across may be from the line beside each rail */
export const railsToDrive = (list, half, wide = 1.76) => list.map((r) => [r.from, r.to, Math.max(0.5, half + OUT - 0.06 - wide / 2), r.side]);

/** Where the parts stand between two metres of the road: { rails: [{ side, at: [metres, …], first, last }], posts: [[metres, side], …] }. first, last: does the rail itself begin or end here, or only the block? */
export function planOf(list, posts, { from, to, start = 0, end = Infinity }) {
  const rails = list.filter((r) => r.from < to && r.to > from).map((r) => { const a = Math.max(r.from, from); const b = Math.min(r.to, to); const at = [a]; for (let m = Math.floor(a / STEP + 1) * STEP; m < b; m += STEP) if (m - a > 0.5 && b - m > 0.5) at.push(m); at.push(b); return { side: r.side, at, first: r.from >= from, last: r.to <= to }; });
  const { every = 0, side, except = [] } = typeof posts === 'number' ? { every: posts } : posts || {}; const out = []; const kept = railsOf(except, Infinity, 'posts.except');
  if (every > 0) for (let m = Math.ceil(Math.max(from, start) / every) * every; m < Math.min(to, end); m += every) for (const s of sidesOf(side, 'posts')) if (!list.some((r) => r.side === s && m > r.from - 2 && m < r.to + 2) && !kept.some((r) => r.side === s && m >= r.from && m <= r.to)) out.push([m, s]);
  return { rails, posts: out };
}

const [STEEL, WHITE, RED] = ['#8E969B', '#E4E0D4', '#B8382A'].map((c) => new THREE.Color(c).toArray());
const WAVE = [[0.44, 0], [0.5, 0.05], [0.56, 0.05], [0.6, 0.005], [0.64, 0.05], [0.7, 0.05], [0.76, 0]]; const FLAT = [[0.44, 0.03], [0.76, 0.03]];      // the bar in section: metres above the ground, and towards the road
const BOX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]];      // nobody sees one from below

/** One block's rails and posts as one shape. at(m), yaw(m), half(m): the road; high(x, z): the ground */
export function shapeOf(plan, { at, yaw, half, high, low = false }) {
  const pos = []; const nor = []; const col = []; const idx = [];
  const quad = (corners, n, c) => { const k = pos.length / 3; for (const p of corners) { pos.push(...p); nor.push(...n); col.push(...c); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  const frame = (m, side, out) => { const p = at(m); const a = yaw(m); const o = side * (half(m) + out); return { x: p[0] + Math.cos(a) * o, z: p[2] - Math.sin(a) * o, a }; };
  // a box standing upright: w across the road, d along it
  const box = (f, y, w, h, d, c) => { const [cs, sn] = [Math.cos(f.a), Math.sin(f.a)]; const put = (u, v, t) => [f.x + cs * u + sn * t, y + v, f.z - sn * u + cs * t];
    for (const [i, j, k] of BOX) { const [s, t] = j ? [[1, 0, 0], [0, 0, 1]] : [i ? [0, 0, 1] : [1, 0, 0], [0, 1, 0]]; const e = [i * w, j * h, k * d]; const flip = (s[1] * t[2] - s[2] * t[1]) * i + (s[2] * t[0] - s[0] * t[2]) * j + (s[0] * t[1] - s[1] * t[0]) * k < 0 ? -1 : 1;
      quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => put(...[0, 1, 2].map((n) => (e[n] + s[n] * [w, h, d][n] * p * flip + t[n] * [w, h, d][n] * q) / 2))), [cs * i + sn * k, j, cs * k - sn * i], c); } };
  for (const { side, at: ms, first, last } of plan.rails) {
    const wave = low ? FLAT : WAVE; const n = ms.length - 1;
    const spots = ms.map((m, i) => { const down = (first && i === 0) || (last && i === n); const f = frame(m, side, OUT + (down ? 0.35 : 0)); f.y = high(f.x, f.z) - (down ? 0.5 : 0); if (!down) box(frame(m, side, OUT + 0.09), f.y + 0.3, 0.1, 0.84, 0.1, STEEL); return f; });      // its ends go down into the ground
    const point = (f, [y, d]) => [f.x - Math.cos(f.a) * side * d, f.y + y, f.z + Math.sin(f.a) * side * d];
    for (let i = 0; i < n; i++) for (let k = 0; k + 1 < wave.length; k++) { const [f, g, u, v] = [spots[i], spots[i + 1], wave[k], wave[k + 1]]; const [h, e] = [v[0] - u[0], v[1] - u[1]]; const l = Math.hypot(h, e); const four = [point(f, u), point(g, u), point(g, v), point(f, v)]; quad(side > 0 ? four.reverse() : four, [(-Math.cos(f.a) * side * h) / l, -e / l, (Math.sin(f.a) * side * h) / l], STEEL); }
  }
  for (const [m, side] of plan.posts) { const f = frame(m, side, POST); const y = high(f.x, f.z); box(f, y + 0.4, 0.11, 0.95, 0.11, WHITE); box(f, y + 0.72, 0.118, 0.14, 0.118, RED); }
  const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', pos], ['normal', nor], ['color', col]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(idx); return g;
}

/** rails, posts, road: { at, yaw, half(m), length, start, end }. Returns null when there is nothing to put up, else { rails, triangles(block, low), join(things, { blocks, high, low }) }: the same things with rails and posts among them */
export function roadside({ rails = [], posts = 0, road }) {
  const list = railsOf(rails, road.length); const every = typeof posts === 'number' ? posts : posts?.every; if (posts && !(every >= 2)) throw new Error('posts: every has to be 2 metres or more'); if (posts?.side) sidesOf(posts.side, 'posts'); if (posts?.except) railsOf(posts.except, road.length, 'posts.except'); if (!list.length && !every) return null;
  const plan = (b) => planOf(list, posts, { from: b.from, to: b.to, start: road.start, end: road.end });
  const boxes = (p) => p.rails.flatMap(({ side, at }) => at.slice(1).map((m, i) => { const [a, b] = [at[i], m].map((q) => { const s = road.at(q); const t = road.yaw(q); const o = side * (road.half(q) + OUT); return [s[0] + Math.cos(t) * o, s[2] - Math.sin(t) * o]; }); const [dx, dz] = [b[0] - a[0], b[1] - a[1]]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.12, Math.hypot(dx, dz) / 2, Math.atan2(-dx, -dz)]; }));
  const triangles = (b, low) => { const p = plan(b); return p.posts.length * 20 + p.rails.reduce((s, r) => s + (r.at.length - 1) * (low ? 2 : 12) + (r.at.length - r.first - r.last) * 10, 0); };
  return {
    rails: list, plan, boxes, triangles,
    join(things, { blocks, high, low = false }) {
      const material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, metalness: 0, roughness: 0.6, side: THREE.DoubleSide });
      const meshOf = (p, name, ground = high) => { const m = new THREE.Mesh(shapeOf(p, { ...road, high: ground, low }), material); m.name = name; m.castShadow = !low; m.receiveShadow = true; m.geometry.computeBoundingSphere(); return m; };
      // one of it is drawn behind the loading picture, so that its program is ready before the first one comes (things.js)
      const one = meshOf({ rails: [], posts: [[road.start ?? 0, 1]] }, 'roadside', () => 0); one.scale.setScalar(1e-3); one.position.fromArray(road.at(road.start ?? 0)); things.samples?.add(one);
      return Object.assign(async (k, buffer) => {
        const had = await things(k, buffer); const p = plan(blocks[k]); if (!p.rails.length && !p.posts.length) return had; let mesh = null;
        // made once the block's own ground is there to stand on
        return { ...had, blocks: [...(had.blocks || []), ...boxes(p)], steps: [...(had.steps || []), () => { mesh = meshOf(p, `roadside-${k}`); had.object.add(mesh); }], dispose() { had.dispose?.(); mesh?.geometry.dispose(); } };
      }, things);
    },
  };
}
