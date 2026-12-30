// What a drive through a landscape gets out of settings alone: an old road, what grows beside it, mountains with snow, weather, colours of small parts; and a game that comes back with the car where it was left.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import * as THREE from 'three'; import { spawnSync } from 'node:child_process'; import { readdirSync, readFileSync } from 'node:fs';
import { problems } from '../../engine/src/change.js'; import { countryRules, longRules, group, number } from '../../engine/src/country/rules.js';
import { LANDS, notCut, sceneryFaults, SKIES, weighScenery } from '../../engine/src/kit/settings.js'; import { VERGE, vergeOf, weighVerge } from '../../engine/src/kit/verge-weight.js';
import { markOf, recolor, waiting } from '../../engine/src/left.js'; import { clean } from '../../engine/src/save-data.js'; import { openSave, spotIn } from '../../engine/src/save-store.js'; import { farOf, peaks } from '../../tools/long/far.mjs'; import { WEATHERS } from '../../tools/sky/make_weather.mjs';

const TIERS = ['high', 'mid', 'low']; const s = (more) => ({ land: 'alpine', ...more }); const road = Array.from({ length: 60 }, (_, i) => [i * 10, 5 + i * 0.2, 0]);

test('left out, none of it is there and a game weighs what it weighed', () => {
  for (const t of TIERS) { assert.equal(weighVerge(s(), t), 0); assert.ok(weighScenery(s({ road: {}, verge: {} }), t) > weighScenery(s(), t)); }
  const { rules } = longRules({ vehicle: group({ speed: number(1, 9, 'x') }, 'car') }); const of = rules.scenery.of; for (const k of ['road', 'verge', 'far', 'sky', 'clouds']) assert.equal(of[k].optional, true, k); for (const k of ['road', 'verge']) for (const [n, r] of Object.entries(of[k].of)) assert.equal(r.optional, true, `${k}.${n}`);
});
test('the verge: the settings win over what is taken by itself, a weak device gets less, more is heavier', () => {
  assert.deepEqual(vergeOf({ verge: { grass: 0 } }), { grass: 0, shrubs: 0.4, stones: 0.4, reach: 60 }); const w = (v, t) => weighVerge({ verge: v }, t); assert.ok(w({}, 'high') > w({}, 'mid') && w({}, 'mid') > w({}, 'low')); for (const k of ['grass', 'shrubs', 'stones']) assert.ok(w({ [k]: 1 }, 'high') > w({ [k]: 0 }, 'high'), k);
  assert.ok(weighVerge({ road: { shoulder: 1 } }, 'high') > weighVerge({ road: { shoulder: 0 } }, 'high')); assert.deepEqual(Object.keys(VERGE), TIERS); for (const l of Object.values(LANDS)) assert.equal(l.shrubs.length, 2);
});
test('an old road needs the photographs of the ground, and says so', () => { assert.match(sceneryFaults(s({ road: {}, ground: false }))[0].at, /road/); assert.deepEqual(sceneryFaults(s({ road: { cracks: 1 } })), []); });
test('weather: each has its sky, and all agree where the sun stands', () => {
  assert.deepEqual(Object.keys(SKIES), ['clear', 'cloudy', 'overcast']); for (const [k, v] of Object.entries(SKIES)) { assert.equal(v.name, k); assert.deepEqual(v.sun, SKIES.clear.sun); } assert.deepEqual(Object.keys(WEATHERS), ['cloudy', 'overcast']);
  assert.ok(SKIES.overcast.strength < 0.3 && SKIES.overcast.disc === 0); assert.equal(SKIES.clear.strength, undefined); assert.equal(SKIES.clear.clouds, undefined);
});
test('snow on the far mountains is no reason to cut the land again, their height is', () => {
  const cut = { far: { high: 900, from: 4000, lie: {}, shape: 2 } }; const now = (far) => notCut({ land: 'alpine', far }, cut); assert.equal(now({ high: 900, from: 4000 }), null); assert.equal(now({ high: 900, from: 4000, snow: 300 }), null); assert.match(now({ high: 1000, from: 4000 }), /scenery\.far/); assert.equal(notCut({ land: 'alpine', far: { high: 900 } }, { far: { high: 900, lie: {} } }), null);      // cut by an older version
});
test('mountains: single high ones, not a wall of one height, and the same number gives the same ones', () => {
  const f = peaks(4); const g = peaks(5); const v = []; for (let x = 0; x < 60; x++) for (let z = 0; z < 60; z++) { const y = f(x * 900, z * 900); assert.ok(y >= 0 && y <= 1); v.push(y); } v.sort((a, b) => a - b); const at = (q) => v[Math.floor(q * (v.length - 1))]; assert.ok(at(0.99) > at(0.5) * 2, `${at(0.5)} ${at(0.99)}`); assert.equal(f(1234, 5678), peaks(4)(1234, 5678)); assert.notEqual(f(1234, 5678), g(1234, 5678)); assert.equal(typeof farOf, 'function');
});
test('small parts: found by name in both numbers, others untouched, a name nobody bears is said', (t) => {
  const said = []; t.mock.method(console, 'warn', (m) => said.push(m)); const mat = (name) => Object.assign(new THREE.MeshStandardMaterial({ color: '#ffffff' }), { name }); const car = new THREE.Group(); const [a, b, c] = ['mirror', 'Mirrors.001', 'paint'].map((n) => new THREE.Mesh(new THREE.BoxGeometry(), mat(n))); car.add(a, b, c); const before = a.material;
  recolor(car, { mirror: '#59636B', chrome: '#111111' }); for (const m of [a, b]) assert.equal(m.material.color.getHexString(), '59636b'); assert.equal(c.material.color.getHexString(), 'ffffff'); assert.equal(before.color.getHexString(), 'ffffff', 'another car with the same material keeps its own'); assert.match(said[0], /no part called chrome.*mirror/s);
});
test('the rules know the parts and how one arrives, and refuse others', () => {
  const vehicle = group({ speed: number(1, 9, 'x') }, 'car'); for (const r of [longRules({ vehicle }).rules, countryRules({ people: [], vehicle, long: [1, 2], bend: 1 }).rules]) { assert.equal(r.level.of.arrive.optional, true); assert.equal(r.vehicle.of.colors.optional, true); assert.ok(r.vehicle.of.colors.of.mirror); const wrong = (colors) => JSON.stringify(problems({ values: { vehicle: { speed: 2, colors } }, texts: {}, name: 'x' }, { rules: { vehicle: r.vehicle }, texts: {} })); assert.match(wrong({ mirror: 'grey' }), /must be a colour/); assert.match(wrong({ roof: '#112233' }), /roof/); assert.doesNotMatch(wrong({ mirror: '#59636B' }), /vehicle/); }
});
test('a car whose save knows nothing of it waits on the road near by, looking along it', () => {
  const [x, z, yaw] = waiting(road, 203, 8); assert.ok(x >= 206 && x <= 220, `${x}`); assert.equal(z, 0); assert.ok(Math.abs(-Math.sin(yaw) - 1) < 1e-6); assert.ok(waiting(road, 9999, 0)[0] <= 590); assert.equal(waiting([], 0, 0), null); assert.equal(waiting(undefined, 0, 0), null);
});
test('a road that was moved or raised is another road', () => { const m = markOf(road); assert.equal(markOf(road.map((p) => [...p, 4])), m, 'its width does not count'); assert.notEqual(markOf(road.map(([x, y, z]) => [x, y + 0.5, z])), m); assert.match(m, /^[a-z0-9]{1,12}$/); });
test('the save keeps the vehicle, throws out nonsense, and is no spot on another road', (t) => {
  const kept = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) }; globalThis.addEventListener = () => {}; globalThis.document = { visibilityState: 'visible' }; t.after(() => { for (const k of ['localStorage', 'addEventListener', 'document']) delete globalThis[k]; });
  const save = openSave({ key: 'k' }); const put = (ride, land = 'abc') => save.setResume('p', { x: 5, z: 6, heading: 1, index: 0, id: 'end', ride, land }); put({ id: 'car', on: true, at: [5, 6, 1] }); assert.deepEqual(save.getResume('p', 'abc').ride, { id: 'car', on: true, at: [5, 6, 1] });
  put({ id: 'car', at: [5, 6, 1] }); assert.equal(save.getResume('p').ride.on, undefined, 'getting off is kept without a step'); put({ id: 'car', at: [25, 6, 1] }); assert.equal(save.getResume('p').ride.at[0], 25);
  assert.equal(save.getResume('p', 'other'), null); assert.equal(spotIn('k', 'p', 'other'), null); assert.ok(spotIn('k', 'p', 'abc')); assert.ok(spotIn('k', 'p'));
  const spot = (more) => clean({ v: 1, resume: { p: { x: 1, z: 2, heading: 0, index: 0, at: '2026-01-01T00:00:00Z', ...more } } }).resume.p; assert.equal(spot({ ride: { id: 'car', at: [1, null, 2] } }).ride, undefined); assert.equal(spot({ ride: 'car', land: 7 }).land, undefined); assert.equal(spot({}).x, 1);
});
test('every file of the scenery can be read: none of the other tests loads those that need a browser', () => {
  for (const d of ['kit', 'long', 'country']) { const u = new URL(`../../engine/src/${d}/`, import.meta.url); for (const f of readdirSync(u).filter((n) => n.endsWith('.js'))) { const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(new URL(f, u), 'utf8'), encoding: 'utf8' }); assert.equal(r.status, 0, `${d}/${f}: ${r.stderr}`); } }
});
test('the stand-in car has names for its parts, and a coloured part does not go on shining in its old colour', async () => {
  const { devCar } = await import('../../engine/src/dev/car-model.js'); const { recolor } = await import('../../engine/src/left.js'); const car = recolor(devCar({ paint: '#C4483A' }), { tyres: '#112233', rims: '#445566', inside: '#778899', trim: '#0A0B0C', chrome: '#DDEEFF' });
  const seen = new Map(); car.traverse((o) => { if (o.isMesh) seen.set(o.material.name, [o.material.color.getHexString(), o.material.emissive.getHexString()]); });
  assert.deepEqual(Object.fromEntries(seen), { paint: ['c4483a', 'c4483a'], tyres: ['112233', '112233'], rims: ['445566', '445566'], inside: ['778899', '778899'], trim: ['0a0b0c', '0a0b0c'], chrome: ['ddeeff', 'ddeeff'] });
});
test('a full verge ends sooner, a usual one where it always did', async () => { const { reachOf } = await import('../../engine/src/kit/verge-weight.js'); assert.equal(reachOf(130, 0.6, 0.6), 130); assert.equal(reachOf(130, 0, 0.6), 130); assert.ok(reachOf(130, 1, 0.6) < 95 && reachOf(130, 1, 0.6) > 80); });
