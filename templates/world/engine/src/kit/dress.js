// Dresses a long road by the settings in change.json (`scenery`, settings.js): stones, grass and ridges out of the scans in public/kit, photographs for the ground, light for a clear sky.
// Banks and the mountains on the horizon were cut into the land (tools/long/cut_long.mjs): what stands here follows road.json, not change.json.
// Everything beside the road belongs to its block and comes and goes with it (long/scene.js), set on the fine heights of that block; ridges are there from the start. The same settings give the same stones.
// How a band, a group or a tuft is made: stones.js and grass.js. Those files, crag.js, cut.js, far.js, scans.js, heights.js, light.js and patches.js know nothing of settings, and a newer one can take the place of an older one.
import * as THREE from 'three/webgpu';
import { cameraPosition, color, float, length as away3, mix, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { BED, drowned } from '../country/lake.js';
import { COVERS, grows, stretchAt } from '../country/stretches.js';
import { seeded } from '../materials.js';
import { cragMaterial } from './crag.js';
import { cutBank, cutMaterial, fallenStones } from './cut.js';
import { BACK, banksOf, FOOT } from './cutting.js';
import { farLand } from './far.js';
import { tufts } from './grass.js';
import { EARTH, GRAVEL, shotsOf, TURF } from './ground.js';
import { fineHeights } from './heights.js';
import library from './library.json';
import { bounce, clearAir, cloudShade } from './light.js';
import { peakMaterial } from './peaks.js';
import { letGo, loadScans, scanMaterial, sheets, tuftMaterial } from './scans.js';
import { roadOf } from './road.js';
import { LANDS, MOST, SKIES, TRIES, lineLength } from './settings.js';
import { stones } from './stones.js';
import { gathers, outward, shrubPicture, strewn } from './verge.js';
import { reachOf, thinned, VERGE, vergeOf } from './verge-weight.js';

const PART = 100;                                        // metres of road that make one mesh of stone and one of grass
const GREY = new THREE.Color('#9E988C');                 // what the scans were evened out to
const RAD = Math.PI / 180;

/** Which scan serves for what in this land. Where the library has none that belongs there another of the same kind stands in; tools/materials/choose.mjs says which those are */
export function kindsFor(land, lib = library) {
  const pick = (role) => { const all = lib.materials.filter((m) => m.kind === 'rock' && m.serves.includes(role)); return all.find((m) => m.lands.includes(land)) || all[0]; }; const out = {};
  for (const role of ['wall', 'cliff', 'slab', 'block', 'round', 'flat']) out[role] = pick(role).id; const r = pick('rubble'); out.rubble = Array.from({ length: r.pieces }, (_, i) => `${r.id}${i}`); return out;
}

/** A wall of rock from the points of its line: a point every so many metres, higher in the middle, uneven along the top. → { line: [[x, z, height] …], at(share) → [x, z] } */
export function crestOf(points, height, rnd) {
  const all = lineLength(points); const at = (share) => { let d = share * all; for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d <= l || i === points.length - 1) return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l]; d -= l; } return points[0]; };
  const n = Math.max(4, Math.round(all / Math.max(8, height * 0.57))); return { at, line: Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const [x, z] = at(t); return [x, z, height * Math.max(0.16, Math.sin(Math.PI * (0.06 + 0.88 * t)) ** 0.7) * (0.84 + 0.16 * rnd())]; }) };
}

/** Loads what the scenery needs. road: road.json; at(m), yaw(m): the course; areas: corners of the lay-bys; water: { level, at, size } */
export async function openKit({ scenery: s, shade: paler = 1, road, c, at, yaw, half, length, areas = [], water = null, stretches, quality, photos: asked, base = import.meta.env.BASE_URL }) {
  const { tier, low } = quality; const land = LANDS[s.land]; const folder = `${base}kit/`; const photographs = s.ground !== false; const kinds = kindsFor(s.land);
  const [photos, scans, colour, relief] = await Promise.all([asked, loadScans({ folder, low }), photographs ? sheets(`${folder}ground-${low ? 'low' : 'high'}.webp`, true) : null, photographs && !low ? sheets(`${folder}ground-relief.webp`, false) : null]);
  const amount = { rock: s.rock?.amount ?? land.rock, grass: (s.grass?.amount ?? land.grass) * thinned(s) }; const seed = s.seed ?? 1; const spot = (m, right) => { const [x, y, z] = at(m); const a = yaw(m); return [x + Math.cos(a) * right, y, z - Math.sin(a) * right]; };
  const inside = (x, z, corners, room) => { let hit = false; let d = Infinity; for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) { const [[ax, az], [bx, bz]] = [corners[i], corners[j]]; if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit; const l = (bx - ax) ** 2 + (bz - az) ** 2 || 1; const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); d = Math.min(d, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t)); } return hit || d < room; };
  const taken = (x, z, room) => (c.index.near(x, z, room + 2)?.d ?? Infinity) < room || banked(x, z, 0.6) || areas.some((q) => inside(x, z, q, 2.5)) || (s.clear || []).some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
  const bankAt = banksOf(road.banks); const banked = (x, z, room) => { const n = road.banks && c.index.near(x, z, half + BACK + room + 1); return Boolean(n) && n.d < half + BACK + room && bankAt(n.run, n.side).on > 0.02; };
  const wet = (x, z, y) => Boolean(water) && y < water.level + 0.25 && Math.hypot(x - water.at[0], z - water.at[1]) < water.size;
  const verge = s.verge ? vergeOf(s) : null; const gravel = s.road ? roadOf(s).shoulder : 0;
  let mats = null;
  // the largest wall decides how large the pieces of its picture are: one stands a hundred metres from it, not before it
  const tall = Math.max(0, ...(s.rock?.ridges || []).map((r) => r.height)); const wide = Math.min(4.5, Math.max(1.3, tall / 21));
  const materials = (N) => { if (mats) return mats; const k = new THREE.Color(s.rock?.color || land.stone); const [a, b] = s.grass?.colors || land.tufts; const hex = (q) => `#${q.getHexString()}`; const tones = [hex(k.clone().multiplyScalar(0.9)), hex(k.clone().lerp(new THREE.Color('#FFFFFF'), 0.22)), hex(k.clone().lerp(new THREE.Color('#A8703C'), 0.5))]; const grown = { N, photos, low, tones, lying: land.lying, streak: land.rust };
    mats = { rock: scanMaterial(scans, { N, lying: land.lying, bright: vec3(k.r / GREY.r, k.g / GREY.g, k.b / GREY.b) }), crag: cragMaterial({ ...grown, split: 0.8 }), wall: tall ? cragMaterial({ ...grown, scale: wide, streak: land.rust * 0.9, bright: 1.15 }) : null, tuft: tuftMaterial(scans, { N, tones: [a, b], aged: s.grass?.colors ? `#${new THREE.Color(b).lerp(new THREE.Color(a), 0.5).multiplyScalar(0.8).getHexString()}` : land.aged }), shrub: verge?.shrubs > 0 ? tuftMaterial({ tufts: shrubPicture(low ? 128 : 256) }, { N, tones: verge.shrubColors || land.shrubs, aged: land.shrubs[0], wind: 0.015 }) : null, bank: null };
    if (road.banks && colour) {
      const lin = (q, by = 1) => [q.r * by, q.g * by, q.b * by]; const soil = new THREE.Color(land.soil); const cover = stretches?.length && COVERS[stretchAt(stretches, at(road.banks[0].from)[1]).cover]; const turf = cover && !cover.grass ? new THREE.Color(cover.color).multiplyScalar(1.5) : new THREE.Color(a).lerp(new THREE.Color(b), 0.4); const p = positionWorld.xz; const mid = texture(N, vec2(p.x.mul(0.8).add(p.y.mul(0.6)), p.y.mul(0.8).sub(p.x.mul(0.6))).mul(1 / 21));
      mats.bank = cutMaterial({ ...shotsOf({ colour, relief }), kinds: { gravel: GRAVEL, earth: EARTH, turf: TURF }, near: photos.near, N, mid, away: away3(positionWorld.sub(cameraPosition)), low, colours: { earth: lin(soil), red: [soil.r * 1.03, soil.g * 0.95, soil.b * 0.94], stones: lin(k, 0.68), turf: lin(turf, 0.62), fallen: lin(k.clone().lerp(soil, 0.35), 0.8) } }); }
    if (water) for (const m of [mats.rock, mats.crag, mats.wall]) if (m) { const w = drowned(water, float(0.5)); const deep = w.deep.mul(w.below); m.colorNode = mix(m.colorNode.mul(w.wet.mul(-0.45).add(1)), color(BED.deep), smoothstep(0, 0.75, deep)); }      // stone in the sea: dark and wet at the water, and swallowed by it like the bed (lake.js)
    return mats; };
  // triangles of a rock that has grown in one piece, near by (crag.js: columns and rows of a block)
  const [columns, rows] = low ? [3, 10] : [5, 18]; const heavy = ({ line, block: wide }) => (4 * columns * rows * lineLength(line)) / (wide * 1.1);
  /** The faces of the banks in one block, and what fell from them. They stand on the fine heights of this block and the two beside it, or one would see a gap where two blocks meet */
  async function faces(k, { from, to }, N, url) {
    const mine = (road.banks || []).filter((b) => b.from < to && b.to > from); if (!mine.length || !colour) return []; const { bank, rock } = materials(N); const only = [k - 1, k, k + 1].filter((q) => c.blocks[q]); const fine = await fineHeights({ url, road, low, only }); const high = (x, z) => fine.sample(x, z); const out = [];
    for (const [i, b] of mine.entries()) {
      const side = b.side === 'left' ? -1 : 1; const at_ = (m, o) => { const [x, , z] = spot(m, side * o); return [x, at(m)[1], z]; }; const on = (m) => bankAt(m, side).on; const o = { from: Math.max(from, b.from), to: Math.min(to, b.to), at: at_, half, toe: FOOT, cut: on, tier }; const rnd = seeded(seed * 401 + k * 37 + i * 11 + 2);
      out.push(cutBank({ ...o, high, material: bank }), fallenStones({ ...o, shape: scans.shape(kinds.rubble[4 % kinds.rubble.length], 1), material: rock, rnd, many: Math.round((o.to - o.from) * 0.5) }));
      const st = stones({ scans, mat: rock, tier, high, rnd, kinds }); st.bank({ from: o.from, to: o.to, spot: at_, yaw: (m) => yaw(m) + (side < 0 ? Math.PI : 0), half, foot: half + FOOT, cut: on, where: (m) => `bank${Math.floor(m / PART)}` }); if (st.pieces().length) out.push(st.finish()); }
    return out;
  }

  /** Stone and grass of one block. high: its fine heights; mine(x, z): does the point belong to it; trees: [[x, z] …] → { object, blocks, dispose } */
  async function block(k, { from, to }, { N, url, high, mine, trees = [], pause = async () => {} }) {
    const { rock, crag, tuft, shrub } = materials(N); const object = []; const blocks = []; const n = Math.max(1, Math.round((to - from) / PART)); const step = (to - from) / n;
    for (let j = 0; j < n; j++) {
      const rnd = seeded(seed * 7919 + k * 131 + j * 17 + 3); const [a, b] = [from + j * step, from + (j + 1) * step]; const st = stones({ scans, mat: rock, crags: crag, tier, high, rnd, kinds }); const here = (m) => m >= a && m < b;
      const free = (x, z, room) => mine(x, z) && !taken(x, z, room) && !wet(x, z, high(x, z) + 1) && !trees.some(([p, q]) => Math.abs(p - x) < 1.6 && Math.abs(q - z) < 1.6);
      const weight = () => st.pieces().reduce((sum, { name, size, list }) => sum + (list.length * scans.shape(name, size).index.count) / 3, 0) + st.rocks().reduce((sum, o) => sum + heavy(o), 0);
      const band = (x, z, off, long, tall, key) => st.band({ x, z, long, tall, count: Math.max(3, Math.round(long / 5)), key, where: j, shadow: off < 41, free, room: half + 5.5, roomUnder: half + 4 });
      for (const [i, q] of (s.rock?.outcrops || []).entries()) if (here(q.at)) { const [x, , z] = spot(q.at, q.side === 'left' ? -q.off : q.off); band(x, z, q.off, q.long, q.tall, 900 + i); }
      for (const q of s.rock?.views || []) if (here(q.at)) { const out = q.side === 'left' ? -1 : 1; const [x, , z] = spot(q.at, out * (half + 2)); const w = yaw(q.at); const [dx, dz] = q.look ? [q.look[0] - x, q.look[1] - z] : [Math.cos(w) * out, -Math.sin(w) * out]; const g = Math.atan2(dx, -dz) / RAD; st.frame({ x, z, list: [[g - 36, 13, 0.8, 4], [g - 27, 24, 1.5, 5], [g + 36, 12, 0.7, 3], [g + 28, 20, 1.3, 4]], free, room: half + 1.6, where: j }); }
      // stone in a bank only where the land really rises steeply right beside the road
      if (s.rock?.cuts !== false && amount.rock > 0) for (const out of [1, -1]) { const foot = half + 3.2; const own = (m, o) => { const [x, , z] = spot(m, o * out); return [x, high(x, z), z]; }; st.bank({ from: a, to: b, spot: own, yaw: (m) => yaw(m) + (out < 0 ? Math.PI : 0), half, foot, cut: (m) => { const [x, y, z] = own(m, foot + 2.5); return !free(x, z, foot) || bankAt(m, out).on ? 0 : Math.min(1, Math.max(0, (y - own(m, half)[1] - 0.8) / 1.4)); }, where: () => j }); }
      const most = weight() + MOST[tier] * amount.rock; const place = (least, wide, pow) => { const m = a + rnd() * step; const right = rnd() < 0.5 ? -1 : 1; const off = half + least + rnd() ** pow * wide; const [x, , z] = spot(m, right * off); return [x, z, off, m]; };
      const wanted = Math.round((step / PART) * amount.rock * 4 + rnd() - 0.5); for (let i = 0, tries = 0; i < wanted && tries < 30 && weight() < most * 0.75; tries++) { const [x, z, off, m] = place(14, 75, 1.2); if (!free(x, z, half + 12)) continue; const steep = st.down(x, z)[2]; if (steep < 0.14 || steep > 1.5 || (high(x, z) < at(m)[1] - 1 && rnd() < 0.4)) continue; band(x, z, off, 20 + rnd() * 26, 1.3 + rnd() * 1.5 + off / 45, k * 31 + j * 7 + i); i++; }
      const groups = Math.round((step / PART) * amount.rock * 14); for (let i = 0, tries = 0; i < groups && tries < 60 && weight() < most; tries++) { const [x, z, off] = place(5, 80, 1.5); if (!free(x, z, half + 4.5)) continue; const close = off < 32 && !low; st.group({ x, z, big: 0.4 + rnd() ** 2 * (0.9 + off / 45), count: 2 + Math.floor(rnd() * 4), head: [kinds.round, kinds.block, kinds.rubble[4 % kinds.rubble.length], kinds.flat][i % 4], where: j, fine: close && tier === 'high' ? 'first' : 'none', shadow: close }); i++; }
      // no wheel and no foot goes through what is higher than a step
      const e = new THREE.Euler(); const [p, q, z] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()]; for (const { name, size, list } of st.pieces()) for (const m of list) { m.decompose(p, q, z); const box = scans.shape(name, size).userData.box; if (box[1] * z.y < 0.75 || !c.index.near(p.x, p.z, 75)) continue; e.setFromQuaternion(q, 'YXZ'); blocks.push([p.x, p.z, box[0] * z.x * 0.4, box[2] * z.z * 0.4, e.y]); }
      for (const { line, deep } of st.rocks()) for (let i = 1; i < line.length; i++) { const [[x0, z0, h0], [x1, z1, h1]] = [line[i - 1], line[i]]; const [x, z] = [(x0 + x1) / 2, (z0 + z1) / 2]; if (Math.max(h0, h1) < 0.75 || !c.index.near(x, z, 75)) continue; blocks.push([x, z, Math.hypot(x1 - x0, z1 - z0) / 2, deep * 0.5, Math.atan2(-(z1 - z0), x1 - x0)]); }
      if (st.pieces().length || st.rocks().length) { const g = st.finish(verge && tier === 'high' ? { steps: () => [[55, 1, 0.55], [140, 2, 1.4]], levels: () => [[0, 0], [60, 1], [190, 2]] } : undefined); object.push(...g.children); /* where much stands beside the road, stone further off is coarser */ } await pause();
      if (amount.grass > 0) {
        const g = tufts({ mat: tuft, tier, high, rnd }); const m = (a + b) / 2; const mid = at(m); const fits = (x, z) => { if (!mine(x, z) || taken(x, z, half + 1.3)) return false; const y = high(x, z); return !wet(x, z, y) && grows(stretches, 'grass', y, rnd, 6) && Math.hypot(high(x + 1.5, z) - high(x - 1.5, z), high(x, z + 1.5) - high(x, z - 1.5)) < 2.6; };
        g.stretch({ at: mid, kind: k * 4 + j, areas: [{ tries: Math.round((TRIES[tier] * amount.grass * step) / PART), pick: () => { const w = a + rnd() * step; const o = half + 1.4 + rnd() ** 1.25 * (low ? 34 : 56); const [x, , z] = spot(w, rnd() < 0.5 ? -o : o); return [x, z, 0.02]; }, free: fits, size: [0.2, 0.42] }] });
        object.push(...g.all); await pause(); }
      if (verge || gravel > 0) {
        const T = VERGE[tier] || VERGE.low; const mid = at((a + b) / 2); const share = step / PART; const cover = (y) => COVERS[stretchAt(stretches, y).cover]; const spotOf = (least, reach) => { const o = half + least + outward(rnd(), reach); const [x, , z] = spot(a + rnd() * step, rnd() < 0.5 ? -o : o); return [x, z, o - half]; };
        const lean = (x, z) => Math.hypot(high(x + 1.5, z) - high(x - 1.5, z), high(x, z + 1.5) - high(x, z - 1.5)) / 3; const open = (x, z, room) => mine(x, z) && !taken(x, z, half + room) && !wet(x, z, high(x, z));
        if (verge?.grass > 0) {      // short tussocks and a few tall ones. On bare ground a few; none in snow
          const g = tufts({ mat: tuft, tier, high, rnd }); const fits = (x, z) => { if (!open(x, z, 0.75) || lean(x, z) > 0.95) return false; const c = cover(high(x, z)); return c.grass || (!c.deep && rnd() < 0.22); };
          g.stretch({ at: mid, kind: k * 4 + j + 1, seen: reachOf(low ? 70 : 130, verge.grass, 0.6), areas: [{ tries: Math.round(T.grass * verge.grass * share * 0.8), pick: () => { const [x, z, off] = spotOf(0.8, verge.reach); return [x, z, 0.16 * Math.exp(-off / 9)]; }, free: fits, size: [0.1, 0.2] }, { tries: Math.round(T.grass * verge.grass * share * 0.2), pick: () => { const [x, z] = spotOf(1.2, verge.reach); return [x, z, 0]; }, free: fits, size: [0.24, 0.4] }] }); object.push(...g.all); await pause(); }
        if (shrub) {
          const g = tufts({ mat: shrub, tier, high, rnd }); g.stretch({ at: mid, kind: k * 3 + j, seen: low ? 110 : 190, areas: [{ tries: Math.round(T.shrubs * verge.shrubs * share), pick: () => { const [x, z] = spotOf(2.2, verge.reach * 1.25); return gathers(x, z, 11, verge.shrubs) ? [x, z, 1] : null; }, free: (x, z) => open(x, z, 2) && lean(x, z) < 0.9 && !cover(high(x, z)).deep, size: [0.2, 0.34] }] }); object.push(...g.all); }
        const small = kinds.rubble.slice(0, 2).map((q) => scans.shape(q, 2)); const lay = (spots, o) => { spots.sort((p, q) => q[3] - p[3]); object.push(...strewn({ spots, shapes: small.slice(0, o.kinds), mat: rock, at: mid, rnd, low, ...o })); };
        if (verge?.stones > 0) { const spots = []; for (let i = Math.round(T.stones * verge.stones * share); i > 0; i--) { const [x, z] = spotOf(1.1, verge.reach); if (gathers(x, z, 29, verge.stones) && open(x, z, 0.9)) spots.push([x, high(x, z), z, 0.1 + rnd() ** 3 * 0.55]); } lay(spots, { kinds: 2, half: reachOf(55, verge.stones, 0.4), gone: reachOf(low ? 80 : 130, verge.stones, 0.4) }); }
        if (gravel > 0) { const spots = []; for (let i = Math.round(T.gravel * gravel * share); i > 0; i--) { const o = half - 0.35 + rnd() ** 1.6 * 1.9; const [x, , z] = spot(a + rnd() * step, rnd() < 0.5 ? -o : o); if (mine(x, z) && !banked(x, z, 0.4) && !areas.some((q) => inside(x, z, q, 1)) && (o > half || rnd() < 0.3)) spots.push([x, high(x, z), z, 0.035 + rnd() ** 2 * 0.1]); } lay(spots, { kinds: 1, half: reachOf(26, gravel, 0.5), gone: reachOf(low ? 30 : 48, gravel, 0.5) }); }
        await pause(); }
    }
    object.push(...await faces(k, { from, to }, N, url));
    return { object, blocks, dispose: () => letGo(object) };
  }

  /** The walls of rock, for the whole game. heightmap: the engine's, coarse where no block is */
  async function ridges({ url, N, heightmap }) {
    const all = new THREE.Group(); all.name = 'ridges'; const list = s.rock?.ridges || []; if (!list.length) return all; const { rock, wall } = materials(N); const { blocks } = c; const made = list.map((r, i) => ({ r, rnd: seeded(seed * 613 + i * 71 + 5), i })); for (const q of made) q.crest = crestOf(q.r.line, q.r.height, q.rnd);
    const near = blocks.map((b, k) => (made.some(({ crest }) => crest.line.some(([x, z]) => b.squares.some(([p, q]) => Math.abs((p + 0.5) * 16 - x) < 40 && Math.abs((q + 0.5) * 16 - z) < 40))) ? k : -1)).filter((k) => k >= 0);
    const fine = near.length ? await fineHeights({ url, road, low, only: near }) : null; const high = (x, z) => (fine?.here(x, z) ? fine : heightmap).sample(x, z);
    for (const { r, rnd, crest, i } of made) {
      const mid = crest.at(0.5); let { faces } = r; if (faces === undefined) { let best = Infinity; for (let m = 0; m < length; m += 12) { const p = at(m); const d = Math.hypot(p[0] - mid[0], p[2] - mid[1]); if (d < best) { best = d; faces = Math.atan2(p[0] - mid[0], -(p[2] - mid[1])) / RAD; } } }
      const st = stones({ scans, mat: rock, crags: wall, tier, high, rnd, kinds }); st.ridge({ line: crest.line, face: faces, where: `ridge${i}`, ...(r.hole && { hole: { at: crest.at(r.hole.along), up: r.hole.up, size: r.hole.size } }) }); const S = r.height / 96; const last = Math.max(900, 2600 * S); const g = st.finish({ steps: () => [[Math.max(120, 580 * S), 2, 5 * S], [last, 2, 1e9]], levels: () => (low ? [[0, 1], [Math.max(250, 900 * S), 2]] : [[0, 0], [Math.max(tier === 'high' ? 420 : 260, 700 * S), 1], [Math.max(800, 1800 * S), 2]]) }); all.add(...g.children); }
    return all;
  }

  /** One thing of each kind, too small to see, drawn behind the loading picture: its programs are ready when the first stone comes (warm.js) */
  function samples(N) {
    const { rock, crag, wall, bank, tuft, shrub } = materials(N); const g = scans.shape(kinds.rubble[0], 2).clone(); const n = g.attributes.position.count; for (const k of ['cave', 'cut', 'up', 'tall', 'run']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n), 1)); const out = []; for (const mat of [rock, crag, wall, bank]) for (const cast of low ? [false] : [false, true]) { if (!mat) continue; const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; m.scale.setScalar(1e-3); out.push(m); }
    if (amount.grass > 0) { const t = tufts({ mat: tuft, tier, high: () => 0, rnd: seeded(5) }); t.stretch({ at: [0, 0, 0], kind: 0, areas: [{ tries: 40, pick: () => [0, 0, 9] }] }); const m = t.all[0].levels[0].object; m.scale.setScalar(1e-3); out.push(m); }
    if (shrub) { const t = tufts({ mat: shrub, tier, high: () => 0, rnd: seeded(5) }); t.stretch({ at: [0, 0, 0], kind: 0, areas: [{ tries: 9, pick: () => [0, 0, 9] }] }); const m = t.all[0].levels[0].object; m.scale.setScalar(1e-3); out.push(m); }
    if (verge || gravel > 0) for (const l of strewn({ spots: [[0, 0, 0, 1]], shapes: [scans.shape(kinds.rubble[0], 2)], mat: rock, at: [0, 0, 0], rnd: seeded(5), half: 9, gone: 99, low })) { const m = l.levels[0].object; m.scale.setScalar(1e-3); out.push(m); }
    return out;
  }
  /** Light that belongs to the photographed sky, and clouds. start: where one begins */
  function daylight(scene, N) {
    if (s.sky) { const g = new THREE.Color('#8E8468').lerp(new THREE.Color(land.tufts[1]), 0.5); const w = SKIES[s.sky]; scene.add(bounce({ ground: `#${g.getHexString()}`, strength: (w.bounce ?? (low ? 0.5 : 0.62)) * paler })); clearAir(scene, w.air ? { blue: w.air } : {}); }
    const shade = s.clouds ?? (s.sky && SKIES[s.sky].clouds); const sun = shade && scene.children.find((q) => q.isDirectionalLight); if (!sun) return; const [x, , z] = at(Math.min(14, length)); const bright = [[x, z, 26], ...(s.rock?.views || []).map((q) => { const p = spot(q.at, 0); return [p[0], p[2], 24]; })].slice(0, 6);      // none on the start and on the places to look from
    cloudShade(sun, { N, size: 900, cover: shade, soft: 0.24, dark: s.clouds === undefined ? 0.42 : 0.3, clear: bright });
  }
  /** The mountains on the horizon. buffer: far-land.bin; material: the ground's; the engine's own land behind the near one makes room for them */
  function horizon({ buffer, material, scene, noise }) {
    const snowFrom = () => { const { snow } = s.far || {}; if (snow !== undefined) return at(0)[1] + snow; const deep = (stretches || []).filter((q) => q.cover === 'snow').map((q) => q.above); return deep.length ? Math.min(...deep) : Infinity; };
    const { lie, shape } = road.far; const [x0, z0, x1, z1] = road.box; const eyes = []; const step = Math.max(140, length / 26); for (let m = 0; m <= length; m += step) { const [x, y, z] = at(m); eyes.push([x, y + 8, z]); }
    const sea = water ? (x, y, z) => y < water.level - 0.5 && (water.size >= 5000 || Math.hypot(x - water.at[0], z - water.at[1]) < water.size) : () => false;
    const all = farLand({ lie, heights: new Int16Array(buffer), material: shape ? peakMaterial(material, { plain: material.cover, N: noise, stone: s.rock?.color || land.stone, low, snow: snowFrom() }) : material, tier, eyes, near: shape ? 14 : 36, keep: (x, y, z) => !(x > x0 + 220 && x < x1 - 220 && z > z0 + 220 && z < z1 - 220) && !sea(x, y, z) });
    const n = all.children[0]?.geometry.attributes.position.count; if (n) for (const [k, v] of [['way', 60], ['wide', 60], ['run', -99]]) { const own = new THREE.BufferAttribute(new Float32Array(n).fill(v), 1); for (const m of all.children) m.geometry.setAttribute(k, own); }      // the ground's material asks for them: no road here
    if (n && shape) {      // where the ground ends and the mountain begins: by how far off it is and how high it stands over the road
      const p = all.children[0].geometry.attributes.position; const foot = Math.min(...road.road.map((q) => q[1])); const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      const mount = new Float32Array(n); for (let i = 0; i < n; i++) { const off = Math.hypot(Math.max(x0 - p.getX(i), 0, p.getX(i) - x1), Math.max(z0 - p.getZ(i), 0, p.getZ(i) - z1)); mount[i] = ease(30, 380, off) * ease(-80, 120, p.getY(i) - foot); }
      const own = new THREE.BufferAttribute(mount, 1); for (const m of all.children) m.geometry.setAttribute('mount', own);
    }
    const rim = scene.getObjectByName('ground-beyond'); if (rim) rim.visible = false; scene.add(all); return all;
  }
  return { shots: { colour, relief }, colours: { grass: s.grass?.colors || land.tufts, stone: s.rock?.color || land.stone, wear: s.wear, road: s.road ? roadOf(s) : null }, block, ridges, samples, daylight, horizon, kinds };
}

/** The things of a long road (long/things.js) with the scenery among them. A block's stones are worked out when its fine heights are here, a little in every frame, and go with it */
export function dress(things, { kit, c, N, scene, long, url }) {
  const heightmap = long.heightmap; const mine = (k) => { const own = new Set(c.blocks[k].squares.map(([i, j]) => i * 65536 + j)); return (x, z) => own.has(Math.floor(x / 16) * 65536 + Math.floor(z / 16)); };
  things.samples?.add(...kit.samples(N)); kit.daylight(scene, N); kit.ridges({ url, N, heightmap }).then((g) => { if (g.children.length) scene.add(g); }, (e) => console.warn('ridges', e));
  return Object.assign(async (k, buffer) => {
    const trees = []; const f = new Float32Array(buffer); for (let i = 0; i < f.length; i += 6) if (f[i] === 0) trees.push([f[i + 1], f[i + 3]]);
    const had = await things(k, buffer); const until = performance.now() + 20000; while (!heightmap.here(...c.blocks[k].squares[0].map((v) => v * 16 + 8)) && performance.now() < until) await new Promise((ok) => setTimeout(ok, 30));
    if (!heightmap.here(...c.blocks[k].squares[0].map((v) => v * 16 + 8))) return had;      // it has gone again
    const more = await kit.block(k, c.blocks[k], { N, url, high: (x, z) => heightmap.sample(x, z), mine: mine(k), trees, pause: () => new Promise((ok) => setTimeout(ok)) }); had.object.add(...more.object);
    return { ...had, blocks: [...(had.blocks || []), ...more.blocks], dispose() { had.dispose?.(); more.dispose(); } };
  }, things);
}


