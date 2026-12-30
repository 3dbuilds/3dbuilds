// What may be changed about a game without writing code, and the check that keeps it playable. No imports: it runs in Node, in the build,
// on a server and in the browser.
//   change.json      the values: hero, light, visitors, level. Data only. An AI on a website writes this file and i18n/en.json, nothing else
//   rules.js         what each value may be, written by whoever made the game and never by that AI. It exports
//     rules          { name: rule }, see below
//     texts          { 'place.title': 40 }: every text of i18n/en.json and how many characters it may have
//     check(values)  what no single range can say (is the path too steep?): returns [{ at, say }]. Called only when all values are in range
// A rule is one of
//   { type: 'number', min, max }      { type: 'whole', min, max }      { type: 'choice', of: ['a', 'b'] }      { type: 'color' }  (#RRGGBB)
//   { type: 'yes-no' }                { type: 'list', of: rule, min, max }  (min, max: how many)               { type: 'group', of: { name: rule } }
//   { type: 'tuple', of: [rule, …] }  for a point: one rule for each number
// each with `about`, one sentence for the AI, and `optional: true` where the value may be left out.
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const show = (v) => { const s = JSON.stringify(v) ?? String(v); return s.length > 60 ? `${s.slice(0, 57)}…` : s; };

function look(v, rule, at, out) {
  const no = (say) => { out.push({ at, say }); };
  switch (rule.type) {
    case 'number': case 'whole':
      if (typeof v !== 'number' || !Number.isFinite(v)) no(`must be a number, not ${show(v)}`);
      else if (rule.type === 'whole' && !Number.isInteger(v)) no(`must be a whole number, not ${v}`);
      else if (v < rule.min || v > rule.max) no(`must be between ${rule.min} and ${rule.max}, not ${v}`);
      return;
    case 'choice': if (!rule.of.includes(v)) no(`must be one of ${rule.of.join(', ')}, not ${show(v)}`); return;
    case 'color': if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) no(`must be a colour like #FFE2BC, not ${show(v)}`); return;
    case 'yes-no': if (typeof v !== 'boolean') no(`must be true or false, not ${show(v)}`); return;
    case 'list':
      if (!Array.isArray(v)) { no('must be a list'); return; }
      if (v.length < rule.min || v.length > rule.max) { no(`must have ${rule.min} to ${rule.max} entries, not ${v.length}`); return; }
      v.forEach((w, i) => look(w, rule.of, `${at}.${i}`, out)); return;
    case 'tuple':
      if (!Array.isArray(v) || v.length !== rule.of.length) { no(`must be a list of ${rule.of.length} values`); return; }
      v.forEach((w, i) => look(w, rule.of[i], `${at}.${i}`, out)); return;
    case 'group': {
      if (!plain(v)) { no('must be a group of named values'); return; }
      const to = (k) => (at ? `${at}.${k}` : k);
      for (const k of Object.keys(v)) if (!own(rule.of, k)) out.push({ at: to(k), say: 'is not something that can be changed' });
      for (const [k, r] of Object.entries(rule.of)) if (own(v, k)) look(v[k], r, to(k), out); else if (!r.optional) out.push({ at: to(k), say: 'is missing' });
      return;
    }
    default: throw new Error(`rules.js: ${at} has the unknown type ${rule.type}`);
  }
}

const NAME = 40;
function words(s, most, at, out) {
  if (typeof s !== 'string' || !s.trim()) out.push({ at, say: 'must be a text' });
  else if ([...s].length > most) out.push({ at, say: `may have ${most} characters, not ${[...s].length}` });
  else if (/[<>\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s)) out.push({ at, say: 'may not hold < > or control characters' });
}

/** Everything that is wrong, as [{ at, say }]. An empty list: the game can be built. */
export function problems({ values, texts, name }, { rules, texts: allowed, check }) {
  const out = []; look(values, { type: 'group', of: rules }, '', out);
  if (name !== undefined) words(name, NAME, 'name', out);
  if (texts !== undefined) {
    if (!plain(texts)) out.push({ at: 'text', say: 'must be a group of texts' });
    else {
      for (const k of Object.keys(texts)) if (own(allowed, k)) words(texts[k], allowed[k], `text:${k}`, out); else out.push({ at: `text:${k}`, say: 'is not a text of this game' });
      for (const k of Object.keys(allowed)) if (!own(texts, k)) out.push({ at: `text:${k}`, say: 'is missing' });
    }
  }
  if (!out.length && check) out.push(...check(values));
  return out;
}

/** Tries changes on a copy: { 'light.sun': '#FFE2BC', 'level.path.3.0': -20, 'text:place.title': 'A hill', name: 'My hill' }; null takes an optional value
 *  away. All or nothing: returns { ok: true, game } with the new { values, texts, name }, or { ok: false, problems }, and `game` itself stays as it was. */
export function change(game, wanted, book) {
  const next = JSON.parse(JSON.stringify(game)); const bad = [];
  if (!plain(wanted)) return { ok: false, problems: [{ at: '', say: 'the changes must be a group: { "light.sun": "#FFE2BC" }' }] };
  for (const [at, v] of Object.entries(wanted)) {
    if (at === 'name') { next.name = v; continue; }
    if (at.startsWith('text:')) { const k = at.slice(5); if (own(book.texts, k)) next.texts[k] = v; else bad.push({ at, say: 'is not a text of this game' }); continue; }
    const way = at.split('.'); const last = way.pop(); let o = next.values;
    for (const k of way) o = o !== null && typeof o === 'object' && own(o, k) ? o[k] : undefined;
    if (o === null || typeof o !== 'object' || last === '__proto__' || (Array.isArray(o) && !own(o, last))) { bad.push({ at, say: 'is not something that can be changed' }); continue; }
    if (v === null && !Array.isArray(o)) delete o[last]; else o[last] = v;
  }
  if (bad.length) return { ok: false, problems: bad };
  const wrong = problems(next, book); return wrong.length ? { ok: false, problems: wrong } : { ok: true, game: next };
}

/** The rules as plain data, with the values as they are now: what an AI is given to read before it changes anything. */
export const manual = (game, book) => ({ now: game, rules: book.rules, texts: book.texts, name: { characters: NAME } });
export const say = (list) => list.map((p) => `  ${p.at || 'change.json'} ${p.say}`).join('\n');
