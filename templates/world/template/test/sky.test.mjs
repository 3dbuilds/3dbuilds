// The sun in a sky of the game's own, beside those the engine knows.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs'; import { sunOf } from '../../engine/src/sky-sun.js';
const known = JSON.parse(readFileSync(new URL('../../engine/src/skies.json', import.meta.url), 'utf8'));
test('the place says where the sun stands, otherwise the engine; neither is an error that says what to write', () => {
  assert.deepEqual(sunOf({ name: 'my-sky', sun: [200, 31.5] }, known), [200, 31.5]); assert.deepEqual(sunOf({ name: 'table-mountain' }, known), known['table-mountain']); assert.deepEqual(sunOf({ name: 'table-mountain', sun: [10, 5] }, known), [10, 5]);
  assert.throws(() => sunOf({ name: 'my-sky' }, known), /"my-sky" has no place of the sun.*make_sky/); for (const sun of [[1], ['a', 2], 30, [10, 120]]) assert.throws(() => sunOf({ name: 'my-sky', sun }, known), /it has to be/);
});
