// Clear daylight: a photographed sky whose sun is the game's sun, light thrown back into the shade, haze that grows as in clear air.
import { HemisphereLight } from 'three/webgpu';
import { cameraPosition, color, exp, fog, length, mix, normalize, positionWorld, smoothstep, texture, time, uniform, vec2 } from 'three/tsl';

/** sun: [bearing, height] of the sun in the photograph; at: height of the game's sun. The engine turns the picture to the game's bearing, the height it cannot change: five degrees off is the most the picture standard allows */
export function sky({ name, sun, at = sun[1], tint = '#FFFFFF', seen = 1 }) { const off = Math.abs(sun[1] - at); if (off > 5) throw new Error(`the sun of the sky "${name}" stands ${off.toFixed(1)} degrees off the game's: choose another sky, or set the game's sun to ${sun[1]}`); return { name, sun, at, tint, seen }; }
/** What the lit ground and the sky throw into the shade. Without it the shaded side of cars and concrete is nearly black; too much of it and the picture has no dark at all. ground: the colour of the lit ground */
export function bounce({ sky: above = '#B4C8EA', ground, strength = 0.6 }) { return new HemisphereLight(above, ground, strength); }
/** Haze that grows evenly with the distance; the engine's grows with its square, which leaves near ranges bare and swallows the far ones. blue: the colour of the air, share of it against the sky at the horizon */
export function clearAir(scene, { blue = '#7FA3D2', share = 0.72, much = 0.7 } = {}) { const s = scene.userData.realSky; if (!s) return; const to = positionWorld.sub(cameraPosition); scene.fogNode = fog(mix(s.hazeAt(normalize(to)), color(blue), share), exp(length(to).mul(s.S.density).mul(much).negate()).oneMinus()); }
/** Shadows of clouds that drift over the land: the sun itself is weaker there, so that everything takes part, near and far, and no triangle is added. N: the engine's picture of unevenness; size: metres from cloud to cloud; cover: 0 … 1, how much lies in shade; wind: metres a second, [east, south];
 *  dark: what is left of the sun; clear: [[x, z, radius] …], where none ever lies, say where a picture is taken; soft: how wide their edge is; shift: moves them all */
export function cloudShade(sun, { N, size = 900, cover = 0.3, wind = [2.2, 1.4], dark = 0.2, soft = 0.1, shift = [0, 0], clear = [] }) {
  const p = positionWorld.xz.add(vec2(...shift)).sub(vec2(...wind).mul(time)); const at = (k, o) => texture(N, p.mul(1 / k).add(o)).level(4); const n = at(size * 2.6, 0).r.mul(0.7).add(at(size * 1.1, 0.37).g.mul(0.3)); const edge = 0.5 + (0.5 - cover) * 0.3; let shade = smoothstep(edge, edge + soft, n);      // a blurred picture: a cloud three kilometres up has no fine edge
  for (const [x, z, r] of clear) shade = shade.mul(smoothstep(r, r * 1.5, length(positionWorld.xz.sub(vec2(x, z)))));
  const light = uniform(sun.color.clone()).onFrameUpdate((_, self) => self.value.copy(sun.color).multiplyScalar(sun.intensity)); sun.colorNode = light.mul(shade.mul(1 - dark).oneMinus()); return shade;
}
