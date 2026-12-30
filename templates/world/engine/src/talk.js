// A conversation, line by line and turn by turn (with one line of text at the bottom of the screen it feels
// as if only the player speaks). Whoever speaks has the words at their own head, on a slip of paper with their name; the
// camera looks over one shoulder at the one who speaks, then over the other; the speaker's hands go with the words, the
// listener nods. The key of a line says who speaks: npc.<person>.… or npc.me.… for the traveler.
import * as THREE from 'three/webgpu';
import { t } from './i18n/index.js';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = (k) => { const x = Math.min(1, Math.max(0, k)); return x * x * (3 - 2 * x); };
const speakerOf = (key, id) => (key.startsWith('npc.me.') ? 'me' : id);
// how long a line takes to say, in seconds: letters, and signs that stand for a whole syllable or word
export const spoken = (text) => {
  let n = 0; for (const c of text) n += /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c) ? 2.6 : 1;
  return Math.min(4.8, Math.max(1.1, n / 15));
};

// what one hands to the other: a park pass, a folded map
function paperTexture(kind) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 84; const g = c.getContext('2d');
  g.fillStyle = '#EDE2C6'; g.fillRect(0, 0, 128, 84);
  if (kind === 'map') {
    g.strokeStyle = '#7A6A4E'; g.lineWidth = 1; for (const x of [43, 85]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 84); g.stroke(); }
    g.strokeStyle = '#A8442C'; g.lineWidth = 4; g.beginPath(); g.moveTo(10, 66); g.bezierCurveTo(40, 20, 74, 74, 118, 16); g.stroke();
  } else {
    g.fillStyle = '#5B4631'; g.fillRect(0, 0, 128, 20); g.fillStyle = '#B4532F';
    g.beginPath(); g.moveTo(38, 76); g.lineTo(46, 38); g.quadraticCurveTo(64, 18, 82, 38); g.lineTo(90, 76); g.lineTo(76, 76); g.quadraticCurveTo(76, 48, 64, 46); g.quadraticCurveTo(52, 48, 52, 76); g.closePath(); g.fill();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

export function createTalk({ scene, player, canvas, heightmap, get }) {
  const box = document.createElement('div');
  box.id = 'say'; box.className = 'onpaper';
  box.setAttribute('aria-live', 'polite');
  box.innerHTML = '<p class="say-name"></p><p class="say-line"></p><p class="say-next"><kbd>E</kbd></p><i class="say-tail"></i>';
  document.body.appendChild(box);
  const nameEl = box.querySelector('.say-name'); const lineEl = box.querySelector('.say-line'); const tail = box.querySelector('.say-tail');

  let talk = null;
  player.talk = { say: 0, give: 0, nod: 0 };
  const gestures = (id) => (id === 'me' ? player.talk : get(id));

  // ---- the words
  const show = () => {
    const key = talk.keys[talk.i]; const text = t(key);
    talk.who = speakerOf(key, talk.id); talk.at = 0; talk.dur = spoken(text);
    nameEl.textContent = t(`npc.${talk.who}.name`);
    lineEl.textContent = text;
    box.classList.toggle('me', talk.who === 'me');
    box.classList.remove('turn'); void box.offsetWidth; box.classList.add('show', 'turn');
    talk.size = [box.offsetWidth, box.offsetHeight];
    if (talk.gift && talk.gift.line === key) startGift(talk.gift);
    if (talk.auto) talk.timer = setTimeout(next, Math.max(talk.auto * 0.6, talk.dur * 1000 + 1600));
  };
  const close = () => {
    const done = talk.onDone; clearTimeout(talk.timer);
    talk = null; box.classList.remove('show'); document.body.classList.remove('talking');
    if (done) done();
  };
  const say = (id, keys, onDone, auto = 0, gift = null) => {
    if (talk) close();
    talk = { id, keys, i: 0, onDone, auto, gift, shots: null };
    box.classList.toggle('auto', Boolean(auto));
    document.body.classList.toggle('talking', !auto);
    if (!auto) { if (player.stance && player.stance !== 'stand') player.setStance('stand'); }
    show();
  };
  const next = () => {
    if (!talk) return false;
    clearTimeout(talk.timer);
    talk.i += 1;
    if (talk.i >= talk.keys.length) close(); else show();
    return true;
  };
  // E, a tap on the words or anywhere on the picture; not within the first moment, so one press never skips a line
  const step = () => { if (talk && (talk.auto || talk.at > 0.3)) next(); };
  box.addEventListener('click', step);
  canvas?.addEventListener('pointerup', () => { if (talk && !talk.auto) step(); });

  // ---- where the heads are
  const headOf = (id, out) => {
    const p = id === 'me' ? player : get(id); if (!p) return null;
    const bone = p.rig && p.rig.bones && p.rig.bones.head;
    if (bone) { bone.getWorldPosition(out); out.y += 0.12; } else out.copy(p.root.position).setY(p.root.position.y + 1.6);
    return out;
  };

  // ---- the camera: over the traveler's shoulder at the other one, and back, always from the same side of the two
  const cam = { w: 0, shot: null, eye: new THREE.Vector3(), aim: new THREE.Vector3() };
  const dummy = new THREE.Object3D(); const m4 = new THREE.Matrix4(); const ray = new THREE.Raycaster();
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const d = new THREE.Vector3(); const s = new THREE.Vector3(); const v = new THREE.Vector3();
  // what could stand between the two and the camera: the usual colliders, and every fixed thing close by (a booth's walls)
  let solids = []; const ball = new THREE.Sphere();
  const gather = (centre) => {
    solids = [...(player.colliders || [])];
    scene.traverseVisible((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !o.geometry.attributes.position || solids.includes(o)) return;
      const n = (o.geometry.index || o.geometry.attributes.position).count; if (n > 60000) return;
      if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
      ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
      if (ball.radius < 60 && ball.center.distanceTo(centre) < ball.radius + 4) solids.push(o);
    });
  };
  // neither in somebody's face nor in the back of their head: the two who talk, and whoever stands about
  const heads = () => [a, b, ...(player.bodies ? player.bodies().map((p) => p.root.position.clone().setY(p.root.position.y + 1.6)) : [])];
  const seen = (from, to) => {
    if (talk.heads.some((h) => Math.hypot(h.x - to.x, h.z - to.z) < 0.62 && Math.abs(h.y - to.y) < 0.9)) return false;
    v.copy(to).sub(from); const len = v.length(); ray.set(from, v.normalize()); ray.far = len + 0.3;
    if (ray.intersectObjects(solids, false).length) return false;
    // and nothing right at the camera's sides
    for (const e of [-0.35, 0.35]) { v.copy(from).addScaledVector(s, e).sub(to); ray.set(to, v.normalize()); ray.far = 0.5; if (ray.intersectObjects(solids, false).length) return false; }
    for (let k = 0; k <= 4; k++) { const x = from.x + ((to.x - from.x) * k) / 4; const z = from.z + ((to.z - from.z) * k) / 4; if (from.y + ((to.y - from.y) * k) / 4 < heightmap.ground(x, z, from.y) + 0.35) return false; }
    return true;
  };
  const plan = () => {
    headOf('me', a); headOf(talk.id, b);
    d.copy(b).sub(a).setY(0); const gap = Math.max(0.6, d.length()); d.normalize(); s.crossVectors(UP, d); gather(a); talk.heads = heads();
    const upright = player.camera.aspect < 1; const back = upright ? 1.5 : 1.05; const out = upright ? 0.42 : 0.62;
    // the side the camera is on already
    const now = Math.sign(v.copy(player.camera.position).sub(a).dot(s)) || 1;
    // over the shoulder of `n`, looking at `f`; `k` closer in, where there is no room behind
    const over = (n, f, dir, side, k) => ({ eye: n.clone().addScaledVector(dir, -back * k).addScaledVector(s, side * out * (0.6 + 0.4 * k)).setY(Math.max(n.y, f.y) + 0.1), aim: f.clone().setY(f.y + 0.16) });
    // no room behind the other one (a wall): the face from the front, a little to the side
    const front = (f, dir, side, u, w) => ({ eye: f.clone().addScaledVector(dir, u * (upright ? 1.25 : 1)).addScaledVector(s, side * w).setY(f.y + 0.06), aim: f.clone().addScaledVector(dir, 0.12).setY(f.y + 0.12) });
    // both from the side
    const beside = (side, k) => ({ eye: a.clone().lerp(b, 0.5).addScaledVector(s, side * Math.max(1.5, gap * 0.95) * (upright ? 1.5 : 1) * k).setY(Math.max(a.y, b.y) + 0.1), aim: a.clone().lerp(b, 0.4).setY((a.y + b.y) / 2 + 0.14) });
    const back2 = d.clone().negate();
    const first = (list) => list.find((q) => seen(q.aim, q.eye)) || null;
    let best = null;
    for (const side of [now, -now]) {
      const face = (f, dir) => first([[1.35, 0.8], [1.15, 1.0], [0.95, 1.15], [0.95, 0.5]].map(([u, w]) => front(f, dir, side, u, w)));
      // a phone held upright is too narrow for two people side by side: there, the one who speaks alone
      const him = first([1, 0.75, 0.5].map((k) => over(a, b, d, side, k))) || (upright ? face(b, back2) : null);
      const me = first([1, 0.75, 0.5].map((k) => over(b, a, back2, side, k))) || face(a, d) || first([1, 0.75].map((k) => beside(side, k)));
      const score = (him ? 2 : 0) + (me ? 2 : 0) + (side === now ? 1 : 0);
      if (!best || score > best.score) best = { score, him: him || first([1, 0.75].map((k) => beside(side, k))), me };
    }
    return { him: best.him, me: best.me || best.him };
  };
  const camera = (dt) => {
    const on = Boolean(talk && !talk.auto);
    if (on && !talk.shots) talk.shots = plan();
    const shot = on ? (talk.who === 'me' ? talk.shots.me : talk.shots.him) : null;
    if (shot && shot !== cam.shot) {
      // a short move glides, a long one is a cut, as in a film
      if (!cam.shot || cam.w < 0.05) { cam.eye.copy(shot.eye); cam.aim.copy(shot.aim); }
      else if (cam.eye.distanceTo(shot.eye) > 1.2) { cam.eye.copy(shot.eye); cam.aim.copy(shot.aim); cam.w = 1; }
      cam.shot = shot;
    }
    if (shot) { const k = 1 - Math.exp(-dt * 5); cam.eye.lerp(shot.eye, k); cam.aim.lerp(shot.aim, k); }
    cam.w = Math.min(1, Math.max(0, cam.w + (shot ? dt / 0.8 : -dt / 0.6)));
    if (cam.w <= 0) { cam.shot = null; return; }
    const c = player.camera; const k = smooth(cam.w);
    m4.lookAt(cam.eye, cam.aim, UP); dummy.quaternion.setFromRotationMatrix(m4);
    c.position.lerp(cam.eye, k); c.quaternion.slerp(dummy.quaternion, k);
    c.updateMatrixWorld();
  };

  // ---- hands and heads
  const ease = (o, key, want, dt, rate) => { o[key] = (o[key] || 0) + (want - (o[key] || 0)) * Math.min(1, dt * rate); };
  const act = (dt) => {
    const ids = new Set(['me', talk && talk.id, act.last]); if (talk) act.last = talk.id;
    for (const id of ids) {
      const g = id && gestures(id); if (!g) continue;
      const speaks = talk && talk.who === id; const listens = talk && !speaks && (id === 'me' ? !talk.auto || talk.at < 2 : id === talk.id);
      ease(g, 'say', speaks && talk.at < talk.dur ? 1 : 0, dt, speaks ? 5 : 3);
      // two small nods as the line comes to its end
      const n = listens ? talk.at - Math.max(0.5, talk.dur - 0.7) : -1;
      ease(g, 'nod', n > 0 && n < 1.1 ? Math.sin((n / 1.1) * Math.PI * 2) ** 2 : 0, dt, 14);
      if (!gift.on) ease(g, 'give', 0, dt, 4);
      if (talk) { if (id === 'me') player.idleTime = 0; else g.idle = 0; }
    }
    // the traveler turns to the one they talk to
    if (talk && !talk.auto) {
      const p = get(talk.id);
      if (p) { const want = Math.atan2(-(p.root.position.x - player.position.x), -(p.root.position.z - player.position.z)); const e = Math.atan2(Math.sin(want - player.heading), Math.cos(want - player.heading)); player.heading += e * Math.min(1, dt * 6); }
    }
  };

  // ---- something handed over: out of one hand, into the other, then away in the pocket
  const gift = { on: false, t: 0, mesh: null };
  const startGift = ({ kind }) => {
    if (!gift.mesh) {
      gift.mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 0.02, 0.66), new THREE.MeshStandardNodeMaterial({ map: paperTexture(kind), roughness: 0.9 }));
      gift.mesh.scale.setScalar(kind === 'map' ? 0.2 : 0.13); gift.mesh.castShadow = true; scene.add(gift.mesh);
    }
    gift.on = true; gift.t = 0; gift.id = talk.id; gift.mesh.visible = true;
  };
  const palm = (id, out) => {
    const p = id === 'me' ? player : get(id); const r = p && p.rig && p.rig.bones; if (!r || !r.hand_r) return null;
    r.hand_r.getWorldPosition(out); r.lowerarm_r.getWorldPosition(v); return out.addScaledVector(v.sub(out).normalize(), -0.1);
  };
  const h1 = new THREE.Vector3(); const h2 = new THREE.Vector3();
  const handOver = (dt) => {
    if (!gift.on) return;
    gift.t += dt; const u = gift.t; const p = get(gift.id);
    if (!p || !p.rig || u > 3) { gift.on = false; if (gift.mesh) gift.mesh.visible = false; return; }
    ease(p, 'give', u < 1.7 ? 1 : 0, dt, 5); ease(player.talk, 'give', u > 0.7 && u < 2.3 ? 1 : 0, dt, 5);
    if (!palm(gift.id, h1) || !palm('me', h2)) return;
    const k = smooth((u - 1.2) / 0.45);
    gift.mesh.position.lerpVectors(h1, h2, k);
    gift.mesh.rotation.set(0.5, player.heading, 0); gift.mesh.visible = u > 0.15 && u < 2.7;
  };

  // ---- the slip of paper stays at the head of the one who speaks; out of the picture, it goes to the lower edge
  const at = new THREE.Vector3();
  const place = () => {
    if (!talk) return;
    const [w, h] = talk.size; const W = innerWidth; const H = innerHeight; const c = player.camera;
    let low = true; let x = W / 2; let y = 0;
    if (headOf(talk.who, at)) {
      at.y += 0.2; at.project(c);
      x = (at.x * 0.5 + 0.5) * W; y = (0.5 - at.y * 0.5) * H;
      low = at.z > 1 || at.x < -1.05 || at.x > 1.05 || y < h * 0.45 || y > H + 40;
    }
    const m = 14;
    const left = low ? (W - w) / 2 : Math.min(W - w - m, Math.max(m, x - w / 2));
    const top = low ? H - h - Math.max(70, H * 0.1) : Math.min(H - h - m, Math.max(m, y - h - 16));
    box.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
    box.classList.toggle('low', low);
    if (!low) tail.style.left = `${Math.min(w - 34, Math.max(34, x - left))}px`;
  };

  const update = (dt) => {
    if (talk) {
      talk.at += dt;
      // a line that runs by itself ends when the traveler walks off
      const p = get(talk.id);
      if (talk.auto && p && Math.hypot(p.root.position.x - player.position.x, p.root.position.z - player.position.z) > 16) close();
    }
    act(dt); handOver(dt); camera(dt); place();
  };
  addEventListener('resize', () => { if (talk) { talk.size = [box.offsetWidth, box.offsetHeight]; talk.shots = null; } });

  // talking() is for the keys: a line that runs by itself does not take them
  return { say, next, step, stop: () => { if (talk) { talk.i = talk.keys.length; close(); } }, update, talking: () => Boolean(talk && !talk.auto), current: () => talk };
}
