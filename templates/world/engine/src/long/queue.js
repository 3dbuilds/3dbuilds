// Which blocks of a long way are wanted, in what order they are fetched, and when they go. No imports, no page: time and network come from outside.

/** The block at `run` metres along the road. Its very end, and whatever lies beyond, belongs to the last one */
export const blockAt = (blocks, run) => (run >= blocks[blocks.length - 1].to ? blocks.length - 1 : Math.max(0, blocks.findIndex((b) => run < b.to)));

/** The blocks wanted now, most urgent first. run: metres along the road, speed: metres a second, slow: seconds one block takes to arrive, seen(k): metres to its nearest square.
 *  close: metres within which a piece beside the player is wanted though it is far along the road.
 *  weigh(k) and budget: what the wanted blocks may weigh together (triangles, say); the one underfoot and the next are always wanted, however heavy. */
export function wanted(blocks, { run, speed = 0, slow = 0, max = 3, least = 250, close = 120, seen = () => Infinity, weigh = () => 0, budget = Infinity }) {
  const at = blockAt(blocks, run); const far = Math.max(least, speed * 20, speed * slow * 2); const list = [at];
  for (let k = at + 1; k < blocks.length && blocks[k].from - run < far; k++) list.push(k);
  if (at > 0 && run - blocks[at].from < 60) list.splice(1, 0, at - 1);                     // just past a border: what lies behind is still underfoot
  // a road that turns back on itself: blocks beside the player, though far along the road
  const beside = blocks.map((_, k) => [seen(k), k]).filter(([d, k]) => d < close && !list.includes(k)).sort((a, b) => a[0] - b[0]); for (const [, k] of beside) list.push(k);
  const out = []; let all = 0; for (const k of list) { all += weigh(k); if (out.length >= max || (out.length > 1 && all > budget)) break; out.push(k); } return out;
}

const WAIT = [2, 5, 10, 20];      // seconds before another try; from then on every 20
/** fetchPart(k, part) → a promise. parts in order: the ground first. One at a time; what is wanted most goes first; a failure never holds up the others. */
export function createQueue({ parts = ['ground', 'things'], fetchPart, now = () => performance.now() / 1000, later = (f, s) => setTimeout(f, s * 1000), onPart, onError = () => {} }) {
  const state = new Map(); let list = []; let busy = false; let slow = 0; let set = false;
  const of = (k) => { if (!state.has(k)) state.set(k, { done: 0, tries: 0, not: 0 }); return state.get(k); };
  const next = () => {
    if (busy) return; const t = now();
    // the ground of every wanted block before the trees of the first
    for (let p = 0; p < parts.length; p++) for (const k of list) { const s = of(k); if (s.done !== p) continue; if (s.not > t) continue; busy = true; const began = t;
      Promise.resolve().then(() => fetchPart(k, parts[p])).then((data) => { busy = false; const mine = state.get(k); if (mine !== s) return next(); s.done = p + 1; s.tries = 0; const took = now() - began; s.took = (s.took || 0) + took; if (s.done === parts.length) { slow = slow ? slow * 0.6 + s.took * 0.4 : s.took; } onPart(k, parts[p], data); return next(); },
        (e) => { busy = false; const wait = WAIT[Math.min(s.tries, WAIT.length - 1)]; s.tries += 1; s.why = `${parts[p]}: ${e.message || e}`; s.failed = now(); s.not = s.failed + wait; onError(k, parts[p], e, wait); later(next, wait + 0.01); next(); }); return; }
  };
  return {
    /** the player is about to reach a place that is not here: 2 seconds between two tries, however often it went wrong before */
    hurry() { for (const k of list) { const s = of(k); if (s.not) s.not = Math.min(s.not, s.failed + WAIT[0]); } next(); },
    want(l) { list = l; set = true; next(); }, forget(k) { state.delete(k); }, get slow() { return slow; },
    /** 'here', 'coming', or 'failed' (the last try went wrong; it is tried again by itself) */
    state: (k) => { const s = state.get(k); return s?.done === parts.length ? 'here' : s?.tries ? 'failed' : 'coming'; }, why: (k) => state.get(k)?.why,
    has: (k, part = parts[parts.length - 1]) => (state.get(k)?.done || 0) > parts.indexOf(part), get idle() { return set && !busy && list.every((k) => of(k).done === parts.length); },
  };
}

/** How much of its speed a rider keeps while the ground ahead is still on its way: 1 with 60 metres to go, 0 with 12, falling as when one brakes evenly, so that
 *  it does come to a stand and does not creep. last: it is the end of the road, not of what is here. */
export const brake = (ahead, last = false) => (last ? 1 : Math.sqrt(Math.min(1, Math.max(0, (ahead - 12) / 48))));

/** The clock waits only while the player really stands before ground that is not here. Not while the line is merely slow, nor for one who stops elsewhere: nobody gets a better time by
 *  pulling the plug. Returns the milliseconds to put onto the start of the clock. */
export const waited = ({ dt, share, speed, ahead }) => (share < 0.05 && speed < 0.4 && ahead < 16 ? dt * 1000 : 0);

/** The slowest frame of every change of blocks, for checks. begin(k, what): block k is 'put' in or 'drop'ped; frame(t, busy): every frame, t in milliseconds, busy(k): still being set up.
 *  A change lasts until a second after its last piece, for a picture card often stumbles just afterwards. changes(): [{ block, what, ms, done }], the last hundred. */
export function createWatch() {
  const all = []; let last = null;
  return {
    begin(block, what) { all.push({ block, what, ms: 0, until: null, done: false }); if (all.length > 100) all.shift(); },
    frame(t, busy = () => false) { const ms = last === null ? 0 : t - last; last = t; for (const c of all) { if (c.done) continue; c.ms = Math.max(c.ms, ms); if (c.what === 'put' && busy(c.block)) c.until = null; else if (c.until === null) c.until = t + 1000; else if (t >= c.until) c.done = true; } },
    /** the page was hidden: that gap is no slow frame */
    skip() { last = null; },
    changes: () => all.map(({ block, what, ms, done }) => ({ block, what, ms: Math.round(ms * 10) / 10, done })),
  };
}
