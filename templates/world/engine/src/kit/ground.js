// The photographed ground for the materials of country/look.js: five CC0 sets of pictures in one (tools/materials/ground.json, make_ground.py), in light and dark and a little of their own colour, laid over the colours of the land.
// What it gives is a factor around 1 for each kind of ground, so every land keeps its colours. By the feet gravel and earth 2 metres wide, on the slope turf 15 metres wide, on the hills a hillside 90 metres wide and again wider: no repeat shows.
import { color, float, int, mix, smoothstep, texture, vec2, vec3 } from 'three/tsl';
import { overPatches, patches } from './patches.js';
export const [GRAVEL, HILL, TURF, TAR, EARTH] = [0, 1, 2, 3, 4];
const OWN = 0.35;      // share of the photograph's own colour
/** shots: { colour, relief } from openKit; N, wide, mid, away, flat, turned: as in look.js; real: from country/photo.js. relief is null on a weak device: no unevenness, one read where others take two */
export function shotGround({ colour, relief }, { N, wide, mid, away, flat, turned, real, low }) {
  const grey = (c) => c.dot(vec3(0.2126, 0.7152, 0.0722)); const own = (c) => mix(vec3(grey(c)), c, OWN).mul(4);      // all sheets are 0.25 bright on average
  const shot = (k, uv) => own(texture(colour, uv).depth(int(k)).rgb); const over = (k, p) => own(overPatches(colour, k, p)); const uneven = (k, uv) => texture(relief, uv).depth(int(k)).rgb;
  const near = smoothstep(40, 170, away).oneMinus(); const by = smoothstep(9, 42, away).oneMinus();
  const gravelUv = flat.mul(1 / 2); const earthUv = turned.mul(1 / 2).add(0.31); const stony = low ? null : patches(gravelUv, N); const gravel = low ? shot(GRAVEL, gravelUv) : over(GRAVEL, stony); const earth = shot(EARTH, earthUv);
  const turf = low ? shot(TURF, turned.mul(1 / 15)) : mix(shot(TURF, turned.mul(1 / 15)), shot(TURF, flat.mul(1 / 19.7).add(0.43)), smoothstep(0.42, 0.58, mid));
  const far = low ? shot(HILL, turned.mul(1 / 390).add(0.27)) : shot(HILL, flat.mul(1 / 87)).mul(0.45).add(shot(HILL, turned.mul(1 / 390).add(0.27)).mul(0.55));
  const patch = wide.sub(0.5).mul(0.6).add(mid.sub(0.5).mul(0.4)).add(1);
  const grass = mix(mix(far, turf, near), mix(earth.mul(0.85), vec3(real.grass), smoothstep(0.3, 0.46, mid.mul(0.5).add(wide.mul(0.35)).add(real.tufts.mul(0.35)))).mul(0.62).add(turf.mul(0.38)), by).mul(patch);
  const bare = mix(mix(far, turf, near), mix(gravel, earth, smoothstep(0.4, 0.62, mid)), smoothstep(14, 70, away).oneMinus()).mul(patch); const loose = mix(vec3(grey(far)), gravel, near).mul(patch);
  const tilt = (n) => n.xy.mul(2).sub(1); let lies = null; let stones = null;
  if (relief) { const [t, h, e, g] = [uneven(TURF, turned.mul(1 / 15)), uneven(HILL, flat.mul(1 / 87)), uneven(EARTH, earthUv), overPatches(relief, GRAVEL, stony)]; lies = mix(tilt(mix(t, h, near.oneMinus())), tilt(e), by); stones = tilt(g); }
  return { near, by, gravel, earth, grass, bare, loose, lies, stones,
    /** the road: way: metres from its middle, run: along it */
    tar(way, run) { const uv = vec2(way, run); const at = uv.mul(1 / 2); const p = low ? null : patches(at, N); return { colour: mix(low ? shot(TAR, at) : over(TAR, p), shot(TAR, vec2(uv.y, uv.x).mul(1 / 5.9).add(0.37)), 0.42), pit: relief ? tilt(overPatches(relief, TAR, p)).mul(0.8) : null }; } };
}
/** The same photographs for a surface that is not the ground, such as the face of a bank (cut.js): 1 is the middle, as there */
export const shotsOf = ({ colour, relief }) => ({ shot: (k, uv) => { const c = texture(colour, uv).depth(int(k)).rgb; return mix(vec3(c.dot(vec3(0.2126, 0.7152, 0.0722))), c, OWN).mul(4); }, uneven: (k, uv) => texture(relief, uv).depth(int(k)).rgb });
/** The meadow in the colours of the tall grass that stands on it. grass: two colours */
export const meadowOf = ([a, b], wide, mid) => mix(color(a), color(b), smoothstep(0.35, 0.7, wide).mul(0.65).add(smoothstep(0.52, 0.8, mid).mul(0.35))).mul(float(0.52));
