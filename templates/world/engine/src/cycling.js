// How a bicycle rolls: numbers only, no imports, so it can be tested in Node. What it looks like is in bike.js.
//
// speed: metres a second on good ground   up: seconds to full speed   coast: seconds to roll out   brake: seconds to stop
// turn: [slow, fast] the smallest circle in metres, rolling slowly and at full speed   lean: the most it leans over, radians
// Heading 0 looks to -z and grows to the left, as for the traveler.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createCycle({ speed = 4, up = 2.5, coast = 3, brake = 1, turn = [3, 6], lean = 0.21, wheelbase = 1.02, wheel = 0.33, gear = 2.2 } = {}) {
  const S = { v: 0, yaw: 0, bar: 0, steer: 0, lean: 0, crank: 0, roll: 0, pedal: 0, foot: 1 };
  // input: y 1 pedals, -1 brakes; x 1 right. share: how much of the full speed this ground allows (deep snow 0.5); rise: metres up per metre ahead
  const step = (dt, { x = 0, y = 0 } = {}, { share = 1, rise = 0 } = {}) => {
    const top = speed * share * (rise > 0 ? Math.max(0.35, 1 - rise * 5) : Math.min(1.3, 1 - rise * 2.5));
    // downhill it keeps rolling by itself once it moves, the faster the steeper; standing still it stays, a foot is down
    const free = rise < -0.02 && S.v > 0.3 ? speed * share * Math.min(1.3, -rise * 8) : 0;
    if (y < -0.1) S.v -= (speed / brake) * dt * Math.min(1, -y);
    else if (y > 0.1 && S.v < top) S.v = Math.min(top, S.v + (speed / up) * dt * Math.max(0.5, y));
    else if (y <= 0.1 && S.v < free) S.v = Math.min(free, S.v + (speed / coast) * dt * 0.6);
    else if (S.v > (y > 0.1 ? top : free)) S.v = Math.max(y > 0.1 ? top : free, S.v - (speed / coast) * dt * (y > 0.1 ? 1.4 : 1) * (1 + Math.max(0, rise) * 6));
    S.v = Math.max(0, S.v);
    // the bars follow the hand softly; a circle gets wider with speed. Nearly standing, a foot is down and it can be turned slowly on the spot
    S.bar += (clamp(x, -1, 1) - S.bar) * Math.min(1, dt * 5);
    const k = clamp(S.v / speed, 0, 1); const radius = turn[0] + (turn[1] - turn[0]) * k; const rolling = clamp(S.v / 0.6, 0, 1);
    const rate = S.bar * (S.v / radius) + S.bar * 0.7 * (1 - rolling);
    S.yaw -= rate * dt;
    S.lean = clamp((S.v * S.v * S.bar) / radius / 9.8, -lean, lean);                                    // to the right in a right turn
    S.steer = S.bar * (rolling * Math.atan(wheelbase / radius) + (1 - rolling) * 0.45);
    S.roll += (S.v / wheel) * dt;
    S.pedal += ((y > 0.1 ? 1 : 0) - S.pedal) * Math.min(1, dt * 6); if (y > 0.1) S.crank += (Math.max(S.v, 0.5) / wheel / gear) * dt;      // no pedalling, the feet rest
    S.foot += ((S.v < 0.25 && y <= 0.1 ? 1 : 0) - S.foot) * Math.min(1, dt * 5);                          // 1: standing with one foot on the ground
    return S;
  };
  return { S, step, stop() { S.v = 0; }, set(yaw) { S.yaw = yaw; S.v = S.bar = S.lean = S.steer = 0; S.foot = 1; } };
}

// What a bicycle rolling at `v` metres a second meets: is(x, z) says whether something solid stands there, open(x, z) whether one may go there at all.
// 'fall': full into a tree or a stone at speed   'stop': the same, slowly   'graze': only a shoulder touches   'edge': the ground ends here   'lost': beyond it, and going further   null: free
export function meets({ x, z, yaw, v, dt, above = 3.5, nose = 0.95 }, is, open) {
  const fx = -Math.sin(yaw); const fz = -Math.cos(yaw); const at = (f, s) => [x + fx * f - fz * s, z + fz * f + fx * s]; const far = nose + v * dt; const [a, b, c] = [0, -0.2, 0.2].map((s) => is(...at(far, s)));
  if (a || (b && c)) return v > above ? 'fall' : 'stop'; if (is(...at(far * 0.6, -0.34)) || is(...at(far * 0.6, 0.34)) || b || c) return 'graze';
  // over the edge already (put there, or slid): it may go only towards ground where one may be
  if (!open(...at(0, 0))) { for (let f = 0.5; f <= 6; f += 0.5) if (open(...at(f, 0))) return null; return 'lost'; }
  return open(...at(0.34 + v * dt, 0)) ? null : 'edge';
}

// something towed on a stiff bar behind the rear axle (a sledge, a trailer): it always points at the hitch
export function tow(t, hx, hz, bar) {
  let dx = hx - t.x; let dz = hz - t.z; const d = Math.hypot(dx, dz) || 1e-6; dx /= d; dz /= d;
  t.x = hx - dx * bar; t.z = hz - dz * bar; t.yaw = Math.atan2(-dx, -dz); return t;
}
