import assert from 'node:assert/strict'; import { test } from 'node:test'; import { begin, tierFor } from '../../engine/src/drawn-with.js';

test('what draws is asked after the start: a browser that offers WebGPU and has no card for it draws with WebGL 2', async () => {
  const three = (after, wrong) => ({ backend: { isWebGPUBackend: true }, async init() { if (wrong) throw wrong; this.backend = after; } }); const none = new Error('no graphics');
  assert.deepEqual(await begin(three({ isWebGPUBackend: true })), { gpu: true, failed: null }); assert.deepEqual(await begin(three({ isWebGLBackend: true })), { gpu: false, failed: null }); assert.deepEqual(await begin(three(null, none)), { gpu: false, failed: none });
});

test('the quality one starts with: without WebGPU never the highest, with it as before', () => {
  assert.equal(tierFor({ gpu: true }), 'high'); assert.equal(tierFor({ gpu: false }), 'mid'); assert.equal(tierFor({ gpu: true, weak: true }), 'mid');
  assert.equal(tierFor({ gpu: true, touch: true }), 'mid'); assert.equal(tierFor({ gpu: true, touch: true, small: true }), 'low'); assert.equal(tierFor({ gpu: true, touch: true, weak: true }), 'low'); assert.equal(tierFor({ gpu: false, touch: true }), 'low');
  assert.equal(tierFor({ gpu: true, low: true }), 'low'); assert.equal(tierFor({ gpu: false, asked: 'high' }), 'high', 'what the address asks for wins');
});
