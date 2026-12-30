// The check that plays the game: what it makes of its measurements, and what it serves. Playing itself needs a browser: node template/try.mjs
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
import { badButtons, host, judge } from '../try.mjs';

const good = { loaded: true, seconds: 3, bytes: 4e6, tier: 'low', chip: 'ANGLE (Apple M4)', phone: true, slower: 4, used: 0.2, started: true, moved: 1.8, looked: 0.6, both: [1, 0.4], frame: [390, 784], buttons: [{ name: 'run', x: 300, y: 600, w: 60, h: 60 }], menu: { opened: true, closed: true }, scrolled: 0, flat: [], errors: [], missing: [], outside: [], views: { p1: { fps: 58, worst: 20, triangles: 2e5, draws: 100 } } };
const of = (more) => Object.fromEntries(judge({ ...good, ...more }).filter((q) => q.result !== 'good').map((q) => [q.what, q.result]));
test('a good game passes everything', () => { assert.deepEqual(of({}), {}); assert.ok(judge(good).length > 10); });
test('what is wrong is named, and nothing else', () => {
  assert.deepEqual(of({ loaded: false }), { loading: 'failed' }); assert.deepEqual(of({ errors: ['x'] }), { errors: 'failed' }); assert.deepEqual(of({ missing: ['/a.glb'] }), { files: 'failed' }); assert.deepEqual(of({ outside: ['x.org'] }), { 'other servers': 'look' });
  assert.deepEqual(of({ bytes: 15e6 }), { download: 'look' }); assert.deepEqual(of({ bytes: 30e6 }), { download: 'failed' }); assert.deepEqual(of({ started: false }), { starting: 'failed' }); assert.deepEqual(of({ moved: 0 }), { moving: 'failed' }); assert.deepEqual(of({ looked: 0 }), { 'looking round': 'failed' });
  assert.deepEqual(of({ both: [1, 0] }), { 'both thumbs': 'failed' }); assert.deepEqual(of({ menu: { opened: true, closed: false } }), { menu: 'failed' }); assert.deepEqual(of({ scrolled: 40 }), { 'the page around it': 'failed' }); assert.deepEqual(of({ flat: ['p1'] }), { picture: 'failed' }); assert.deepEqual(of({ ride: { kind: 'car', moved: 0 } }), { 'the car': 'failed' }); assert.deepEqual(of({ ride: { kind: 'ski', already: true, moved: 30 } }), {}); assert.deepEqual(of({ ride: { kind: 'ski', already: true, moved: 0 } }), { 'the ski': 'failed' }); assert.deepEqual(of({ ride: { kind: null } }), { 'getting on': 'look' }); assert.deepEqual(of({ broke: 'gone' }), { 'the check': 'failed' });
});
test('frames: slow fails, but not on a computer that cannot tell', () => {
  const at = (fps, more) => of({ views: { p1: { fps, worst: 40, triangles: 2e5, draws: 100 } }, ...more }); assert.deepEqual(at(20), { smoothness: 'failed' }); assert.deepEqual(at(40), { smoothness: 'look' }); assert.deepEqual(at(20, { used: 0.9 }), { smoothness: 'look' }); assert.deepEqual(at(60, { used: 0.9 }), {});
  assert.deepEqual(at(20, { again: 21, empty: 60 }), { smoothness: 'failed' }); assert.deepEqual(at(20, { again: 21, empty: null }), { smoothness: 'failed' }); assert.deepEqual(at(20, { again: 21, empty: 24 }), { smoothness: 'look' }); assert.deepEqual(at(20, { again: 55, empty: 60 }), { smoothness: 'look' }); assert.deepEqual(at(60, { again: 60, empty: 20 }), {}); assert.deepEqual(at(20, { chip: 'Google SwiftShader' }), { smoothness: 'look' });
  assert.deepEqual(of({ views: { p1: { fps: 60, worst: 17, triangles: 3e5, draws: 100 } } }), { weight: 'look' });
});
test('buttons: too small, off the screen, on top of each other', () => {
  const b = (name, x, y, w = 48, h = 48) => ({ name, x, y, w, h }); assert.deepEqual(badButtons([b('a', 0, 0), b('b', 50, 0)], [390, 700]), []); assert.equal(badButtons([b('a', 0, 0, 85, 30)], [390, 700]).length, 1); assert.equal(badButtons([b('a', 360, 0)], [390, 700]).length, 1); assert.equal(badButtons([b('a', 0, 0), b('b', 30, 30)], [390, 700]).length, 1);
});
test('it serves the folder and nothing above it, and notes what was not there', async (t) => {
  const d = mkdtempSync(join(tmpdir(), 'world-')); t.after(() => rmSync(d, { recursive: true, force: true })); writeFileSync(join(d, 'index.html'), 'hello'); writeFileSync(join(d, 'a.bin'), '0123456789'); const s = await host(d); t.after(s.close); const get = (p, headers) => fetch(`http://${s.game}${p}`, { headers });
  assert.match(await (await fetch(s.url)).text(), /<iframe/); assert.doesNotMatch(await (await fetch(`${s.url}empty`)).text(), /<iframe/); assert.equal(await (await get('/play/game/')).text(), 'hello'); const part = await get('/play/game/a.bin', { range: 'bytes=2-4' }); assert.equal(part.status, 206); assert.equal(await part.text(), '234'); assert.equal((await get('/play/game/%2e%2e%2f%2e%2e%2fetc%2fpasswd')).status, 404); assert.equal((await get('/other.js')).status, 404); assert.ok(s.seen.missing.includes('/other.js'));
});
