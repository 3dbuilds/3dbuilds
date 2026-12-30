import test from "node:test";
import assert from "node:assert/strict";
import { pieces, seeded, steps } from "../src/marks-layout.js";

test("a path is cut into equal pieces that join up, from its start to its end", () => {
  const list = pieces([[0, 0], [0, -10], [10, -10]], 1.3); assert.equal(list.length, 15); assert.deepEqual(list[0].a, [0, 0]); assert.ok(Math.hypot(list.at(-1).b[0] - 10, list.at(-1).b[1] + 10) < 1e-9);
  list.slice(1).forEach((p, i) => assert.ok(Math.hypot(p.a[0] - list[i].b[0], p.a[1] - list[i].b[1]) < 1e-9)); assert.ok(Math.abs(list[0].yaw) < 1e-9, "ahead is -z"); assert.ok(Math.abs(list.at(-1).yaw + Math.PI / 2) < 1e-9, "then to the right");
  assert.equal(pieces([[0, 0], [0.2, 0]], 1.3).length, 1);
});
test("the random numbers of a wall are the same on every visit and different for another wall", () => {
  const a = seeded(3); const b = seeded(3); const c = seeded(4); const l = Array.from({ length: 200 }, () => a()); assert.deepEqual(l, Array.from({ length: 200 }, () => b())); assert.notEqual(l[0], c()); assert.ok(l.every((v) => v >= 0 && v < 1)); const m = l.reduce((n, v) => n + v, 0) / 200; assert.ok(m > 0.4 && m < 0.6);
});
test("boot prints: left and right in turn, on both sides of the path, uneven, with gaps, and the same on every visit", () => {
  const path = [[0, 0], [0, -30], [20, -40]]; const list = steps(path); assert.deepEqual(list, steps(path)); const total = 30 + Math.hypot(20, 10);
  assert.ok(list.length > total / 0.66 * 0.45 && list.length < total / 0.66 * 1.05, String(list.length));
  const first = list.filter((p) => p.z > -28); first.forEach((p) => { assert.ok(p.left ? p.x < 0 : p.x > 0, "the left foot is left of the way to -z"); assert.ok(Math.abs(p.x) < 0.13); });
  assert.ok(new Set(list.map((p) => p.which)).size >= 5); assert.ok(list.every((p) => p.which >= 0 && p.which < 8 && p.k >= 0.2 && p.k <= 1 && Math.abs(p.size - 1) < 0.07));
  const gaps = list.slice(1).map((p, i) => Math.hypot(p.x - list[i].x, p.z - list[i].z)); assert.ok(Math.max(...gaps) > 1.2, "some are blown over"); assert.ok(Math.min(...gaps) > 0.4);
});
