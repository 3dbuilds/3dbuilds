// Player-facing text. English is the default and the fallback; other languages are partial overlays.
// Pick a language with ?lang=zh or in the pause menu. Keys live in en.json; never hard-code strings in the game code.
// languages.json lists the languages whose website pages are released ("live"); the website build reads the same list.
// The game itself plays every prepared language (the pause menu switches the language of this one page).
import shared from './en.json';
import languages from './languages.json';
import { opensIn } from '../settings.js';
import { BRAND, KEYS, game } from '../brand.js';

const names = { [`place.${game.slug}`]: game.name };          // for the list in the passport
const en = { ...shared, ...names };
const files = import.meta.glob(['./*.json', '!./en.json', '!./languages.json'], { import: 'default' });
const nameFiles = import.meta.glob(['../place-names/*.json', '!../place-names/en.json'], { import: 'default' });
const asked = new URLSearchParams(location.search).get('lang');
const usable = (l) => l === 'en' || (game.languages.includes(l) && !!files[`./${l}.json`]);      // game.json says which languages the game's own texts exist in
// the language picked in the pause menu is kept for later visits; an address with ?lang= still decides
const KEPT = KEYS.lang;
const kept = (() => { try { return localStorage.getItem(KEPT); } catch (err) { return null; } })();
export const lang = usable(asked) ? asked : usable(kept) ? kept : opensIn(game, usable, navigator.languages);
export const chooseLang = (l) => { try { localStorage.setItem(KEPT, l); } catch (err) { /* storage shut: the address still carries it */ } };
export const langs = Object.entries(languages.names).filter(([l]) => usable(l));
export const dateLocale = languages.dates[lang] ?? lang;
// links into the website: only released languages have pages of their own there, the others go to the English ones
const siteLang = languages.live.includes(lang) ? lang : 'en';
export const siteUrl = (path) => (siteLang === 'en' ? '' : `/${siteLang}`) + path;

// only the chosen language is downloaded; if that fails the game still starts, in English
const tables = { en };
if (lang !== 'en') {
  const called = nameFiles[`../place-names/${lang}.json`]?.().catch(() => null);           // without them: the English names
  try { tables[lang] = await files[`./${lang}.json`](); tables[lang] = { ...tables[lang], ...await called }; } catch (err) { console.warn('language file', err); tables[lang] = en; }
}
// The landmark brings its own texts (tasks, cards, people, names); they are looked up before the shared ones.
let own = {}; let ownEn = {};
export async function usePlaceText({ en: base, files: more, keep: words = {} }) {
  ownEn = base; own = base;
  if (lang !== 'en') {
    try { own = await more[`./i18n/${lang}.json`](); } catch (err) { console.warn('place language file', err); }
  }
  for (const [l, ws] of Object.entries(words)) KEEP[l] = [...ws, ...(KEEP[l] || [])];
  keepRx = keepRules();
}

// Line breaks: names and terms must never be split across lines ("大拱 / 门"). Chinese has no spaces, so each listed term
// gets word joiners (U+2060, zero width) between its characters; English names get no-break spaces. Same list idea as the
// site's KEEP_WORDS in site/pages/build.py.
const KEEP = {
  zh: ['国家公园', '步道起点', '步道', '拍照模式', '护照',
    '印章', '指南针', '小地图', '星星', '日落', '转角', '设备', '统计', '登录', '重新开始', '暂停', '照片', '音乐', '音效'],
  en: ['photo mode'],
};
const keepRules = () => Object.fromEntries(Object.entries(KEEP).map(([l, ws]) => [l,
  new RegExp([...ws].sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g')]));
let keepRx = keepRules();
const keep = (s) => {
  const rx = keepRx[lang];
  if (!rx) return s;
  return s.replace(rx, (w) => (lang === 'zh' ? [...w].join('\u2060') : w.replace(/ /g, '\u00a0')));
};

// for places that draw or show text outside the page flow (tab title, tooltips, canvas): word joiners can show as gaps
export const plain = (s) => s.replace(/\u2060/g, '');

export function t(key, vars) {
  let s = own[key] ?? tables[lang][key] ?? ownEn[key] ?? en[key] ?? key;
  if (s.includes('{')) s = s.replaceAll('{brand}', BRAND.name).replaceAll('{stats}', BRAND.stats?.name ?? '');      // the only two names every text may use
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return keep(s);
}

// Fill static markup: <el data-i18n="key"> sets text, data-i18n-title sets the title attribute (and the aria-label, if there is one), data-i18n-label the aria-label.
export function applyStaticText(root = document) {
  document.documentElement.lang = lang === 'zh-tw' ? 'zh-Hant' : lang;
  document.documentElement.dataset.lang = lang;
  document.title = plain(t('app.title'));
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-site]')) el.setAttribute('href', siteUrl(el.dataset.site));
  for (const el of root.querySelectorAll('[data-i18n-title]')) {
    el.title = plain(t(el.dataset.i18nTitle));
    if (el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.title);
  }
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', plain(t(el.dataset.i18nLabel)));
  document.documentElement.classList.remove('wording');      // index.html hid the English words until now
}
