// How a game is served while one works on it, and how it is built. dev.mjs calls this; there is nothing to set here.
// The page and the program are the engine's; the place, its texts and its files come from the game's folder:
//   game.json, place.js, i18n/en.json, public/ (its models, pictures and music)
// '@game/…' is that folder and '@engine/…' is engine/src, so a game's files can be moved without changing their imports.
import { plainArrays } from './plain-arrays.mjs';
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { creditsHtml, opensIn, settings } from '../engine/src/settings.js';
import { mustFit, mustFitNow } from './change.mjs';
import { walk } from './lib.mjs';

const TYPES = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2' };

// the game's own public folder, beside the engine's
function gameFiles(folder) {
  const pub = join(folder, 'public');
  return {
    name: 'game-files',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let path; try { path = decodeURIComponent((req.url || '').split('?')[0]); } catch { next(); return; }
        const file = resolve(pub, `.${path}`); let st = null;
        if (file.startsWith(pub + sep)) try { st = statSync(file); } catch { /* not one of the game's */ }
        if (!st?.isFile() || !['GET', 'HEAD'].includes(req.method)) { next(); return; }
        res.setHeader('content-type', TYPES[extname(file).toLowerCase()] || 'application/octet-stream'); res.setHeader('cache-control', 'no-cache'); res.setHeader('accept-ranges', 'bytes');
        const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); let from = 0; let to = st.size - 1;      // browsers ask for music in pieces
        if (part && Number(part[1]) < st.size) { from = Number(part[1]); if (part[2]) to = Math.min(to, Number(part[2])); res.statusCode = 206; res.setHeader('content-range', `bytes ${from}-${to}/${st.size}`); }
        res.setHeader('content-length', Math.max(0, to - from + 1));
        if (req.method === 'HEAD' || !st.size) res.end(); else createReadStream(file, { start: from, end: to }).pipe(res);
      });
    },
    generateBundle() {
      let files = []; try { files = walk(pub); } catch { /* a game without files of its own */ }
      for (const f of files) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(join(pub, f)) });
    },
  };
}

// The scans and photographs of the scenery (engine/public/kit, 6.6 MB) go only into games that ask for them: `scenery` in change.json
const SCENERY = /^(kit\/|sky\/(clear|cloudy|overcast)-)/;
export function onlyIfUsed(folder) {
  let out = null; return { name: 'game-scenery', apply: 'build', configResolved(c) { out = resolve(c.root, c.build.outDir); }, closeBundle() {
    if (!existsSync(out)) return;      // the build failed before it wrote anything: its own words are the ones to read
    let own = {}; try { own = JSON.parse(readFileSync(join(folder, 'change.json'), 'utf8')); } catch { /* a game without values */ } const s = own.scenery;
    for (const f of walk(out)) if (SCENERY.test(f) && !(s && (f.startsWith('kit/') ? (s.ground !== false || !/^kit\/ground-/.test(f)) : f.startsWith(`sky/${s.sky}-`))) && !existsSync(join(folder, 'public', f))) rmSync(join(out, f)); for (const d of ['kit', 'sky']) try { if (!readdirSync(join(out, d)).length) rmdirSync(join(out, d)); } catch { /* not there */ }
  } };
}

// %GAME.name%, %TEXT.place.title% and the like in engine/index.html
function fillPage(folder, base, root) {
  return {
    name: 'game-page',
    transformIndexHtml: { order: 'pre', handler(html) {
      const own = JSON.parse(readFileSync(join(folder, 'game.json'), 'utf8')); const { BRAND, KEYS, game } = settings(own);
      const text = JSON.parse(readFileSync(join(folder, 'i18n', 'en.json'), 'utf8'));
      const has = ['en', ...game.languages.filter((l) => l !== 'en' && existsSync(join(root, 'engine', 'src', 'i18n', `${l}.json`)))];      // as `usable` in i18n/index.js
      const known = { WORDS: JSON.stringify({ language: game.language, has, files: {} }), OPENS: `${opensIn}`, BRAND, KEYS, CREDITS: creditsHtml(own), START: game.slug, COVER: { title: text['place.title'] }, // a rule of its own, not a variable: an address in a variable counts from the style sheet that uses it, and that one moves when the game is built
        COVERS: `:root { --cover-bg: none; --cover-layers: none; }${game.cover ? ` #loading .bg { background-image: url('${base}${game.cover}') !important; }` : ''}` };
      return html.replace(/%([A-Z]+)((?:\.\w+)*)%/g, (all, name, path) => {
        const v = name === 'TEXT' ? text[path.slice(1)]?.replace(/&/g, '&amp;').replace(/</g, '&lt;') : path.split('.').slice(1).reduce((o, k) => o?.[k], known[name]);
        if (v === undefined && !path.startsWith('.stats.')) throw new Error(`The page needs ${path.slice(1) || name}: ${name === 'TEXT' ? 'add it to i18n/en.json' : 'see game.json'}`);
        return v ?? '';
      });
    } },
  };
}

// Which files hold the words of a language, for the first script of the page: their names are known only when the game is built
function wordFiles(base) {
  return { name: 'game-words', apply: 'build', transformIndexHtml: { order: 'post', handler(html, { bundle }) {
    const files = {}; const own = (f) => !/\/engine\/src\/i18n\//.test(f.facadeModuleId);      // the game's own words after the shared ones: they win
    for (const f of Object.values(bundle || {}).filter((f) => f.facadeModuleId).sort((a, b) => own(a) - own(b))) { const l = /\/i18n\/([\w-]+)\.json$/.exec(f.facadeModuleId)?.[1]; if (l && f.isDynamicEntry) (files[l] ||= []).push(base + f.fileName); }
    return html.replace('"files":{}', () => `"files":${JSON.stringify(files)}`);
  } } };
}

// change.json, the texts and the name have to keep to the game's rules.js (engine/src/change.js), or nothing is built and the page shows why
function inRange(folder) {
  const files = ['change.json', 'rules.js'].map((f) => resolve(folder, f));
  return { name: 'game-values', async buildStart() { await mustFit(folder); }, async transform(code, id) { if (files.includes(resolve(id.split('?')[0]))) await mustFitNow(folder); } };
}

// While one works on it, the game can send pictures of itself here (engine/src/dev/playtest.js, shot): they land in .cache/shots
function pictures(root) {
  const to = join(root, '.cache', 'shots');
  return {
    name: 'game-pictures', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__capture/', (req, res) => {
        const name = basename((req.url || '').split('?')[0]);
        if (req.method !== 'POST' || !/^[\w-]+\.(png|jpg|webm|mp4|json)$/.test(name)) { res.statusCode = 400; res.end(); return; }
        const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => { mkdirSync(to, { recursive: true }); writeFileSync(join(to, name), Buffer.concat(chunks)); res.end('{"ok":true}'); });
      });
    },
  };
}

export function config({ root, folder, port = 5180, host = '127.0.0.1', open = false, out }) {
  return {
    configFile: false, root: join(root, 'engine'), base: './', publicDir: join(root, 'engine', 'public'), cacheDir: join(root, 'node_modules', '.vite'),
    resolve: { alias: { '@game': folder, '@engine': join(root, 'engine', 'src') } },
    server: { port, host, open, fs: { allow: [root] } },
    build: { outDir: out, emptyOutDir: true, target: 'esnext', chunkSizeWarningLimit: 2000 },
    optimizeDeps: { exclude: ['three', 'three/webgpu', 'three/tsl'] },      // or plainArrays() would not see them while one works on the game
    plugins: [plainArrays(), inRange(folder), gameFiles(folder), onlyIfUsed(folder), fillPage(folder, './', root), wordFiles('./'), pictures(root)],
  };
}
