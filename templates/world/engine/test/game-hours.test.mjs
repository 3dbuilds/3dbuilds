import test from 'node:test';
import assert from 'node:assert/strict';
import { createHours } from '../src/hours.js';

const SUNS = { dusk: { el: 16, az: 350 }, night: { el: -5, az: 10 } };
const make = () => { const suns = []; const told = []; const h = createHours({ sun: (n) => SUNS[n] || null, set: (e, a) => suns.push([e, a]), tell: (...q) => told.push(q) }); return { h, suns, told }; };

test('a cut sets the hour at once and tells it once', () => {
  const { h, suns, told } = make(); assert.equal(h.go('dusk'), true); assert.deepEqual(suns, [[16, 350]]); assert.deepEqual(told, [['dusk', 1, null]]);
  assert.equal(h.go('dusk'), false); assert.equal(h.go('nowhere'), false); assert.equal(told.length, 1);
});

test('a slow change goes the shorter way round, never back, and ends exactly there', () => {
  const { h, suns, told } = make(); h.go('dusk'); h.go('night', 10); assert.equal(h.changing(), true);
  for (let i = 0; i < 700; i++) h.update(1 / 60);
  assert.equal(h.changing(), false); assert.deepEqual(suns.at(-1), [-5, 10]);
  const slow = suns.slice(1, -1); for (let i = 1; i < slow.length; i++) { assert.ok(slow[i][0] <= slow[i - 1][0]); assert.ok(slow[i][1] >= slow[i - 1][1] && slow[i][1] <= 370); }
  assert.deepEqual(told[1], ['night', 0, 'dusk']); assert.deepEqual(told.at(-1), ['night', 1, 'dusk']);
  const n = told.length; h.update(1); assert.equal(told.length, n);
});

test('asked for again it runs on; asked for without seconds it is brought to its end', () => {
  const { h, suns, told } = make(); h.go('dusk'); h.go('night', 10); h.update(3); assert.equal(h.go('night', 10), false); assert.equal(h.changing(), true);
  assert.equal(h.go('night'), true); assert.equal(h.changing(), false); assert.deepEqual(suns.at(-1), [-5, 10]); assert.deepEqual(told.at(-1), ['night', 1, 'dusk']);
});

test('the first scene is always there at once', () => { const { h, told } = make(); h.go('night', 10); assert.equal(h.changing(), false); assert.deepEqual(told, [['night', 1, null]]); });
