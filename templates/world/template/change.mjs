// What can be changed about a game without code: its change.json, its texts and its name (engine/src/change.js says how that works).
//   node template/change.mjs                      checks the game in game/            --sample   the sample instead (--sample drive, --sample cycle)
//   node template/change.mjs --rules              prints what can be changed, the ranges and the values now, as JSON
//   node template/change.mjs --try '{"light.sun":"#FFD9A0"}'      says whether that would be all right, changes nothing
//   node template/change.mjs --set '{"light.sun":"#FFD9A0"}'      does it, or nothing at all if one value is wrong
import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { change, manual, problems, say } from '../engine/src/change.js';
import { pick } from './dev.mjs';
import { isFile, readJson, started } from './lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The game's values and its rules; null for a game that has no change.json (nothing in it is open to change without code). */
export async function load(folder) {
  const has = ['change.json', 'rules.js'].map((f) => isFile(join(folder, f)));
  if (!has.some(Boolean)) return null;
  if (!has.every(Boolean)) throw new Error(`change.json and rules.js belong together, ${has[0] ? 'rules.js' : 'change.json'} is missing`);
  const read = (f) => { try { return readJson(join(folder, f)); } catch (e) { throw new Error(`${f} is not valid JSON: ${e.message}`); } };
  const { rules, texts, check } = await import(pathToFileURL(join(folder, 'rules.js')).href);
  return { game: { values: read('change.json'), texts: read('i18n/en.json'), name: read('game.json').name }, book: { rules, texts, check } };
}
/** Throws with the whole list if something is out of its range. The dev server and the build call this first. */
export async function mustFit(folder) {
  const g = await load(folder); const bad = g ? problems(g.game, g.book) : [];
  if (bad.length) throw new Error(`These values cannot be used:\n${say(bad)}`);
}
/** The same for a server that stays open: Node reads a module only once, so rules.js is read by a thread of its own each time, with whatever it imports. */
export const mustFitNow = (folder) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { mustFit: folder } }); w.once('message', (m) => { w.terminate(); if (m === null) ok(); else no(new Error(m)); }); w.once('error', no); });
if (!isMainThread && workerData?.mustFit) mustFit(workerData.mustFit).then(() => parentPort.postMessage(null), (e) => parentPort.postMessage(e.message));
const write = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
export async function save(folder, wanted) {
  const { game, book } = await load(folder); const r = change(game, wanted, book); if (!r.ok) return r;
  write(join(folder, 'change.json'), r.game.values); write(join(folder, 'i18n', 'en.json'), r.game.texts); write(join(folder, 'game.json'), { ...readJson(join(folder, 'game.json')), name: r.game.name });
  return r;
}

async function main() {
  const { values: v, positionals: [which] } = parseArgs({ allowPositionals: true, options: { sample: { type: 'boolean' }, rules: { type: 'boolean' }, try: { type: 'string' }, set: { type: 'string' } } });
  const folder = pick({ root, sample: v.sample && (which || true) }); const g = await load(folder);
  if (!g) throw new Error('This game has no change.json: nothing in it is set up to be changed without code. The sample shows how.');
  if (v.rules) { console.log(JSON.stringify(manual(g.game, g.book), null, 2)); return; }
  const wanted = v.set ?? v.try;
  if (wanted !== undefined) {
    let w; try { w = JSON.parse(wanted); } catch (e) { throw new Error(`The changes are not valid JSON: ${e.message}`); }
    const r = v.set !== undefined ? await save(folder, w) : change(g.game, w, g.book);
    if (!r.ok) throw new Error(`Nothing was changed:\n${say(r.problems)}`);
    console.log(v.set !== undefined ? 'Changed.' : 'That would be all right. Nothing was changed.'); return;
  }
  const bad = problems(g.game, g.book); if (bad.length) throw new Error(`These values cannot be used:\n${say(bad)}`); console.log('All values are in range.');
}
if (isMainThread && started(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(1); });
