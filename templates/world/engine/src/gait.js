// The walk and the run as angles of hip, knee and foot over one full cycle (two steps), worked out from where the foot
// is on the ground instead of from a swinging pendulum: the heel comes down first, the leg stands straight while the
// body passes over it, the heel lifts and the toes push off, and the foot swings through close to the ground. The foot
// on the ground moves back exactly as fast as the body moves forward, so it does not slide. No imports: tested in Node.

const TAU = Math.PI * 2; const N = 96;
const smooth = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
const lerp = (a, b, k) => a + (b - a) * k;

// lengths are in shares of the leg (hip to ankle): stride, how high the swinging ankle comes up; duty is the share of the
// cycle a foot is on the ground; front how far ahead of the hip it comes down; strike and push the foot's angle to the ground
// (toes up is positive); roll when the heel starts to lift; reach how straight the leg gets; bob and peak the rise of the hips
export const WALK = { stride: 1.60, duty: 0.60, front: 0.43, strike: 0.28, push: -0.66, roll: 0.60, lift: 0.02, reach: 0.998, bob: 0.034, peak: 0.28 };
export const RUN = { stride: 2.62, duty: 0.35, front: 0.35, strike: 0.10, push: -0.78, roll: 0.40, lift: 0.17, reach: 0.985, bob: -0.026, peak: 0.16 };

// how far one cycle carries the body, for a speed as `stride` (1 = 1.6 m/s walking, 2.25 = running): slower walking takes
// shorter steps, not only fewer
export const runShare = (stride) => Math.min(1, Math.max(0, (stride - 1) / 1.25));
export const cycleLength = (stride, leg) => leg * (stride < 1 ? WALK.stride * Math.sqrt(Math.max(stride, 0.09)) : lerp(WALK.stride, RUN.stride, runShare(stride)));
export const phaseStep = (speed, leg) => TAU * speed / cycleLength(speed / 1.6, leg);      // radians per second

// slow walking takes smaller steps: the same walk worked out for a few step sizes, and in between a mix of two of them
export const SIZES = [0.4, 0.6, 0.8, 1];
export const makeWalk = (legs) => SIZES.map((k) => makeGait({ ...WALK, stride: WALK.stride * k, front: WALK.front * k, strike: WALK.strike * k, push: WALK.push * k, bob: WALK.bob * k * k }, legs));
const _a = [0, 0, 0, 0]; const _b = [0, 0, 0, 0];
export function walkAt(walk, u, size, out = []) {
  const small = Math.min(1, size / SIZES[0]);                                // smaller still: the smallest step fades into standing
  const f = Math.max(0, (Math.min(1, size) - SIZES[0]) / 0.2); const i = Math.min(SIZES.length - 2, Math.floor(f)); const k = f - i;
  gaitAt(walk[i], u, _a); gaitAt(walk[i + 1], u, _b);
  for (let j = 0; j < 4; j++) out[j] = lerp(_a[j], _b[j], k) * small;
  return out;
}

// one kind of step for a pair of legs: thigh and shin length, ankle height, heel and tip of the boot from the ankle
// (a stiff boot rolls over its tip)
export function makeGait(g, { thigh, shin, ankle = 0.07, heel = 0.05, toe = 0.17 }) {
  const leg = thigh + shin; const L = g.stride * leg; const x0 = g.front * leg;
  // the foot while it is on the ground
  const stance = (u) => {
    const s = u / g.duty; const flat = x0 - L * u;
    const p = s < 0.2 ? g.strike * (1 - smooth(s / 0.2)) : g.push * smooth((s - g.roll) / (1 - g.roll) * 0.5) * 2;
    const c = Math.cos(p); const n = Math.sin(p);
    return p >= 0 ? [flat - heel + c * heel - n * ankle, n * heel + c * ankle, p] : [flat + toe - c * toe - n * ankle, -n * toe + c * ankle, p];
  };
  const e = 1e-3; const a = stance(g.duty); const a1 = stance(g.duty - e); const b = stance(0); const b1 = stance(e);
  const span = 1 - g.duty;
  const herm = (k, p0, m0, p1, m1) => { const k2 = k * k; const k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * p0 + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * p1 + (k3 - k2) * m1; };
  // the lowest point of the boot above the ground, for an ankle at height y and a foot turned by p
  const under = (y, p) => y - ankle * Math.cos(p) + Math.min(-heel * Math.sin(p), toe * Math.sin(p));
  const foot = (u) => {
    if (u <= g.duty) return stance(u);
    const k = (u - g.duty) / span;
    const x = herm(k, a[0], (a[0] - a1[0]) / e * span * 0.6, b[0], (b1[0] - b[0]) / e * span * 0.6);
    let y = herm(k, a[1], (a[1] - a1[1]) / e * span * 0.35, b[1], 0) + g.lift * leg * Math.sin(Math.PI * k) ** 2;
    const p = herm(k, a[2], (a[2] - a1[2]) / e * span * 0.25, b[2], 0);
    y += Math.max(0, 0.016 * Math.sin(Math.PI * k) - under(y, p));                  // the swinging boot never touches the ground
    return [x, y, p];
  };
  // the hips: as high as the standing leg allows, with a small rise and fall at every step
  const R = leg * g.reach; let top = Infinity; const wave = (u) => g.bob * leg * Math.cos(2 * TAU * (u - g.peak));
  for (let i = 0; i <= N; i++) { const u = i / N; if (u > g.duty) continue; const [x, y] = foot(u); top = Math.min(top, y + Math.sqrt(Math.max(0, R * R - x * x)) - wave(u)); }
  const out = [];
  for (let i = 0; i <= N; i++) {
    const u = (i % N) / N; const [x, y, p] = foot(u); const H = top + wave(u);
    const dy = H - y; const d = Math.min(leg * 0.9995, Math.hypot(x, dy));
    const knee = Math.PI - Math.acos(Math.min(1, Math.max(-1, (thigh * thigh + shin * shin - d * d) / (2 * thigh * shin))));
    const hip = Math.atan2(x, dy) + Math.acos(Math.min(1, Math.max(-1, (thigh * thigh + d * d - shin * shin) / (2 * thigh * d))));
    out.push([hip, knee, p, under(y, p), x, H]);
  }
  // both feet off the ground: how far (running)
  const air = out.map((r, i) => Math.max(0, Math.min(r[3], out[(i + N / 2) % N][3])));
  return { table: out, air, length: L, N };
}

// thigh, knee and foot angle at u (0 = this foot comes down, 1 = it comes down again)
export function gaitAt(gait, u, out = []) {
  const f = (u - Math.floor(u)) * gait.N; const i = Math.floor(f); const k = f - i; const a = gait.table[i]; const b = gait.table[i + 1];
  for (let j = 0; j < 3; j++) out[j] = a[j] + (b[j] - a[j]) * k;
  out[3] = gait.air[i] + (gait.air[(i + 1) % gait.N] - gait.air[i]) * k;
  return out;
}

// A leg that is almost straight answers a tiny shortening with a big bend of the knee. Asked for a millimetre or two (the ground
// under a boot, measured every frame), it flicked to and fro and the traveler trembled on every slope. Small wishes are eased in.
export const easedLift = (lift) => lift * smooth(lift / 0.03);

// Gliding on skis (walkers.js). The ski that carries stands still on the snow while the body passes over it, the other one slides
// forward; the poles go with the opposite leg, and a planted pole stays where it is too.
//   rate(speed): how fast the phase runs.   at(phase, w): for each side, metres in front of the body: foot, hand, tip of the pole;
//   up: the pole is lifted, heel: the heel is off the ski (0..1).   w 0..1: from standing to gliding
const REACH = 0.27; const HAND = 0.2;
const saw = (p) => { const q = ((p / (2 * Math.PI)) % 1 + 1) % 1; return q < 0.5 ? 1 - 4 * q : -1 + 4 * (q - 0.5); };      // 1 to -1 while it carries, then back
export const glide = {
  rate: (speed) => Math.PI * speed / (2 * REACH),
  at: (phase, w = 1) => {
    const one = (p) => {
      const q = ((p / (2 * Math.PI)) % 1 + 1) % 1; const free = q >= 0.5; const o = ((q + 0.5) % 1); const lifted = o >= 0.5 ? Math.sin((o - 0.5) * 2 * Math.PI) : 0;      // the arm of this side moves with the other leg
      const hand = saw(p + Math.PI) * HAND * w; const planted = 0.16 + HAND * w - 0.12;
      return { foot: saw(p) * REACH * w, heel: (free ? Math.sin((q - 0.5) * 2 * Math.PI) * 0.35 : Math.max(0, q - 0.3) * 4) * w, hand, up: lifted * w, tip: planted - 2 * REACH * w * (0.5 - saw(p + Math.PI) / 2) };
    };
    return { l: one(phase), r: one(phase + Math.PI) };
  },
};
