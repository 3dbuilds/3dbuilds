import "./errors.js";
import * as THREE from 'three/webgpu';
import { pass, uniform, renderGroup, fog, densityFogFactor, screenUV, smoothstep, mix, float, vec3, mrt, normalView, normalViewGeometry, context, positionView } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { loadWorld } from './world.js';
import { warm } from './warm.js';
import { crewFor, helpers, remember } from './helpers.js';
import { KEYS } from './brand.js';
import { addressOf, comeBack, keepRide, lostBefore, takeRide } from './comeback.js';
import { begin, tierFor } from './drawn-with.js';
import { inBackground, patience, stuck } from './making.js';
import { onlyShapes } from './shapes.js';
import { once } from './once.js';
import { plainShadows } from './shadows.js';
import { finest, sharpness } from './sharpness.js';
import { savedSpot } from './save.js';
import { Player } from './player.js';
import { trailDust } from './character.js';
import { createCircling } from './fauna.js';
import { t, applyStaticText, usePlaceText } from './i18n/index.js';
import { pickLandmark } from './places/index.js';
import { createGame } from './game.js';
import { initConsent } from './consent.js';
import { createMusic } from './music.js';
import { createProgress } from './progress.js';

const params = new URLSearchParams(location.search);
const landmark = pickLandmark(params);
const { default: place } = await landmark.load().catch((err) => {
  document.getElementById('loading-text').textContent = t('loading.failed', { message: err.message });
  throw err;
});
const music = createMusic(place.music);          // from the loading picture on
await usePlaceText(place.text);
if (import.meta.env.DEV) window.t3dPatch?.(place);      // tests may change the landmark's data before the game is built
// dev server only: ?bike puts the plain bicycle into any landmark, ?bike=sledge with something in tow
if (import.meta.env.DEV && params.has('bike')) {
  const { devBike, devSledge } = await import('./dev/bike-model.js'); const sledge = params.get('bike') === 'sledge';
  place.vehicles = [{ id: 'bike', kind: 'bike', model: devBike(), anywhere: true, tracks: { color: '#5a2c1c', strength: 0.5, lines: [{ x: 0, width: 0.12 }, ...(sledge ? [{ x: -0.2, width: 0.05 }, { x: 0.2, width: 0.05 }] : [])] }, ...(sledge ? { tow: { model: devSledge(), bar: 1.95 } } : {}) }];
}
// dev server only: ?car puts a plain car on the landmark's walking route
if (import.meta.env.DEV && params.has('car')) { const { devCar, devRoad } = await import('./dev/car-model.js'); const r = typeof place.route === 'function' ? null : place.route; place.vehicles = [{ id: 'car', kind: 'car', model: devCar(), road: r ? devRoad(r) : null, feel: { paved: 0, leaves: true } }]; }
// dev server only: ?ride=sledge or ?ride=cart, the two small rides of dev/own-rides.js
if (import.meta.env.DEV && params.has('ride')) (await import('./dev/own-rides.js')).putRide(place, params.get('ride'));
// what a car needs, only where there is one: how it drives and what the picture does at speed (car.js)
const cars = (place.vehicles || []).filter((v) => v.kind === 'car'); const driving = cars.length ? import('./car.js') : null;
applyStaticText();
initConsent(document.getElementById('consent'));
const isTouch = matchMedia('(pointer: coarse)').matches;
document.body.classList.toggle('touch', isTouch);
// Automatic quality: phones start on low, tablets and weaker or WebGL2-only computers on mid, the rest on high.
// The frame loop also lowers the render resolution when the frame rate stays low.
const weak = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4;
// what this computer really draws with is only known once three.js has started (drawn-with.js)
const canvas = document.getElementById('view');
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: params.has('webgl') });
const { gpu, failed } = await begin(renderer);
const given = { low: params.has('low'), touch: isTouch, small: Math.min(innerWidth, innerHeight) < 820, weak, gpu }; const low = tierFor(given) === 'low';
const look = (params.get('look') || 'R').toUpperCase() === 'S' ? 'S' : 'R';   // R realistic (default), S stylized fallback
// graphics tiers: high (desktop), mid (recent phones, ?tier=mid), low (older phones, ?low or ?tier=low)
const tier = tierFor({ ...given, asked: params.get('tier') });
const dotsPer = () => Number(params.get('dpr')) || (params.has('shot') ? finest(tier, devicePixelRatio) : sharpness(tier, innerWidth, innerHeight, devicePixelRatio));      // the fixed views of the reviews are as sharp as can be
const quality = {
  low: tier === 'low',
  tier,
  look,
  pixelRatio: dotsPer(),
  shadowSize: { high: 4096, mid: 2048, low: 1024 }[tier] || 4096,
  lod: tier !== 'high',      // mid and low load the simplified *.lod.glb models
  bloom: !params.has('nobloom'),
  ao: params.has('noao') ? false : (params.has('ao') || (look === 'R' && tier === 'high')),
};

// Camera presets for the acceptance shots (art bible §12.1). position is the character's feet.
const SHOTS = { ...place.shots };

const $ = (id) => document.getElementById(id);
const loadingText = $('loading-text');
const barFill = $('bar-fill');

async function start() {
  const mood = place.look[look];
  if (failed) throw failed;
  // the graphics may be lost at any moment, while the game loads too (comeback.js). Not for the fixed views of the reviews
  let playing = null; let room = () => null; let gone = false;
  if (!params.has('shot')) comeBack(renderer, { key: KEYS.lost, busy: () => Boolean(playing?.passportOpen()), reload: () => { gone = true; if (playing) { const p = playing.player.position; const id = !room() && !playing.rides.saved() && playing.rides.riding(); keepRide(KEYS.lost, id ? { id, x: p.x, z: p.z, yaw: playing.player.heading } : null); } const to = addressOf(location.href, room()); if (to === location.href) location.reload(); else location.replace(to); },
    ask: (reload) => { gone = true; if (playing) { playing.setPause(true); frame(); } renderer.setAnimationLoop(null); notice(t('graphics.lost'), reload); } });      // nobody walks on unseen, and a motor falls silent
  const notes = params.has('nohelpers') ? null : remember(renderer.backend.device);
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (!params.has('wholeshadows')) plainShadows(renderer);
  renderer.toneMapping = look === 'R' ? THREE.ACESFilmicToneMapping : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = look === 'R' ? Number(params.get('exp') || mood.exposure) : mood.exposure;
  const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';

  const scene = new THREE.Scene();
  // both can change while playing (weather, a morning mist): game.setFog
  const air = { color: uniform(new THREE.Color(mood.fog.color)).setGroup(renderGroup), density: uniform(mood.fog.density).setGroup(renderGroup) };
  scene.fogNode = fog(air.color, densityFogFactor(air.density));
  const camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, 0.15, place.far ?? 12000);      // place.far: metres one sees; what is further away is not drawn

  // how full the bar is, never less than before; the percent in the words is what the bar shows
  let filled = 0; const fill = (f) => { filled = Math.max(filled, f); barFill.style.transform = `scaleX(${filled})`; return { percent: Math.round(filled * 100) }; };
  const progress = createProgress(landmark.key, tier, (f) => {
    // files are the first 85% of the bar; the last stretch (building the scene on the GPU) shows a moving shimmer
    const now = fill(f * 0.85); loadingText.textContent = f >= 0.99 ? t('loading.finishing') : t('loading.progress', now);
    if (f >= 0.99) document.getElementById('loading').classList.add('finishing');
  });
  if (import.meta.env.DEV) window.t3dProgress = progress;          // what the landmark weighed: progress.js, MB
  const world = await loadWorld(scene, renderer, quality, place, progress.tick, ['start', 'shot', 'at'].some((k) => params.has(k)) ? null : savedSpot(place.id, place.land));
  const { manifest, heightmap } = world;

  trailDust.color = place.dust.clothes;
  const player = new Player({
    source: world.characterSource, heightmap, colliders: world.colliders, camera, dom: canvas, spawn: (manifest.spawns || {})[params.get("start")] || manifest.spawn, real: look === 'R', firm: !quality.ao,
  });
  player.rig.stance = place.stance;       // how the traveler stands, see character.js
  scene.add(player.root);

  // ---- birds circling high up (dynamic life)
  const circling = place.fauna.circling ? createCircling(scene, place.fauna.circling(manifest)) : null;

  // ---- post: soft bloom on the brightest light, gentle vignette, warm grade
  const pipeline = new THREE.RenderPipeline(renderer);
  const scenePass = pass(scene, camera);
  if (quality.ao) {
    // ambient occlusion grounds rocks, plants and the character; it only darkens ambient light
    const prePass = pass(scene, camera, { samples: 0 });
    // manifest.ao: 'shape' takes the shape's own normals instead of the material's relief: for a ground whose relief is worked out for every
    // dot (snow) the pass would cost as much as the picture itself, and at half size the fine relief is hardly seen in it
    prePass.setMRT(mrt({ output: manifest.ao === 'shape' ? normalViewGeometry : normalView }));
    // see-through things (marks on walls, soft shadows, mist) are no solid shapes: with them in, black patches appear around them
    prePass.transparent = false;
    if (!params.has('wholeshapes')) onlyShapes(prePass, renderer);
    quality.prePass = prePass;      // for the tests: its normals and distances
    const aoPass = once(ao(prePass.getTextureNode('depth'), prePass.getTextureNode(), camera));      // once.js
    aoPass.resolutionScale = 0.5;
    aoPass.radius.value = 1.4;
    aoPass.thickness.value = 1.5;
    aoPass.scale.value = 1.25;
    aoPass.samples.value = 16;
    // a small blur stands in for a denoiser: AO is low-frequency, so the half-res blur costs little detail
    // read at the place on the SCREEN: without screenUV every surface reads it by its own texture coordinates, and dark bands
    // that belong somewhere else lie across walls and ground and move with the camera
    const read = once(gaussianBlur(aoPass.getTextureNode(), 1.5, 3)).getTextureNode().sample(screenUV).r;
    // never below a half: light thrown back by the surfaces around reaches into every corner. Light shades stay as they are
    const soft = read.mul(read).mul(0.75).add(0.25).sqrt();
    // the character is only a few metres away: at that scale the half-res AO paints blotches on its face and shirt,
    // so AO fades in from 5 m and is full from 10 m (rocks, plants and the trail beyond keep it)
    const dist = positionView.z.negate();                 // the lit surface's own distance, no extra depth read
    // (people only: the ground, rocks and walls right in front of the camera have it from the first metre)
    const onFigures = mix(float(1), soft, smoothstep(5.0, 10.0, dist));
    scenePass.contextNode = context(null, { getAO: (given, { material }) => {
      if (material.transparent) return given;
      const shade = material.userData.figure ? onFigures : soft; return given !== null ? given.mul(shade) : shade;
    } });
  }
  for (const v of place.vehicles || []) v.tier = tier;
  let out = scenePass.getTextureNode(); const lit = out;
  if (driving) { const { createCar, rush } = await driving; for (const v of cars) v.create ??= createCar; out = rush(lit, scenePass.getViewZNode(), { high: 12, mid: 9 }[tier] || 5); }
  if (quality.bloom) out = out.add(bloom(lit, (low && mood.bloomLow) || mood.bloom, 0.6, 1.0));
  const d = screenUV.sub(0.5).length();
  out = out.mul(mix(vec3(1.0), vec3(...mood.vignette), smoothstep(0.42, 0.86, d)));
  pipeline.outputNode = out;

  let fewer = 1;       // what a slow computer has given up already (frame())
  addEventListener('resize', () => {
    { const k = dotsPer() * fewer; if (Math.abs(k - quality.pixelRatio) > 0.01) renderer.setPixelRatio(quality.pixelRatio = k); }
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---- HUD and game flow
  const stats = $('stats');
  const dev = params.has('stats') || params.has('dev');
  if (params.has('stats')) stats.classList.add('show');
  if (dev) addEventListener('keydown', (e) => { if (e.code === 'Backquote') stats.classList.toggle('show'); });
  // a picture to keep is drawn as sharp as this level gets, read at once, and the window goes back before anything of it is seen
  quality.sharply = (read) => {
    const k = quality.pixelRatio; const best = Number(params.get('dpr')) || finest(tier, devicePixelRatio); const size = (r) => { renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight, false); renderer._nodes.nodeFrame.update(); };
    if (best <= k) { pipeline.render(); return read(); }
    try { size(best); pipeline.render(); return read(); } finally { size(k); pipeline.render(); }
  };
  const game = createGame({ sharply: quality.sharply, place, music, renderer, pipeline, canvas, scene, player, world, params, isTouch, low, skipStart: params.has('shot') || params.has('autoplay') });
  game.setFog = (c, density, share) => {
    if (world.realSky) { world.realSky.setMist(c, density, share); return; }
    air.color.value.set(c); air.density.value = density; };

  // a fixed view may say exactly where the eye stands: eye: { h: metres above the ground, bearing: degrees from north, pitchUp: degrees,
  // fov }. The traveler is left out then. ride: { id, at, side, eye } seats the traveler on a vehicle, standing still (ride.js `seat`). scene: one of the landmark's scenes (another hour of the day)
  let eyeView = null; let fov0 = 0;
  const holdEye = () => {
    if (!eyeView) return;
    const { eye } = eyeView; const y = heightmap.sample(eyeView.x, eyeView.z) + eye.h; const b = eye.bearing * Math.PI / 180; const p = (eye.pitchUp || 0) * Math.PI / 180;
    player.root.visible = false; player.blob.visible = false;
    camera.position.set(eyeView.x, y, eyeView.z); camera.lookAt(eyeView.x + Math.sin(b) * Math.cos(p), y + Math.sin(p), eyeView.z - Math.cos(b) * Math.cos(p));
    if (eye.fov && camera.fov !== eye.fov) { fov0 ||= camera.fov; camera.fov = eye.fov; camera.updateProjectionMatrix(); }
  };
  // place.camera: { up, tilt }: the camera behind the player stands higher and looks up again (before a tall building, on a steep way down)
  if (place.camera) player.lift = { up: place.camera.up, tilt: place.camera.tilt };
  const setView = (v) => {
    if (eyeView && !v.eye) player.root.visible = player.blob.visible = true;
    if (fov0) { camera.fov = fov0; fov0 = 0; camera.updateProjectionMatrix(); }
    eyeView = v.eye ? v : null; if (v.scene) game.act.scene(v.scene);
    game.rides.seat(null); game.state.view = true;
    player.position.set(v.x, heightmap.settle(v.x, v.z, v.y), v.z);
    player.heading = v.heading; player.camYaw = v.camYaw; player.camPitch = v.camPitch; player.camDist = v.camDist;
    player.speed = 0; player.idleTime = 0;
    if (v.ride) { game.rides.seat(v.ride, v.heading); player.camYaw = v.camYaw; player.camPitch = v.camPitch; player.camDist = v.camDist; if (!v.ride.eye) player.setEye(false); }
    player.update(0.016, true);
  };
  Object.assign(SHOTS, manifest.shots || {});
  // a race with friends, only in a game that brings it (race/index.js)
  const racing = place.race?.rooms && params.has('room') ? (await place.race.rooms.load()).createRacing({ place, scene, player, world, camera, game, tier, params, dev: import.meta.env.DEV }) : null;
  if (world.realSky) setTimeout(() => world.realSky.later(), 4000);      // the pictures for later in the day
  const shot = params.get('shot');
  if (shot && SHOTS[shot]) { setView(SHOTS[shot]); document.body.classList.add('shot'); }

  // ---- loop and frame statistics
  const frameTimes = [];
  let covered = true;      // the loading picture is still up: time stands still
  let last = performance.now(); let statTimer = 0; let elapsed = 0; let adaptTimer = 0; let adaptSum = 0; let adaptN = 0; let slowWindows = 0;
  const frame = () => {
    const now = performance.now();
    const ms = now - last; last = now;
    frameTimes.push(ms); if (frameTimes.length > 600) frameTimes.shift();
    const dt = covered ? 0.0001 : Math.min(ms / 1000, 0.05);
    elapsed += dt;
    heightmap.track(player.position);
    player.update(dt);
    // the shadow box follows the walker along the long approach (moved in 16 m steps so shadows do not shimmer)
    {
      const t = world.sun.target.position; const p = game.state.intro?.focus || player.position;
      const sh = manifest.shadow || {}; const reach = sh.step ?? 48;      // a small shadow box moves sooner; and climbs with the walker, or on the way down a mountain the shadows would end in a straight line. follow: false keeps its height
      if (Math.abs(p.x - t.x) > reach || Math.abs(p.z - t.z) > reach || (sh.follow !== false && Math.abs(p.y - t.y) > 8)) {
        t.set(Math.round(p.x / 16) * 16, sh.follow !== false ? Math.round(p.y / 8) * 8 : t.y, Math.round(p.z / 16) * 16);
        world.sun.position.copy(t).addScaledVector(world.sunDir, 260);
        world.sun.target.updateMatrixWorld();
      }
    }

    if (world.clouds) for (const c of world.clouds.children) c.position.x += c.userData.drift * dt;
    if (circling) circling.update(elapsed);

    game.update(dt); racing?.update(dt); holdEye();
    if (world.realSky) { world.realSky.update(); world.realSky.mesh?.position.copy(camera.position); }      // the dome goes with the eye: on a road of some kilometres its far side would fall behind what the camera draws
    world.contacts.update(); world.slim.update();
    // adaptive resolution: two slow 2-second windows in a row (under 27 fps, hitches ignored) and we render fewer pixels
    if (ms < 250 && !covered) { adaptSum += ms; adaptN += 1; }
    adaptTimer += ms;
    if (adaptTimer > 2000) {
      // only while the fly-in plays or in the first 20 s on foot: a later switch shows as a brightness flicker
      const early = game.state.intro || (game.state.started && performance.now() - game.state.t0 < 20000);
      const slow = adaptN >= 20 && adaptSum / adaptN > 37 && early && document.visibilityState === 'visible';
      slowWindows = slow ? slowWindows + 1 : 0;
      adaptTimer = 0; adaptSum = 0; adaptN = 0;
      if (slowWindows >= 2 && quality.pixelRatio > 0.75 && !params.has('dpr') && !params.has('shot')) {
        slowWindows = 0;
        const was = quality.pixelRatio; quality.pixelRatio = Math.max(0.75, was * 0.85); fewer *= quality.pixelRatio / was;
        renderer.setPixelRatio(quality.pixelRatio);
        renderer.setSize(innerWidth, innerHeight, false);
      }
    }

    pipeline.render();

    statTimer += ms;
    if (statTimer > 500 && stats.classList.contains('show')) {
      statTimer = 0;
      const r = api.frameReport(120);
      const info = renderer.info.render;
      stats.textContent = `${backend}  ${r.fps.toFixed(0)} fps  ${r.avgMs.toFixed(1)} ms (p95 ${r.p95Ms.toFixed(1)})\n`
        + `${innerWidth}x${innerHeight} @${quality.pixelRatio}x  draws ${info.drawCalls ?? '-'}  tris ${info.triangles ?? '-'}`;
    }
  };

  // resolves once the graphics card has finished what it was given
  const drawn = async () => { if (renderer.backend.device) await renderer.backend.device.queue.onSubmittedWorkDone(); else renderer.getContext().finish(); };
  const api = {
    renderer, scene, camera, player, world, racing, setView, holdEye, SHOTS, backend, quality, game,
    pipelineRender: () => pipeline.render(),
    frameReport(n = 300) {
      const t = frameTimes.slice(-n).sort((a, b) => a - b);
      const avg = t.reduce((a, b) => a + b, 0) / Math.max(t.length, 1);
      return { frames: t.length, fps: 1000 / avg, avgMs: avg, p95Ms: t[Math.floor(t.length * 0.95)] ?? 0, maxMs: t[t.length - 1] ?? 0 };
    },
    // Render n frames back to back without waiting for the display, to measure cost beyond the refresh-rate cap.
    async bench(n = 120) {
      // each turn is a frame of its own: within one frame three.js draws a pass only once, and nothing would be measured
      renderer.setAnimationLoop(null); await drawn();
      const t0 = performance.now();
      for (let i = 0; i < n; i++) { renderer._nodes.nodeFrame.update(); renderer.info.reset(); player.update(0.016); pipeline.render(); await drawn(); }
      renderer.setAnimationLoop(frame);
      const ms = (performance.now() - t0) / n;
      return { msPerFrame: ms, fps: 1000 / ms, info: { ...renderer.info.render } };
    },
  };
  window.__t3d = api;
  // social capture tools: dev server only (the production build drops this branch)
  if (import.meta.env.DEV && params.has('capture')) import('./capture.js').then((m) => m.installCapture(api, manifest));

  // the first pictures are the slow ones (materials and textures are made ready then): drawn behind the loading picture, so the fly-in begins smoothly. The picture lifts when they are
  // drawn, not by the clock: on a first visit Safari's engine may take half a minute (making.js). Only a minute without any progress ends in a message with a button to load again.
  // Two of them with one thing of every kind in it, or it would stand still later, when the thing first comes into the picture (warm.js)
  // Without a background (WebGL, ?plainmaking) as ever: 4 s for each of them, 10 s for all
  const making = params.has('plainmaking') ? null : inBackground(renderer, scene, params.has('slowmaking'), notes && (() => helpers(renderer.backend.device, notes, { count: crewFor({ touch: isTouch, cores: navigator.hardwareConcurrency }) }))); const t0 = performance.now(); let first = null;
  const made = (k) => {
    const now = fill(0.85 + 0.14 * k); if (!making.slow) { loadingText.textContent = t('loading.finishing'); return; }
    loadingText.textContent = t('loading.progress', now);
    if (!first && performance.now() - t0 > 3000) { first = document.createElement('p'); first.id = 'loading-first'; first.style.cssText = 'margin:6px 0 0;font-size:14px;line-height:1.45'; first.textContent = t('loading.first'); loadingText.after(first); }
  };
  const again = () => { renderer._nodes.nodeFrame.update(); pipeline.render(); };       // the same picture once more: a landmark counts the turns of frame()
  const painted = () => { const p = patience(60000); return Promise.race([drawn(), p.gone.then(() => { throw stuck('no progress'); })]).finally(p.stop); };
  const end = performance.now() + 10000; let whole = 0; let back = null; const guest = game.walkers.first();      // one of the visitors is among the kinds; a slow line is not waited for
  try {
    for (let i = 0; i < 4 && (making || performance.now() < end); i++) {
      const late = Math.min(end, performance.now() + 4000);
      if (i === 0 && making) back = warm(scene);      // all kinds at once from the first: helpers beside the page then have enough to do
      if (i === 1) { await Promise.race([guest, new Promise((r) => { setTimeout(r, 1500); })]); back?.(); game.walkers.sample(true); back = warm(scene); } if (i === 3) { back?.(); back = null; game.walkers.sample(false); }
      scene.userData.making = Boolean(making) && i < 3;      // the last one is whole: what is drawn only once (a lake's mirror picture) is taken again until then
      renderer._nodes.nodeFrame.update(); frame();
      if (!making) { if (await Promise.race([drawn().then(() => true), new Promise((r) => { setTimeout(r, Math.max(0, late - performance.now())); })])) { whole += 1; fill(0.85 + 0.035 * whole); } continue; }
      if (i || making.slow) await making.settle(again, i || making.slow ? made : null);
      await painted(); whole += 1;
    }
  } catch (err) { if (err.stuck) throw err; console.warn('first pictures', err); }
  scene.userData.making = false; making?.end(); notes?.forget();
  if (making?.slow) { again(); await painted(); }       // now on the page itself
  back?.(); game.walkers.sample(false);
  // all is drawn: the bar runs to its end before the picture lifts. Not when something is missing or was lost
  if (whole === 4 && !gone && !params.has('shot')) { barFill.style.transitionDuration = '.3s'; loadingText.textContent = t('loading.progress', fill(1)); await new Promise((r) => { setTimeout(r, 400); }); }
  covered = false; frameTimes.length = 0; last = performance.now(); adaptTimer = 0;
  game.reveal(); playing = { ...game, player }; room = () => racing?.room?.code;
  const ride = params.has('shot') || racing ? null : takeRide(KEYS.lost, player.position); if (ride && !game.rides.riding()) game.rides.seat({ id: ride.id }, ride.yaw);
  renderer.setAnimationLoop(frame);
}

// neither WebGPU nor WebGL 2: the browser has no 3D graphics at all
const noGraphics = async () => !document.createElement('canvas').getContext('webgl2') && !await navigator.gpu?.requestAdapter().catch(() => null);
start().catch(async (err) => {
  console.error(err);
  loadingText.textContent = await noGraphics() ? t(lostBefore(KEYS.lost) ? 'graphics.lost' : 'loading.nographics') : err.stuck ? t('loading.stuck') : t('loading.failed', { message: err.message });
  document.getElementById('loading-first')?.remove();
  loadingText.after(againButton(() => location.reload()));
});

function againButton(go) {
  const b = document.createElement('button'); b.id = 'loading-again'; b.type = 'button'; b.textContent = t('loading.again'); b.onclick = go;
  b.style.cssText = 'margin-top:14px;min-height:44px;padding:10px 22px;border:0;border-radius:22px;background:var(--paper);color:#2A2136;font-family:inherit;font-weight:700;font-size:15px;cursor:pointer'; return b;
}

// over the empty canvas: what happened, and the way back
function notice(text, go) {
  document.exitPointerLock?.();
  const box = document.createElement('div'); box.id = 'graphics-lost'; box.setAttribute('role', 'alertdialog');
  box.style.cssText = 'position:fixed;inset:0;z-index:90;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;background:#1a1524;color:#fff;font-size:17px;line-height:1.5';
  const p = document.createElement('p'); p.style.cssText = 'margin:0;max-width:30em'; p.textContent = text; p.id = 'graphics-lost-text'; box.setAttribute('aria-labelledby', p.id);
  const b = againButton(go); box.append(p, b); document.body.append(box); b.focus();
}
