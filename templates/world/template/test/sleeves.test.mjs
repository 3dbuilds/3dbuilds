// A figure cut off at the elbows, seen through its own eyes on a bicycle: the cut is closed.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { BufferAttribute } from 'three';
import { closeHoles } from '../../engine/src/character.js';
test('a tube open at one end gets a lid, also where a seam splits its points in two; a closed one gets none', () => {
  const N = 8; const p = []; const ix = []; for (let r = 0; r < 2; r++) for (let i = 0; i <= N; i++) { const a = ((i % N) / N) * Math.PI * 2; p.push(Math.cos(a), r, Math.sin(a)); } p.push(0, 1, 0); const tip = p.length / 3 - 1;
  for (let i = 0; i < N; i++) { const [a, b, c, d] = [i, i + 1, N + 1 + i, N + 2 + i]; ix.push(a, c, b, b, c, d, c, tip, d); } const pos = new BufferAttribute(new Float32Array(p), 3);
  const lid = closeHoles(ix, pos); assert.equal(lid.length / 3, N - 2); assert.ok(lid.every((i) => pos.getY(i) === 0)); assert.equal(closeHoles([...ix, ...lid], pos).length, 0);
});
