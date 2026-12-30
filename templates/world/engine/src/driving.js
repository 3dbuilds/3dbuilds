// How a car drives: numbers only, no imports, so it can be tested in Node. What it looks like is in car.js.
//
// speed, top, back: metres a second, at ease, at most, in reverse       up: seconds to `speed`; from there to `top` it gains slowly
// brake: seconds from `top` to a stop       grip: the most it takes sideways, in g       turn: the circle of the outer front wheel, metres
// base, track, wheel: wheelbase, width between the wheels, radius of a wheel
// assist: 0..1 how much it holds the lane by itself while the hand is off the wheel       ease: it slows down for the bends ahead by itself
// road: { points: [[x, y, z], ...],     the middle line, one point every few metres
//         half,                         how far the middle of the car may be from that line
//         lane,                         the middle of a lane, metres from the line; traffic keeps right
//         rails: [[from, to, half, side]] }   in metres along the line: a railing to scrape along, instead of a soft edge. side 1 right, -1 left; left out: a bridge, both sides
// areas: [[[x, z], ...], ...]           level places beside the road where it may go too (a car park)
// Heading 0 looks to -z and grows to the left, as for the traveler.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const G = 9.8;
const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// the road by metres along it, asked for the spot nearest to a point
export function createRoad({ points, half = 3, lane = 1.8, rails = [] }) {
  const run = [0]; for (let i = 1; i < points.length; i++) run.push(run[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][2] - points[i - 1][2]));
  const length = run[run.length - 1]; let last = -1;
  const at = (s) => {
    s = clamp(s, 0, length); let a = 0; let b = run.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (run[m] <= s) a = m; else b = m; }
    const k = (s - run[a]) / Math.max(1e-6, run[b] - run[a]); const p = points[a]; const q = points[b]; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  };
  // the way it runs, over a few metres, so the corners of the line do not show
  const yaw = (s, reach = 3) => { const p = at(s - reach); const q = at(s + reach); return Math.atan2(-(q[0] - p[0]), -(q[2] - p[2])); };
  // how sharply it bends: 1 / radius, to the left positive
  const bend = (s, reach = 8) => { const a = Math.max(0, s - reach); const b = Math.min(length, s + reach); return turnTo(yaw(a), yaw(b)) / Math.max(1, b - a); };
  // side: metres to the right of the line, going along it. Near where it was asked last time first: a long road has thousands of points
  const near = (x, z) => {
    const look = (from, to) => { let best = { d: Infinity }; for (let i = Math.max(0, from); i < Math.min(points.length - 1, to); i++) { const [ax, , az] = points[i]; const l = run[i + 1] - run[i] || 1e-6; const ux = (points[i + 1][0] - ax) / l; const uz = (points[i + 1][2] - az) / l; const f = clamp((x - ax) * ux + (z - az) * uz, 0, l); const dx = x - ax - ux * f; const dz = z - az - uz * f; const d = Math.hypot(dx, dz); if (d < best.d) best = { d, i, s: run[i] + f, side: dz * ux - dx * uz }; } return best; };
    let r = last < 0 ? null : look(last - 25, last + 26); if (!r || r.d > 12) r = look(0, points.length); last = r.i;
    return { s: r.s, side: r.side, off: r.d, y: at(r.s)[1] };      // off: the distance to the line, past its ends too
  };
  // side: metres to the right of the line, or left of it below 0. Without it only what has a railing on both sides counts, a bridge
  const width = (s, side = 0) => { const r = rails.find(([a, b, , only]) => s >= a && s <= b && (!only || only === Math.sign(side))); return { half: r ? r[2] : half, rail: Boolean(r) }; };
  return { length, lane, at, yaw, bend, near, width, widest: Math.max(half, ...rails.map((r) => r[2])) };
}

export const within = (corners, x, z) => { let c = false; for (let i = 0, j = corners.length - 1; i < corners.length; j = i++) { const [ax, az] = corners[i]; const [bx, bz] = corners[j]; if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c; } return c; };

export function createDrive({ speed = 12.5, top = 19.5, back = 2.8, up = 4, brake = 3, coast = 0.6, grip = 0.35, turn = 5, base = 2.45, track = 1.36, wheel = 0.31, assist = 0.85, ease = true, road = null, areas = [] } = {}) {
  const way = road && (road.near ? road : createRoad(road)); const tight = Math.sqrt(Math.max(1, turn * turn - base * base)) - track / 2;      // the circle of the middle of the rear axle
  const S = { x: 0, z: 0, yaw: 0, v: 0, hand: 0, bow: 0, steer: 0, roll: 0, dive: 0, lean: 0, scrape: 0, edge: 0, way: null, dir: 1, lot: false }; let rest = 0;
  const sharpest = (v) => Math.min(1 / tight, (grip * G) / Math.max(0.1, v * v));
  // the fastest the bends allow that it could still brake for
  const allowed = (w, dir, v) => {
    let m = Infinity; const soft = (top / brake) * 0.45; const far = (v * v) / (2 * soft) + 12;
    for (let d = 0; d <= far; d += 6) { const k = Math.abs(way.bend(w.s + dir * d)); if (k > 1e-3) m = Math.min(m, Math.sqrt((grip * G * 0.88) / k + 2 * soft * Math.max(0, d - 6))); }
    return Math.min(m, Math.sqrt(2 * soft * Math.max(0, (dir > 0 ? way.length - w.s : w.s) - 4)) + 0.8);      // and the end of the road
  };
  // share: how much of `top` it may do here; below 1 it brakes by itself (a road whose ground is still on its way)
  const step = (dt, { x = 0, y = 0 } = {}, { share = 1 } = {}) => {
    const w = way ? way.near(S.x, S.z) : null; S.way = w; S.lot = areas.some((a) => within(a, S.x, S.z)); let onRoad = false; let along = 0; S.edge = 0;
    if (w) { onRoad = w.off <= (way.widest ?? way.width(w.s, w.side).half) + 0.3; const t = way.yaw(w.s); if (S.v > 0.5 || !S.dir) S.dir = Math.cos(turnTo(t, S.yaw)) >= 0 ? 1 : -1; along = S.dir > 0 ? t : t + Math.PI; }
    const dir = S.dir;
    // ---- faster and slower. S brakes; standing still and held on, it goes back
    const stop = top / brake; const gain = speed / up; const began = S.v;
    if (S.v > 0.05 || (S.v >= 0 && y >= -0.1)) {
      if (y < -0.1) { S.v = Math.max(0, S.v + stop * y * dt); rest = 0; }
      else if (y > 0.1) { const cap = Math.min(top, ease && onRoad ? allowed(w, dir, S.v) : Infinity); const a = S.v < speed ? gain : gain * 0.4 * (1 - (S.v - speed) / Math.max(0.1, top - speed) * 0.7); if (S.v > cap) S.v = Math.max(cap, S.v - stop * 0.5 * dt); else S.v = Math.min(cap, S.v + a * Math.max(0.35, y) * dt); }
      else S.v = Math.max(0, S.v - coast * dt);
    } else if (y < -0.1) { rest += dt; if (rest > 0.3) S.v = Math.max(-back, S.v - gain * 0.6 * -y * dt); }
    else { S.v = Math.min(0, S.v + (y > 0.1 ? stop : coast * 3) * dt); rest = 0; }
    if (share < 1 && S.v > top * share) S.v = Math.min(S.v, Math.max(top * share, began - stop * dt));
    // ---- the wheel: quick to come back, slower at speed, so a tap is a small correction
    const want = clamp(x, -1, 1); S.hand += clamp(want - S.hand, -1, 1) * Math.min(1, dt * (Math.abs(want) < Math.abs(S.hand) ? 7 : 4.5 - 1.5 * clamp(S.v / top, 0, 1)));
    let hand = S.hand; const most = sharpest(Math.abs(S.v)); let bow = -hand * most;
    if (onRoad && S.v > 1.5) {
      const off = turnTo(along, S.yaw); const { half } = way.width(w.s, w.side); const side = w.side * dir;                        // metres to the right of the middle, the way it drives
      // near the edge the wheel gives way outwards and turns in by itself; not at walking pace, or nobody could turn round on the road
      const out = clamp((Math.abs(side) - (half - 1)) / 1, 0, 1) * clamp((S.v - 2.5) / 3, 0, 1); const outward = Math.sign(side) * hand > 0; if (out > 0 && outward && !S.lot) { bow *= 1 - out; hand *= 1 - out; } S.edge = S.lot ? 0 : out;
      if (Math.abs(off) < 1.1 && !(S.lot && Math.abs(hand) > 0.05)) {
        const L = 5 + S.v * 0.75; const s = w.s + dir * L; const p = way.at(s); const t = way.yaw(s); const more = Math.max(0, s - way.length, -s); p[0] -= Math.sin(t) * dir * more; p[2] -= Math.cos(t) * dir * more; const o = way.lane * dir;
        const gx = p[0] + Math.cos(t) * o - S.x; const gz = p[2] - Math.sin(t) * o - S.z; const hold = (2 * Math.sin(turnTo(S.yaw, Math.atan2(-gx, -gz)))) / Math.max(3, Math.hypot(gx, gz));
        const k = Math.max(assist * (1 - Math.min(1, Math.abs(hand) * 1.6)), out * 0.9) * clamp((S.v - 1.5) / 2, 0, 1); bow += clamp(hold * k, -most, most);
        // the road's own bend is steered along with, so the hand only adds to it
        bow += way.bend(w.s + dir * S.v * 0.25) * dir * assist * 0.6 * Math.min(1, Math.abs(hand) * 1.6) * clamp((S.v - 1.5) / 2, 0, 1);
      }
    }
    S.bow = clamp(bow, -most, most); S.steer = Math.atan(base * S.bow);
    // ---- the rear axle rolls straight ahead, the front one leads it round
    const h = base / 2; let rx = S.x + Math.sin(S.yaw) * h; let rz = S.z + Math.cos(S.yaw) * h; rx -= Math.sin(S.yaw) * S.v * dt; rz -= Math.cos(S.yaw) * S.v * dt; S.yaw += S.v * S.bow * dt;
    const nx = rx - Math.sin(S.yaw) * h; const nz = rz - Math.cos(S.yaw) * h; S.roll += (S.v / wheel) * dt; const was = S.v0 ?? S.v; S.v0 = S.v;
    // ---- where it may not go: on the road it is set back to the edge and turned along it; elsewhere it slides along the edge of the place
    S.scrape = Math.max(0, S.scrape - dt * 4); const lot = areas.some((a) => within(a, nx, nz)); const q = way ? way.near(nx, nz) : null; const { half, rail } = q ? way.width(q.s, q.side) : { half: Infinity, rail: false };
    if (!way && !areas.length) { S.x = nx; S.z = nz; } else if (lot || (q && q.off <= half)) { S.x = nx; S.z = nz; }
    else if (w && !S.lot && !onRoad) { if (q.off <= w.off + 1e-4) { S.x = nx; S.z = nz; S.v = clamp(S.v, -2, 4); } else { S.v = 0; S.edge = 1; } }      // left standing outside of both: any way that brings it nearer to the road is open
    else if (onRoad && (q.s <= 0 || q.s >= way.length)) { S.v -= S.v * Math.min(1, dt * 8); if (Math.abs(S.v) < 1) S.v = 0; S.edge = 1; }      // the end of the road: it just stops
    else if (onRoad) {
      const p = way.at(q.s); const t = way.yaw(q.s); const e = Math.min(q.off, Math.max(half, w.off - dt * 1.5)) / q.off; S.x = p[0] + (nx - p[0]) * e; S.z = p[2] + (nz - p[2]) * e;      // straight back towards the line: outside a corner of the line many spots share one nearest point, and set beside that one it would stand still. Where the edge comes nearer, at a railing, it is led in
     
      const go = Math.cos(turnTo(t, S.yaw)) >= 0 ? t : t + Math.PI; const into = turnTo(S.yaw, go) + Math.sign(q.side) * (go === t ? 1 : -1) * 0.03; S.yaw += into * Math.min(1, dt * (rail ? 7 : 4) * clamp((Math.abs(S.v) - 1) / 3, 0, 1)); S.v -= S.v * Math.min(1, dt * (rail ? 1.6 : 0.8) * (0.4 + Math.abs(into) * 3)); if (rail) S.scrape = Math.abs(S.v) > 0.5 ? 1 : 0; S.edge = 1;
    } else {
      // along the nearest side of the place it stands in
      const dx = nx - S.x; const dz = nz - S.z; let best = null; for (const a of areas) { if (!within(a, S.x, S.z)) continue; for (let i = 0; i < a.length; i++) { const [ax, az] = a[i]; const [bx, bz] = a[(i + 1) % a.length]; const l = Math.hypot(bx - ax, bz - az) || 1e-6; const ux = (bx - ax) / l; const uz = (bz - az) / l; const d = Math.abs((nx - ax) * uz - (nz - az) * ux); if (!best || d < best.d) best = { d, ux, uz }; } }
      if (best) { const f = dx * best.ux + dz * best.uz; const ax = S.x + best.ux * f; const az = S.z + best.uz * f; if (areas.some((a) => within(a, ax, az))) { S.x = ax; S.z = az; } const go = Math.atan2(-best.ux * Math.sign(f || 1) * Math.sign(S.v || 1), -best.uz * Math.sign(f || 1) * Math.sign(S.v || 1)); S.yaw += turnTo(S.yaw, go) * Math.min(1, dt * 1.5 * Math.min(1, Math.abs(S.v))); }
      S.v -= S.v * Math.min(1, dt * 3); S.edge = 1;
    }
    // ---- the body nods when it brakes and leans out of the bend
    const acc = dt > 0 ? (S.v - was) / dt : 0; S.dive += (clamp(-acc / G, -0.4, 0.8) * 0.045 - S.dive) * Math.min(1, dt * 5); S.lean += (clamp((S.v * S.v * S.bow) / G, -grip, grip) * 0.09 - S.lean) * Math.min(1, dt * 5);
    return S;
  };
  return { S, step, way, tight, sharpest, set(x, z, yaw) { Object.assign(S, { x, z, yaw, v: 0, v0: 0, hand: 0, bow: 0, steer: 0, dive: 0, lean: 0, scrape: 0, edge: 0, dir: 0 }); rest = 0; } };
}
