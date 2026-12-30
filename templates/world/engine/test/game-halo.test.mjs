import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// realsky.js needs the browser build of three.js, so the two formulas are read out of the file and tried by themselves
const src = readFileSync(new URL('../src/realsky.js', import.meta.url), 'utf8');
const take = (name) => src.match(new RegExp(`export const ${name} = (.+);\\n`))[1];
const load = (name) => new Function('ICE', `return ${take(name)}`)(1.31);
const RAD = Math.PI / 180;

test('mock suns stand 22 degrees from a sun on the horizon and move out as it climbs', () => {
  const at = (h) => load('mockSun')(h * RAD) / RAD;
  assert.ok(Math.abs(at(0) - 21.84) < 0.1, `horizon: ${at(0)}`);
  assert.ok(Math.abs(at(22.8) - 25.5) < 0.2, `a low sun: ${at(22.8)}`);
  assert.ok(at(40) > at(22.8));
});

test('the arc round the zenith is 46 degrees above a sun at 22.8 degrees, and gone above 32', () => {
  const at = (h) => load('zenithArc')(h * RAD) / RAD;
  assert.ok(Math.abs(at(22.8) - 68.5) < 0.3, `${at(22.8)}`);
  assert.ok(at(33) > 180, 'no arc');
  assert.ok(at(31) < 90);
});

test('the night falls from none to all, and most of the day light is gone half way', () => {
  const at = load('nightfall');
  assert.ok(Math.abs(at(0)) < 1e-9 && Math.abs(at(1) - 1) < 1e-9);
  assert.ok(at(0.5) > 0.8 && at(0.25) < at(0.5));
});
