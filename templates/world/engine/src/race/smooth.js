// Makes another racer move smoothly out of about ten messages a second that come early, late or not at all. No imports but wire.js, no drawing: tested in Node.
// The other one is shown a little in the past (`delay`), so that there nearly always is a message before and one after the moment shown; between the two runs a curve
// that leaves each with the speed it said. If none has come yet, it goes on as it went for a moment, then rolls out and waits.
//   const s = createSmooth(); s.add(state) for every message; s.at(now) → the state to draw, or null; now: milliseconds of the room's clock
import { turnTo } from './wire.js';

const LEAST = 120; const MOST = 450;      // milliseconds shown in the past
const GO_ON = 250;                        // milliseconds it goes on without news
const JUMP = 40;                          // metres between two messages beyond which it was put somewhere else, not ridden there
export function createSmooth({ least = LEAST, most = MOST } = {}) {
  const list = []; let delay = least + 30; let shown = null; let late = 0; let gap = 100; let stamp = null; let rate = 0; const KEYS = ['x', 'y', 'z', 'yaw']; const off = { x: 0, y: 0, z: 0, yaw: 0 }; const pull = { x: 0, y: 0, z: 0, yaw: 0 };      // shown: the moment drawn last; off, pull: how far the picture still is from the news, and how fast that changes
  const rest = () => { for (const k of KEYS) off[k] = pull[k] = 0; };
  const speed = (s) => ({ x: -Math.sin(s.yaw) * s.v, z: -Math.cos(s.yaw) * s.v });
  const between = (a, b, t) => {
    const T = (b.t - a.t) / 1000; const u = (t - a.t) / (b.t - a.t); const u2 = u * u; const u3 = u2 * u; const h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, -2 * u3 + 3 * u2, u3 - u2]; const [p, q] = [speed(a), speed(b)];
    // the speeds steer the curve only as far as they agree with the way really gone: somebody sliding, or stopped by a rock, does not swing out
    const way = Math.hypot(b.x - a.x, b.z - a.z); const said = ((Math.abs(a.v) + Math.abs(b.v)) / 2) * T; const trust = said < 0.05 ? 0 : Math.max(0, 1 - Math.abs(way - said) / Math.max(said, way) * 2.5); const lin = { x: (b.x - a.x) / T, z: (b.z - a.z) / T }; const m = (s, k) => lin[k] + (s[k] - lin[k]) * trust; const mix = (k) => a[k] + (b[k] - a[k]) * u;
    return { ...(u < 0.5 ? a : b), t, x: h[0] * a.x + h[1] * T * m(p, 'x') + h[2] * b.x + h[3] * T * m(q, 'x'), z: h[0] * a.z + h[1] * T * m(p, 'z') + h[2] * b.z + h[3] * T * m(q, 'z'), y: mix('y'), yaw: a.yaw + turnTo(a.yaw, b.yaw) * u, v: mix('v'), lean: mix('lean'), run: mix('run'), how: a.act === b.act && b.how >= a.how ? mix('how') : u < 0.5 ? a.how : b.how };
  };
  const onward = (a, t) => { const over = Math.min(GO_ON, t - a.t) / 1000; const g = over - (over * over) / (2 * (GO_ON / 1000)); const p = speed(a); return { ...a, t, x: a.x + p.x * g, z: a.z + p.z * g, run: a.run + a.v * g, v: a.v * Math.max(0, 1 - over / (GO_ON / 1000)), waits: t - a.t > GO_ON }; };
  const from = (t) => {
    if (t <= list[0].t) return { ...list[0], t }; for (let i = list.length - 1; i > 0; i--) if (t >= list[i - 1].t && t < list[i].t) { const [a, b] = [list[i - 1], list[i]]; return Math.hypot(b.x - a.x, b.z - a.z) > JUMP ? { ...a, t, put: true } : between(a, b, t); } return onward(list[list.length - 1], t);
  };
  return {
    /** now: when it arrived, on the room's clock */
    add(s, now = s.t) {
      const last = list[list.length - 1]; if (last && s.t <= last.t) return false; if (last) gap += (Math.min(1000, s.t - last.t) - gap) * 0.1;
      const before = shown === null ? null : from(shown); const next = before && from(shown + 8); list.push(s); while (list.length > 40) list.shift();
      // news that corrects a guess is not jumped to: place and speed stay what they were at this moment, and the difference is drawn in like a spring
      if (before) { const [after, b2, a2] = [from(shown), next, from(shown + 8)]; for (const k of KEYS) { const d = k === 'yaw' ? turnTo(after.yaw, before.yaw) : before[k] - after[k]; const e = k === 'yaw' ? turnTo(a2.yaw, b2.yaw) : b2[k] - a2[k]; off[k] += d; pull[k] += (e - d) / 0.008; } if (Math.hypot(off.x, off.z) > JUMP) rest(); }
      // how late the messages are decides how far in the past one has to look: up at once, down slowly
      const l = Math.max(0, now - s.t); late = l > late ? l : late + (l - late) * 0.02; return true;
    },
    at(now) {
      if (!list.length) return null; const dt = stamp === null ? 0 : Math.min(100, Math.max(0, now - stamp)); stamp = now;
      const want = Math.min(most, Math.max(least, late + gap * 1.15)); rate += (Math.max(-0.04, Math.min(0.1, (want - delay) / 400)) - rate) * Math.min(1, dt / 350); delay += rate * dt;      // meanwhile time runs a tenth slower or a little faster for it, and gets there gently: nobody sees that
      const t = Math.max(shown ?? -Infinity, now - delay); const raw = from(t); shown = t; while (list.length > 2 && list[1].t < t - 200) list.shift();
      if (raw.put) rest(); const w = Math.hypot(off.x, off.z) > 1.5 ? 5 : 11; const d = dt / 1000; const e = Math.exp(-w * d); for (const k of KEYS) { const c = pull[k] + w * off[k]; off[k] = (off[k] + c * d) * e; pull[k] = (pull[k] - w * c * d) * e; }
      return { ...raw, x: raw.x + off.x, y: raw.y + off.y, z: raw.z + off.z, yaw: raw.yaw + off.yaw };
    },
    get delay() { return delay; }, clear() { list.length = 0; shown = null; stamp = null; rate = 0; rest(); },
  };
}
