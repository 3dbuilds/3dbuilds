// The open sea, seen from above: a long swell, wind ripples, the sky and the sun mirrored in them, green water near the land and white
// surf along the coast. It knows no landmark:
//   const sea = createSea({ sky: world.realSky, sun: world.sun, tier: 'low',
//     y: 0,                                             the height of the sea
//     shore: { height: (x, z) => metres, box: [x0, z0, x1, z1], cell: 4 },      where the coast is; left out, there is no surf
//     swell: { from: 310, height: 2, length: 160 },      compass degrees it comes from, metres, metres from crest to crest
//     wind: 6,                                          metres a second: how rough, and how wide the sun's path is
//     color: { deep, shallow, foam }, reach: 11500 })    how far it goes
//   scene.add(sea.mesh);   sea.update(dt, camera);
// Nothing moves up and down: from a road high over the water that does not show. It is not made for water one stands beside.
import * as THREE from 'three/webgpu';
import { Fn, abs, cameraPosition, clamp, dot, exp, float, max, min, mix, normalize, positionLocal, positionWorld, pow, reflect, renderGroup, sin, smoothstep, sqrt, texture, uniform, vec2, vec3 } from 'three/tsl';
import { REACH, ripples, shoreMap } from './shore.js';

const RAD = Math.PI / 180;
export function createSea({ sky, sun, tier = 'high', y = 0, shore = null, swell = {}, wind = 6, color = {}, reach = 11500 }) {
  const low = tier === 'low'; const u = (v) => uniform(v).setGroup(renderGroup); const time = u(0); const lift = u(0); const beam = u(new THREE.Color(1, 1, 1)); const up = u(1); const { from = 310, height = 2, length = 160 } = swell;
  const deep = u(new THREE.Color(color.deep || '#15556A')); const shallow = u(new THREE.Color(color.shallow || '#4FA79C')); const foamC = u(new THREE.Color(color.foam || '#F1F4F2'));
  const r = ripples(); const rip = new THREE.DataTexture(r.data, r.size, r.size, THREE.RGBAFormat); Object.assign(rip, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: low ? 4 : 8, needsUpdate: true });
  let coast = null; if (shore) { const m = shoreMap(shore); coast = new THREE.DataTexture(m.data, m.nx, m.nz, THREE.RGFormat); Object.assign(coast, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, needsUpdate: true, unpackAlignment: 1 }); }
  // ---- the disc: rings that widen outwards, carried along under the camera
  const rings = 30; const geo = new THREE.RingGeometry(1, 2, 72, rings); const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const n = Math.floor(i / 73); const a = ((i % 73) / 72) * Math.PI * 2; const d = n === 0 ? 0 : 20 * (reach / 20) ** ((n - 1) / (rings - 1)); pos.setXYZ(i, Math.cos(a) * d, 0, -Math.sin(a) * d); } geo.computeBoundingSphere();
  const m = new THREE.MeshBasicNodeMaterial(); const mesh = new THREE.Mesh(geo, m); mesh.name = 'sea'; mesh.position.y = y; mesh.frustumCulled = false; mesh.receiveShadow = false;
  // the last stretch rises to where the true horizon lies, or the sea would end below it
  m.positionNode = Fn(() => { const d = positionLocal.xz.length(); return vec3(positionLocal.x, positionLocal.y.add(lift.mul(smoothstep(reach * 0.8, reach, d))), positionLocal.z); })();

  const P = positionWorld.xz; const way = positionWorld.sub(cameraPosition); const far = way.length(); const bytes = (p, tile, dx, dz) => texture(rip, p.div(tile).add(vec2(dx, dz).mul(time))); const slopeOf = (t) => t.rg.sub(128 / 255).mul(255 / 42);
  const turned = (a) => { const c = Math.cos(a); const s = Math.sin(a); return vec2(P.x.mul(c).sub(P.y.mul(s)), P.x.mul(s).add(P.y.mul(c))); };
  const node = Fn(() => {
    // ---- the shape of the water, as slopes. What is too small to see from here goes into `rough` instead
    const broad = texture(rip, P.div(2900)).a.toVar(); const gust = smoothstep(0.25, 0.95, broad).toVar();
    // the pattern repeats, so it is bent by soft noise and laid twice at sizes and angles that never line up; each layer goes before its repeats show
    const n1 = texture(rip, turned(0.8).div(1370).add(vec2(0.0004, 0).mul(time))).a.toVar(); const n2 = texture(rip, turned(2.3).div(910)).a.toVar(); const bend = vec2(n1, n2).sub(0.5).mul(90).toVar(); const near = float(1).sub(smoothstep(350, 1500, far)).toVar();
    const a = slopeOf(texture(rip, turned(0.4).add(bend).div(310).add(vec2(0.0035, 0.0022).mul(time)))); const a2 = slopeOf(texture(rip, turned(1.23).add(bend.yx).div(523).add(vec2(-0.0018, 0.0021).mul(time)))); const b = slopeOf(texture(rip, turned(1.7).add(bend.mul(0.6)).div(97).add(vec2(0.008, -0.005).mul(time))));
    const s = a.mul(mix(0.02, 0.055, n1)).add(a2.mul(mix(0.05, 0.02, n1))).add(b.mul(mix(0.03, 0.075, n2)).mul(near)).toVar(); if (!low) s.addAssign(slopeOf(bytes(turned(2.9), 17, -0.03, 0.022)).mul(0.055).mul(near));
    s.mulAssign(mix(0.6, 1.15, gust).mul(wind / 6));
    const edge = float(REACH).toVar(); const beach = float(0).toVar();
    if (coast) { const [x0, z0, x1, z1] = shore.box; const at = P.sub(vec2(x0, z0)).div(vec2(x1 - x0, z1 - z0)); const c = texture(coast, at).rg; const inside = smoothstep(0, 0.02, min(min(at.x, at.y), min(float(1).sub(at.x), float(1).sub(at.y)))); edge.assign(mix(float(REACH), c.r.mul(c.r).mul(REACH), inside)); beach.assign(c.g.mul(inside)); }
    const open = smoothstep(20, 170, edge).toVar();
    // three trains of swell, a little apart in direction and length, so the crests come and go
    for (const [turn, l, k] of [[0, 1, 0.5], [0.22, 0.73, 0.3], [-0.3, 0.47, 0.2]]) { const h = from * RAD + Math.PI + turn; const dx = Math.sin(h); const dz = -Math.cos(h); const w = (Math.PI * 2) / (length * l); const ph = P.x.mul(dx * w).add(P.y.mul(dz * w)).sub(time.mul(Math.sqrt(9.8 * w))).add(n1.mul(4 + turn * 9)).add(n2.mul(3.5 - turn * 8)); s.addAssign(vec2(dx, dz).mul(sin(ph).mul((height / 2) * k * w * 1.6)).mul(mix(0.35, 1, open)).mul(smoothstep(0.15, 0.85, turn > 0 ? n1 : turn < 0 ? n2 : float(1).sub(n1.sub(n2).abs()))).mul(mix(1, 0.45, smoothstep(700, 4000, far)))); }
    const rough = mix(0.0045, 0.034, smoothstep(60, 2600, far)).mul(mix(0.55, 1.25, gust)).mul(wind / 6).toVar();
    const n = normalize(vec3(s.x.negate(), 1, s.y.negate())).toVar(); const eye = normalize(way).negate().toVar();
    // ---- the sky in it. Seen flatly one looks at the sides of the waves that face the eye: they mirror higher sky and more of the water's own colour
    const c = clamp(dot(n, eye), 0, 1); const lean = sqrt(rough).mul(0.9); const F = float(0.02).add(float(0.98).mul(pow(float(1).sub(clamp(c.add(lean.mul(float(1).sub(c))), 0, 1)), 5))).toVar();
    const d = reflect(eye.negate(), n).toVar(); d.y.assign(abs(d.y).add(lean.mul(0.8))); const mirrored = (sky?.skyAt ? sky.skyAt(normalize(d)) : vec3(0.45, 0.6, 0.75)).toVar();
    // ---- the sun's path: how many of the small waves are turned just so that they show it
    const half = normalize(eye.add(sky ? sky.S.sun : vec3(0, 1, 0))).toVar(); const facing = max(dot(half, n), 0.05); const tan2 = float(1).sub(facing.mul(facing)).div(facing.mul(facing)); const share = exp(tan2.div(rough).negate()).div(rough.mul(Math.PI)).div(pow(facing, 4)); const cv = max(dot(eye, n), 0.06);
    const glint = min(share.mul(0.02 / 4).div(cv).mul(mix(1, 3.5, smoothstep(0.5, 0.05, cv))), low ? 4.5 : 7).mul(vec3(beam));
    // ---- its own colour, and the surf
    const green = exp(edge.div(mix(26, 60, beach)).negate()).toVar(); const own = mix(vec3(deep), vec3(shallow), green.mul(0.85)).mul(mix(0.86, 1.1, broad)).toVar();
    const white = float(0).toVar();
    if (coast) {
      const lace = texture(rip, turned(0.9).div(37).add(vec2(0.004, 0.003).mul(time))).b.mul(0.6).add(texture(rip, turned(2.2).div(11.5)).b.mul(0.4)).toVar(); const patch = texture(rip, P.div(520).add(vec2(0.0012, 0).mul(time))).a.toVar();
      const wide = mix(18, 85, beach).toVar(); const near_ = float(1).sub(smoothstep(0, 1, edge.div(wide))).toVar();
      // breakers roll in one behind the other: a bright front, and the lace it leaves behind (seawards)
      const slide = texture(rip, turned(1.1).div(690)).a.toVar(); const run = edge.add(patch.sub(0.5).mul(46)).add(texture(rip, turned(2.9).div(230)).a.sub(0.5).mul(16)).div(mix(13, 27, beach)).add(slide.mul(2.6)).add(time.mul(0.09)).toVar(); const f = run.fract().toVar(); const front = smoothstep(0, 0.05, f).mul(float(1).sub(smoothstep(0.06, 0.62, f)));
      const breaking = front.mul(smoothstep(0.03, 0.4, near_)).mul(smoothstep(0.42, 0.72, texture(rip, turned(2.6).add(vec2(run.floor().mul(83), run.floor().mul(47))).div(330)).a.add(near_.mul(0.3)))).toVar();
      const wash = float(1).sub(smoothstep(0, mix(6, 11, beach), edge.sub(1).add(sin(time.mul(0.5).add(patch.mul(9))).mul(2)))); const trail = near_.mul(near_).mul(0.5);
      const cover = clamp(breaking.mul(1.1).add(wash.mul(1.1)).add(trail), 0, 1.25); white.assign(clamp(smoothstep(float(1.02).sub(cover), float(1.5).sub(cover.mul(0.7)), lace.add(0.05)), 0, 1));
      own.assign(mix(own, vec3(shallow).mul(1.35), clamp(cover, 0, 1).mul(0.45)));      // air in the water: milky round the foam
    }
    // a few whitecaps far out, more in the gusts
    if (wind > 5) { const cap = texture(rip, turned(0.4).div(vec2(120, 210)).add(vec2(0.006, 0.002).mul(time))).b; white.assign(max(white, smoothstep(0.988, 1, cap.mul(mix(0.985, 1.004, gust))).mul(open).mul(0.5).mul(float(1).sub(smoothstep(900, 3500, far))))); }
    // ---- the light on it: the sky's, the sun's
    const light = (sky ? vec3(sky.S.mean) : vec3(1.6)).add(vec3(beam).mul(up)).div(Math.PI);
    const water = own.mul(light).mul(float(1).sub(F)).add(mirrored.mul(F)).add(glint);
    return mix(water, vec3(foamC).mul(light).mul(1.4), white.mul(0.95));      // foam stands up and catches more sun than flat ground
  });
  m.colorNode = node();
  const drop = (cam) => { const h = Math.max(0, cam.position.y - y); return Math.max(0, h - reach * Math.sqrt((2 * h) / 6371000)); };      // how far under the true horizon the disc would end
  return {
    mesh, material: m,
    update(dt, camera) { time.value += dt; mesh.position.x = camera.position.x; mesh.position.z = camera.position.z; lift.value = drop(camera); beam.value.copy(sun.color).multiplyScalar(sun.intensity); up.value = Math.max(0, sky ? sky.S.sun.value.y : 1); },
    dispose() { geo.dispose(); m.dispose(); rip.dispose(); coast?.dispose(); },
  };
}
