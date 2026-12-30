// How the traveler walks: boots that do not slide, a standing leg that is straight, knees that bend the right way,
// and small wishes of the ground that cannot make a straight leg flick.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WALK, RUN, easedLift, gaitAt, makeGait, makeWalk, phaseStep, walkAt } from "../src/gait.js";

const legs = { thigh: 0.38, shin: 0.36 }; const leg = legs.thigh + legs.shin; const ankle = 0.07;
// where the ankle is, from the hip's height and the two angles
const ankleAt = ([hip, knee], H) => [Math.sin(hip) * legs.thigh + Math.sin(hip - knee) * legs.shin, H - Math.cos(hip) * legs.thigh - Math.cos(hip - knee) * legs.shin];

for (const [name, g] of [["walking", WALK], ["running", RUN]]) test(`${name}: the boot on the ground stays where it came down`, () => {
  const gait = makeGait(g, legs); const N = gait.N; const L = g.stride * leg;
  for (let i = 0; i <= N; i++) {
    const [hip, knee, , low, x, H] = gait.table[i];
    const at = ankleAt([hip, knee], H); assert.ok(Math.abs(at[0] - x) < 0.01, `${name} ${i / N}: ankle ${at[0]} instead of ${x}`);
    assert.ok(knee >= -1e-6 && knee < 2.2, `knee ${knee}`); assert.ok(low > -0.002, `boot ${low} m under the ground at ${i / N}`);
  }
  // flat on the ground (between heel strike and roll-off) the foot moves back exactly as fast as the body moves on
  const a = Math.ceil(N * g.duty * 0.24); const b = Math.floor(N * g.duty * (g.roll - 0.02));
  const moved = gait.table[a][4] - gait.table[b][4]; assert.ok(Math.abs(moved - L * (b - a) / N) < 0.004, `slid ${moved - L * (b - a) / N}`);
});

test("the leg one stands on is nearly straight in the middle of a step", () => {
  const gait = makeGait(WALK, legs); const [, knee] = gaitAt(gait, WALK.duty * 0.45); assert.ok(knee < 0.3, `knee bent by ${knee}`);
});

test("slower walking takes smaller steps, down to standing still, without a jump", () => {
  const walk = makeWalk(legs); let before = null;
  for (let s = 0; s <= 1.0001; s += 0.01) { const now = [...walkAt(walk, 0.2, s)]; if (before) now.forEach((v, j) => assert.ok(Math.abs(v - before[j]) < 0.05, `size ${s.toFixed(2)}: value ${j}`)); before = now; }
  assert.ok([...walkAt(walk, 0.2, 0)].every((v) => Math.abs(v) < 1e-9));
  assert.ok(phaseStep(0.8, leg) < phaseStep(1.6, leg) && phaseStep(1.6, leg) < phaseStep(3.6, leg));
});

test("a millimetre of ground height is a wish too small to bend the knee for", () => {
  assert.ok(easedLift(0.001) < 0.0001); assert.ok(Math.abs(easedLift(0.05) - 0.05) < 1e-9);
  for (let v = 0; v < 0.06; v += 0.001) assert.ok(easedLift(v + 0.001) >= easedLift(v));
});

test("stones and trunks cannot be walked through, whatever way they are turned", () => {
  const text = readFileSync(new URL("../src/world.js", import.meta.url), "utf8");
  const cls = text.slice(text.indexOf("export class Heightmap"), text.indexOf("function buildClouds")).replace("export ", "");
  const Heightmap = new Function(`${cls}; return Heightmap;`)(); const n = 40;
  const hm = new Heightmap({ nx: n, ny: n, cell: 1, x0: 0, y0: 0, origin: [0, 0] }, new Float32Array(n * n), new Uint8Array(n * n).fill(1), []);
  hm.block(20, -20, 3, 0.5, Math.PI / 2);                               // three metres long to each side, turned across
  assert.equal(hm.solid(20, -22.5), true); assert.equal(hm.solid(22.5, -20), false); assert.equal(hm.solid(20, -23.5), false);
  assert.equal(hm.solid(100, 100), false);
});
