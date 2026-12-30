// The ghost: one's own best run, ridden again beside one. Kept in this browser only. Times from a room and times alone are measured from different moments and never meet (gates.js, KINDS).
//   const rec = createRecorder(); rec.add(state, seconds since the start); keepBest(store, key, rec, time) → true if it was the best so far
//   const g = loadGhost(store, key) → { time, at(seconds) → a rider's state, null when it is over }
import { pack, SIZE, turnTo, unpack } from './wire.js';

const STEP = 0.2; const LONGEST = 1200;      // seconds between two notes; seconds a run may last to be kept
/** A course that was changed has other times: its metres are part of the name */
export const ghostKey = (game, race, kind) => `race.ghost.${game}.${[race.start || 0, ...(race.gates || []), race.finish].join('-')}.${kind}`;
// a frame comes a little after the moment it is noted for: where one was at that moment is a little further back
export function createRecorder() { const notes = []; return { add(state, t) { if (t < 0 || t > LONGEST || t < notes.length * STEP) return; const n = Math.floor(t / STEP); while (notes.length <= n) { const late = Math.min(0.1, t - notes.length * STEP); notes.push({ ...state, x: state.x + Math.sin(state.yaw) * state.v * late, z: state.z + Math.cos(state.yaw) * state.v * late, run: state.run - state.v * late, t: Math.round(notes.length * STEP * 1000) }); } }, notes, clear() { notes.length = 0; } }; }
const text = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function keepBest(store, key, notes, time) {
  if (!(time > 0) || notes.length < 5) return false; const had = loadGhost(store, key); if (had && had.time <= time) return false; const all = new Uint8Array(notes.length * (1 + SIZE)); notes.forEach((n, i) => all.set(new Uint8Array(pack(n)), i * (1 + SIZE)));
  try { store.setItem(key, JSON.stringify({ v: 1, time, step: STEP, run: text(all) })); return true; } catch { return false; }      // no room, or storage is blocked: no ghost, and nothing else is lost
}
export function loadGhost(store, key) {
  let list; let time; try { const o = JSON.parse(store.getItem(key)); if (o?.v !== 1 || !(o.time > 0) || o.step !== STEP) return null; time = o.time; const b = bytes(o.run); if (!b.length || b.length % (1 + SIZE)) return null; list = Array.from({ length: b.length / (1 + SIZE) }, (_, i) => unpack(b.slice(i * (1 + SIZE), (i + 1) * (1 + SIZE)).buffer)); if (list.some((n) => !n)) return null; } catch { return null; }
  const get = (i) => list[Math.min(list.length - 1, Math.max(0, i))];
  // a curve through the notes, so that five a second look like riding
  const curve = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3);
  return { time, at(t) { if (t > time + 0.5 || t > list.length * STEP) return null; const f = Math.max(0, t) / STEP; const i = Math.floor(f); const u = f - i; const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]; const mix = (k) => b[k] + (c[k] - b[k]) * u; return { ...b, x: curve(a.x, b.x, c.x, d.x, u), y: curve(a.y, b.y, c.y, d.y, u), z: curve(a.z, b.z, c.z, d.z, u), yaw: b.yaw + turnTo(b.yaw, c.yaw) * u, v: mix('v'), lean: mix('lean'), run: mix('run'), how: b.act === c.act && c.how >= b.how ? mix('how') : b.how }; } };
}
