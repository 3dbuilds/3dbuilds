import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// slim.js needs the browser build of three.js, so the part that finds where a shadow falls is read out and tried by itself
const src = readFileSync(new URL('../src/slim.js', import.meta.url), 'utf8');
const fall = new Function(`${src.match(/export (function fall[\s\S]+?\n}\n)/)[1]} return fall;`)();
const up = (deg) => ({ x: 0, y: Math.sin(deg * Math.PI / 180), z: -Math.cos(deg * Math.PI / 180) });      // the sun in the north

test('a 3 m pole under a low sun throws a shadow of 7.1 m, away from the sun', () => {
  const [x, y, z, far] = fall([0, 3, 0], up(22.8), () => 0);
  assert.equal(x, 0); assert.equal(y, 0);
  assert.ok(Math.abs(z - 7.14) < 0.03, `${z}`);
  assert.ok(Math.abs(far - 7.74) < 0.03, `${far}`);
});

test('on ground that climbs away from the sun the shadow is shorter and ends on the ground', () => {
  const [, y, z] = fall([0, 3, 0], up(45), (x, zz) => zz * 0.2);
  assert.ok(Math.abs(z - 2.5) < 0.01, `${z}`); assert.ok(Math.abs(y - 0.5) < 0.01, `${y}`);
});

test('the foot of a pole keeps its shadow at the foot', () => {
  const [x, , z, far] = fall([4, 0, -2], up(22.8), () => 0);
  assert.deepEqual([x, z, far], [4, -2, 0]);
});
