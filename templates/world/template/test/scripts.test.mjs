import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { hash, walk } from '../lib.mjs';
import { check } from '../check.mjs';
import { pick } from '../dev.mjs';
import { create } from '../new.mjs';
import { apply, fetch, newest, notes, order, ours, plan } from '../upgrade.mjs';

const folder = (t) => { const d = mkdtempSync(join(tmpdir(), 'world-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };
const put = (root, path, data) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), data); };
const read = (root, path) => readFileSync(join(root, path), 'utf8');
const release = (root, version, files) => { for (const [p, d] of Object.entries(files)) put(root, p, d); put(root, 'template.json', JSON.stringify({ version, files: Object.fromEntries(Object.entries(files).map(([p, d]) => [p, hash(d)])) })); };

test('a new game gets its pages, and an existing one is never overwritten', (t) => {
  const d = folder(t); const made = create({ target: d, title: 'Blue $& Hill' });
  assert.ok(made.includes('game/ASSETS.md')); assert.match(read(d, 'game/PROGRESS.md'), /^# Blue \$& Hill: progress/);
  for (const f of made) assert.doesNotMatch(read(d, f), /\{\{/);
  put(d, 'game/PROGRESS.md', 'mine'); assert.throws(() => create({ target: d, title: 'Other' }), /already has files/); assert.equal(read(d, 'game/PROGRESS.md'), 'mine');
  assert.throws(() => create({ target: folder(t), title: ' ' }), /name/);
});

test('check: a fresh game passes', (t) => { const d = folder(t); create({ target: d, title: 'A' }); assert.deepEqual(check(d).errors, []); });

test('check: finds a file without a licence, and lets it pass once it is listed', (t) => {
  const d = folder(t); create({ target: d, title: 'A' }); put(d, 'game/public/audio/wind.mp3', 'x');
  assert.match(check(d).errors.join(), /wind\.mp3 is not listed/);
  const list = read(d, 'game/ASSETS.md'); put(d, 'game/ASSETS.md', `${list}| \`public/audio/wind.mp3\` | https://example.org | Someone | TODO | none |\n`);
  assert.match(check(d).errors.join(), /has no licence/);
  put(d, 'game/ASSETS.md', `${list}| \`public/audio/wind.mp3\` | https://example.org | Someone | CC0 | none |\n`); assert.deepEqual(check(d).errors, []);
});

test('check: finds a key without printing it, broken JSON and a file that is too big', (t) => {
  const d = folder(t); create({ target: d, title: 'A' }); const key = `sk-${'a1B2'.repeat(8)}`;
  put(d, 'game/src/a.js', `const k = '${key}';`); put(d, 'game/.env.local', `X=${key}`); put(d, 'game/b.json', '{'); put(d, 'game/public/big.dat', Buffer.alloc(26 * 1024 * 1024));
  const all = check(d).errors.join('\n'); assert.match(all, /a\.js:1 holds an API key/); assert.match(all, /\.env\.local:1 holds/); assert.match(all, /not valid JSON/); assert.match(all, /big\.dat is 26\.0 MiB/); assert.ok(!all.includes(key));
});

test('upgrade: replaces what is untouched, keeps what the user changed, leaves the game alone', (t) => {
  const d = folder(t); const n = folder(t);
  release(d, '1', { 'engine/a.js': 'a1', 'engine/b.js': 'b1', 'engine/c.js': 'c1', 'engine/gone.js': 'g', 'engine/gone2.js': 'g', 'tools/x.py': 'x1' });
  release(n, '2', { 'engine/a.js': 'a2', 'engine/b.js': 'b2', 'engine/c.js': 'c1', 'engine/new.js': 'n', 'tools/x.py': 'x2' });
  put(d, 'engine/b.js', 'b mine'); put(d, 'engine/c.js', 'c mine'); put(d, 'engine/gone2.js', 'g mine'); rmSync(join(d, 'tools/x.py'));
  put(d, 'game/src/index.js', 'my game'); put(d, 'site/index.html', 'my site'); const before = walk(d).map((p) => [p, read(d, p)]);
  const p = plan(d, n);
  assert.deepEqual({ ...p }, { from: '1', to: '2', add: ['engine/new.js'], replace: ['engine/a.js'], remove: ['engine/gone.js'], merge: ['engine/b.js', 'tools/x.py'], keep: ['engine/c.js', 'engine/gone2.js'] });
  assert.deepEqual(walk(d).map((q) => [q, read(d, q)]), before);          // the plan alone changes nothing
  apply(d, n);
  assert.equal(read(d, 'engine/a.js'), 'a2'); assert.equal(read(d, 'engine/b.js'), 'b mine'); assert.equal(read(d, 'engine/b.js.new'), 'b2'); assert.equal(read(d, 'engine/c.js'), 'c mine');
  assert.equal(read(d, 'engine/gone2.js'), 'g mine'); assert.ok(!existsSync(join(d, 'engine/gone.js'))); assert.ok(!existsSync(join(d, 'tools/x.py'))); assert.equal(read(d, 'tools/x.py.new'), 'x2');
  assert.equal(read(d, 'game/src/index.js'), 'my game'); assert.equal(read(d, 'site/index.html'), 'my site');
});

test('upgrade: other programs rely on the shape of plan() and apply()', () => {
  assert.equal(plan.length, 2); assert.equal(apply.length, 2); const root = join(dirname(fileURLToPath(import.meta.url)), '../..'); if (!existsSync(join(root, 'template.json'))) return;
  const p = plan(root, root); assert.deepEqual(Object.keys(p), ['from', 'to', 'add', 'replace', 'remove', 'merge', 'keep']); for (const k of ['add', 'replace', 'remove', 'merge', 'keep']) assert.ok(Array.isArray(p[k]), k);
});

test('UPGRADING.md: one part for each version, newest first, and only those in between are shown', () => {
  assert.equal(order('0.1.0-dev.9', '0.1.0-dev.10'), -1); assert.equal(order('0.1.0', '0.1.0-dev.99'), 1); assert.equal(order('0.2.0-dev.1', '0.1.0'), 1); assert.equal(order('1.0.0', '1.0.0'), 0); assert.throws(() => order('new', '1.0.0'), /not a version/);
  const text = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../UPGRADING.md'), 'utf8'); const all = notes(text, '0.0.0', '99.0.0'); const v = all.map((n) => n.version); assert.equal(v.length, text.split('\n').filter((l) => l.startsWith('## ')).length); assert.ok(v.length > 0); for (let i = 1; i < v.length; i++) assert.equal(order(v[i - 1], v[i]), 1, `${v[i - 1]} before ${v[i]}`);
  for (const n of all) { assert.match(n.text, /\*\*For the player:\*\* /, n.version); assert.match(n.text, /\*\*In `game\/`:\*\* /, n.version); }
  assert.deepEqual(notes(text, '0.1.0-dev.76', '0.1.0-dev.79').map((n) => n.version), ['0.1.0-dev.79', '0.1.0-dev.78']); assert.deepEqual(notes(text, '0.1.0-dev.79', '0.1.0-dev.79'), []);
});

test('upgrade: refuses paths outside the template, wrong checksums, links, and .new files left over', (t) => {
  for (const bad of ['game/a.js', 'site/a.js', 'engine/../game/a.js', '../a.js', '/etc/a', 'game/package.json', 'engine\\a.js']) assert.equal(ours(bad), false, bad);
  const d = folder(t); const n = folder(t); release(d, '1', { 'engine/a.js': 'a1' }); release(n, '2', { 'game/a.js': 'x' }); assert.throws(() => plan(d, n), /does not belong/);
  const m = folder(t); release(m, '2', { 'engine/a.js': 'a2' }); put(m, 'engine/a.js', 'other'); assert.throws(() => plan(d, m), /checksum/);
  const l = folder(t); const away = folder(t); release(l, '1', {}); symlinkSync(away, join(l, 'engine')); const o = folder(t); release(o, '2', { 'engine/a.js': 'a2' }); assert.throws(() => plan(l, o), /link/);
  put(d, 'engine/a.js', 'mine'); put(d, 'engine/a.js.new', 'old'); assert.throws(() => apply(d, o), /Left over/); assert.equal(read(d, 'engine/a.js'), 'mine');
});

test('upgrade: gets the newest release of its own folder out of a larger repository', (t) => {
  assert.equal(newest(['v9.0.0', 'world-v0.2.0', 'world-v0.10.0', 'world-v1.0.0-beta', 'cad-v3.0.0'], 'world-v'), '0.10.0'); assert.equal(newest(['v1.0.0'], 'world-v'), null);
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.invalid', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.invalid' };
  const git = (at, ...a) => execFileSync('git', ['-C', at, '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...a], { env, stdio: 'pipe' });
  const pub = folder(t); const world = join(pub, 'templates/world'); const tools = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const scripts = Object.fromEntries(['lib.mjs', 'upgrade.mjs'].map((f) => [`template/${f}`, readFileSync(join(tools, f), 'utf8')]));
  const source = { repository: pathToFileURL(pub).href, folder: 'templates/world', tagPrefix: 'world-v' };
  const out = (root, version, a) => { release(root, version, { ...scripts, 'engine/a.js': a }); put(root, 'template.json', JSON.stringify({ ...JSON.parse(read(root, 'template.json')), source })); };
  git(pub, 'init', '-q'); put(pub, 'src/cad.js', 'other part');
  for (const [v, a] of [['0.9.0', 'a9'], ['0.10.0', 'a10']]) { out(world, v, a); git(pub, 'add', '-A'); git(pub, 'commit', '-qm', v); git(pub, 'tag', `world-v${v}`); }
  const got = fetch(source); t.after(() => rmSync(got.dir, { recursive: true, force: true }));
  assert.equal(JSON.parse(read(got.from, 'template.json')).version, '0.10.0'); assert.ok(!existsSync(join(got.dir, 'src'))); assert.throws(() => fetch(source, '--upload-pack=x'), /not a version number/);

  const mine = folder(t); out(mine, '0.8.0', 'a8'); put(mine, 'game/x.js', 'my game');
  const run = (...a) => { const r = spawnSync(process.execPath, [join(mine, 'template/upgrade.mjs'), ...a], { env, encoding: 'utf8' }); return [r.status, r.stdout + r.stderr]; };
  let [code, text] = run(); assert.equal(code, 0, text); assert.match(text, /0\.8\.0 -> 0\.10\.0/); assert.match(text, /--to 0\.10\.0 --apply/);
  [code, text] = run('--apply'); assert.equal(code, 1); assert.match(text, /Look at the plan first/);
  [code, text] = run('--from', pub); assert.equal(code, 1); assert.match(text, /has no template\.json/);
  [code, text] = run('--to', '0.10.0', '--apply'); assert.equal(code, 1); assert.match(text, /not in Git yet/); assert.equal(read(mine, 'engine/a.js'), 'a8');
  git(mine, 'init', '-q'); git(mine, 'add', '-A'); git(mine, 'commit', '-qm', 'start');
  [code, text] = run('--to', '0.10.0', '--apply'); assert.equal(code, 0, text); assert.equal(read(mine, 'engine/a.js'), 'a10'); assert.equal(read(mine, 'game/x.js'), 'my game');
});

test('dev: plays the sample or the own game, and says what an unfinished game still needs', (t) => {
  const d = folder(t); assert.throws(() => pick({ root: d }), /game\/ cannot be played yet, it has no game\.json, place\.js, i18n\/en\.json/);
  for (const f of ['game/game.json', 'game/place.js']) put(d, f, '{}'); assert.throws(() => pick({ root: d }), /it has no i18n\/en\.json/);
  put(d, 'game/i18n/en.json', '{}'); assert.equal(pick({ root: d }), join(d, 'game')); assert.throws(() => pick({ root: d, sample: true }), /examples\/lookout/);
});

test('each sample, taken as one\'s own game, passes the check: every file of it is listed with its licence', (t) => {
  const examples = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'examples');
  for (const name of ['lookout', 'drive', 'cycle', 'downhill']) {
    const d = folder(t); cpSync(join(examples, name), join(d, 'game'), { recursive: true });
    const { errors, warnings } = check(d); assert.deepEqual(errors, [], name); assert.deepEqual(warnings, [], name);
  }
});

test('one line may stand for the pieces of a land, not for pictures or models', (t) => {
  const d = folder(t); cpSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'examples', 'downhill'), join(d, 'game'), { recursive: true }); const long = 'game/public/places/downhill/v1/long/'; assert.deepEqual(check(d).errors, []);
  put(d, `${long}house.glb`, 'x'); put(d, 'game/public/places/downhill/v1/other/1.bin.gz', 'x'); const { errors } = check(d); assert.ok(errors.some((e) => /house\.glb is not listed/.test(e))); 
});
