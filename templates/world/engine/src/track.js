// A line of points to go along, asked by metres from its start: where one is, how high, and which way it runs there.
// points: [x, y, z], or [x, z] with the height from ground(x, z). Several groups of visitors can each have their own (walkers.js).
export function track(points, { cum = null, ground = () => 0 } = {}) {
  const line = points.map((p) => (p.length > 2 ? p : [p[0], ground(p[0], p[1]), p[1]]));
  const dist = cum || line.reduce((d, p, i) => { d.push(i ? d[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[2] - line[i - 1][2]) : 0); return d; }, []);
  const length = dist[dist.length - 1];
  const at = (metres) => {
    const s = Math.min(length, Math.max(0, metres));
    let a = 0; let b = dist.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (dist[m] <= s) a = m; else b = m; }
    const k = (s - dist[a]) / Math.max(1e-6, dist[b] - dist[a]); const p = line[a]; const q = line[b];
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  };
  const run = (s) => { const p = at(s - 1); const q = at(s + 1); const n = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1; return [(q[0] - p[0]) / n, (q[2] - p[2]) / n]; };
  return { at, run, length };
}
