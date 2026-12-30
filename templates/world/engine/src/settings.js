// What a game says about itself in its game.json, made complete. No imports: the build reads it too (template/vite.config.mjs).
//   name       the game's name                       slug   a short word for addresses and file names: small letters, digits, dashes
//   id         what the browser saves progress under. Never change it, nor `slug`, in a game that people already play
//   site, url  printed on photos and used for sharing; leave them out until the game has an address
//   cover      the loading picture, a file in the game's public folder      languages   the languages its texts exist in: ["en"]
//   language   the one it opens in: "browser" takes the player's own, if the game has it; a code such as "de" takes that one. Left out: English.
//              Whatever the player picks in the menu, and ?lang= in the address, go first
//   credits    names a licence wants to see where the player can find them, shown under the menu: [{ text: "© OpenStreetMap contributors", url: "https://www.openstreetmap.org/copyright" }]; url may be left out
//   api        a server of your own on the same address, { "api": "/api" }: the game asks it who is playing, syncs the save of signed-in players with it (save-store.js),
//              and sends it counts of what is played and errors. Left out: everything stays in the player's browser
//   keys       the names under which the browser keeps things, where a website has names of its own: { "save": "mysite.save" }. Any of KEEPS; left out: `slug` and the word.
//              Never change one in a game that people already play: their save would be gone for them
//   stats      visitor statistics, { name, src, site, api, privacy }, loaded only after the visitor agrees. Left out: none, and nobody is asked
const plain = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** The language a game opens in. has(l): does it exist; wishes: navigator.languages */
export function opensIn({ language }, has, wishes = []) {
  if (language !== 'browser') return has(language) ? language : 'en';
  for (const w of wishes.map((l) => l.toLowerCase())) { const l = /^zh-(tw|hk|mo|hant)/.test(w) ? 'zh-tw' : w; for (const c of [l, l.split('-')[0]]) if (has(c)) return c; } return 'en';
}

/** The lines under the menu, as HTML; nothing if there are none */
export function creditsHtml({ credits = [] }) {
  if (!Array.isArray(credits)) throw new Error('game.json: credits has to be a list, [{ "text": "…", "url": "https://…" }]'); if (!credits.length) return '';
  return `<p id="credits" lang="en">${credits.map((c, i) => { if (!c?.text || typeof c.text !== 'string') throw new Error(`game.json: credits, number ${i + 1}, has no text`); if (c.url !== undefined && !/^https:\/\/[^\s"<>]+$/.test(c.url)) throw new Error(`game.json: credits, number ${i + 1}: url has to begin with https://`); return `<span>${c.url ? `<a href="${plain(c.url)}" target="_blank" rel="noopener">${plain(c.text)}</a>` : plain(c.text)}</span>`; }).join('')}</p>`;
}

const KEEPS = ['save', 'oldPassport', 'volume', 'look', 'intro', 'lang', 'consent', 'handover', 'again', 'lost', 'motion'];
function names(slug, keys) {
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) throw new Error('game.json: keys has to be a list of names, { "save": "mysite.save" }');
  for (const [k, v] of Object.entries(keys)) { if (!KEEPS.includes(k)) throw new Error(`game.json: keys knows no "${k}", only ${KEEPS.join(', ')}`); if (typeof v !== 'string' || !/^[\w.:/-]{1,80}$/.test(v)) throw new Error(`game.json: keys, ${k}: a name of letters, digits and . : / _ -`); }
  const all = { ...Object.fromEntries(KEEPS.map((k) => [k, k === 'motion' ? 'game.motion' : `${slug}.${k}`])), ...keys };
  const twice = Object.values(all).find((v, i, l) => l.indexOf(v) !== i); if (twice) throw new Error(`game.json: keys, "${twice}" stands for two things`);
  return all;
}

export function settings(own) {
  const { name, slug, id = slug, site = '', url = '', cover = '', languages = ['en'], language = 'en', stats = null, api = null, keys = {} } = own;
  if (!name || !/^[a-z0-9][a-z0-9-]*$/.test(slug || '')) throw new Error('game.json needs a name, and a slug of small letters, digits and dashes');
  if (language !== 'browser' && language !== 'en' && !languages.includes(language)) throw new Error(`game.json: language is "${language}", which is not in languages`);
  if (api !== null && !(typeof api === 'string' && /^\/[\w-][\w./-]*$/.test(api) && !api.endsWith('/'))) throw new Error('game.json: api is a path on the same address, such as "/api", without a slash at the end');
  return {
    game: { name, slug, id, cover, languages, language },
    BRAND: { name, nameHtml: plain(name), site, url, file: slug, api, stats, privacy: stats?.privacy || '' },
    // the names under which the browser keeps things
    KEYS: names(slug, keys),
  };
}
