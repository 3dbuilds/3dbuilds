// A road that comes back close beside itself: hairpins on a mountainside (tools/long/cut_long.mjs, engine/src/long).
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { comesBack, noSteeper, prepare } from '../../tools/long/cut_long.mjs'; import { createDrive } from '../../engine/src/driving.js';
// n bends, legs of `leg` metres, `gap` apart, down a slope
const zig = ({ n = 6, leg, gap }) => { const p = [[-60, 0]]; let z = 0; let dir = 1; for (let k = 0; k <= n; k++) { const x0 = dir > 0 ? 0 : leg; for (let i = 0; i <= leg / 10; i++) p.push([x0 + dir * i * 10, z]); if (k === n) break; const cx = dir > 0 ? leg : 0; for (let a = 10; a < 180; a += 10) p.push([cx + (dir * Math.sin((a * Math.PI) / 180) * gap) / 2, z + (gap / 2) * (1 - Math.cos((a * Math.PI) / 180))]); z += gap; dir = -dir; } p.push([p.at(-1)[0] + dir * 60, z]); return p; };
const land = ({ leg, gap, grade }) => { const fall = ((leg + gap * 1.57) * grade) / 100 / gap; return prepare(zig({ leg, gap }), (x, z) => 3000 - z * fall + 2 * Math.sin(x / 23) + 2 * Math.cos(z / 17), { half: 3.25, grade }); };
const CASES = [{ gap: 28, leg: 200, grade: 7 }, { gap: 30, leg: 170, grade: 7 }, { gap: 25, leg: 280, grade: 8 }];

test('no leg is buried by the one above nor left in the air, on the very triangles that are drawn, and the face between them is one slope', () => {
  for (const c of CASES) {
    const p = land(c); const R = p.road.road; assert.equal(p.road.back, true); const memo = new Map(); const g = (i, j) => { const k = i * 1e5 + j; if (!memo.has(k)) memo.set(k, p.high(i * 2, j * 2)); return memo.get(k); };
    const drawn = (x, z) => { const [i, j] = [Math.floor(x / 2), Math.floor(z / 2)]; const [u, v] = [x / 2 - i, z / 2 - j]; return u + v < 1 ? g(i, j) + (g(i + 1, j) - g(i, j)) * u + (g(i, j + 1) - g(i, j)) * v : g(i + 1, j + 1) + (g(i, j + 1) - g(i + 1, j + 1)) * (1 - u) + (g(i + 1, j) - g(i + 1, j + 1)) * (1 - v); };
    for (let i = 4; i < R.length - 4; i++) { assert.ok(Math.abs(R[i + 1][1] - R[i][1]) <= (4 * c.grade) / 100 + 0.02, 'steeper than asked for'); const [a, b] = [R[i - 1], R[i + 1]]; const l = Math.hypot(b[0] - a[0], b[2] - a[2]); for (let o = -4; o <= 4; o += 0.5) { const e = drawn(R[i][0] - ((b[2] - a[2]) / l) * o, R[i][2] + ((b[0] - a[0]) / l) * o) - R[i][1]; assert.ok(Math.abs(e) < 0.1, `${c.gap} m apart, ${i * 4} m along, ${o} beside: ${e}`); } }
    let most = 0; let up = 0; for (let x = 40; x < c.leg - 40; x += 11) for (let z = 2; z < c.gap * 5; z += 0.25) { const d = p.high(x, z) - p.high(x, z + 0.25); most = Math.max(most, d); up = Math.max(up, -d); } assert.ok(most < 1.5, `a step of ${most} m`); assert.ok(up < 0.1);
  }
});
test('a car goes down and up all the bends, in its lane or hard against the edge, and never finds itself on another leg', () => {
  for (const c of CASES) { const points = land(c).road.road; for (const back of [false, true]) for (const hand of [() => 0, (t) => Math.sign(Math.sin(t / 3)), () => 1, () => -1]) {
    const d = createDrive({ speed: 12, top: 16, road: { points, half: 2.45, lane: 1.6 } }); const { way } = d; const s0 = back ? way.length - 20 : 20; const p = way.at(s0); const t0 = way.yaw(s0) + (back ? Math.PI : 0); d.set(p[0] + Math.cos(t0) * 1.6, p[2] - Math.sin(t0) * 1.6, t0); let was = s0; let t = 0;
    for (; t < 900 && (back ? was > 30 : was < way.length - 30); t += 1 / 30) { d.step(1 / 30, { x: t < 3 ? 0 : hand(t), y: 1 }); const n = way.near(d.S.x, d.S.z); assert.ok(Math.abs(n.s - was) < 6, `from ${was} to ${n.s} metres at once`); assert.ok(n.off <= 2.45 + 1e-3); was = n.s; } assert.ok(t < 900, `it stands at ${was} of ${way.length}`);
  } }
});
test('only a road that comes back is treated so; its height keeps to the grade and as near to the land as that allows', () => {
  const straight = Array.from({ length: 300 }, (_, i) => [Math.sin(i / 30) * 60, 0, i * 4]); assert.equal(comesBack(straight), false); assert.equal(prepare([[0, 0], [0, 800]], () => 5).road.back, undefined);
  const up = noSteeper([0, 0, 0, 10, 10, 10], 0.5); assert.ok(up.every((v, i) => !i || Math.abs(v - up[i - 1]) <= 2 + 1e-9)); const calm = [0, 1, 2, 1]; assert.deepEqual(noSteeper(calm, 0.5), calm);
});
test('far off, a road with hairpins is not painted on the coarse sheet; any other is', async () => {
  const { createGround } = await import('../../engine/src/long/ground.js'); const { farSheet } = await import('../../engine/src/long/cut.js'); const { farPoints, write } = await import('../../engine/src/long/pack.js'); const p = land(CASES[0]); const file = () => write(farPoints(farSheet(p.cut)), p.high, p.slope); const least = (road) => createGround(road).far(file()).way.reduce((s, v) => Math.min(s, Math.abs(v)), Infinity);
  // and it is lit as it is drawn: every point looks up, and as its triangles do
  const { position: q, normal, index } = createGround(p.road).far(file()); for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => index[t + k] * 3); const y = (q[b + 2] - q[a + 2]) * (q[c] - q[a]) - (q[b] - q[a]) * (q[c + 2] - q[a + 2]); assert.ok(y > 0); for (const v of [a, b, c]) assert.ok(normal[v + 1] > 0.3 && Math.abs(Math.hypot(normal[v], normal[v + 1], normal[v + 2]) - 1) < 1e-4); }
  assert.ok(least(p.road) >= 7.25 - 1e-3); assert.ok(least({ ...p.road, back: false }) < 3);
});
test('the ground all round the lake of the sample is higher than its water', async () => {
  const { default: height } = await import('../../examples/downhill/land/heights.mjs'); const { readFileSync } = await import('node:fs'); const { altitude, at, size } = JSON.parse(readFileSync(new URL('../../examples/downhill/change.json', import.meta.url), 'utf8')).level.water;
  for (let a = 0; a < 360; a++) { const [x, z] = [at[0] + Math.cos((a * Math.PI) / 180) * size, at[1] + Math.sin((a * Math.PI) / 180) * size]; assert.ok(height(x, z) > altitude + 0.5, `${a}°: ${height(x, z)}`); }
});
