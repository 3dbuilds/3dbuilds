// The names under the menu, and what the check says about them.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { appendFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { creditsHtml } from '../../engine/src/settings.js'; import { check } from '../check.mjs';
test('each name is a line, with or without a link, and nothing gets into the page as code', () => {
  assert.equal(creditsHtml({}), ''); const h = creditsHtml({ credits: [{ text: '© A <b> & "C"', url: 'https://a.org/x?y=1&z=2' }, { text: 'D' }] }); assert.equal((h.match(/<span>/g) || []).length, 2); assert.ok(!h.includes('<b>')); assert.ok(h.includes('href="https://a.org/x?y=1&amp;z=2"'));
  for (const c of [{ text: '' }, { url: 'https://a.org' }, { text: 'x', url: 'javascript:alert(1)' }, { text: 'x', url: 'https://a.org/" onclick="x' }]) assert.throws(() => creditsHtml({ credits: [c] }), /number 1/); assert.throws(() => creditsHtml({ credits: 'x' }), /has to be a list/);
});
test('a licence that wants a name is mentioned until there is one, and so is a folder written by mistake', () => {
  const d = mkdtempSync(join(tmpdir(), 'credits-')); try {
    cpSync(fileURLToPath(new URL('../../examples/lookout', import.meta.url)), join(d, 'game'), { recursive: true }); const said = () => check(d).warnings.join('\n'); assert.doesNotMatch(said(), /wants|asks for a name|by mistake/);
    writeFileSync(join(d, 'game/map.png'), 'x'); appendFileSync(join(d, 'game/ASSETS.md'), '\n| map.png | https://www.openstreetmap.org | OpenStreetMap contributors | ODbL 1.0 | none |\n'); mkdirSync(join(d, 'undefined')); assert.match(said(), /map\.png: the licence asks for a name/); assert.match(said(), /folder called undefined/);
    const f = join(d, 'game/game.json'); writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), credits: [{ text: '© OpenStreetMap contributors' }] })); assert.doesNotMatch(said(), /asks for a name/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
