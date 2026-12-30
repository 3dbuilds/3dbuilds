// Photographed ground for a long road (engine/src/country/photo.js, tools/ground, footOf in tools/long/cut_long.mjs). How it looks can only be seen in the browser.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { test } from 'node:test'; import { NEAR, sheetsOf, unused } from '../../engine/src/country/photo.js'; import { createMaterials } from '../../engine/src/country/look.js'; import { footOf } from '../../tools/long/cut_long.mjs';

test('the five grey pictures end up in the right channel', () => {
  const size = 4; const grey = new Uint8Array(size * size * 5).map((_, i) => 10 * (1 + Math.floor(i / 16)) + (i % 16 === 7 ? 1 : 0)); const { near, face } = sheetsOf(grey, size);
  assert.deepEqual([...near.image.data.slice(0, 4)], [10, 20, 30, 50]); assert.deepEqual([...near.image.data.slice(28, 32)], [11, 21, 31, 51]); assert.equal(face.image.data[0], 40); assert.equal(face.image.data[7], 41); assert.ok(near.generateMipmaps && face.generateMipmaps);
});
test('close by there are 512 points to a metre, 256 on a weak device, and the files stay small', () => {
  for (const [name, side, most] of [['ground', 1024, 1.4e6], ['ground-low', 512, 4e5]]) {
    const b = readFileSync(new URL(`../../engine/public/ground/${name}.webp`, import.meta.url)); assert.equal(b.toString('latin1', 8, 16), 'WEBPVP8 '); assert.equal(b.readUInt16LE(26) & 0x3fff, side); assert.equal(b.readUInt16LE(28) & 0x3fff, side * 5); assert.ok(b.length < most, `${b.length} bytes`); assert.equal(side / NEAR, name === 'ground' ? 512 : 256);
  }
});
test('the materials are made with photographs and without, for every road', () => {
  const photos = sheetsOf(new Uint8Array(4 * 4 * 5).fill(128), 4); for (const low of [false, true]) for (const road of ['paved', 'track', 'piste']) for (const p of [null, photos]) { const m = createMaterials({ low }, { road, photos: p, bands: [{ above: 5, color: '#887766' }, { above: 90, color: '#ffffff', deep: true }], water: { at: [0, 0], size: 50, level: 2 } }); assert.ok(m.ground.colorNode && m.boulder.colorNode); assert.equal(Boolean(m.ground.normalNode), !low); }
});
test('broken stone belongs at the foot of a face: not on it, not above it, not on a gentle slope', () => {
  const face = (x) => (x < 0 ? 0 : x > 8 ? 20 : x * 2.5); const foot = footOf(face); assert.ok(foot(-2, 0) > 0.8); assert.equal(foot(-9, 0), 0); assert.ok(foot(4, 0) < 0.05); assert.equal(foot(12, 0), 0); const hill = footOf((x) => x * 0.45); assert.equal(hill(3, 3), 0);
});
test('photographs that the materials did not take are told of, and only those', () => {
  const photos = sheetsOf(new Uint8Array(4 * 4 * 5).fill(128), 4); assert.equal(unused(null), null); createMaterials({ low: true }, {}); assert.match(unused(photos), /photos: extra\?\.photos/); createMaterials({ low: true }, { photos }); assert.equal(unused(photos), null);
});
