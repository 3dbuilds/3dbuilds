// The shadows of thin things: flagpoles, canes, tent poles, railings, ropes. One point of the shadow map is wider than such a
// thing, so its shadow there breaks into dashes and flickers. Here it is worked out instead: each stick throws one strip on the
// ground, as dark and as soft as the real sun (half a degree wide) would make it at that height. The same on every quality tier.
//   const slim = scene.userData.slim;
//   slim.add([{ from: [x, y, z], to: [x, y, z], r: 0.017, r2: 0.012 }])      foot and top in the world, radius at the foot and at the top (metres)
//   slim.fill(0.3)      how much of the sun's light comes back out of the ground beside a shadow (snow: 0.2 to 0.4; elsewhere 0, the default)
// The stick itself must not cast a shadow as well (castShadow = false). A stick in the shade of something big: leave it out.
import * as THREE from 'three/webgpu';
import { asin, attribute, cameraPosition, clamp, exp, float, fwidth, length, max, mix, positionWorld, sqrt, uniform, varying, vec3 } from 'three/tsl';

const SUN = 0.00465;                                                  // half the width of the sun, in radians
const STEP = 0.35;                                                    // metres of shadow between two points, so that it follows the ground

// where the shadow of a point falls: down along the light until it meets the ground
export function fall(p, sun, ground) {
  let x = p[0]; let z = p[2]; let y = ground(x, z, p[1]);
  for (let i = 0; i < 5; i++) { const t = Math.max(0, p[1] - y) / sun.y; x = p[0] - sun.x * t; z = p[2] - sun.z * t; y = ground(x, z, p[1]); }
  return [x, y, z, Math.max(0, p[1] - y) / sun.y];                    // the last number: metres the light travelled past the stick
}

export function createSlimShadows(scene, heightmap, { sunDir, sun, sky = null, hemi = null }) {
  const list = []; let dirty = false; let mesh = null; const at = new THREE.Vector3(0, -1, 0);
  const S = { sun: uniform(new THREE.Color(0, 0, 0)), sky: uniform(new THREE.Color(1, 1, 1)), fill: uniform(0), haze: uniform(0) };
  let m = null;
  const material = () => {
    const mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, premultipliedAlpha: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); mat.fog = false;
    const v = varying(attribute('strip', 'vec3'));                    // metres from the middle line, radius of the stick here, softness here
    // how much of the round sun a bar of this width covers, seen from this point of the ground. Smaller than a pixel: spread over one, just as much light missing
    const p = max(v.z, fwidth(v.x).mul(0.8)); const part = (q) => { const t = clamp(q.div(p), -1, 1).toVar(); return t.mul(sqrt(max(float(1).sub(t.mul(t)), 0))).add(asin(t)).div(Math.PI).add(0.5); };
    const dark = part(v.x.add(v.y)).sub(part(v.x.sub(v.y)));
    const left = vec3(S.sky).add(vec3(S.sun).mul(S.fill)).div(max(vec3(S.sky).add(vec3(S.sun)), vec3(1e-4)));                 // light left without the sun
    const h = length(positionWorld.sub(cameraPosition)).mul(S.haze); mat.colorNode = mix(vec3(1), left, dark.mul(exp(h.mul(h).negate()))); mat.opacityNode = float(1);
    return mat;
  };
  const build = () => {
    const pos = []; const strip = []; const idx = []; const ground = (x, z, near) => heightmap.ground(x, z, near); at.copy(sunDir);
    if (sunDir.y > 0.02) for (const s of list) {
      const a = fall(s.from, sunDir, ground); const b = fall(s.to, sunDir, ground); const n = Math.min(80, Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / STEP))); const pts = [];
      for (let i = 0; i <= n; i++) { const u = i / n; pts.push([...fall(s.from.map((v, k) => v + (s.to[k] - v) * u), sunDir, ground), s.r + ((s.r2 ?? s.r) - s.r) * u]); }
      const base = pos.length / 3;
      pts.forEach((q, i) => {
        const e = pts[Math.max(0, i - 1)]; const f = pts[Math.min(n, i + 1)]; let dx = f[0] - e[0]; let dz = f[2] - e[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const soft = Math.max(0.002, q[3] * SUN); const w = q[4] + soft + 0.05;
        for (const side of [-1, 1]) { const x = q[0] - dz * w * side; const z = q[2] + dx * w * side; pos.push(x, ground(x, z, q[1] + 0.3) + 0.02, z); strip.push(w * side, q[4], soft); }
        if (i < n) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      });
    }
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; } if (!idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('strip', new THREE.Float32BufferAttribute(strip, 3)); g.setIndex(idx); g.computeBoundingSphere();
    m ||= material(); m.side = THREE.DoubleSide; mesh = new THREE.Mesh(g, m); mesh.name = 'slim shadows'; mesh.renderOrder = 1; scene.add(mesh);
  };
  const api = {
    list, S,
    add(items) { list.push(...[items].flat()); dirty = true; return api; },
    clear() { list.length = 0; dirty = true; return api; },
    fill(v) { S.fill.value = v; return api; },
    // every frame: the light as it is now; the strips again when the sun has moved
    update() {
      if (!list.length && !mesh) return;
      S.sun.value.copy(sun.color).multiplyScalar(sun.intensity * Math.max(0, sunDir.y));
      if (sky) { S.sky.value.copy(sky.S.mean.value); S.haze.value = sky.S.density.value; } else if (hemi) S.sky.value.copy(hemi.color).multiplyScalar(hemi.intensity);
      if (dirty || at.distanceToSquared(sunDir) > 2e-6) { dirty = false; build(); }
    },
  };
  return api;
}
