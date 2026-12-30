import test from 'node:test';
import assert from 'node:assert/strict';
import { REACH, decode, encode, ripples, shoreMap } from '../src/shore.js';

// land west of x = 0: a beach for z < 0, a cliff for z > 0
const height = (x, z) => (x > 0 ? -3 : z < 0 ? Math.min(2, -x * 0.03) + 0.01 : 25);
const m = shoreMap({ height, box: [-100, -200, 300, 200], cell: 4 }); const at = (x, z) => { const k = (Math.round((z + 200) / 4) * m.nx + Math.round((x + 100) / 4)) * 2; return [decode(m.data[k]), m.data[k + 1] / 255]; };
test('the distance to the land is right near the edge and further out', () => {
  for (const x of [4, 12, 40, 100, 160]) for (const z of [-120, 0, 120]) assert.ok(Math.abs(at(x, z)[0] - x) < 1 + x * 0.02, `${x} ${z}: ${at(x, z)[0]}`);
  assert.equal(at(-40, 0)[0], 0); assert.equal(at(260, 0)[0], REACH);
});
test('a beach and a cliff are told apart', () => { assert.ok(at(20, -120)[1] > 0.6); assert.ok(at(20, 120)[1] < 0.05); });
test('no land at all: far everywhere', () => { const s = shoreMap({ height: () => -5, box: [0, 0, 40, 40], cell: 4 }); assert.ok(s.data.every((v, i) => (i % 2 ? v === 0 : v === 255))); });
test('the byte keeps the first metres fine', () => { assert.ok(Math.abs(decode(encode(3)) - 3) < 0.15); });
test('the ripples repeat without a seam and are level on average', () => {
  const { data, size } = ripples({ size: 128 }); const v = (i, j, c) => data[((j % size) * size + (i % size)) * 4 + c]; let inner = 0; let seam = 0; let mean = 0;
  for (let j = 0; j < size; j++) { inner += Math.abs(v(60, j, 0) - v(61, j, 0)); seam += Math.abs(v(size - 1, j, 0) - v(size, j, 0)); for (let i = 0; i < size; i++) mean += v(i, j, 0); }
  assert.ok(seam < inner * 1.6 + size, `${seam} ${inner}`); assert.ok(Math.abs(mean / size / size - 128) < 1.5);
});
