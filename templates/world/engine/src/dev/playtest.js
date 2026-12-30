// Plays the real game without a person, frame by frame, in a dev-server page (?place=<your place>&capture):
//   const T = await import('/src/dev/playtest.js'); await T.play(); await T.shot('name')
// It steers with the W key and the camera, presses E, sits and takes pictures like a player; no step is skipped or set by hand.
const api = window.__t3d; const { player, game, world, renderer, scene, camera } = api; const hm = world.heightmap; const V = (p) => ({ x: p[0], y: p[1], z: p[2] });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
renderer.setAnimationLoop(null);
export function frame(dt = 1 / 60) {
  hm.track(player.position); player.update(dt); const t = world.sun.target.position; const p = player.position;
  if (Math.abs(p.x - t.x) > 16 || Math.abs(p.z - t.z) > 16 || Math.abs(p.y - t.y) > 8) { t.set(Math.round(p.x / 16) * 16, Math.round(p.y / 8) * 8, Math.round(p.z / 16) * 16); world.sun.position.copy(t).addScaledVector(world.sunDir, 260); world.sun.target.updateMatrixWorld(); }
  game.update(dt); api.holdEye?.(); world.realSky?.update(); world.contacts.update(); world.slim.update();
}
// a saved game that was played to its end opens with the ending: the camera belongs to it then, and whatever is measured is wrong
export const ending = () => Boolean(game.state.done || game.state.cine);
if (ending()) console.warn('playtest: the ending or another set scene is being shown, so the camera is not the player\'s and measurements are wrong. Open the page without a saved game (a private window), or play on until it is over.');
const route = world.manifest.route.points; let clock = 0; const run = (n) => { for (let i = 0; i < n; i++) { frame(); clock += 1 / 60; } };
export const step = run;
const key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true })); };
// put the camera behind the player so that `q` is in the middle of the picture
export function aim(q, dist = 4.8) { const v = V(q); player.camDist = dist; for (let i = 0; i < 6; i++) { const ox = player.position.x; const oy = player.position.y + 1.43; const oz = player.position.z; player.camYaw = Math.atan2(-(v.x - ox), -(v.z - oz)); player.camPitch = Math.max(-.35, Math.min(1.2, -Math.atan2(v.y - oy, Math.hypot(v.x - ox, v.z - oz)))); player.lastLook = performance.now(); frame(); } run(40); }
// the way round a corner: shortest path over walkable cells, for the last metres to a spot off the route
function around(goal) {
  const C = .25; const r = .33; const x0 = player.position.x; const z0 = player.position.z; const fits = (x, z) => hm.walkable(x, z) && hm.walkable(x + r, z) && hm.walkable(x - r, z) && hm.walkable(x, z + r) && hm.walkable(x, z - r);
  const k = (i, j) => `${i},${j}`; const from = new Map([[k(0, 0), null]]); const q = [[0, 0]]; let end = null;
  for (let n = 0; n < q.length && n < 40000; n++) { const [i, j] = q[n]; if (Math.hypot(x0 + i * C - goal[0], z0 + j * C - goal[2]) < .4) { end = [i, j]; break; } for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const m = k(i + a, j + b); if (from.has(m) || !fits(x0 + (i + a) * C, z0 + (j + b) * C)) continue; from.set(m, [i, j]); q.push([i + a, j + b]); } }
  if (!end) return null; const path = []; for (let p = end; p; p = from.get(k(...p))) path.push([x0 + p[0] * C, 0, z0 + p[1] * C]); return path.reverse().filter((_, i) => i % 2 === 0);
}
export async function walkTo(goal, { limit = 400, runs = true, until = null } = {}) {
  let ip = 0; const nearest = () => { let b = 1e9; let k = 0; route.forEach((q, i) => { const d = Math.hypot(q[0] - player.position.x, q[2] - player.position.z) + Math.abs(q[1] - player.position.y) * .7; if (d < b) { b = d; k = i; } }); return k; };
  let ig = 0; { let b = 1e9; route.forEach((q, i) => { const d = Math.hypot(q[0] - goal[0], q[2] - goal[2]) + Math.abs(q[1] - goal[1]) * .7; if (d < b) { b = d; ig = i; } }); }
  let detour = null; ip = nearest(); if (ip < ig) ip++; player.runToggle = runs; let t = 0; let stuck = 0; const keys = player.keys;
  while (t < limit) {
    if (until && until()) break;
    const direct = Math.hypot(goal[0] - player.position.x, goal[2] - player.position.z); const last = ip >= ig; while (last && detour && detour.length > 1 && Math.hypot(detour[0][0] - player.position.x, detour[0][2] - player.position.z) < .3) detour.shift(); const q = last ? (detour ? detour[0] : goal) : route[ip]; const dx = q[0] - player.position.x; const dz = q[2] - player.position.z; const d = Math.hypot(dx, dz);
    if (last && (direct < .5 || (detour && detour.length === 1 && Math.hypot(detour[0][0] - player.position.x, detour[0][2] - player.position.z) < .35))) break; if (last && !detour) { detour = around(goal) || [goal]; } if (!last && d < .35) { ip++; stuck = 0; continue; }
    keys.add('KeyW'); player.camYaw = Math.atan2(-dx, -dz); player.lastLook = performance.now(); frame(); t += 1 / 60; clock += 1 / 60; stuck += player.locked ? 0 : 1 / 60; if (stuck > 14) { keys.delete('KeyW'); return { stuck: true, at: player.position.toArray(), point: ip, goal: ig }; }
    if (Math.round(t * 60) % 900 === 0) await sleep(0);
  }
  keys.delete('KeyW'); run(20); return { t };
}
const waitFree = async () => { for (let i = 0; i < 60 * 40 && (game.state.cine || game.people.talking()); i++) { if (game.people.talking()) { game.people.next(); } run(1); } };
// one picture with every pass drawn again (the passes run once per frame number, which only the browser's own loop advances)
export function draw() { renderer._nodes.nodeFrame.update(); api.pipelineRender(); }
// what a picture costs: triangles and draw calls of all passes together, and the time of `n` pictures with the GPU's part
export async function cost(n = 40) {
  renderer.info.autoReset = false; renderer.info.reset(); draw(); const { triangles, drawCalls } = renderer.info.render; renderer.info.autoReset = true; await renderer.backend.device?.queue.onSubmittedWorkDone();
  const t = performance.now(); for (let i = 0; i < n; i++) draw(); await renderer.backend.device?.queue.onSubmittedWorkDone(); return { tris: triangles, draws: drawCalls, ms: +((performance.now() - t) / n).toFixed(1) };
}
// who takes the draw calls at the present view: meshes the camera sees and meshes that throw shadows, by material and kind
export function census() {
  const F = new (camera.matrixWorldInverse.constructor)(); F.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); const by = {}; const tally = (k, w) => { by[k] ||= [0, 0]; by[k][w]++; };
  scene.traverseVisible((o) => { if (!o.isMesh && !o.isSprite) return; const k = o.name || `${o.isInstancedMesh ? 'inst ' : ''}${Object.entries(world.mats).find(([, m]) => m === o.material)?.[0] || o.material.type}`; tally(k.replace(/-?\d.*/, ''), 0); if (o.castShadow) tally(k.replace(/-?\d.*/, ''), 1); }); return by;
}
export async function shot(name, { hud = true, w = 1280, h = 720 } = {}) {
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); game.update(0); api.holdEye?.(); await renderer.compileAsync(scene, camera).catch(() => {});
  let blob; for (let i = 0; i < 3; i++) { draw(); await sleep(50); } const info = await cost(1);
  blob = await new Promise((r) => { draw(); document.getElementById('view').toBlob(r, 'image/png'); }); await fetch(`/__capture/${name}.png`, { method: 'POST', body: blob }); return [name, info.tris, info.draws, info.ms];
}
// one pass through the whole chain, from the current step on; stops at `upTo`
export const go = (o) => { window.R = null; play(o).then((r) => { window.R = r; }, (e) => { window.R = { err: String(e.stack) }; }); };
// aims: { step id: point the camera looks at }, for steps that take a picture or wait for a look; stands: { step id: where the player stands for it }
export async function play({ upTo = null, pictures = true, log = [], aims = {}, stands = {} } = {}) {
  if (game.state.intro) game.endIntro(); if (!game.state.started) game.begin(); clock = 0; const chain = game.chain; const DL = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (!this.download) DL.call(this); };
  let guard = 0;
  while (game.state.index < chain.length && !game.state.done && guard++ < 60) {
    const o = chain[game.state.index]; if (o.id === upTo) break; const before = [game.state.index, o.step]; const t0 = clock; document.getElementById('fullmap').hidden || key('KeyM');
    await waitFree(); if (!document.getElementById('fullmap').hidden) key('KeyM');
    const moved = () => game.state.index !== before[0] || (o.steps && o.step !== before[1]);
    const flat = (q, r) => { let b = [1e9, q]; for (let a = 0; a < 6.28; a += .5) for (let d = 0; d < r; d += .5) { const x = q[0] + Math.cos(a) * d; const z = q[2] + Math.sin(a) * d; if (!hm.walkable(x, z)) continue; const s = Math.hypot(hm.sample(x + .45, z) - hm.sample(x - .45, z), hm.sample(x, z + .45) - hm.sample(x, z - .45)); if (s < b[0]) b = [s, [x, q[1], z]]; } return b[1]; };
    const stand = stands[o.id] || (o.when ? flat(o.position, (o.radius || 3) * .8) : o.position) || [player.position.x, player.position.y, player.position.z];
    const r = await walkTo(stand, { until: () => moved() || (!stands[o.id] && o.position && (o.press || o.shot || o.when) && Math.hypot(o.position[0] - player.position.x, o.position[2] - player.position.z) < (o.radius || 3) * (o.when ? .08 : .75)) }); if (r.stuck) { log.push([o.id, 'STUCK', r]); break; }
    if (o.press) { run(3); key('KeyE'); run(5); }
    else if (o.shot) { if (aims[o.id]) aim(aims[o.id]); if (pictures) await shot(`task-${o.id}`); game.setPhoto(true); await game.shoot(); for (let i = 0; i < 100 && !moved(); i++) { await sleep(60); run(2); } }
    else if (o.when) { if (player.stance !== 'sit') key('KeyX'); run(150); if (aims[o.id]) { aim(aims[o.id]); run(30); } }
    await waitFree(); if (o.finale) { for (let i = 0; i < 60 * 24 && !game.state.done; i++) run(1); }
    log.push([o.id + (o.steps ? `:${before[1]}` : ''), moved() ? 'ok' : 'NOT DONE', Math.round(clock - t0), player.position.toArray().map((v) => +v.toFixed(1)).join(' ')]); if (!moved()) break; player.stance = 'stand';
  }
  return { log, clock: Math.round(clock), done: game.state.done, index: game.state.index };
}
// stand at a point of the world, feet on the ground
export const put = (q) => { player.position.set(...q); player.position.y = hm.settle(q[0], q[2], q[1]); player.speed = 0; run(30); };
