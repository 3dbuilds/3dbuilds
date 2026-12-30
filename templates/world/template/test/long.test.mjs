// A long way in pieces (engine/src/long): whichever blocks are there, the ground has no gap.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { blockSheet, cut, farSheet, FAR, roadIndex } from '../../engine/src/long/cut.js';

// a mountain road with hairpins, about four kilometres
export const hairpins = () => { const p = []; const legs = 8; for (let k = 0; k < legs; k++) { const z = -520 + k * 140; const dir = k % 2 ? -1 : 1; for (let q = 0; q <= 60; q++) p.push([dir * (-240 + q * 8), 0, z + 30 * Math.sin(q / 9)]); for (let q = 1; q < 12 && k < legs - 1; q++) { const a = (q / 12) * Math.PI; p.push([dir * (240 + 55 * Math.sin(a)), 0, z + 30 * Math.sin(60 / 9) + 70 - 70 * Math.cos(a)]); } } return p; };
const road = hairpins(); const box = [-7 * FAR, -12 * FAR, 7 * FAR, 12 * FAR]; const c = cut(road, { box });

test('the nearest point of the road is found, at every bend', () => {
  const { near } = roadIndex(road); for (let n = 0; n < 400; n++) { const x = Math.sin(n * 7.1) * 300; const z = Math.sin(n * 3.3) * 600; let d = Infinity; for (let i = 0; i < road.length - 1; i++) { const [ax, , az] = road[i]; const ux = road[i + 1][0] - ax; const uz = road[i + 1][2] - az; const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); }
    const f = near(x, z); if (d > 96) assert.equal(f, null); else assert.ok(Math.abs(f.d - d) < 1e-6, `${x},${z}: ${f?.d} is not ${d}`); }
});
test('every square near the road belongs to one block, and each block is a stretch of about 400 metres', () => {
  assert.ok(c.blocks.length > 8); const all = c.blocks.flatMap((b) => b.squares.map(String)); assert.equal(new Set(all).size, all.length); for (const b of c.blocks) { assert.ok(b.squares.length > 60 && b.squares.length < 400); assert.ok(b.to - b.from > 300 && b.to - b.from < 500); }
});
test('no gap: whichever blocks are fine and whichever coarse, every edge belongs to two triangles, except along the outer rim', () => {
  const far = farSheet(c); const fine = c.blocks.map((_, k) => blockSheet(c, k)); let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let round = 0; round < 12; round++) {
    const here = c.blocks.map(() => (round === 0 ? false : round === 1 ? true : rnd() < 0.5)); const edges = new Map(); let area = 0;
    const add = (s, from, count, tag) => { const name = (i) => (s.mid.has(i) ? `${tag}${i}` : `${s.points[i * 2]},${s.points[i * 2 + 1]}`); for (let i = from; i < from + count; i += 3) { const [p, q, r] = [s.index[i], s.index[i + 1], s.index[i + 2]]; const P = s.points; const a = ((P[r * 2] - P[p * 2]) * (P[q * 2 + 1] - P[p * 2 + 1]) - (P[q * 2] - P[p * 2]) * (P[r * 2 + 1] - P[p * 2 + 1])) / 2; assert.ok(a > 0, 'every triangle faces up'); area += a; for (const [u, v] of [[p, q], [q, r], [r, p]]) { const [m, n] = [name(u), name(v)]; const k = m < n ? `${m}|${n}` : `${n}|${m}`; edges.set(k, (edges.get(k) || 0) + 1); } } };
    add(far, ...far.rest, 'f'); here.forEach((is, k) => (is ? add(fine[k], 0, fine[k].index.length, `b${k}-`) : add(far, ...far.ranges[k], 'f')));
    const rim = (n) => { const [x, z] = n.split(',').map(Number); return [x === box[0] && 1, x === box[2] && 2, z === box[1] && 3, z === box[3] && 4].filter(Boolean); };
    const open = [...edges].filter(([k, n]) => { if (n === 2) return false; const [a, b] = k.split('|').map(rim); return !(n === 1 && a.some((s) => b.includes(s))); });
    assert.equal(open.length, 0, `round ${round}: ${open.length} open edges, such as ${open.slice(0, 3)}`); assert.ok(Math.abs(area - (box[2] - box[0]) * (box[3] - box[1])) < 1e-3, 'the whole land is covered once');
  }
});
test('the queue: ground first, one at a time, tries again after 2, 5, 10, 20 seconds, and one failure holds up nobody', async () => {
  const { createQueue, wanted } = await import('../../engine/src/long/queue.js'); let clock = 0; const timers = []; const got = []; const asked = []; let bad = 3;
  const q = createQueue({ now: () => clock, later: (f, s) => timers.push([clock + s, f]), onPart: (k, p) => got.push(`${k}${p[0]}`), fetchPart: async (k, p) => { asked.push([clock, `${k}${p[0]}`]); if (k === 1 && p === 'ground' && bad-- > 0) throw new Error('line down'); return 1; } });
  const settle = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); }; q.want([0, 1, 2]); await settle(); assert.deepEqual(got, ['0g', '2g', '0t', '2t'], 'the others go on');
  for (let n = 0; n < 6 && timers.length; n++) { timers.sort((a, b) => a[0] - b[0]); const [t, f] = timers.shift(); clock = t; f(); await settle(); }
  assert.deepEqual(asked.filter(([, a]) => a === '1g').map(([t]) => Math.floor(t)), [0, 2, 7, 17]); assert.deepEqual(got.slice(-2), ['1g', '1t']); assert.ok(q.idle);
  const blocks = Array.from({ length: 10 }, (_, k) => ({ from: k * 400, to: (k + 1) * 400 })); assert.deepEqual(wanted(blocks, { run: 300 }), [0, 1]); assert.deepEqual(wanted(blocks, { run: 1000, speed: 7, slow: 60 }), [2, 3, 4], 'a slow line: earlier');
  assert.deepEqual(wanted(blocks, { run: 900, seen: (k) => (k === 7 ? 40 : 999) }), [2, 7], 'a hairpin: what lies beside'); assert.deepEqual(wanted(blocks, { run: 820 }), [2, 1], 'just past a border');
});
test('the files give back the heights to a centimetre, on a mountain of 3,300 metres too, and block and sheet agree along the rim', async () => {
  const { blockPoints, farPoints, read, write } = await import('../../engine/src/long/pack.js'); const { createGround } = await import('../../engine/src/long/ground.js');
  const high = (x, z) => 3300 - z * 0.4 + 9 * Math.sin(x / 40); const slope = () => [0, 1, 0]; const list = farPoints(farSheet(c)); const back = read(write(list, high, slope)); for (let i = 0; i < back.high.length; i += 7) assert.ok(Math.abs(back.high[i] - high(list[i * 2], list[i * 2 + 1])) < 0.006);
  const g = createGround({ road, box, half: 2.4 }); const f = g.far(write(list, high, slope)); const at = new Map(); for (let i = 0; i < f.position.length; i += 3) at.set(`${f.position[i]},${f.position[i + 2]}`, f.position[i + 1]);
  for (const k of [0, 5]) { const b = g.block(k, write(blockPoints(c, k), high, slope)); const inside = new Set(c.blocks[k].squares.map(String)); let shared = 0; for (let i = 0; i < b.position.length; i += 3) { const y = at.get(`${b.position[i]},${b.position[i + 2]}`); const [x, z] = [b.position[i] / 16, b.position[i + 2] / 16]; const rim = [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, d]) => !inside.has(`${Math.floor(x) + a},${Math.floor(z) + d}`)) && (x % 1 === 0 || z % 1 === 0); if (y !== undefined && rim) { shared++; assert.equal(b.position[i + 1], y); } } assert.ok(shared > 100); }
});
test('the very end of the road and what lies beyond it belong to the last block, for the player there and for a game saved there', async () => {
  const { blockAt, wanted } = await import('../../engine/src/long/queue.js'); const last = c.blocks.length - 1; const L = c.index.length;
  c.blocks.forEach((b, k) => { assert.equal(blockAt(c.blocks, b.from), k); assert.equal(blockAt(c.blocks, (b.from + b.to) / 2), k); });
  for (const run of [L - 0.01, L, L + 0.01, L + 500]) { assert.equal(blockAt(c.blocks, run), last, `${run}`); assert.equal(wanted(c.blocks, { run })[0], last); }
  assert.equal(blockAt(c.blocks, 0), 0); assert.equal(blockAt(c.blocks, -5), 0); const end = road[road.length - 1]; assert.equal(blockAt(c.blocks, c.index.near(end[0], end[2]).run), last);
});
test('blocks are kept by what they weigh, never fewer than the one underfoot and the next', async () => {
  const { wanted } = await import('../../engine/src/long/queue.js'); const blocks = Array.from({ length: 10 }, (_, k) => ({ from: k * 400, to: (k + 1) * 400 })); const o = { run: 1000, speed: 40, max: 9 };
  assert.deepEqual(wanted(blocks, { ...o, weigh: () => 30, budget: 100 }), [2, 3, 4]); assert.deepEqual(wanted(blocks, { ...o, weigh: () => 300, budget: 100 }), [2, 3]); assert.equal(wanted(blocks, o).length, 3);
});
test('the cutting tool: true heights above the sea, a road evened out, no data means a clear error', async () => {
  const { prepare } = await import('../../tools/long/cut_long.mjs'); const pts = road.map(([x, , z]) => [x + 5000, z]); const dem = (x, z) => 3300 - (z + 520) * 0.35 + 4 * Math.sin(x / 9);
  const p = prepare(pts, dem); assert.ok(Math.abs(p.road.road[0][1] - dem(...pts[0])) < 8); assert.ok(p.road.road.at(-1)[1] < p.road.road[0][1] - 250); let worst = 0; for (let i = 1; i < p.road.road.length; i++) worst = Math.max(worst, Math.abs(p.road.road[i][1] - p.road.road[i - 1][1]) / 4); assert.ok(worst < 0.4, `${worst}`);
  const mid = p.road.road[300]; assert.ok(Math.abs(p.high(mid[0], mid[2]) - mid[1]) < 0.02, 'the ground meets the road'); assert.throws(() => prepare(pts, (x, z) => (z > 0 ? NaN : 1)), /No height at \d+, \d+\. The elevation/);
});
test('a slow line: it slows down in time, and the clock waits only for one who stands before missing ground', async () => {
  const { brake, waited } = await import('../../engine/src/long/queue.js'); assert.equal(brake(200), 1); assert.equal(brake(60), 1); assert.ok(brake(36) > 0.6 && brake(36) < 0.8); assert.equal(brake(12), 0); assert.equal(brake(0), 0); assert.equal(brake(5, true), 1, 'the end of the road is no reason');
  // from 9 metres a second it stands before the ground ends, at any frame rate
  for (const dt of [1 / 120, 1 / 60, 1 / 20]) { let m = 90; let v = 9; let t = 0; for (; t < 60 && brake(m) >= 0.05; t += dt) { v = 9 * brake(m); m -= v * dt; } assert.ok(m > 11 && m < 13 && t < 16, `${m} m, ${t} s`); }
  const w = (o) => waited({ dt: 0.1, share: 0, speed: 0, ahead: 12, ...o }); assert.equal(w({}), 100); assert.equal(w({ share: 0.5, ahead: 36 }), 0, 'still rolling'); assert.equal(w({ speed: 2 }), 0); assert.equal(w({ share: 1, ahead: 300 }), 0, 'stopped somewhere else, or offline with ground ahead');
});

test('about to reach a missing block, it is asked for every 2 seconds, not every 20', async () => {
  const { createQueue } = await import('../../engine/src/long/queue.js'); let clock = 0; let asked = 0; const q = createQueue({ fetchPart: async () => { asked += 1; throw new Error('offline'); }, now: () => clock, later: () => {}, onPart() {} }); const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  q.want([0]); await settle(); for (; clock < 40; clock += 0.5) { q.want([0]); await settle(); } const calm = asked; assert.ok(calm <= 6, `${calm}`); q.hurry(); await settle(); asked = 0; for (const end = clock + 20; clock < end; clock += 0.5) { q.want([0]); q.hurry(); await settle(); } assert.ok(asked >= 9 && asked <= 11, `${asked}`);
});

test('the slowest frame of every change of blocks: until a second after the last piece, a hidden page left out', async () => {
  const { createWatch } = await import('../../engine/src/long/queue.js'); const w = createWatch(); let t = 0; const go = (ms, n = 1, busy) => { for (let i = 0; i < n; i++) { t += ms; w.frame(t, busy); } };
  go(90); go(16, 10); w.begin(3, 'put'); go(16, 5, () => true); go(41, 1, () => true); go(16, 20); assert.deepEqual(w.changes(), [{ block: 3, what: 'put', ms: 41, done: false }]); w.begin(1, 'drop'); go(22); go(16, 80); go(70);
  assert.deepEqual(w.changes(), [{ block: 3, what: 'put', ms: 41, done: true }, { block: 1, what: 'drop', ms: 22, done: true }], 'a slow frame long after belongs to nobody'); w.begin(4, 'put'); w.skip(); t += 60000; w.frame(t); go(16, 80); assert.equal(w.changes()[2].ms, 16);
});

test('beyond its end the road is still measured straight on, so that its lines stop and do not bend', async () => {
  const { roadIndex } = await import('../../engine/src/long/cut.js'); const { near } = roadIndex([[0, 0, 0], [0, 0, 4], [0, 0, 8]]); const n = near(2, 11); assert.equal(n.run, 8); assert.equal(n.past, 3); assert.equal(n.off, 2); assert.ok(Math.abs(n.d - Math.hypot(2, 3)) < 1e-9); assert.equal(near(1, -5).past, -5); assert.equal(near(1, 5).past, 0);
});

test('beyond the edge: real heights as far as there are any, then hills higher than the road, and no gap to the sheet', async () => {
  const { beyond, beyondMesh, RINGS, spokes } = await import('../../engine/src/long/beyond.js'); const box = [-640, -640, 640, 1280]; const dem = (x, z) => (Math.abs(x) > 900 || z > 1500 || z < -900 ? NaN : 500 - z * 0.3); const n = RINGS.length;
  const { heights, madeUp } = beyond(box, dem, 800); const all = spokes(box); assert.equal(heights.length, all.length * n); assert.ok(madeUp > 0.7 && madeUp < 0.95, `${madeUp}`); assert.equal(beyond(box, () => 5, 800).madeUp, 0); assert.ok(beyond(box, () => 5, 800).heights.every((y) => y === 5));
  // wherever the data ends, slanting, square or on one side only: no wall between two spokes, and what is real is left alone
  for (const [name, land] of Object.entries({ slanted: (x, z) => (Math.hypot(x, z) + 0.4 * x > 3300 ? NaN : 2300 - z * 0.3 - Math.abs(x) * 0.25), square: (x, z) => (Math.abs(x) > 2300 || Math.abs(z) > 2300 ? NaN : 2300 - Math.hypot(x, z) * 0.45), side: (x, z) => (x + z > 3600 ? NaN : 1800 - z * 0.2) })) {
    const b = [-1600, -1792, 1600, 1920]; const h = beyond(b, land, 2300).heights; const s = spokes(b); const point = (k, r) => [s[k].x + s[k].out[0] * RINGS[r], s[k].z + s[k].out[1] * RINGS[r]]; let known = s.map(() => true);
    for (let r = 0; r < n; r++) { known = known.map((v, k) => v && Number.isFinite(land(...point(k, r)))); s.forEach((_, k) => { const q = (k + 1) % s.length; if (known[k]) assert.equal(h[k * n + r], Math.round(land(...point(k, r)))); if (known[k] && known[q]) return; const [p, o] = [point(k, r), point(q, r)]; const g = (Math.abs(h[k * n + r] - h[q * n + r]) - 1) / Math.hypot(p[0] - o[0], p[1] - o[1]); assert.ok(g < 0.41, `${name}: ${g.toFixed(2)} at spoke ${k}, ${RINGS[r]} m`); }); }
  }
  all.forEach((s, k) => { const row = heights.slice(k * n, k * n + n); assert.ok(Math.max(...row) >= 815, `${s.x}, ${s.z}: ${row}`); assert.ok(Math.abs(row[0] - dem(s.x, s.z)) < 80, `a step at the edge: ${row[0]} ${dem(s.x, s.z)}`); });
  const m = beyondMesh(box, heights, dem); let area = 0; for (let t = 0; t < m.index.length; t += 3) { const [a, b, c] = m.index.slice(t, t + 3).map((i) => m.position.subarray(i * 3, i * 3 + 3)); const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); assert.ok(up > 0, 'seen from above, no folds'); area += up / 2; } assert.ok(area > 3 * RINGS.at(-1) ** 2, 'all the way round');
});
