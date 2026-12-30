// Where a rider's eyes look, and the settings of the camera and the evening in change.json.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { aroundTo, downTo, lookAlong, LOWEST, rest, WIDEST } from '../../engine/src/eyes.js'; import { countryRules } from '../../engine/src/country/rules.js';
test('the look follows a gentle slope and leaves a steep one, without a jump', () => {
  assert.equal(lookAlong(0), 0); assert.ok(lookAlong(0.1) > 0.08); assert.ok(Math.abs(lookAlong(-0.1) + 0.085) < 1e-9); const steep = lookAlong(-0.35); assert.ok(steep > -0.17 && steep < -0.12, `${steep}`); for (let s = -0.6; s < 0.3; s += 0.01) { const d = lookAlong(s + 0.01) - lookAlong(s); assert.ok(d > 0 && d < 0.0086); }
  assert.equal(lookAlong(-0.35, 0), -0); assert.equal(lookAlong(-0.3, 1), -0.3);
});
test('camera and evening may be left out, as older games have none', () => { const { rules } = countryRules({ people: ['m3'], vehicle: { type: 'group', of: {} }, half: 2, grade: 0.1, bend: 16, long: [200, 900] }); assert.equal(rules.camera.optional, true); assert.equal(rules.light.of.evening.optional, true); assert.equal(rules.light.of.evening.type, 'yes-no'); });

test('with arms and legs alone in the picture the look comes to rest before its end, and is free the other way', () => {
  const dt = 1 / 60; let p = 0; let step = 1; for (let i = 0; i < 300; i++) { const q = rest(p, p + 0.02, 0.7, dt); assert.ok(q >= p && q < 0.7); if (p > 0.5) assert.ok(q - p <= step + 1e-9); step = q - p; p = q; } assert.ok(p > 0.68);
  assert.equal(rest(p, p - 0.3, 0.7, dt), p - 0.3); assert.equal(rest(0.1, 0.2, 0.7, dt), 0.2); assert.ok(rest(0, 9, 0.7, dt) <= 0.7);      // one great pull
  let q = 1.2; for (let i = 0; i < 60; i++) { const n = rest(q, q, 0.7, dt); assert.ok(n < q && n >= 0.7 && q - n < 0.1); q = n; } assert.ok(q < 0.701);
  assert.ok(downTo(0.5, 0.9, LOWEST, 1.2, dt) < downTo(0.5, 0.9, LOWEST, 0, dt)); for (const s of [1, -1]) { assert.ok(Math.abs(aroundTo(s, 3 * s, WIDEST, dt)) <= WIDEST); assert.equal(aroundTo(s, 0.5 * s, WIDEST, dt), 0.5 * s); } assert.equal(aroundTo(0.2, -0.2, WIDEST, dt), -0.2);
});
