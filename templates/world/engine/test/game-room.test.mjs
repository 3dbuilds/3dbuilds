import { test } from "node:test";
import assert from "node:assert/strict";
import { gaze, opening, tapped, turnTo } from "../src/room-view.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
test("the camera of a room looks from its spot at the point it was given", () => {
  near(gaze([0, 1, 0], [0, 1, -5]).yaw, 0); near(gaze([0, 1, 0], [-5, 1, 0]).yaw, Math.PI / 2); near(gaze([0, 1, 0], [0, 0, -1]).tilt, -Math.PI / 4); near(gaze([2, 0, 2], [2, 3, -1]).tilt, Math.PI / 4);
});
test("a turn takes the short way across north", () => { near(turnTo(3.1, -3.1), 2 * Math.PI - 6.2); near(turnTo(0.2, 0.1), -0.1); });
test("a phone held upright sees the width of the room, a wide screen keeps the lens", () => {
  assert.equal(opening(52, 60, 16 / 9), 52); assert.equal(opening(52, 0, 0.46), 52); const f = opening(52, 60, 0.75); near(2 * Math.atan(Math.tan(f * Math.PI / 360) * 0.75) * 180 / Math.PI, 60, 1e-6); assert.ok(opening(52, 90, 0.4) <= 100);
});
test("a press on the thing counts; beside it, a drag, a long hold or nothing to press do not", () => {
  const ok = { down: [100, 100], up: [103, 101], ms: 120, spot: [110, 120] };
  assert.equal(tapped(ok), true); assert.equal(tapped({ ...ok, spot: [200, 100] }), false); assert.equal(tapped({ ...ok, up: [130, 100] }), false); assert.equal(tapped({ ...ok, ms: 900 }), false); assert.equal(tapped({ ...ok, spot: null }), false); assert.equal(tapped({ ...ok, down: null }), false);
});
