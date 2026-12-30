// Small things about vehicles that need no picture: where one waits for a player whose save knows nothing of it, the mark of a road, the colours of a model's parts.
/** A car on the road near x, z, some steps on, looking the way the road goes: [x, z, yaw]. road: [[x, y, z], …]; null without one */
export function waiting(road, x, z, on = 6) {
  if (!(road?.length > 1)) return null; let n = 0; let best = Infinity; road.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[2] - z); if (d < best) { best = d; n = i; } });
  let go = on; while (n < road.length - 2 && go > 0) { go -= Math.hypot(road[n + 1][0] - road[n][0], road[n + 1][2] - road[n][2]); n += 1; }
  const [a, b] = [road[Math.min(n, road.length - 2)], road[Math.min(n, road.length - 2) + 1]]; return [road[n][0], road[n][2], Math.atan2(a[0] - b[0], a[2] - b[2])];
}
/** One word for the course of a road and its heights. A spot saved on another one is no spot on this one (place.land) */
export function markOf(road) { let h = 2166136261; for (const p of road) for (const v of p.slice(0, 3)) { h ^= Math.round(v * 10); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }

const plain = (s) => String(s ?? '').toLowerCase().replace(/[^a-z]/g, '');
/** colors: { mirror: '#59636B', glass: '#101820' … } onto the parts of a model whose material or mesh bears that name ('mirror', 'mirrors' and 'Mirror.001' alike). What is painted by a picture keeps the picture and takes the colour over it.
 *  What it finds nobody for is said once in the console: a wrong name would otherwise go unseen */
export function recolor(model, colors) {
  const names = Object.keys(colors); const found = new Set(); const made = new Map();
  model.traverse((o) => {
    if (!o.isMesh) return; const own = (m) => { const n = [m.name, o.name].map(plain); const k = names.find((q) => n.some((v) => v === plain(q) || v === `${plain(q)}s`)); if (!k) return m; found.add(k); const at = `${m.uuid}:${k}`; if (!made.has(at)) { const c = m.clone(); if (c.emissive && !c.emissiveMap && c.emissive.equals(m.color)) c.emissive.set(colors[k]); c.color.set(colors[k]); made.set(at, c); } return made.get(at); };
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
  const gone = names.filter((k) => !found.has(k)); if (gone.length) { const there = new Set(); model.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) for (const n of [m.name, o.name]) if (n) there.add(n); }); console.warn(`vehicle.colors: this model has no part called ${gone.join(', ')}. It has ${[...there].join(', ') || 'no names at all'}`); }
  return model;
}
