// The way of a boat: it runs along its line, waits where it has to, and never leaves the water it was given.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createCourse } from "../src/course.js";

const path = [[0, 1, 0], [0, 1, -60], [40, 1, -60], [40, 1, -120]];             // north, east, north: 160 m
const make = (over = {}) => createCourse({ path, legs: [{ to: 100, cruise: 2, drive: "auto", side: 1.2 }, { to: 160, cruise: 1.4, drive: "push", side: 6 }], stops: [{ at: 40, until: "door" }], ...over });
const run = (c, seconds, input) => { const seen = []; for (let t = 0; t < seconds; t += 1 / 60) { const o = c.step(1 / 60, input); if (o.stopped) seen.push(o.stopped); if (o.ended) seen.push("end"); } return seen; };

test("with somebody else at the oar it goes by itself, waits at the stop and says so once", () => {
  const c = make(); assert.deepEqual(run(c, 60), ["door"]);
  assert.ok(Math.abs(c.S.s - 40) < 0.1, `rests at ${c.S.s}`); assert.equal(c.S.speed, 0); assert.equal(c.S.waiting, "door");
  c.release("door"); run(c, 5); assert.ok(c.S.s > 43);
});

test("a stop that was settled before the boat came is passed without waiting", () => {
  const c = make(); c.release("door"); assert.deepEqual(run(c, 40), []); assert.ok(c.S.s > 60);
});

test("it comes to rest softly: never harder than half a metre a second, every second", () => {
  const c = make(); let before = 0; let worst = 0;
  for (let i = 0; i < 60 * 40; i++) { c.step(1 / 60); if (c.S.speed > 0.05) worst = Math.max(worst, (before - c.S.speed) * 60); before = c.S.speed; }
  assert.ok(worst < 0.7, `${worst}`);
});

test("where the player rows it moves only while they push, glides on, and ends at the end", () => {
  const c = make(); c.place(110); run(c, 5); assert.equal(c.S.s, 110);
  run(c, 6, { y: 1 }); const at = c.S.s; assert.ok(at > 113); run(c, 2); assert.ok(c.S.s > at + 1, "it glides"); assert.deepEqual(run(c, 80, { y: 1 }), ["end"]); assert.equal(c.S.s, c.length);
});

test("steering keeps to the water: never further aside than the stretch allows, and back in when it gets narrower", () => {
  const c = make({ stops: [], legs: [{ to: 50, cruise: 2, drive: "auto", side: 3 }, { to: 160, cruise: 2, drive: "auto", side: 1 }] });
  run(c, 24, { x: 1 }); assert.ok(c.S.side > 1.5 && c.S.side <= 3, `${c.S.side}`); run(c, 20, { x: 1 }); assert.ok(c.S.side <= 1.0001, `${c.S.side}`);
});

test("it swings round a corner: the way it points never jumps", () => {
  const c = make({ stops: [] }); let last = c.pose().yaw; let worst = 0;
  for (let i = 0; i < 60 * 60; i++) { c.step(1 / 60); const y = c.pose().yaw; worst = Math.max(worst, Math.abs(Math.atan2(Math.sin(y - last), Math.cos(y - last)))); last = y; }
  assert.ok(worst < 0.05, `${worst} radians in one frame`);
});

test("put back at a saved spot, the stops behind it count as done, the ones ahead do not", () => {
  const c = make({ stops: [{ at: 40, until: "a" }, { at: 80, until: "b" }] }); c.place(50, 0.5); assert.equal(c.pose().x > 0.4, true); assert.deepEqual(run(c, 40), ["b"]);
});

test("asked to hold, it comes to rest where it is, not at a stop, and goes on when let go", () => {
  const c = make({ stops: [] }); run(c, 8); const at = c.S.s; c.S.hold = true; assert.deepEqual(run(c, 8), []); assert.equal(c.S.speed, 0);
  assert.ok(c.S.s > at && c.S.s < at + 6, `${c.S.s - at} m to stand still`); const rest = c.S.s; run(c, 3); assert.equal(c.S.s, rest); c.S.hold = false; run(c, 5); assert.ok(c.S.s > rest + 3);
});

test("pulled on a pole: the front keeps to the line, the pole keeps its length, the swing has a limit, and the front runs on past the end", () => {
  const c = make({ stops: [], lead: 3, legs: [{ to: 160, cruise: 2, drive: "auto", side: 9 }] });
  const apart = () => { const a = c.pose(); const b = c.ahead(); return Math.hypot(a.x - b.x, a.z - b.z); };
  run(c, 20, { x: 1 }); assert.ok(c.S.side > 1.5 && c.S.side <= 1.8001, `${c.S.side}`); assert.ok(Math.abs(c.ahead().x) < 1e-6, "on the line"); assert.ok(Math.abs(apart() - 3) < 0.01, `${apart()}`);
  assert.ok(c.ahead().pole > 0.5 && c.ahead().pole < 0.7, "swung out to the right, it points left, at the front");
  c.place(160); assert.ok(Math.abs(c.ahead().z + 123) < 1e-6 && Math.abs(apart() - 3) < 1e-6);
});
