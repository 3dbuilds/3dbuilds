// What the mountains on the horizon are made of: bare rock with its beds, ridges and gullies finer than any triangle out there, snow that lies in the gullies and on what is flat enough and leaves the steep faces dark. No picture of its own to load: the engine's unevenness draws it.
// The heights come from the cutter (tools/long/far.mjs); where a mountain begins it grows out of the ground everyone else stands on, so no edge shows.
import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, cameraViewMatrix, color, float, length, max, mix, normalize, normalWorldGeometry, positionWorld, smoothstep, texture, vec2, vec3 } from 'three/tsl';

/** Metres up or down that no triangle shows: crests that run together and gullies between them. p: metres, vec2 */
const relief = (N, p, low, near) => {
  const crest = (k, turn, o) => { const [c, s] = [Math.cos(turn), Math.sin(turn)]; return abs(texture(N, vec2(p.x.mul(c).add(p.y.mul(s)), p.y.mul(c).sub(p.x.mul(s))).mul(1 / k).add(o)).r.mul(2).sub(1)).oneMinus(); };
  const all = crest(3900, 0.4, 0.13).mul(150).add(crest(1510, 1.9, 0.61).mul(62)); if (low) return all.add(crest(480, 2.8, 0.37).mul(18));
  return all.add(crest(560, 2.8, 0.37).mul(23)).add(crest(205, 0.9, 0.71).mul(8.5).mul(near));      // the finest only where one can make it out
};
/** ground: the material of the land, which goes on below; plain: its colour without the rock in it; snow: metres above the sea from which it lies, Infinity for none; stone: colour of the rock; the shape's `mount` says how much of a mountain a point is, 0 … 1 */
export function peakMaterial(ground, { N, plain = null, snow = Infinity, stone = '#8A8578', low = false }) {
  const m = ground.clone(); const on = attribute('mount', 'float'); const p = positionWorld; const away = length(p.sub(cameraPosition)); const e = max(float(low ? 12 : 5), away.mul(0.0022)); const near = smoothstep(9000, 4000, away);
  const h = relief(N, p.xz, low, near).toVar(); const dx = relief(N, p.xz.add(vec2(e, 0)), low, near).sub(h).div(e); const dz = relief(N, p.xz.add(vec2(0, e)), low, near).sub(h).div(e);
  const g = normalWorldGeometry; const n = normalize(vec3(g.x.div(max(g.y, 0.2)).sub(dx.mul(on)), 1, g.z.div(max(g.y, 0.2)).sub(dz.mul(on)))).toVar();
  const steep = n.y.oneMinus(); const patch = texture(N, p.xz.mul(1 / 6100)).r; const spot = texture(N, p.xz.mul(1 / 830)).g;
  const beds = texture(N, vec2(p.x.add(p.z).mul(1 / 5200), p.y.add(h.mul(0.6)).mul(1 / 620))).r; const base = new THREE.Color(stone); const dark = `#${base.clone().multiplyScalar(0.42).getHexString()}`; const pale = `#${base.clone().multiplyScalar(0.86).getHexString()}`;
  const rock = mix(color(dark), color(pale), smoothstep(0.3, 0.72, beds.mul(0.6).add(spot.mul(0.4)))).mul(smoothstep(90, 215, h).mul(0.55).add(0.62));      // dark down in the clefts
  const bare = smoothstep(0.16, 0.34, steep.add(spot.sub(0.5).mul(0.12)));
  let top = mix(plain || ground.colorNode, rock, bare.mul(0.94)); let dull = float(0.96);
  if (Number.isFinite(snow)) {
    const line = p.y.add(patch.sub(0.5).mul(420)).add(spot.sub(0.5).mul(170)).sub(h.mul(0.5)).add(62);      // it comes further down in the gullies
    const high = smoothstep(snow - 130, snow + 230, line); const holds = smoothstep(0.4, 0.25, steep.sub(high.mul(0.06)).add(spot.sub(0.5).mul(0.2)));
    const lies = high.mul(holds); top = mix(top, mix(color('#CBD7E6'), color('#F3F6FA'), spot), lies); dull = mix(dull, float(0.7), lies);
  }
  m.colorNode = mix(ground.colorNode, top, on); m.roughnessNode = dull; m.aoNode = null; m.normalNode = cameraViewMatrix.transformDirection(n); return m;
}
