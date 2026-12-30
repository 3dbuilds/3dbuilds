// Life on the ground: lizards basking on the slickrock beside the trail, doing their push-ups and darting
// off when you come close, and ravens strutting on the flats and the ledge that croak and take off as you approach.
// Both come back to their spot once you have walked on.
import * as THREE from 'three/webgpu';
import { createRaven } from './raven.js';

function lizardMesh() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x8A6A4A, roughness: 0.75 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xB59A72, roughness: 0.8 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x3D5C8C, roughness: 0.6 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 6), skin); body.scale.set(1, 0.42, 2.0); body.position.y = 0.025;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), skin); head.scale.set(0.9, 0.6, 1.4); head.position.set(0, 0.03, -0.12);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.2, 6), skin); tail.rotation.x = Math.PI / 2; tail.position.set(0, 0.018, 0.19);
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), blue); spot.position.set(0.04, 0.03, -0.04);    // the blotch behind the arm
  const spot2 = spot.clone(); spot2.position.x = -0.04;
  const legs = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.016), belly);
    l.position.set(x * 0.05, 0.012, z * 0.045); l.rotation.y = x * z * 0.5;
    legs.push(l); g.add(l);
  }
  g.add(body, head, tail, spot, spot2);
  for (const m of g.children) m.castShadow = true;
  g.userData = { head, tail, legs, body };
  return g;
}

// spots: where the landmark has them, as [metres along the trail, metres to the side]
export function createFauna({ scene, manifest, heightmap: hm, sound, spots: { lizards: lizardSpots = [], ravens: ravenSpots = [] } = {} }) {
  const route = manifest.route.points;
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]));
  const along = (m, off) => {
    let i = 1; while (i < route.length - 1 && cum[i] < m) i++;
    const a = route[i - 1]; const b = route[i];
    const tx = b[0] - a[0]; const tz = b[2] - a[2]; const l = Math.hypot(tx, tz) || 1;
    return [b[0] - (tz / l) * off, b[2] + (tx / l) * off];
  };
  // animals stay on the ground level, whichever level the player is on
  const ground = (x, z) => hm.sample(x, z, -Infinity);
  const fits = (x, z) => hm.walkable(x, z, -Infinity);
  const total = cum[cum.length - 1];
  const lizards = [];
  // basking spots on the slickrock part of the climb, a few metres off the line
  for (const [m, off] of lizardSpots) {
    if (m > total - 20) continue;
    const spot = [off, -off, off * 0.6, -off * 0.6].map((o) => along(m, o)).find(([x, z]) => fits(x, z));
    if (!spot) continue;
    const [x, z] = spot;
    const g = lizardMesh();
    g.scale.setScalar(1.7);                      // a collared lizard's size: big enough to notice from the trail
    g.position.set(x, ground(x, z), z);
    g.rotation.y = Math.random() * Math.PI * 2;
    scene.add(g);
    lizards.push({ g, home: [x, z], state: 'bask', t: Math.random() * 3, run: null, bob: 0 });
  }
  const ravens = [];
  for (const [m, off] of ravenSpots) {
    const [x, z] = along(m, off);
    if (!fits(x, z)) continue;
    const g = createRaven();
    g.position.set(x, ground(x, z), z);
    g.rotation.y = Math.random() * Math.PI * 2;
    scene.add(g);
    ravens.push({ g, home: [x, z], state: 'ground', t: Math.random() * 2, hop: null, fly: null, away: 0 });
  }

  const update = (dt, player) => {
    const px = player.position.x; const pz = player.position.z;
    for (const L of lizards) {
      const { g } = L; const u = g.userData;
      const d = Math.hypot(g.position.x - px, g.position.z - pz);
      L.t -= dt;
      if (L.state === 'bask') {
        g.visible = true;
        if (L.t < 0) { L.bob = 0.6; L.t = 2 + Math.random() * 5; }             // push-ups now and then
        if (L.bob > 0) { L.bob -= dt; g.position.y = ground(g.position.x, g.position.z) + Math.max(0, Math.sin(L.bob * 16)) * 0.018; }
        u.tail.rotation.y = Math.sin(performance.now() / 900 + L.home[0]) * 0.15;
        if (d < 3.4) {
          // dart away from the walker, to rock it can stand on
          let best = null;
          for (let k = 0; k < 10; k++) {
            const a = Math.atan2(g.position.x - px, g.position.z - pz) + (Math.random() - 0.5) * 1.6;
            const r = 2.5 + Math.random() * 2.5;
            const tx = g.position.x + Math.sin(a) * r; const tz = g.position.z + Math.cos(a) * r;
            if (fits(tx, tz)) { best = [tx, tz]; break; }
          }
          if (best) { L.state = 'run'; L.run = { from: [g.position.x, g.position.z], to: best, k: 0 }; g.rotation.y = Math.atan2(-(best[0] - g.position.x), -(best[1] - g.position.z)); }
          else { L.state = 'gone'; g.visible = false; }
        }
      } else if (L.state === 'run') {
        const r = L.run; r.k = Math.min(1, r.k + dt * 2.6);
        const e = 1 - (1 - r.k) ** 2;
        const x = r.from[0] + (r.to[0] - r.from[0]) * e; const z = r.from[1] + (r.to[1] - r.from[1]) * e;
        g.position.set(x, ground(x, z), z);
        const w = Math.sin(performance.now() / 22);
        u.legs.forEach((l, i) => { l.rotation.y = (i % 3 === 0 ? 1 : -1) * w * 0.8; });
        u.tail.rotation.y = w * 0.5;
        if (r.k >= 1) { L.state = 'hide'; L.t = 4; }
      } else if (L.state === 'hide') {
        if (L.t < 0 && d > 5) { L.state = 'bask'; L.t = 2; }
      } else if (L.state === 'gone' && d > 25) {
        g.position.set(L.home[0], ground(L.home[0], L.home[1]), L.home[1]); L.state = 'bask';
      }
      if (L.state === 'hide' && d > 30) {                                         // walked on: back to its warm spot
        g.position.set(L.home[0], ground(L.home[0], L.home[1]), L.home[1]); L.state = 'bask';
      }
    }
    for (const R of ravens) {
      const { g } = R; const u = g.userData;
      const d = Math.hypot(g.position.x - px, g.position.z - pz);
      R.t -= dt;
      if (R.state === 'ground') {
        g.visible = true;
        // a strut: peck, look about, now and then a short hop
        R.peck = (R.peck || 0) + ((R.t % 3 < 0.7 && !R.hop ? 0.6 + 0.4 * Math.sin(performance.now() / 90) : 0) - (R.peck || 0)) * Math.min(1, dt * 9); u.peck(R.peck);
        u.head.rotation.y = Math.sin(Math.floor(performance.now() / 700 + R.home[0] * 3) * 2.4) * 0.6 * (1 - R.peck);
        if (R.t < 0) {
          R.t = 1.5 + Math.random() * 3;
          const a = Math.random() * Math.PI * 2; const tx = g.position.x + Math.sin(a) * 0.5; const tz = g.position.z + Math.cos(a) * 0.5;
          if (fits(tx, tz)) { R.hop = { from: [g.position.x, g.position.z], to: [tx, tz], k: 0 }; g.rotation.y = Math.atan2(-(tx - g.position.x), -(tz - g.position.z)); }
          if (Math.random() < 0.25 && d < 40) sound.caw({ dist: d, n: 1 });
        }
        if (R.hop) {
          const h = R.hop; h.k = Math.min(1, h.k + dt * 4);
          const x = h.from[0] + (h.to[0] - h.from[0]) * h.k; const z = h.from[1] + (h.to[1] - h.from[1]) * h.k;
          g.position.set(x, ground(x, z) + Math.sin(h.k * Math.PI) * 0.12, z);
          if (h.k >= 1) R.hop = null;
        }
        if (d < 6.5) {
          sound.caw({ dist: d });
          const a = Math.atan2(g.position.x - px, g.position.z - pz) + (Math.random() - 0.5) * 0.8;
          u.fold(false);
          R.state = 'fly'; R.fly = { a, k: 0, y0: g.position.y, x0: g.position.x, z0: g.position.z };
          g.rotation.y = Math.atan2(-Math.sin(a), -Math.cos(a));
        }
      } else if (R.state === 'fly') {
        const f = R.fly; f.k += dt;
        const dist = f.k * 7 + f.k * f.k * 1.5;
        g.position.set(f.x0 + Math.sin(f.a) * dist, f.y0 + Math.min(30, f.k * 3.2 + f.k * f.k * 0.8), f.z0 + Math.cos(f.a) * dist);
        const flap = Math.sin(f.k * 22) * 0.9;
        u.flap(flap); u.head.rotation.y = 0;
        g.rotation.x = -0.25;
        if (f.k > 9) { R.state = 'away'; g.visible = false; R.away = 0; }
      } else if (R.state === 'away') {
        R.away += dt;
        const hd = Math.hypot(R.home[0] - px, R.home[1] - pz);
        if (R.away > 40 && hd > 45) {
          g.position.set(R.home[0], ground(R.home[0], R.home[1]), R.home[1]);
          g.rotation.set(0, Math.random() * Math.PI * 2, 0); u.fold(true);
          R.state = 'ground'; R.t = 2;
        }
      }
    }
  };
  return { update, lizards, ravens };
}

// Three dark birds circling high over a point.
export function createCircling(scene, centre) {
  const birds = [];
  for (let i = 0; i < 3; i++) {
    const g = createRaven({ shadow: false }); g.userData.fold(false);
    Object.assign(g.userData, { r: 26 + i * 13, h: 26 + i * 7, sp: 0.16 - i * 0.03, ph: i * 2.1 });
    scene.add(g);
    birds.push(g);
  }
  const update = (elapsed) => {
    for (const b of birds) {
      const u = b.userData; const a = elapsed * u.sp + u.ph;
      b.position.set(centre[0] + Math.cos(a) * u.r, centre[1] + u.h + Math.sin(a * 1.7) * 2, centre[2] + Math.sin(a) * u.r * 0.8);
      b.rotation.y = Math.PI - a;
      const flap = Math.sin(elapsed * 5 + u.ph) * (0.25 + 0.3 * Math.max(0, Math.sin(elapsed * 0.4 + u.ph)));
      u.flap(flap);
      b.rotation.z = -0.25;                                     // leaning into the turn
    }
  };
  return { update };
}
