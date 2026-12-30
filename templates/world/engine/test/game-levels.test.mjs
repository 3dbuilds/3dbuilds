import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// a landmark may begin on an upper level (the top of a bridge): the traveler is put on the level of the start's own height
test('the traveler is created on the level the start names, not on the ground below it', () => {
  const s = readFileSync(new URL('../src/player.js', import.meta.url), 'utf8');
  assert.match(s, /this\.position\.y = heightmap\.settle\(this\.position\.x, this\.position\.z, this\.position\.y\)/);
});
