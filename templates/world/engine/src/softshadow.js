// Soft edge of the sun's shadow without noise. The filter that comes with three.js takes five samples and turns them by a
// different angle for every pixel: on smooth sand, plaster and snow its edges look like a printed halftone. Here the samples have
// fixed places and weights that add up to a smooth ramp (Castano, "Shadow Mapping Summary", 2013): 16 of them over 7 x 7 texels, or 9 over 5 x 5.
import { Fn, float, floor, reference, texture, vec2 } from 'three/tsl';

const FIVE = (s) => ({ w: [s.mul(-3).add(4), float(7), s.mul(3).add(1)], o: (w) => [s.mul(-2).add(3).div(w[0]).sub(2), s.add(3).div(w[1]), s.div(w[2]).add(2)], sum: 144 });
const SEVEN = (s) => ({ w: [s.mul(-5).add(6), s.mul(-11).add(28), s.mul(11).add(17), s.mul(5).add(1)],
  o: (w) => [s.mul(-4).add(5).div(w[0]).sub(3), s.mul(-4).add(16).div(w[1]).sub(1), s.mul(7).add(5).div(w[2]).add(1), s.div(w[3]).add(3)], sum: 2704 });

export const softShadow = (wide) => Fn(({ depthTexture, shadowCoord, shadow }) => {
  const size = reference('mapSize', 'vec2', shadow); const at = shadowCoord.xy.mul(size).toVar(); const base = floor(at.add(0.5)).toVar(); const f = at.add(0.5).sub(base).toVar();
  const pick = wide ? SEVEN : FIVE; const X = pick(f.x); const Y = pick(f.y); const wx = X.w.map((v) => v.toVar()); const wy = Y.w.map((v) => v.toVar()); const ox = X.o(wx).map((v) => v.toVar()); const oy = Y.o(wy).map((v) => v.toVar());
  const lit = float(0).toVar();
  wx.forEach((a, i) => wy.forEach((b, j) => { lit.addAssign(texture(depthTexture, base.sub(0.5).add(vec2(ox[i], oy[j])).div(size)).compare(shadowCoord.z).mul(a).mul(b)); }));
  return lit.div(X.sum);
});
