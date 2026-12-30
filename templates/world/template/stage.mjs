// What pictures.mjs and weigh.mjs share: the built game in a browser window of a fixed size, put where one wants to look. Nothing to install; pictures are read by the browser itself.
import { createServer } from 'node:http';
import { deflateSync } from 'node:zlib';
import { openBrowser, sleep } from './browser.mjs';
import { host } from './try.mjs';

export const TIERS = ['high', 'mid', 'low']; const T = 'window.__t3d';
const crc = (b) => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
/** A picture of plain middle grey */
export function greyPng(w, h) { const part = (type, data) => { const b = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(b.length + 8); out.writeUInt32BE(data.length, 0); b.copy(out, 4); out.writeUInt32BE(crc(b), b.length + 4); return out; }; const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; const rows = Buffer.alloc((w + 1) * h, 128); for (let y = 0; y < h; y++) rows[y * (w + 1)] = 0; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(rows)), part('IEND', Buffer.alloc(0))]); }
/** Width and height of a webp */
export function webpSize(b) { const kind = b.toString('latin1', 12, 16); if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (kind === 'VP8L') { const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; } return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; }

/** folder: a built game. swap(path) → true: this file goes to the browser as plain grey. Returns { b, seen, show(view, tier) → started?, quiet, place, ready, close } */
export async function openStage(folder, { width = 1280, height = 720, swap = null } = {}) {
  const site = await host(folder); let query = ''; const errors = []; let base = `http://${site.game}/play/game/`; let between = null; let swapped = 0;
  if (swap) { between = createServer(async (q, r) => { try { const f = await fetch(`http://${site.game}${q.url}`); let body = Buffer.from(await f.arrayBuffer()); if (f.ok && swap(new URL(q.url, 'http://x').pathname)) { swapped++; body = greyPng(...webpSize(body)); } r.writeHead(f.status, { 'content-type': f.headers.get('content-type') ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body); } catch (e) { r.writeHead(502).end(String(e)); } }); await new Promise((ok) => between.listen(0, '127.0.0.1', ok)); base = `http://127.0.0.1:${between.address().port}/play/game/`; }
  const outer = createServer((_, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(`<body style="margin:0"><iframe src="${base}?${query}" style="border:0;display:block;width:100vw;height:100vh"></iframe>`)); await new Promise((ok) => outer.listen(0, '127.0.0.1', ok)); const b = await openBrowser({ width, height }); let n = 0;
  // on a long road: the land round the place one was just put down at, with everything on it
  const ready = async () => await b.game(`(async()=>{const l=${T}.scene.userData.long;const s=l?(await l.arrived(30)).state:'here';await new Promise((f)=>setTimeout(f,150));return s})()`) === 'here';
  return {
    b, errors: b.errors, seen: site.seen, ready, get swapped() { return swapped; },
    /** view: one of the game's shots, or null: the game stands where it begins, without its opening flight */
    async show(view, tier) {
      site.seen.bytes = 0; query = `tier=${tier}${tier === 'low' ? '&low' : ''}&dpr=1&shot=${view || 'none'}`; await b.go(`http://localhost:${outer.address().port}/?${n++}`); const t0 = Date.now(); let ok = false;
      while (!ok && Date.now() - t0 < 90000) { await sleep(400); try { ok = await b.game(`Boolean(${T}?.game&&!document.querySelector('#loading:not([hidden]):not(.gone)')?.checkVisibility({opacityProperty:true}))`); } catch { /* not yet */ } } if (ok) { this.first = site.seen.bytes; await ready(); await sleep(1500); } return ok;
    },
    /** nothing written over the picture */
    quiet: () => b.game("(()=>{const c=window.__t3d.renderer.domElement;c.dataset.stage=1;if(!document.getElementById('stage-quiet'))document.head.insertAdjacentHTML('beforeend','<style id=\"stage-quiet\">body *:not([data-stage]):not(:has([data-stage])){visibility:hidden!important}*::before,*::after{display:none!important}</style>');return 1})()"),
    close: async () => { await b.close(); for (const s of [outer, between]) if (s) { s.closeAllConnections(); s.close(); } site.close(); },
  };
}
/** One whole frame with everything it is drawn for: the picture, the shadows, the shade in corners. → { triangles, draws }. without: names of things to leave out, as a pattern */
export const WEIGH = `(async(without)=>{const a=${T};const r=a.renderer;const off=[];if(without)a.scene.traverse((o)=>{if(o.isMesh&&new RegExp(without).test(o.name)){off.push([o,o.layers.mask]);o.layers.mask=0}});a.scene.traverse((o)=>{if(o.isLight&&o.shadow)o.shadow.needsUpdate=true});const was=r.info.autoReset;r._nodes?.nodeFrame?.update();r.info.autoReset=false;r.info.reset();a.pipelineRender();const {triangles,drawCalls}=r.info.render;r.info.autoReset=was;for(const [o,m] of off)o.layers.mask=m;return {triangles,draws:drawCalls}})`;
/** What the scenery is called in the scene (engine/src/kit) */
export const SCENERY = '^(rock-|tufts|strewn|bank|fallen|far-land)';
