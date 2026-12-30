// The hours of a landmark that is made of several scenes (place.scenes): a cut to another hour, or a slow change to it while one plays on.
//   go(name)            there at once
//   go(name, seconds)   the sun wanders there, the shorter way round; the landmark hears how far it is and can light its lamps one by one
// `sun(name)` gives { el, az } in degrees, or null for a scene that does not exist. `set(el, az)` moves the sun.
// `tell(name, share, from)` is called once with share 1 for a cut, and on every frame with 0..1 for a slow change; the last call always has 1.
const ease = (t) => t * t * (3 - 2 * t);

export function createHours({ sun, set, tell = () => {} }) {
  let now = null; let el = 0; let az = 0; let way = null;
  const put = (e, a) => { el = e; az = a; set(e, a); };
  const go = (name, seconds = 0) => {
    const to = sun(name); if (!to || (name === now && !(way && !seconds))) return false;      // asked for again without seconds, a slow change is brought to its end
    const from = name === now ? way.from : now; now = name;
    if (seconds > 0 && from) { way = { from, el, az, by: ((to.az - az + 540) % 360) - 180, to, t: 0, seconds }; tell(name, 0, from); return true; }
    way = null; put(to.el, to.az); tell(name, 1, from); return true;
  };
  const update = (dt) => {
    if (!way) return;
    way.t = Math.min(way.seconds, way.t + dt); const over = way.t >= way.seconds; const k = ease(way.t / way.seconds); const w = way; if (over) way = null;
    if (over) put(w.to.el, w.to.az); else put(w.el + (w.to.el - w.el) * k, w.az + w.by * k);
    tell(now, over ? 1 : k, w.from);
  };
  return { go, update, now: () => now, changing: () => Boolean(way) };
}
