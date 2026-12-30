// Opens a page in the Chrome, Edge or Chromium that is already on this computer, without a window, and plays it with real key presses and touches.
// Used by try.mjs. Nothing to install. On a Mac a test browser of Playwright or Puppeteer comes first, if there is one, so that the user's own Chrome is left alone; without one a temporary copy of theirs is started. CHROME=/path/to/browser picks another one, CHROME_FLAGS adds flags.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

const LIMIT = 60000;      // milliseconds: no answer takes longer, except from a browser that hangs
export const sleep = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Test browsers that Playwright or Puppeteer have put on this Mac, newest first; none older than Chrome 141. Nothing is downloaded. */
function testBrowsers(home) {
  const list = (d) => { try { return readdirSync(d); } catch { return []; } }; const kits = [[join(home, 'Library/Caches/ms-playwright'), /^chromium-(\d+)$/, 1194], [join(home, '.cache/puppeteer/chrome'), /^mac(?:_arm)?-(\d+)\./, 141]];
  return kits.flatMap(([dir, name, least]) => list(dir).map((d) => [d, Number(name.exec(d)?.[1])]).filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1]).flatMap(([d]) => list(join(dir, d)).filter((f) => f.startsWith('chrome-mac')).flatMap((f) => ['Google Chrome for Testing', 'Chromium'].map((n) => join(dir, d, f, `${n}.app/Contents/MacOS/${n}`)))));
}
/** touch: for a phone. The test browser of version 148 sends touches inside a frame to the page around it (30 December 2026), Chrome 159 does not: there the user's own comes first, as a copy */
export function findBrowser(touch = false) {
  if (process.env.CHROME) { if (existsSync(process.env.CHROME)) return process.env.CHROME; throw new Error(`CHROME points to ${process.env.CHROME}, which does not exist.`); }
  const { platform, env } = process; let places;
  // On a Mac the system takes a hidden Chrome for the Chrome of the user: a click on its icon then goes to the one without a window. So one that is not theirs comes first.
  if (platform === 'darwin') { const kits = testBrowsers(env.HOME || ''); const own = ['Google Chrome for Testing', 'Chromium', 'Google Chrome', 'Microsoft Edge'].flatMap((n) => ['/Applications', join(env.HOME || '', 'Applications')].map((d) => `${d}/${n}.app/Contents/MacOS/${n}`)); places = touch ? [...own.filter((f) => !/for Testing|Chromium/.test(f)), ...kits, ...own] : [...kits, ...own]; }
  else if (platform === 'win32') places = ['PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'].filter((k) => env[k]).flatMap((k) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map((p) => join(env[k], p)));
  else places = (env.PATH || '').split(delimiter).flatMap((d) => ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].map((n) => join(d, n)));
  const found = places.find((p) => existsSync(p)); if (!found) throw new Error('This check needs Chrome, Edge or Chromium. None was found; CHROME=/path/to/it names one.'); return found;
}

/** On a Mac the user's own browser is started from a copy of it in `dir`, which goes with that folder: only then their icon still opens theirs while a check runs (tried 30 December 2026).
    The copy shares its bytes with the original, so it takes a moment and no room. Without a copy the original does it. */
export function ownCopy(program, dir) {
  const app = process.platform === 'darwin' && /^(.*\/Applications\/([^/]+\.app))\/(Contents\/MacOS\/[^/]+)$/.exec(program); if (!app) return program;
  const to = join(dir, app[2]); const r = spawnSync('/bin/cp', ['-cR', app[1], to], { stdio: 'ignore', timeout: 30000 }); if (r.status === 0) return join(to, app[3]); rmSync(to, { recursive: true, force: true }); return program;
}

const KEYS = { KeyW: ['w', 87], KeyS: ['s', 83], KeyA: ['a', 65], KeyD: ['d', 68], KeyE: ['e', 69], KeyB: ['b', 66], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], Escape: ['Escape', 27] };
const PHONE = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';

/** width, height: of the page itself, not of a window with its bars. phone: touch, a phone's screen, and a processor `slower` times slower. The game runs in a frame of another site; page() asks the page around it, game() the game. */
export async function openBrowser({ width, height, phone = false, slower = 1 }) {
  const dir = mkdtempSync(join(tmpdir(), 'world-try-')); const extra = (process.env.CHROME_FLAGS || '').split(' ').filter(Boolean);
  const child = spawn(ownCopy(findBrowser(phone), dir), ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${dir}`, '--no-first-run', '--no-default-browser-check', '--enable-unsafe-webgpu', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--site-per-process', `--window-size=${width},${height}`, ...extra, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  let ws; const close = async () => { try { ws?.close(); } catch { /* gone already */ } const gone = new Promise((r) => { child.once('exit', r); }); if (child.exitCode === null && child.signalCode === null) { child.kill(); let t; const hard = new Promise((r) => { t = setTimeout(() => { child.kill('SIGKILL'); r(); }, 4000); }); await Promise.race([gone, hard]); clearTimeout(t); } child.stdio[4].destroy(); child.unref(); try { rmSync(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }); } catch { /* the browser is still writing; it is a temporary folder */ } };
  try {
    // it is spoken to over two pipes, not over a port: when this program ends, however it ends, the pipes close and the browser goes with them
    const [to, from] = [child.stdio[3], child.stdio[4]]; to.on('error', () => {}); ws = { send: (t) => to.write(`${t}\0`), close: () => to.end() };
    let id = 0; let tab = null; const waiting = new Map(); const errors = []; const asked = new Set(); let frame = null;
    const send = (method, params = {}, sessionId = tab) => new Promise((ok) => {
      const n = ++id; const late = setTimeout(() => { waiting.delete(n); ok({ error: { message: `The browser gave no answer to ${method} within ${LIMIT / 1000} seconds` } }); }, LIMIT);
      waiting.set(n, (r) => { clearTimeout(late); ok(r); }); ws.send(JSON.stringify({ id: n, method, params, ...(sessionId && { sessionId }) }));
    });
    const note = (s) => { if (!errors.includes(s) && errors.length < 20) errors.push(s); };
    const gone = () => { for (const ok of waiting.values()) ok({ error: { message: 'The browser was closed' } }); waiting.clear(); };
    const heard = (text) => {
      const m = JSON.parse(text); const p = m.params; if (m.id) { waiting.get(m.id)?.(m.result ?? { error: m.error }); waiting.delete(m.id); return; }
      if (m.method === 'Target.attachedToTarget') {
        const s = p.sessionId; if (p.targetInfo.type === 'iframe') { frame = s; for (const k of ['Page', 'Runtime', 'Log', 'Network']) send(`${k}.enable`, {}, s); if (phone) send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }, s); if (slower > 1) send('Emulation.setCPUThrottlingRate', { rate: slower }, s); }
        send('Runtime.runIfWaitingForDebugger', {}, s);
      }
      if (m.sessionId !== frame || !frame) return;
      if (m.method === 'Runtime.exceptionThrown') note((p.exceptionDetails.exception?.description || p.exceptionDetails.text).split('\n').slice(0, 2).join(' ').slice(0, 240));
      if (m.method === 'Runtime.consoleAPICalled' && p.type === 'error') note(p.args.map((a) => a.value ?? a.description).join(' ').slice(0, 240));
      if (m.method === 'Log.entryAdded' && p.entry.level === 'error') note(`${p.entry.text} ${p.entry.url || ''}`.slice(0, 240));
      if (m.method === 'Network.requestWillBeSent' && /^(https?|wss?):/.test(p.request.url)) asked.add(new URL(p.request.url).host);
    };
    let rest = Buffer.alloc(0); from.on('data', (d) => { rest = Buffer.concat([rest, d]); for (let at = rest.indexOf(0); at >= 0; at = rest.indexOf(0)) { const text = rest.subarray(0, at).toString('utf8'); rest = rest.subarray(at + 1); heard(text); } }); from.on('close', gone); child.once('exit', gone);
    let page = null; for (let i = 0; i < 100 && !page; i++) { page = (await send('Target.getTargets', {}, null)).targetInfos?.find((q) => q.type === 'page'); if (!page) await sleep(100); } if (!page) throw new Error('The browser did not start within 30 seconds.');
    tab = (await send('Target.attachToTarget', { targetId: page.targetId, flatten: true }, null)).sessionId; if (!tab) throw new Error('The browser does not answer.');
    await send('Page.enable'); await send('Runtime.enable');
    if (phone) { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setUserAgentOverride', { userAgent: PHONE }); }
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: phone });      // without it a computer's page is 143 points lower than asked for
    await send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    const ask = async (code, s) => { const r = await send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true }, s); if (r.error) throw new Error(r.error.message); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 240)); return r.result.value; };
    const key = (type, code) => send('Input.dispatchKeyEvent', { type: type === 'down' ? 'rawKeyDown' : 'keyUp', code, key: KEYS[code][0], windowsVirtualKeyCode: KEYS[code][1] });
    const mouse = (type, x, y, held) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const touch = (type, points = []) => send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, n = 0]) => ({ x, y, id: n })) });
    return {
      pid: child.pid, errors, asked, close, page: (code) => ask(code), game: (code) => { if (!frame) throw new Error('the game’s frame is not there'); return ask(code, frame); }, go: (url) => { frame = null; return send('Page.navigate', { url }); },
      hold: async (code, ms) => { await key('down', code); await sleep(ms); await key('up', code); },
      click: async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, true); await mouse('mouseReleased', x, y); },
      drag: async (x, y, dx, dy) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, true); for (let i = 1; i <= 8; i++) { await mouse('mouseMoved', x + (dx * i) / 8, y + (dy * i) / 8, true); await sleep(25); } await mouse('mouseReleased', x + dx, y + dy); },
      tap: async (x, y) => { await touch('touchStart', [[x, y]]); await sleep(60); await touch('touchEnd'); },
      // fingers: [[x, y, dx, dy], …], all at once, held for `ms` at the end
      swipe: async (fingers, ms) => { fingers.forEach((f, i) => { f.n = i + 1; }); const at = (t) => fingers.map((f) => [f[0] + f[2] * t, f[1] + f[3] * t, f.n]); for (let i = 1; i <= fingers.length; i++) await touch('touchStart', at(0).slice(0, i)); for (let i = 1; i <= 8; i++) { await touch('touchMove', at(i / 8)); await sleep(30); } await sleep(ms); await touch('touchEnd'); },
      /** Does the game still draw? A browser without a window sometimes stops: the page is there, but no frame comes any more. */
      draws: async (ms = 5000) => { const r = await Promise.race([send('Runtime.evaluate', { expression: 'new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(1))))', awaitPromise: true, returnByValue: true }, frame || tab), sleep(ms)]); return r?.result?.value === 1; },
      picture: async () => (await send('Page.captureScreenshot', { format: 'jpeg', quality: 75 })).data,
    };
  } catch (e) { await close(); throw e; }
}
