// What a car's wheels throw up where they leave the paving: dust that hangs a moment, small stones, and dead leaves where some lie beside
// the road. On the paving nothing. Everything is one small picture and one draw, and none at all while nothing flies; how much comes from
// a wheel is worked out in drive-feel.js (`thrown`), the settings are `feel.dust`, `earth`, `leaves` and `foliage` there.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, float, mix, positionGeometry, positionWorld, smoothstep, step as from, texture, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { thrown } from './drive-feel.js';

const MANY = { high: 150, mid: 100, low: 56 }; const PUFF = 0; const STONE = 2; const LEAF = 3;

// four cells side by side: two puffs, a stone, a leaf. White: the colour comes with each piece
function picture() {
  const s = 64; const c = document.createElement('canvas'); c.width = s * 4; c.height = s; const g = c.getContext('2d');
  [[[32, 35, 25, 0.8], [23, 30, 16, 0.6], [42, 27, 15, 0.55]], [[31, 32, 24, 0.7], [41, 37, 17, 0.6], [22, 38, 14, 0.5], [35, 22, 13, 0.5]]].forEach((blobs, k) => { for (const [x, y, r, a] of blobs) { const o = g.createRadialGradient(k * s + x, y, 0, k * s + x, y, r); o.addColorStop(0, `rgba(255,255,255,${a})`); o.addColorStop(0.5, `rgba(255,255,255,${a * 0.42})`); o.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = o; g.fillRect(k * s, 0, s, s); } });
  g.fillStyle = '#b4b4b4'; g.beginPath(); [[14, 36], [22, 18], [40, 14], [51, 28], [46, 46], [26, 51]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](128 + x, y)); g.fill(); g.fillStyle = '#fff'; g.beginPath(); [[18, 32], [24, 19], [40, 16], [46, 27], [30, 34]].forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](128 + x, y)); g.fill();
  g.fillStyle = '#e6e6e6'; g.beginPath(); g.moveTo(198, 32); g.quadraticCurveTo(218, 12, 250, 32); g.quadraticCurveTo(222, 50, 198, 32); g.fill(); g.strokeStyle = '#8c8c8c'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(195, 33); g.lineTo(247, 32); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function createDust({ scene, feel, tier = 'high', ground }) {
  const N = MANY[tier] || MANY.low; const none = { wheel() {}, step() {}, clear() {}, count: () => 0, mesh: null }; const l = feel.leaves; if (!(feel.dust > 0) && !(l === true || l?.length)) return none;
  const geo = new THREE.InstancedBufferGeometry(); { const flat = new THREE.PlaneGeometry(1, 1); geo.index = flat.index; geo.setAttribute('position', flat.attributes.position); geo.setAttribute('uv', flat.attributes.uv); geo.setAttribute('normal', flat.attributes.normal); }
  const buffer = (name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }; const place = buffer('place'); const look = buffer('look'); const tint = buffer('tint');
  // place: middle and size; look: how solid, turned by, cell of the picture, how flat; tint: colour and the height of the ground
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });          /* (the alpha: what flies stays sharp in the picture at speed, drive-blur.js) */
  const P = attribute('place', 'vec4'); const K = attribute('look', 'vec4'); const T = varying(attribute('tint', 'vec4')); const own = varying(vec2(K.x, K.z));
  const q = positionGeometry.xy.mul(vec2(1, K.w)); const c = K.y.cos(); const s = K.y.sin(); const corner = vec2(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c))).mul(P.w); m.positionNode = P.xyz.add(cameraWorldMatrix.mul(vec4(corner, 0, 0)).xyz);
  const dot = texture(picture(), vec2(uv().x.mul(0.94).add(0.03).add(own.y).div(4), uv().y)); const solid = from(1.5, own.y);
  // lit like level ground at that spot, so a puff in the shade does not glow. A puff ends softly at the ground and just before the camera
  m.colorNode = T.rgb.mul(dot.rgb); m.normalNode = cameraViewMatrix.transformDirection(vec3(0, 1, 0)); m.opacityNode = dot.a.mul(own.x).mul(mix(smoothstep(-0.02, 0.28, positionWorld.y.sub(T.w)).mul(smoothstep(0.8, 3, positionWorld.sub(cameraPosition).length())), float(1), solid));
  const mesh = new THREE.Mesh(geo, m); mesh.name = 'drive-dust'; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 8; geo.instanceCount = 1; scene.add(mesh); let first = 4;          /* drawn once with nothing in it while the landmark loads, or the first puff would make the picture stop */
  const bits = Array.from({ length: N }, () => ({ life: 0 })); let next = 0; let some = false; const due = new Float32Array(12); const earth = new THREE.Color(feel.earth); const leaf = feel.foliage.map((k) => new THREE.Color(k)); const r = Math.random;
  const add = (kind, x, z, S) => {
    const b = bits[next]; next = (next + 1) % N; const fx = -Math.sin(S.yaw); const fz = -Math.cos(S.yaw); const side = r() - 0.5; const y = ground(x, z); some = true; b.kind = kind === PUFF && r() < 0.5 ? 1 : kind; b.age = 0; b.low = y; b.turn = r() * 6.28; b.x = x + side * 0.16 - fx * 0.2; b.z = z + (r() - 0.5) * 0.16 - fz * 0.2;
    const go = kind === PUFF ? 0.42 + 0.2 * r() : kind === STONE ? 0.55 + 0.3 * r() : 0.5 + 0.25 * r(); const wide = kind === PUFF ? 0.9 : kind === STONE ? 2.2 : 1.6; b.vx = fx * S.v * go + fz * side * wide; b.vz = fz * S.v * go - fx * side * wide;
    if (kind === PUFF) { b.life = 1 + 0.9 * r(); b.size = 0.45 + 0.25 * r(); b.grow = 1.3 + 0.8 * r(); b.solid = (0.42 + 0.3 * r()) * Math.min(1, 0.45 + Math.abs(S.v) / 22); b.vy = 0.6 + r(); b.y = y + 0.15; b.spin = side * 0.8; b.flat = 1; b.c = earth; b.shade = 1.25 + 0.3 * r(); }
    else if (kind === STONE) { b.life = 0.9; b.size = 0.03 + 0.045 * r() * r(); b.grow = 0; b.solid = 1; b.vy = 1.1 + 2 * r(); b.y = y + 0.05; b.spin = 9 * side; b.flat = 0.8; b.c = earth; b.shade = 0.5 + 0.45 * r(); }
    else { b.life = 1.5 + r(); b.size = 0.07 + 0.06 * r(); b.grow = 0; b.solid = 1; b.vy = 1 + 1.5 * r(); b.y = y + 0.06; b.spin = 7 * (r() - 0.5); b.flat = 1; b.c = leaf[Math.floor(r() * leaf.length)]; b.shade = 0.75 + 0.5 * r(); }
  };
  return {
    mesh, count: () => bits.filter((b) => b.life > 0).length,
    // wheel i (0, 1 in front) at x, z on ground this loose
    wheel(i, dt, x, z, loose, S, along) { const n = thrown(feel, loose, S.v, along, i > 1); for (let k = 0; k < 3; k++) { if (!n[k]) { due[i * 3 + k] = 0; continue; } due[i * 3 + k] += n[k] * dt * Math.sqrt(N / 150); while (due[i * 3 + k] >= r()) { due[i * 3 + k] -= 1; add([PUFF, STONE, LEAF][k], x, z, S); if (due[i * 3 + k] < 0) break; } } },
    step(dt) {
      if (!some) { if (first > 0 && --first === 0) mesh.visible = false; return; } first = 0; let n = 0;
      for (const b of bits) {
        if (!(b.life > 0)) continue; b.age += dt; if (b.age >= b.life) { b.life = 0; continue; } const t = b.age / b.life; const drag = Math.exp(-dt * (b.kind < 2 ? 1.6 : b.kind === STONE ? 0.5 : 1.7)); b.vx *= drag; b.vz *= drag;
        if (b.kind < 2) b.vy *= drag; else b.vy -= dt * (b.kind === STONE ? 9.8 : 2.6 + 1.5 * Math.sin(b.age * 11 + b.turn)); b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.turn += b.spin * dt;
        if (b.kind >= 2 && b.y < b.low + 0.02) { b.y = b.low + 0.02; b.vy *= -0.3; b.vx *= 0.6; b.vz *= 0.6; b.spin *= 0.4; }
        const a = b.kind < 2 ? b.solid * Math.min(1, t * 9) * (1 - t) ** 1.4 : Math.min(1, (1 - t) * 4); const flip = b.kind === LEAF ? 0.3 + 0.7 * Math.abs(Math.cos(b.age * b.spin + b.turn)) : b.flat; const size = b.size + b.grow * Math.sqrt(t);
        place.array.set([b.x, b.y + (b.kind < 2 ? size * 0.25 : 0), b.z, size], n * 4); look.array.set([a, b.turn, b.kind, flip], n * 4); tint.array.set([b.c.r * b.shade, b.c.g * b.shade, b.c.b * b.shade, b.low], n * 4); n++;
      }
      some = n > 0; mesh.visible = some; geo.instanceCount = Math.max(1, n); if (n) for (const a of [place, look, tint]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
    },
    clear() { for (const b of bits) b.life = 0; due.fill(0); if (some) { some = false; mesh.visible = false; } },
  };
}
