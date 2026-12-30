// What years leave on a road of tar: mended squares with dark seams, thin crooked cracks filled with dust, lanes worn bright by wheels, oil between them, damp places. Drawn into the material of the road, so it costs no triangles.
import { abs, color, float, floor, fract, hash, max, min, mix, smoothstep, step, texture, vec2, vec3 } from 'three/tsl';
/** way: metres from the middle; run: metres along the road; half: half of the tar; N: the engine's picture of unevenness; grain: the brightness of the gravel photograph, 1 is the middle; away: metres from the camera; mended: how many of the squares were mended, 0 to 1.
 *  on(tar, old): the road with everything on it; old: the photograph of the tar, 1 is the middle. rise: metres up or down, for the unevenness */
export function roadWear({ way, run, half, N, grain: g, away, mended: share = 0.17 }) {
  const uv = vec2(way, run); const lane = half * 0.48;
  const cell = floor(uv.mul(vec2(1 / 2.25, 1 / 7.1)).add(vec2(0, hash(floor(way.mul(1 / 2.25)).add(40)).mul(5)))); const inside = fract(uv.mul(vec2(1 / 2.25, 1 / 7.1)).add(vec2(0, hash(floor(way.mul(1 / 2.25)).add(40)).mul(5)))); const h = hash(cell.x.mul(57).add(cell.y).add(900));
  const rim = min(min(inside.x, inside.x.oneMinus()).mul(2.25), min(inside.y, inside.y.oneMinus()).mul(7.1)).add(g.sub(1).mul(0.03)); const mended = step(1 - share, h).mul(smoothstep(0.05, 0.12, rim)); const seam = step(1 - share, h).mul(smoothstep(0.02, 0.06, rim).mul(smoothstep(0.16, 0.09, rim)));
  // cracks run across the road, a few along it: thin, crooked, filled with dust
  const warp = texture(N, uv.mul(1 / 6.3)).r.sub(0.5).mul(0.9).add(texture(N, uv.mul(1 / 1.7)).g.sub(0.5).mul(0.16)); const cross = run.mul(1 / 9.7).add(warp.mul(0.12)); const lineAcross = abs(fract(cross).sub(0.5)).mul(9.7); const crossOn = step(0.22, hash(floor(cross).add(70))); const alongAt = abs(way.sub(0.12).add(warp.mul(0.35))); const alongOn = smoothstep(0.4, 0.5, texture(N, vec2(0.3, run.mul(1 / 87))).r);
  const thin = float(0.014); const cracks = max(smoothstep(thin, thin.mul(0.3), lineAcross).mul(crossOn), smoothstep(thin, thin.mul(0.3), alongAt).mul(alongOn)).mul(smoothstep(45, 12, away));
  const wheels = smoothstep(0, 0.42, abs(abs(abs(way).sub(lane)).sub(0.74))).oneMinus(); const oil = smoothstep(0.55, 0, abs(abs(way).sub(lane))).mul(smoothstep(0.35, 0.65, texture(N, vec2(way.mul(0.03), run.mul(1 / 43))).r));
  const damp = smoothstep(0.66, 0.74, texture(N, uv.mul(vec2(1 / 40, 1 / 63))).r);
  const on = (tar, old) => { let c = mix(tar, vec3(0.085, 0.083, 0.08).mul(old.dot(vec3(0.2126, 0.7152, 0.0722)).mul(0.4).add(0.6)), mended.mul(0.55)); c = mix(c, color('#2A2826'), max(seam.mul(0.55), cracks.mul(0.75))); return c.mul(oil.mul(0.22).oneMinus()).mul(damp.mul(0.2).oneMinus()); };
  return { wheels, damp, on, rise: float(0).sub(cracks.mul(0.012)).add(mended.mul(0.006)) };
}
