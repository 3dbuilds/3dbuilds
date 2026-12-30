// What stands in a player's save, and how two copies of it become one. Nothing here touches the browser: save-store.js reads, writes and sends.
//   { v, stamps, photos, bestTimes, endings, resume, updatedAt }
// The save may belong to a whole website, with an album or other things in it that this engine knows nothing about. The rules for those:
//   - a field that is not known here stays exactly as it is: at the top, in a stamp, a photo, an ending, in a spot (resume) and its boat
//   - two copies that differ in such a field: whoever changed it since both were last the same is right (`marks`); if that cannot be told, or both did,
//     the copy with the later updatedAt. A field that only one of them has is kept
//   - a field that is known here and has something else in it than it should is thrown away. That a field is kept says nothing about its neighbours
const KNOWN = ['v', 'stamps', 'photos', 'bestTimes', 'endings', 'resume', 'updatedAt'];
const SPOT = ['x', 'z', 'heading', 'index', 'at', 'id', 'step', 'played', 'y', 'boat', 'ride', 'land', 'part', 'weather', 'scene'];
const BOAT = ['id', 'at', 'side', 'off'];
const isThing = (o) => Boolean(o) && typeof o === 'object' && !Array.isArray(o);
const without = (o, names) => Object.fromEntries(Object.entries(o).filter(([k]) => !names.includes(k)));
const pick = (o, ok) => Object.fromEntries(isThing(o) ? Object.entries(o).filter(([, v]) => ok(v)) : []);
const first = (...times) => times.filter(Boolean).sort()[0];
const time = (s) => { const t = s ? new Date(s).getTime() : NaN; return Number.isNaN(t) ? -Infinity : t; };

export const blank = () => ({ v: 1, stamps: {}, photos: [], bestTimes: {}, endings: {}, resume: {}, updatedAt: null });
/** Everything at the top of a save that the engine does not know */
export const strange = (s) => (isThing(s) ? without(s, KNOWN) : {});
/** The same of a spot: these stay when the player walks on and the spot is written anew */
export const strangeSpot = (r) => (isThing(r) ? without(r, SPOT) : {});

// where the player stood on each trail and which goal was next, so the game continues there next time
const okResume = (r) => isThing(r) && [r.x, r.z, r.heading].every(Number.isFinite) && Number.isInteger(r.index) && r.index >= -1 && typeof r.at === 'string';
// the name a place gives to the weather of a run: one short word. Optional: most saves have none
export const okWeather = (w) => typeof w === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,19}$/.test(w);
// seated in a guided vehicle (guided.js): which one, and how far along its line
export const okBoat = (b) => isThing(b) && okWeather(b.id) && Number.isFinite(b.at) && b.at >= 0;
// a car or bicycle: which one, was the player on it, where it stands, [x, z, yaw]. land: the mark of the road it was saved on (left.js)
export const okRide = (r) => isThing(r) && okWeather(r.id) && (r.at === undefined || (Array.isArray(r.at) && r.at.length === 3 && r.at.every(Number.isFinite)));
export const okLand = (l) => typeof l === 'string' && /^[a-z0-9]{1,12}$/.test(l);
// keeps the step's name, its sub-step and the time played: without them a reload puts the player back on step 1
function cleanResume(r) {
  const o = { ...strangeSpot(r), x: r.x, z: r.z, heading: r.heading, index: r.index, at: r.at };
  if (typeof r.id === 'string') o.id = r.id;
  if (Number.isInteger(r.step) && r.step >= 0) o.step = r.step;
  if (Number.isFinite(r.played) && r.played >= 0) o.played = r.played;
  if (Number.isFinite(r.y)) o.y = r.y;            // which level, where a place has two
  if (okBoat(r.boat)) o.boat = { ...without(r.boat, BOAT), id: r.boat.id, at: r.boat.at, side: Number.isFinite(r.boat.side) ? r.boat.side : 0, ...(r.boat.off === true && { off: true }) };      // off: left standing there
  if (okRide(r.ride)) o.ride = { id: r.ride.id, ...(r.ride.on === true && { on: true }), ...(r.ride.at && { at: r.ride.at }) };
  if (okLand(r.land)) o.land = r.land;
  if (r.part === true) o.part = true;             // the run began part-way (?at=): its time is no trail time
  if (okWeather(r.weather)) o.weather = r.weather;   // the run's weather, where a place has any
  if (okWeather(r.scene)) o.scene = r.scene;         // which of its scenes, where a place has several (a word like the weather's)
  return o;
}

export function clean(s) {
  const o = blank(); if (!isThing(s)) return o;
  Object.assign(o, strange(s));
  if (Number.isFinite(s.v) && s.v > 1) o.v = s.v;      // written by something newer than this engine: it stays what it is
  o.stamps = pick(s.stamps, isThing); o.endings = pick(s.endings, isThing); o.bestTimes = pick(s.bestTimes, Number.isFinite);
  if (Array.isArray(s.photos)) o.photos = s.photos.filter((p) => isThing(p) && p.at);
  o.resume = Object.fromEntries(Object.entries(pick(s.resume, okResume)).map(([k, r]) => [k, cleanResume(r)]));
  o.updatedAt = s.updatedAt || null;
  return o;
}

// one text for the same contents, in whatever order the names stand
const sorted = (v) => (Array.isArray(v) ? v.map(sorted) : isThing(v) ? Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)]) : v);
const text = (v) => JSON.stringify([isThing(v), sorted(v)]);
export const same = (a, b) => text({ ...clean(a), updatedAt: 0 }) === text({ ...clean(b), updatedAt: 0 });

/** A short number for every strange field: kept after both copies were the same, it tells later which of them has changed */
export function marksOf(s) {
  return Object.fromEntries(Object.entries(strange(s)).map(([k, v]) => { let h = 2166136261; let g = 5381; for (const c of text(v)) { const n = c.codePointAt(0); h = Math.imul(h ^ n, 16777619); g = (Math.imul(g, 33) + n) | 0; } return [k, `${(h >>> 0).toString(36)}-${(g >>> 0).toString(36)}`]; }));
}

// Union of stamps and photos, earliest stamp date, best (lowest) times, highest ending counts. The strange fields: see the top.
export function mergeSaves(a, b, marks = {}) {
  a = clean(a); b = clean(b); const newer = time(b.updatedAt) > time(a.updatedAt) ? b : a; const older = newer === a ? b : a;
  const o = { ...blank(), ...strange(older), ...strange(newer), v: Math.max(a.v, b.v) };
  const [was, is] = [marksOf(older), marksOf(newer)]; for (const k of Object.keys(was)) if (k in is && is[k] !== was[k] && marks?.[k] === is[k]) o[k] = older[k];      // the newer copy still has the old one
  for (const src of [older, newer]) {
    for (const [k, v] of Object.entries(src.stamps)) { const cur = o.stamps[k]; const at = first(cur?.at, v.at); o.stamps[k] = { ...cur, ...v, ...(at && { at }) }; }
    for (const [k, v] of Object.entries(src.bestTimes)) if (!(k in o.bestTimes) || v < o.bestTimes[k]) o.bestTimes[k] = v;
    for (const [k, v] of Object.entries(src.endings)) {
      const cur = o.endings[k];
      const firstAt = first(cur?.firstAt, v.firstAt); o.endings[k] = cur ? { ...cur, ...v, count: Math.max(cur.count || 0, v.count || 0), ...(firstAt && { firstAt }) } : v;
    }
    // the latest spot wins, on whichever device it was, as one whole record (its weather belongs to that run and is never
    // taken from the other copy); a cleared spot (restart, finished) has index -1. Only what is strange in the other one is added
    for (const [k, r] of Object.entries(src.resume)) { const cur = o.resume[k]; const [last, first] = !cur || r.at >= cur.at ? [r, cur] : [cur, r]; o.resume[k] = { ...strangeSpot(first), ...last }; }
  }
  const seen = new Map();
  for (const p of [...older.photos, ...newer.photos]) { const id = `${p.place}|${p.at}`; seen.set(id, { ...seen.get(id), ...p }); }
  o.photos = [...seen.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  o.updatedAt = newer.updatedAt || older.updatedAt || null;
  return o;
}

/** A photo of the game's own is only its place and its time. The oldest of these go when a place has more than `most`; a photo with anything else in it, or of another place, is never touched */
export function addPhoto(photos, place, at, most = 200) {
  const all = [...photos, { place, at }]; const own = all.filter((p) => p.place === place && Object.keys(p).every((k) => k === 'place' || k === 'at')); const out = new Set(own.slice(0, Math.max(0, own.length - most)));
  return all.filter((p) => !out.has(p));
}
