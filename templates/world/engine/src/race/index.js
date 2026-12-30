// Race rooms in a game: a few friends on one course. A game that has none carries none of this: it is the game that brings it in, in place.js:
//   race: { start: 0, gates: [310, 640], finish: 1380, acts: ['jump', 'whip'], vehicle: 'bike', rooms: { load: () => import('@engine/race/index.js'), server: 'https://…', game: 'my-race' } }
//   grid: (seat, seats) => [x, z, yaw]     where each stands at the start; left out: two rows on the way before `start`
//   rider: (own) => ({ act, how, side })   what the engine cannot know of one's own ride; the rest it fills in (racer.js)
//     A game with a short cut gives `run` too: metres from the beginning of the way, the same scale as start, gates and finish, not from the start gate; on the short cut in proportion;
//     null while it cannot say. And `beside`: true while one is outside the posts of the gates, which then do not count
// main.js asks place.race?.rooms?.load and calls createRacing if the address has ?room: ?room= asks what one wants, ?room=new opens a room, ?room=BCDF goes into one.
//   look: { accent: '#F2C14E', onAccent: '#2A2136', panel: 'rgba(24,18,32,.92)', text: '#FBF6EA', font: 'Georgia, serif' }: the colours and the type of the panels; any of them may be left out
//   view: { dist, up, tilt }: how the camera stands in a race, so that one sees oneself whole     words: the game's own wording (words.js), or (lang) => such wording
//   posts: false   the game builds the gates and the finish itself; left out, plain ones are put up (marks.js)
// Inside another page (an iframe) that page may say which address friends should get, since the one of this frame is not the one they know. Only messages, no shared variables:
//   page → game: { source: 'race-page', type: 'link', url: 'https://…/play/my-race?room=' }   the code is put at the end; taken only from the pages in rooms.pages
//   game → page: { source: 'race-game', type: 'ready' } once, then { source: 'race-game', type: 'room', code } when there is a room, code null when one has left it
import { createRoad } from '../driving.js';
import { COLOURS, createOthers, dyeOwn } from './others.js';
import { createRoom } from './room.js';
import { KINDS, raceFaults } from './gates.js';
import { createRecorder, ghostKey, keepBest, loadGhost } from './ghost.js';
import { words as wordsOf, rtl } from './language.js';
import { createMarks } from './marks.js';
import { randomName } from './names.js';
import { putAt, rollOut } from './put.js';
import { toWire } from './racer.js';
import { createUi } from './ui.js';
import { fill, linkFrom, order } from './words.js';

const NAME = 'race.name'; const kept = () => { try { return localStorage.getItem(NAME) || ''; } catch { return ''; } }; const keep = (n) => { try { localStorage.setItem(NAME, n); } catch { /* storage blocked */ } };
export function createRacing({ place, scene, player, world, camera, game, tier, params, dev = false }) {
  const { race } = place; const { rooms } = race; const faults = raceFaults(race); if (faults.length) throw new Error(faults[0]); const v = (place.vehicles || []).find((q) => q.id === race.vehicle) || (place.vehicles || [])[0]; if (!v) throw new Error('race: the game has no vehicle to race on (place.vehicles)');
  const way = createRoad({ points: world.manifest.route.points }); const near = createRoad({ points: world.manifest.route.points }); const size = player.bodyScale; const long = scene.userData.long; const heard = new Set(); let held = false; let ready = null; let stood = ''; let finished = false; const W = wordsOf(race.words); const eye = { dist: 7.4, up: 0.5, tilt: -0.09, ...race.view }; const touch = matchMedia('(pointer: coarse)').matches; const runs = {}; const store = (() => { try { return localStorage; } catch { return { getItem: () => null, setItem() { throw new Error('blocked'); } }; } })(); const haunt = ghostKey(rooms.game, race, KINDS.room); let ghost = loadGhost(store, haunt); const rec = createRecorder(); let noted = null; let room = null; let ui = null;
  const others = createOthers({ scene, player, loadModel: world.loadModel, heightmap: world.heightmap, vehicle: v, figure: world.manifest.models.character, tier, camera });
  const marks = createMarks({ race, way, heightmap: world.heightmap, scene, half: (x, z) => v.way?.(x, z)?.half }); let gone = false;
  const pages = rooms.pages || []; let outer = null; const post = (m) => { if (parent !== window) for (const p of pages) parent.postMessage({ source: 'race-game', ...m }, p); }; const hear = (e) => { const u = linkFrom(e, pages); if (u) { outer = u; if (room?.view) paint(); } }; addEventListener('message', hear);
  const href = () => { if (outer) return outer + room.code; const u = new URL(location.href); u.searchParams.set('room', room.code); for (const k of ['name', 'shot', 'stats', 'dev']) u.searchParams.delete(k); return u.href; };
  const paint = () => ui.show(room.view, room.seat, href());
  const tell = (what, detail) => {
    for (const f of heard) f(what, detail);
    if (what === 'room') { const own = detail.players.find((p) => p.seat === room.seat); if (own?.time > 0 && noted !== `${room.code} ${detail.race}`) { noted = `${room.code} ${detail.race}`; if (keepBest(store, haunt, rec.notes, own.time)) { const was = ghost; ghost = loadGhost(store, haunt); if (was) ui.say(W.best); ui.ghost(ghost?.time ?? null); } } if (detail.phase !== 'race' && detail.phase !== 'countdown') finished = false; const mine = detail.players.find((p) => p.seat === room.seat); if (mine) keep(mine.name); paint(); post({ type: 'room', code: room.code }); }
    if (what === 'lost') ui.say(W.lost, { stay: true }); if (what === 'back') { ui.quiet(); ui.say(W.back); } if (what === 'refused') ui.say(W.refused[detail.why] || W.noTime);
    if (what === 'no') { post({ type: 'room', code: null }); ui.entry(detail); }
    if (what === 'gate') { if (detail.gate !== undefined && race.gates?.length) ui.say(fill(W.gate, { n: detail.gate + 1, all: race.gates.length })); if (detail.over) ui.say(fill(W.missed, { n: detail.missed + 1 }), { stay: true }); if (detail.finish) { finished = detail.time; ui.quiet(); ui.say(W.others); } }
  };
  const fresh = () => createRoom({ url: (dev && params.get('race-server')) || rooms.server, game: rooms.game, race, name: params.get('name') || kept() || randomName(), on: tell }); room = fresh();
  const leave = () => { room.bye(); post({ type: 'room', code: null }); others.clear(); room = fresh(); ready = null; stood = ''; ui.entry(); };
  ui = createUi({ words: W, rtl, title: document.querySelector('#pause .ptitle'), colours: COLOURS, touch, look: race.look, menu: document.querySelector('#pause .pmenu'), on: { open: () => room.open(), join: (c) => room.join(c), name: (n) => room.name(n ?? randomName()), ghost: () => {}, start: () => room.start(true), again: () => room.again(), giveUp: () => { if (room.lost) leave(); else room.giveUp(); if (game.state.paused) game.setPause(false); }, leave, close: () => api.close() } });
  // a room that said no is done with; the next try gets a new one
  heard.add((what) => { if (what === 'no') { room = fresh(); ready = null; stood = ''; } });
  const run = () => { const n = near.near(player.position.x, player.position.z); return n.s; };
  // two rows of four across the way, 2.4 metres apart, or as wide as the way lets them
  const grid = race.grid || ((seat) => { const s = Math.max(1, (race.start || 0) - 2 - 2.6 * Math.floor(seat / 4)); const p = way.at(s); const yaw = way.yaw(s); const wide = Math.min(1.7, ((way.width(s).half || 3) * 2 - 1) / 4); const d = ((seat % 4) - 1.5) * wide; return [p[0] + Math.cos(yaw) * d, p[2] - Math.sin(yaw) * d, yaw]; });
  const toGrid = (go) => { const seats = room.view.players.filter((p) => p.racing || !go).map((p) => p.seat); putAt({ player, rides: game.rides, heightmap: world.heightmap, id: v.id }, grid(room.seat, seats)); player.setEye?.(false); player.camDist = player.camDistNow = eye.dist; };
  const lift = player.lift; player.lift = { up: eye.up, tilt: eye.tilt };
  // no getting off, no camera and no photo mode by a slip of the finger in a race
  const keys = (e) => { if (['KeyB', 'KeyP', 'KeyX', 'KeyE'].includes(e.code) && !e.target?.closest?.('input')) e.stopImmediatePropagation(); }; addEventListener('keydown', keys, true);
  const seen = () => { if (document.visibilityState === 'visible' && room.view?.phase === 'race') ui.say(W.hidden); }; document.addEventListener('visibilitychange', seen);
  let last = race.start || 0;
  const rider = () => { const own = player.ride?.own; const S = own?.S; const air = Math.max(0, S?.air || 0); const r = { x: player.position.x, y: player.position.y + air * size, z: player.position.z, yaw: player.heading, v: S ? S.v : player.speed, lean: S?.lean || 0, air: air > 0.05, act: '', how: 0, side: 0, run: run(), ...race.rider?.(own) }; if (Number.isFinite(r.run)) last = r.run; else r.run = last; return r; };
  let closed = false; let missing = false; let coat = null; let undress = null; let turn = 0;
  const api = {
    get room() { return room; }, others, get ui() { return ui; }, on(f) { heard.add(f); return () => heard.delete(f); }, rider,
    update(dt) {
      if (closed) return; turn += 1; if (turn > 6) { if (game.state.intro) game.endIntro(); else if (!game.state.started) game.begin(); }      // friends are waiting: no fly-in
      const { view } = room; const to = room.toStart; const phase = view?.phase; const me = view?.players.find((p) => p.seat === room.seat);
      if (me && me.colour !== coat) { undress?.(); coat = me.colour; undress = dyeOwn(player.root, coat); }
      // at the start line as soon as there is a room, so that the land there is here in time; again before every race
      const spot = me && `${room.code} ${phase === 'lobby' ? 'lobby' : view.race}`; // not while the engine is bringing somebody back to the way (game.js, stray): it would take him from the start line again
      if (me && stood !== spot && !game.state.cine && (phase === 'lobby' || (phase === 'countdown' && me.racing))) { stood = spot; ready = null; toGrid(phase === 'countdown'); }
      // nobody moves before the start; the room's clock says when that is, the same for all
      const hold = !(phase === 'race' && me?.racing) && !(phase === 'countdown' && me?.racing && to !== null && to <= 0); if (hold !== held || hold) { held = hold; player.locked = hold; }
      // over the line, or told to wait: he comes to a stand by himself, before the way ends
      if ((hold || (finished !== false && phase === 'race')) && !me?.out) rollOut(player.ride?.own?.S, dt);
      const own = rider(); for (const n of room.update(own)) tell('gate', n);
      if (to !== null && to <= 0 && me?.racing && !finished) rec.add(toWire(own, 0, race.acts || []), -to); else if (phase === 'countdown') rec.clear();
      const all = room.others(document.timeline?.currentTime ?? performance.now()); const shade = to !== null && me?.racing && ghost && ui.haunted ? ghost.at(-to) : null; if (shade) all.push({ ...shade, act: '', seat: 'ghost', colour: 0, ghost: true, here: true, name: W.ghostName }); const waits = phase === 'lobby' || phase === 'results'; const roster = (view?.players || []).filter((p) => p.seat !== room.seat && (waits || p.racing)); if (shade) roster.push({ seat: 'ghost' }); others.update(dt, all, { since: to === null ? null : -to, roster });
      if (phase === 'lobby') { const now = (!long || long.ready()) && others.loaded; if (now !== ready) { ready = now; room.ready(now); } }
      if (to !== null && me?.racing) { for (const o of all) if (!o.ghost) runs[o.seat] = o.run; runs[room.seat] = own.run; const rows = order(view.players, runs); ui.live({ to, lost: Boolean(room.lost), rank: rows.findIndex((p) => p.seat === room.seat) + 1, of: rows.length, done: me.time ?? finished }); if (room.gates && room.gates.missed === null && missing) { missing = false; ui.quiet(); } else if (room.gates && room.gates.missed !== null && room.gates.missed < (race.gates?.length || 0) && !missing) { missing = true; ui.say(fill(W.missed, { n: room.gates.missed + 1 }), { stay: true }); } }
      marks.update(player.position); const n = room.gates?.missed; const back = phase === 'race' && me?.racing && me.time === null && !me.out && !finished && n !== null && n < (race.gates?.length || 0); if (back || gone) { gone = back; marks.point(back ? { gate: race.gates[n], from: player.position, camera, text: (m) => `${fill(W.gate, { n: n + 1, all: race.gates.length })} · \u2066${m} m\u2069` } : null); }
    },
    close() { closed = true; room.bye(); others.close(); marks.close(); ui.close(); undress?.(); player.locked = false; player.lift = lift; removeEventListener('keydown', keys, true); removeEventListener('message', hear); document.removeEventListener('visibilitychange', seen); },
  };
  ui.ghost(ghost?.time ?? null); post({ type: 'ready' }); const want = params.get('room'); if (want) ui.asking(); if (want === 'new') room.open(); else if (want) room.join(want); else ui.entry(); return api;
}
