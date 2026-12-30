// Plays the finished game before it goes online: does it load, does it run smoothly, can it be played with a mouse, keys and thumbs?
//   node template/dev.mjs --build && node template/try.mjs      your own game, as it was built into dist/
//   node template/try.mjs path/to/a/built/game                   another folder
//   --json   the result as JSON on stdout, for a program that decides what to do with it     --quick   without the phone on its side
// The game runs as it would on a website: in a frame, from another address than the page around it, in a folder of its own. Three goes: a computer, a phone
// upright, a phone on its side. Pictures of each are left in .cache/try/. It ends with 0 when nothing failed, with 1 when something did, with 2 when it could not try.
import { createReadStream, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { cpus } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { openBrowser, sleep } from './browser.mjs';
import { isFile, started } from './lib.mjs';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const MB = 1e6;
export const LIMITS = {
  smooth: 50, slow: 30,                                       // frames a second: from here on good, below that a failure
  first: [12 * MB, 25 * MB],                                  // what a phone loads before one can start: more than the first is to look at, more than the second a failure
  button: 40,                                                 // the smallest side of a button for a thumb, in pixels
  high: [950e3, 320], mid: [480e3, 200], low: [250e3, 150],   // triangles and draw calls
};
// how much of the computer's processors was in use over a time, 0 to 1. The game itself takes one or two of them; when most are taken, by other programs, the frames counted say little
const cpu = () => cpus().reduce(([idle, all], c) => [idle + c.times.idle, all + Object.values(c.times).reduce((a, b) => a + b, 0)], [0, 0]);
const used = (a, b) => 1 - (b[0] - a[0]) / Math.max(1, b[1] - a[1]); const BUSY = 0.7;
// nothing but one colour, painted anew in every frame: how many frames a second this computer has left when there is no game in it
const EMPTY = `<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas><script>const c=document.querySelector('canvas');c.width=innerWidth*devicePixelRatio;c.height=innerHeight*devicePixelRatio;const g=c.getContext('webgl2');window.times=[];const f=(t)=>{times.push(t);if(g){g.clearColor(times.length%2,0.5,0.5,1);g.clear(g.COLOR_BUFFER_BIT)}requestAnimationFrame(f)};requestAnimationFrame(f)</script>`;
export const NOT_COVERED = ['a full play from start to end', 'a real phone: its graphics chip is not imitated, only a slower processor', 'Safari and Firefox', 'full screen, and whether the sound is good', 'whether it looks right and is fun'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };

/** Two addresses: the page around the game, and the game in a folder. Keeps count of what was sent and what was not there. */
export async function host(folder) {
  const root = resolve(folder); const seen = { bytes: 0, missing: [] }; const under = '/play/game/';
  const game = createServer((req, res) => {
    let path = '/'; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { /* answered below: not there */ }
    const file = path.startsWith(under) ? resolve(root, `.${path.slice(under.length - 1)}${path.endsWith('/') ? 'index.html' : ''}`) : ''; let st = null; if (file.startsWith(root + sep)) try { st = statSync(file); } catch { /* not there */ }
    if (!st?.isFile()) { if (path !== '/favicon.ico' && !seen.missing.includes(path)) seen.missing.push(path); res.writeHead(404).end(); return; }
    const type = TYPES[extname(file).toLowerCase()] || 'application/octet-stream'; const head = { 'content-type': type, 'access-control-allow-origin': '*', 'accept-ranges': 'bytes' };
    if (/text|json|svg/.test(type)) { const body = gzipSync(readFileSync(file)); seen.bytes += body.length; res.writeHead(200, { ...head, 'content-encoding': 'gzip', 'content-length': body.length }).end(body); return; }
    const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); const from = part ? Number(part[1]) : 0; const to = part?.[2] ? Math.min(Number(part[2]), st.size - 1) : st.size - 1;
    if (from > to) { res.writeHead(part ? 416 : 200, head).end(); return; }
    res.writeHead(part ? 206 : 200, { ...head, 'content-length': to - from + 1, ...(part && { 'content-range': `bytes ${from}-${to}/${st.size}` }) }); createReadStream(file, { start: from, end: to }).on('data', (d) => { seen.bytes += d.length; }).pipe(res);
  });
  const open = (server) => new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', () => ok(server.address().port)); }); const at = await open(game);
  // 60 pixels of the site above the game, and enough below that the page could scroll
  const page = createServer((req, res) => { res.writeHead(200, { 'content-type': TYPES['.html'] }).end(req.url === '/empty' ? EMPTY : `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;height:3000px}iframe{display:block;margin-top:60px;width:100%;height:calc(100vh - 60px);border:0}</style><iframe src="http://127.0.0.1:${at}${under}" allow="fullscreen; autoplay; gamepad" title="game"></iframe>`); });
  const port = await open(page); return { url: `http://localhost:${port}/`, game: `127.0.0.1:${at}`, seen, close: () => { for (const s of [game, page]) { s.closeAllConnections(); s.close(); } } };
}

const TOP = 60; const api = 'window.__t3d'; const turned = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const where = (b) => b.game(`(()=>{const p=${api}.player;return {x:p.position.x,z:p.position.z,yaw:p.camYaw}})()`); const moved = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const buttons = (b) => b.game("[...document.querySelectorAll('button')].filter((e)=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map((e)=>{const r=e.getBoundingClientRect();return {name:e.id||e.dataset.act||e.dataset.kind||e.textContent.trim().slice(0,20),x:r.x,y:r.y,w:r.width,h:r.height}})");

/** One go: opens the game, starts it, plays a little, looks at the views the game names in `shots`. Returns what was measured; judge() says what that is worth. */
export async function play(site, { width, height, phone = false, slower = 1 }) {
  const out = { width, height, phone, slower, loaded: false, pictures: {} }; const before = site.seen.missing.length; site.seen.bytes = 0; const b = await openBrowser({ width, height, phone, slower });
  try {
    const t0 = Date.now(); await b.go(site.url); let still = ''; let had = 0; let since = t0;
    // a slow line gets a minute and a half; something broken with nothing more coming in for 15 seconds is not waited for
    while (Date.now() - t0 < 90000) { await sleep(300); if (site.seen.bytes !== had) { had = site.seen.bytes; since = Date.now(); } if (Date.now() - since > 15000 && (b.errors.length || site.seen.missing.length > before)) break; try { if (await b.game(`!!(${api}?.game&&!document.querySelector('#loading:not([hidden]):not(.gone)')?.checkVisibility({opacityProperty:true}))`)) { out.loaded = true; break; } still = await b.game("document.body?.innerText.trim().slice(0,160)||''"); } catch { /* not there yet */ } }
    out.seconds = (Date.now() - t0) / 1000; out.bytes = site.seen.bytes; out.pictures.loaded = await b.picture(); if (!out.loaded) { out.still = still; return out; }
    Object.assign(out, await b.game(`({tier:${api}.quality.tier,backend:${api}.backend})`)); out.chip = await b.page("(()=>{const g=document.createElement('canvas').getContext('webgl2');const i=g?.getExtension('WEBGL_debug_renderer_info');return i?g.getParameter(i.UNMASKED_RENDERER_WEBGL):'none'})()");
    const mx = width / 2; const my = TOP + (height - TOP) / 2; const press = phone ? b.tap : b.click; const state = () => b.game(`(()=>{const s=${api}.game.state;return {on:!!s.started&&!s.intro,paused:!!s.paused}})()`);
    for (let i = 0; i < 50 && !out.started; i++) { await press(mx, my); await sleep(500); out.started = (await state()).on; } if (!out.started) return out; await sleep(1500); out.pictures.start = await b.picture();
    // every way of moving is tried on its own; `walk` forward for a while, and how far that was
    const walk = async (ms) => { const a = await where(b); if (phone) await b.swipe([[width * 0.2, my + 40, 0, -60]], ms); else await b.hold('KeyW', ms); return moved(a, await where(b)); };
    out.moved = await walk(1200); { const a = await where(b); if (phone) await b.swipe([[width * 0.6, my, -80, 0]], 60); else await b.drag(mx, my, -160, 0); await sleep(200); out.looked = turned((await where(b)).yaw, a.yaw); }
    if (phone) { const a = await where(b); await b.swipe([[width * 0.2, my + 40, 0, -60], [width * 0.6, my, -80, 0]], 700); const z = await where(b); out.both = [moved(a, z), turned(a.yaw, z.yaw)]; out.buttons = await buttons(b); out.frame = [width, height - TOP]; } else { await b.hold('ArrowDown', 300); await b.hold('ArrowUp', 300); }
    const find = async (id) => (await buttons(b)).find((q) => q.name === id); const hit = async (q) => { await press(q.x + q.w / 2, q.y + TOP + q.h / 2); await sleep(700); };
    { let m = null; if (phone) { m = await find('menu-btn'); if (m) await hit(m); } else { await b.hold('Escape', 60); await sleep(700); } const opened = (await state()).paused; const back = await find('resume'); if (back) await hit(back); out.menu = { opened, closed: !(await state()).paused }; }
    // a game may begin on its vehicle: then the button would take one off
    { const on = () => b.game(`${api}.game.rides?.riding?.()||null`); let kind = await on(); const already = Boolean(kind); const r = already ? null : await find('ride'); if (r) { if (phone) await hit(r); else await b.hold('KeyB', 60); await sleep(2000); kind = await on(); } if (kind) { out.ride = { kind, already, moved: await walk(3500) }; out.pictures.ride = await b.picture(); await sleep(500); } else if (r) out.ride = { kind: null }; }
    out.scrolled = await b.page('scrollY');
    if (!await b.draws()) { out.stalled = true; return out; }
    // the views one after the other: how smooth, how much is drawn
    const from = cpu(); out.views = {}; for (const name of await b.game(`Object.keys(${api}.SHOTS||{})`)) {
      await b.game(`(()=>{const a=${api};a.setView({...a.SHOTS[${JSON.stringify(name)}]});return 1})()`); await sleep(1300); if (!await b.draws()) { out.stalled = true; return out; }
      out.views[name] = await b.game(`(()=>{const a=${api};const f=a.frameReport(60);const r=a.renderer;const was=r.info.autoReset;r._nodes?.nodeFrame?.update();r.info.autoReset=false;r.info.reset();a.pipelineRender();const {triangles,drawCalls}=r.info.render;r.info.autoReset=was;return {fps:f.fps,worst:f.p95Ms,triangles,draws:drawCalls}})()`); out.pictures[name] = await b.picture();
    }
    out.used = used(from, cpu());
    // slow: is it the game, or does something else take the graphics chip? The slowest view once more, and at the very end a picture with nothing in it
    const slow = Object.entries(out.views).reduce((a, q) => (!a || q[1].fps < a[1].fps ? q : a), null); const check = slow && slow[1].fps < LIMITS.smooth; if (check) { await b.game(`(()=>{const a=${api};a.setView({...a.SHOTS[${JSON.stringify(slow[0])}]});return 1})()`); await sleep(2500); out.again = await b.game(`${api}.frameReport(60).fps`); }
    out.flat = []; for (const [name, data] of Object.entries(out.pictures)) if (await b.page(`(async()=>{const i=new Image();i.src='data:image/jpeg;base64,${data}';await i.decode();const c=new OffscreenCanvas(64,64).getContext('2d');c.drawImage(i,0,${TOP},i.width,i.height-${TOP},0,0,64,64);const d=c.getImageData(0,0,64,64).data;let s=0,q=0;for(let k=0;k<d.length;k+=4){const v=d[k]*.3+d[k+1]*.59+d[k+2]*.11;s+=v;q+=v*v}const n=d.length/4;return Math.sqrt(q/n-(s/n)**2)<5})()`)) out.flat.push(name);
    if (check) { await b.go(`${site.url}empty`); await sleep(2500); out.empty = await b.page('(()=>{const t=(window.times||[]).slice(-60);return t.length>9?1000*(t.length-1)/(t[t.length-1]-t[0]):null})()'); }
  } catch (e) { out.broke = e.message; if (/gave no answer|was closed/.test(e.message)) out.stalled = true; } finally { out.errors = b.errors; out.outside = [...b.asked].filter((h) => h !== site.game); out.missing = site.seen.missing.slice(before); await b.close(); }
  return out;
}

/** Buttons that cannot be hit well: too small, over the edge, or one on top of another. */
export function badButtons(list, [w, h], least = LIMITS.button) {
  const out = []; for (const b of list) { if (Math.min(b.w, b.h) < least - 0.5) out.push(`${b.name} is ${Math.round(b.w)} × ${Math.round(b.h)}`); if (b.x < -0.5 || b.y < -0.5 || b.x + b.w > w + 0.5 || b.y + b.h > h + 0.5) out.push(`${b.name} is partly off the screen`); }
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => { const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x); const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); if (x > 3 && y > 3) out.push(`${a.name} and ${b.name} lie on top of each other`); })); return out;
}

/** What play() measured, as [{ what, result: 'good' | 'look' | 'failed', say }]. */
export function judge(m) {
  const out = []; const say = (what, result, text) => out.push({ what, result, say: text }); const yes = (what, ok, good, bad) => say(what, ok ? 'good' : 'failed', ok ? good : bad);
  if (m.stalled) say('the check', 'failed', `the picture stood still, twice in a row${m.broke ? `: ${m.broke}` : ''}. Either the game hangs, or this computer has too much to do: close other programs and try again`); else if (m.broke) say('the check', 'failed', `stopped half way: ${m.broke}`);
  yes('loading', m.loaded, `ready after ${m.seconds?.toFixed(1)} s on this computer`, `not ready after ${m.seconds?.toFixed(0)} s${m.still ? `; the page says: ${m.still.replace(/\s+/g, ' ')}` : ''}`);
  yes('errors', !m.errors?.length, 'none', m.errors?.join(' | ')); yes('files', !m.missing?.length, 'all there', `not found: ${m.missing?.slice(0, 6).join(', ')}`);
  if (m.outside?.length) say('other servers', 'look', `the game asks ${m.outside.join(', ')}; it should bring everything itself`);
  if (!m.loaded) return out;
  if (m.phone) { const [a, b] = LIMITS.first; say('download', m.bytes > b ? 'failed' : m.bytes > a ? 'look' : 'good', `${(m.bytes / MB).toFixed(1)} MB before one can start; up to ${a / MB} is good`); }
  yes('starting', m.started, 'one press starts it', m.phone ? 'tapping does not start it' : 'clicking does not start it'); if (!m.started || m.broke || m.stalled) return out;
  yes('moving', m.moved > 0.4, `${m.moved.toFixed(1)} m in about a second`, m.phone ? 'the left thumb moves nobody' : 'the W key moves nobody'); yes('looking round', m.looked > 0.05, 'works', m.phone ? 'the right thumb does not turn the view' : 'dragging does not turn the view');
  if (m.both) yes('both thumbs', m.both[0] > 0.2 && m.both[1] > 0.05, 'walks and turns at once', 'walking and turning at the same time does not work');
  if (m.buttons) { const bad = badButtons(m.buttons, m.frame); yes('buttons', !bad.length, `${m.buttons.length}, all easy to hit`, bad.join('; ')); }
  yes('menu', m.menu.opened && m.menu.closed, 'opens and closes', m.menu.opened ? 'does not close again' : 'does not open'); if (m.ride?.kind) yes(`the ${m.ride.kind}`, m.ride.moved > 2, `${m.ride.already ? 'one begins on it' : 'gets on'}, ${m.ride.moved.toFixed(0)} m`, `${m.ride.already ? 'one begins on it' : 'one gets on'}, but it does not move`); else if (m.ride) say('getting on', 'look', 'there is a button for it, but where the game begins it gets one on nothing, so riding was not tried');
  yes('the page around it', m.scrolled === 0, 'stays where it is', 'scrolls while one plays'); yes('picture', !m.flat.length, 'something to see in every view', `nothing but one colour: ${m.flat.join(', ')}`);
  const v = Object.entries(m.views); if (!v.length) { say('smoothness', 'look', 'the game names no views (shots in place.js), so nothing was measured'); return out; }
  const soft = /swiftshader|llvmpipe|software|none/i.test(m.chip); const [name, slowest] = v.reduce((a, b) => (b[1].fps < a[1].fps ? b : a)); const f = slowest.fps;
  if (soft) say('smoothness', 'look', `not judged: this computer has no graphics chip (${m.chip}); ${f.toFixed(0)} frames a second at ${name}`);
  else if (m.used > BUSY && f < LIMITS.smooth) say('smoothness', 'look', `not judged: ${Math.round(m.used * 100)} % of this computer is busy with other programs, try again later; ${f.toFixed(0)} frames a second at ${name}`);
  else if (f < LIMITS.smooth && m.empty && m.empty < LIMITS.smooth) say('smoothness', 'look', `not judged: even an empty picture gets only ${m.empty.toFixed(0)} frames a second here, so other programs are using the graphics chip; try again later. ${f.toFixed(0)} at ${name}`);
  else if (f < LIMITS.smooth && m.again > f * 1.3) say('smoothness', 'look', `not judged: ${name} had ${f.toFixed(0)} frames a second, a moment later ${m.again.toFixed(0)}; try again when nothing else is running`);
  else say('smoothness', f < LIMITS.slow ? 'failed' : f < LIMITS.smooth ? 'look' : 'good', `${f.toFixed(0)} frames a second at the slowest view, ${name}${m.slower > 1 ? `, processor slowed ${m.slower} times` : ''}`);
  const [t, d] = LIMITS[m.tier] || LIMITS.low; const most = (k) => v.reduce((a, b) => (b[1][k] > a[1][k] ? b : a)); const [tn, tv] = most('triangles'); const [dn, dv] = most('draws');
  say('weight', tv.triangles > t || dv.draws > d ? 'look' : 'good', `${Math.round(tv.triangles / 1000)} thousand triangles (${tn}), ${dv.draws} draw calls (${dn}); for ${m.tier} up to ${t / 1000} and ${d}`); return out;
}

export const GOES = [['computer', { width: 1280, height: 800 }], ['phone', { width: 390, height: 844, phone: true, slower: 4 }], ['phone on its side', { width: 844, height: 390, phone: true, slower: 4 }]];
async function main() {
  const { values: v, positionals: [path] } = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' }, quick: { type: 'boolean' } } }); const folder = path ? resolve(path) : join(home, 'dist');
  if (!isFile(join(folder, 'index.html'))) throw new Error(`${folder} has no index.html. Build the game first: node template/dev.mjs --build`);
  const site = await host(folder); const shots = join(home, '.cache', 'try'); mkdirSync(shots, { recursive: true }); const result = {}; let failed = 0; let look = 0;
  try {
    for (const [name, how] of v.quick ? GOES.slice(0, 2) : GOES) {
      let m = await play(site, how); if (m.stalled) { if (!v.json) console.log(`\n${name}: the picture stood still. Once more, in a new browser.`); m = await play(site, how); } const found = judge(m); for (const [k, data] of Object.entries(m.pictures)) if (data) writeFileSync(join(shots, `${name.replaceAll(' ', '-')}-${k}.jpg`), Buffer.from(data, 'base64')); delete m.pictures; result[name] = { found, measured: m };
      failed += found.filter((q) => q.result === 'failed').length; look += found.filter((q) => q.result === 'look').length;
      if (!v.json) { console.log(`\n${name}, ${how.width} × ${how.height}${m.tier ? `, ${m.tier}, ${m.backend}` : ''}`); for (const q of found) console.log(`${{ good: 'good    ', look: 'LOOK AT ', failed: 'FAILED  ' }[q.result]} ${q.what}: ${q.say}`); }
      if (!m.loaded) { if (!v.json) console.log('\nIt did not load here, so it was not tried any further.'); break; }
    }
  } finally { site.close(); }
  if (v.json) console.log(JSON.stringify({ ok: !failed, failed, look, goes: result, notCovered: NOT_COVERED }, null, 1)); else console.log(`\n${failed} failed, ${look} to look at. Pictures: ${shots}\nNot covered: ${NOT_COVERED.join('; ')}.`); process.exitCode = failed ? 1 : 0;
}
if (started(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(2); });
