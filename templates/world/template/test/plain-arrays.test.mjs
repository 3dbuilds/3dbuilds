// The numbered properties of shader nodes get names when a game is built, or Safari stores every array the slow way (template/plain-arrays.mjs).
import assert from 'node:assert/strict'; import { existsSync, readFileSync } from 'node:fs'; import { test } from 'node:test'; import { named, plainArrays } from '../plain-arrays.mjs';
const file = (n) => new URL(`../../node_modules/three/build/${n}`, import.meta.url); const installed = existsSync(file('three.tsl.js'));

test('every place in the three.js that is installed is found, none is left', { skip: !installed && 'three is not installed' }, () => {
  for (const n of ['three.tsl.js', 'three.webgpu.js']) { const was = readFileSync(file(n), 'utf8'); const now = named(n, was); assert.equal(now.split('\n').length, was.split('\n').length); assert.doesNotMatch(now, /proto\[ i \] = \{/); assert.doesNotMatch(now, /(World|View|model)Matrix\[ \d/); assert.throws(() => named(n, now), /another three\.js/); }
});
test('only shader nodes are touched, and another three.js stops the build', () => {
  assert.throws(() => named('three.tsl.js', 'const a = 1;'), /another three\.js/);
  const p = plainArrays(); assert.equal(p.transform('worldMatrix[ 0 ]', '/a/engine/src/world.js'), null); assert.equal(p.transform('x', '/n/three/build/three.core.js'), null); assert.throws(() => p.transform('x', '/n/three/build/three.tsl.js?v=1'), /another three\.js/);
  const nine = 'modelMatrix[ 0 ].x + data[ 0 ] + a.modelMatrix[ 1 ];\n'.repeat(9); assert.equal(named('three.webgpu.js', nine), 'modelMatrix.cell0.x + data[ 0 ] + a.modelMatrix[ 1 ];\n'.repeat(9));
});
