import * as THREE from 'three/webgpu';
import { setupCharacter, poseCharacter, feetY, SHADOW_LAYER, limbsOf } from './character.js';
import { net, spread } from './under.js';
import { aroundTo, downTo, lookAlong, LOWEST, WIDEST } from './eyes.js';
import { phaseStep } from './gait.js';

export const VIEW = { pitch: 0.1, dist: 4.8 };       // the view behind the traveler: about 1.9 m above level ground
const BODY = 1.15;                    // body scale: see the constructor

const UP = new THREE.Vector3(0, 1, 0);

// The traveler, with a third-person camera behind them.
export class Player {
  constructor({ source, heightmap, colliders, camera, dom, spawn, real = true, firm = false }) {
    this.heightmap = heightmap;
    this.colliders = colliders;
    this.camera = camera;
    this.root = new THREE.Group();
    // The model faces Blender -Y, which is three +Z: already the root's forward.
    // a young adult, about 1.78 m (the model is built at about 1.55 m with a child's big head): the whole figure a
    // bit larger and the head a little smaller. Scaled before the rig is measured, so leg lengths are in metres.
    this.bodyScale = BODY;
    this.ride = null;                   // on a vehicle: set by ride.js
    const holder = new THREE.Group();
    holder.scale.setScalar(BODY);
    holder.add(source);
    holder.updateMatrixWorld(true);
    this.rig = setupCharacter(source, { real });
    this.root.add(holder); this.firm = firm;      // firm: this device draws no ambient occlusion, which darkens the ground round the boots elsewhere
    // a soft contact shadow on the rock under the traveler: with the low sun the real shadow falls far to one side,
    // and without something dark right under the boots they read as floating
    {
      const c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, `rgba(4,4,5,${firm ? .8 : .5})`); r.addColorStop(0.45, `rgba(4,4,5,${firm ? .52 : .29})`); r.addColorStop(1, 'rgba(4,4,5,0)');      // no colour of its own: a brown one glowed orange on grey stone
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
      mat.fog = false;
      this.blob = new THREE.Mesh(net(), mat); this.blob.frustumCulled = false;
      this.blob.renderOrder = 1;
      this.blobRoot = new THREE.Group(); this.blobRoot.add(this.blob);
    }

    this.position = new THREE.Vector3().fromArray(spawn.position);
    this.heading = spawn.yaw;           // radians, 0 looks down -Z (north)
    this.camYaw = spawn.yaw;
    this.camPitch = VIEW.pitch;
    this.camDist = VIEW.dist;
    this.camDistNow = VIEW.dist;
    this.eye = false; this.eyeW = 0; this.eyeHold = false; this.camLift = 0;      // eye: the player looks through the traveler's eyes (V)
    this.speed = 0;
    this.walkPhase = 0;
    this.idleTime = 0;
    this.keys = new Set();
    this.stick = { x: 0, y: 0, active: false };
    this.dragging = false;
    this.lastLook = 0;
    this.ray = new THREE.Raycaster();
    this.camTarget = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.bindInput(dom);
    this.position.y = heightmap.settle(this.position.x, this.position.z, this.position.y);
    this.root.position.copy(this.position);
    this.update(0.016, true);
  }

  bindInput(dom) {
    // poses: C crouch, X sit on the ground (both toggle; walking stands up again), Space jump
    this.stance = 'stand'; this.crouchW = 0; this.sitW = 0; this.air = 0; this.vy = 0; this.load = -1; this.land = 0;
    addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      // the arrows, Space, Page and End keys belong to the game: in a frame on somebody's page they would scroll that page as well
      if (/^(Space|Arrow.*|Page.*|Home|End)$/.test(e.code) && !e.target?.closest?.('input, textarea, select, #pause')) e.preventDefault();
      if (this.locked || e.repeat || (this.ride && !['KeyX', 'KeyV'].includes(e.code)) || e.target?.closest?.('input, textarea, select')) return;
      // Space from a crouch or seat stands up; standing, it jumps
      if (e.code === 'Space') { if (this.stance !== 'stand') this.stance = 'stand'; else if (this.air === 0 && this.vy === 0 && this.load < 0 && Math.max(this.sitW, this.crouchW) < 0.35) this.load = 0; }
      if (e.code === 'KeyV') this.nextView();
      if (e.code === 'KeyC') this.setStance(this.stance === 'crouch' ? 'stand' : 'crouch');
      if (e.code === 'KeyX') this.setStance(this.stance === 'sit' ? 'stand' : 'sit');
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    const runEl = document.getElementById('run');
    this.runToggle = false;
    if (runEl) {
      runEl.addEventListener('click', () => {
        this.runToggle = !this.runToggle;
        runEl.setAttribute('aria-pressed', String(this.runToggle));
        runEl.blur();
      });
    }
    const stickEl = document.getElementById('stick');
    const knob = document.getElementById('stick-knob');
    const pointers = new Map();
    let stickId = null; let stickOrigin = null;
    dom.addEventListener('pointerdown', (e) => {
      dom.setPointerCapture(e.pointerId);
      const touch = e.pointerType === 'touch';
      if (touch && !this.still && e.clientX < innerWidth * 0.45 && stickId === null) {      // (still: in a room seen from one spot nobody walks)
        stickId = e.pointerId; stickOrigin = { x: e.clientX, y: e.clientY };
        stickEl.style.display = 'block'; stickEl.style.left = `${e.clientX}px`; stickEl.style.top = `${e.clientY}px`;
        this.stick.active = true;
      } else {
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        this.dragging = true;
      }
    });
    dom.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !e.buttons && pointers.has(e.pointerId)) { end(e); return; }      // the button was let go outside the frame the game stands in
      if (e.pointerId === stickId) {
        const dx = e.clientX - stickOrigin.x; const dy = e.clientY - stickOrigin.y;
        const len = Math.hypot(dx, dy); const max = 52; const k = len > max ? max / len : 1;
        this.stick.x = (dx * k) / max; this.stick.y = (dy * k) / max;
        knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
        return;
      }
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x; const dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      const sens = (e.pointerType === 'touch' ? 0.006 : 0.0042) * (this.lookScale || 1);
      this.camYaw -= dx * sens;
      this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens, -0.35, 1.2);
      this.lastLook = performance.now();
    });
    const end = (e) => {
      if (e.pointerId === stickId) {
        stickId = null; this.stick.x = 0; this.stick.y = 0; this.stick.active = false;
        stickEl.style.display = 'none'; knob.style.transform = '';
      }
      pointers.delete(e.pointerId);
      this.dragging = pointers.size > 0;
    };
    dom.addEventListener('pointerup', end);
    dom.addEventListener('pointercancel', end);
    dom.addEventListener('wheel', (e) => {
      // the wheel turned in all the way leads into the traveler's eyes, and out again
      if (this.eye) { if (e.deltaY > 0) this.setEye(false); } else if (e.deltaY < 0 && this.camDist <= 2.2) this.setEye(true);
      else this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.004, 2.2, 9);
      e.preventDefault();
    }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  inputVector() {
    if (this.locked) return { x: 0, y: 0, mag: 0 };
    let x = 0; let y = 0;
    const k = this.keys;
    if (k.has('KeyW') || k.has('ArrowUp')) y += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) y -= 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) x -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) x += 1;
    if (this.stick.active) { x += this.stick.x; y -= this.stick.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, mag: Math.min(len, 1) };
  }

  tryMove(dx, dz) {
    const hm = this.heightmap;
    const { x, z } = this.position;
    // round other people, not through them
    if (this.bodies) for (const b of this.bodies()) {
      const p = b.root.position; const ox = x - p.x; const oz = z - p.z; const d = Math.hypot(ox, oz);
      if (d > 0.62 + Math.hypot(dx, dz) || d < 1e-3 || Math.abs(p.y - this.position.y) > 1.6) continue;
      const into = (dx * ox + dz * oz) / d; if (into < 0) { dx -= (into * ox) / d; dz -= (into * oz) / d; }
    }
    if (Math.hypot(dx, dz) < 1e-5) return false;
    const r = 0.32;
    // how many of the body's five probe points stand on cells too steep to walk
    const bad = (nx, nz) => !hm.walkable(nx, nz) + !hm.walkable(nx + r, nz) + !hm.walkable(nx - r, nz)
      + !hm.walkable(nx, nz + r) + !hm.walkable(nx, nz - r);
    const here = bad(x, z);
    // built ground (a wall walk, rooms): the walkable cells are the whole truth. No scrambling over the edge, no sliding down it;
    // against a wall the step turns along it. Someone who does stand in a closed cell may take any step that is no worse.
    if (hm.strict) {
      for (const a of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.55, -1.55]) {
        const c = Math.cos(a); const s = Math.sin(a); const f = Math.max(c, 0.3); const nx = x + (dx * c - dz * s) * f; const nz = z + (dx * s + dz * c) * f; const b = bad(nx, nz);
        if (b === 0 || (here > 0 && b <= here && hm.sample(nx, nz) - hm.sample(x, z) > -0.6)) { this.position.x = nx; this.position.z = nz; return true; }
      }
      return false;
    }
    const h0 = hm.sample(x, z);
    // a stone, a trunk or a post is solid whatever the slope: no scrambling over it, no sliding down through it
    const hits = (nx, nz) => hm.solid && (hm.solid(nx, nz) || hm.solid(nx + r, nz) || hm.solid(nx - r, nz) || hm.solid(nx, nz + r) || hm.solid(nx, nz - r));
    const inside = hits(x, z);
    // a step is fine on open ground; if the traveler already stands half on a steep patch (it happens at the edge of a
    // walkable pocket), any step that does not get worse is fine too, and so is a step down a slope that is not a
    // cliff (under about 50 degrees), so nobody is ever stuck where they can go neither up nor down
    const ok = (nx, nz) => {
      const b = bad(nx, nz);
      if (b === 0) return true;
      if (here === 0 || (!inside && hits(nx, nz))) return false;
      if (b < here || (b === here && b <= 2)) return true;
      const drop = h0 - hm.sample(nx, nz); const run = Math.hypot(nx - x, nz - z) || 1e-6;
      return drop > 0 && drop / run < 1.2;
    };
    if (ok(x + dx, z + dz)) { this.position.x += dx; this.position.z += dz; this.stuckT = 0; return true; }
    // too steep to walk, but bare rock under about 56 degrees: scramble up (or down) it on hands and feet, at half
    // speed. Only where the ground itself is steep: flat blocked cells (a cabin, a fence) stay shut.
    const grad = (nx, nz) => {
      const e = 0.5;
      return Math.hypot(hm.sample(nx + e, nz) - hm.sample(nx - e, nz), hm.sample(nx, nz + e) - hm.sample(nx, nz - e)) / (2 * e);
    };
    const sx = x + dx * 0.5; const sz = z + dz * 0.5;
    // the steep part may start just ahead of the feet (where the body's front edge is): look there too
    const stepLen = Math.hypot(dx, dz) || 1e-6; const ux = dx / stepLen; const uz = dz / stepLen;
    const gs = Math.max(grad(sx, sz), grad(x + ux * (r + 0.25), z + uz * (r + 0.25)));
    const rise = Math.abs(hm.sample(sx, sz) - h0) / (stepLen * 0.5);
    // and the step must end on walkable ground or more steep rock, never on a flat closed-off patch (the edge of
    // the play area, a building), which would leave the traveler shut in
    const ex = x + dx; const ez = z + dz;
    const lands = hm.walkable(ex, ez) || grad(ex, ez) > 0.5;
    // going down, steeper ledges are fine too (about 65 degrees): you can always sit and slide down a step you could
    // not climb back up
    const downhill = hm.sample(x + ux * (r + 0.25), z + uz * (r + 0.25)) < h0 - 0.02; const cap = downhill ? 2.2 : 1.5;
    if (gs > 0.55 && gs < cap && rise < cap && lands && (inside || !hits(sx, sz))) { this.position.x = sx; this.position.z = sz; this.climbT = 0.35; this.stuckT = 0; return true; }
    // otherwise turn along the edge of what is walkable
    for (const a of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) {
      const c = Math.cos(a); const s = Math.sin(a); const nx = x + (dx * c - dz * s) * c; const nz = z + (dx * s + dz * c) * c;
      if (bad(nx, nz) === 0) { this.position.x = nx; this.position.z = nz; this.stuckT = 0; return true; }
    }
    if (ok(x + dx, z)) { this.position.x += dx; this.stuckT = 0; return true; }
    if (ok(x, z + dz)) { this.position.z += dz; this.stuckT = 0; return true; }
    // walled in on every side: let a step down through, as long as it is not a cliff
    const drop = h0 - hm.sample(x + dx, z + dz); const run = Math.hypot(dx, dz) || 1e-6;
    this.stuckT = (this.stuckT || 0) + 1;
    if (this.stuckT > 45 && drop > 0 && drop / run < 2.2 && (inside || !hits(x + dx, z + dz))) { this.position.x += dx; this.position.z += dz; this.stuckT = 0; return true; }
    // standing inside a closed-off patch (e.g. a save from an older version, or a gap in the map): after a moment
    // any step that does not lead deeper in and is not a climb up a cliff is allowed, so the way out is always open
    if (here > 0 && this.stuckT > 20 && bad(ex, ez) <= here && (hm.sample(ex, ez) - h0) / run < 1.2) {
      this.position.x = ex; this.position.z = ez; return true;
    }
    return false;
  }

  update(dt, force = false) {
    const inp = this.inputVector();
    if (inp.mag > 0.05) this.stance = 'stand';
    if (this.ride?.drive) { this.ride.drive(dt, inp); this.updateCamera(dt, force); return; }      // seated in something that follows a line (guided.js)
    if (this.ride) { this.updateRide(dt, inp); this.finish(dt, force); return; }
    this.crouchW += ((this.stance === 'crouch' ? 1 : 0) - this.crouchW) * Math.min(1, dt * 6);
    this.sitW += ((this.stance === 'sit' ? 1 : 0) - this.sitW) * Math.min(1, dt * 3.5);
    const down = Math.max(this.crouchW, this.sitW);
    // scrambling on steep rock: the body bends over towards the slope while the last steps needed hands
    this.climbT = Math.max(0, (this.climbT || 0) - dt);
    this.climbW = (this.climbW || 0) + ((this.climbT > 0 ? 1 : 0) - (this.climbW || 0)) * Math.min(1, dt * 5);
    // run: hold Shift, or switch it on with the on-screen button (works for touch and mouse)
    const run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runToggle;
    const target = inp.mag > 0.05 ? (run ? 3.6 : 1.6) * Math.max(inp.mag, 0.45) * (1 - down) : 0;   // stand up first, then walk
    this.speed += (target - this.speed) * Math.min(1, dt * (target > this.speed ? 7 : 10));
    let moved = false;
    if (inp.mag > 0.05) {
      // movement is relative to the camera
      const ang = this.camYaw + Math.atan2(-inp.x, inp.y);
      const dx = -Math.sin(ang) * this.speed * dt;
      const dz = -Math.cos(ang) * this.speed * dt;
      moved = this.tryMove(dx, dz);
      let d = ang - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, dt * 9);
      // when the player is not steering the camera, let it drift behind the walking direction
      if (!this.dragging && performance.now() - this.lastLook > 1400 && Math.abs(inp.x) > 0.2) {
        let cd = this.heading - this.camYaw;
        cd = Math.atan2(Math.sin(cd), Math.cos(cd));
        this.camYaw += cd * Math.min(1, dt * 0.9);
      }
      this.idleTime = 0;
    } else {
      this.idleTime += dt;
    }
    if (!moved) this.speed *= inp.mag > 0.05 ? 0.6 : 1;
    this.finish(dt, force);
  }

  // rolling: a push carries on, letting go rolls out slowly, and the board turns in an arc instead of on the spot
  updateRide(dt, inp) {
    const r = this.ride; const hm = this.heightmap; const { x, z } = this.position;
    const fx = -Math.sin(this.heading); const fz = -Math.cos(this.heading);
    const rise = (hm.sample(x + fx * 0.6, z + fz * 0.6) - hm.sample(x - fx * 0.6, z - fz * 0.6)) / 1.2;
    // 0 on the flat, 1 from about 3 degrees
    const k = THREE.MathUtils.clamp(rise / 0.05, -1, 1);
    const top = Math.min(r.limit, THREE.MathUtils.lerp(r.speed.flat, k > 0 ? r.speed.up : r.speed.down, Math.abs(k)));
    r.w = Math.min(1, r.w + dt * 4);
    this.crouchW = this.sitW = this.climbT = this.climbW = 0;
    let ahead = 0;
    if (inp.mag > 0.05) {
      let d = this.camYaw + Math.atan2(-inp.x, inp.y) - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      ahead = Math.cos(d);
      this.heading += THREE.MathUtils.clamp(d, -1, 1) * Math.min(1, dt * (ahead < 0 && this.speed < 1 ? 5 : 2.6));
      this.idleTime = 0;
    } else this.idleTime += dt;
    const pushing = ahead > 0.2 && this.speed < top - 0.15;
    if (pushing) this.speed += 2.2 * dt * Math.max(inp.mag, 0.45);
    else if (ahead < -0.2) this.speed -= 4 * dt;                 // pulling back brakes
    else if (inp.mag <= 0.05) this.speed -= (0.8 + rise * 9) * dt;
    if (this.speed > top) this.speed -= Math.min(this.speed - top, 5 * dt);
    this.speed = Math.max(0, this.speed);
    // the kicks: while gaining speed, and now and then to keep it
    r.kickT = (r.kickT || 0) - dt;
    if (r.kickT <= 0 && ahead > 0.2 && (pushing || k > 0.3 || r.kickT < -2.6) && r.limit === Infinity) { r.kickT = 1.15; r.kicks = (r.kicks || 0) + 1; }
    r.push = r.kickT > 0.35 ? Math.sin(((1.15 - r.kickT) / 0.8) * Math.PI) : 0;
    r.swing = r.kickT > 0.35 ? (1.15 - r.kickT) / 0.8 : 0;
    if (this.speed > 0.02 && !this.tryMove(-Math.sin(this.heading) * this.speed * dt, -Math.cos(this.heading) * this.speed * dt)) this.speed *= 0.5;
    if (!this.dragging && performance.now() - this.lastLook > 1400 && Math.abs(inp.x) > 0.2) {
      const cd = Math.atan2(Math.sin(this.heading - this.camYaw), Math.cos(this.heading - this.camYaw));
      this.camYaw += cd * Math.min(1, dt * 0.9);
    }
  }

  // the part of a frame that walking and riding share: height, jump, pose, shadow and camera
  finish(dt, force) {
    const ground = this.heightmap.ground(this.position.x, this.position.z);
    this.position.y += (ground - this.position.y) * Math.min(1, dt * 18);
    if (force) this.position.y = ground;
    // jump: a short hop, gravity brings it back
    // first a quick dip of the knees (load), then the take-off; landing, the knees give and come back up
    if (this.load >= 0) {
      this.load += dt;
      if (this.load >= 0.13) { this.load = -1; this.vy = 3.5; }
    }
    if (this.vy !== 0 || this.air > 0) {
      this.vy -= 9.8 * dt; this.air = Math.max(0, this.air + this.vy * dt);
      if (this.air === 0 && this.vy < 0) { this.land = Math.min(1, -this.vy / 3.5); this.vy = 0; }
    }
    this.land = Math.max(0, this.land - dt * 3.2);

    // --- procedural walk and idle
    const stride = this.ride ? 0 : this.debugStride ?? this.speed / 1.6;      // debugStride: pose the walk for screenshots
    this.walkPhase += dt * phaseStep(stride * 1.6, this.rig.legLen || 0.744);      // matches the step length, so the feet do not slide
    this.root.position.copy(this.position);
    this.root.position.y += this.air;
    if (this.blobRoot) {
      if (!this.blobRoot.parent && this.root.parent) this.root.parent.add(this.blobRoot);
      const hm = this.heightmap;
      const k = 1 / (1 + this.air * 3);
      if (this.blob.visible) spread(this.blob, this.position.x, this.position.z, this.heading, (this.firm ? 0.8 : 0.62) * (1 + 0.4 * this.sitW), (this.firm ? 0.92 : 0.78) * (1 + 0.5 * this.sitW), (a, b) => hm.ground(a, b));
      this.blob.material.opacity = k;
    }
    // on a board the body stands sideways, left foot first, and turns to the front for a kick
    const sideways = this.ride ? this.ride.w * (1.4 - 1.1 * this.ride.push) : 0;
    if (this.ride) {                                      // the standing foot over the middle of the board, the other beside it
      const side = 0.13 * this.ride.push * this.ride.w;
      this.root.position.x += Math.cos(this.heading) * side; this.root.position.z -= Math.sin(this.heading) * side;
    }
    this.root.rotation.y = this.heading + Math.PI - sideways;
    poseCharacter(this.rig, { ...this.talk, stride, phase: this.walkPhase, t: performance.now() / 1000, idle: this.idleTime, dt,
      crouch: this.crouchW, sit: this.sitW, climb: this.climbW, air: Math.min(1, this.air * 4), airH: this.air,
      squat: this.load >= 0 ? Math.sin(Math.min(1, this.load / 0.13) * Math.PI / 2) : Math.sin(this.land * Math.PI) * 0.6,
      swing: this.load >= 0 ? -Math.min(1, this.load / 0.13) : (this.air > 0 ? Math.max(0, this.vy / 3.5) : 0), ground: (x, z) => this.heightmap.ground(x, z),
      ride: this.ride && { ...this.ride, sideways } });
    feetY.value = this.position.y;
    this.updateCamera(dt, force);
  }

  // slope under the body, rise per metre (0.6 is about 31 degrees)
  slopeHere() {
    const hm = this.heightmap; const x = this.position.x; const z = this.position.z; const e = 0.45;
    return Math.hypot(hm.sample(x + e, z) - hm.sample(x - e, z), hm.sample(x, z + e) - hm.sample(x, z - e)) / (2 * e);
  }
  // crouching and sitting only where the rock is gentle enough: on a steep slab the legs would have to fold past
  // what the body can do (the clothes tear) and a real hiker would slide; the game says so instead
  setStance(s) {
    if (s !== 'stand' && this.slopeHere() > 0.6) { dispatchEvent(new CustomEvent('t3d-steep', { detail: s })); return; }
    this.stance = s;
  }

  // V and the button with the eye: behind the traveler or through their eyes; a car has one view more (car.js)
  nextView() { if (this.ride?.nextView) this.ride.nextView(); else this.setEye(!this.eye); }
  setEye(on) { if (on === this.eye) return; this.eye = on; if (!on) this.camDist = Math.max(this.camDist, 3.2); dispatchEvent(new CustomEvent('t3d-view', { detail: on })); }

  updateCamera(dt, force) {
    if (this.ride?.view) { this.ride.view(dt, force); return; }      // a car has a camera of its own (car.js)
    const seated = this.ride?.drive; const ground = seated ? this.ride.floor : (x, z) => this.heightmap.sample(x, z);
    this.camTarget.set(this.position.x, this.position.y + (seated ? this.ride.up ?? 0.62 : 1.24 * BODY - 0.5 * this.crouchW - 0.62 * this.sitW + 0.5 * this.air), this.position.z);
    const cp = Math.cos(this.camPitch); const sp = Math.sin(this.camPitch);
    const dir = new THREE.Vector3(Math.sin(this.camYaw) * cp, sp, Math.cos(this.camYaw) * cp);
    // slight over-the-shoulder offset so the backpack does not cover the view ahead
    // camMin: how close the camera may come when something is behind the player. Between walls (a landmark sets it lower) the
    // shoulder offset gives way too, or the camera would start on the far side of a wall right beside the player.
    const min = this.camMin ?? 0.9; let off = this.camSide ?? 0.42;      // camSide: the closing scene's own (game.js)
    const side = new THREE.Vector3().crossVectors(UP, dir).normalize();
    if (min < 0.9) { this.ray.set(this.camTarget, side); this.ray.far = 0.7; const h = this.ray.intersectObjects(this.colliders, false); if (h.length) off = Math.max(0, Math.min(off, h[0].distance - 0.28)); }
    side.multiplyScalar(off);
    const origin = this.camTarget.clone().add(side);
    let dist = this.camDist;
    this.ray.set(origin, dir);
    this.ray.far = dist + 0.4;
    const hits = this.ray.intersectObjects(this.colliders, false);
    if (hits.length) dist = Math.max(min, hits[0].distance - (min < 0.9 ? 0.2 : 0.35));
    // between walls the camera must see the player too: the shoulder line can be clear while a corner stands before the player
    // (looked up on every fourth frame, like the ceiling below: the distance glides anyway, and these lookups are slow on phones)
    const look = force || (this.camTick = ((this.camTick || 0) + 1) % 4) === 0;
    if (min < 0.9) {
      if (look) {
        const to = origin.clone().addScaledVector(dir, dist).sub(this.camTarget); const len = to.length();
        this.ray.set(this.camTarget, to.normalize()); this.ray.far = len;
        const h = this.ray.intersectObjects(this.colliders, false); this.camSees = h.length ? Math.max(min, dist * (h[0].distance / len) - 0.2) : Infinity;
      }
      dist = Math.min(dist, this.camSees ?? Infinity);
    }
    // rising ground behind (walking downhill): the camera goes up with it, so it neither dives into the slope nor sits on the backpack
    let need = 0;
    for (let k = 2; k <= 6; k++) { const f = (dist * k) / 6; const g = ground(origin.x + dir.x * f, origin.z + dir.z * f) + (min < 0.9 ? 0.35 : 0.8); need = Math.max(need, (g - origin.y) / f - dir.y); }
    // looking up: the camera may sink low behind the traveler as before, or nobody could see the sky
    need = Math.min(need, 0.7) * THREE.MathUtils.clamp((this.camPitch + 0.04) / 0.1, 0, 1); this.camLift = force ? need : this.camLift + (need - this.camLift) * Math.min(1, dt * (need > this.camLift ? 6 : 2));
    if (this.camLift > 0.002) dir.setY(dir.y + this.camLift).normalize();
    // keep the camera above the ground along the boom
    for (let k = 1; k <= 6; k++) {
      const f = (dist * k) / 6;
      const px = origin.x + dir.x * f; const pz = origin.z + dir.z * f; const py = origin.y + dir.y * f;
      if (py < ground(px, pz) + 0.3) { dist = Math.max(0.9, (dist * (k - 1)) / 6); break; }
    }
    // no room behind the traveler (a doorway, a narrow stair in a tower): their back would fill the picture, so the player looks
    // through their eyes until there is room again
    this.tightT = (this.tightT || 0) + (dist < 1.9 && !this.tight ? dt : dist > 2.7 && this.tight ? dt : -(this.tightT || 0)); if (this.tightT > (this.tight ? 0.7 : 0.35) || (force && dist < 1.9)) { this.tight = dist < 1.9; this.tightT = 0; }
    this.camDistNow += (dist - this.camDistNow) * Math.min(1, dt * (dist < this.camDistNow ? 14 : 3));
    if (force) this.camDistNow = dist;
    this.camPos.copy(origin).addScaledVector(dir, this.camDistNow);
    this.camera.position.copy(this.camPos);
    // squeezed up behind the player between walls: rise as far as the ceiling allows, or the backpack fills the picture
    if (min < 0.9 && this.camDistNow < 1.7) {
      if (look) {
        let over = 0.55 * Math.min(1, (1.7 - this.camDistNow) / 1.1);
        this.ray.set(this.camPos, UP); this.ray.far = over + 0.25;
        const h = this.ray.intersectObjects(this.colliders, false); if (h.length) over = Math.max(0, Math.min(over, h[0].distance - 0.25));
        this.camRise = over;
      }
    } else this.camRise = 0;
    const over = this.camRise || 0;
    this.camOver = force ? over : (this.camOver || 0) + (over - (this.camOver || 0)) * Math.min(1, dt * 6);
    this.camera.position.y += this.camOver;
    // lift (optional, set by a landmark): the camera stands higher and looks up by `tilt`, to see over a wall
    const lift = this.lift; if (lift) this.camera.position.y += lift.up;
    this.camera.lookAt(origin.x - dir.x * 6, origin.y - dir.y * 6 + 0.25 + (lift ? lift.up + lift.tilt * 6 : 0), origin.z - dir.z * 6);
    // through the traveler's eyes: 1.6 m above the ground, the traveler not drawn. Talks and set scenes keep their own camera.
    // Seated in a boat or a car the view changes with a cut: gliding there leads through the back of the seat.
    const eye = (this.eye || this.tight) && !this.eyeHold ? 1 : 0; this.eyeW = force || this.ride?.guided ? eye : THREE.MathUtils.clamp(this.eyeW + Math.sign(eye - this.eyeW) * dt * 4, 0, 1);
    if (this.eyeW > 0) {
      const k = this.eyeW * this.eyeW * (3 - 2 * this.eyeW); const cam = this.camera; const from = cam.quaternion.clone(); const pitch = this.camPitch - VIEW.pitch + (this.ride?.eyeDown || 0); const on = this.ride?.eyeOn ?? 0.12;      // on a bicycle the eye sits a little back, so the bars are in the picture
      const step = this.ride || this.air ? 0 : Math.sin(this.walkPhase * 2) * 0.012 * Math.min(1, this.speed / 1.6);
      // with one's own body in the picture the eyes go to where the head is as one looks aside or down (otherwise they would be inside the shoulder), and nobody looks straight back
      // with arms and legs in the picture but no body one would look into the open tops of one's own trousers and sleeves: the look comes to rest before that
      if (this.ride?.arms && !this.ride.body && this.eyeW > 0.7) {
        const turned = Math.atan2(Math.sin(this.camYaw - this.heading), Math.cos(this.camYaw - this.heading)); const was = this.looked || { pitch: this.camPitch, turned };
        const now = aroundTo(was.turned, turned, this.ride.eyeAround ?? WIDEST, dt); this.camYaw += now - turned; this.camPitch = downTo(was.pitch, this.camPitch, (this.ride.eyeLow ?? LOWEST) - (this.ride.eyeDown || 0), now, dt); this.looked = { pitch: this.camPitch, turned: now };
      } else this.looked = null;
      let ahead = on; let higher = 0; if (this.ride?.body) { const a = Math.atan2(Math.sin(this.camYaw - this.heading), Math.cos(this.camYaw - this.heading)); if (Math.abs(a) > 1.3) this.camYaw = this.heading + Math.sign(a) * 1.3; const aside_ = THREE.MathUtils.smoothstep(Math.abs(a), 0.1, 1.2); const down = THREE.MathUtils.smoothstep(this.camPitch, 0.25, 0.75); const size = (this.ride.up || 1.12) / 1.12; ahead += Math.max(aside_ * 0.34, down * 0.16) * size; higher = Math.max(aside_ * 0.19, down * 0.08) * size; }
      const lean = this.ride?.slope || 0; const tall = this.camTarget.y + 0.19 + step + higher - this.position.y; const fore = ahead * Math.cos(lean) - tall * Math.sin(lean);      // downhill the rider's head comes forward with the bicycle
      const way = this.ride?.arms ? this.heading : this.camYaw;      // the head stays over the bicycle, whichever way it looks, and leans into the bend with it
      const bend = this.ride?.bend || 0; const aside = tall * Math.sin(bend); const at = new THREE.Vector3(this.position.x - Math.sin(way) * fore + Math.cos(way) * aside, this.position.y + tall * Math.cos(lean) * Math.cos(bend) + ahead * Math.sin(lean), this.position.z - Math.cos(way) * fore - Math.sin(way) * aside); cam.position.lerp(at, k);
      cam.rotation.set(-pitch + lookAlong(this.ride?.slope || 0, this.ride?.eyeSlope), this.camYaw, 0, 'YXZ');      // the view follows the slope, but not into the ground (eyes.js)
      cam.quaternion.slerpQuaternions(from, cam.quaternion.clone(), k);
    }
    // a wider lens on a bicycle: hands and bars in the picture without looking down. Given back as soon as the view is another
    { const cam = this.camera; const wide = this.eyeW > 0.7 && this.ride?.eyeFov; if (wide && cam.fov !== wide && !this.fovKept) { this.fovKept = cam.fov; this.fovWide = wide; cam.fov = wide; cam.updateProjectionMatrix(); } else if (!wide && this.fovKept && cam.fov === this.fovWide) { cam.fov = this.fovKept; this.fovKept = 0; cam.updateProjectionMatrix(); } }
    this.hide(this.eyeW > 0.7, Boolean(this.ride?.arms));
  }

  // seen through the traveler's eyes, the traveler is not drawn (the shadow stays)
  // limbs: forearms, hands and legs stay in the picture, as one sees them oneself at the wheel of a car
  hide(on, limbs = false) {
    const how = on ? (limbs ? 2 : 1) : 0; if (how === (this.hidden || 0)) return; this.hidden = how; if (how === 2) { const arms = this.ride?.body ? 'body' : Boolean(this.ride?.arms); if (this.limbs && this.limbs.arms !== arms) { this.limbs.cut.forEach(([, m]) => { m.geometry.dispose(); m.removeFromParent(); }); this.limbs = null; } this.limbs ||= Object.assign(limbsOf(this.root, Boolean(arms), arms === 'body'), { arms }); }
    this.root.traverse((o) => { if (o.isMesh && !o.userData.limb && !o.layers.isEnabled(SHADOW_LAYER)) o.layers.set(how && !(how === 2 && this.limbs.whole.has(o)) ? 1 : 0); });
    this.limbs?.cut.forEach(([o, part]) => { part.visible = how === 2 && o.visible; });
    this.blob.visible = !this.ride?.guided && !this.ride?.own;      // what one rides has its own under its wheels (under.js); a board is stood on
  }
}
