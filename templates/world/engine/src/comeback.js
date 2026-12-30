// The graphics card can be taken away from a page in the middle of a game (its process in the browser dies, a phone needs the
// memory): three.js then stops drawing for good and only an empty canvas is left. The place of the player is kept, so the page
// starts afresh and the game goes on from there. Twice within five minutes: no third try by itself, the player is asked.
const SOON = 5 * 60 * 1000;

/** renderer: three's. key: the name under which the time is kept. busy(): something is open that does without the picture (the passport page). ask(reload): tells the player. */
export function comeBack(renderer, { key, busy = () => false, ask, reload = () => location.reload() }) {
  const before = renderer.onDeviceLost; let gone = false;
  const again = () => {
    if (document.visibilityState !== 'visible') { document.addEventListener('visibilitychange', again, { once: true }); return; }
    if (busy()) { setTimeout(again, 400); return; }
    let last = Date.now();                                          // no storage: ask, or it might go round for ever
    try { last = Number(sessionStorage.getItem(key)) || 0; sessionStorage.setItem(key, String(Date.now())); } catch { /* as above */ }
    if (Date.now() - last < SOON) ask(reload); else reload();        // leaving the page keeps the place (game.js: pagehide)
  };
  renderer.onDeviceLost = function (info) {
    before?.call(this, info);
    if (gone || info?.reason === 'destroyed') return;                // destroyed: given up on purpose
    gone = true; again();
  };
}

/** The address to load again: in a race with friends the room one is in, for ?room=new would open another one. */
export function addressOf(href, code) { const u = new URL(href); if (code && u.searchParams.has('room')) u.searchParams.set('room', code); return u.href; }

// What the saved place does not know: the car, bicycle or board one was on. Kept for this one time, and only used at the same spot.
const store = (f) => { try { return f(sessionStorage) ?? null; } catch { return null; } };
export const keepRide = (key, ride) => store((s) => (ride ? s.setItem(`${key}.ride`, JSON.stringify(ride)) : s.removeItem(`${key}.ride`)));
export function takeRide(key, { x, z }) {
  const r = store((s) => { const v = JSON.parse(s.getItem(`${key}.ride`)); s.removeItem(`${key}.ride`); return v; });
  return r && typeof r.id === 'string' && Math.hypot(r.x - x, r.z - z) < 5 ? r : null;
}
/** Were the graphics lost before in this tab? Then a page without any is no matter of settings: a browser that lost them twice may give none until it is opened again. */
export const lostBefore = (key) => store((s) => s.getItem(key)) !== null;
