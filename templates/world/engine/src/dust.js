// Dust underfoot: on the sand of the wash and the ranch flats each footfall kicks up a small puff that drifts and fades.
// A running step throws more; slickrock gives only a faint trace now and then, the footbridge none.
import * as THREE from 'three/webgpu';
import { cameraViewMatrix, vec3 } from 'three/tsl';

function puffTexture() {
  const s = 64;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  // a few overlapping soft blobs, so a puff is not a perfect disc
  for (const [x, y, r, a] of [[32, 34, 27, 0.85], [24, 30, 17, 0.7], [40, 28, 16, 0.65], [34, 40, 15, 0.6]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createDust({ scene, heightmap: hm, surface, color, amount = 1 }) {      // amount: place.dust.amount, how much a footfall raises (1 loose sand; a trodden gravel walk far less)
  const tex = puffTexture();
  const N = 48;
  const pool = []; const flat = new THREE.PlaneGeometry(1, 1);
  for (let k = 0; k < N; k++) {
    // lit like level ground at that spot (Standard: Lambert gets nothing from a photographed sky and turns black in the shade), so a puff in the shade of a wall or after sunset does not glow
    const m = new THREE.MeshStandardNodeMaterial({ map: tex, roughness: 1, metalness: 0, transparent: true, depthWrite: false, color: new THREE.Color(color).multiplyScalar(1.25) });      // lighter than the ground: fine dust scatters light
    m.normalNode = cameraViewMatrix.transformDirection(vec3(0, 1, 0));
    m.opacity = 0;
    const s = new THREE.Mesh(flat, m); s.receiveShadow = true;
    s.visible = false; s.renderOrder = 4;
    scene.add(s);
    pool.push({ s, m, life: 0, age: 0, vx: 0, vy: 0, vz: 0, size: 0, a: 0, spin: 0 });
  }
  let next = 0; let lastStep = 0;
  const kick = (x, z, run, strength) => {
    const n = run ? 3 : 2;
    for (let q = 0; q < n; q++) {
      const p = pool[next]; next = (next + 1) % N;
      const y = hm.sample(x, z);
      p.s.position.set(x + (Math.random() - 0.5) * 0.25, y + 0.06, z + (Math.random() - 0.5) * 0.25);
      p.age = 0; p.life = (run ? 1.5 : 1.15) + Math.random() * 0.4;
      p.vx = (Math.random() - 0.5) * 0.35; p.vz = (Math.random() - 0.5) * 0.35; p.vy = 0.12 + Math.random() * (run ? 0.3 : 0.16);
      p.size = (run ? 0.42 : 0.3) + Math.random() * 0.14;
      p.a = strength * amount * (0.75 + Math.random() * 0.2);
      p.s.visible = true;
    }
  };
  const update = (dt, player, active) => {
    if (active) {
      const k = Math.floor(player.walkPhase / Math.PI);
      if (k !== lastStep) {
        lastStep = k; const side = k % 2 ? 1 : -1;                       // phase 0: the left foot comes down (gait.js)
        if (player.speed > 0.35) {
          const run = player.speed > 2.6;
          // where the foot lands: a step ahead of the body, to its left or right
          const hx = -Math.sin(player.heading); const hz = -Math.cos(player.heading);
          const fx = player.position.x + hx * 0.28 + hz * 0.09 * side;
          const fz = player.position.z + hz * 0.28 - hx * 0.09 * side;
          const s = surface(fx, fz);
          if (s === 'sand') kick(fx, fz, run, run ? 1 : 0.8);
          else if (s === 'rock' && Math.random() < (run ? 0.5 : 0.2)) kick(fx, fz, run, 0.35);
        }
      }
    }
    for (const p of pool) {
      if (!p.s.visible) continue;
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) { p.s.visible = false; p.m.opacity = 0; continue; }
      p.vy *= 1 - dt * 1.2; p.vx *= 1 - dt * 0.8; p.vz *= 1 - dt * 0.8;
      p.s.position.x += (p.vx + 0.12) * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;   // a light breeze
      const sz = p.size * (0.6 + k * 1.9);
      p.s.scale.set(sz, sz * 0.8, 1); p.s.quaternion.copy(player.camera.quaternion);      // turned to the eye
      p.m.opacity = 0.8 * p.a * Math.min(1, k * 6) * (1 - k) * (1 - k);
    }
  };
  return { update };
}
