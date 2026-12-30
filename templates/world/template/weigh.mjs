// How heavy is the heaviest picture of the game? Stands at places all along the way, turns round once at each, and counts whole frames: the picture, its shadows and the shade in corners together.
//   node template/dev.mjs --build && node template/weigh.mjs        [--every 40] metres between two places   [--turns 8]   [--tiers high,mid,low]   [--json]
// Also what is loaded before one can start, and what the scenery (kit) has in the heaviest picture. Ends with 1 when a limit is passed.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { isFile, started } from './lib.mjs';
import { goTo } from './pictures.mjs';
import { openStage, SCENERY, TIERS, WEIGH } from './stage.mjs';
import { LIMITS } from './try.mjs';

const home = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export async function weigh(folder, { tiers = TIERS, every = 40, turns = 8 } = {}) {
  const out = {}; const stage = await openStage(folder); const { b } = stage;
  try {
    for (const tier of tiers) {
      if (!(await stage.show(null, tier))) { out[tier] = { ok: false, why: stage.errors.join(' | ') || 'the game did not start' }; continue; } await stage.quiet();
      const long = await b.game("(()=>{const p=window.__t3d.world.manifest.route?.points;if(!p)return 0;const f=(q)=>q.length>2?[q[0],q[2]]:q;return p.slice(1).reduce((s,q,i)=>{const [a,c]=f(p[i]);const [d,e]=f(q);return s+Math.hypot(d-a,e-c)},0)})()"); const shots = await b.game('Object.keys(window.__t3d.SHOTS||{})');
      const spots = [...shots.map((name) => [name, `(()=>{const a=window.__t3d;a.setView({...a.SHOTS[${JSON.stringify(name)}]});return 1})()`])]; for (let m = 6; m < long - 6; m += every) for (let k = 0; k < turns; k++) spots.push([`${Math.round(m)} m, turned ${Math.round((k / turns) * 360)}°`, goTo(m, (k / turns) * Math.PI * 2, 0.06), k]);
      const most = { triangles: { triangles: -1 }, draws: { draws: -1 } }; let missing = 0; for (const [at, code, k] of spots) { await b.game(code); if (!k && !(await stage.ready())) missing++; await b.game('new Promise((f)=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>f(1)))))'); const w = await b.game(`${WEIGH}()`); for (const q of ['triangles', 'draws']) if (w[q] > most[q][q]) most[q] = { at, code, ...w }; }
      await b.game(most.triangles.code); await stage.ready(); await b.game('new Promise((f)=>setTimeout(()=>f(1),400))'); const whole = await b.game(`${WEIGH}()`); const without = await b.game(`${WEIGH}(${JSON.stringify(SCENERY)})`); const [t, d] = LIMITS[tier]; const first = tier === 'low' ? LIMITS.first[0] : Infinity;
      for (const q of Object.values(most)) delete q.code; out[tier] = { ok: most.triangles.triangles <= t && most.draws.draws <= d && stage.first <= first && !missing, frames: spots.length, limit: { triangles: t, draws: d }, triangles: most.triangles, draws: most.draws, scenery: { triangles: whole.triangles - without.triangles, draws: whole.draws - without.draws }, first: stage.first, ...(missing && { why: `the land did not come at ${missing} places` }) };
    }
    if (stage.errors.length) out.errors = stage.errors.slice(0, 5);
  } finally { await stage.close(); } return { ok: !out.errors && tiers.every((t) => out[t].ok), ...out };
}
async function main() {
  const { values: v, positionals: [path] } = parseArgs({ allowPositionals: true, options: { every: { type: 'string', default: '40' }, turns: { type: 'string', default: '8' }, tiers: { type: 'string' }, json: { type: 'boolean' } } }); const folder = path ? resolve(path) : join(home, 'dist'); if (!isFile(join(folder, 'index.html'))) throw new Error(`${folder} has no index.html. Build the game first: node template/dev.mjs --build`); const tiers = v.tiers?.split(',') ?? TIERS; const wrong = tiers.find((t) => !TIERS.includes(t)); if (wrong) throw new Error(`There is no quality ${wrong}. There are: ${TIERS.join(', ')}`); if (!(Number(v.every) >= 5) || !(Number(v.turns) >= 1)) throw new Error('--every: 5 metres or more; --turns: 1 or more');
  const r = await weigh(folder, { tiers, every: Number(v.every), turns: Number(v.turns) }); if (v.json) console.log(JSON.stringify(r, null, 1)); else { for (const t of tiers) { const q = r[t]; if (!q.triangles) { console.log(`FAILED   ${t}: ${q.why}`); continue; } console.log(`${q.ok ? 'good    ' : 'FAILED  '} ${t}: ${Math.round(q.triangles.triangles / 1000)} thousand triangles of ${q.limit.triangles / 1000} (${q.triangles.at}), ${q.draws.draws} draw calls of ${q.limit.draws} (${q.draws.at}); of the heaviest picture the scenery is ${Math.round(q.scenery.triangles / 1000)} thousand and ${q.scenery.draws}; ${(q.first / 1e6).toFixed(1)} MB before one can start${q.why ? `; ${q.why}` : ''}`); } if (r.errors) console.log(`FAILED   errors: ${r.errors.join(' | ')}`); } process.exitCode = r.ok ? 0 : 1;
}
if (started(import.meta.url)) main().catch((e) => { console.error(e.message); process.exit(2); });
