import test from "node:test";
import assert from "node:assert/strict";
import { createCycle, tow } from "../src/cycling.js";

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ""} ${a} is not about ${b}`);
const run = (c, seconds, input, ground) => { for (let i = 0; i < seconds * 60; i++) c.step(1 / 60, input, ground); return c.S; };
const track = (c, seconds, input) => { let x = 0; let z = 0; for (let i = 0; i < seconds * 60; i++) { c.step(1 / 60, input); x -= Math.sin(c.S.yaw) * c.S.v / 60; z -= Math.cos(c.S.yaw) * c.S.v / 60; } return [x, z]; };

test("pedalling reaches full speed in the set time, letting go rolls out, the brake stops sooner", () => {
  const c = createCycle({ speed: 4, up: 2.5, coast: 3, brake: 1 });
  assert.ok(run(c, 1.2, { y: 1 }).v < 2.2); near(run(c, 1.4, { y: 1 }).v, 4, 0.01);
  assert.ok(run(c, 1.5, {}).v > 1.5); near(run(c, 1.7, {}).v, 0, 0.001);
  run(c, 3, { y: 1 }); near(run(c, 1.05, { y: -1 }).v, 0, 0.001); near(run(c, 1, { y: -1 }).v, 0, 0, "it does not roll backwards");
});
test("deep snow and a climb hold it back, coming off a fast stretch it slows down softly", () => {
  const c = createCycle({ speed: 4 }); near(run(c, 6, { y: 1 }, { share: 0.5 }).v, 2, 0.01); near(run(c, 6, { y: 1 }, { rise: 0.05 }).v, 3, 0.01);
  run(c, 4, { y: 1 }); const v = c.S.v; c.step(1 / 60, { y: 1 }, { share: 0.5 }); assert.ok(v - c.S.v < 0.05); near(run(c, 3, { y: 1 }, { share: 0.5 }).v, 2, 0.01);
});
test("right is right, the circle is as wide as it says and wider with speed, and it leans into the bend", () => {
  const c = createCycle({ speed: 4, turn: [3, 6] }); run(c, 4, { y: 1 }); const [x] = track(c, 1, { x: 1, y: 1 }); assert.ok(x > 0.1, "went to the right");
  const before = c.S.yaw; run(c, 1, { x: 1, y: 1 }); near(before - c.S.yaw, 4 / 6, 0.03, "radius 6 at full speed"); assert.ok(c.S.lean > 0.1 && c.S.steer > 0.1);
  const l = createCycle({ speed: 4 }); run(l, 4, { y: 1 }); assert.ok(track(l, 1, { x: -1, y: 1 })[0] < -0.1); assert.ok(l.S.lean < -0.1);
});
test("standing, a foot is down and it can be turned on the spot; rolling, both feet are up", () => {
  const c = createCycle(); near(run(c, 1, {}).foot, 1, 0.01); const yaw = c.S.yaw; run(c, 1, { x: -1 }); assert.ok(c.S.yaw > yaw + 0.3); near(c.S.v, 0, 0);
  near(run(c, 2, { y: 1 }).foot, 0, 0.01); assert.ok(c.S.crank > 1); const crank = c.S.crank; run(c, 0.5, {}); near(c.S.crank, crank, 0, "no pedalling, the cranks rest");
});
test("what is towed keeps its distance and follows round the bend", () => {
  const t = { x: 0, z: 2, yaw: 0 }; for (let i = 0; i <= 300; i++) { const a = i / 50; tow(t, 5 - 5 * Math.cos(a), -5 * Math.sin(a), 1.5); near(Math.hypot(t.x - (5 - 5 * Math.cos(a)), t.z + 5 * Math.sin(a)), 1.5, 1e-9); }
  assert.ok(Math.hypot(t.x - 5, t.z) < 5, "it cuts the corner a little");
});
