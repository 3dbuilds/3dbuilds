// Helpers beside the page make the chip's programs first. Whatever goes wrong with them, the page makes the programs itself, one at a time, and nobody is told.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { helpers, inWords, remember } from '../../engine/src/helpers.js'; const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
const setup = (how = () => 'ok', o = {}) => {
  let now = 0; const log = { most: 0, page: [], helped: [], ended: 0 }; const own = { createShaderModule: () => ({}), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}), async createRenderPipelineAsync(d) { log.page.push(d.label); log.most = Math.max(log.most, ++now); await wait(3); now--; return { label: d.label }; } };
  const device = Object.create(own); device.features = new Set(['a']); const notes = remember(device); let n = 0;
  const start = () => { const k = n++; if (how(k, 'start') === 'throw') throw new Error('no workers'); const w = { terminate() { log.ended++; }, postMessage(m) { if (m.bye) return; const what = how(k, m.up ? 'up' : 'job', m); setTimeout(() => { if (what === 'silent') return; if (what === 'lost') { w.onmessage({ data: { lost: true } }); return; } if (what === 'crash') { w.onerror({ preventDefault() { log.quiet = true; } }); return; } if (m.job && what === 'ok') log.helped.push(m.job.rest.label); w.onmessage({ data: { id: m.id, ok: what === 'ok' } }); }, 2); } }; return w; };
  const crew = helpers(device, notes, { count: 2, start, most: 40, ...o }); const layout = device.createPipelineLayout({ bindGroupLayouts: [device.createBindGroupLayout({ entries: [{ binding: 0, visibility: 2, buffer: {} }] })] });
  const desc = (label) => ({ label, layout, vertex: { module: device.createShaderModule({ code: `v${label}` }), entryPoint: 'main', buffers: [] }, fragment: { module: device.createShaderModule({ code: `f${label}` }), targets: [{ format: 'x' }] }, multisample: { count: 4 }, depthStencil: undefined });
  return { device, notes, crew, log, desc, all: () => Promise.all(['1', '2', '3', '4', '5'].map((l) => device.createRenderPipelineAsync(desc(l)))) };
};
const labels = (r) => r.map((p) => p.label).join('');
test('a helper is told exactly what the page would ask for', () => {
  const s = setup(); const d = s.desc('1'); assert.deepEqual(inWords(d, s.notes), { layout: [[{ binding: 0, visibility: 2, buffer: {} }]], vertex: { entryPoint: 'main', buffers: [], code: 'v1' }, fragment: { targets: [{ format: 'x' }], code: 'f1' }, rest: { label: '1', multisample: { count: 4 } } });
  assert.equal(inWords({ ...d, layout: {} }, s.notes), null, 'something unknown in it'); s.notes.forget(); assert.equal(Object.hasOwn(s.device, 'createShaderModule'), false);
});
test('each is made by a helper first, then by the page, also when the description is used again meanwhile', async () => {
  const s = setup(); assert.equal(await s.crew.up(), true); const d = s.desc('1'); const p = s.device.createRenderPipelineAsync(d); d.label = 'x'; d.vertex = null; d.multisample.count = 1; assert.equal((await p).label, '1'); assert.equal(labels(await s.all()), '12345'); assert.equal(s.log.helped.length, 6);
  s.crew.stop(); await wait(330); assert.equal(s.log.ended, 2, 'none stays'); assert.equal(Object.hasOwn(s.device, 'createRenderPipelineAsync'), false);
});
test('no workers here, or no graphics in them: nothing is changed', async () => {
  for (const how of [() => 'throw', (k, w) => (w === 'up' ? 'no' : 'ok'), (k, w) => (w === 'up' ? 'crash' : 'ok'), (k, w) => (w === 'up' ? 'silent' : 'ok')]) { const s = setup(how); assert.equal(await s.crew.up(), false); assert.equal(s.crew.alive, false); assert.equal(Object.hasOwn(s.device, 'createRenderPipelineAsync'), false); assert.equal(labels(await s.all()), '12345'); s.crew.stop(); }
});
test('lost on the way, broken, silent for too long, or a program that fails: the page makes them itself, one at a time', async () => {
  for (const bad of ['lost', 'crash', 'silent', 'no']) { const s = setup((k, w) => (w === 'job' ? bad : 'ok')); assert.equal(await s.crew.up(), true); assert.equal(labels(await s.all()), '12345', bad); assert.equal(s.log.most, 1, `${bad}: one at a time`); assert.equal(s.crew.alive, bad === 'no', bad); assert.equal(s.log.quiet, bad === 'crash' || undefined, 'not told to the page as an error'); s.crew.stop(); }
});
test('one that fails leaves the work to the others', async () => { const s = setup((k, w) => (w === 'job' && k === 0 ? 'silent' : 'ok')); await s.crew.up(); assert.equal(labels(await s.all()), '12345'); assert.equal(s.crew.count, 1); assert.equal(s.log.helped.length, 4); s.crew.stop(); });
test('sent home early, nothing is left hanging', async () => { const s = setup((k, w) => (w === 'job' ? 'silent' : 'ok'), { most: 5000 }); await s.crew.up(); const p = s.all(); s.crew.stop(); assert.equal(labels(await p), '12345'); });
test('a computer gets as many helpers as it has processors to spare, a phone never more than two', async () => {
  const { crewFor } = await import('../../engine/src/helpers.js'); assert.equal(crewFor({ touch: true, cores: 12 }), 2); for (const [cores, n] of [[undefined, 2], [2, 2], [4, 2], [6, 4], [8, 6], [16, 6]]) assert.equal(crewFor({ cores }), n);
});
