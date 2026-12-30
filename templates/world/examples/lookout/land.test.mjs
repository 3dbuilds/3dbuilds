import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeLand, sample } from './land.js';

const { level } = JSON.parse(readFileSync(new URL('change.json', import.meta.url), 'utf8')); const land = makeLand(level); const { meta, walk, height, route, stone, lookout } = land;
const cell = (x, z) => Math.round((meta.originZ - z) / meta.cell) * meta.nx + Math.round((x - meta.originX) / meta.cell);
// does anything stand between an eye and a point?
const sees = (eye, to) => { for (let t = 0.02; t < 0.97; t += 0.01) { const p = eye.map((v, q) => v + (to[q] - v) * t); if (sample(land, p[0], p[2]) > p[1]) return false; } return true; };
const eye = ([x, y, z]) => [x, y + 1.6, z]; const top = [stone.position[0], stone.position[1] + stone.height * 0.9, stone.position[2]];

test('the numbers are all real numbers and the grid has the size it says', () => {
  assert.equal(height.length, meta.nx * meta.ny); assert.equal(walk.length, height.length); assert.ok(height.every(Number.isFinite));
});
test('the walk takes one to two minutes', () => { const s = land.length / 1.6; assert.ok(s > 60 && s < 130, `${s.toFixed(0)} s`); });
test('the whole path can be walked and is never steeper than one in four', () => {
  for (let i = 1; i < route.length; i++) {
    const [a, b] = [route[i - 1], route[i]]; assert.equal(walk[cell(b[0], b[2])], 1, `at ${b}`);
    const grade = Math.abs(b[1] - a[1]) / Math.hypot(b[0] - a[0], b[2] - a[2]); assert.ok(grade < 0.25, `${grade.toFixed(2)} at ${b}`);
  }
});
test('from the start one can get to the lookout, and nowhere to the edge of the ground', () => {
  const seen = new Set([cell(route[2][0], route[2][2])]); const todo = [...seen];
  while (todo.length) { const n = todo.pop(); for (const m of [n + 1, n - 1, n + meta.nx, n - meta.nx]) if (walk[m] && !seen.has(m)) { seen.add(m); todo.push(m); } }
  assert.ok(seen.has(cell(lookout[0], lookout[2])));
  for (const n of seen) { const i = n % meta.nx; const j = Math.floor(n / meta.nx); assert.ok(i > 1 && j > 1 && i < meta.nx - 2 && j < meta.ny - 2); }
});
test('the tall stone is hidden at the start and in full view at the lookout', () => {
  assert.equal(sees(eye(route[2]), top), false); assert.equal(sees(eye(lookout), top), true);
  const first = route.findIndex((p) => sees(eye(p), top)) / route.length; assert.ok(first > 0.4, `it shows after ${(first * 100).toFixed(0)} % of the way`);
});
test('the stone stands on or in the ground, not in the air', () => { const [x, y, z] = stone.position; assert.ok(sample(land, x, z) >= y); });
