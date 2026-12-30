// Shared by the scripts in this folder. Node only, nothing to install.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const hash = (data) => createHash('sha256').update(data).digest('hex');
export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const SKIP = new Set(['node_modules', '.git', 'dist', '.DS_Store', '.cache']);

// every plain file below a folder, as paths with forward slashes; links are not followed
export function walk(root, dir = '') {
  const out = [];
  for (const name of readdirSync(join(root, dir)).sort()) {
    if (SKIP.has(name)) continue;
    const path = dir ? `${dir}/${name}` : name; const st = lstatSync(join(root, path));
    if (st.isDirectory()) out.push(...walk(root, path)); else if (st.isFile()) out.push(path);
  }
  return out;
}
export const isFile = (path) => { try { return lstatSync(path).isFile(); } catch { return false; } };
// true when a script was started by itself, also when the way to it goes through a link
export const started = (url) => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(url)); } catch { return false; } };
