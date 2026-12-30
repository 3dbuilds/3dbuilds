// Checks the user's game before it goes online:  node template/check.mjs   (try.mjs plays it)
// It reads files only: sizes, licences, secrets, broken JSON, and whether change.json keeps to the game's own rules. What it cannot see is listed at the end and has to be checked by hand.
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mustFit } from './change.mjs';
import { started, walk } from './lib.mjs';

const MiB = 1024 * 1024; const BIGGEST = 25 * MiB; const MUCH = 60 * MiB;
const SECRETS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'a private key'], [/\bsk-[A-Za-z0-9_-]{20,}/, 'an API key'], [/\bAKIA[A-Z0-9]{16}\b/, 'an AWS key'],
  [/\bgh[pousr]_[A-Za-z0-9]{30,}/, 'a GitHub token'], [/\bAIza[A-Za-z0-9_-]{30,}/, 'a Google key'],
  [/\b(?:api[_-]?key|secret|token|password)\b['"]?\s*[:=]\s*['"][A-Za-z0-9_\-./+]{16,}['"]/i, 'something that looks like a key or password'],
];
const TEXT = /(\.(m?[jt]sx?|json|html|css|md|txt|ya?ml|toml|py|sh)|(^|\/)\.env[^/]*)$/i;
const ASSET = /\.(glb|gltf|bin|png|jpe?g|webp|avif|svg|ktx2|hdr|exr|mp3|ogg|wav|m4a|mp4|webm|woff2?|ttf|otf)(\.gz)?$/i;
export const NOT_COVERED = ['a full walk from start to end', 'how it plays, on a computer and a phone (node template/try.mjs tries that)', 'whether the pictures look right', 'whether each licence in the list is true'];

// the rows of the table in game/ASSETS.md: | file | source | author | licence | changes |
export function assetRows(text) {
  const rows = new Map();
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const c = line.trim().replace(/^\||\|$/g, '').split('|').map((s) => s.trim());
    const file = c[0].replaceAll('`', ''); if (!file || /^:?-+:?$/.test(file) || file === 'File') continue;
    rows.set(file, { source: c[1] || '', author: c[2] || '', licence: c[3] || '' });
  }
  return rows;
}

export function check(root) {
  const errors = []; const warnings = []; const game = join(root, 'game');
  if (!existsSync(game)) return { errors: ['There is no game/ folder yet. Run node template/new.mjs first.'], warnings, files: 0 };
  const files = walk(game); const list = join(game, 'ASSETS.md');
  const rows = existsSync(list) ? assetRows(readFileSync(list, 'utf8')) : null; if (!rows) errors.push('game/ASSETS.md is missing.');
  let total = 0;
  for (const path of files) {
    const size = lstatSync(join(game, path)).size; const shipped = path.startsWith('public/');
    if (shipped) total += size;
    if (shipped && size > BIGGEST) errors.push(`game/${path} is ${(size / MiB).toFixed(1)} MiB. One file may have 25 MiB at most.`);
    if (ASSET.test(path) && rows) {
      const row = rows.get(path) || rows.get(path.replace(/\.gz$/, '')) || (/\.bin\.gz$/.test(path) && rows.get(path.replace(/[^/]+$/, '*.bin.gz')));      // the many pieces of one land may share a line
      if (!row) (path.startsWith('design/') ? warnings : errors).push(`game/${path} is not listed in game/ASSETS.md.${path.startsWith('design/') ? ' It is not part of the finished game, but list it before you show the folder to anybody.' : ''}`);
      else for (const k of ['source', 'author', 'licence']) if (!row[k] || /^(\?+|todo|unknown|tbd)$/i.test(row[k])) errors.push(`game/ASSETS.md: ${path} has no ${k}.`);
    }
    if (TEXT.test(path) && size < 4 * MiB) {
      const text = readFileSync(join(game, path), 'utf8');
      // the value itself is never printed
      text.split('\n').forEach((line, i) => { const hit = SECRETS.find(([re]) => re.test(line)); if (hit) errors.push(`game/${path}:${i + 1} holds ${hit[1]}.`); });
      if (path.endsWith('.json')) try { JSON.parse(text); } catch { errors.push(`game/${path} is not valid JSON.`); }
    }
  }
  if (rows) for (const file of rows.keys()) if (!(file.endsWith('/*.bin.gz') ? files.some((f) => f.endsWith('.bin.gz') && f.replace(/[^/]+$/, '*.bin.gz') === file) : files.includes(file))) warnings.push(`game/ASSETS.md lists ${file}, which does not exist.`);
  // licences that ask for a name where the player can see it (CC BY, CC BY-SA, ODbL), and nothing under the menu
  let credits = []; try { credits = JSON.parse(readFileSync(join(game, 'game.json'), 'utf8')).credits || []; } catch { /* said above */ }
  const asks = rows ? [...rows].filter(([, r]) => /\bCC[ -]BY\b|\bODbL\b/i.test(r.licence || '')).map(([f]) => f) : [];
  if (asks.length && !credits.length) warnings.push(`${asks[0]}${asks.length > 1 ? ` and ${asks.length - 1} more` : ''}: the licence asks for a name the player can find. Write it into "credits" in game/game.json, it is shown under the menu.`);
  const strange = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory() && /^(undefined|null|NaN|\[object)/.test(d.name)).map((d) => d.name); if (strange.length) warnings.push(`The project has a folder called ${strange.join(', ')}: a script most likely wrote it by mistake. Look inside before you delete it.`);
  if (total > MUCH) warnings.push(`Everything in game/public together is ${(total / MiB).toFixed(0)} MiB. Phones have to load it: aim for less.`);
  return { errors, warnings, files: files.length };
}

if (started(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const r = check(root);
  if (r.files) try { await mustFit(join(root, 'game')); } catch (e) { r.errors.push(e.message); }
  for (const e of r.errors) console.log(`FAILED   ${e}`); for (const w of r.warnings) console.log(`LOOK AT  ${w}`);
  console.log(`${r.files} files checked, ${r.errors.length} failed, ${r.warnings.length} to look at.\nNot covered, check by hand: ${NOT_COVERED.join('; ')}.`);
  process.exit(r.errors.length ? 1 : 0);
}
