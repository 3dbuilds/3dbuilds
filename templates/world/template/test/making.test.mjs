// The chip's programs are asked for together, and the page does not wait for each of them.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs'; import { inBackground, patience } from '../../engine/src/making.js';
const setup = () => {
  const asked = []; const plain = []; const lines = { getForRender(ro, list = null) { if (list) list.push(new Promise((done, fail) => { asked.push({ ro, done, fail }); })); else plain.push(ro); }, updateForRender(ro) { this.getForRender(ro); }, isReady: () => true };
  return { asked, plain, lines, usual: lines.updateForRender, renderer: { backend: { isWebGPUBackend: true }, _pipelines: lines } };
};
const scene = {}; const thing = { scene, object: {}, material: { name: '' } }; const quad = (name) => ({ scene: {}, object: { isQuadMesh: true }, material: { name } });
test('the scene and the steps after it wait in the background; what is drawn once and kept does not', async () => {
  const s = setup(); const m = inBackground(s.renderer, scene); const other = { scene: {}, object: {}, material: { name: '' } };
  for (const ro of [thing, quad('GTAO'), quad('PMREM_equirect'), other]) s.lines.updateForRender(ro); assert.equal(s.asked.length, 2); assert.equal(s.plain.length, 2); assert.equal(m.waiting, 2);
  const seen = []; const r = m.ready(1000, (k) => seen.push(k)); s.asked[0].done(); s.asked[1].fail(new Error('no')); assert.equal(await r, true, 'one that cannot be made holds nobody up'); assert.deepEqual(seen, [.5, 1]); assert.equal(m.asked, 2);
  m.end(); assert.equal(s.lines.updateForRender, s.usual);
});
test('a picture all round of the scene, taken once, is whole; only one that is taken again may lack things meanwhile', () => {
  const s = setup(); const land = { userData: {} }; const round = { scene: land, object: {}, material: { name: '' }, camera: { parent: { type: 'CubeCamera' } } }; inBackground(s.renderer, land);
  s.lines.updateForRender(round); assert.deepEqual([s.asked.length, s.plain.length], [0, 1]); land.userData.draft = true; s.lines.updateForRender(round); assert.deepEqual([s.asked.length, s.plain.length], [1, 1]);
  s.lines.updateForRender({ ...round, camera: { parent: null } }); assert.equal(s.asked.length, 2);
  const main = readFileSync(new URL('../../engine/src/main.js', import.meta.url), 'utf8'); assert.match(main, /scene\.userData\.making = Boolean\(making\) && i < 3;/); assert.match(main, /scene\.userData\.making = false; making\?\.end\(\)/);
});
test('a slow computer is not waited for without end, and the ordinary way comes back only when all are made', async () => {
  const s = setup(); const m = inBackground(s.renderer, scene); s.lines.updateForRender(thing); assert.equal(await m.ready(20), false); m.end(); assert.notEqual(s.lines.updateForRender, s.usual);
  s.asked[0].done(); await new Promise((r) => { setTimeout(r, 5); }); assert.equal(m.waiting, 0); assert.equal(s.lines.updateForRender, s.usual); assert.equal(await m.ready(20), true);
});
test('without WebGPU, or with another three inside, everything goes as before', () => {
  assert.equal(inBackground({ backend: {}, _pipelines: setup().lines }, scene), null); assert.equal(inBackground({ backend: { isWebGPUBackend: true } }, scene), null);
});
// a browser that lets every new buffer wait for the programs before it (Safari's engine), with things that need programs a, b, b, c
const slowSetup = (wait = 60, broken = '') => {
  const made = new Map(); const asked = []; const drawn = []; let lose; const lost = new Promise((r) => { lose = r; });
  const lines = { get: (ro) => ro.data, isReady: (ro) => !!ro.data.pipeline && made.get(ro.kind) === true, updateForRender(ro) { this.getForRender(ro); },
    getForRender(ro, list = null) { if (ro.data.pipeline) return; ro.data.pipeline = {}; if (made.has(ro.kind)) return; made.set(ro.kind, false); asked.push(ro.kind); if (wait !== null && list) list.push(new Promise((r) => { setTimeout(() => { made.set(ro.kind, ro.kind !== broken); r(); }, 5); })); else list?.push(new Promise(() => {})); } };
  const device = { lost, createBuffer: () => ({ getMappedRange() { const t = performance.now(); while (performance.now() - t < (wait ?? 60)); }, unmap() {}, destroy() {} }) };
  const ros = ['a', 'b', 'b', 'c'].map((kind, i) => ({ kind, i, scene, object: {}, material: { uuid: kind, name: '' }, data: {} }));
  const renderer = { backend: { isWebGPUBackend: true, device }, _pipelines: lines, _currentRenderContext: { id: 1 }, _nodes: { updateBefore() {} }, _objects: { get: (o) => o } };
  Object.setPrototypeOf(renderer, { _renderObjectDirect(ro) { lines.updateForRender(ro); if (lines.isReady(ro)) drawn.push(ro.i); } });
  return { renderer, asked, drawn, lose, draw: () => { drawn.length = 0; for (const ro of ros) renderer._renderObjectDirect(ro, ro.material); } };
};
test('where a buffer waits for the programs, one is asked for at a time and the last picture has everything', async () => {
  const s = slowSetup(); const m = inBackground(s.renderer, scene); s.draw(); assert.equal(m.slow, true); assert.deepEqual(s.asked, ['a', 'b'], 'twice slow is proof, and nothing else is asked for in that picture');
  const seen = []; await m.settle(s.draw, (k) => seen.push(k)); assert.deepEqual(s.asked, ['a', 'b', 'c']); assert.deepEqual(s.drawn, [0, 1, 2, 3]); assert.equal(seen.at(-1), 1); assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'the bar never goes back');
  m.end(); assert.equal(Object.hasOwn(s.renderer, '_renderObjectDirect'), false);
});
test('a quick browser is asked for all at once, as before', async () => {
  const s = slowSetup(0); const m = inBackground(s.renderer, scene); s.draw(); assert.equal(m.slow, false); assert.deepEqual(s.asked, ['a', 'b', 'c']); await m.settle(s.draw); s.draw(); assert.deepEqual(s.drawn, [0, 1, 2, 3]);
});
test('one at a time from the first on when told so, and a program that cannot be made is left out', async () => {
  const s = slowSetup(0, 'b'); const m = inBackground(s.renderer, scene, true); s.draw(); assert.deepEqual(s.asked, ['a']); await m.settle(s.draw, null, 500); assert.deepEqual(s.asked, ['a', 'b', 'c']); assert.deepEqual(s.drawn, [0, 3]);
});
test('time in another tab does not count as standing still', async () => {
  globalThis.document = { visibilityState: 'hidden' }; let over = false; const p = patience(20); p.gone.then(() => { over = true; }); const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
  try { await sleep(60); assert.equal(over, false); globalThis.document.visibilityState = 'visible'; await sleep(60); assert.equal(over, true); } finally { p.stop(); delete globalThis.document; }
});
test('no program made for a long time, or a lost chip, is told and not waited for', async () => {
  const s = slowSetup(null); const m = inBackground(s.renderer, scene); s.draw(); await assert.rejects(m.settle(s.draw, null, 30), { stuck: true });
  const q = slowSetup(null); const n = inBackground(q.renderer, scene); q.draw(); q.lose(); await assert.rejects(n.settle(q.draw), { stuck: true });
});
test('three still has inside what this leans on', () => {
  const read = (f) => readFileSync(new URL(`../../node_modules/three/src/renderers/common/${f}`, import.meta.url), 'utf8'); const p = read('Pipelines.js'); assert.match(p, /getForRender\( renderObject, promises = null \)/); assert.match(p, /updateForRender\( renderObject \)/); assert.match(p, /isReady\( renderObject \)/);
  const r = read('Renderer.js'); assert.match(r, /this\._pipelines\.updateForRender\( renderObject \)/); assert.match(r, /if \( this\._pipelines\.isReady\( renderObject \) \)/); assert.match(r, /this\._handleObjectFunction = this\._renderObjectDirect/); assert.match(r, /_renderObjectDirect\( object, material, scene, camera, lightsNode, group, clippingContext, passId \)/); assert.match(r, /this\._objects\.get\( object, material, scene, camera, lightsNode, this\._currentRenderContext, clippingContext, passId \)/); assert.match(r, /this\._nodes\.updateBefore\( renderObject \)/); assert.match(read('extras/PMREMGenerator.js'), /material\.name = `PMREM_/);
});
