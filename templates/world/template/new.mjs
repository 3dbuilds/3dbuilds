// Starts the user's own game: the game/ folder with a progress file, an asset list and the first design pages.
//   node template/new.mjs "<name of the game>"
// It never overwrites anything: if game/ already holds files, it stops.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readJson, started, walk } from './lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function create({ target = root, title, today = new Date().toISOString().slice(0, 10) }) {
  const name = (title || '').replace(/[\r\n|]/g, ' ').trim();
  if (!name) throw new Error('Give the game a name: node template/new.mjs "My place"');
  const game = join(target, 'game');
  if (existsSync(game) && readdirSync(game).length) throw new Error('game/ already has files. Nothing was changed.');
  const { version } = readJson(join(root, 'template.json')); const from = join(root, 'template', 'starter');
  const made = walk(from);
  for (const path of made) {
    const text = readFileSync(join(from, path), 'utf8').replaceAll('{{title}}', () => name).replaceAll('{{date}}', today).replaceAll('{{version}}', version);
    mkdirSync(dirname(join(game, path)), { recursive: true }); writeFileSync(join(game, path), text);
  }
  return made.map((p) => `game/${p}`);
}

if (started(import.meta.url)) {
  try { console.log(`Made:\n${create({ title: process.argv[2] }).map((p) => `  ${p}`).join('\n')}`); } catch (e) { console.error(e.message); process.exit(1); }
}
