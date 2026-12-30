// The same photograph every two metres would show. So it lies shifted by another amount in every patch of some metres, and where two patches meet the one fades into the other.
import { dFdx, dFdy, floor, fract, int, mix, sin, smoothstep, texture, vec2 } from 'three/tsl';
/** uv: where in the photograph, one unit is one picture; N: the engine's picture of unevenness. (The slopes of the coordinates are handed over: at the edge of a patch the shift jumps, and the card would take a blurred size there.) */
export function patches(uv, N) { const n = texture(N, uv.mul(1 / 5.3)).r.mul(0.6).add(texture(N, uv.mul(1 / 17).add(0.4)).g.mul(0.4)).mul(14); const i = floor(n); const by = (q) => sin(vec2(3, 7).mul(q)).mul(43.7); return { a: uv.add(by(i)), b: uv.add(by(i.add(1))), f: smoothstep(0.25, 0.75, fract(n)), x: dFdx(uv), y: dFdy(uv) }; }
/** Photograph k of an array texture, read through patches. Two reads instead of one: leave it out on weak devices */
export function overPatches(sheet, k, p) { const q = (c) => texture(sheet, c).depth(int(k)).grad(p.x, p.y).rgb; return mix(q(p.a), q(p.b), p.f); }
