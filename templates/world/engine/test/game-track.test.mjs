import { test } from "node:test";
import assert from "node:assert/strict";
import { track } from "../src/track.js";

const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} is not ${b}`));

test("a line answers by metres from its start: place, height and direction, and holds at both ends", () => {
  const t = track([[0, 2, 0], [10, 4, 0], [10, 4, 30]]);
  assert.equal(t.length, 40); near(t.at(5), [5, 3, 0]); near(t.at(25), [10, 4, 15]); near(t.at(-3), [0, 2, 0]); near(t.at(99), [10, 4, 30]);
  near(t.run(5), [1, 0]); near(t.run(25), [0, 1]);
});
test("points without a height take it from the ground", () => { const t = track([[0, 0], [0, -20]], { ground: (x, z) => 1 - z }); near(t.at(10), [0, 11, -10]); near(t.run(10), [0, -1]); });
test("the landmark's own route keeps the distances it was made with", () => { const t = track([[0, 0, 0], [3, 0, 4]], { cum: [0, 50] }); near(t.at(25), [1.5, 0, 2]); assert.equal(t.length, 50); });
