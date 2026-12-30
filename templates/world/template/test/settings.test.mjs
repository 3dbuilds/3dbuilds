import test from 'node:test';
import assert from 'node:assert/strict';
import { settings } from '../../engine/src/settings.js';

test('game.json: a name and a slug are enough, and nothing is sent or counted', () => {
  const { BRAND, KEYS, game } = settings({ name: 'Tom & <b>Jo</b>', slug: 'blue-hill' });
  assert.equal(BRAND.nameHtml, 'Tom &amp; &lt;b&gt;Jo&lt;/b&gt;'); assert.equal(BRAND.api, null); assert.equal(BRAND.stats, null); assert.equal(game.id, 'blue-hill'); assert.equal(KEYS.save, 'blue-hill.save');
  assert.equal(new Set(Object.values(KEYS)).size, Object.keys(KEYS).length);
});
test('game.json: a website’s own server and names, and what cannot be one is refused', () => {
  const g = { name: 'A', slug: 'a' }; const { BRAND, KEYS } = settings({ ...g, api: '/api', keys: { save: 'site.save', motion: 'site.motion' } });
  assert.equal(BRAND.api, '/api'); assert.equal(KEYS.save, 'site.save'); assert.equal(KEYS.motion, 'site.motion'); assert.equal(KEYS.lang, 'a.lang'); assert.equal(settings(g).KEYS.motion, 'game.motion');
  for (const api of ['', 'api', '//other.example', 'https://other.example/api', '/api/', 5]) assert.throws(() => settings({ ...g, api }), /api/, String(api));
  for (const keys of [{ saves: 'x' }, { save: '' }, { save: 5 }, { save: 'x', lang: 'x' }, { save: 'a.lang' }, ['x'], null]) assert.throws(() => settings({ ...g, keys }), /keys/, JSON.stringify(keys));
});
test('game.json: no name or a slug that cannot stand in an address is refused', () => {
  for (const bad of [{}, { name: 'A' }, { name: 'A', slug: 'Blue Hill' }, { name: 'A', slug: '../x' }, { slug: 'a' }]) assert.throws(() => settings(bad), /slug/);
});

test('the language a game opens in: English, the one it names, or the player’s own if the game has it', async () => {
  const { opensIn, settings } = await import('../../engine/src/settings.js'); const has = (l) => ['en', 'de', 'zh', 'zh-tw', 'pt'].includes(l);
  assert.equal(opensIn({}, has, ['de']), 'en'); assert.equal(opensIn({ language: 'de' }, has, ['fr']), 'de'); assert.equal(opensIn({ language: 'browser' }, has, ['fr-FR', 'de-AT', 'en']), 'de'); assert.equal(opensIn({ language: 'browser' }, has, ['ja']), 'en');
  assert.equal(opensIn({ language: 'browser' }, has, ['zh-Hant-HK']), 'zh-tw'); assert.equal(opensIn({ language: 'browser' }, has, ['zh-HK']), 'zh-tw'); assert.equal(opensIn({ language: 'browser' }, has, ['zh-CN']), 'zh'); assert.equal(opensIn({ language: 'browser' }, has, ['pt-BR']), 'pt');
  assert.throws(() => settings({ name: 'A', slug: 'a', languages: ['en'], language: 'de' }), /not in languages/); assert.equal(settings({ name: 'A', slug: 'a' }).game.language, 'en');
});
