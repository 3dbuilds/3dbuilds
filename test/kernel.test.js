// Runs the real OpenCascade kernel in Node. Skipped when the dev
// dependencies are not installed (`npm install` first).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHandler } from '../src/worker-core.js';
import { defaults, generators } from '../src/generators/index.js';

const require = createRequire(import.meta.url);
let have = true;
try { require.resolve('replicad-opencascadejs'); } catch { have = false; }

async function loadReplicad() {
  const r = await import('replicad');
  const { pathToFileURL } = await import('node:url');
  const { dirname, join } = await import('node:path');
  const dist = dirname(require.resolve('replicad-opencascadejs'));
  const { default: opencascade } = await import(pathToFileURL(join(dist, 'replicad_single.js')).href);
  const wasm = join(dist, 'replicad_single.wasm');
  const OC = await opencascade({ locateFile: () => wasm });
  r.setOC(OC);
  return r;
}

test('kernel builds the plate with the analytic volume and exports STEP/STL', { skip: !have && 'npm install first', timeout: 120000 }, async () => {
  const handle = createHandler(loadReplicad);
  const gen = generators['mounting-plate'];
  const params = defaults(gen);
  const built = await handle({ id: 1, type: 'build', payload: { generator: gen.id, params } });
  assert.ok(built.ok, built.error);
  const [x, y, z] = built.out.size;
  assert.ok(Math.abs(x - 80) < 1e-6 && Math.abs(y - 30) < 1e-6 && Math.abs(z - 4) < 1e-6);
  assert.ok(Math.abs(built.out.volume - gen.expectedVolume(params)) < 0.5);

  const step = await handle({ id: 2, type: 'step' });
  assert.ok(step.ok, step.error);
  const back = await handle({ id: 3, type: 'importStep', payload: await step.out.blob.arrayBuffer() });
  assert.ok(back.ok, back.error);
  assert.ok(Math.abs(back.out.volume - built.out.volume) < 0.5);

  const stl = await handle({ id: 4, type: 'stl' });
  assert.ok(stl.ok && stl.out.blob.size > 84);

  const bad = await handle({ id: 5, type: 'build', payload: { generator: gen.id, params: { ...params, spacing: 78 } } });
  assert.equal(bad.ok, false);
});
