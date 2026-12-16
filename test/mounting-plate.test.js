import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as plate from '../src/generators/mounting-plate.js';
import { defaults } from '../src/generators/index.js';

const base = defaults(plate);

test('default plate is valid with no warnings', () => {
  assert.deepEqual(plate.validate(base), { errors: [], warnings: [] });
});

test('rejects a hole that breaks through the plate edge', () => {
  const { errors } = plate.validate({ ...base, spacing: 78 });
  assert.ok(errors.includes('hole breaks through plate edge'));
});

test('rejects overlapping holes', () => {
  const { errors } = plate.validate({ ...base, hole: 60 });
  assert.ok(errors.some((e) => e.startsWith('holes overlap')));
});

test('rejects corner radius too large', () => {
  const { errors } = plate.validate({ ...base, radius: 15 });
  assert.ok(errors.includes('corner radius too large for plate'));
});

test('rejects non-positive sizes', () => {
  const { errors } = plate.validate({ ...base, thickness: 0 });
  assert.deepEqual(errors, ['thickness must be > 0']);
});

test('warns on a thin edge wall', () => {
  const { errors, warnings } = plate.validate({ ...base, spacing: 73 });
  assert.equal(errors.length, 0);
  assert.equal(warnings.length, 1);
});

test('analytic volume of the default plate', () => {
  assert.ok(Math.abs(plate.expectedVolume(base) - 9412.018) < 0.01);
});
