// Puts the blocks of a long way into the scene as they arrive and takes them out behind the player. Nothing of it is loaded by a game that has one piece of ground.
import * as THREE from 'three/webgpu';
import { Heightmap } from '../world.js';
import { beyondMesh } from './beyond.js';
import { BIG } from './cut.js';
import { blockAt, brake, createQueue, createWatch, waited, wanted } from './queue.js';
import { StripMap } from './strip.js';

const FRAME = 4;      // milliseconds of one frame that may go into setting up what has arrived

/** Where on the road to begin: the spot a saved game goes on from (prepare() gets it as `resume`), or `start`. The blocks there are fetched first. */
export const beginAt = (cut, resume, start = 0) => (resume && Number.isFinite(resume.x) && cut.index.near(resume.x, resume.z, Math.max(60, cut.reach))?.run) ?? start;

/** Before the world is built: the worker, the coarse sheet, the ground to walk on. url: folder of far.bin and the blocks; road: as for createGround; low: a weak device, for which a wide piste has a sheet of its own */
export async function openLong({ url, road, low = false, at = 0, max = 3, weigh = () => 0, budget = Infinity, quick = road.kind === 'piste' }) {
  const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); let id = 0; const open = new Map();
  worker.onmessage = ({ data }) => { const [ok, no] = open.get(data.id); open.delete(data.id); if (data.error) no(new Error(data.error)); else ok(data.out); };
  const ask = (m, move = []) => new Promise((ok, no) => { id += 1; open.set(id, [ok, no]); worker.postMessage({ id, ...m }, move); });
  const get = async (name) => { const r = await fetch(`${url}${name}.gz`); if (!r.ok) throw new Error(`${name}: ${r.status}`); const b = await r.arrayBuffer(); const m = new Uint8Array(b, 0, 2); if (m[0] !== 0x1f || m[1] !== 0x8b) return b;      // the server took the gzip off
    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); };
  const lighter = low && road.low; const [, buffer] = await Promise.all([ask({ what: 'road', road: lighter ? { ...road, ...lighter } : road }), get(lighter ? 'far-low.bin' : 'far.bin')]); const far = await ask({ what: 'far', buffer }, [buffer]);
  // the coarse heights as a plain grid, for the map and for where no block is
  const [x0, z0, x1, z1] = road.box; const nx = (x1 - x0) / BIG + 1; const ny = (z1 - z0) / BIG + 1; const grid = new Float32Array(nx * ny).fill(NaN); const p = far.position;
  for (let i = 0; i < p.length; i += 3) { const a = (p[i] - x0) / BIG; const b = (z1 - p[i + 2]) / BIG; if (Number.isInteger(a) && Number.isInteger(b)) grid[b * nx + a] = p[i + 1]; }
  const Q = 4; for (let b = 0; b < ny; b++) for (let a = 0; a < nx; a++) if (Number.isNaN(grid[b * nx + a])) { const [i, j] = [Math.min(nx - 1 - Q, Math.floor(a / Q) * Q), Math.min(ny - 1 - Q, Math.floor(b / Q) * Q)]; const [u, v] = [(a - i) / Q, (b - j) / Q]; const g = (c, d) => grid[d * nx + c]; grid[b * nx + a] = (g(i, j) * (1 - u) + g(i + Q, j) * u) * (1 - v) + (g(i, j + Q) * (1 - u) + g(i + Q, j + Q) * u) * v; }
  const coarse = new Heightmap({ nx, ny, cell: BIG, originX: x0, originZ: z1 }, grid, new Uint8Array(nx * ny)); const heightmap = new StripMap(coarse);
  return { ask, get, far, rim: road.beyond && beyondMesh(road.box, road.beyond, (x, z) => coarse.sample(x, z)), heightmap, at, max, weigh, budget, quick, close: road.back ? 260 : 120, worker, first: new Map() };
}

const geometryOf = (d) => { const g = new THREE.BufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['way', 1], ['wide', 1], ['run', 1]]) g.setAttribute(k, new THREE.BufferAttribute(d[k], n)); g.setIndex(new THREE.BufferAttribute(d.index, 1)); return g; };

/** cut: from cut(); material: the ground's; things(k, buffer) → a promise of { object, blocks: [[x, z, hw, hd, yaw]…], colliders, steps: [functions to spread over frames], dispose }; things.samples, if there is one: drawn until the game begins (things.js) */
export function createLong({ long, cut, scene, renderer, camera, colliders, material, player, thingsFile = (k) => `${k}-things.bin`, things }) {
  const { heightmap, far } = long; const sheet = new THREE.Mesh(geometryOf(far), material); sheet.name = 'ground-far'; sheet.receiveShadow = true; sheet.frustumCulled = false; scene.add(sheet);
  if (long.rim) { const g = new THREE.BufferGeometry(); const n = long.rim.position.length / 3; g.setAttribute('position', new THREE.BufferAttribute(long.rim.position, 3)); for (const [k, v] of [['way', 60], ['wide', 60], ['run', -99]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n).fill(v), 1)); g.setIndex(long.rim.index); g.computeVertexNormals(); const m = new THREE.Mesh(g, material); m.name = 'ground-beyond'; m.frustumCulled = false; scene.add(m); }
  const index = sheet.geometry.index; const whole = far.index.slice();
  const coarse = (k, on) => { const [from, count] = far.ranges[k]; if (on) index.array.set(whole.subarray(from, from + count), from); else index.array.fill(index.array[0], from, from + count); index.addUpdateRange(from, count); index.needsUpdate = true; };
  const { blocks } = cut; const { weigh, budget } = long; let list = []; const here = new Map(); const steps = []; const log = { slowest: 0, put: 0, dropped: 0, errors: [] };
  const watch = createWatch(); const unseen = () => watch.skip(); document.addEventListener('visibilitychange', unseen);
  const queue = createQueue({
    fetchPart: async (k, part) => { if (part === 'ground') { const had = long.first.get(k); if (had) { long.first.delete(k); return had; } const b = await long.get(`${k}.bin`); return long.ask({ what: 'block', k, buffer: b }, [b]); } const b = await long.get(thingsFile(k)); return things(k, b); },
    onPart: (k, part, data) => {
      if (part === 'ground') steps.push({ k, run() {
        const m = new THREE.Mesh(geometryOf(data), material); m.name = `ground-${k}`; m.receiveShadow = true; m.geometry.computeBoundingSphere(); here.set(k, { mesh: m, things: null }); heightmap.add(k, blocks[k].squares, data.high, data.walk); const back = shown(m); scene.add(m); drawnTwice().then(back); coarse(k, false); log.put += 1; watch.begin(k, 'put');
      } });
      else { let cells = null; if (data.blocks?.length) steps.push({ k, run() { cells = heightmap.boxes(data.blocks); } }); for (const f of data.steps || []) steps.push({ k, run: f, slow: true }); steps.push({ k, run() { const h = here.get(k); if (!h) { data.dispose?.(); return; } h.things = data; data.shown?.(true); const kids = [...data.object.children]; data.object.clear(); scene.add(data.object); for (const c of kids) steps.push({ k, slow: true, run: async () => { const back = shown(c); if (!here.has(k)) return; data.object.add(c); await drawnTwice(); back(); } }); if (cells) heightmap.addBoxes(k, cells); if (data.colliders) colliders.push(...data.colliders); } }); }
    },
    onError: (k, part, e, wait) => { log.errors.push([k, part, String(e.message || e), wait]); },
  });
  // drawn once wherever it is: a thing that first comes into the picture (or into the shadows) later would be compiled then, and that frame would stand still
  // (not renderer.compileAsync: it makes the programs for another target than the one the picture is drawn into, so they are of no use. The kinds themselves are ready: things.samples)
  const shown = (o) => { const was = []; o.traverse((q) => { if (q.isMesh) { was.push([q, q.frustumCulled]); q.frustumCulled = false; } }); return () => { for (const [q, v] of was) q.frustumCulled = v; }; };
  // two pictures really drawn: behind the loading picture and in a hidden window the browser's frames go by without one. update() below comes once with each
  const drawnTwice = async () => { const from = turn; const until = performance.now() + 8000; while (turn < from + 3 && performance.now() < until) await new Promise((ok) => setTimeout(ok, 16)); };
  const drop = (k) => {
    const h = here.get(k); here.delete(k); queue.forget(k); for (let i = steps.length - 1; i >= 0; i--) if (steps[i].k === k) steps.splice(i, 1); coarse(k, true); heightmap.drop(k); scene.remove(h.mesh); h.mesh.geometry.dispose(); log.dropped += 1; watch.begin(k, 'drop');
    if (h.things) { scene.remove(h.things.object); for (const c of h.things.colliders || []) { const i = colliders.indexOf(c); if (i >= 0) colliders.splice(i, 1); } h.things.dispose?.(); }
  };
  const toSquare = (k, x, z) => { let d = Infinity; for (const [i, j] of blocks[k].squares) d = Math.min(d, Math.hypot(Math.max(i * BIG - x, 0, x - (i + 1) * BIG), Math.max(j * BIG - z, 0, z - (j + 1) * BIG))); return d; };
  let run = long.at; let was = null; let speed = 0; let turn = 0; let quiet = 0; let running = false; const view = new THREE.Frustum(); const pv = new THREE.Matrix4();
  const heavy = () => { let all = 0; for (const k of here.keys()) all += weigh(k); return all > budget; };
  const look = () => {
    const { x, z } = player.position; const n = cut.index.near(x, z); if (n) run = n.run; const t = performance.now(); if (was) { const v = Math.hypot(x - was.x, z - was.z) / Math.max(0.05, (t - was.t) / 1000); if (v > 60) speed = 0; else speed += (v - speed) * 0.3; } was = { x, z, t };
    list = wanted(blocks, { run, speed, slow: queue.slow, max: long.max, close: long.close, weigh, budget, seen: (k) => toSquare(k, x, z) }); queue.want(list); if (api.share() < 1) queue.hurry();
    view.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const [k, h] of here) if (!list.includes(k) && (here.size > long.max || heavy() || (toSquare(k, x, z) > 250 && !view.intersectsObject(h.mesh)))) { drop(k); break; }
  };
  const work = async () => { if (running || !steps.length) return; running = true; const t = performance.now(); try { while (steps.length && performance.now() - t < FRAME) { const s = steps.shift(); const t0 = performance.now(); const done = s.run(); log.slowest = Math.max(log.slowest, performance.now() - t0); await done; if (s.slow) break; } } catch (e) { log.errors.push(['step', String(e.message || e)]); } finally { running = false; } };
  const api = {
    /** every frame, from the trail's update(dt, { state }). say(): tells the player why it slows down */
    update(dt = 0, { state } = {}, say = () => {}) {
      turn += 1; if (state?.started && things.samples?.visible) things.samples.visible = false; watch.frame(performance.now(), (k) => here.has(k) && !here.get(k).things || steps.some((q) => q.k === k)); const s = api.share(); if (state?.started && !state.done && !state.paused && !state.cine) { state.t0 += waited({ dt, share: s, speed, ahead: api.ahead() }); quiet -= dt; if (s < 0.75 && (speed > 0.8 || s < 0.05) && here.size && quiet <= 0) { quiet = 9; say(); } }
      const p = player.position; if (turn % 10 === 1 || (was && Math.hypot(p.x - was.x, p.z - was.z) > 40)) look(); work(); },      // put down somewhere else: at once, not in ten frames
    /** 0 to 1, for a vehicle's `share` in place.js: it slows down before the road that is not here yet, and never leaves the ground */
    share() { const m = api.ahead(); return brake(long.quick ? m * Math.min(1, 9 / Math.max(9, speed)) : m, run + m >= cut.index.length - 1); },      // on a piste and in a car one is faster: it begins to slow down earlier
    /** metres of road ahead whose ground is here */
    ahead() { let m = 0; const at = blockAt(blocks, run); for (let k = at; k < blocks.length && here.has(k); k++) m = blocks[k].to - run; return m; },
    ready: () => queue.idle && list.every((k) => here.get(k)?.things) && !steps.length && !running, here,
    /** What there is and what is on its way: [{ block, from, to, state: 'here' | 'coming' | 'failed', why }] of the blocks wanted now, then those kept from before */
    blocks: () => [...new Set([...list, ...here.keys()])].map((k) => ({ block: k, from: blocks[k].from, to: blocks[k].to, state: here.get(k)?.things ? 'here' : queue.state(k) === 'failed' ? 'failed' : 'coming', ...(queue.state(k) === 'failed' && { why: queue.why(k) }) })),
    /** Waits until everything wanted here stands, trees, pictures and all, or `seconds` are over: { state: 'here' | 'coming' | 'failed', blocks } */
    async arrived(seconds = 20) { look(); const until = performance.now() + seconds * 1000; while (!api.ready() && performance.now() < until) await new Promise((ok) => setTimeout(ok, 50)); const all = api.blocks().filter((b) => list.includes(b.block)); return { state: api.ready() ? 'here' : all.some((b) => b.state === 'failed') ? 'failed' : 'coming', blocks: all }; },
    /** Every change of blocks so far and the slowest frame while it went on, in milliseconds: [{ block, what: 'put' | 'drop', ms, done }]. done false: still going on */
    changes: () => watch.changes(),
    memory: () => ({ blocks: [...here.keys()], geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }), log, queue, get run() { return run; }, get speed() { return speed; },
  };
  scene.userData.long = api; return api;      // for checks: window.__t3d.scene.userData.long
}
