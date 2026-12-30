// The way of a guided vehicle (a boat, a sledge, a cable car, a car with a driver): along one line, with stretches
// where somebody else drives and stretches where the player does, and with stops that wait for something. Numbers only,
// no imports, so it can be tested in Node. What it looks like is in guided.js.
//
// path [[x, y, z], ...]                       the middle of the way, y is the surface it moves on (the water)
// legs [{ to, cruise, drive, side }]          up to `to` metres: metres a second, 'auto' (forward and back only make it a little faster
//                                             or slower) or 'push' (it moves only while the player pushes), metres of room to each side
// lead: metres                                it is pulled by something this far ahead (middle to middle) that keeps to the line itself: a sled
//                                             behind a snowmobile swings out to the side on its pole, see `ahead`
// stops [{ at, until }]                       it slows down and waits at `at` metres until release(until)
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createCourse({ path, legs, stops = [], gain = 0.45, brake = 0.4, lead = 0 }) {
  const run = [0]; for (let i = 1; i < path.length; i++) run.push(run[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
  const length = run[run.length - 1];
  const point = (s) => {
    s = clamp(s, 0, length); let a = 0; let b = run.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (run[m] <= s) a = m; else b = m; }
    const k = (s - run[a]) / Math.max(1e-6, run[b] - run[a]); const p = path[a]; const q = path[b]; return [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * k);
  };
  // the way it points: from a little behind to a little ahead, so it swings round a corner of the line instead of snapping
  const yawAt = (s, back = 1.5, ahead = 3.5) => {
    const p = point(s - back); const q = point(s + ahead); const dx = q[0] - p[0]; const dz = q[2] - p[2]; return Math.hypot(dx, dz) < 1e-6 ? 0 : Math.atan2(-dx, -dz);
  };
  const open = new Set(); const S = { s: 0, speed: 0, side: 0, slide: 0, waiting: null, ended: false, hold: false };       // hold: the player wants it to stand still
  const width = (leg) => Math.min(leg.side ?? 0, lead ? lead * 0.6 : Infinity);      // on a pole it cannot swing out further than about 37 degrees
  const legAt = (s) => legs.find((l) => s < l.to) || legs[legs.length - 1];
  const nextStop = (s) => stops.filter((x) => !open.has(x.until) && x.at > s - 0.3).sort((a, b) => a.at - b.at)[0] || null;
  // input: y 1 forward, -1 back; x 1 right. Returns what happened in this step: { stopped: id } once when it comes to rest at a stop, { ended: true } once at the end
  const step = (dt, { x = 0, y = 0 } = {}) => {
    const leg = legAt(S.s); const stop = nextStop(S.s); const goal = stop ? Math.min(stop.at, length) : length; const room = Math.max(0, goal - S.s);
    let want = leg.drive === 'push' ? (y > 0.1 ? leg.cruise * Math.max(0.5, y) : 0) : leg.cruise * (y > 0.1 ? 1.25 : y < -0.1 ? 0.45 : 1);
    want = S.hold ? 0 : Math.min(want, Math.sqrt(2 * brake * room));
    // let go, a boat glides on for a long while; pulling back brakes it
    const slow = leg.drive === 'push' && y > -0.1 && want < S.speed && room > S.speed * S.speed / (2 * brake) + 0.2 ? 0.12 : brake * 1.6;
    S.speed += clamp(want - S.speed, -(S.hold ? Math.max(slow, leg.cruise / 3) : slow) * dt, gain * dt); if (S.speed < 0.004 && want < 0.03) S.speed = 0;
    S.s = Math.min(goal, S.s + S.speed * dt);
    // to the side only while it moves, and never further than there is water
    const pull = clamp(x, -1, 1) * 0.55 * Math.min(1, S.speed / 0.8); S.slide += (pull - S.slide) * Math.min(1, dt * 1.6);
    const limit = width(leg); let side = S.side + S.slide * dt; if (Math.abs(side) > limit) { side = Math.abs(S.side) > limit ? S.side + clamp(Math.sign(S.side) * limit - S.side, -0.4 * dt, 0.4 * dt) : Math.sign(side) * limit; S.slide = 0; }
    S.side = side;
    const out = {};
    if (room < 0.06 || S.s >= goal - 1e-6) {
      S.speed = 0; if (stop && S.waiting !== stop.until) { S.waiting = stop.until; out.stopped = stop.until; } else if (!stop && !S.ended) { S.ended = true; out.ended = true; }
    }
    return out;
  };
  // where it is: the middle of it, and the way it points
  const pose = () => { const p = point(S.s); const yaw = yawAt(S.s); return { x: p[0] + Math.cos(yaw) * S.side, y: p[1], z: p[2] - Math.sin(yaw) * S.side, yaw: yaw - S.slide * 0.22 }; };
  // with `lead`: where the middle of the thing in front is, and which way the one behind points: along the pole between them
  const beyond = (s) => { const p = point(s); const over = s - length; if (over <= 0) return p; const yaw = yawAt(length); return [p[0] - Math.sin(yaw) * over, p[1], p[2] - Math.cos(yaw) * over]; };
  const ahead = () => {
    const here = pose(); const swing = Math.asin(clamp(S.side / lead, -1, 1)); const p = beyond(S.s + lead * Math.cos(swing));
    return { x: p[0], y: p[1], z: p[2], yaw: yawAt(Math.min(length, S.s + lead)), pole: Math.atan2(-(p[0] - here.x), -(p[2] - here.z)) };
  };
  return {
    ahead, S, length, point, yawAt, step, pose, leg: () => legAt(S.s),
    release(id) { open.add(id); if (S.waiting === id) S.waiting = null; },
    // put it somewhere (a saved spot): every stop behind it counts as done
    place(s, side = 0) { S.s = clamp(s, 0, length); S.side = side; S.slide = S.speed = 0; S.waiting = null; S.ended = S.hold = false; for (const x of stops) if (x.at < S.s - 0.3) open.add(x.until); },
    restart() { open.clear(); S.s = S.side = S.slide = S.speed = 0; S.waiting = null; S.ended = S.hold = false; },
  };
}
