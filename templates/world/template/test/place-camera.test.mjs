// The camera setting, the pictures of the design folder, and the sounds of a road.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { check } from '../check.mjs'; import { rules as walking } from '../../examples/lookout/rules.js'; import { cameraRule } from '../../engine/src/country/rules.js';
test('the walking sample takes the same camera setting as the others, and none is needed', () => { assert.equal(walking.camera.optional, true); assert.deepEqual(Object.keys(walking.camera.of), Object.keys(cameraRule.of)); for (const k of ['up', 'tilt']) assert.deepEqual([walking.camera.of[k].min, walking.camera.of[k].max], [cameraRule.of[k].min, cameraRule.of[k].max]); });
test('a picture in design/ that is not listed is mentioned, one that is part of the game still stops the check', () => {
  const d = mkdtempSync(join(tmpdir(), 'design-')); try {
    cpSync(fileURLToPath(new URL('../../examples/lookout', import.meta.url)), join(d, 'game'), { recursive: true }); mkdirSync(join(d, 'game/design'), { recursive: true }); writeFileSync(join(d, 'game/design/shot.png'), 'x'); const a = check(d); assert.ok(a.warnings.some((w) => /design\/shot\.png is not listed/.test(w))); assert.ok(!a.errors.some((e) => /design/.test(e)));
    writeFileSync(join(d, 'game/public/shot.png'), 'x'); assert.ok(check(d).errors.some((e) => /public\/shot\.png is not listed/.test(e)));
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('every ground one can walk on has recordings that are there', () => { const src = readFileSync(new URL('../../engine/src/audio.js', import.meta.url), 'utf8'); for (const k of ['asphalt', 'cobble', 'rock', 'sand', 'wood', 'snow']) assert.match(src, new RegExp(`\\n  ${k}: \\{ steps: '(rock|sand|wood|snow)'`)); });
