// The game's side of a race room: connecting, one clock for all, coming back after the line broke, and where the others are. No drawing and no page: tested in Node with a made-up socket.
//   const room = createRoom({ url: 'https://race.example', game: 'my-race', race, name, colour, on: (what, detail) => … })
//   await room.open() → code   or   await room.join('BCDF')       room.ready()   room.start()   room.again()   room.bye()
//   room.update(rider, seconds) once a frame during countdown and race (rider: racer.js); room.others() → [{ seat, name, colour, here, …rider }] to draw now
//   on('room', view) after every change, on('lost') and on('back') when the line breaks and holds again, on('no', why) when there is no way in: 'none', 'full', 'version', 'wait', 'over', 'elsewhere', 'today' (no more rooms today), 'closed' (switched off for the moment, or something of the server's does not work), 'offline' (no answer at all)
import { createGates } from './gates.js';
import { fromWire, toWire } from './racer.js';
import { createSmooth } from './smooth.js';
import { pack, RATE, unpackAll } from './wire.js';

const TRIES = [300, 800, 1500, 3000, 5000];      // milliseconds between two tries to come back; the last again and again, for as long as the seat is kept
const KEPT = 58000;
const PATIENCE = 8000;      // a server that takes the question and never answers, and a line that never opens, count as broken after this long: nobody is to sit before a panel that does nothing
export function createRoom({ url, game, race, name = '', colour, on = () => {}, socket = (u) => new WebSocket(u), ask = (...a) => fetch(...a), now = () => performance.now(), later = (f, ms) => setTimeout(f, ms), drop = (t) => clearTimeout(t) }) {
  let ws = null; let code = null; let token = null; let seat = null; let view = null; let off = null; let soft = null; let drawn = null; let rough = true; let best = Infinity; let done = false; let lost = null; let tries = 0; let timer = null; let beat = null; let sent = -1e9; let raced = 0; let gates = null; let told = null; let slow = null; let began = null; let news = 0; let deaf = 0; const seen = new Map(); const acts = race?.acts || [];
  const clock = () => (off === null ? null : now() + off); const say = (m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  const stop = (why) => { done = true; drop(timer); drop(beat); drop(slow); const w = ws; ws = null; try { w?.close(1000, 'bye'); } catch { /* gone */ } if (why) on('no', why); };
  // one clock: the answer that came back fastest is believed; asked often at first, then now and then, since clocks drift
  const ping = (n = 0) => { drop(beat); if (done || ws?.readyState !== 1) return; if (n > 5) { deaf = news ? 0 : deaf + 1; if (deaf > 1) { broke(); return; } } news = 0; say({ type: 'ping', t: now() }); beat = later(() => ping(n + 1), n < 5 ? 150 : 4000); };
  // a phone that goes from one network to another is often not told that its line is dead: two questions in a row without any news, and it is taken as broken
  let broke = () => {};
  const heard = (m) => {
    if (m.type === 'pong') { const at = now(); const trip = at - m.t; if (trip < 0) return; best = best === Infinity ? trip : best * 1.02 + 0.5; if (rough || trip <= best + 4) { best = Math.min(best, trip); const o = m.now - (m.t + at) / 2; off = rough || Math.abs(o - off) > 200 ? o : off + (o - off) * 0.5; rough = false; } return; }
    if (m.type === 'welcome') { drop(slow); token = m.token; seat = m.seat; if (lost !== null) { lost = null; tries = 0; on('back'); } if (off === null) off = m.now - now(); rough = true; ping(); return; }      // the first word of the time is as old as its way here
    if (m.type === 'no') { stop(m.why); return; } if (m.type === 'renamed' || m.type === 'refused') { on(m.type, m); return; }
    if (m.type === 'room') { if (m.race !== raced && m.phase !== 'lobby') { raced = m.race; seen.clear(); told = null; sent = -1e9; gates = race ? createGates(race) : null; gates?.start(m.startAt / 1000); } view = m; for (const s of [...seen.keys()]) if (!m.players.some((p) => p.seat === s)) seen.delete(s); on('room', m); }
  };
  const link = () => {
    const w = socket(`${url.replace(/^http/, 'ws')}/rooms/${code}/live`); ws = w; w.binaryType = 'arraybuffer'; best = Infinity; began ??= now(); news = 1; deaf = 0;
    w.onopen = () => { if (ws === w) say({ type: 'hello', v: 1, name, ...(Number.isInteger(colour) && { colour }), ...(token && { token }) }); };
    w.onmessage = ({ data }) => { if (ws !== w) return; news += 1; if (typeof data === 'string') { let m = null; try { m = JSON.parse(data); } catch { return; } if (m) heard(m); return; } const at = clock(); if (at === null) return; for (const [s, state] of unpackAll(data) || []) { if (!seen.has(s)) seen.set(s, createSmooth()); seen.get(s).add(state, at); } };
    const gone = (e) => {
      if (ws !== w || done) return; ws = null; drop(beat); drop(slow); const why = { 4001: 'version', 4002: 'elsewhere', 4003: 'full', 4004: 'over' }[e?.code]; if (why) { stop(why); return; }
      if (lost === null) { lost = now(); if (token) on('lost'); } if (token ? now() - lost > KEPT : now() - began > 6000) { stop('offline'); return; } timer = later(link, TRIES[Math.min(tries++, TRIES.length - 1)]);
    }; w.onclose = gone; w.onerror = () => {}; broke = () => { gone(); try { w.close(); } catch { /* gone */ } }; drop(slow); slow = later(broke, PATIENCE);
  };
  const http = async (path, init) => { let r; let t = null; try { r = await Promise.race([ask(`${url}${path}`, init), new Promise((_, no) => { t = later(() => no(new Error('no answer')), PATIENCE); })]); } catch { throw new Error('offline'); } finally { drop(t); } if (r.ok) return r.json(); let why = null; try { why = (await r.json())?.error; } catch { /* no reason given */ } throw new Error(r.status === 429 ? (why === 'today' ? 'today' : 'wait') : r.status === 404 ? 'none' : r.status >= 500 ? 'closed' : 'offline'); };
  return {
    async open() { try { code = (await http('/rooms', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game }) })).code; } catch (e) { stop(e.message); return null; } if (!done) link(); return code; },
    /** a code somebody typed or a link brought: spaces and small letters do not matter */
    async join(typed) { code = String(typed).replace(/[\s-]/g, '').toUpperCase(); try { const r = await http(`/rooms/${encodeURIComponent(code)}`); if (r.game !== game) throw new Error('none'); } catch (e) { stop(e.message); return null; } if (!done) link(); return code; },
    /** another name; the room answers with the list, as it took it */
    name: (n) => say({ type: 'name', name: String(n).slice(0, 60) }), ready: (yes = true) => say({ type: 'ready', ready: yes }), start: (anyway = false) => say({ type: 'start', anyway }), again: () => say({ type: 'again' }), giveUp: () => say({ type: 'giveup' }), bye() { say({ type: 'bye' }); stop(); },
    /** once a frame. What happened at the gates comes back, as from gates.js; the game does with it what it likes */
    update(rider) {
      const t = clock(); if (t === null || !view || (view.phase !== 'countdown' && view.phase !== 'race')) return []; const me = view.players.find((p) => p.seat === seat); if (!me?.racing) return [];
      if (t - sent >= 1000 / RATE - 4 && ws?.readyState === 1) { sent = t; ws.send(pack(toWire(rider, Math.round(t), acts))); } if (!gates || t < view.startAt) return []; const news = gates.step(rider.run, t / 1000, rider.v, rider.beside);
      for (const n of news) if (n.gate !== undefined) say({ type: 'gate', gate: n.gate }); else if (n.finish) { told = Math.round(view.startAt + n.time * 1000); say({ type: 'finish', t: told }); } return news;
    },
    /** everybody else as they are to be drawn; waits: no news for a while. frame: the time of this picture, as the browser says it (document.timeline.currentTime): asked for in the middle
     *  of a frame a clock is now a little early and now a little late, and at 20 metres a second a thousandth of a second is 2 centimetres. For the same reason a corrected clock is caught up with softly */
    others(frame = now()) {
      if (off === null || !view) return []; const dt = drawn === null ? 0 : Math.max(0, frame - drawn); drawn = frame; const d = off - (soft ?? off); soft = soft === null || Math.abs(d) > 300 ? off : soft + Math.max(-dt * 0.03, Math.min(dt * 0.03, d)); const t = frame + soft; return view.players.filter((p) => p.seat !== seat && seen.has(p.seat)).map((p) => { const s = seen.get(p.seat).at(t); return s && { seat: p.seat, name: p.name, colour: p.colour, here: p.here, ...fromWire(s, acts) }; }).filter(Boolean); },
    /** seconds until the start, below 0 after it; null outside a race */
    get toStart() { const t = clock(); return t === null || !view || (view.phase !== 'countdown' && view.phase !== 'race') ? null : (view.startAt - t) / 1000; },
    get code() { return code; }, get seat() { return seat; }, get view() { return view; }, get host() { return view?.host === seat; }, get lost() { return lost !== null; }, get gates() { return gates; }, get clock() { return clock(); },
  };
}
