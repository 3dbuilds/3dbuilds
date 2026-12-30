// Opens the game in the browser, and shows every change at once.
//   node template/dev.mjs --sample     the sample for walking, examples/lookout. --sample drive: with a car, --sample cycle: with a bicycle, --sample downhill: a long road
//   node template/dev.mjs              your own game, the folder game/
//   node template/dev.mjs --build      makes dist/, the finished game: a folder of plain files for any web host (--sample too)
//   --port 5180   another port     --no-open   without opening a browser     --lan   also for a phone in the same Wi-Fi
// The first time it gets the two packages the game needs (three and vite) from npm into this folder; nothing else on the computer changes.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isFile, started } from './lib.mjs';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const SAMPLES = ['lookout', 'drive', 'cycle', 'downhill'];
/** The folder that is played, or an error that says what is missing. */
export function pick({ root = home, sample = false } = {}) {
  const which = sample === true ? 'lookout' : sample; if (which && !SAMPLES.includes(which)) throw new Error(`There is no sample ${which}. There are: ${SAMPLES.join(', ')}`);
  const name = which ? `examples/${which}` : 'game'; const folder = join(root, ...name.split('/'));
  const gone = ['game.json', 'place.js', 'i18n/en.json'].filter((f) => !isFile(join(folder, f)));
  if (gone.length) throw new Error(`${name}/ cannot be played yet, it has no ${gone.join(', ')}.${sample ? '' : ' The sample shows what they look like: node template/dev.mjs --sample'}`);
  return folder;
}

async function main() {
  const { values: v, positionals: [which] } = parseArgs({ allowPositionals: true, options: { sample: { type: 'boolean' }, build: { type: 'boolean' }, port: { type: 'string', default: '5180' }, 'no-open': { type: 'boolean' }, lan: { type: 'boolean' } } });
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 22 || (major === 22 && minor < 12)) throw new Error(`This Node.js is too old (${process.versions.node}). Get version 22.12 or newer from https://nodejs.org`);
  const port = Number(v.port); if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port needs a number between 1 and 65535');
  const folder = pick({ sample: v.sample && (which || true) });
  if (!['three', 'vite'].every((p) => existsSync(join(home, 'node_modules', p, 'package.json')))) {
    console.log('Getting three and vite from npm, once. This takes a minute.');
    const npm = spawnSync('npm', [existsSync(join(home, 'package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund'], { cwd: home, stdio: 'inherit', shell: process.platform === 'win32' });
    if (npm.status !== 0) throw new Error('npm could not get them. Is this computer online?');
  }
  const vite = await import('vite'); const { config } = await import('./vite.config.mjs');
  const settings = config({ root: home, folder, port, host: v.lan ? true : '127.0.0.1', open: !v['no-open'], out: join(home, 'dist') });
  if (v.build) { await vite.build(settings); console.log('\nThe finished game is in dist/. It has to be served by a web host; opening the file by itself does not work.'); return; }
  const server = await vite.createServer(settings); await server.listen(); server.printUrls();
  console.log('\n  Walk with W A S D, look round with the mouse. Stop the game here with Ctrl+C.\n');
}

if (started(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
