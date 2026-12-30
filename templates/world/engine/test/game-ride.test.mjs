// Where the skateboard may be ridden, and which of two levels someone stands on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// ride.js and world.js import three.js, which the site tests do not install: take the plain functions out of the source.
const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");
const cut = (text, from, to) => text.slice(text.indexOf(from), text.indexOf(to));
const ride = cut(source("ride.js"), "const LEVEL", "export function createRides").replace(/export /g, "");
const { rideable } = new Function(`${ride}; return { rideable };`)();
const map = cut(source("world.js"), "export class Heightmap", "function buildClouds").replace("export ", "");
const Heightmap = new Function(`${map}; return Heightmap;`)();

const board = { slow: 3, halfWidth: 1.6, stretches: [{ path: [[0, 10, 0], [0, 10, -15], [0, 10, -30]] }],
  areas: [{ corners: [[50, 0, 0], [62, 0, 0], [62, 0, 8], [50, 0, 8]], stop: [50, 0, 4] }] };

test("the board can be taken out on a stretch, not on steps, beside it or on another level", () => {
  assert.equal(rideable(board, 0, 10, -15).mount, true);
  assert.equal(rideable(board, 1.2, 10, -15).mount, true);
  assert.equal(rideable(board, 6, 10, -15).mount, false);
  assert.equal(rideable(board, 0, 10, -40).mount, false);
  assert.equal(rideable(board, 0, 16, -15).keep, false);
});

test("past the end it slows down for three metres and is then put away", () => {
  assert.deepEqual([rideable(board, 0, 10, -31.5).mount, rideable(board, 0, 10, -31.5).keep], [false, true]);
  assert.ok(Math.abs(rideable(board, 0, 10, -31.5).room - 1.5) < 1e-6);
  assert.equal(rideable(board, 0, 10, 3.2).keep, false);
});

test("a level square: ridden anywhere, put away at the foot of the steps", () => {
  assert.equal(rideable(board, 58, 0, 4).mount, true);
  assert.equal(rideable(board, 52, 0, 4).mount, false);
  assert.equal(rideable(board, 50.5, 0, 4).keep, false);
  assert.equal(rideable(board, 64, 0, 4).keep, false);
});

test("two levels: the player changes on the stairs, others stay where they are, one level behaves as before", () => {
  const meta = { nx: 11, ny: 11, cell: 1, originX: 0, originZ: 10 };
  const flat = (h) => new Float32Array(121).fill(h); const open = new Uint8Array(121).fill(1);
  const roof = new Heightmap({ ...meta, low: 102 }, flat(105), open);
  const hm = new Heightmap(meta, flat(100), open, [roof]);
  assert.equal(hm.sample(5, 5), 100);
  hm.track({ x: 5, y: 101.9, z: 5 }); assert.equal(hm.sample(5, 5), 100);
  hm.track({ x: 5, y: 102.1, z: 5 }); assert.equal(hm.sample(5, 5), 105);
  assert.equal(hm.sample(5, 5, 100.3), 100);
  hm.track({ x: 5, y: 101.9, z: 5 }); assert.equal(hm.sample(5, 5), 105);
  hm.track({ x: 5, y: 101.8, z: 5 }); assert.equal(hm.sample(5, 5), 100);
  assert.equal(hm.settle(5, 5, 105), 105);
  assert.equal(hm.settle(5, 5), 100);
  assert.equal(new Heightmap(meta, flat(7), open).settle(5, 5, 50), 7);
});

test("boarding something else, or a set scene, ends the ride at once: a bicycle knows itself when it is told to end", () => {
  const body = cut(source("ride.js"), "const end = () =>", "const toggle = ");
  const player = {}; const bike = { active: true, on() { return this.active; }, stop() { throw new Error("only slows down"); }, end() { if (player.ride?.own === this) { this.active = false; player.ride = null; } } };
  const board = { active: false, on() { return this.active; }, stop() { this.active = false; } };
  player.ride = { own: bike };
  const end = new Function("items", "player", "show", "shown", `${body}; return end;`)([{ ride: bike }, { ride: board }], player, () => {}, null);
  end(); assert.equal(bike.active, false); assert.equal(player.ride, null);
  board.active = true; end(); assert.equal(board.active, false);
});

test("a ground where one must walk can be a circle or any shape, also a hollow one", () => {
  const bike = { anywhere: true, slow: 3, keepOff: [[100, 0, 5], [[0, 0], [20, 0], [20, 20], [10, 8], [0, 20]]] };
  assert.equal(rideable(bike, 10, 0, 4).keep, false);                                   // in the park
  assert.deepEqual([rideable(bike, 10, 0, 16).mount, rideable(bike, 10, 0, 16).keep], [true, true]);      // in its hollow side: the street
  assert.deepEqual([rideable(bike, -2, 0, 5).mount, rideable(bike, -2, 0, 5).keep], [false, true]);       // two metres before the edge it slows down
  assert.ok(Math.abs(rideable(bike, -2, 0, 5).room - 2) < 1e-6);
  assert.equal(rideable(bike, 103, 0, 0).keep, false); assert.equal(rideable(bike, 60, 0, 0).mount, true);
});
