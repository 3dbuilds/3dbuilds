// Game flow shared by every landmark: start screen, the chain of tasks, passport stamp, photo mode and the sunset
// ending. What the tasks are comes from the landmark module (src/places/<name>/); all text from the locale files.
import { createHours } from './hours.js';
import * as THREE from 'three/webgpu';
import { t, lang, langs, chooseLang, dateLocale, siteUrl } from './i18n/index.js';
import { sunDirection } from './materials.js';
import { VIEW } from './player.js';
import { createSave } from './save.js';
import { BRAND, KEYS } from './brand.js';
import { createRoom } from './room.js';
import { opening } from './room-view.js';
import { createRides } from './ride.js';
import { keyRows as rideKeys } from './own-ride.js';
import { createGuideStar } from './guide.js';
import { createMinimap } from './minimap.js';
import { createAudio } from './audio.js';
import { createDust } from './dust.js';
import { createFauna } from './fauna.js';
import { createPeople } from './npc.js';
import { createWalkers } from './walkers.js';
import { createPassport } from './passport.js';

const $ = (id) => document.getElementById(id);
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);
const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export function createGame({ sharply, place, music, renderer, pipeline, canvas, scene, player, world, params, isTouch, low = false, skipStart }) {
  const { manifest } = world;
  const PLACE_ID = place.id;
  const startKey = params.get('start');
  const spawn = (manifest.spawns || {})[startKey] || manifest.spawn;
  const people = createPeople({ scene, loadModel: world.loadModel, heightmap: world.heightmap, player, canvas, models: place.people });
  // is a point in the picture: in front of the camera, inside the frame, near enough to count
  const inShot = (v, far) => {
    const cam = player.camera; const p = new THREE.Vector3(...v);
    if (cam.position.distanceTo(p) > far) return false;
    const q = p.clone().project(cam);
    return q.z < 1 && Math.abs(q.x) < 0.9 && Math.abs(q.y) < 0.9;
  };
  // the landmark builds what stands along its trail and returns its tasks. `act` is what a task may do; it is filled in
  // below, once the screen helpers exist, and used only while playing
  const act = {};
  const edges = (typeof place.edges === 'function' ? place.edges(manifest) : place.edges || []).map((e) => ({ ...e }));
  const trail = place.createTrail({ scene, renderer, manifest, heightmap: world.heightmap, mats: world.mats, colliders: world.colliders,
    player, people, startKey, isTouch, inShot, act, palette: place.map, extra: world.extra, sun: world.sun, sky: world.realSky });
  const { chain } = trail;
  const save = createSave();

  // ---- guidance along the trail: the compass points at the next bit of walkable route, not through the rock
  const route = manifest.route.points;
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]));
  // the other visitors on the trail
  const visitors = typeof place.walkers === 'function' ? place.walkers(manifest) : place.walkers;      // the groups, or { groups, far }
  const walkers = createWalkers({ scene, loadModel: world.loadModel, heightmap: world.heightmap, player, route, cum, low, far: visitors?.far,
    groups: params.has('alone') ? [] : (Array.isArray(visitors) ? visitors : visitors?.groups) || [] });
  const nearest = (x, z) => {
    let best = 0; let bd = Infinity;
    for (let i = 0; i < route.length; i++) { const d = (route[i][0] - x) ** 2 + (route[i][2] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return [best, Math.sqrt(bd)];
  };
  const hm = player.heightmap;
  const R = 0.34;                                            // the walker's body, a touch wider than Player.tryMove uses
  const fits = (x, z) => hm.walkable(x, z) && hm.walkable(x + R, z) && hm.walkable(x - R, z) && hm.walkable(x, z + R) && hm.walkable(x, z - R);
  const clear = (ax, az, bx, bz) => {                         // can you walk straight from a to b?
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4));
    for (let k = 1; k <= n; k++) if (!fits(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n)) return false;
    return true;
  };
  let guideCache = null;
  const guide = (o) => {
    const px = player.position.x; const pz = player.position.z;
    const direct = Math.hypot(o.position[0] - px, o.position[2] - pz);
    if (o.routeIndex === undefined) [o.routeIndex, o.routeOff] = nearest(o.position[0], o.position[2]);
    const [ip, off] = nearest(px, pz);
    const dist = Math.abs(o.routeIndex - ip) < 2 ? direct : off + Math.abs(cum[o.routeIndex] - cum[ip]) + o.routeOff;
    const now = performance.now();
    if (guideCache && guideCache.o === o && now - guideCache.at < 200) return { ...guideCache.aim, dist, direct, ip, off };
    // aims in order of preference: the objective itself, then trail points from far ahead back to the nearest one
    const aims = [[o.position[0], o.position[2]]];
    const dir = Math.sign(o.routeIndex - ip) || 1;
    for (let k = Math.min(6, Math.abs(o.routeIndex - ip)); k >= 1; k--) {
      const q = route[ip + dir * k];
      if (Math.hypot(q[0] - px, q[2] - pz) > 1.5) aims.push([q[0], q[2]]);
    }
    const seen = (x, z) => aims.findIndex((a) => clear(x, z, a[0], a[1]));
    let aim = null;
    const i0 = seen(px, pz);
    if (i0 >= 0 && (i0 > 0 || direct < 30)) aim = aims[i0];
    else {
      // something is in the way (a rock, an arch leg): step sideways to a spot that can see the trail again
      let best = Infinity;
      for (const rad of [3, 6, 10]) for (let d = 0; d < 16; d++) {
        const qx = px + Math.cos(d * Math.PI / 8) * rad; const qz = pz + Math.sin(d * Math.PI / 8) * rad;
        if (!clear(px, pz, qx, qz)) continue;
        const i = seen(qx, qz);
        if (i < 0) continue;
        const score = i * 100 + rad + Math.hypot(aims[i][0] - qx, aims[i][1] - qz);
        if (score < best) { best = score; aim = [qx, qz]; }
      }
      if (!aim) aim = aims[aims.length - 1];                  // nothing in sight: trust the next trail point
    }
    guideCache = { o, at: now, aim: { x: aim[0], z: aim[1] } };
    return { x: aim[0], z: aim[1], dist, direct, ip, off };
  };
  const el = {
    text: $('objective-text'), dist: $('objective-dist'), needle: $('needle'), compass: $('compass'),
    banner: $('banner'), bannerText: $('banner-text'), hint: $('hint'), start: $('loading'),
    loadingText: $('loading-text'), photoBtn: $('photo-btn'), photoBar: $('photo-bar'), shutter: $('shutter'),
    photoClose: $('photo-close'), flash: $('flash'), stamp: $('stamp'), stampDate: $('stamp-date'),
    ending: $('ending'), dusk: $('dusk'),
    introTitle: $('intro-title'), introLine: $('intro-line'), cut: $('cut'), readout: $('readout'), cutText: $('cut').firstElementChild, skip: $('skip'), keyhint: $('keyhint'), keyKeys: $('keyhint-keys'), keyText: $('keyhint-text'),
    tasks: $('tasks'), tasksGoal: $('tasks-goal'), tasksDist: $('tasks-dist'), press: $('press'), pressText: $('press-text'), pressKey: document.querySelector('#press kbd'),
    pause: $('pause'), pauseWhere: $('pause-where'), pauseFull: $('pause-full'), pauseMap: $('pause-map'),
    settings: document.querySelector('#pause .psettings'), language: document.querySelector('#pause .planguage'), pauseLang: $('pause-lang'), weather: $('pause-weather'), weatherLabel: $('pause-weather-label'), confirm: $('pause-confirm'), keysList: $('keys-list'), sens: $('sens'),
  };
  const surface = place.surfaceAt(manifest);
  const dust = createDust({ scene, heightmap: hm, surface, color: place.dust.puff, amount: place.dust.amount ?? 1 });
  const star = createGuideStar({ scene, player, heightmap: hm, onWhite: Boolean(place.onWhite?.()) });
  const map = createMinimap({ heightmap: hm.chart || hm, manifest, player, stops: place.mapStops(manifest), colors: place.map, parts: place.mapParts ? place.mapParts(manifest) : null });
  const sound = createAudio({ music, surface, ambience: place.ambience, surfaces: place.surfaces });
  const fauna = createFauna({ scene, manifest, heightmap: hm, sound, spots: place.fauna });
  const setMap = (on) => { if (on === map.isOpen()) return; map.setOpen(on); sound.play(on ? 'map' : 'mapClose', { gain: 0.7 }); };
  map.el.addEventListener('click', () => { if (state.started && !state.paused && !state.done) setMap(true); map.el.blur(); });
  const state = { index: 0, started: false, cine: null, photo: false, photos: 0, t0: 0, sunset: 0, sunsetRun: null, done: false, hintHidden: false, intro: null, paused: false, tasks: false, notes: new Set() };

  // ---- sunlight: 0 is the late-afternoon light of the color script, 1 is the last light of the day
  const cs = manifest.colorScript;
  const sun0 = { color: world.sun.color.clone(), intensity: world.sun.intensity, hemi: world.hemi.intensity, exposure: renderer.toneMappingExposure };
  const last = { elevationDeg: cs.sunElevationDeg, color: '#ffffff', sun: 1, hemi: 1, exposure: 1, dusk: 0, ...place.look.sunset };
  const sunLow = new THREE.Color(last.color);
  // the eye gets used to the dark: inside a building (place.look.inside, asked through trail.inside) the picture brightens
  // over about a second, and back outside
  const light = { sun: 1, inside: 1, veil: 0 };
  const expose = () => { renderer.toneMappingExposure = sun0.exposure * light.sun * light.inside; };
  const adapt = (dt) => {
    if (!trail.inside) return;
    const to = trail.inside(player.position) ? place.look.inside : 1;
    if (Math.abs(to - light.inside) < 0.002) return;
    light.inside += (to - light.inside) * Math.min(1, dt * 3);
    expose();
  };
  // where the sun stands. The photographed sky, its light, the shadows and the marks on the ground all follow world.sunDir
  const setSun = (elevationDeg, azimuthDeg) => {
    const e = THREE.MathUtils.degToRad(elevationDeg); const a = THREE.MathUtils.degToRad(azimuthDeg);
    world.sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
    sunDirection.value.copy(world.sunDir);
    if (world.sky.sunPosition) world.sky.sunPosition.value.copy(world.sunDir);
    world.sun.position.copy(world.sun.target.position).addScaledVector(world.sunDir, 260);
  };
  const shine = () => { world.sun.intensity = sun0.intensity * lerp(1, last.sun, state.sunset) * (1 - 0.94 * light.veil); };
  // blown snow or thick cloud, 0..1: the photographed sky gives way to an even grey-white, the sun and its shadows fade
  const setVeil = (share, o) => { light.veil = share; if (world.realSky) world.realSky.setVeil(share, o); shine(); };
  const setHalo = (v) => { if (world.realSky) world.realSky.setHalo(v); };
  const hour = { el: cs.sunElevationDeg, az: cs.sunAzimuthDeg };
  const setSunset = (k) => {
    state.sunset = k;
    setSun(lerp(hour.el, last.elevationDeg, k), lerp(hour.az, last.azimuthDeg ?? hour.az, k));
    world.sun.color.copy(sun0.color).lerp(sunLow, k);
    shine();
    world.hemi.intensity = lerp(sun0.hemi, sun0.hemi * last.hemi, k);
    light.sun = lerp(1, last.exposure, k); expose();
    el.dusk.style.opacity = String(last.dusk * k);
  };
  // a landmark can be made of several scenes, each at its own hour: place.scenes = { camp: { sun: { elevationDeg, azimuthDeg } }, ... }.
  // `scene` on a step says where it plays (the first step's scene opens the game); act.cut() goes to another one
  // act.scene(name, seconds) lets the sun go there slowly while one plays on (hours.js). The landmark hears it in trail.onScene(name, share 0..1, the scene before)
  const hours = createHours({
    sun: (name) => { const s = name && place.scenes?.[name]; return s ? { el: s.sun?.elevationDeg ?? cs.sunElevationDeg, az: s.sun?.azimuthDeg ?? cs.sunAzimuthDeg } : null; },
    set: (e, a) => { hour.el = e; hour.az = a; setSunset(state.sunset); },
    tell: (name, share, from) => { state.scene = name; trail.onScene?.(name, share, from); },
  });
  const setScene = (name, seconds) => { hours.go(name, seconds); };

  // ---- small UI helpers
  // where the task line ends, for what stands below it on a phone (style.css)
  if (isTouch && window.ResizeObserver) { const box = $('objective'); new ResizeObserver(() => document.documentElement.style.setProperty('--task-foot', `${Math.round(box.getBoundingClientRect().bottom)}px`)).observe(box); }
  const flashBanner = (text, ms = 3600) => {
    el.bannerText.textContent = text;
    el.banner.classList.toggle('long', text.length > 36);      // a sentence, not a title
    el.banner.classList.add('show');
    clearTimeout(flashBanner.timer);
    flashBanner.timer = setTimeout(() => el.banner.classList.remove('show'), ms);
  };
  // knowledge cards: the facts the player picks up along the trail, as a small paper card in the style of the
  // trailhead's wayside panels (title, a drawing, a few lines), not a plain line of text
  const cardEl = { box: $('card'), icon: $('card-icon'), kicker: $('card-kicker'), title: $('card-title'), text: $('card-text') };
  const showCard = (id, ms = 9000) => {
    if (!state.notes.has(id)) { const p = player.position; found.push({ card: id, x: p.x, y: p.y, z: p.z, at: performance.now() + 6000 }); }
    state.notes.add(id);
    cardEl.icon.innerHTML = place.cardIcons[id] || '';
    cardEl.kicker.textContent = t('card.kicker');
    cardEl.title.textContent = t(`card.${id}.title`);
    cardEl.text.textContent = t(`card.${id}`);
    document.body.style.setProperty('--card-h', `${cardEl.box.offsetHeight}px`);          // a hint said while the card lies there stands above it
    cardEl.box.classList.add('show');
    el.hint.classList.remove('show');                   // one thing at a time at the bottom of the screen
    clearTimeout(showCard.timer);
    showCard.timer = setTimeout(() => cardEl.box.classList.remove('show'), ms);
  };
  const showHint = (text, ms = 6000) => {
    el.hint.textContent = text;
    el.hint.classList.add('show');
    clearTimeout(showHint.timer);
    showHint.timer = setTimeout(() => el.hint.classList.remove('show'), ms);
  };
  const showObjective = () => {
    const o = chain[state.index];
    el.text.textContent = t(o ? `objective.${o.key || o.id}` : 'objective.free', o && o.steps ? { n: (o.base || 0) + o.step, total: o.total || o.steps.length } : undefined);
    el.tasksGoal.textContent = el.text.textContent;
    const located = Boolean(o && o.position);
    el.compass.style.visibility = located ? 'visible' : 'hidden';
    if (!located) el.dist.textContent = '';
    el.photoBtn.classList.toggle('pulse', Boolean(o && o.pulse));
    map.setGoal(located ? o.position : null);
  };
  const yawTo = (p) => Math.atan2(-(p[0] - player.position.x), -(p[2] - player.position.z));
  // The closing scene on a screen higher than wide: a landmark may give it a lens of its own, finale.portrait: { turn, pitch, dist, side, fov }
  // (side: metres the lens stands to the right of the traveler, 0.42 otherwise; fov: degrees). Which one counts is asked whenever it is used,
  // so turning the phone changes it. Without `portrait` nothing here does anything.
  const lens = { fov: 0 };
  const closing = (f) => (f.portrait && player.camera.aspect < 1 ? { ...f, ...f.portrait } : f);
  const setLens = ({ fov, side } = {}) => {
    const cam = player.camera; if (fov && !lens.fov) lens.fov = cam.fov; const want = fov || lens.fov;
    if (want && cam.fov !== want) { cam.fov = want; cam.updateProjectionMatrix(); }
    if (!fov) lens.fov = 0; player.camSide = side;
  };
  const startCine = (c) => {
    state.cine = { t: 0, yaw0: player.camYaw, pitch0: player.camPitch, dist0: player.camDist, ...c };
    player.locked = true;
    document.body.classList.add('cine');
  };
  const endCine = () => {
    const c = state.cine;
    state.cine = null; setLens();
    player.root.visible = true;
    document.body.classList.remove('cine');
    if (!state.photo && !state.done) player.locked = false;
    if (c && c.onEnd) c.onEnd();
  };

  // ---- photo mode
  const pressed = new Set();
  const setPhoto = (on) => {
    if (!state.started || (state.cine && !((state.cine.sunset || state.cine.circle) && state.cine.t > 3)) || state.done || state.paused) return;
    if (on) people.talk.stop();                          // "press P": the picture is the answer
    state.photo = on;
    player.locked = on;
    document.body.classList.toggle('photo', on);
  };
  const watermark = (g, w, h) => {
    const s = Math.max(1, Math.min(w, h) / 900);
    const label = [BRAND.name, t('place.landmark'), BRAND.site].filter(Boolean).join('  ·  ');
    g.font = `600 ${Math.round(20 * s)}px Georgia, "Times New Roman", serif`;
    g.textAlign = 'right'; g.textBaseline = 'bottom';
    g.shadowColor = 'rgba(20, 12, 30, .65)'; g.shadowBlur = 6 * s;
    g.fillStyle = '#FBF6EA';
    g.fillText(label, w - 22 * s, h - 18 * s);
  };
  const shoot = () => {
    const task = chain[state.index];
    const hit = Boolean(task && task.shot && task.shot());   // judged on this very view, before the picture is saved
    const c = document.createElement('canvas');
    sharply(() => {                                      // a fresh frame, read back in the same task
      c.width = canvas.width; c.height = canvas.height; const g = c.getContext('2d');
      if (g) { g.drawImage(canvas, 0, 0); watermark(g, c.width, c.height); }
    });
    const w = c.width; const h = c.height;
    el.flash.classList.remove('go'); void el.flash.offsetWidth; el.flash.classList.add('go');
    sound.play('shutter');
    // a phone short of memory may hand back no picture at all: the task counts all the same, or the player is stuck here
    c.toBlob(async (blob) => {
      if (blob) {
        const name = `${BRAND.file}-${place.slug}-${Date.now()}.png`;
        const file = new File([blob], name, { type: 'image/png' });
        let shared = false;
        if (isTouch && navigator.canShare && navigator.canShare({ files: [file] })) {
          try { await navigator.share({ files: [file] }); shared = true; } catch (err) { /* cancelled: fall back to a download */ }
        }
        if (!shared && !(import.meta.env.DEV && new URLSearchParams(location.search).has('capture'))) {      // test runs leave no pictures in the downloads folder
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob); a.download = name;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        }
        state.photos += 1;
        save.addPhoto(PLACE_ID);
        state.lastPhoto = { w, h, bytes: blob.size };
      }
      const o = chain[state.index];
      setPhoto(false);
      if (blob) flashBanner(t('banner.photo'));
      if (o && o === task && o.shot) {
        if (hit) { state.index += 1; arrive(o); showObjective(); }
        else setTimeout(() => showHint(t(`hint.shot.${o.id}`), 6500), 900);
      }
    }, 'image/png');
  };
  el.press.addEventListener('click', () => { pressAsk(); el.press.blur(); });
  el.photoBtn.addEventListener('click', () => { setPhoto(!state.photo); el.photoBtn.blur(); });
  el.photoClose.addEventListener('click', () => setPhoto(false));
  el.shutter.addEventListener('click', shoot);
  addEventListener('keydown', (e) => {
    pressed.add(e.code);
    if (state.intro) { if (!e.repeat) endIntro(); if (e.code === 'Tab') e.preventDefault(); return; }
    if (e.code === 'Escape') {
      if (map.isOpen()) setMap(false);
      else if (state.photo) setPhoto(false);
      else if (state.tasks) setTasks(false);
      else if (state.started && !state.done) setPause(!state.paused);
      return;
    }
    if (e.code === 'Tab') { e.preventDefault(); if (state.started && !state.paused && !state.done) setTasks(!state.tasks); return; }
    if (e.code === 'KeyF' && !e.repeat) { toggleFull(); return; }
    if (e.code === 'KeyM' && !e.repeat) { if (map.isOpen()) setMap(false); else if (state.started && !state.paused && !state.done && !state.photo && !state.cine && !people.talking()) setMap(true); return; }
    if (state.paused) return;
    if (people.talking() && ['KeyE', 'Space', 'Enter'].includes(e.code)) { e.preventDefault(); if (!e.repeat) people.talk.step(); return; }
    if (e.code === 'KeyE' && !e.repeat && el.press.classList.contains('show')) { pressAsk(); return; }
    if (e.code === 'KeyP') setPhoto(!state.photo);
    else if ((e.code === 'Space' || e.code === 'Enter') && state.photo) { e.preventDefault(); shoot(); }
  });
  addEventListener('pointerdown', (e) => { if (state.intro && e.target === canvas) endIntro(); });
  addEventListener('t3d-steep', (e) => showHint(t(`hint.steep.${e.detail}`), 4500));

  // an anonymous total for the daily report: no ID, nothing about the player is kept (site/src/counts.js); the cookie only tells the administrators' own games apart
  const count = (event) => {
    if (!BRAND.api || !import.meta.env.PROD || params.has('shot')) return;
    fetch(`${BRAND.api}/count`, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ event, place: PLACE_ID }) }).catch(() => {});
  };

  // ---- the prompt at a checkpoint: [key, words, what it does]
  const prompt = (ask) => {
    el.press.classList.toggle('show', Boolean(ask));
    if (!ask) { state.ask = null; return; }
    const [k, text, what] = ask; state.ask = what;
    if (el.pressText.textContent !== text) el.pressText.textContent = text;
    el.pressKey.hidden = !k; if (k) el.pressKey.textContent = k;
    el.press.classList.toggle('info', what === 'first');
  };
  const pressAsk = () => {
    if (state.ask === 'photo') setPhoto(true);
    else if (state.ask === 'use') state.pressed = true;
    else if (state.ask && state.ask.card) showCard(state.ask.card, 12000);
  };
  // a later checkpoint reached too early (not one whose spot overlaps the current one's: there the player does the right thing)
  const ahead = (o) => {
    const at = (q) => Math.hypot(q.position[0] - player.position.x, q.position[2] - player.position.z) < (q.reach || q.radius || 4) + (q.shot ? 4 : 0) && Math.abs(q.position[1] - player.position.y) < 4;
    const apart = (q) => Math.hypot(q.position[0] - o.position[0], q.position[2] - o.position[2]) > (q.reach || q.radius || 4) + (o.reach || o.radius || 4);
    return chain.slice(state.index + 1).find((q) => q.position && !q.finale && at(q) && apart(q));
  };
  // the notes of the checkpoints done in this run, where they were found
  const found = [];
  const notesHere = () => found.find((n) => Math.hypot(n.x - player.position.x, n.z - player.position.z) < 3.2 && Math.abs(n.y - player.position.y) < 3 && performance.now() > n.at) || null;

  // ---- arrivals
  const stampPassport = () => {
    const d = new Date();
    el.stampDate.textContent = d.toLocaleDateString(dateLocale, { year: 'numeric', month: 'short', day: 'numeric' });
    el.stamp.classList.remove('go'); void el.stamp.offsetWidth; el.stamp.classList.add('go');
    save.addStamp(PLACE_ID);
    setTimeout(() => sound.play('stamp'), 120);
    setTimeout(() => showHint(t(isTouch ? 'hint.photo.touch' : 'hint.photo.desktop'), 9000), 3600);
  };
  // time on the trail, across visits: what earlier visits played plus this one
  // without the pauses, and only until the ending begins
  const played = () => state.over ?? (state.carry || 0) + ((state.held || performance.now()) - state.t0) / 1000;
  const finish = () => {
    state.done = true;
    count('clear');
    player.locked = true;
    save.clearResume(PLACE_ID);          // finished: next time starts at the trailhead again
    const secs = Math.round(played());
    save.addEnding(PLACE_ID, state.part ? undefined : secs);      // no best time for a run that began part-way
    // the sunset as it is now, for the passport page
    let photo = null;
    try {
      // framed on the landmark in the last light, from the last step's spot, wherever the player turned meanwhile
      const end = chain.find((q) => q.finale);
      const keep = { yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist, now: player.camDistNow, pos: player.position.clone(), root: player.root.position.clone() };
      const spot = end.position;
      if (spot && Math.hypot(player.position.x - spot[0], player.position.z - spot[2]) > 6) {
        player.position.set(spot[0], hm.settle(spot[0], spot[2], spot[1]), spot[2]); player.root.position.copy(player.position);
      }
      // The page shows a picture wider than high. On a phone held upright it is seen 3:2 all the same, squeezed into the
      // narrow canvas, and drawn at its true width below: a strip cut out of an upright picture would lose the landmark.
      const cam = player.camera; const { aspect } = cam; const upright = aspect < 1; const see = (a) => { cam.aspect = a; cam.updateProjectionMatrix(); };
      if (upright) see(1.5);
      const f = end.finale;
      player.camYaw = yawTo(f.at) + f.turn; player.camPitch = f.pitch; player.camDist = f.dist;
      player.updateCamera(0.016, true);
      const w = 960; const h = upright ? 640 : Math.round(w * canvas.height / canvas.width); const c2 = document.createElement('canvas'); c2.width = w; c2.height = h;
      trail.look?.(cam); sharply(() => { c2.getContext('2d').drawImage(canvas, 0, 0, w, h); }); if (upright) see(aspect);      // (look: the landmark picks what this view needs, now)
      Object.assign(player, { camYaw: keep.yaw, camPitch: keep.pitch, camDist: keep.dist });
      photo = c2.toDataURL('image/jpeg', 0.86);
      player.position.copy(keep.pos); player.root.position.copy(keep.root);
      hm.settle(keep.pos.x, keep.pos.z, keep.pos.y);
      player.updateCamera(0.016, true); player.camDistNow = keep.now;
      if (upright) { trail.look?.(cam); pipeline.render(); }             // the squeezed picture never reaches the screen
    } catch (err) { setLens(); player.camera.aspect = canvas.clientWidth / canvas.clientHeight; player.camera.updateProjectionMatrix(); /* no picture: the page uses the landmark's own */ }
    const d = new Date();
    passport.show({
      photo, time: `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`, photos: state.photos,
      tasks: chain.length, notes: state.notes.size,
      date: d.toLocaleDateString(dateLocale, { year: 'numeric', month: 'short', day: 'numeric' }),
    });
    document.body.classList.add('ended');
  };
  // a conversation (talk.js): E (or a tap) for the next line; lines that run by themselves when auto is set
  const talk = (id, keys, onDone = null, auto = 0, gift = null) => {
    el.hint.classList.remove('show');
    const locked = !auto && !state.cine;
    if (locked) player.locked = true;
    people.say(id, keys, () => { if (locked && !state.cine && !state.photo && !state.done) player.locked = false; if (onDone) onDone(); }, auto, gift);
  };
  Object.assign(act, {
    banner: (key, ms) => flashBanner(t(key), ms),
    hint: (key, ms) => showHint(t(key), ms),
    card: showCard,
    talk,
    openMap: () => setMap(true),
    yawTo,
    stand: (p, yaw) => {
      player.position.set(p[0], world.heightmap.settle(p[0], p[2], p[1]), p[2]);
      player.heading = yaw; player.camYaw = yaw; player.speed = 0;
    },
    cine: (c) => { startCine(c); if (c.peek) player.root.visible = false; },
    room: (r) => { const was = room.on(); room.set(r); if (!r && was) { if (!state.cine && !state.photo && !people.talking()) player.locked = false; player.update(0.016, true); } },      // a room seen from one fixed spot, or null to leave it (room.js)
    // to black (or white), a line of text, and somewhere or some time else: { text: 'cut.key', to: [x, y, z], face: yaw, scene: 'name', room, white, hold: seconds, onDone }
    // room: the fixed view that begins behind the black, null to end one; left out, nothing changes
    cut: ({ text, to, face, scene, room: view, white = false, hold = 2.4, onDone }) => {
      el.cutText.textContent = text ? t(text) : ''; el.cut.classList.toggle('white', white); el.cut.classList.add('show');
      startCine({ dur: 0.7 + hold, yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist, cut: { to, face, scene, view }, onEnd: () => { el.cut.classList.remove('show'); if (white) setTimeout(() => el.cut.classList.remove('white'), 700); if (onDone) onDone(); remember(); } });      // the far side of a cut is kept at once
    },
    scene: setScene,
    // parts of the traveler's clothes on and off, by the names of the parts in the model: wear({ goggles: true, buff: false })
    wear: (parts) => { for (const [name, on] of Object.entries(parts)) for (const o of player.rig.modules[name] || []) o.visible = Boolean(on); },
    readout: (text) => { const v = text || ''; if (el.readout.textContent !== v) el.readout.textContent = v; },      // a line under the task: latitude, height
  });
  const arrive = (o) => {
    rides.release(o.id);                                 // a boat that waited for this step goes on
    if (o.stamp) stampPassport();
    if (o.onDone) o.onDone();
    else if (!o.stamp) flashBanner(t(`banner.${o.id}`));
    if (o.finale) {
      const f = closing(o.finale); state.over = played();
      startCine({ dur: f.seconds, yaw: yawTo(f.at) + f.turn, pitch: f.pitch, dist: f.dist, finale: o.finale.portrait ? o.finale : null, sunset: !f.circle, circle: f.circle, onEnd: finish });
    }
    if (!o.stamp) sound.play('arrive', { gain: 0.6 });
  };

  // ---- a room seen from one fixed spot, where the landmark has any
  const room = createRoom({ player, dom: canvas, dot: document.getElementById('touch'), use: () => pressAsk(), free: () => state.started && !state.paused && !state.photo && !state.cine && !state.done && !map.isOpen() && !people.talking() && !cardEl.box.classList.contains('show') });

  // ---- vehicles, where the landmark has any
  const rides = createRides({
    scene, player, vehicles: place.vehicles, loadModel: world.loadModel,
    blocked: () => !state.started || state.paused || state.photo || state.done || Boolean(state.cine || state.intro) || player.locked || map.isOpen(),
    away: () => Boolean((state.cine && !state.cine.stay) || state.intro || state.done),
    hint: (text, ms) => showHint(text, ms),
    onFirst: () => count('ride'), people,
    onStop: (id, stop) => trail.onStop?.(id, stop), onEnd: (id) => trail.onStop?.(id, 'end'),
  });
  act.rides = rides;                                     // board, release and leave, for the landmark's own steps

  // ---- full screen (F, or the pause menu); browsers allow it only right after a key press or click
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().then(() => {
      // Chrome and Edge: keep Esc for the game's own menu while in full screen (holding Esc still leaves full screen)
      navigator.keyboard?.lock?.(['Escape']).catch(() => {});
    }).catch(() => {});
  };
  // an iPhone has no full screen for pages, and a page that frames the game may not allow it: no entry then that does nothing
  el.pauseFull.hidden = !document.fullscreenEnabled;
  // without a keyboard there is no Esc: a button opens the menu
  { const b = $('menu-btn'); b.hidden = !isTouch; b.title = t('menu.settings'); b.setAttribute('aria-label', b.title); b.addEventListener('click', () => { if (state.started && !state.done && !state.photo && !state.cine && !people.talking()) setPause(true); b.blur(); }); }
  addEventListener('fullscreenchange', () => { el.pauseFull.textContent = t(document.fullscreenElement ? 'menu.exitfull' : 'menu.full'); });

  // ---- Tab: the task card
  const setTasks = (on) => {
    state.tasks = on;
    el.tasks.classList.toggle('show', on);
    document.body.classList.toggle('tasks', on);
  };

  // ---- Esc: pause menu and settings
  const keyRows = isTouch ? [] : [
    [[t('keys.mousekey')], 'keys.look'], [['W', 'A', 'S', 'D'], 'keys.move'], [['Shift'], 'keys.run'], [['Space'], 'keys.jump'], [['V'], 'keys.view'], ...((place.vehicles || []).some((v) => v.kind === 'car') ? [[['V'], 'keys.view.car']] : []), ...rideKeys(place.vehicles), [['C'], 'keys.crouch'], [['X'], 'keys.sit'],
    [['E'], 'keys.use'], [['P'], 'keys.photo'], [['Tab'], 'keys.tab'], [['M'], 'keys.map'], [['F'], 'keys.full'], [['Esc'], 'keys.esc'], [[t('keys.wheel')], 'keys.zoom'],
  ];
  const kbd = (k) => `<kbd>${k}</kbd>`;
  el.keysList.innerHTML = keyRows.map(([ks, key]) => `<div><dt>${ks.map(kbd).join(' ')}</dt><dd>${t(key)}</dd></div>`).join('')
    || ['touch.move', 'touch.look', 'touch.run', 'touch.photo'].map((key) => `<div><dd>${t(key)}</dd></div>`).join('');
  const SENS = KEYS.look;
  try { const v = Number(localStorage.getItem(SENS)); if (v) { el.sens.value = String(v); player.lookScale = v; } } catch (err) { /* storage blocked */ }
  // music and effects: a slider each in the settings, and a button each on the screen that turns it off and back to where it was
  for (const kind of ['music', 'fx']) {
    const r = $(`vol-${kind}`); const b = document.querySelector(`#sounds [data-kind="${kind}"]`); let before = 0;
    const show = () => { const v = sound.volume()[kind]; r.value = String(v); b.setAttribute('aria-pressed', String(v > 0)); if (v > 0) before = v; };
    b.title = t(`settings.${kind}`); b.setAttribute('aria-label', b.title);
    r.addEventListener('input', () => { sound.setVolume(kind, Number(r.value)); show(); });
    b.addEventListener('click', () => { sound.start(); sound.setVolume(kind, sound.volume()[kind] > 0 ? 0 : before || (kind === 'music' ? 0.55 : 0.8)); show(); b.blur(); });
    show();
  }
  // the view: behind the traveler, or through their eyes (V)
  { const b = $('view-btn'); const show = () => { b.setAttribute('aria-pressed', String(player.eye)); b.title = t(player.ride?.nextView ? 'hud.view.car' : 'hud.view'); b.setAttribute('aria-label', b.title); }; b.addEventListener('click', () => { if (!player.locked) player.nextView(); b.blur(); }); addEventListener('t3d-view', show); show(); }
  el.sens.addEventListener('input', () => {
    player.lookScale = Number(el.sens.value);
    try { localStorage.setItem(SENS, el.sens.value); } catch (err) { /* storage blocked */ }
  });
  el.pauseMap.href = siteUrl('/');
  // the language: its own entry in the menu, each released language by its own name. Picking one loads this page again
  // in it (the saved spot brings the player back to the same step) and is kept for later visits
  el.pauseLang.textContent = `${t('settings.lang')} · ${(langs.find(([code]) => code === lang) || langs[0])[1]}`;
  el.pauseLang.hidden = langs.length < 2; if (el.pauseLang.hidden) el.pauseLang.style.display = 'none';
  $('langs').append(...langs.map(([code, name]) => {
    const q = new URLSearchParams(location.search); q.set('lang', code);
    const a = document.createElement('a');
    a.href = `?${q}`; a.lang = code; a.textContent = name; if (code === lang) a.classList.add('on');
    a.addEventListener('click', () => chooseLang(code));
    return a;
  }));
  // the weather of the next run, picked where a restart is confirmed (one fixed weather to start with,
  // the others on a restart); only for a landmark that has more than one
  let nextWeather = place.weather;
  const weathers = place.chooseWeather && place.weathers && place.weathers.length > 1 ? place.weathers : [];
  const markWeather = () => { for (const b of el.weather.children) b.setAttribute('aria-pressed', String(b.dataset.weather === nextWeather)); };
  if (weathers.length) {
    el.weather.hidden = false; el.weatherLabel.hidden = false;
    el.weather.append(...weathers.map((w) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.weather = w; b.textContent = t(`weather.${w}.name`); return b; }));
    markWeather();
  }
  const setPause = (on) => {
    if (on && !state.paused) state.held = performance.now(); else if (!on && state.held) { state.t0 += performance.now() - state.held; state.held = 0; }
    state.paused = on;
    el.pause.hidden = !on;
    document.body.classList.toggle('paused', on);
    el.settings.hidden = true; el.language.hidden = true; el.confirm.hidden = true;
    el.pause.querySelector('[data-act="settings"]').classList.remove('on'); el.pauseLang.classList.remove('on');
    if (on) {
      if (state.tasks) setTasks(false);
      el.pauseWhere.textContent = t('pause.where', { place: t('place.landmark'), trail: t('place.trail') });
      player.locked = true;
    } else if (!state.photo && !state.cine && !state.done && !people.talking()) player.locked = false;
  };
  el.pause.addEventListener('click', (e) => {
    const pick = e.target.closest('[data-weather]');
    if (pick) { nextWeather = pick.dataset.weather; markWeather(); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    const panel = (which) => {         // one panel at a time beside the menu; a second click on its entry shuts it
      const open = which && which.hidden;
      el.settings.hidden = true; el.language.hidden = true; el.confirm.hidden = true;
      if (open) { which.hidden = false; which.scrollIntoView({ block: 'nearest' }); }
      el.pause.querySelector('[data-act="settings"]').classList.toggle('on', !el.settings.hidden); el.pauseLang.classList.toggle('on', !el.language.hidden);
    };
    if (act === 'resume') setPause(false);
    else if (act === 'settings') panel(el.settings);
    else if (act === 'lang') panel(el.language);
    else if (act === 'full') { toggleFull(); setPause(false); }      // straight back into the game
    else if (act === 'reset') { panel(null); nextWeather = place.weather; markWeather(); el.confirm.hidden = false; el.confirm.scrollIntoView({ block: 'nearest' }); }
    else if (act === 'reset-no') el.confirm.hidden = true;
    else if (act === 'reset-yes') { if (weathers.length) place.chooseWeather(nextWeather); setPause(false); reset(); }
    b.blur?.();
  });

  // ---- key hints, one at a time at the bottom: each goes when the player has done it, or after a while
  const moved = { from: null, run: 0 };
  // foot: about walking, not shown to someone who sits in a boat or a car or on a bicycle
  const HINTS = isTouch
    ? [{ text: 'touch.move', foot: true, done: () => moved.walk > 3 }, { text: 'touch.look', done: () => player.lastLook > hint.at },
      { text: 'touch.run', foot: true }, { text: 'touch.photo' }]
    : [{ keys: [t('keys.mousekey')], text: 'key.look', done: () => player.lastLook > hint.at + 300 },
      { keys: ['W', 'A', 'S', 'D'], text: 'key.move', foot: true, done: () => moved.walk > 4 },
      { keys: ['Shift'], text: 'key.run', foot: true, done: () => moved.run > 1.5 },
      { keys: ['P'], text: 'key.photo', done: () => pressed.has('KeyP') },
      { keys: ['Tab'], text: 'key.tab', done: () => pressed.has('Tab') },
      { keys: ['M'], text: 'key.map', done: () => pressed.has('KeyM') },
      { keys: ['F'], text: 'key.full', done: () => pressed.has('KeyF') },
      { keys: ['Esc'], text: 'key.esc', done: () => pressed.has('Escape') }];
  const hint = { i: -1, t: 0, at: 0, gap: 0 };
  const seated = (h) => Boolean(h && h.foot && player.ride);
  const showKeyHint = (i) => {
    while (seated(HINTS[i])) i += 1;
    hint.i = i; hint.t = 0; hint.at = performance.now();
    const h = HINTS[i];
    if (!h) { el.keyhint.classList.remove('show'); return; }
    el.keyKeys.innerHTML = (h.keys || []).map(kbd).join('');
    el.keyText.textContent = t(h.text);
    el.keyhint.classList.add('show');
  };
  const updateHints = (dt) => {
    if (hint.i < 0 || hint.i >= HINTS.length) return;
    if (state.paused || state.photo || state.cine || people.talking() || cardEl.box.classList.contains('show')) return;
    if (hint.gap > 0) { hint.gap -= dt; if (hint.gap <= 0) showKeyHint(hint.i + 1); return; }
    const h = HINTS[hint.i];
    const done = h.done && h.done();
    // one line at a time: the lesson waits while something else is said there, and is shown in full afterwards
    const busy = [el.press, el.hint].some((e) => e.classList.contains('show')); el.keyhint.classList.toggle('show', !busy);
    if (busy && !done) return;
    hint.t += dt;
    if ((done && hint.t > 1.6) || hint.t > 7 || seated(h)) { el.keyhint.classList.remove('show'); hint.gap = 0.7; pressed.clear(); }
  };

  // ---- the fly-in: from high above down to the trailhead, then you are in control
  const INTRO_KEY = KEYS.intro;
  const startIntro = () => {
    let seen = false; try { seen = localStorage.getItem(INTRO_KEY) === '1'; } catch (err) { /* storage blocked */ }
    state.intro = { t: 0, dur: seen ? place.intro.secondsAgain : place.intro.seconds, shots: (place.intro.shots || []).filter((s) => !seen || s.again), shot: -1, s: 0, focus: null };
    player.locked = true;
    document.body.classList.add('intro');
    el.skip.classList.add('show');
  };
  // intro.shots: set pictures before the way in, one after the other with a plain cut (film the famous spot, then the coast, then fly):
  // [{ at: [[x, y, z], ...], look: [[x, y, z], ...], seconds, fov, wide, scene, text, again }]. again: also for those who have seen it.
  // `state.intro.focus` is where the picture is, for what else goes with the traveler (the shadows, a landmark's fine ground)
  let shotLens = 0;
  const endShots = () => { el.introLine.classList.remove('show'); if (shotLens) { player.camera.fov = shotLens; player.camera.updateProjectionMatrix(); shotLens = 0; } if (state.intro) state.intro.focus = null; };
  const shotsOver = () => { endShots(); setScene(chain[0]?.scene); trail.onShot?.(null); };
  const playShots = (dt) => {
    const it = state.intro; let c = it.shots[it.shot];
    if (!c || it.s >= c.seconds) {
      it.shot += 1; it.s = 0; c = it.shots[it.shot]; if (!c) { shotsOver(); it.shots = []; return false; }
      const line = (p) => (p.length > 1 ? new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))) : { getPoint: () => new THREE.Vector3(...p[0]) }); it.way = [line(c.at), line(c.look)];
      if (c.scene) setScene(c.scene); el.introLine.textContent = c.text ? t(c.text) : ''; el.introLine.classList.toggle('show', Boolean(c.text)); trail.onShot?.(it.shot, c);
    }
    it.s += dt; const k = Math.min(1, it.s / c.seconds); const cam = player.camera; const to = it.way[1].getPoint(k); cam.position.copy(it.way[0].getPoint(k)); cam.lookAt(to); it.focus = to;
    const f = opening(c.fov || 45, c.wide || 0, cam.aspect); shotLens ||= cam.fov; if (cam.fov !== f) { cam.fov = f; cam.updateProjectionMatrix(); }
    return true;
  };
  const endIntro = () => {
    if (!state.intro) return;
    if (state.intro.shots.length) shotsOver(); else endShots();
    state.intro = null;
    try { localStorage.setItem(INTRO_KEY, '1'); } catch (err) { /* storage blocked */ }
    player.camYaw = spawn.yaw; player.camPitch = place.intro.rest ?? VIEW.pitch; player.camDist = VIEW.dist; player.camDistNow = VIEW.dist;
    document.body.classList.remove('intro');
    el.introTitle.classList.remove('show'); el.skip.classList.remove('show');
    begin();
  };
  let flight = null;
  const updateIntro = (dt) => {
    const it = state.intro;
    if (it.shots.length && playShots(dt)) return;
    it.t += dt;
    const k = Math.min(1, it.t / it.dur);
    const e = 1 - (1 - k) ** 3;                         // fast at first, settling softly behind the traveler
    player.camDist = lerp(place.intro.dist, VIEW.dist, e);
    player.camDistNow = player.camDist;
    player.camPitch = lerp(place.intro.pitch, VIEW.pitch, ease(k));
    player.camYaw = spawn.yaw + (1 - e) * place.intro.turn;
    // intro.fly: { at: [[x, y, z], ...], look: [[x, y, z], ...] }, the way through the air, evenly in time; the last part swings in behind the traveler
    const f = place.intro.fly;
    if (f) {
      flight ||= [new THREE.CatmullRomCurve3(f.at.map((p) => new THREE.Vector3(...p))), new THREE.CatmullRomCurve3(f.look.map((p) => new THREE.Vector3(...p)))];
      player.camDist = player.camDistNow = VIEW.dist; player.camPitch = place.intro.rest ?? VIEW.pitch; player.camYaw = spawn.yaw; const cam = player.camera; const s = ease(Math.min(1, k / 0.92)); const q = ease(THREE.MathUtils.clamp((k - 0.62) / 0.36, 0, 1));
      const from = flight[0].getPoint(s); const turnTo = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, flight[1].getPoint(s), cam.up));
      cam.quaternion.slerpQuaternions(turnTo, cam.quaternion.clone(), q); cam.position.lerpVectors(from, cam.position.clone(), q);
    }
    // intro.rest: how far the camera looks down (up: below 0) where the player takes over. intro.view: hold a set picture first ({ pos, at, hold }), then come down behind the traveler
    const v = place.intro.view;
    if (v) {
      player.camDist = player.camDistNow = VIEW.dist; player.camPitch = place.intro.rest ?? VIEW.pitch; player.camYaw = spawn.yaw;
      const q = ease(THREE.MathUtils.clamp((it.t - v.hold) / Math.max(0.1, it.dur - v.hold - 0.6), 0, 1)); const cam = player.camera;
      const a = new THREE.Object3D(); a.position.set(...v.pos); a.up.copy(cam.up); const m = new THREE.Matrix4().lookAt(a.position, new THREE.Vector3(...v.at), cam.up);
      const turnTo = new THREE.Quaternion().setFromRotationMatrix(m);
      cam.quaternion.slerpQuaternions(turnTo, cam.quaternion.clone(), q); cam.position.lerpVectors(a.position, cam.position.clone(), q);
    }
    el.introTitle.classList.toggle('show', it.t > it.dur * 0.15 && it.t < it.dur * 0.78);
    if (k >= 1) endIntro();
  };

  // ---- start and restart
  const begin = (resumed = false, banner = resumed ? 'banner.resume' : 'banner.star') => {
    state.started = true; state.t0 = performance.now(); state.held = 0; state.over = undefined;
    count(resumed ? 'resume' : 'start');
    document.body.classList.add('playing');
    player.locked = false;
    if (state.shown) el.start.classList.add('done');
    showObjective();
    moved.from = player.position.clone(); moved.walk = 0; moved.run = 0;
    pressed.clear();
    setTimeout(() => showKeyHint(0), 600);
    setTimeout(() => { if (state.started && !state.done) flashBanner(t(banner), resumed ? 6500 : 5200); }, 900);
  };
  const reset = () => {
    save.clearResume(PLACE_ID);
    if (place.weather) {
      // the landmark draws its weather while it loads, so a new run loads the page again, at the same address (landmark and
      // language stay). The cleared spot is saved above and goes to a signed-in player's cloud copy first: it must not come back
      state.started = false; player.locked = true;        // nothing saves the old spot on the way out
      passport.hide(); el.start.classList.remove('done', 'finishing');
      const again = () => location.reload();
      Promise.race([save.flush(true), new Promise((r) => { setTimeout(r, 1500); })]).then(again, again);
      return;
    }
    Object.assign(state, { index: 0, started: false, cine: null, photo: false, photos: 0, done: false, intro: null, carry: 0, notes: new Set(), guideWatch: null, part: false }); found.length = 0;
    for (const q of chain) { if (q.steps) { q.step = 0; q.position = q.steps[0]; q.routeIndex = undefined; } q.told = false; }
    document.body.classList.remove('cine', 'photo', 'playing', 'ended');
    passport.hide(); room.set(null); setLens();
    setSunset(0); setScene(chain[0]?.scene);
    rides.restart();
    dispatchEvent(new CustomEvent('t3d-restart'));      // for what a place keeps of its own: laps, best times, things moved
    player.position.fromArray(spawn.position);
    world.heightmap.settle(spawn.position[0], spawn.position[2], spawn.position[1]);
    player.heading = spawn.yaw; player.camYaw = spawn.yaw; player.camPitch = place.intro.rest ?? VIEW.pitch; player.camDist = VIEW.dist;
    player.speed = 0; player.locked = true;
    player.update(0.016, true);
    begin();
  };
  const passport = createPassport({
    place, root: el.ending, isTouch, cleared: (id) => save.hasStamp(id),
    weathers, onAgain: (w) => { if (w) place.chooseWeather(w); reset(); },
    onExplore: () => { state.done = false; player.locked = false; document.body.classList.remove('ended'); },
  });
  // account line in the pause menu
  const account = $('account');
  account.textContent = t('account.signin');
  account.href = `${siteUrl('/sign-in')}?next=${encodeURIComponent(import.meta.env.BASE_URL + (lang === 'en' ? '' : `?lang=${lang}`))}`;
  save.onUser((u) => {
    if (!u) return;
    account.textContent = t('account.signedin', { name: u.name || u.email || '' });
    account.removeAttribute('href');
    account.classList.add('in');
  });
  // loaded: the loading picture fades out over the fly-in, once main.js has drawn the first pictures behind it
  player.locked = true;
  showObjective();
  const reveal = () => { state.shown = true; el.start.classList.add('done'); };
  // ---- continue where the player left off (unless the link asks for a start point or a screenshot)
  const resumable = !startKey && !params.has('shot');
  const resumeAt = (r) => {
    if (!r || (r.id ? !chain.some((q) => q.id === r.id) : !chain[r.index])) return false;
    if (r.boat && !rides.get(r.boat.id)) return false;
    player.position.set(r.x, world.heightmap.settle(r.x, r.z, r.y), r.z);
    player.heading = r.heading; player.camYaw = r.heading; player.camPitch = VIEW.pitch; player.camDist = VIEW.dist; player.camDistNow = VIEW.dist;
    player.update(0.016, true);
    // saves name the step (older ones only had a number, from the shorter chain: those start the new first steps)
    const at = r.id ? chain.findIndex((q) => q.id === r.id) : 0;
    state.index = at >= 0 ? at : 0;
    state.carry = Number.isFinite(r.played) ? r.played : 0; state.part = r.part === true;
    const q = chain[state.index]; setScene(place.scenes?.[r.scene] ? r.scene : q?.scene || chain[0]?.scene);
    for (let i = 0; i < state.index; i++) rides.release(chain[i].id);
    if (r.boat) { if (r.boat.off) rides.get(r.boat.id).put(r.boat); else rides.board(r.boat.id, r.boat); }
    if (r.at && !(r.boat && !r.boat.off)) rides.back(r.ride, world.manifest.route?.points);      // the car, the bicycle: where it was left, or under the player
    if (q && q.steps && r.step) { q.step = Math.min(r.step, q.steps.length - 1); q.position = q.steps[q.step]; }
    showObjective();
    return true;
  };
  setScene(chain[0]?.scene);
  // ?at=<task>: a player who has cleared the landmark walks again from that task (the stops on the account page). The address
  // loses it at once: a restart or a reload is not to jump there again
  const wanted = resumable && params.has('at') ? chain.findIndex((q) => q.id === params.get('at')) : -1;
  if (params.has('at')) { const u = new URL(location.href); u.searchParams.delete('at'); history.replaceState(history.state, '', u); }
  const jump = () => {
    if (wanted < 0 || !save.hasStamp(PLACE_ID)) return false;
    // where the task before it ended; the nearest free spot there, facing the way on
    const before = chain.slice(0, wanted).reverse().find((q) => q.position);
    const from = before ? (before.steps ? before.steps[before.steps.length - 1] : before.position) : spawn.position;
    let [x, y, z] = from;
    world.heightmap.settle(x, z, y);
    // a person or a thing stands where one presses a key or takes a picture: a step past it, on the side of the way on
    const goal = chain[wanted].position || from; const [i0] = nearest(from[0], from[2]); const [i1] = nearest(goal[0], goal[2]);
    const on = route[Math.max(0, Math.min(route.length - 1, i0 + Math.sign(i1 - i0) * 2))]; const ahead = Math.atan2(on[2] - from[2], on[0] - from[0]);
    const aboard = chain[wanted].aboard;       // this step is done sitting in a guided vehicle: the traveler is put into it, not onto the ground (or the water) there
    const taken = before && (before.press || before.shot);
    if (!aboard) look: for (const rad of taken ? [2, 2.5, 3, 1.5, 4, 1, 0] : [0, 0.5, 1, 1.5, 2, 3, 4]) for (let d = 0; d < 12; d++) {
      const a = ahead + Math.ceil(d / 2) * (d % 2 ? 1 : -1) * Math.PI / 6;
      const qx = from[0] + Math.cos(a) * rad; const qz = from[2] + Math.sin(a) * rad;
      if (fits(qx, qz) && (!taken || clear(from[0], from[2], qx, qz))) { x = qx; z = qz; break look; }
    }
    const spot = { x, y, z, heading: spawn.yaw, index: wanted, id: chain[wanted].id, part: wanted > 0, boat: aboard };
    if (!resumeAt(spot)) return false;
    if (aboard) return true;
    const q = chain[state.index];
    if (wanted > 0 && q.position) { guideCache = null; const g = guide(q); player.heading = player.camYaw = Math.atan2(-(g.x - x), -(g.z - z)); player.update(0.016, true); }
    return true;
  };
  const jumped = jump();
  let resumed = jumped || (resumable && wanted < 0 && resumeAt(save.getResume(PLACE_ID, place.land)));
  if (resumed || skipStart) begin(resumed, jumped ? 'banner.star' : undefined); else startIntro();
  // a signed-in player's newer spot from another device arrives a moment later: take it if they have not moved yet
  save.ready.then(() => {
    if (jumped) return;
    // the stamp is only in the cloud copy (another device): go to the wanted task now
    if (wanted >= 0 && state.intro && jump()) { resumed = true; endShots(); trail.onShot?.(null); state.intro = null; document.body.classList.remove('intro'); el.introTitle.classList.remove('show'); el.skip.classList.remove('show'); begin(true, 'banner.star'); return; }
    const r = resumable && save.getResume(PLACE_ID, place.land);
    if (!r || state.done || (moved.walk > 3) || state.intro) return;
    const here = Math.hypot(player.position.x - r.x, player.position.z - r.z);
    if (here > 2 && resumeAt(r) && !resumed) { resumed = true; flashBanner(t('banner.resume'), 6500); }
  });
  // remember the spot every few seconds while walking, and when the page goes away
  const remember = () => {
    if (state.started && !state.done && !state.cine && resumable) save.setResume(PLACE_ID, { x: player.position.x, y: player.position.y, z: player.position.z, heading: player.heading, boat: rides.kept(), ride: rides.keep(), land: place.land, part: state.part, index: state.index, id: chain[state.index] && chain[state.index].id, step: chain[state.index] && chain[state.index].step, played: Math.round(played()), weather: place.weather, scene: state.scene });
  };
  setInterval(remember, 5000);
  addEventListener('pagehide', remember);
  document.addEventListener('visibilitychange', () => { if (document.hidden) remember(); });

  // ---- too far from the route, where the landmark says so: turnBack: { off: metres, hint: 'key', fog: { color, density } }.
  // From 70 % of the way out the air thickens and a line says so; at `off` all is white for a moment and the traveler (and the bike)
  // stands further in, facing the route. What the landmark's own weather asks of the air is kept, and given back.
  const out = { k: 0, told: false, wait: 0, off: 0 }; const asked = { fog: null, veil: null };
  const air = { fog: (...a) => { asked.fog = a; if (!out.k) api.setFog(...a); }, veil: (...a) => { asked.veil = a; if (!out.k) setVeil(...a); } };
  const thick = () => {
    const mood = place.look.R; const [c, d, s] = asked.fog || [mood.fog.color, mood.fog.density, 0]; const veil = asked.veil || [0];
    if (!out.k) { api.setFog(c, d, s); setVeil(...veil); return; }
    const to = { color: '#E3E9EE', density: 0.022, ...place.turnBack.fog }; const base = d ?? mood.fog.density; api.setFog(to.color, base + (to.density - base) * out.k * out.k, Math.max(s ?? 0, out.k)); setVeil(Math.max(veil[0], out.k * 0.92), veil[1]);
  };
  const stray = (dt) => {
    const b = place.turnBack; if (!b || state.photo || state.done || (state.cine && !state.cine.stay)) return;
    out.wait -= dt; if (out.wait <= 0) { out.wait = 0.25; out.off = player.ride?.guided ? 0 : nearest(player.position.x, player.position.z)[1]; }
    const goal = Math.min(1, Math.max(0, (out.off / b.off - 0.7) / 0.3)); const was = out.k; out.k += Math.max(-dt * 0.7, Math.min(dt * 0.7, goal - out.k)); if (out.k < 0.004 && !goal) out.k = 0;
    if (out.k !== was) thick();
    if (!goal) out.told = false; else if (!out.told) { out.told = true; showHint(t(b.hint), 6000); }
    if (out.off < b.off || state.cine || people.talking()) return;
    const p = player.position; const [i] = nearest(p.x, p.z); const [rx, , rz] = route[i]; const l = Math.hypot(p.x - rx, p.z - rz); let r = b.off * 0.5; let x; let z;
    do { x = rx + (p.x - rx) / l * r; z = rz + (p.z - rz) / l * r; r -= 4; } while (r > 0 && !fits(x, z));
    if (r <= 0) { x = rx; z = rz; }
    const face = Math.atan2(-(rx - x), -(rz - z)); el.cutText.textContent = ''; el.cut.classList.add('show', 'white'); out.wait = 0;
    startCine({ stay: true, dur: 1.5, yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist, back: () => { act.stand([x, world.heightmap.sample(x, z), z], face); rides.move(x, z, face); }, onEnd: () => { el.cut.classList.remove('show'); setTimeout(() => el.cut.classList.remove('white'), 700); state.guideWatch = null; remember(); } });
  };

  // a fall from the bicycle (bike.js): a short cut to white, and both stand on the way again, a few metres before that spot, facing along it
  addEventListener('t3d-fall', ({ detail: d }) => {
    if (state.cine || state.done || !rides.riding()) return; let [i] = nearest(d.x, d.z); for (let m = 0; i > 0 && m < 7; i--) m += Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]); while (i > 0 && !fits(route[i][0], route[i][2])) i--;
    const [x, , z] = route[i]; const n = route[Math.min(route.length - 1, i + 3)]; const face = Math.atan2(-(n[0] - x), -(n[2] - z)); el.cutText.textContent = ''; el.cut.classList.add('show', 'white');
    startCine({ stay: true, dur: 0.8, yaw: player.camYaw, pitch: player.camPitch, dist: player.camDist, back: () => { act.stand([x, world.heightmap.sample(x, z), z], face); rides.move(x, z, face); }, onEnd: () => { el.cut.classList.remove('show'); setTimeout(() => el.cut.classList.remove('white'), 700); state.guideWatch = null; remember(); } });
  });

  const update = (dt) => {
    room.update(chain[state.index]);                     // before anything that asks where the camera is
    // a landmark may do something every frame (`trail.update`), also behind the loading picture and during the fly-in
    if (trail.update) trail.update(dt, { camera: player.camera, sunset: state.sunset, inside: light.inside, setFog: air.fog, setVeil: air.veil, setHalo, state, sound });
    sound.update(dt, { player, playing: state.started && !state.paused && !state.done && !state.cine, quiet: state.photo || map.isOpen() || state.paused, paused: state.paused, place: trail.sound ? trail.sound() : null });
    if (state.intro) { updateIntro(dt); star.update(dt, null); return; }
    if (!state.started) { star.update(dt, null); return; }
    map.update(dt); stray(dt);
    dust.update(dt, player, state.started && !state.paused && !place.dust.none);
    if (!state.paused) fauna.update(dt, player);
    if (moved.from) {
      const d = Math.hypot(player.position.x - moved.from.x, player.position.z - moved.from.z);
      moved.walk += d; if (player.speed > 2.6) moved.run += d;
      moved.from.copy(player.position);
    }
    updateHints(dt);
    if (state.paused) { people.talk.update(0); return; }
    hours.update(dt);
    const c = state.cine;
    if (c) {
      c.t += dt;
      // the sunset turns the camera to the landmark, then hands it back: the player may look around and walk while
      // the light goes (it feels stuck when nothing can turn for 15 s)
      const free = (c.sunset || c.circle) && c.t > 3;
      if (free && player.locked && !state.photo && !state.paused) { player.locked = false; document.body.classList.remove('cine'); }
      const k = ease(Math.min(1, c.t / Math.min(2.4, c.dur)));
      if (c.finale) {                                    // a lens of its own on a screen higher than wide: it comes in with the turn and stays to the end
        const f = closing(c.finale); const from = lens.fov || player.camera.fov; c.yaw = yawTo(f.at) + f.turn; c.pitch = f.pitch; c.dist = f.dist;
        setLens({ fov: f.fov ? lerp(from, f.fov, k) : 0, side: f.side === undefined ? undefined : lerp(0.42, f.side, k) });
      }
      if (!free) {
        player.camYaw = turn(c.yaw0, c.yaw, k);
        player.camPitch = lerp(c.pitch0, c.pitch, k);
        player.camDist = lerp(c.dist0, c.dist, k);
      }
      if (c.sunset) setSunset(ease(Math.min(1, c.t / (c.dur - 1))));
      if (c.circle) setSun(hour.el, hour.az - 360 * ease(Math.min(1, c.t / (c.dur - 1))));       // where the sun never sets: once round the horizon, from right to left
      if (c.back && c.t > 0.7) { c.back(); c.back = null; c.yaw0 = c.yaw = player.camYaw; if (moved.from) moved.from.copy(player.position); }
      if (c.cut && c.t > 0.7) {                          // all is black now
        const { to, face, scene, view } = c.cut; c.cut = null; setScene(scene); if (view === null) room.set(null);
        if (to) { act.stand(to, face ?? player.heading); c.yaw0 = c.yaw = player.camYaw; c.pitch0 = c.pitch = VIEW.pitch; c.dist0 = c.dist = VIEW.dist; player.camDistNow = VIEW.dist; player.update(0.016, true); if (moved.from) moved.from.copy(player.position); }
        if (view) { room.set(view); room.update(chain[state.index]); }
      }
      if (c.t >= c.dur) endCine();
    }
    player.eyeHold = !!(state.cine || state.done || state.intro || people.talking() || room.on());
    adapt(dt);
    people.update(dt);
    walkers.update(dt);
    rides.update(dt);
    // a fixed view (a window, a gap in the rock): the camera at one point, looking at another
    if (state.cine && state.cine.peek) {
      player.camera.position.set(...state.cine.peek.eye);
      player.camera.lookAt(...state.cine.peek.aim);
    }
    people.talk.update(dt);                              // last word on the camera while people talk
    const o = chain[state.index];
    if (!(o && o.position)) {
      star.update(dt, null);
      const n = !state.photo && !state.cine && !map.isOpen() && !people.talking() && !cardEl.box.classList.contains('show') && notesHere();
      prompt(o && o.shot && o.pulse && !state.photo && !state.cine ? ['P', t('press.photo'), 'photo'] : n ? ['E', t('press.again'), n] : null);
      state.pressed = false;
    }
    if (o && o.position) {
      const way = guide(o);
      el.dist.textContent = t('hud.metres', { n: Math.round(way.dist) });
      if (state.tasks) el.tasksDist.textContent = el.dist.textContent;
      // The player finds the way with the map and the task line. Straying a little, or walking the wrong way, they are told
      // so in words; the star comes only when they are far off: more than 30 m from the trail, or 60 m further from the goal
      // than they had been already. It stays until they are back, at least 4 s, and never shows near the goal.
      const nowS = performance.now() / 1000;
      const gw = state.guideWatch || (state.guideWatch = { o: null, best: Infinity, at: nowS, far: 0, on: false, since: 0 });
      if (gw.o !== o) { gw.o = o; gw.best = gw.least = way.dist; gw.at = nowS; gw.bestD = way.direct; }
      if (way.dist < gw.best - 1) { gw.best = way.dist; gw.at = nowS; }
      gw.least = Math.min(gw.least, way.dist);
      gw.bestD = Math.min(gw.bestD ?? way.direct, way.direct);
      // the task line says again where to go and what to do there, at most every 20 s
      const remind = (why) => {
        if (nowS - (gw.told || -99) < 20) return;
        gw.told = nowS;
        showHint(t(`hint.remind.${why}`, { goal: el.text.textContent, n: Math.round(way.dist) }), 7000);
        el.text.parentElement.classList.remove('nudge'); void el.text.offsetWidth; el.text.parentElement.classList.add('nudge');
      };
      if (!rides.saved() && player.speed > 0.5 && way.dist > gw.best + 15 && way.direct > gw.bestD + 12 && nowS - gw.at > 6) { remind('wrong'); gw.best = way.dist; gw.bestD = way.direct; gw.at = nowS; }
      if (!rides.saved() && way.off > 25 && way.direct > 40) remind('off');
      const lost = way.direct > 40 && (way.off > 30 || way.dist > gw.least + 60);
      gw.far = lost ? gw.far + dt : 0;
      if (!gw.on && gw.far > 1.5) { gw.on = true; gw.since = nowS; }
      if (gw.on && (way.direct < 40 || (nowS - gw.since > 4 && way.off < 12 && way.dist < gw.least + 45))) { gw.on = false; gw.least = way.dist; }
      // places one should keep away from (place.edges): no fence, the star turns up and a line says so
      const edge = edges.find((e) => Math.hypot(player.position.x - e.at[0], player.position.z - e.at[1]) < e.r);
      if (edge && !(edge.told > nowS - 25) && !state.cine) { edge.told = nowS; showHint(t(edge.hint), 7000); }
      star.update(dt, { show: (gw.on || Boolean(edge)) && !people.talking() && !state.cine && !state.photo && !state.done && !state.paused, aim: way });
      el.needle.style.transform = `rotate(${-(Math.atan2(-(way.x - player.position.x), -(way.z - player.position.z)) - player.camYaw)}rad)`;
      const near = way.direct < (o.reach || o.radius) && !state.cine && (!o.level || Math.abs(o.position[1] - player.position.y) < 2);
      // the prompt at a checkpoint: E for what one can use, P where the task is a picture (from a little further away too),
      // what comes first at a later checkpoint, and E to read the notes of a finished one again
      const shotNear = o.shot && !state.cine && way.direct < Math.max(o.reach || o.radius || 0, 5) + 4;
      const free = !state.photo && !state.cine && !map.isOpen() && !people.talking();
      const card = cardEl.box.classList.contains('show');
      let ask = null;
      if (o.press && near) ask = ['E', t(`press.${o.asks?.[o.step] || o.id}`), 'use'];      // (asks: words of its own for every step)
      else if (shotNear) ask = ['P', t('press.photo'), 'photo'];
      else if (!near && !card) {
        const early = ahead(o);
        if (early) ask = [null, t('hint.first', { goal: el.text.textContent }), 'first'];
        else { const n = notesHere(); if (n) ask = ['E', t('press.again'), n]; }
      }
      prompt(free ? ask : null);
      if (o.waitHint && near && !o.told && o.waiting() && !o.when()) { o.told = true; showHint(t(o.waitHint), 6000); }
      if (state.view && player.speed > 0.3) state.view = false;      // put down for a picture (main.js, setView): that is not arriving, moving on by oneself is
      const go = near && !o.shot && (!state.view || state.pressed) && (o.when ? o.when() : (!o.press || state.pressed));
      state.pressed = false;
      if (go && o.steps && o.step < o.steps.length - 1) {
        // a step with several points: each one found shows the way to the next
        o.step += 1; o.position = o.steps[o.step]; o.routeIndex = undefined; guideCache = null; state.guideWatch = null;
        if (o.stepBanner) flashBanner(t(o.stepBanner, { n: (o.base || 0) + o.step, total: o.total || o.steps.length }), 2400);
        if (o.onStep) o.onStep(o.step);
        sound.play('arrive', { gain: 0.4 });
        showObjective();
      } else if (go) {
        state.index += 1;
        el.press.classList.remove('show');
        arrive(o);
        showObjective();
      }
    }
  };

  // nobody is walked through: the people on the trail are in the way like anything else
  player.bodies = () => [...people.near(6), ...walkers.near(6)];
  const api = {
    reveal, update, act, sound, state, passportOpen: () => passport.isOpen(), setSunset, setVeil, setHalo, setPhoto, shoot, begin, reset, chain, save, guide, rides, setPause, setTasks, endIntro, people, walkers, props: trail.props };
  return api;
}
