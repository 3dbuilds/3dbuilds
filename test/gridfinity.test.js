import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler } from '../src/worker-core.js';
import { defaults, generators } from '../src/generators/index.js';
import * as bin from '../src/generators/gridfinity-bin.js';
import * as plate from '../src/generators/gridfinity-baseplate.js';

const require = createRequire(import.meta.url);
let have = true;
try { require.resolve('replicad-opencascadejs'); } catch { have = false; }

test('generators are registered', () => {
  assert.ok(generators['gridfinity-bin'] && generators['gridfinity-baseplate']);
});

test('default bin and baseplate validate cleanly', () => {
  assert.deepEqual(bin.validate(defaults(bin)), { errors: [], warnings: [] });
  assert.deepEqual(plate.validate(defaults(plate)), { errors: [], warnings: [] });
});

test('bin rejects out-of-range and non-numeric values', () => {
  assert.ok(bin.validate({ ...defaults(bin), gridX: 9 }).errors.length);
  assert.ok(bin.validate({ ...defaults(bin), heightU: 1 }).errors.length);
  assert.ok(bin.validate({ ...defaults(bin), divX: NaN }).errors.length);
});

test('bin footprint and height follow the 42 mm / 7 mm grid', () => {
  const p = { ...defaults(bin), gridX: 2, gridY: 1, heightU: 6 };
  assert.deepEqual(bin.footprint(p), [83.5, 41.5]);
  assert.ok(Math.abs(bin.totalHeight(p) - 46.4) < 1e-9);
  assert.equal(bin.totalHeight({ ...p, lip: 0 }), 42);
});

test('baseplate layout splits a drawer to fit the bed', () => {
  const l = plate.layout({ ...defaults(plate), drawerW: 210, drawerD: 168, bed: 220 });
  assert.deepEqual([l.nx, l.ny, l.pieces], [5, 4, 1]);
  const split = plate.layout({ ...defaults(plate), drawerW: 420, drawerD: 168, bed: 220 });
  assert.equal(split.nx, 10);
  assert.equal(split.px, 2);
});

test('baseplate rejects a tiny drawer and too many pieces', () => {
  assert.ok(plate.validate({ ...defaults(plate), drawerW: 42, drawerD: 42 }).errors.length === 0);
  assert.ok(plate.validate({ ...defaults(plate), drawerW: 800, drawerD: 800, bed: 100 }).errors.some((e) => e.includes('36 pieces')));
});

async function loadReplicad() {
  const r = await import('replicad');
  const { pathToFileURL } = await import('node:url');
  const { dirname, join } = await import('node:path');
  const dist = dirname(require.resolve('replicad-opencascadejs'));
  const { default: opencascade } = await import(pathToFileURL(join(dist, 'replicad_single.js')).href);
  r.setOC(await opencascade({ locateFile: () => join(dist, 'replicad_single.wasm') }));
  return r;
}

test('kernel builds the default bin and baseplate with the expected size', { skip: !have && 'npm install first', timeout: 240000 }, async () => {
  const handle = createHandler(loadReplicad);
  const b = await handle({ id: 1, type: 'build', payload: { generator: 'gridfinity-bin', params: defaults(bin) } });
  assert.ok(b.ok, b.error);
  const [x, y, z] = b.out.size;
  assert.ok(Math.abs(x - 83.5) < 0.05 && Math.abs(y - 41.5) < 0.05, `footprint ${x} x ${y}`);
  assert.ok(Math.abs(z - bin.totalHeight(defaults(bin))) < 0.1, `height ${z}`);
  assert.ok(b.out.volume > 1000);

  const p = await handle({ id: 2, type: 'build', payload: { generator: 'gridfinity-baseplate', params: defaults(plate) } });
  assert.ok(p.ok, p.error);
  assert.ok(Math.abs(p.out.size[0] - 210) < 0.05 && Math.abs(p.out.size[1] - 168) < 0.05);
  assert.ok(Math.abs(p.out.size[2] - 5) < 0.05);

  const bad = await handle({ id: 3, type: 'build', payload: { generator: 'gridfinity-bin', params: { ...defaults(bin), gridX: 20 } } });
  assert.equal(bad.ok, false);
});
