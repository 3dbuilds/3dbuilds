// The browser of the check goes when the check goes, however it ends, and a picture that stands still is noticed.
import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { test } from 'node:test'; import { findBrowser, openBrowser, ownCopy, sleep } from '../browser.mjs';
const has = (() => { try { return Boolean(findBrowser()); } catch { return false; } })(); const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
test('a page is opened, asked and closed, and one that no longer draws is found out', { skip: !has, timeout: 60000 }, async () => {
  const b = await openBrowser({ width: 300, height: 200 }); try { await b.go('data:text/html,<title>hello</title>'); await sleep(500); assert.equal(await b.page('document.title'), 'hello'); assert.equal(await b.draws(), true); await b.page('window.requestAnimationFrame = () => 0'); assert.equal(await b.draws(600), false); } finally { await b.close(); }
  assert.equal(alive(b.pid), false);
});
test('the page and its picture have the size asked for, on a computer and on a phone', { skip: !has, timeout: 60000 }, async () => {
  for (const phone of [false, true]) { const b = await openBrowser({ width: 640, height: 400, phone }); try { await b.go('data:text/html,<meta name="viewport" content="width=device-width"><p>x'); await sleep(500); assert.equal(await b.page('innerWidth+"x"+innerHeight'), '640x400', phone ? 'phone' : 'computer'); const jpeg = await b.picture(); assert.equal(await b.page(`(async()=>{const i=new Image();i.src='data:image/jpeg;base64,${jpeg}';await i.decode();return i.width+'x'+i.height})()`), '640x400'); } finally { await b.close(); } }
});
test('the check is killed the hard way: no browser is left behind', { skip: !has || process.platform === 'win32', timeout: 60000 }, async () => {
  const url = new URL('../browser.mjs', import.meta.url).href; const p = spawn(process.execPath, ['--input-type=module', '-e', `const { openBrowser } = await import(${JSON.stringify(url)}); const b = await openBrowser({ width: 300, height: 200 }); console.log(b.pid); setInterval(() => {}, 1000);`], { stdio: ['ignore', 'pipe', 'inherit'] });
  const pid = Number(await new Promise((ok) => p.stdout.once('data', (d) => ok(String(d))))); assert.ok(alive(pid)); p.kill('SIGKILL'); for (let i = 0; i < 100 && alive(pid); i++) await sleep(100); assert.equal(alive(pid), false);
});
test('on a Mac the user\'s own browser comes first, wherever it lies; a test browser only without one: the newest, none that is too old or only half there', { skip: process.platform !== 'darwin' && 'only a Mac has both' }, () => {
  const home = mkdtempSync(join(tmpdir(), 'home-')); const [was, own] = [process.env.HOME, process.env.CHROME]; process.env.HOME = home; delete process.env.CHROME; const put = (f) => { mkdirSync(dirname(join(home, f)), { recursive: true }); writeFileSync(join(home, f), ''); return join(home, f); }; const app = 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'; 
  const seen = () => { try { return findBrowser((p) => p.startsWith(home) && existsSync(p)); } catch { return ''; } };      // as on a Mac with nothing in /Applications
  try {
    mkdirSync(join(home, 'Library/Caches/ms-playwright/chromium-1300'), { recursive: true }); put(`Library/Caches/ms-playwright/chromium-1100/${app}`); put(`Library/Caches/ms-playwright/chromium_headless_shell-1223/${app}`); assert.equal(seen(), '', 'nothing usable there');
    const pup = put(`.cache/puppeteer/chrome/mac_arm-148.0.1.2/${app}`); assert.equal(seen(), pup); put(`Library/Caches/ms-playwright/chromium-1194/${app}`); const best = put(`Library/Caches/ms-playwright/chromium-1223/${app}`); assert.equal(seen(), best); 
    const edge = put('Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'); assert.equal(seen(), edge); const chrome = put('Applications/Google Chrome.app/Contents/MacOS/Google Chrome'); assert.equal(seen(), chrome); const all = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'; assert.equal(findBrowser((p) => p === all || existsSync(p)), all);
    const named = put('mine'); process.env.CHROME = named; assert.equal(findBrowser(), named, 'what the user names comes first');
  } finally { process.env.HOME = was; if (own === undefined) delete process.env.CHROME; else process.env.CHROME = own; rmSync(home, { recursive: true, force: true }); }
});
test('the user\'s own browser is started from a copy, a test browser as it is; what cannot be copied is used itself', { skip: process.platform !== 'darwin' && 'only a Mac mixes them up' }, () => {
  const d = mkdtempSync(join(tmpdir(), 'copy-')); try {
    const own = join(d, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'); mkdirSync(dirname(own), { recursive: true }); writeFileSync(own, 'program'); const to = join(d, 'run'); mkdirSync(to); const copy = ownCopy(own, to); assert.equal(copy, join(to, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')); assert.equal(readFileSync(copy, 'utf8'), 'program'); assert.ok(existsSync(own));
    const kit = '/home/Library/Caches/ms-playwright/chromium-1223/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'; assert.equal(ownCopy(kit, to), kit); const gone = join(d, 'Applications', 'None.app', 'Contents', 'MacOS', 'None'); assert.equal(ownCopy(gone, to), gone); assert.equal(existsSync(join(to, 'None.app')), false);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
