// The opening: the loading bar, the dark bars, and no English words for somebody who reads another language.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { readFileSync } from 'node:fs'; import vm from 'node:vm';
import { opensIn } from '../../engine/src/settings.js';
const read = (f) => readFileSync(new URL(`../../engine/${f}`, import.meta.url), 'utf8'); const page = read('index.html'); const main = read('src/main.js'); const css = read('src/style.css');

const first = /<script>\/\* The page is written in English[\s\S]*?\*\/\n([\s\S]*?)<\/script>/.exec(page)[1];
const open = ({ asked = '', early = false, kept = null, wishes = ['en-GB'], language = 'browser', shut = false }) => {
  const on = new Set(); const links = []; const els = [{ dataset: { i18n: 'place.landmark' }, textContent: 'The Road' }, { dataset: { i18n: 'loading.preparing' }, textContent: 'Preparing' }]; const root = { dataset: early ? { lang: 'de' } : {}, lang: 'en', classList: { add: (c) => on.add(c), remove: (c) => on.delete(c) } }; let after = null; const words = { language, has: ['en', 'de', 'zh', 'zh-tw'], files: { de: ['./assets/de-1.js', './assets/de-2.js'] } };
  vm.runInNewContext(first.replace('%WORDS%', JSON.stringify(words)).replace('%OPENS%', () => `${opensIn}`).replace('import(f)', 'load(f)'), { load: async (f) => { links.push(f); return { default: f.includes('-1') ? { 'loading.preparing': 'Gleich', 'place.landmark': 'x' } : { 'place.landmark': 'Die Straße' } }; }, URLSearchParams, location: { search: asked && `?lang=${asked}` }, navigator: { languages: wishes }, localStorage: { getItem: () => { if (shut) throw new Error('shut'); return kept; } }, setTimeout: (f, ms) => { after = [f, ms]; },
    document: { documentElement: root, getElementById: () => ({}), querySelectorAll: () => els } });
  return { on, links, after, els, root };
};
test('words: hidden only for somebody who gets another language, a second and a half at most, and its files are asked for at once', () => {
  for (const q of [{ asked: 'de' }, { kept: 'de' }, { wishes: ['de-AT', 'en'] }, { wishes: ['de'], shut: true }]) { const r = open(q); assert.ok(r.on.has('wording'), JSON.stringify(q)); assert.deepEqual(r.links, ['./assets/de-1.js', './assets/de-2.js']); assert.equal(r.after[1], 1500); r.after[0](); assert.equal(r.on.size, 0); }
  for (const q of [{}, { asked: 'en', kept: 'de' }, { wishes: ['fr'] }, { asked: 'xx' }, { wishes: ['de'], language: 'en' }]) { const r = open(q); assert.equal(r.on.size, 0, JSON.stringify(q)); assert.equal(r.links.length, 0); }
  assert.ok(open({ wishes: ['zh-HK'] }).on.has('wording')); assert.match(css, /html\.wording \[data-i18n\] \{ visibility: hidden; \}/); assert.match(read('src/i18n/index.js'), /classList\.remove\('wording'\)/);
});
test('words: on a slow line the loading picture takes them before the program is there; the program, once there, is not overruled', async () => {
  const r = open({ asked: 'de' }); await new Promise((ok) => { setTimeout(ok, 5); }); assert.deepEqual(r.els.map((e) => e.textContent), ['Die Straße', 'Gleich']); assert.equal(r.root.lang, 'de'); assert.equal(r.on.size, 0);
  const late = open({ asked: 'de', early: true }); await new Promise((ok) => { setTimeout(ok, 5); }); assert.equal(late.els[0].textContent, 'The Road');
});
test('the loading bar never goes back, says what it shows, and is full only when all is drawn and nothing was lost', () => {
  const made = /let filled = 0; const fill = [^\n]*/.exec(main)[0]; const barFill = { style: {} }; const fill = new Function('barFill', `${made} return fill;`)(barFill);
  assert.deepEqual([0.3, 0.85, 0.4, 0.92].map((f) => fill(f).percent), [30, 85, 85, 92]); assert.equal(barFill.style.transform, 'scaleX(0.92)');
  assert.equal([...main.matchAll(/barFill\.style\.transform/g)].length, 1, 'the bar moves in one place only'); assert.match(main, /if \(whole === 4 && !gone && [^\n]*fill\(1\)/); assert.equal([...main.matchAll(/fill\(1\)/g)].length, 1);
});
test('the dark bars let presses through, and are gone at once for photo mode and talks', () => { assert.match(css, /#bars \{[^}]*pointer-events: none/); assert.match(css, /body\.photo #bars, body\.talking #bars \{[^}]*0vh, 100% 0vh; transition: none/); assert.match(css, /prefers-reduced-motion: reduce\) \{ #bars \{ transition: none/); assert.doesNotMatch(css, /body\.(cine|intro)::(before|after)/); assert.ok(page.indexOf('id="bars"') < page.indexOf('id="hud"'), 'below the buttons while they slide out'); });
