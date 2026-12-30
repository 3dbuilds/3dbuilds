// Ways of moving a game brings itself (engine/src/own-ride.js): mistakes are named, and two very different ones fit in.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs';
import { clear, keyRows, makerOf, nameOf, NEEDED, whole, worded } from '../../engine/src/own-ride.js';
import { RIDES, draw, putRide, slide } from '../../engine/src/dev/own-rides.js';

test('who makes a vehicle: the game, the engine, or nobody, and then it says so', () => {
  const bike = () => 1; const mine = () => 2; const made = { bike };
  assert.equal(makerOf({ id: 'a', kind: 'bike' }, made), bike); assert.equal(makerOf({ id: 'a', kind: 'bike', create: mine }, made), mine); assert.equal(makerOf({ id: 'a', kind: 'ski', create: mine }, made), mine); assert.equal(makerOf({ id: 'a' }, made), null); assert.equal(makerOf({ id: 'a', kind: 'skateboard' }, made), null);
  assert.throws(() => makerOf({ id: 'a', kind: 'ski' }, made), /no kind "ski".*"bike", "car", "guided".*create/); assert.throws(() => makerOf({ id: 'a', create: 'ski.js' }, made), /create has to be a function/);
  assert.equal(nameOf({ id: 'a' }), null); assert.equal(nameOf({ id: 'a', create: mine }), 'a'); assert.equal(nameOf({ id: 'a', kind: 'ski', create: mine }), 'ski');
});

test('what create() returns is checked, and what is missing is named', () => {
  const f = () => {}; const all = Object.fromEntries(NEEDED.map((k) => [k, f])); assert.equal(whole({ id: 'a' }, all), all); assert.throws(() => whole({ id: 'a' }, { on: f, go: f }), /no stop\(\), idle\(\)/); assert.throws(() => whole({ id: 'a' }, undefined), /no on\(\), go\(\), stop\(\), idle\(\)/); assert.throws(() => whole({ id: 'a' }, { ...all, put: 3 }), /put has to be a function/);
  const texts = { 'ride.ski': 'Skis', 'ride.ski.title': 'x', 'ride.ski.no': 'x', 'ride.ski.hint': 'x', 'keys.ride.ski': 'x' }; const t = (k) => texts[k] ?? k; const v = { id: 's', kind: 'ski', create: f, keys: [[['Shift'], 'keys.ski.tuck']] };
  assert.throws(() => worded(v, t), /ride\.ski\.hint\.touch, keys\.ski\.tuck/); texts['ride.ski.hint.touch'] = texts['keys.ski.tuck'] = 'x'; worded(v, t); worded({ id: 'b', kind: 'bike' }, t); worded({ id: 'b' }, t);
  assert.deepEqual(keyRows([v, { id: 'b' }, { id: 'g', kind: 'guided' }, { id: 'c', kind: 'car' }]), [[['B'], 'keys.ride.ski'], [['Shift'], 'keys.ski.tuck'], [['B'], 'keys.ride'], [['B'], 'keys.ride.car']]); assert.deepEqual(keyRows(undefined), []);
});

const run = (step, seconds, input, ground = {}, S = { v: 0, yaw: 0, lean: 0 }) => { for (let i = 0; i < seconds * 60; i++) step(S, 1 / 60, { x: 0, y: 0, ...input }, { rise: 0, side: 0, share: 1, ...ground }); return S; };
test('the sledge: the slope drives it, steeper is faster, uphill it stops, and one can always turn round', () => {
  const at = (rise) => run(slide, 20, {}, { rise }).v; assert.equal(at(0), 0); assert.ok(at(-0.1) > 2 && at(-0.3) > at(-0.1) && at(-0.3) < 20); assert.ok(run(slide, 5, { y: 1 }).v > 1); assert.equal(run(slide, 20, {}, { rise: 0.1 }, { v: 6, yaw: 0, lean: 0 }).v, 0);
  assert.ok(run(slide, 5, { y: -1 }, { rise: -0.2 }, { v: 8, yaw: 0, lean: 0 }).v < 0.3); assert.ok(Math.abs(run(slide, 2, { x: 1 }).yaw) > 1); assert.ok(run(slide, 5, { y: 1 }, { rise: 0.15 }).v > 0.5);
});
test('the cart: it goes as told, whatever the slope, cannot turn standing, and goes back slowly', () => {
  assert.ok(Math.abs(run(draw, 8, { y: 1 }).v - 3.6) < 0.01); assert.equal(run(draw, 8, {}, { rise: -0.3 }).v, 0); assert.equal(run(draw, 3, { x: 1 }).yaw, 0); assert.ok(run(draw, 4, { y: -1 }).v < -0.5); assert.ok(run(draw, 4, { x: 1, y: 1 }).yaw < -1);
});
test('something long and wide is held up by a stone before its leading edge, wherever along it, and can always go back', () => {
  const box = { x: 0, z: 0, yaw: 0, length: 4, width: 1.4 }; assert.ok(clear(box, 1, () => true)); assert.ok(!clear(box, 1, (x) => x < 0.65)); assert.ok(!clear({ ...box, yaw: Math.PI / 2 }, 1, (x) => x > -1.9)); assert.ok(clear({ ...box, yaw: Math.PI / 2 }, -1, (x) => x > -1.9));
  for (const at of [-0.6, -0.3, 0, 0.17, 0.5]) { const free = (x, z) => Math.hypot(x - at, z + 2) > 0.25; assert.ok(!clear(box, 1, free), `a stone at ${at}`); assert.ok(clear(box, -1, free)); assert.ok(clear({ ...box, z: -1.5 }, 1, free) && clear({ ...box, z: -1.5 }, -1, free), 'under the middle'); }
});
test('the two rides bring all their texts, and the page about them names everything there is to return', async () => {
  const { rideTexts } = await import('../../engine/src/country/rules.js'); for (const [n, r] of Object.entries(RIDES)) { const place = { text: { en: {} } }; putRide(place, n); const long = rideTexts(n); assert.deepEqual(Object.keys(long).sort(), Object.keys(place.text.en).sort()); for (const [k, s] of Object.entries(place.text.en)) assert.ok(s.length <= long[k], k); assert.ok(r.vehicle.create); }
  for (const n of Object.keys(RIDES)) { const place = { text: { en: {} } }; putRide(place, n); worded(place.vehicles[0], (k) => place.text.en[k] ?? k); } assert.throws(() => putRide({}, 'ski'), /sledge and cart/);
  const page = readFileSync(new URL('../../process/riding.md', import.meta.url), 'utf8'); for (const k of [...NEEDED, 'end', 'put', 'settle', 'reset', 'here', 'object', 'step', 'show', 'body', 'pose', 'size', 'eye', 'camera', 'drift', 'air', 'fallen', 'share', 'busy']) assert.ok(page.includes(`\`${k}`), k);
});
test('a ride with a place where one cannot get off needs the line that says so', async () => {
  const { worded } = await import('../../engine/src/own-ride.js'); const { rideTexts } = await import('../../engine/src/country/rules.js'); const had = Object.keys(rideTexts('ski')); const t = (k) => (had.includes(k) ? 'x' : k); const v = { id: 'ski', kind: 'ski', create() {} };
  worded(v, t); assert.throws(() => worded({ ...v, leave: () => true }, t), /ride\.ski\.stay/); assert.ok(rideTexts('ski', { stay: true })['ride.ski.stay'] > 0); assert.equal(rideTexts('ski')['ride.ski.stay'], undefined);
});
