// Brings the template's own files up to a newer version. The user's game/ and everything else is never touched.
//   node template/upgrade.mjs                        gets the newest release and shows the plan, changes nothing
//   node template/upgrade.mjs --to 0.2.0 --apply     does it; the project must be committed in Git first
//   --from <folder>                                  uses a new version that is already on this computer
// The template is one folder of a larger repository: template.json says which one, and which tags are its releases.
// Three versions are compared: the installed one (checksums in template.json), the new one, and the files as they are now.
// A file the user changed is never overwritten: the new version is put beside it as <file>.new, to be merged by hand.
import { execFileSync } from 'node:child_process';
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, isFile, readJson, started } from './lib.mjs';

// what an upgrade may write to, whatever a new template.json says
const FOLDERS = ['engine/', 'process/', 'tools/', 'template/', 'examples/'];
const FILES = ['START.md', 'AGENTS.md', 'CLAUDE.md', 'README.md', 'README.zh-CN.md', 'LICENSE', 'SOURCES.md', 'CHANGELOG.md', 'UPGRADING.md', 'providers.json', 'package.json', 'package-lock.json', '.gitignore'];
export const ours = (p) => !p.includes('\\') && !p.split('/').some((s) => s === '..' || s === '.' || s === '') && (FILES.includes(p) || FOLDERS.some((d) => p.startsWith(d)));

// a link anywhere on the way could lead out of the project
function plain(root, path) {
  let at = root;
  for (const part of path.split('/')) { at = join(at, part); try { if (lstatSync(at).isSymbolicLink()) throw new Error(`${path} goes through a link. Nothing was changed.`); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
  return at;
}

// Other programs call plan(), apply() and notes() too (the 3dbuilds tools for assistants): their arguments and the lists add, replace, remove, merge and keep stay as they are
export function plan(root, from) {
  const old = readJson(join(root, 'template.json')); const next = readJson(join(from, 'template.json'));
  const p = { from: old.version, to: next.version, add: [], replace: [], remove: [], merge: [], keep: [] };
  for (const path of [...new Set([...Object.keys(old.files), ...Object.keys(next.files)])].sort()) {
    if (!ours(path)) throw new Error(`${path} does not belong to the template. Nothing was changed.`);
    const was = old.files[path]; const will = next.files[path]; const file = plain(root, path); const now = isFile(file) ? hash(readFileSync(file)) : null;
    if (will) {
      const fresh = plain(from, path);
      if (!isFile(fresh) || hash(readFileSync(fresh)) !== will) throw new Error(`${path} in the new version does not match its checksum. Nothing was changed.`);
    }
    if (now === (will || null)) continue;                                  // already there, or already gone
    if (!will) p[now === was ? 'remove' : 'keep'].push(path);               // no longer part of the template
    else if (now === null) p[was ? 'merge' : 'add'].push(path);             // new; or one the user took out
    else if (now === was) p.replace.push(path);
    else if (will === was) p.keep.push(path);                               // changed by the user, not by us
    else p.merge.push(path);
  }
  return p;
}

export function apply(root, from, p = plan(root, from)) {
  const put = (path, to = path) => { const file = plain(root, to); mkdirSync(dirname(file), { recursive: true }); copyFileSync(join(from, path), file); };
  const taken = p.merge.filter((path) => isFile(join(root, `${path}.new`)));
  if (taken.length) throw new Error(`Left over from an earlier upgrade, merge or delete first: ${taken.map((f) => `${f}.new`).join(', ')}. Nothing was changed.`);
  for (const path of [...p.add, ...p.replace]) put(path);
  for (const path of p.merge) put(path, `${path}.new`);
  for (const path of p.remove) rmSync(plain(root, path));
  copyFileSync(join(from, 'template.json'), join(root, 'template.json'));    // last: after an interruption the plan can be made again
  return p;
}

// the parts of UPGRADING.md that lie between two versions, newest first: after `was`, up to and with `will`
export const order = (a, b) => { const of = (v) => { const m = /^(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/.exec(v); if (!m) throw new Error(`${v} is not a version number.`); return [m[1], m[2], m[3], m[4] ?? Infinity].map(Number); }; const [x, y] = [of(a), of(b)]; const i = x.findIndex((n, k) => n !== y[k]); return i < 0 ? 0 : x[i] < y[i] ? -1 : 1; };
export const notes = (text, was, will) => text.split(/^(?=## )/m).slice(1).map((part) => ({ version: part.slice(3, part.indexOf('\n')).trim(), text: part.slice(part.indexOf('\n')).trim() })).filter(({ version: v }) => order(v, was) > 0 && order(v, will) <= 0);

// the newest release among the tags of the repository; other parts of it have tags of their own
export function newest(tags, prefix) {
  const found = tags.filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length)).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).map((v) => v.split('.').map(Number));
  return found.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).at(-1)?.join('.') || null;
}

// puts one release into a new temporary folder and returns the template's folder in it
export function fetch({ repository, folder, tagPrefix }, version) {
  if (!repository || !folder || !tagPrefix) throw new Error('template.json does not say where new versions come from. Use --from <folder>.');
  const git = (...a) => { try { return execFileSync('git', a, { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (e) { throw new Error(`Git could not get the new version: ${e.stderr || e.message}`); } };
  const to = version || newest(git('ls-remote', '--tags', '--refs', '--', repository).split('\n').map((l) => l.split('refs/tags/')[1] || ''), tagPrefix);
  if (!to) throw new Error('There is no release yet. Nothing was changed.');
  if (!/^\d+\.\d+\.\d+$/.test(to)) throw new Error(`${to} is not a version number like 0.2.0.`);
  const dir = mkdtempSync(join(tmpdir(), 'world-template-'));
  try {
    git('-c', 'advice.detachedHead=false', 'clone', '-q', '--depth', '1', '--filter=blob:none', '--sparse', '-b', `${tagPrefix}${to}`, '--', repository, dir);
    git('-C', dir, 'sparse-checkout', 'set', folder);
  } catch (e) { rmSync(dir, { recursive: true, force: true }); throw e; }
  return { dir, from: join(dir, folder) };
}

const committed = (root) => {
  let out; try { out = execFileSync('git', ['-C', root, 'status', '--porcelain'], { stdio: ['ignore', 'pipe', 'ignore'] }); } catch { throw new Error('This project is not in Git yet, so an upgrade could not be undone. Run git init and commit everything first. Nothing was changed.'); }
  return out.toString().trim() === '';
};

if (started(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const a = process.argv.slice(2); let got = null;
  const value = (name) => { const i = a.indexOf(name); if (i < 0) return null; if (!a[i + 1] || a[i + 1].startsWith('--')) throw new Error(`${name} needs a value.`); return a[i + 1]; };
  try {
    const go = a.includes('--apply'); const folder = value('--from'); const to = value('--to');
    if (go && !folder && !to) throw new Error('Look at the plan first, then name the version: node template/upgrade.mjs --to <version> --apply');
    if (!folder) got = fetch(readJson(join(root, 'template.json')).source || {}, to);
    const from = folder ? resolve(folder) : got.from;
    if (!isFile(join(from, 'template.json'))) throw new Error(`${from} is not the template: it has no template.json. In a copy of the whole repository, give the folder of the template inside it. Nothing was changed.`);
    const p = plan(root, from);
    const say = { add: 'new', replace: 'replaced', remove: 'removed', merge: 'changed by you and by us, or deleted by you: to merge', keep: 'changed by you, stays as it is' };
    { const [was, will] = [root, from].map((d) => readJson(join(d, 'template.json'))).map((t) => (t.build ? `${t.version} (build ${t.build})` : t.version)); console.log(was === will ? `Template ${was}: this is the version you have` : `Template ${was} -> ${will}`); }
    for (const k of Object.keys(say)) if (p[k].length) console.log(`\n${say[k]} (${p[k].length})\n${p[k].map((f) => `  ${f}`).join('\n')}`);
    if (isFile(join(from, 'UPGRADING.md'))) for (const n of notes(readFileSync(join(from, 'UPGRADING.md'), 'utf8'), p.from, p.to)) console.log(`\n${n.version}\n${n.text}`);
    if (!go) console.log(`\nThis is only the plan. Nothing was changed.${folder ? '' : ` To do it: node template/upgrade.mjs --to ${p.to} --apply`}`);
    else {
      if (!committed(root)) throw new Error('Commit everything in Git first, so that this can be undone. Nothing was changed.');
      apply(root, from, p); console.log(`\nDone.${p.merge.length ? ' Merge the .new files by hand, then delete them.' : ''} Now run node template/check.mjs and play the game once.`);
    }
  } catch (e) { console.error(e.message); process.exitCode = 1; } finally { if (got) rmSync(got.dir, { recursive: true, force: true }); }
}
