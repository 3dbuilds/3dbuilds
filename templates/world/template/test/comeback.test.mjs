// The graphics are lost in the middle of a game (engine/src/comeback.js): start afresh once, then ask.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { addressOf, comeBack, keepRide, lostBefore, takeRide } from '../../engine/src/comeback.js';
import { settings } from '../../engine/src/settings.js';

const key = settings({ name: 'A', slug: 'blue-hill' }).KEYS.lost;
function setup({ visible = true, busy = false, kept = new Map(), storage = true } = {}) {
  const doc = new EventTarget(); doc.visibilityState = visible ? 'visible' : 'hidden'; const said = [];
  Object.assign(globalThis, { document: doc, sessionStorage: { getItem: (k) => { if (!storage) throw new Error('blocked'); return kept.get(k) ?? null; }, setItem: (k, v) => kept.set(k, v) } });
  const s = { busy, doc, said, kept, renderer: { onDeviceLost() { said.push('noted'); } } };
  comeBack(s.renderer, { key, busy: () => s.busy, ask: () => said.push('ask'), reload: () => said.push('reload') }); return s;
}

test('nothing is lost: nothing happens and nothing is kept', async () => {
  const a = setup(); a.doc.visibilityState = 'hidden'; a.doc.dispatchEvent(new Event('visibilitychange')); a.doc.visibilityState = 'visible'; a.doc.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => { setTimeout(r, 450); }); assert.deepEqual(a.said, []); assert.equal(a.kept.size, 0);
});
test('lost once: the page starts afresh; lost again soon: the player is asked; lost much later: afresh', () => {
  const a = setup(); a.renderer.onDeviceLost({ reason: null }); a.renderer.onDeviceLost({ reason: null }); assert.deepEqual(a.said, ['noted', 'reload', 'noted']); assert.deepEqual([...a.kept.keys()], ['blue-hill.lost']);
  const b = setup({ kept: a.kept }); b.renderer.onDeviceLost({ reason: 'unknown' }); assert.deepEqual(b.said, ['noted', 'ask']);
  const c = setup({ kept: a.kept }); c.renderer.onDeviceLost({ reason: 'unknown' }); assert.deepEqual(c.said, ['noted', 'ask'], 'a third time as well');
  a.kept.set(key, String(Date.now() - 6 * 60 * 1000)); const d = setup({ kept: a.kept }); d.renderer.onDeviceLost({}); assert.deepEqual(d.said, ['noted', 'reload']);
});
test('given up on purpose: nothing; no storage: the player is asked, so that it never goes round for ever', () => {
  const a = setup(); a.renderer.onDeviceLost({ reason: 'destroyed' }); assert.deepEqual(a.said, ['noted']); assert.equal(a.kept.size, 0);
  const b = setup({ storage: false }); b.renderer.onDeviceLost({}); assert.deepEqual(b.said, ['noted', 'ask']);
});
test('a page in the background waits until it is looked at, the passport page until it is closed', async () => {
  const a = setup({ visible: false }); a.renderer.onDeviceLost({}); assert.deepEqual(a.said, ['noted']);
  a.doc.visibilityState = 'visible'; a.doc.dispatchEvent(new Event('visibilitychange')); assert.deepEqual(a.said, ['noted', 'reload']);
  const b = setup({ busy: true }); b.renderer.onDeviceLost({}); assert.deepEqual(b.said, ['noted']);
  b.busy = false; await new Promise((r) => { setTimeout(r, 500); }); assert.deepEqual(b.said, ['noted', 'reload']);
});
test('in a race with friends the page comes back into its room, not into a new one', () => {
  assert.equal(addressOf('https://a.example/?room=new&tier=low', 'BCDF'), 'https://a.example/?room=BCDF&tier=low'); assert.equal(addressOf('https://a.example/?room=new', null), 'https://a.example/?room=new'); assert.equal(addressOf('https://a.example/x?lang=de#a', undefined), 'https://a.example/x?lang=de#a');
});
test('what one was riding: once, at the same spot only; without storage on foot', () => {
  const kept = new Map(); globalThis.sessionStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v), removeItem: (k) => kept.delete(k) }; const at = { x: 10, z: -4 };
  assert.equal(takeRide(key, at), null); keepRide(key, { id: 'car', ...at, yaw: 1 }); assert.deepEqual(takeRide(key, { x: 11, z: -4 }), { id: 'car', ...at, yaw: 1 }); assert.equal(takeRide(key, at), null, 'only once');
  keepRide(key, { id: 'car', ...at, yaw: 1 }); assert.equal(takeRide(key, { x: 90, z: 0 }), null, 'somewhere else'); keepRide(key, { id: 'car', ...at }); keepRide(key, null); assert.equal(takeRide(key, at), null, 'on foot the last time');
  kept.set(`${key}.ride`, 'nonsense'); assert.equal(takeRide(key, at), null); assert.equal(lostBefore(key), false); kept.set(key, '5'); assert.equal(lostBefore(key), true);
  globalThis.sessionStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } }; keepRide(key, { id: 'car', ...at }); assert.equal(takeRide(key, at), null); assert.equal(lostBefore(key), false);
});
test('every language says what happened and names the way out', () => {
  const dir = new URL('../../engine/src/i18n/', import.meta.url); const files = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'languages.json'); assert.equal(files.length, 19); const all = files.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'))['graphics.lost']);
  for (const [i, s] of all.entries()) assert.ok(s?.length > 20, files[i]); assert.equal(new Set(all).size, 19); assert.match(all[files.indexOf('en.json')], /close the browser and open it again/);
});
