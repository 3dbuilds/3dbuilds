// Pictures of the finished game in all three qualities, and what can be measured in them: light and dark, whether the photographs of the ground are seen, and the same views before and after a change.
//   node template/dev.mjs --build && node template/pictures.mjs            the views of place.js (shots) in high, mid and low → .cache/pictures/<quality>-<view>.jpg
//   --at 120,480:right,900       more views: metres along the road; :left, :right or :back turns there       --views p1,p3   only these of the game's own ("none": none)       --tiers high,low
//   --before <folder>            pictures taken earlier with this script: before and after side by side → .cache/pictures/compare-<quality>.jpg
//   --scores <file>              the scores one gave by process/picture-standard.md, { "scores": { "light": [4, "why"], … } }: holds them against the line and against what was measured
//   --out <folder>   --json   --quick (without the check of the ground, which takes every view twice)
// Look at the pictures. The numbers only say what is certainly wrong. Ends with 1 when something failed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { sleep } from './browser.mjs';
import { isFile, readJson, started } from './lib.mjs';
import { openStage, TIERS } from './stage.mjs';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const LIGHT = { dark: 30, bright: 150, pure: 0.01 }; export const LEAST = 1.25;      // so many times more fine light and dark on the ground than with plain grey in place of the photographs
export const POINTS = ['light', 'surfaces', 'wear', 'things', 'camera', 'depth', 'sky']; export const LINE = { each: 4, all: 28 };
/** d: red, green, blue, alpha of every point. The darkest and brightest 2 % (0 to 255), the share of pure black and pure white. Runs in the browser too */
export function lightOf(d, LIGHT) { const n = d.length / 4; const count = new Uint32Array(256); let white = 0; let black = 0; for (let i = 0; i < d.length; i += 4) { const [r, g, b] = [d[i], d[i + 1], d[i + 2]]; count[Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)]++; if (r > 252 && g > 252 && b > 252) white++; if (r < 3 && g < 3 && b < 3) black++; } const at = (share) => { let s = 0; for (let v = 0; v < 256; v++) { s += count[v]; if (s > n * share) return v; } return 255; }; const m = { dark: at(0.02), bright: at(0.98), white: white / n, black: black / n }; return { ...m, ok: m.dark <= LIGHT.dark && m.bright >= LIGHT.bright && m.white < LIGHT.pure && m.black < LIGHT.pure }; }
/** Which value of change.json to move first, and which way, for a picture that does not hold the numbers: one step, then look again. '' for one that does */
export function adviceOf(m, L = LIGHT) {
  if (m.ok) return ''; const [burnt, black, pale, dull] = [m.white >= L.pure, m.black >= L.pure, m.dark > L.dark, m.bright < L.bright];
  if (burnt && black) return 'light.strength down by 1, then light.shade up by 0.2'; if (pale && dull) return 'light.strength up by 1; if it stays flat, light.shade down by 0.2, less light.haze, or the sun more from the side (scenery.sunFrom)';
  if (burnt) return 'light.exposure down by 0.05'; if (dull) return 'light.exposure up by 0.05'; return black ? 'light.shade up by 0.2' : 'light.shade down by 0.2; if there is no shadow in the view, the sun more from the side (scenery.sunFrom)';
}
/** How much a point differs from its neighbours in the lower part of the picture, where the ground near by is */
export function fineOf(d, w, h) { const g = (x, y) => { const i = (y * w + x) * 4; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; }; let s = 0; let n = 0; for (let y = Math.round(h * 0.62); y < h * 0.97; y++) for (let x = 1; x < w; x++) { const v = g(x, y); s += Math.abs(v - g(x - 1, y)) + Math.abs(v - g(x, y - 1)); n += 2; } return s / n; }
/** scores: { point: [1 … 5, why] }; pictures: [[name, lightOf()] …] → { ok, all, wrong: [sentence …] } */
export function verdict(scores, pictures = []) {
  const wrong = []; let all = 0; for (const p of POINTS) { const [n, why] = scores[p] ?? []; if (!Number.isInteger(n) || n < 1 || n > 5) { wrong.push(`${p}: no score from 1 to 5`); continue; } if (!String(why ?? '').trim()) wrong.push(`${p}: a score without a reason`); all += n; if (n < LINE.each) wrong.push(`${p}: ${n}, needs ${LINE.each}`); }
  const dim = pictures.filter(([, m]) => !m.ok); if (dim.length && scores.light?.[0] >= LINE.each) wrong.push(`light: scored ${scores.light[0]}, but ${dim.map(([v, m]) => `${v} (darkest ${m.dark}, brightest ${m.bright})`).join(', ')} does not hold the numbers for 4`);
  if (all < LINE.all) wrong.push(`together ${all}, needs ${LINE.all}`); return { ok: !wrong.length, all, wrong };
}
/** "120,480:right" → [{ name, at, turn }] */
export const spotsOf = (text) => (text || '').split(',').filter(Boolean).map((q) => { const [m, side] = q.split(':'); const at = Number(m); const turn = { left: Math.PI / 2, right: -Math.PI / 2, back: Math.PI, undefined: 0 }[side]; if (!(at >= 0) || turn === undefined) throw new Error(`--at ${q}: metres along the road, and :left, :right or :back`); return { name: `at-${m}${side ? `-${side}` : ''}`, at, turn }; });

// in the page round the game: opens a picture and asks one of the functions above
const decode = (data) => `const i=new Image();i.src='data:image/jpeg;base64,${data}';await i.decode();const c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);const d=c.getImageData(0,0,i.width,i.height).data;`;
const measure = (b, data) => b.page(`(async()=>{${decode(data)}const f=${lightOf};return {...f(d,${JSON.stringify(LIGHT)}),w:i.width,h:i.height}})()`);
const fine = (b, data) => b.page(`(async()=>{${decode(data)}return (${fineOf})(d,i.width,i.height)})()`);
async function sheet(b, rows) {      // [[before, after] …] → one picture; two of different sizes are not the same view
  await b.page('window.__rows=[],1'); for (const [name, x, y] of rows) await b.page(`(async()=>{const one=async(s)=>{const i=new Image();i.src='data:image/jpeg;base64,'+s;await i.decode();return i};const x=await one('${x}');const y=await one('${y}');if(x.width!==y.width||x.height!==y.height)throw new Error('${name}: '+x.width+' × '+x.height+' before, '+y.width+' × '+y.height+' now: not the same view');__rows.push([x,y]);return 1})()`);
  return b.page("(()=>{const w=960;const h=Math.round(w*__rows[0][0].height/__rows[0][0].width);const c=document.createElement('canvas');c.width=w*2;c.height=h*__rows.length;const g=c.getContext('2d');__rows.forEach(([x,y],i)=>{g.drawImage(x,0,i*h,w,h);g.drawImage(y,w,i*h,w,h)});return c.toDataURL('image/jpeg',.85).split(',')[1]})()");
}
/** Puts the player at a metre of the road and looks along it, or to a side */
export const goTo = (at, turn, pitch = 0.1) => `(async()=>{const a=window.__t3d;const p=a.world.manifest.route?.points;if(!p)throw new Error('--at needs a game with a road');const f=(q)=>q.length>2?[q[0],q[2]]:q;let m=${at};let i=0;for(;i<p.length-2;i++){const [x,z]=f(p[i]);const [u,v]=f(p[i+1]);const l=Math.hypot(u-x,v-z);if(m<=l)break;m-=l}const [x,z]=f(p[i]);const [u,v]=f(p[i+1]);const l=Math.hypot(u-x,v-z)||1;const t=Math.min(1,m/l);const yaw=Math.atan2(x-u,z-v)+${turn};a.setView({x:x+(u-x)*t,z:z+(v-z)*t,heading:yaw,camYaw:yaw,camPitch:${pitch},camDist:5});return 1})()`;

export async function pictures(folder, { tiers = TIERS, views = null, at = [], out, before = null, scores = null, quick = false, say = () => {} } = {}) {
  mkdirSync(out, { recursive: true }); const found = []; const light = {}; const files = []; const add = (what, tier, result, text) => { found.push({ what, tier, result, say: text }); say(found.at(-1)); };
  const read = (f) => readFileSync(f).toString('base64');
  const take = async (stage, tier, keep) => {
    if (!(await stage.show(null, tier))) return null; const own = await stage.b.game('Object.keys(window.__t3d.SHOTS||{})'); const bad = (views || []).filter((v) => !own.includes(v)); if (bad.length) throw new Error(`There is no view ${bad.join(', ')}. The game has: ${own.join(', ')}`); const got = [];
    // the words over the game go, the player and what one rides stay
    await stage.quiet(); for (const v of [...(views || own).map((name) => ({ name })), ...at]) { await stage.b.game(v.at === undefined ? `(()=>{const a=window.__t3d;a.setView({...a.SHOTS[${JSON.stringify(v.name)}]});return 1})()` : goTo(v.at, v.turn)); await sleep(500); if (!(await stage.ready())) add('land', tier, 'failed', `${v.name}: the land did not come`); if (!keep) await stage.b.game("(()=>{window.__t3d.scene.traverse((m)=>{if(m.isMesh&&!/^ground/.test(m.name))m.layers.mask=0});return 1})()"); await sleep(900); got.push([v.name, await stage.b.picture()]); } return got;
  };
  const wall = openStage; let stage = await wall(folder);
  try {
    for (const tier of tiers) {
      const got = await take(stage, tier, true); if (!got) { add('loading', tier, 'failed', stage.errors.join(' | ') || 'the game did not start'); continue; } const pairs = []; const dim = [];
      for (const [name, data] of got) { const file = join(out, `${tier}-${name}.jpg`); const old = before && join(before, `${tier}-${name}.jpg`); if (old && existsSync(old)) pairs.push([name, read(old), data]); writeFileSync(file, Buffer.from(data, 'base64')); files.push(file); const m = await measure(stage.b, data); light[`${tier}-${name}`] = m; if (!m.ok) dim.push(`${name}: move ${adviceOf(m)} (darkest ${m.dark}, brightest ${m.bright}, pure white ${(m.white * 100).toFixed(1)} %, pure black ${(m.black * 100).toFixed(1)} %)`); }
      add('light and dark', tier, dim.length ? 'look' : 'good', dim.length ? `outside the numbers for a 4 (darkest ${LIGHT.dark} or less, brightest ${LIGHT.bright} or more, pure white and black under 1 %): ${dim.join(', ')}` : `${got.length} views hold the numbers`);
      if (before) { if (!pairs.length) add('before and after', tier, 'failed', `${before} has no pictures of these views`); else { const file = join(out, `compare-${tier}.jpg`); try { writeFileSync(file, Buffer.from(await sheet(stage.b, pairs), 'base64')); add('before and after', tier, 'look', `${pairs.length} views, before on the left: ${file}`); } catch (e) { add('before and after', tier, 'failed', e.message); } } }
    }
    if (stage.errors.length) add('errors', 'all', 'failed', stage.errors.slice(0, 4).join(' | '));
    // are the photographs of the ground seen, or only loaded? Everything but the ground is taken away, and every view is taken with them and with plain grey in their place
    if (!quick) for (const tier of tiers) {
      const real = await take(stage, tier, false); if (!real) continue; const other = await wall(folder, { swap: (p) => /\/(kit\/ground-[\w-]+|ground\/[\w-]+)\.webp$/.test(p) });
      try { const none = await take(other, tier, false); if (!other.swapped) { add('photographs of the ground', tier, 'good', 'this game has none'); continue; } const rows = []; for (const [i, [name, data]] of real.entries()) rows.push([name, (await fine(stage.b, data)) / Math.max(0.01, await fine(stage.b, none[i][1]))]); const seen = rows.filter(([, k]) => k >= LEAST); add('photographs of the ground', tier, seen.length * 2 >= rows.length ? 'good' : 'failed', `${seen.length} of ${rows.length} views show them (${rows.map(([v, k]) => `${v} ${k.toFixed(2)}`).join(', ')}; ${LEAST} times the fine light and dark of plain grey is the least)${seen.length * 2 >= rows.length ? '' : ': they were loaded, but the ground does not use them'}`); } finally { await other.close(); }
    }
  } finally { await stage.close(); stage = null; }
  let judged = null; if (scores) { judged = verdict(scores, Object.entries(light)); add('scores', 'all', judged.ok ? 'good' : 'failed', `${judged.all} of 35${judged.wrong.length ? `; ${judged.wrong.join('; ')}` : ''}`); }
  return { ok: !found.some((f) => f.result === 'failed'), found, light, pictures: files, ...(judged && { verdict: judged }) };
}

async function main() {
  const { values: v, positionals: [path] } = parseArgs({ allowPositionals: true, options: { tiers: { type: 'string' }, views: { type: 'string' }, at: { type: 'string' }, before: { type: 'string' }, scores: { type: 'string' }, out: { type: 'string' }, json: { type: 'boolean' }, quick: { type: 'boolean' } } }); const folder = path ? resolve(path) : join(home, 'dist'); if (!isFile(join(folder, 'index.html'))) throw new Error(`${folder} has no index.html. Build the game first: node template/dev.mjs --build`);
  const tiers = v.tiers?.split(',') ?? TIERS; const wrong = tiers.find((t) => !TIERS.includes(t)); if (wrong) throw new Error(`There is no quality ${wrong}. There are: ${TIERS.join(', ')}`); const out = resolve(v.out ?? join(home, '.cache', 'pictures')); if (v.before && resolve(v.before) === out) throw new Error('--before is the folder the new pictures go to. Copy the old ones somewhere else first, or give --out');
  const r = await pictures(folder, { tiers, views: v.views === 'none' ? [] : v.views?.split(','), at: spotsOf(v.at), out, before: v.before && resolve(v.before), scores: v.scores && readJson(v.scores).scores, quick: v.quick, say: (q) => { if (!v.json) console.log(`${{ good: 'good    ', look: 'LOOK AT ', failed: 'FAILED  ' }[q.result]} ${q.tier}, ${q.what}: ${q.say}`); } });
  if (v.json) console.log(JSON.stringify(r, null, 1)); else console.log(`\n${r.pictures.length} pictures in ${out}. Look at every one: the numbers only say what is certainly wrong.`); process.exitCode = r.ok ? 0 : 1;
}
if (started(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(2); });
