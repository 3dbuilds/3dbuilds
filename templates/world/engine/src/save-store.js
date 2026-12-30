// Keeps the player's save (save-data.js says what is in it): stamps, photo log, best trail times. Guests keep it in localStorage; signed-in
// players also sync it with <api>/save. The network never blocks play: every failure leaves the local copy in charge and is retried later.
// Without an API everybody is a guest. A server for it: GET <api>/me → { user }, GET <api>/save → { save }, PUT <api>/save with { save }. It has to keep what it is given whole.
import { addPhoto, blank, clean, marksOf, mergeSaves, okBoat, okWeather, same, strange, strangeSpot, okLand, okRide } from './save-data.js';

/** Another vehicle, on it or off it, or it stands elsewhere */
const moved = (a, b) => (okRide(b) ? !a || a.id !== b.id || Boolean(a.on) !== Boolean(b.on) || Boolean(a.at) !== Boolean(b.at) || Boolean(b.at && (Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) > 1 || Math.abs(Math.sin((a.at[2] - b.at[2]) / 2)) > 0.05)) : false);

/** What the browser has under this name. broken: the text of a save that cannot be read; shut: the browser gives nothing out */
function look(key) {
  let raw = null; try { raw = localStorage.getItem(key); } catch (err) { return { save: null, shut: true }; }      // private mode
  if (!raw) return { save: null };
  try { const s = JSON.parse(raw); if (s === null) return { save: null }; if (typeof s === 'object' && !Array.isArray(s)) return { save: s }; } catch (err) { /* broken, see below */ }
  return { save: null, broken: raw };
}

/** The spot this device keeps for a landmark, before the game (and the cloud copy) is there */
export function spotIn(key, id, land) { return usable(clean(look(key).save).resume[id], land); }
/** A spot one can go on from. land: the mark of the road as it is now: a spot from another one would lie in a hillside or beside the way */
const usable = (r, land) => (r && r.index >= 0 && !(land && r.land && r.land !== land) ? r : null);

export function openSave({ key, api = null }) {
  let data = clean(look(key).save);
  let user = null; let dirty = false; let timer = null; let busy = false; let met = false;      // met: the copy on the server has been read and is part of ours
  const listeners = [];

  // The page around the game, or another tab, may have written its own fields since: those in the browser are the right ones, the engine never changes them
  const lookAgain = () => { const { save } = look(key); if (save) data = { ...strange(save), ...Object.fromEntries(Object.entries(data).filter(([k]) => !(k in strange(data)))), v: Math.max(data.v, clean(save).v) }; };
  const writeLocal = () => {
    try {
      const { broken } = look(key);
      if (broken) localStorage.setItem(`${key}.broken.${new Date().toISOString()}`, broken);      // cannot be read, but somebody may still save it. No room for the copy: nothing is written over it
      localStorage.setItem(key, JSON.stringify(data));
    } catch (err) { /* storage full or blocked */ }
  };
  const synced = `${key}.synced`; const marks = () => { try { return JSON.parse(localStorage.getItem(synced) || '{}'); } catch (err) { return {}; } };
  const mark = (s) => { try { const m = marksOf(s); if (Object.keys(m).length) localStorage.setItem(synced, JSON.stringify(m)); } catch (err) { /* storage full or blocked: the later copy counts */ } };

  const json = async (res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!(res.headers.get('content-type') || '').includes('json')) throw new Error('not JSON');
    return res.json();
  };
  const meet = async () => {
    const cloud = await json(await fetch(`${api}/save`, { credentials: 'same-origin' }));
    lookAgain(); data = mergeSaves(data, cloud.save, marks()); writeLocal(); met = true;
    if (same(data, cloud.save)) mark(data); else dirty = true;
  };
  let sent = Promise.resolve();
  const push = (keepalive = false) => {
    if (!user || !dirty || busy || (keepalive && !met)) return sent;      // never over a copy that was not read: leaving now, the next visit brings both together
    busy = true; dirty = false;
    sent = (async () => {
      try {
        if (!met) { await meet(); dirty = false; }
        const save = data;
        await json(await fetch(`${api}/save`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ save }), keepalive, credentials: 'same-origin' }));
        mark(save);
      } catch (err) { dirty = true; }
      busy = false;
    })();
    return sent;
  };
  const changed = () => {
    lookAgain(); data.updatedAt = new Date().toISOString();
    writeLocal();
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(push, 1500);
  };
  // Who is playing. Any failure (no server in local dev, offline, HTML instead of JSON) means guest.
  const ready = (async () => {
    if (api) try {
      const me = await json(await fetch(`${api}/me`, { credentials: 'same-origin' }));
      user = me.user || null;
    } catch (err) { user = null; }
    listeners.forEach((f) => f(user));
    if (user) { busy = true; try { await meet(); } catch (err) { dirty = true; } busy = false; if (met) push(); }
  })();

  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(timer); push(true); } });
  addEventListener('online', () => push());
  setInterval(() => push(), 60000)?.unref?.();              // retry after a failed push

  return {
    ready,
    get data() { return data; },
    get user() { return user; },
    onUser(f) { listeners.push(f); if (user) f(user); },
    hasStamp: (id) => Boolean(data.stamps[id]),
    addStamp(id) { if (data.stamps[id]) return false; data.stamps[id] = { at: new Date().toISOString() }; changed(); return true; },
    addPhoto(place) { data.photos = addPhoto(data.photos, place, new Date().toISOString()); changed(); },
    addEnding(id, seconds) {
      const e = data.endings[id] || { count: 0, firstAt: new Date().toISOString() };
      data.endings[id] = { ...e, count: (e.count || 0) + 1, firstAt: e.firstAt };
      if (Number.isFinite(seconds) && (!(id in data.bestTimes) || seconds < data.bestTimes[id])) data.bestTimes[id] = seconds;
      changed();
    },
    // index -1 marks the spot as cleared (restart or finished), so an older spot from another device does not come back
    getResume: (id, land) => usable(data.resume[id], land),
    setResume(id, { x, y, z, heading, index, id: step, step: sub = 0, played = 0, part, weather, scene, boat, ride, land }) {
      const prev = data.resume[id];
      if (prev && prev.index === index && prev.step === sub && prev.scene === (okWeather(scene) ? scene : undefined) && Math.hypot(prev.x - x, prev.z - z) < 1.5 && !(Math.abs(prev.y - y) >= 1.5) && !moved(prev.ride, ride) && prev.land === (okLand(land) ? land : undefined)) return;
      data.resume[id] = { ...strangeSpot(prev), x: +x.toFixed(2), ...(Number.isFinite(y) && { y: +y.toFixed(2) }), z: +z.toFixed(2), heading: +heading.toFixed(3), index, id: step, step: sub, played, ...(part && { part: true }), ...(okWeather(weather) && { weather }), ...(okWeather(scene) && { scene }), ...(okBoat(boat) && { boat: prev?.boat?.id === boat.id ? { ...prev.boat, off: undefined, ...boat } : boat }), ...(okRide(ride) && { ride }), ...(okLand(land) && { land }), at: new Date().toISOString() };
      changed();
    },
    clearResume(id) { data.resume[id] = { ...strangeSpot(data.resume[id]), x: 0, z: 0, heading: 0, index: -1, at: new Date().toISOString() }; changed(); },
    // sends what has changed now, after a push that is under way; keepalive: it also arrives if the page is left meanwhile
    flush: async (keepalive = false) => { clearTimeout(timer); await sent; await push(keepalive); },
  };
}
