// Social capture, dev server only: open /?autoplay&capture (vite dev, see vite.config.js).
// window.__cap poses the traveller along the real route, hides the interface, saves screenshots and records clips
// into <repo>/.cache/social/raw/. Used by the weekly social task; see tools/social/README.md.
//
//   await __cap.pose({ m: 300, side: 0.6, pitch: 0.1, dist: 4 })    // stand 300 m along the trail, camera 0.6 rad off-axis
//   await __cap.shot('w52-mon-ledge.png')                            // save the frame as PNG
//   await __cap.walk('w52-tue-trail.webm', { from: 280, to: 330, seconds: 30, run: false, side: 0.3, sway: 0.4 })
//   __cap.sunset(0.8)                                                // 0 = afternoon, 1 = deep sunset (the ending light)
//   __cap.ui(false)                                                  // hide (false) or show (true) the interface
//   await __cap.record('w52-fri-sunset.webm', { seconds: 20 })       // record N seconds while someone else steers
// Clips carry the game's own sound (music, wind, footsteps, shutter, stamp) unless { sound: false }.
export function installCapture(api, manifest) {
  const { player, renderer, game } = api;
  const canvas = renderer.domElement;
  const route = manifest.route.points;
  const cum = [0];
  for (let i = 1; i < route.length; i++) cum.push(cum[i - 1] + Math.hypot(route[i][0] - route[i - 1][0], route[i][2] - route[i - 1][2]));
  const total = cum[cum.length - 1];
  const at = (m) => {
    m = Math.max(0, Math.min(total, m));
    let i = 1;
    while (i < cum.length - 1 && cum[i] < m) i++;
    const f = (m - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]);
    const a = route[i - 1]; const b = route[i];
    return { x: a[0] + (b[0] - a[0]) * f, z: a[2] + (b[2] - a[2]) * f, yaw: Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])) };
  };
  const frames = (n) => new Promise((r) => { const step = () => (n-- <= 0 ? r() : requestAnimationFrame(step)); step(); });
  const style = document.createElement('style');
  style.textContent = 'body.capture > *:not(canvas) { display: none !important; } body.capture canvas { cursor: none; }';
  document.head.appendChild(style);
  const ui = (show) => document.body.classList.toggle('capture', !show);

  const post = async (name, blob) => {
    const r = await fetch(`/__capture/${encodeURIComponent(name)}`, { method: 'POST', body: blob });
    return r.json();
  };

  // walking direction independent of the camera: the player moves along camYaw + atan2(-x, y)
  let steer = null;
  const baseInput = player.inputVector.bind(player);
  player.inputVector = () => {
    if (!steer) return baseInput();
    let d = steer.yaw - player.camYaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return { x: -Math.sin(d), y: Math.cos(d), mag: 1 };
  };

  // a MediaRecorder on the canvas, plus the game's sound when asked; stop() resolves to the clip
  const recorder = (fps, sound) => {
    const stream = canvas.captureStream(fps);
    const audio = sound && game.sound && game.sound.tap ? game.sound.tap() : null;
    if (audio) for (const t of audio.getAudioTracks()) stream.addTrack(t);
    const kinds = audio
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = kinds.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 16e6, audioBitsPerSecond: 192e3 });
    const parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start(1000);
    return {
      hasSound: !!audio,
      async stop() {
        rec.stop(); await stopped;
        for (const t of stream.getVideoTracks()) t.stop();
        return new Blob(parts, { type: 'video/webm' });
      },
    };
  };

  const cap = {
    total,
    ui,
    at,
    sunset(v) { if (game.setSunset) game.setSunset(v); },
    async pose({ m = 0, side = 0, pitch = 0.12, dist = 4.2, face = 0 } = {}) {
      ui(false);
      const p = at(m);
      player.position.x = p.x; player.position.z = p.z;
      player.heading = p.yaw + face;
      player.camYaw = p.yaw + side; player.camPitch = pitch; player.camDist = dist;
      player.update(0.016, true);
      await frames(20);
      return { x: p.x, z: p.z, yaw: p.yaw };
    },
    async shot(name, type = 'image/png') {
      ui(false);
      await frames(2);
      // grab right after a frame was drawn, before the browser clears the drawing buffer
      const blob = await new Promise((r) => requestAnimationFrame(() => setTimeout(() => canvas.toBlob(r, type, 0.95), 0)));
      return post(name, blob);
    },
    // walk the real route from `from` to `to` metres while recording the canvas
    async walk(name, { from = 0, to = 60, seconds, run = false, side = 0.25, sway = 0, pitch = 0.12, dist = 4.2, fps = 30, sound = true } = {}) {
      seconds = seconds ?? Math.abs(to - from) / (run ? 3.6 : 1.6);       // walking pace along the trail
      await cap.pose({ m: from, side, pitch, dist });
      const rec = recorder(fps, sound);
      const t0 = performance.now();
      if (run) player.runToggle = true;
      await new Promise((done) => {
        const tick = () => {
          const k = Math.min(1, (performance.now() - t0) / (seconds * 1000));
          // aim a few metres ahead on the route; keep the walker on the trail even where it bends
          const here = from + (to - from) * k;
          const ahead = at(here + Math.sign(to - from) * 4);
          steer = { yaw: Math.atan2(-(ahead.x - player.position.x), -(ahead.z - player.position.z)) };
          const want = at(here).yaw + side + sway * Math.sin(k * Math.PI * 2);
          let d = want - player.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d));
          player.camYaw += d * 0.04; player.camPitch = pitch; player.camDist = dist;
          player.lastLook = performance.now();
          // stay roughly on schedule: nudge the walker back onto the planned spot if it falls behind
          const plan = at(here);
          if (Math.hypot(plan.x - player.position.x, plan.z - player.position.z) > 6) { player.position.x = plan.x; player.position.z = plan.z; }
          if (k >= 1) { steer = null; done(); return; }
          requestAnimationFrame(tick);
        };
        tick();
      });
      player.runToggle = false;
      await frames(15);
      return post(name, await rec.stop());
    },
    // record the canvas (and the sound) for `seconds` without moving anyone: the caller steers meanwhile
    async record(name, { seconds = 10, fps = 30, sound = true, hideUi = true } = {}) {
      if (hideUi) ui(false);
      const rec = recorder(fps, sound);
      await new Promise((r) => setTimeout(r, seconds * 1000));
      return post(name, await rec.stop());
    },
  };
  window.__cap = cap;
  return cap;
}
