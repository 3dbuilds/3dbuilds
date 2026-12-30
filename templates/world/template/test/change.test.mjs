// What can be changed without code: good values pass, bad ones are stopped, and nothing is half done.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { change, manual, problems } from '../../engine/src/change.js';
import { makeLand } from '../../examples/lookout/land.js';
import { load, mustFit, save } from '../change.mjs';

const sample = resolve(import.meta.dirname, '../../examples/lookout'); const { game, book } = await load(sample);
const at = (wanted) => { const r = change(game, wanted, book); return r.ok ? 'ok' : r.problems.map((p) => p.at).join(); };
const copy = (t) => { const d = mkdtempSync(join(tmpdir(), 'world-')); t.after(() => rmSync(d, { recursive: true, force: true })); cpSync(sample, d, { recursive: true, filter: (f) => !/public|node_modules/.test(f.slice(sample.length)) }); return d; };

test('the sample keeps to its own rules, and the rules are plain data an AI can read', () => {
  assert.deepEqual(problems(game, book), []); assert.deepEqual(JSON.parse(JSON.stringify(manual(game, book))), manual(game, book));
});
test('good changes go through and leave the original alone', () => {
  const before = JSON.stringify(game);
  const r = change(game, { name: 'My hill', 'light.sun': '#ffaa66', hero: 'm3', visitors: [], 'level.path.0.0': 34, 'text:place.title': '小山 & me', stance: null }, book);
  assert.ok(r.ok, JSON.stringify(r.problems)); assert.equal(r.game.values.level.path[0][0], 34); assert.equal('stance' in r.game.values, false); assert.equal(JSON.stringify(game), before);
});
test('each kind of wrong value is stopped where it stands', () => {
  for (const [wanted, where] of [
    [{ 'light.strength': 9 }, 'light.strength'], [{ 'light.strength': '5' }, 'light.strength'], [{ 'light.strength': null }, 'light.strength'], [{ 'light.sun': 'red' }, 'light.sun'], [{ 'light.sun': 'url(x)' }, 'light.sun'],
    [{ hero: '../../secret' }, 'hero'], [{ 'level.stones': 2.5 }, 'level.stones'], [{ 'level.stones': 1e9 }, 'level.stones'], [{ 'level.path': [[0, 0]] }, 'level.path'], [{ 'level.path.0': [0] }, 'level.path.0'],
    [{ 'level.path.99': [0, 0] }, 'level.path.99'], [{ 'light.new': 1 }, 'light.new'], [{ code: 'x' }, 'code'], [{ 'nothing.here': 1 }, 'nothing.here'], [{ light: [] }, 'light'], [{ level: null }, 'level'],
    [{ '__proto__.x': 1 }, '__proto__.x'], [{ 'constructor.x': 1 }, 'constructor.x'], [{ 'light.__proto__': {} }, 'light.__proto__'],
    [{ 'text:place.title': '<img src=x>' }, 'text:place.title'], [{ 'text:place.title': 'x'.repeat(33) }, 'text:place.title'], [{ 'text:place.title': ' ' }, 'text:place.title'], [{ 'text:other': 'x' }, 'text:other'], [{ name: '' }, 'name'], [{ name: 7 }, 'name'],
  ]) assert.equal(at(wanted), where, JSON.stringify(wanted));
  for (const none of [null, [], 'x', 3]) assert.equal(change(game, none, book).ok, false);
  assert.equal({}.x, undefined);
});
test('values that are in range by themselves but make no game together are stopped', () => {
  const path = (p) => ({ 'level.path': p });
  assert.match(at({ 'level.sight.at': [-40, 30] }), /level\.sight\.at/);                                    // the needle on the path
  assert.match(at(path([[0, 0], [2, 1], [30, 0], [60, 0]])), /level\.path\.1/);                              // two bends on one spot
  assert.match(at({ ...path([[0, 0], [10, 0], [20, 0], [30, 0]]), visitors: [] }), /level\.path/);           // too short
  assert.match(at({ 'level.start': 0, 'level.top': 30, ...path([[30, 40], [10, 40], [-10, 30], [-30, 20]]), visitors: [] }), /level\.path/);      // too steep
  assert.match(at({ 'visitors.0.to': 300 }), /visitors\.0\.to/); assert.match(at({ 'visitors.0.from': 115 }), /visitors\.0\.to/);
  assert.match(at({ hero: 'w3' }), /visitors\.0\.who/); assert.match(at({ 'visitors.0.who': ['m3', 'm3'] }), /visitors\.0\.who/);
  assert.match(at({ 'level.hill': { at: [0, -45], height: 38, wide: 50, deep: 48 } }), /level\.sight/);       // the hill in front of the view
  assert.equal(at({ 'level.hill.deep': 12 }), 'level.hill.height');                                             // a cone
});
test('one wrong value among good ones: nothing is written', async (t) => {
  const d = copy(t); const files = ['change.json', 'game.json', 'i18n/en.json']; const read = () => files.map((f) => readFileSync(join(d, f), 'utf8')); const before = read();
  assert.equal((await save(d, { name: 'New', 'light.strength': 99 })).ok, false); assert.deepEqual(read(), before);
  assert.equal((await save(d, { name: 'New', 'light.strength': 4 })).ok, true); assert.equal((await load(d)).game.name, 'New'); assert.equal(JSON.parse(read()[1]).slug, 'lookout'); await mustFit(d);
});
test('a file written past the check stops the build, and a game without change.json is left alone', async (t) => {
  const d = copy(t); const v = JSON.parse(readFileSync(join(d, 'change.json'), 'utf8')); v.light.exposure = 50; writeFileSync(join(d, 'change.json'), JSON.stringify(v));
  await assert.rejects(mustFit(d), /light\.exposure must be between/);
  writeFileSync(join(d, 'change.json'), '{'); await assert.rejects(mustFit(d), /not valid JSON/);
  rmSync(join(d, 'rules.js')); await assert.rejects(mustFit(d), /belong together/); rmSync(join(d, 'change.json')); await mustFit(d);
});
test('many random games: whatever the check lets through has a path one can walk', () => {
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const make = (r) => { switch (r.type) { case 'number': return r.min + rnd() * (r.max - r.min); case 'whole': return Math.floor(r.min + rnd() * (r.max - r.min)); case 'choice': return r.of[Math.floor(rnd() * r.of.length)]; case 'color': return '#808080';
    case 'list': return Array.from({ length: r.min + Math.floor(rnd() * (Math.min(r.max, 8) - r.min + 1)) }, () => make(r.of)); case 'tuple': return r.of.map(make); default: return Object.fromEntries(Object.entries(r.of).map(([k, q]) => [k, make(q)])); } };
  let good = 0; for (let i = 0; i < 60; i++) { const values = make({ type: 'group', of: book.rules }); values.visitors = []; const bad = problems({ values }, book); assert.ok(Array.isArray(bad)); good += !bad.length; if (!bad.length) { const land = makeLand(values.level); assert.ok(land.height.every(Number.isFinite) && land.length >= 60); } for (const p of bad) assert.doesNotMatch(p.say, /NaN|undefined/); }
  assert.ok(good < 60);
});
test('the command says no with a list and changes nothing', () => {
  const run = (...a) => spawnSync(process.execPath, [resolve(import.meta.dirname, '../change.mjs'), '--sample', ...a], { encoding: 'utf8' });
  assert.equal(run().status, 0); const bad = run('--set', '{"light.strength":99}'); assert.equal(bad.status, 1); assert.match(bad.stderr, /Nothing was changed:\n {2}light\.strength must be between 2 and 8, not 99/);
  assert.equal(JSON.parse(run('--rules').stdout).now.values.hero, 'w1');
});

test('a server that stays open sees a changed rules.js at once', async (t) => {
  const { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs'); const { join } = await import('node:path'); const { mustFitNow } = await import('../change.mjs');
  // beside the samples, so that '#engine/…' is found
  const d = mkdtempSync(join(sample, '..', 'tmp-')); t.after(() => rmSync(d, { recursive: true, force: true })); cpSync(sample, d, { recursive: true }); await mustFitNow(d);
  const rules = join(d, 'rules.js'); const was = readFileSync(rules, 'utf8'); const next = `${was}\nrules.light.of ? (rules.light.of.sun = { type: 'number', min: 0, max: 1 }) : 0;\n`; writeFileSync(rules, next); await assert.rejects(mustFitNow(d), /cannot be used/); writeFileSync(rules, was); await mustFitNow(d);
});
