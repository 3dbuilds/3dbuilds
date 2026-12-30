// The guide star: one small twinkling star that shows the way back. It is not a companion (with a star
// always there the walk is too easy): it comes only when the traveler has strayed far, and goes when they are back.
// It hangs a few steps ahead at the height of the eyes, always inside the picture; when the way lies behind, at the side
// the player should turn to. Its place is worked out as an angle to the camera and eased as an angle, so it never jumps.
import * as THREE from 'three/webgpu';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function starTexture() {
  const s = 128;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const m = s / 2;
  const glow = g.createRadialGradient(m, m, 0, m, m, m);
  glow.addColorStop(0, 'rgba(255,250,235,1)');
  glow.addColorStop(0.1, 'rgba(255,230,170,.72)');
  glow.addColorStop(0.3, 'rgba(255,186,90,.1)');
  glow.addColorStop(1, 'rgba(255,170,60,0)');
  g.fillStyle = glow; g.fillRect(0, 0, s, s);
  // four long rays and four short ones
  g.globalCompositeOperation = 'lighter';
  const ray = (ang, len, w, a) => {
    g.save(); g.translate(m, m); g.rotate(ang);
    const lg = g.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, `rgba(255,248,215,${a})`); lg.addColorStop(1, 'rgba(255,220,140,0)');
    g.fillStyle = lg;
    g.beginPath(); g.moveTo(0, -w); g.lineTo(len, 0); g.lineTo(0, w); g.closePath(); g.fill();
    g.restore();
  };
  for (let k = 0; k < 4; k++) ray(k * Math.PI / 2, m * 0.85, 3.4, 0.9);
  for (let k = 0; k < 4; k++) ray(Math.PI / 4 + k * Math.PI / 2, m * 0.36, 1.8, 0.22);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// On white ground light added to light shows nothing. There the star is ink instead of light: a yellow star with a thin
// dark blue rim, laid over the picture, so it reads on snow and on bare rock alike. Just as small, no glow.
function inkTexture() {
  const s = 128; const m = s / 2;
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d');
  const shape = (R, r) => {
    g.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; const q = k % 2 ? r : R; g.lineTo(m + Math.cos(a) * q, m + Math.sin(a) * q); }
    g.closePath();
  };
  g.lineJoin = 'round';
  g.shadowColor = 'rgba(20,44,84,.55)'; g.shadowBlur = 7;
  shape(m * 0.62, m * 0.17);
  g.strokeStyle = 'rgba(24,48,88,.9)'; g.lineWidth = 9; g.stroke();
  g.shadowBlur = 0;
  const f = g.createRadialGradient(m, m, 0, m, m, m * 0.6);
  f.addColorStop(0, '#fff0b0'); f.addColorStop(0.4, '#ffcf45'); f.addColorStop(1, '#f5a315');
  g.fillStyle = f; g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const glowMaterial = (map, ink) => {
  const m = new THREE.SpriteNodeMaterial({ map, transparent: true, depthWrite: false, depthTest: true, blending: ink ? THREE.NormalBlending : THREE.AdditiveBlending });
  m.fog = false;
  m.toneMapped = false;
  return m;
};

// onWhite: the ground is snow (a snowy landmark, or snowy weather)
export function createGuideStar({ scene, player, heightmap, onWhite = false }) {
  const star = new THREE.Sprite(glowMaterial(onWhite ? inkTexture() : starTexture(), onWhite));
  star.renderOrder = 10;
  star.visible = false;
  scene.add(star);
  const AHEAD = 5;                                          // metres from the traveler
  let alpha = 0; let time = 0; let ang = 0; let high = 0; let placed = false;

  // info: { show, aim: { x, z } }
  const update = (dt, info) => {
    time += dt;
    const show = Boolean(info && info.show);
    alpha += ((show ? 1 : 0) - alpha) * Math.min(1, dt * (show ? 2.5 : 4));
    if (alpha <= 0.02) { alpha = show ? alpha : 0; star.visible = false; placed = false; if (!show) return; }
    if (!info || !info.aim) { star.visible = false; return; }
    const px = player.position.x; const pz = player.position.z;
    // which way, seen from the camera: > 0 to the left. Almost straight behind, it stays on the side where it was
    const edge = Math.min(0.6, 0.42 * (player.camera ? player.camera.aspect : 1));
    const rel = wrap(Math.atan2(-(info.aim.x - px), -(info.aim.z - pz)) - player.camYaw);
    let want = Math.max(-edge, Math.min(edge, rel));
    if (placed && Math.abs(rel) > 2.5) want = ang < 0 ? -edge : edge;
    if (!placed) ang = want; else ang += (want - ang) * Math.min(1, dt * 2.6);
    const yaw = player.camYaw + ang; const x = px - Math.sin(yaw) * AHEAD; const z = pz - Math.cos(yaw) * AHEAD;
    const up = Math.max(player.position.y + 1.9, heightmap.sample(x, z, player.position.y + 1) + 1.3);
    if (!placed) { high = up; placed = true; } else high += (Math.min(up, player.position.y + 4) - high) * Math.min(1, dt * 2.6);
    star.position.set(x, high + Math.sin(time * 1.7) * 0.06, z);
    star.visible = true;
    // the same small size on the screen wherever it hangs, and soft, so it guides without stealing the scene
    const tw = 0.84 + 0.12 * Math.sin(time * 3.1) + 0.04 * Math.sin(time * 7.7 + 1.3);
    const far = player.camera ? star.position.distanceTo(player.camera.position) : 9;
    star.scale.setScalar(far * 0.05 * tw);
    star.material.opacity = alpha * ((onWhite ? 0.72 : 0.42) + 0.08 * tw);
    star.material.rotation = Math.sin(time * 0.6) * 0.25;
  };
  return { update, star };
}
