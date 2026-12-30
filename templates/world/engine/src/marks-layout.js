// Where marks go, as plain numbers (used by marks.js, tested in Node).

// the same numbers every time, so a wall looks the same on every visit
export function seeded(n) {
  let s = ((n + 1) * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// Cut a path [[x, z], ...] into pieces of about `piece` metres, all the same length along it:
// { a, b } the ends, { x, z } the middle, yaw the way ahead (0 looks to -z), l the straight length
export function pieces(path, piece) {
  const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])); const total = seg.reduce((n, l) => n + l, 0);
  const at = (s) => {
    let r = s; let i = 0; while (i < seg.length - 1 && r > seg[i]) { r -= seg[i]; i += 1; }
    const k = seg[i] ? Math.min(1, r / seg[i]) : 0; return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
  };
  const n = Math.max(1, Math.round(total / piece)); const out = [];
  for (let i = 0; i < n; i++) { const a = at((i * total) / n); const b = at(((i + 1) * total) / n); out.push({ a, b, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, yaw: Math.atan2(-(b[0] - a[0]), -(b[1] - a[1])), l: Math.hypot(b[0] - a[0], b[1] - a[1]) }); }
  return out;
}

// Single boot prints along a path: [{ x, z, yaw, left, which, size, k }]. People do not walk like a machine: the stride, the angle and
// the weight differ, whole stretches are blown over (k: how much is left, 0..1; what is nearly gone is not laid at all).
export function steps(path, { stride = 0.66, apart = 0.085, seed } = {}) {
  const rnd = seeded(seed ?? Math.abs(Math.round(path[0][0] * 7 + path[0][1] * 13))); const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])); const total = seg.reduce((n, l) => n + l, 0);
  const waves = [2.3, 5.1].map((l) => [Math.PI * 2 / (l * (0.8 + rnd() * 0.5)), rnd() * 7]); const out = []; let left = rnd() < 0.5;
  for (let s = stride * rnd(); s < total; s += stride * (0.86 + rnd() * 0.28), left = !left) {
    let r = s; let i = 0; while (i < seg.length - 1 && r > seg[i]) { r -= seg[i]; i += 1; }
    const f = seg[i] ? r / seg[i] : 0; const dx = (path[i + 1][0] - path[i][0]) / (seg[i] || 1); const dz = (path[i + 1][1] - path[i][1]) / (seg[i] || 1);
    const side = (left ? -1 : 1) * (apart + (rnd() - 0.5) * 0.05); const on = (rnd() - 0.5) * 0.06; const wind = 0.5 + 0.28 * Math.sin(s * waves[0][0] + waves[0][1]) + 0.28 * Math.sin(s * waves[1][0] + waves[1][1]);
    const k = Math.min(1, Math.max(0, wind + (rnd() - 0.5) * 0.35)); const spin = (rnd() - 0.5) * 0.28; const size = 0.94 + rnd() * 0.12; const dice = rnd(); if (k < 0.2) continue;
    out.push({ x: path[i][0] + dx * (f * seg[i] + on) - dz * side, z: path[i][1] + dz * (f * seg[i] + on) + dx * side, yaw: Math.atan2(-dx, -dz) + (left ? 0.1 : -0.1) + spin, left, size, k,
      which: k > 0.72 ? Math.floor(dice * 3) : k > 0.42 ? 2 + Math.floor(dice * 4) : 4 + Math.floor(dice * 4) });      // the fresher ones first in the picture, the blown-in ones last
  }
  return out;
}
