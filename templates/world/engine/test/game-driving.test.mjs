import { test } from "node:test";
import assert from "node:assert/strict";
import { createDrive, createRoad, within } from "../src/driving.js";

const DT = 1 / 60; const KMH = 3.6;
const run = (d, seconds, input, each) => { for (let i = 0; i < seconds * 60; i++) { d.step(DT, typeof input === "function" ? input(d.S) : input); each?.(d.S, i / 60); } return d.S; };
const line = (n = 500) => Array.from({ length: n }, (_, i) => [0, 0, -i * 2]);
// straight, then round a bend of radius r to the left, then straight
const bent = (r, before = 150, turn = 1.4) => { const p = []; for (let s = 0; s < before; s += 2) p.push([0, 0, -s]); for (let a = 0; a < turn; a += 2 / r) p.push([-r + Math.cos(a) * r, 0, -before - Math.sin(a) * r]); const [x, , z] = p[p.length - 1]; for (let s = 2; s < 300; s += 2) p.push([x - Math.sin(turn) * s, 0, z - Math.cos(turn) * s]); return p; };
const place = (d, s, lane = 1.8) => { const p = d.way.at(s); const t = d.way.yaw(s); d.set(p[0] + Math.cos(t) * lane, p[2] - Math.sin(t) * lane, t); };

test("it reaches 45 km/h in about four seconds, never more than 70, and stops from there in about three", () => {
  const d = createDrive(); let at45 = 0; run(d, 40, { y: 1 }, (S, t) => { if (!at45 && S.v * KMH >= 45) at45 = t; }); assert.ok(at45 > 3.5 && at45 < 4.5, `${at45}`); assert.ok(d.S.v * KMH > 66 && d.S.v * KMH < 70.5, `${d.S.v * KMH}`);
  let t0 = 0; run(d, 4, { y: -1 }, (S, t) => { if (!t0 && S.v <= 0) t0 = t; }); assert.ok(t0 > 2.6 && t0 < 3.4, `${t0}`);
});
test("held on after the stop it goes back, at most 10 km/h; W then stops it first", () => { const d = createDrive(); run(d, 4, { y: -1 }); assert.ok(d.S.v * KMH < -9 && d.S.v * KMH >= -10.2); run(d, 0.3, { y: 1 }); assert.ok(d.S.v > -1.2); run(d, 2, { y: 1 }); assert.ok(d.S.v > 2); });
test("let go it rolls on for a long while and never backwards", () => { const d = createDrive(); run(d, 4, { y: 1 }); run(d, 5, {}); assert.ok(d.S.v > 7); run(d, 60, {}); assert.equal(d.S.v, 0); });
test("the outer front wheel turns in a circle of five metres", () => {
  const d = createDrive(); run(d, 3, (S) => ({ x: 1, y: S.v < 2 ? 0.5 : 0 })); const xs = []; const zs = []; run(d, 20, (S) => ({ x: 1, y: S.v < 2 ? 0.5 : 0 }), (S) => { const f = [-Math.sin(S.yaw), -Math.cos(S.yaw)]; const r = [Math.cos(S.yaw), -Math.sin(S.yaw)]; xs.push(S.x + f[0] * 1.225 - r[0] * 0.68); zs.push(S.z + f[1] * 1.225 - r[1] * 0.68); });
  const wide = Math.max(...xs) - Math.min(...xs); assert.ok(Math.abs(wide / 2 - 5) < 0.15, `${wide / 2}`);
});
test("no input turns it harder than the tyres hold", () => { const d = createDrive({ ease: false }); let most = 0; run(d, 30, (S) => ({ y: 1, x: Math.sin(S.roll / 20) > 0 ? 1 : -1 }), (S) => { most = Math.max(most, S.v * S.v * Math.abs(S.bow)); }); assert.ok(most <= 0.35 * 9.8 + 1e-6, `${most}`); });
test("the road knows its places: metres, side, bend, and the way it runs", () => {
  const r = createRoad({ points: bent(50) }); const n = r.near(1.5, -40); assert.ok(Math.abs(n.s - 40) < 1e-6 && Math.abs(n.side - 1.5) < 1e-6); assert.ok(Math.abs(r.bend(185) - 1 / 50) < 0.002, `${r.bend(185)}`); assert.equal(Math.round(r.bend(50) * 1e6), 0); assert.ok(r.near(3, 40).off > 40 && Math.abs(r.near(3, 40).side - 3) < 1e-6);
});
for (const [r, dir] of [[45, 1], [51, 1], [90, 1], [45, -1], [90, -1]]) test(`W alone keeps it in its lane round a bend of ${r} m, ${dir > 0 ? "there" : "back"}`, () => {
  const d = createDrive({ road: { points: bent(r), half: 3.2, lane: 1.825 } }); const { way } = d; const s0 = dir > 0 ? 20 : way.length - 20; const p = way.at(s0); const t = way.yaw(s0) + (dir > 0 ? 0 : Math.PI); d.set(p[0] + Math.cos(t) * 1.825, p[2] - Math.sin(t) * 1.825, t);
  let worst = 0; let slow = Infinity; let touched = 0; run(d, 45, { y: 1 }, (S) => { if (!S.way) return; const s = S.way.s; if (dir > 0 ? s > way.length - 25 : s < 25) return; worst = Math.max(worst, Math.abs(S.way.side * dir - 1.825)); touched = Math.max(touched, S.scrape); if (s > 160 && s < 190) slow = Math.min(slow, S.v); });
  assert.ok(worst < 1.0, `off the middle of the lane by ${worst.toFixed(2)}`); assert.equal(touched, 0); assert.ok(slow <= Math.sqrt(0.35 * 9.8 * r) + 0.2, `${slow}`); assert.ok(slow > 6);
});
test("whatever one does it stays on the road; a railing scrapes and slows, the open edge only holds", () => {
  for (const rails of [[], [[0, 2000, 3.2]]]) for (const x of [1, -1, 0.4]) {
    const d = createDrive({ road: { points: bent(60), half: 3.2, lane: 1.825, rails } }); place(d, 10); let out = 0; let scrape = 0; run(d, 40, { x, y: 1 }, (S) => { const n = d.way.near(S.x, S.z); out = Math.max(out, n.off); scrape = Math.max(scrape, S.scrape); assert.ok(Number.isFinite(S.v + S.yaw)); }); assert.ok(out <= 3.2 + 1e-3, `${out}`); if (!rails.length) assert.equal(scrape, 0);
  }
  const d = createDrive({ road: { points: line(), half: 3.2, rails: [[0, 2000, 3.2]] } }); d.set(3, -20, -0.5); d.S.v = 12; let hit = 0; run(d, 1, { x: 1 }, (S) => { hit = Math.max(hit, S.scrape); }); assert.ok(hit === 1 && d.S.v < 11 && d.S.v > 4, `${d.S.v}`);
});
test("it can turn round on the road's own width with a few goes, and drives off the other way", () => {
  const d = createDrive({ road: { points: line(), half: 3.2 } }); place(d, 200); let goes = 0; let fwd = true; const t = () => Math.cos(d.S.yaw);
  for (let i = 0; i < 60 * 60 && t() > -0.97; i++) { const e = d.S.edge > 0.95 && Math.abs(d.S.v) < 0.8; if (e && i % 40 === 0) { fwd = !fwd; goes++; } d.step(DT, { x: fwd ? -1 : 1, y: Math.abs(d.S.v) > 2 ? 0 : fwd ? 0.5 : -0.6 }); } assert.ok(t() < -0.9, `turned to ${t().toFixed(2)} after ${goes}`);
});
test("a car park beside the road: in, about, and out again, never over its edge", () => {
  const lot = [[2, -90], [30, -90], [30, -120], [2, -120]]; assert.ok(within(lot, 10, -100) && !within(lot, 1, -100)); const d = createDrive({ road: { points: line(), half: 3.2 }, areas: [lot] }); d.set(16, -105, 0.3); let bad = 0; let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); let k = { x: 0, y: 1 };
  run(d, 120, () => { if (rnd() < 0.02) k = { x: rnd() * 2 - 1, y: rnd() < 0.7 ? 1 : -1 }; return k; }, (S) => { if (!within(lot, S.x, S.z) && d.way.near(S.x, S.z).off > 3.2 + 1e-3) bad++; }); assert.equal(bad, 0);
});
test("at the end of the road it stops and can go back", () => { const d = createDrive({ road: { points: line(100), half: 3.2 } }); place(d, 150); run(d, 20, { y: 1 }); assert.ok(d.S.v < 0.3 && d.S.z > -201.5 && Math.abs(Math.sin(d.S.yaw)) < 0.1, `${d.S.v} ${d.S.z}`); run(d, 4, { y: -1 }); assert.ok(d.S.z > -194); });
test("parked outside of everything it still finds its way to the road", () => { const d = createDrive({ road: { points: line(), half: 3.2 } }); d.set(12, -100, 0.8); run(d, 12, { y: 1 }); assert.ok(d.way.near(d.S.x, d.S.z).off <= 3.2, `${d.S.x}`); const e = createDrive({ road: { points: line(), half: 3.2 } }); e.set(12, -100, -1.2); run(e, 5, { y: 1 }); assert.ok(e.S.x < 12.1); });
