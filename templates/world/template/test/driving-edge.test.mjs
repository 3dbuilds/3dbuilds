// A car at the edge of the road, at a railing, and before ground that is not here yet (engine/src/driving.js).
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { createDrive } from '../../engine/src/driving.js';
// 60 m straight, then bends of `r` metres to the left and right in turn, a point every `gap` metres as cut_long.mjs writes them
function bends(r, gap = 4) { const out = [[0, 0, 0]]; let x = 0; let z = 0; let yaw = 0; const go = (n, k) => { for (let i = 0; i < n; i++) { yaw += k * gap; x -= Math.sin(yaw) * gap; z -= Math.cos(yaw) * gap; out.push([x, 0, z]); } }; const turn = Math.round((r * 2) / gap); go(Math.round(60 / gap), 0); for (const s of [1, -1, 1, -1]) { go(turn, s / r); go(10, 0); } go(20, 0); return out; }
const CASES = [15, 25, 58, 90].flatMap((r) => [2.2, 2.45, 2.7, 3.2].flatMap((half) => [30, 60, 120].map((fps) => ({ r, half, fps }))));
const start = ({ r, half }) => { const d = createDrive({ speed: 17, top: 24, up: 6, brake: 4, road: { points: bends(r), half, lane: 1.5 } }); const p = d.way.at(6); const t = d.way.yaw(6); d.set(p[0] + Math.cos(t) * 1.5, p[2] - Math.sin(t) * 1.5, t); return d; };
const ride = (d, dt, seconds, keys) => { let far = d.way.near(d.S.x, d.S.z).s; let since = 0; let out = 0; let moved = 0; for (let t = 0; t < seconds; t += dt) { const { x, z } = d.S; d.step(dt, keys(t)); moved = Math.hypot(d.S.x - x, d.S.z - z) / dt; const q = d.way.near(d.S.x, d.S.z); out = Math.max(out, q.off); if (q.s > far + 0.5) { far = q.s; since = t; } if (q.s > d.way.length - 30) return { end: true, far, out }; if (t - since > 5) return { stuck: true, far, out, moved, v: d.S.v }; } return { far, out }; };
const says = (list) => list.map((q) => `r ${q.r}, half ${q.half}, ${q.fps} a second, ${q.key}: at ${q.far.toFixed(0)} m, the speed says ${q.v?.toFixed(1)}, it moves ${q.moved?.toFixed(2)}`).join('\n');
for (const [name, x] of [['right', 1], ['left', -1]]) test(`W and ${name} held all the way: it goes on, and never leaves the road`, () => {
  const bad = []; for (const c of CASES) { const d = start(c); const q = ride(d, 1 / c.fps, 240, () => ({ x, y: 1 })); assert.ok(q.out <= c.half + 1e-3, `off the road: ${q.out}`); if (q.stuck) bad.push({ ...c, ...q, key: name }); } assert.equal(bad.length, 0, `${bad.length} of ${CASES.length} stand still\n${says(bad)}`);
});
for (const [name, keys] of [['letting go', () => ({ x: 0, y: 1 })], ['braking for two seconds, then W', (t) => ({ x: 0, y: t < 2 ? -1 : 1 })], ['steering the other way', (t, side) => ({ x: t < 3 ? -side : 0, y: 1 })]]) test(`pressed against the edge, ${name} gets it away`, () => {
  const bad = []; for (const c of CASES) for (const side of [1, -1]) { const d = start(c); ride(d, 1 / c.fps, 12, () => ({ x: side, y: 1 })); const q = ride(d, 1 / c.fps, 20, (t) => keys(t, side)); if (q.stuck) bad.push({ ...c, ...q, key: side > 0 ? 'right' : 'left' }); } assert.equal(bad.length, 0, `${bad.length} of ${CASES.length * 2} stay where they are\n${says(bad)}`);
});
test('without steering it drives the whole road in its lane', () => { for (const c of CASES) { const d = start(c); const q = ride(d, 1 / c.fps, 240, () => ({ y: 1 })); assert.ok(q.end && q.out <= c.half + 1e-3, JSON.stringify({ ...c, ...q })); } });

test('a railing on one side only: it scrapes there, the other side keeps its soft edge, and where it ends or begins the car does not jump', () => {
  const points = Array.from({ length: 200 }, (_, i) => [0, 0, -i * 4]); const road = { points, half: 2.7, lane: 1.5, rails: [[100, 300, 2.47, 1]] };
  const ride = (side, from, x0, yaw, v, to) => { const d = createDrive({ speed: 17, top: 24, road }); d.set(side * x0, -from, -side * yaw); d.S.v = v; let scrape = 0; let jump = 0; let most = 0; let railed = 0; for (let t = 0; t < 60 && d.S.z > -to; t += 1 / 60) { const { x, z } = d.S; d.step(1 / 60, { x: side, y: 1 }); jump = Math.max(jump, Math.abs(d.S.x - x) - Math.abs(Math.sin(d.S.yaw)) * Math.hypot(d.S.x - x, d.S.z - z)); scrape = Math.max(scrape, d.S.scrape); most = Math.max(most, side * d.S.x); if (d.S.z < -106 && d.S.z > -299) railed = Math.max(railed, side * d.S.x); } assert.ok(d.S.z <= -to, `it stands at ${d.S.z}`); assert.ok(most <= 2.7 + 1e-3, `${most}`); return { scrape, jump, railed }; };
  // thrown against it half way
  assert.equal(ride(1, 150, 1.5, 0.35, 15, 400).scrape, 1); assert.ok(ride(1, 150, 1.5, 0.35, 15, 400).railed <= 2.47 + 1e-3); assert.equal(ride(-1, 150, 1.5, 0.35, 15, 400).scrape, 0); assert.ok(ride(-1, 150, 1.5, 0.35, 15, 400).railed > 2.5);
  // along the very edge to where the rail begins, and past where it ends
  for (const [from, x0] of [[92, 2.69], [290, 2.46]]) { const q = ride(1, from, x0, 0.03, 12, 340); assert.ok(q.jump < 0.03, `${q.jump}`); if (from < 100) assert.ok(q.railed <= 2.47 + 1e-3, `${q.railed}`); }
  const { width } = createDrive({ road }).way; assert.equal(width(200).rail, false, 'one railing makes no bridge'); assert.equal(width(200, 1).rail, true); assert.equal(width(200, -2).rail, false);
});
test('ground that is not here yet: the car stands before it, whether W is held or not, and drives on once it has come', async () => {
  const { brake } = await import('../../engine/src/long/queue.js'); const points = Array.from({ length: 400 }, (_, i) => [0, 0, -i * 4]);
  for (const fps of [30, 60, 120]) for (const y of [1, 0]) for (const [speed, top] of [[17, 24], [12.5, 19.5], [22, 36]]) {
    const d = createDrive({ speed, top, up: 6, brake: 4, road: { points, half: 2.7, lane: 1.5 } }); d.set(1.5, -4, 0); let here = 1500; const share = () => { const m = here + d.S.z; return brake(m * Math.min(1, 9 / Math.max(9, Math.abs(d.S.v)))); };
    for (let t = 0; t < 25; t += 1 / fps) d.step(1 / fps, { y: 1 }, { share: share() }); const fast = d.S.v; assert.ok(fast > speed * 0.95); here = -d.S.z + 250; let hard = 0;
    for (let t = 0; t < 90; t += 1 / fps) { const v = d.S.v; d.step(1 / fps, { y }, { share: share() }); hard = Math.max(hard, (v - d.S.v) * fps); } assert.ok(-d.S.z < here - 5, `${top}: it stands ${here + d.S.z} m before the end`); assert.ok(hard <= top / 4 + 0.01); if (y) assert.ok(d.S.v < 0.5);
    here += 1000; for (let t = 0; t < 8; t += 1 / fps) d.step(1 / fps, { y: 1 }, { share: share() }); assert.ok(d.S.v > speed * 0.8);
  }
});
