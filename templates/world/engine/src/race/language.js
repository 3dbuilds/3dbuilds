// The race's words in the language of the game. English is in words.js; a language that is missing or does not load leaves the English.
import { lang } from '../i18n/index.js';
import { inWords } from './words.js';
const files = import.meta.glob('./words/*.json', { import: 'default' });
let table = {}; if (lang !== 'en') { try { table = (await files[`./words/${lang}.json`]?.()) || {}; } catch (err) { console.warn('race language file', err); } }
/** own: the game's own wording, race.words: an object, or a function that gets the language and returns one */
export const words = (own) => inWords(table, typeof own === 'function' ? own(lang) : own);
export const rtl = lang === 'ar';
