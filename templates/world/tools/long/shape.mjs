// The land and the road of a long way out of numbers alone: land/shape.json. For a made-up land without writing a function; real heights come from files instead.
//   node tools/long/shape.mjs <land folder>       checks shape.json, writes route.json and heights.mjs beside it. Then cut the land as always (cut_long.mjs, or make_ground)
// shape.json, metres, x to the east, z to the south, heights above the sea:
//   { "road":  { "corners": [[x, z], …], "radius": 45 },        where the road turns, from start to end, and how wide its bends are
//               or { "from": [x, z], "to": [x, z], "bends": 6, "apart": 44, "wide": 120 }       from here to there, with so many hairpins: metres between two legs, and from one side of them to the other. Optional too:
//               "before": metres of road before the first hairpin (the hairpins lie in the middle if left out), "first": "left" or "right", "sway": 0 to 1, how much the road swings where it has no hairpins (0.5), "radius"
//     "points": [[x, z, height], …],                            how high the land is at some places; between them it runs evenly. Put some beside the road, on both sides
//     "pass":  { "top": 1420, "start": 1330, "end": 1180, "up": "left", "rise": 160, "steep": 0.6, "fall": 70 },
//               or instead of points: the mountain the road crosses. Heights of the road at its highest place, its start and its end (start or end left out: it is the pass itself). up: the side on which the mountain goes on rising, "left", "right" or "both", as one goes
//               along; rise: by how many metres, steep: how fast, 1 is 45 degrees; fall: how many metres the other side goes down. at: 0 to 1, where on the way the pass lies; left out, the road is as steep on both sides of it
//     "hills": { "height": 30, "wide": 420 }, "rocks": { "height": 14, "wide": 90 },      waves in the land, broad ones and rugged ones; both optional
//     "peaks": [{ "at": [x, z], "height": 140, "wide": 500 }],  single mountains on top of it, optional
//     "coast": { "line": [[x, z], …], "land": "left", "cliff": 18, "deep": 25 },          the shore: on which side of the line the land lies as one goes along it, how high it stands over the sea there, how deep the sea is. Optional
//     "calm": 45, "seed": 1 }                                   metres beside the road without hills and rocks; another number, other hills
// With a coast the sea itself is level.water in change.json: { "altitude": 0, "at": [a point on the coast], "size": 9000 }
import { readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const pair = (p, n = 2) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);
/** What is wrong with a shape.json, in words */
export function shapeFaults(s) {
  const out = []; const known = { road: 1, points: 1, pass: 1, hills: 1, rocks: 1, peaks: 1, coast: 1, calm: 1, seed: 1 }; for (const k of Object.keys(s)) if (!known[k]) out.push(`"${k}" is not known`);
  const w = s.road; const way = w && (w.from !== undefined || w.to !== undefined || w.bends !== undefined); const within = (v, a, b) => v === undefined || (Number.isFinite(v) && v >= a && v <= b);
  if (way) {
    const before = out.length; for (const k of Object.keys(w)) if (!['from', 'to', 'bends', 'apart', 'wide', 'before', 'first', 'sway', 'radius'].includes(k)) out.push(k === 'corners' ? 'road: either corners, or from and to' : `road.${k} is not known together with from and to`); for (const k of ['from', 'to']) if (!pair(w[k])) out.push(`road.${k}: a point [x, z]`);
    if (!(within(w.bends, 0, 30) && Number.isInteger(w.bends ?? 0))) out.push('road.bends: a whole number, 0 to 30'); for (const [k, a, b] of [['apart', 28, 200], ['wide', 70, 500], ['before', 0, 20000], ['sway', 0, 1]]) if (!within(w[k], a, b)) out.push(`road.${k}: ${a} to ${b}`); if (w.first !== undefined && !['left', 'right'].includes(w.first)) out.push('road.first: "left" or "right"');
    if (out.length === before) { const { far, room, n, apart, start } = lie(w); const most = Math.floor((far - 2 * LEAST) / apart); if (far < 200) out.push('road: from and to must lie at least 200 metres apart'); else if (n * apart > room) out.push(`road.bends: ${n} hairpins ${apart} metres apart need ${n * apart + 2 * LEAST} metres between from and to, there are ${Math.round(far)}: at most ${Math.max(0, most)} bends, or put them closer (apart), or from and to further from each other`); else if (n && (start < LEAST || start + n * apart > far - LEAST)) out.push(`road.before: ${LEAST} to ${Math.round(far - LEAST - n * apart)} with these hairpins`); }
  } else if (!(w?.corners?.length >= 2 && w.corners.every((p) => pair(p)))) out.push('road.corners: at least two points [x, z]; or from, to and bends'); if (s.road?.radius !== undefined && !(s.road.radius >= 14 && s.road.radius <= 400)) out.push('road.radius: 14 to 400');
  const q = s.pass; if (!(q && s.points === undefined) && !(s.points?.length >= 1 && s.points.every((p) => pair(p, 3)))) out.push('points: at least one [x, z, height]; or pass');
  if (q !== undefined) {
    const before = out.length; if (typeof q !== 'object' || !q) { out.push('pass: a group, such as { "top": 1420, "start": 1330, "end": 1180, "up": "left" }'); return out; }
    for (const k of Object.keys(q)) if (!['top', 'start', 'end', 'at', 'up', 'rise', 'steep', 'fall'].includes(k)) out.push(`pass.${k} is not known`); if (!Number.isFinite(q.top)) out.push('pass.top: metres above the sea'); for (const k of ['start', 'end']) if (q[k] !== undefined && !(Number.isFinite(q[k]) && q[k] <= q.top)) out.push(`pass.${k}: metres above the sea, not higher than top`);
    for (const [k, a, b] of [['at', 0, 1], ['rise', 0, 1500], ['steep', 0.1, 1.5], ['fall', 0, 800]]) if (!within(q[k], a, b)) out.push(`pass.${k}: ${a} to ${b}`); if (q.up !== undefined && !['left', 'right', 'both'].includes(q.up)) out.push('pass.up: "left", "right" or "both"');
    if (out.length === before && !out.length) { let road; try { road = routeOf(s.road); } catch { return out; } const long = metres(road); for (const [part, high, share] of [['from its start to the pass', q.top - (q.start ?? q.top), passAt(q)], ['from the pass to its end', q.top - (q.end ?? q.top), 1 - passAt(q)]]) { const on = long * share; const up = high / Math.max(1, on); if (high < 1 || up <= MOST) continue;
      const more = high / 0.09 - on; out.push(`pass: ${part} the road has ${Math.round(on)} metres for ${Math.round(high)} metres of height, ${Math.round(up * 100)} in 100; a road stays under ${MOST * 100}. ${way ? `About ${Math.max(1, Math.ceil(more / ((w.wide ?? WIDE) + (w.apart ?? APART) * 0.6)))} more bends, or wider ones (road.wide),` : 'Lead it across the slope in more turns (road.from, to and bends do that by themselves),'} or less height`); }
      if (!way && crosses(road)) out.push('pass: the road turns so far round that it has no left and right side any more; use road.from, to and bends, or points'); }
  }
  for (const k of ['hills', 'rocks']) if (s[k] && !(s[k].height >= 0 && s[k].wide >= 20)) out.push(`${k}: height 0 or more, wide 20 or more`);
  (s.peaks || []).forEach((p, i) => { if (!(pair(p.at) && Number.isFinite(p.height) && p.wide >= 20)) out.push(`peaks[${i}]: at [x, z], height, wide (20 or more)`); });
  if (s.coast && !(s.coast.line?.length >= 2 && s.coast.line.every((p) => pair(p)) && ['left', 'right'].includes(s.coast.land) && (s.coast.cliff ?? 0) >= 0 && (s.coast.deep ?? 1) > 0)) out.push('coast: line of two or more points, land "left" or "right", cliff 0 or more, deep more than 0'); return out;
}
const LEAST = 80; const APART = 44; const WIDE = 120; const MOST = 0.12;      // metres of road at both ends without hairpins; what is taken if nothing is said; the steepest a road may be
const metres = (line) => line.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
const chance = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** How a road with from and to lies: far: metres from one to the other; start: where on that line its first hairpin leg begins */
function lie({ from, to, bends: n = 0, apart = APART, before }) { const far = Math.hypot(to[0] - from[0], to[1] - from[1]); return { far, n, apart, room: far - 2 * LEAST, start: before ?? (far - n * apart) / 2 }; }
/** The corners of a road with from and to, [x, z] or [x, z, radius of the bend]; axis: the same without its hairpins, the line that has a mountain on one side and the valley on the other */
export function cornersOf(road, axis = false) {
  if (road.corners) return road.corners; const { from, to, wide = WIDE, first = 'right', sway = 0.5 } = road; const { far, n, apart, start } = lie(road); const [ax, az] = [(to[0] - from[0]) / far, (to[1] - from[1]) / far]; const spot = (s, right) => [from[0] + ax * s - az * right, from[1] + az * s + ax * right];
  const rnd = chance(Math.round(far * 7 + n * 131)); let turn = first === 'right' ? 1 : -1;
  // where it has no hairpins it swings a little from side to side
  const swing = (a, b) => { const k = Math.floor((b - a) / 230); const each = (b - a) / (k + 1); return Array.from({ length: k }, (_, i) => [...spot(a + each * (i + 1 + (rnd() - 0.5) * 0.45), (i % 2 ? 1 : -1) * Math.min(80, each * 0.24) * sway * 2 * (0.4 + rnd() * 0.6)), 220]); };
  if (!n) return [from, ...swing(0, far), to]; const end = start + n * apart; const legs = []; const before = swing(0, start - 40); const after = swing(end + 40, far);
  for (let i = 0; i <= n; i++) { const s = start + i * apart; const half = () => (wide / 2) * (0.86 + rnd() * 0.14); if (i) legs.push(spot(s, legs.side)); if (i < n) { legs.side = turn * half(); legs.push(spot(s, legs.side)); turn = -turn; } }
  return [from, ...before, spot(start, 0), ...(axis ? [] : legs), spot(end, 0), ...after, to];
}
/** Does a road, led on straight at both ends, cross itself? */
function crosses(road) {
  const on = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [b[0] + ((b[0] - a[0]) / l) * 4000, b[1] + ((b[1] - a[1]) / l) * 4000]; }; const line = road.filter((_, i) => i % 5 === 0 || i === road.length - 1); const all = [on(line[1], line[0]), ...line, on(line.at(-2), line.at(-1))]; const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 1; i < all.length; i++) for (let j = i + 2; j < all.length; j++) { const [a, b, c, d] = [all[i - 1], all[i], all[j - 1], all[j]]; if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) return true; } return false;
}
/** Where on the way the pass lies, 0 to 1: as steep before it as behind it, if nothing is said */
const passAt = ({ top, start = top, end = top, at }) => at ?? (top - start) / Math.max(1e-6, top - start + top - end);
/** Heights the road should have, every 16 metres: [[x, z, height] …]; evenly up to the pass and down from it, round at the top */
export function heightsOf(road, { top, start = top, end = top, ...q }) {
  const at = passAt({ top, start, end, ...q }); const run = [0]; for (let i = 1; i < road.length; i++) run.push(run[i - 1] + Math.hypot(road[i][0] - road[i - 1][0], road[i][1] - road[i - 1][1])); const long = run.at(-1);
  const plain = (m) => { const t = Math.min(1, Math.max(0, m / long)); return t < at ? start + ((top - start) * t) / at : top - ((top - end) * (t - at)) / Math.max(1e-6, 1 - at); }; const out = [];
  for (let i = 0; i < road.length; i += 4) { let y = 0; for (let k = -4; k <= 4; k++) y += plain(run[i] + k * 12); out.push([...road[i], y / 9]); } return out;
}
/** The road through the corners with round bends, a point every 4 metres */
export function routeOf({ radius = 45, ...given }) {
  const corners = cornersOf(given);
  const line = [corners[0]]; for (let i = 1; i < corners.length - 1; i++) {
    const [a, c, b] = [corners[i - 1], corners[i], corners[i + 1]]; const la = Math.hypot(a[0] - c[0], a[1] - c[1]); const lb = Math.hypot(b[0] - c[0], b[1] - c[1]); const u = [(a[0] - c[0]) / la, (a[1] - c[1]) / la]; const v = [(b[0] - c[0]) / lb, (b[1] - c[1]) / lb]; const half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2; if (half > 1.55) { line.push([c[0], c[1]]); continue; }
    const t = Math.min((c[2] ?? radius) / Math.tan(half), la * 0.48, lb * 0.48); const R = t * Math.tan(half); if (R < 12) throw new Error(`road.corners[${i}] at ${c.slice(0, 2).map(Math.round).join(', ')}: this turn is too tight for the length before and after it; ${given.corners ? 'move the corners apart' : 'make road.apart or road.wide larger'}`); const m = Math.hypot(u[0] + v[0], u[1] + v[1]); const o = [c[0] + ((u[0] + v[0]) / m) * (R / Math.sin(half)), c[1] + ((u[1] + v[1]) / m) * (R / Math.sin(half))];
    const w = Math.atan2(c[1] + u[1] * t - o[1], c[0] + u[0] * t - o[0]); let turn = Math.atan2(c[1] + v[1] * t - o[1], c[0] + v[0] * t - o[0]) - w; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); for (let k = 0; k <= 30; k++) line.push([o[0] + R * Math.cos(w + (turn * k) / 30), o[1] + R * Math.sin(w + (turn * k) / 30)]); }
  line.push(corners.at(-1)); const even = [line[0]]; let left = 4; for (let i = 1; i < line.length; i++) { let [x, z] = line[i - 1]; const [bx, bz] = line[i]; let l = Math.hypot(bx - x, bz - z); while (l >= left) { x += ((bx - x) * left) / l; z += ((bz - z) * left) / l; even.push([x, z]); l -= left; left = 4; } left -= l; }
  let road = even; for (let turn = 0; turn < 2; turn++) road = road.map((_, i) => { const n = Math.min(3, i, road.length - 1 - i); let x = 0; let z = 0; for (let k = -n; k <= n; k++) { x += road[i + k][0]; z += road[i + k][1]; } return [x / (2 * n + 1), z / (2 * n + 1)]; }); return road.map((p) => p.map((v) => Math.round(v * 10) / 10));
}
/** shape.json → (x, z) => metres above the sea */
export function landOf(s) {
  const bad = shapeFaults(s); if (bad.length) throw new Error(`shape.json: ${bad.join('; ')}`); const seed = s.seed ?? 1; const calm = s.calm ?? 45;
  const dot = (i, j) => { let h = Math.imul(i + seed * 101, 374761393) ^ Math.imul(j - seed * 37, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return (((h ^ (h >>> 16)) >>> 0) / 4294967295) * 2 - 1; };
  const soft = (x, z) => { const i = Math.floor(x); const j = Math.floor(z); const u = ease(0, 1, x - i); const v = ease(0, 1, z - j); return (dot(i, j) * (1 - u) + dot(i + 1, j) * u) * (1 - v) + (dot(i, j + 1) * (1 - u) + dot(i + 1, j + 1) * u) * v; };
  const sum = (x, z) => soft(x, z) + 0.45 * soft(x * 2.1 + 5, z * 2.1) + 0.2 * soft(x * 4.3, z * 4.3 + 9); const ridge = (x, z) => { let t = 0; let a = 0.55; for (let k = 0; k < 4; k++) { t += a * (1 - Math.sqrt(soft(x + 7.3 * k, z - 3.1 * k) ** 2 + 0.012)) ** 2; [x, z] = [x * 2.03 + z * 0.31, z * 2.03 - x * 0.15]; a *= 0.45; } return t; };
  const toLine = (line, x, z, on = false) => { let best = { d: Infinity }; for (let i = 1; i < line.length; i++) { const [ax, az] = line[i - 1]; const [bx, bz] = line[i]; const l = (bx - ax) ** 2 + (bz - az) ** 2; let t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l; t = Math.max(on && i === 1 ? -1e9 : 0, Math.min(on && i === line.length - 1 ? 1e9 : 1, t)); const d = Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t); if (d < best.d - 1e-9) best = { d, side: (bx - ax) * (z - az) - (bz - az) * (x - ax) }; } return best; };
  const road = routeOf(s.road).filter((_, i, all) => i % 4 === 0 || i === all.length - 1); const { coast } = s;
  // the mountain of a pass: on one side of the road it goes on rising, on the other it falls. Between hairpins neither: there the land leads from leg to leg
  const { pass } = s; const line = new Float64Array(pass ? heightsOf(routeOf(s.road), pass).flat() : []); const { up = 'left', rise = 160, steep: fast = 0.6, fall = 70 } = pass || {}; const ways = s.road.from ? lie(s.road) : null; const field = ways?.n ? (s.road.wide ?? WIDE) / 2 : 0;
  const axis = pass && routeOf({ radius: s.road.radius, ...(ways ? { corners: cornersOf(s.road, true) } : s.road) }).filter((_, i, all) => i % 4 === 0 || i === all.length - 1); const go = (much, slope, d) => (much > 0 ? much * (1 - Math.exp((-d * slope) / much)) : 0);
  const mountain = (x, z, away) => {
    const { d, side } = toLine(axis, x, z, true); const loose = ease(25, 320, away); let far = (side > 0 ? d : -d) + loose * (70 * soft(x / 260 + 11, z / 260) + 26 * soft(x / 90, z / 90 + 7));      // away from the road the foot of the mountain wanders, or it would run on as straight as a ruler beyond both ends
    let clear = 10; if (field) { const { from, to } = s.road; const on = ((x - from[0]) * (to[0] - from[0]) + (z - from[1]) * (to[1] - from[1])) / ways.far; const last = ways.start + ways.n * ways.apart; clear += field * ease(ways.start - 300, ways.start - 10, on) * (1 - ease(last + 10, last + 300, on)); }
    const off = Math.max(0, Math.abs(far) - clear); const near = ease(0, 40, off); return up === 'both' || (far > 0) === (up === 'right') ? go(rise, fast, off) * near : -go(fall, 0.45, off) * near;
  };
  return (x, z) => {
    const away = toLine(road, x, z).d; const wild = ease(calm * 0.6, calm * 2.2, away); let w = 0; let y = 0; for (const [a, b, h] of s.points || []) { const q = 1 / ((x - a) ** 2 + (z - b) ** 2 + 400) ** 1.5; w += q; y += q * h; } for (let i = 0; i < line.length; i += 3) { const dx = x - line[i]; const dz = z - line[i + 1]; const k = dx * dx + dz * dz + 400; const q = 1 / (k * Math.sqrt(k)); w += q; y += q * line[i + 2]; } y /= w; if (pass) y += mountain(x, z, away);
    if (s.hills) y += s.hills.height * sum(x / s.hills.wide, z / s.hills.wide) * wild; if (s.rocks) y += s.rocks.height * 1.6 * ridge(x / s.rocks.wide, z / s.rocks.wide / 1.4) * wild; for (const p of s.peaks || []) { const d = Math.hypot(x - p.at[0], z - p.at[1]) / p.wide; if (d < 1) y += p.height * (1 - ease(0, 1, d)) * (0.75 + 0.45 * ridge(x / 170, z / 170)); }
    if (!coast) return y; const c = toLine(coast.line, x, z, true); const d = c.d * (c.side > 0 === (coast.land === 'right') ? 1 : -1) + 16 * soft(x / 74, z / 74) + 6 * soft(x / 21, z / 21) + 2 * soft(x / 7, z / 7); const cliff = coast.cliff ?? 0; const top = cliff * (0.7 + 0.5 * soft(x / 130 + 3, z / 130)); const deep = coast.deep ?? 20;
    if (d < 0) return -Math.min(deep, 0.8 + -d * 0.22); const steep = cliff ? 5 + cliff * 0.45 : 60; const edge = (top + 1.4 * soft(x / 9, z / 9)) * ease(0, steep, d) + d * 0.02; return edge + (Math.max(y, edge) - edge) * ease(steep * 0.6, steep + 70, d);
  };
}
/** The same, read from a file: export default landFrom(new URL('./shape.json', import.meta.url)) */
export const landFrom = (file) => landOf(JSON.parse(readFileSync(file, 'utf8')));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('usage: node tools/long/shape.mjs <land folder>'); const dir = resolve(process.argv[2]); const s = JSON.parse(readFileSync(join(dir, 'shape.json'), 'utf8')); const high = landOf(s); const points = routeOf(s.road);
    writeFileSync(join(dir, 'route.json'), `${JSON.stringify({ routes: [{ id: 0, points }] })}\n`); const here = relative(dir, fileURLToPath(import.meta.url)).split(sep).join('/');
    writeFileSync(join(dir, 'heights.mjs'), `// Written by tools/long/shape.mjs: the land is what shape.json says.\nimport { landFrom } from '${here}';\n\nexport default landFrom(new URL('./shape.json', import.meta.url));\n`);
    const y = points.map((p) => high(...p)); const long = points.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0); console.log(`${Math.round(long)} metres of road, the land under it between ${Math.round(Math.min(...y))} and ${Math.round(Math.max(...y))} metres. Now cut it.`); if (s.road.bends) console.log(`${s.road.bends} hairpins: set level.grade (8 to 10) in change.json, the steepest the road may be, or the cutter evens out too little between them.`); if (s.coast && Math.min(...y) < 2) { console.error('The road comes too close to the sea or into it: move coast.line or road.corners.'); process.exitCode = 1; }
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
