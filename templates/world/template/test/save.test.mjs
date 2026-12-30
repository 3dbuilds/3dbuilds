// The save may belong to a whole website: what the engine does not know stays as it is, what it knows and is wrong goes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPhoto, clean, marksOf, mergeSaves, same } from '../../engine/src/save-data.js';
import { openSave, spotIn } from '../../engine/src/save-store.js';

const KEY = 'site.save'; const wait = (ms = 5) => new Promise((r) => { setTimeout(r, ms); }); const copy = (o) => JSON.parse(JSON.stringify(o));
const spot = (more = {}) => ({ x: 1, z: 2, heading: 0, index: 0, at: '2026-01-01T00:00:00Z', ...more });
const album = [{ id: 1, title: 'x' }]; const other = { a: { b: [1, null] } };
const site = (more = {}) => ({ v: 3, stamps: { gate: { at: '2026-01-01', ink: 'red' } }, photos: [{ place: 'gate', at: '2026-01-02', title: 'me' }], bestTimes: {}, endings: { gate: { count: 1, firstAt: '2026-01-01', mood: 'calm' } }, resume: { gate: spot({ note: { from: 'site' } }) }, updatedAt: '2026-01-03T00:00:00Z', album, other, ...more });
/** a browser's storage and a server, as far as the save needs them */
function world(t, { local = null, cloud, down = false } = {}) {
  const kept = new Map(local === null ? [] : [[KEY, typeof local === 'string' ? local : JSON.stringify(local)]]); const w = { kept, cloud, down, puts: 0, read: () => JSON.parse(kept.get(KEY)), full: false };
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => { if (w.full && k.includes('.broken.')) throw new Error('full'); kept.set(k, String(v)); } };
  globalThis.addEventListener = () => {}; globalThis.document = { visibilityState: 'visible' };
  globalThis.fetch = async (url, { method, body } = {}) => { if (w.down && !url.endsWith('/me')) throw new Error('down'); if (method === 'PUT') { w.puts += 1; w.cloud = JSON.parse(body).save; } return { ok: true, headers: { get: () => 'application/json' }, json: async () => copy(url.endsWith('/me') ? { user: { id: 1 } } : { save: w.cloud ?? null }) }; };
  t.after(() => { for (const k of ['localStorage', 'addEventListener', 'document', 'fetch']) delete globalThis[k]; }); return w;
}
const play = (s) => { s.setResume('gate', { x: 50, z: 60, heading: 1, index: 2, id: 'walk' }); s.addStamp('hall'); s.addPhoto('gate'); s.addEnding('gate', 90); };
const untouched = (s) => { assert.deepEqual(s.album, album); assert.deepEqual(s.other, other); assert.deepEqual(s.resume.gate.note, { from: 'site' }); assert.equal(s.stamps.gate.ink, 'red'); assert.equal(s.photos.find((p) => p.at === '2026-01-02').title, 'me'); assert.equal(s.endings.gate.mood, 'calm'); assert.equal(s.v, 3); };

test('a guest plays, saves and comes back: the website’s own fields are there, word for word', async (t) => {
  const w = world(t, { local: site() }); const s = openSave({ key: KEY }); await s.ready; play(s); untouched(w.read()); assert.equal(w.read().resume.gate.x, 50); assert.equal(w.read().endings.gate.count, 2);
  s.clearResume('gate'); untouched(w.read()); assert.equal(spotIn(KEY, 'gate'), null); untouched(openSave({ key: KEY }).data);
});
test('a signed-in player: after a round with the server they are there too, and nothing is sent when nothing changed', async (t) => {
  const w = world(t, { cloud: site() }); const s = openSave({ key: KEY, api: '/api' }); await s.ready; await wait(); assert.equal(w.puts, 0); untouched(w.read());
  play(s); await s.flush(); assert.equal(w.puts, 1); untouched(w.cloud); assert.ok(w.cloud.stamps.hall); await s.flush(); assert.equal(w.puts, 1);
});
test('a field only the server lacks is sent there', async (t) => {
  const { album: _, ...less } = site(); const w = world(t, { local: site(), cloud: less }); await openSave({ key: KEY, api: '/api' }).ready; await wait(); assert.equal(w.puts, 1); untouched(w.cloud);
});
test('a server that did not answer at first is read before anything is written to it', async (t) => {
  const w = world(t, { cloud: site(), down: true }); const s = openSave({ key: KEY, api: '/api' }); await s.ready; s.addStamp('hall'); w.down = false; await s.flush(true); assert.equal(w.puts, 0); await s.flush(); assert.equal(w.puts, 1); untouched(w.cloud); assert.ok(w.cloud.stamps.hall);
});
test('what the website writes while the game is open is not written over', async (t) => {
  const w = world(t, { local: site() }); const s = openSave({ key: KEY }); w.kept.set(KEY, JSON.stringify(site({ album: [] }))); s.addStamp('hall'); assert.deepEqual(w.read().album, []); assert.ok(w.read().stamps.hall);
});
test('two copies differ in a strange field: whoever changed it is right, else the later one', () => {
  const old = site(); const played = site({ updatedAt: '2026-02-02T00:00:00Z' }); const drawn = site({ album: [2], updatedAt: '2026-02-01T00:00:00Z' });
  for (const [a, b] of [[played, drawn], [drawn, played]]) { assert.deepEqual(mergeSaves(a, b, marksOf(old)).album, [2]); assert.deepEqual(mergeSaves(a, b).album, album); }
  assert.deepEqual(mergeSaves(site({ album: [3], updatedAt: '2026-02-02T00:00:00Z' }), drawn, marksOf(old)).album, [3]);
  assert.deepEqual(mergeSaves(site({ mine: 1 }), site({ yours: 2 })).mine, 1); assert.deepEqual(mergeSaves(site({ mine: 1 }), site({ yours: 2 })).yours, 2);
  assert.equal(mergeSaves(site({ v: 1 }), site({ v: 7 })).v, 7); assert.ok(same({ album: { a: 1, b: 2 } }, { album: { b: 2, a: 1 } })); assert.ok(!same({ album: 1 }, { album: 2 }));
});
test('an album changed on another device is not lost to a game played without a connection', async (t) => {
  const w = world(t, { local: site(), cloud: site() }); await openSave({ key: KEY, api: '/api' }).ready; w.cloud = site({ album: [{ id: 2 }], updatedAt: '2026-06-01T00:00:00Z' }); w.down = true;
  openSave({ key: KEY, api: '/api' }).addStamp('hall'); w.down = false; const s = openSave({ key: KEY, api: '/api' }); await s.ready; await wait(); assert.deepEqual(w.cloud.album, [{ id: 2 }]); assert.deepEqual(w.read().album, [{ id: 2 }]); assert.ok(w.cloud.stamps.hall);
});
test('known fields with something wrong in them are thrown away, strange neighbours or not', () => {
  for (const bad of [{ x: 'a' }, { z: null }, { heading: undefined }, { index: 1.5 }, { index: -2 }, { at: 5 }]) assert.deepEqual(clean(site({ resume: { gate: spot({ note: 1, ...bad }) } })).resume, {}, JSON.stringify(bad));
  const r = clean(site({ resume: { gate: spot({ note: 1, step: -1, played: 'x', y: 'x', part: 'yes', weather: '<b>', scene: 7, boat: { id: 'punt', at: 'x' } }) } })).resume.gate; assert.deepEqual(r, spot({ note: 1 }));
  const c = clean(site({ v: 'x', stamps: 'x', photos: { a: 1 }, bestTimes: { a: 'x', b: 5 }, endings: { a: 3, b: null }, resume: [] })); assert.deepEqual([c.v, c.stamps, c.photos, c.bestTimes, c.endings, c.resume], [1, {}, [], { b: 5 }, {}, {}]); assert.deepEqual(c.album, album);
  for (const s of [null, 5, 'x', [1]]) assert.deepEqual(clean(s).stamps, {}); assert.doesNotThrow(() => mergeSaves({ stamps: { a: null } }, { endings: { a: null } }));
});
test('a save that cannot be read is put aside before a new one is written, and stays when there is no room', async (t) => {
  for (const text of ['{"album":[1', '[1,2]', '5']) { const w = world(t, { local: text }); const s = openSave({ key: KEY }); assert.equal(w.kept.size, 1); s.addStamp('a'); s.addStamp('b'); const aside = [...w.kept].filter(([k]) => k.startsWith(`${KEY}.broken.`)); assert.deepEqual(aside.map(([, v]) => v), [text]); assert.ok(w.read().stamps.b); }
  const w = world(t, { local: '{"album":[1' }); w.full = true; openSave({ key: KEY }).addStamp('a'); assert.equal(w.kept.get(KEY), '{"album":[1');
  const good = world(t, { local: site() }); openSave({ key: KEY }).addStamp('a'); assert.equal(good.kept.size, 1);
});
test('more than 200 photos: only the game’s own oldest of that place go', () => {
  const at = (n) => new Date(1e12 + n * 1000).toISOString(); const theirs = [{ place: 'gate', at: at(0), title: 'x' }, ...Array.from({ length: 300 }, (_, i) => ({ place: 'old', at: at(i) }))]; const own = Array.from({ length: 200 }, (_, i) => ({ place: 'gate', at: at(i + 1) }));
  const all = addPhoto([...theirs, ...own], 'gate', at(999)); assert.equal(all.length, 501); assert.ok(theirs.every((p) => all.includes(p))); assert.ok(!all.includes(own[0])); assert.ok(all.includes(own[1])); assert.equal(clean({ photos: all }).photos.length, 501);
});
