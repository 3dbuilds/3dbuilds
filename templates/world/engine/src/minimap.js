// Round minimap (bottom left, on touch screens top right; turns with the camera) and the full trail map (M, or tap the minimap).
// The map is painted once from the game's own height and walkable grids, so it always matches the ground:
// soft hillshade in the landmark's colours, cliffs a little darker, the trail as a cream line with the stops on it.
import { t as tr, plain } from './i18n/index.js';
const t = (k, v) => plain(tr(k, v));             // drawn on a canvas: no word joiners

const lerp = (a, b, k) => a + (b - a) * k;
const mixc = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

// colors: the ground from its lowest to its highest point
export function paintBase(hm, route, { low, mid, high }, partOf = () => null) {
  const { nx, ny, cell, height, walk } = hm;
  const c = document.createElement('canvas'); c.width = nx; c.height = ny;
  const g = c.getContext('2d');
  const img = g.createImageData(nx, ny);
  let lo = Infinity; let hi = -Infinity;
  for (let k = 0; k < height.length; k++) { const h = height[k]; if (h < lo) lo = h; if (h > hi) hi = h; }
  const lx = -0.6; const ly = -0.55; const lz = 0.58;            // light from the north-west, above
  for (let j = 0; j < ny; j++) {
    const row = ny - 1 - j;                                       // north up: row 0 of the image is the far north
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const h = height[k];
      let hx = (height[j * nx + Math.min(nx - 1, i + 1)] - height[j * nx + Math.max(0, i - 1)]) / (2 * cell);
      let hz = (height[Math.min(ny - 1, j + 1) * nx + i] - height[Math.max(0, j - 1) * nx + i]) / (2 * cell);
      // the trail is built from two slices joined edge to edge: a jump of metres between neighbours is that seam, not a slope
      if (Math.abs(hx) > 6) hx = 0;
      if (Math.abs(hz) > 6) hz = 0;
      // screen y points south, grid j points north
      const nxv = -hx; const nyv = hz; const nzv = 1;
      const len = Math.hypot(nxv, nyv, nzv);
      const shade = Math.max(0, (nxv * lx + nyv * ly + nzv * lz) / len);
      const e = (h - lo) / Math.max(1, hi - lo);
      let col = e < 0.5 ? mixc(low, mid, e * 2) : mixc(mid, high, (e - 0.5) * 2);
      const steep = Math.min(1, Math.hypot(hx, hz) / 2.2);
      col = mixc(col, [160, 92, 70], steep * 0.45);
      if (walk[k] !== 1) col = mixc(col, [120, 78, 70], 0.22);
      const lit = 0.42 + shade * 0.78;
      const o = (row * nx + i) * 4;
      img.data[o] = Math.min(255, col[0] * lit); img.data[o + 1] = Math.min(255, col[1] * lit);
      img.data[o + 2] = Math.min(255, col[2] * lit); img.data[o + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // soften the seam column(s) where the two trail slices meet
  for (let i = 1; i < nx; i++) {
    let jump = 0;
    for (let j = 0; j < ny; j += 4) jump += Math.abs(height[j * nx + i] - height[j * nx + i - 1]);
    if (jump / (ny / 4) < 4) continue;
    const strip = document.createElement('canvas'); strip.width = 24; strip.height = ny;
    const sg = strip.getContext('2d'); sg.filter = 'blur(4px)';
    sg.drawImage(c, i - 12, 0, 24, ny, 0, 0, 24, ny);
    g.save(); g.globalAlpha = 0.9; g.drawImage(strip, 2, 0, 20, ny, i - 10, 0, 20, ny); g.restore();
  }
  // a paper wash over everything, then the trail
  g.fillStyle = 'rgba(251,240,220,.06)'; g.fillRect(0, 0, nx, ny);
  const P = (p) => [(p[0] - hm.originX) / cell, ny - 1 - (hm.originZ - p[2]) / cell];
  g.lineCap = 'round'; g.lineJoin = 'round';
  const trace = () => { g.beginPath(); route.forEach((p, i) => { const [x, y] = P(p); if (i && partOf(p) === partOf(route[i - 1])) g.lineTo(x, y); else g.moveTo(x, y); }); };
  trace(); g.strokeStyle = 'rgba(70,40,40,.55)'; g.lineWidth = 9; g.stroke();
  trace(); g.strokeStyle = '#FBF3DF'; g.lineWidth = 4.5; g.setLineDash([10, 7]); g.stroke(); g.setLineDash([]);
  return { canvas: c, P };
}

function drawStar(g, x, y, r, fill) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + k * Math.PI / 5; const rr = k % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fillStyle = fill; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(60,30,30,.7)'; g.stroke();
}

function drawArrow(g, x, y, ang, s) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.68, s * 0.72); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.68, s * 0.72); g.closePath();
  g.fillStyle = '#C8473A'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#FBF6EA'; g.stroke();
  g.restore();
}

// stops: [text key, position] of the named places on the full map
// parts: for a landmark made of several grounds that lie apart on the same height map (place.mapParts). Only the ground the
// player is on is shown; a strip below names them in order and says how far the way between two of them is in reality:
//   [{ id, name: 'text key', box: [x west, z north, x east, z south], skip: 111 },   // km to the next one that are not walked
//    { id, box, indoor: true, of: 'id', door: [x, y, z] }]                            // a room: no small map; the big one shows the door
const within = (p, [w, n, e, s]) => p[0] >= w && p[0] <= e && p[2] >= n && p[2] <= s;
export const partAt = (parts, p) => { const at = (parts || []).filter((q) => within(p, q.box)); return at.find((q) => q.indoor) || at[0] || null; };      // a room may lie inside another box
export function createMinimap({ heightmap: hm, manifest, player, stops: STOPS, colors, parts = null }) {
  const route = manifest.route.points;
  const partOf = (p) => partAt(parts, p);
  const NORTH = colors.north || t('map.north');                // near the pole the map follows the grid, not the compass: 'GN'
  const base = paintBase(hm, route, colors, partOf);
  // where the player is on the map: in a room, at its door
  const here = () => {
    const p = [player.position.x, player.position.y, player.position.z]; const part = partOf(p);
    return part?.indoor ? { p: part.door, part: parts.find((q) => q.id === part.of) || partOf(part.door), room: true } : { p, part, room: false };
  };
  const PX = 1 / hm.cell;                                       // base-image pixels per metre

  // ---- the round minimap
  const wrapEl = document.createElement('button');
  wrapEl.id = 'minimap'; wrapEl.type = 'button';
  wrapEl.title = t('map.open'); wrapEl.setAttribute('aria-label', t('map.open'));
  const cv = document.createElement('canvas');
  wrapEl.appendChild(cv);
  const north = document.createElement('span'); north.className = 'mm-n'; north.textContent = NORTH;
  wrapEl.appendChild(north);
  const key = document.createElement('kbd'); key.className = 'mm-key'; key.textContent = 'M';
  wrapEl.appendChild(key);
  document.getElementById('hud').appendChild(wrapEl);
  const g = cv.getContext('2d');
  let size = 0; let dpr = 1;
  const fit = () => {
    size = wrapEl.clientWidth || 150; dpr = Math.min(2, devicePixelRatio || 1);
    cv.width = Math.round(size * dpr); cv.height = Math.round(size * dpr);
  };
  addEventListener('resize', fit);

  // ---- the full map
  const full = document.createElement('div');
  full.id = 'fullmap'; full.hidden = true;
  full.innerHTML = `<div class="fm-card"><div class="fm-head"><p class="hand"></p><h2></h2></div><canvas></canvas>`
    + `<p class="fm-foot"><kbd>M</kbd> <span></span></p></div>`;
  full.querySelector('.hand').textContent = t('place.title');
  full.querySelector('h2').textContent = t('map.title');
  full.querySelector('.fm-foot span').textContent = t('map.close');
  document.body.appendChild(full);
  const fcv = full.querySelector('canvas');
  const fg = fcv.getContext('2d');

  let goal = null;
  const setGoal = (p) => { const room = p && partOf(p); goal = room?.indoor ? room.door : p; };      // a goal in a room: its door

  const drawFull = () => {
    const me = here(); const strip = parts && parts.filter((q) => !q.indoor).length > 1 ? 54 : 0;
    // the piece of the painted ground to show: all of it, or the part one is in
    let [cx, cy, cw, ch] = [0, 0, base.canvas.width, base.canvas.height];
    if (me.part) {
      const [w, n, e, z] = me.part.box; const [x0, y0] = base.P([w, 0, n]); const [x1, y1] = base.P([e, 0, z]);
      cx = Math.max(0, x0); cy = Math.max(0, y0); cw = Math.min(cw, x1) - cx; ch = Math.min(ch, y1) - cy;
    }
    // on an upright phone the wide paper leaves a strip two fingers high: a way that is long from top to bottom gets a taller one
    fcv.style.aspectRatio = innerHeight > innerWidth ? Math.max(0.8, Math.min(1243 / 511, cw / ch)) : '';
    const W = fcv.clientWidth; const H = fcv.clientHeight; const r = Math.min(2, devicePixelRatio || 1);
    fcv.width = Math.round(W * r); fcv.height = Math.round(H * r);
    fg.setTransform(r, 0, 0, r, 0, 0);
    fg.fillStyle = '#e9dcc4'; fg.fillRect(0, 0, W, H);
    const s = Math.min(W / cw, (H - strip) / ch);
    const ox = (W - cw * s) / 2 - cx * s; const oy = (H - strip - ch * s) / 2 - cy * s;
    fg.drawImage(base.canvas, cx, cy, cw, ch, ox + cx * s, oy + cy * s, cw * s, ch * s);
    const shown = (p) => !me.part || partOf(p) === me.part;
    const stopsHere = STOPS.filter(([, p]) => shown(p));
    const at = (p) => { const [x, y] = base.P(p); return [ox + x * s, oy + y * s]; };
    // a landmark may draw on the paper beside its painted ground (place.map.backdrop)
    colors.backdrop?.({ g: fg, W, H: H - strip, at, part: me.part, land: [ox + cx * s, oy + cy * s, cw * s, ch * s] });
    fg.font = '700 13px Nunito, "PingFang SC", system-ui, sans-serif';
    fg.textBaseline = 'middle';
    const placedBoxes = stopsHere.map(([, p]) => { const [x, y] = at(p); return [x - 6, y - 6, 12, 12]; });
    // names keep clear of the traveler's own mark, its label (below the mark at the paper's upper edge) and the compass
    const [px, py] = at(me.p); const you = t('map.you'); const yw = fg.measureText(you).width; const yy = py < 48 ? py + 34 : py - 34;
    placedBoxes.push([px - 20, py - 20, 40, 40], [px - yw / 2 - 8, yy - 12, yw + 16, 22], [W - 40, 8, 28, 42]);
    for (const [k, p] of [...stopsHere].reverse()) {             // the end of the way first: on a small map its name must not be the one left out
      const [x, y] = at(p);
      fg.beginPath(); fg.arc(x, y, 4.5, 0, Math.PI * 2); fg.fillStyle = '#2F5D8A'; fg.fill();
      fg.lineWidth = 2; fg.strokeStyle = '#FBF6EA'; fg.stroke();
      const label = t(k);
      const tw = fg.measureText(label).width;
      const tries = [[x + 12, y - 12], [x - tw - 12, y - 12], [x - tw / 2, y - 22], [x - tw / 2, y + 20], [x + 12, y + 14], [x - tw - 12, y + 14],
        [x + 30, y], [x - tw - 30, y], [x + 24, y + 26], [x - tw - 24, y + 26], [x + 24, y - 26], [x - tw - 24, y - 26]];
      let spot = null;
      for (const [tx, ty] of tries) {
        const lx = Math.max(9, Math.min(W - tw - 9, tx)); const ly = Math.max(14, Math.min(H - strip - 14, ty));      // moved in from the paper's edge
        const box = [lx - 5, ly - 10, tw + 10, 20];
        if (placedBoxes.some((p) => !(box[0] > p[0] + p[2] || box[0] + box[2] < p[0] || box[1] > p[1] + p[3] || box[1] + box[3] < p[1]))) continue;
        spot = [lx, ly]; break;
      }
      if (!spot) continue;                                      // no free place on a small map: the dot alone, rather than names on top of each other
      const [lx, ly] = spot;
      placedBoxes.push([lx - 5, ly - 10, tw + 10, 20]);
      fg.fillStyle = 'rgba(251,246,234,.92)'; fg.fillRect(lx - 5, ly - 10, tw + 10, 20);
      fg.fillStyle = '#2B2A33'; fg.fillText(label, lx, ly);
    }
    if (goal && shown(goal)) { const [x, y] = at(goal); drawStar(fg, x, y, 10, '#F2C14E'); }
    // you are here: a white disc with a red ring, a big arrow and a label, so the traveler stands out on the rock
    fg.save();
    fg.beginPath(); fg.arc(px, py, 26, 0, Math.PI * 2); fg.fillStyle = 'rgba(200,71,58,.22)'; fg.fill();
    fg.beginPath(); fg.arc(px, py, 17, 0, Math.PI * 2); fg.fillStyle = '#FBF6EA'; fg.fill();
    fg.lineWidth = 3; fg.strokeStyle = '#C8473A'; fg.stroke();
    fg.restore();
    drawArrow(fg, px, py, -player.heading, 12);
    {
      fg.font = '700 13px system-ui, sans-serif';
      const tw = fg.measureText(you).width; const lx = px - tw / 2; const ly = yy;
      fg.fillStyle = '#C8473A'; fg.fillRect(lx - 6, ly - 11, tw + 12, 20);
      fg.fillStyle = '#FBF6EA'; fg.fillText(you, lx, ly - 1);
    }
    // compass rose
    fg.fillStyle = '#2B2A33'; fg.font = '800 14px Georgia, serif'; fg.textAlign = 'center';
    fg.fillText(NORTH, W - 26, 22); fg.beginPath(); fg.moveTo(W - 26, 32); fg.lineTo(W - 31, 46); fg.lineTo(W - 21, 46); fg.closePath(); fg.fill();
    fg.textAlign = 'start';
    if (strip) drawStrip(W, H, strip, me.part);
  };
  // the parts in order, the one you are in marked; between two of them a dashed line with the kilometres that are skipped
  const drawStrip = (W, H, h, now) => {
    const list = parts.filter((q) => !q.indoor); const pad = Math.min(90, W * 0.14); const y = H - h + 20; const step = (W - pad * 2) / (list.length - 1);
    fg.fillStyle = '#FBF6EA'; fg.fillRect(0, H - h, W, h); fg.textAlign = 'center';
    list.forEach((q, i) => {
      const x = pad + step * i;
      if (i < list.length - 1) {
        fg.beginPath(); fg.moveTo(x + 11, y); fg.lineTo(x + step - 11, y); fg.lineWidth = 2; fg.strokeStyle = '#8A7A66'; fg.setLineDash(q.skip ? [5, 5] : []); fg.stroke(); fg.setLineDash([]);
        if (q.skip) { fg.font = '700 11px Nunito, system-ui, sans-serif'; fg.fillStyle = '#6B5D4C'; fg.fillText(t('map.km', { km: q.skip }), x + step / 2, y - 10); }
      }
      fg.beginPath(); fg.arc(x, y, q === now ? 7 : 5, 0, Math.PI * 2); fg.fillStyle = q === now ? '#C8473A' : '#2F5D8A'; fg.fill(); fg.lineWidth = 2; fg.strokeStyle = '#FBF6EA'; fg.stroke();
      fg.font = `${q === now ? 800 : 700} 12px Nunito, "PingFang SC", system-ui, sans-serif`; fg.fillStyle = q === now ? '#C8473A' : '#2B2A33'; fg.fillText(t(q.name), x, y + 20, step - 8);
    });
    fg.textAlign = 'start';
  };
  let open = false;
  const setOpen = (on) => {
    open = on; full.hidden = !on;
    document.body.classList.toggle('mapopen', on);
    if (on) requestAnimationFrame(drawFull);
  };
  full.addEventListener('click', () => setOpen(false));

  let acc = 0;
  const update = (dt) => {
    if (open) { acc += dt; if (acc > 0.25) { acc = 0; drawFull(); } }
    const me = parts ? here() : null; if (parts) wrapEl.classList.toggle('indoors', me.room);
    if (me?.room) return;                                       // no small map in a room
    if (!size) fit();
    const S = cv.width; const m = S / 2;
    const metres = 150;                                         // across the minimap
    const k = S / (metres * PX);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(m, m, m - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = colors.beyond; g.fillRect(0, 0, S, S);
    const [bx, by] = base.P([player.position.x, 0, player.position.z]);
    g.translate(m, m); g.rotate(player.camYaw); g.scale(k, k); g.translate(-bx, -by);
    g.imageSmoothingQuality = 'high';
    if (me?.part) {                                             // the other grounds do not show at the edge
      const [w, n, e, z] = me.part.box; const [x0, y0] = base.P([w, 0, n]); const [x1, y1] = base.P([e, 0, z]); g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
    }
    g.drawImage(base.canvas, 0, 0);
    g.restore();
    // goal: on the map, or pinned to the rim in its direction
    if (goal && !(me?.part && partOf(goal) !== me.part)) {
      const [gx, gy] = base.P(goal);
      let dx = (gx - bx) * k; let dy = (gy - by) * k;
      const c = Math.cos(player.camYaw); const s = Math.sin(player.camYaw);
      [dx, dy] = [c * dx - s * dy, s * dx + c * dy];
      const d = Math.hypot(dx, dy); const lim = m - 12 * dpr;
      if (d > lim) { dx *= lim / d; dy *= lim / d; }
      drawStar(g, m + dx, m + dy, 8 * dpr, '#F2C14E');
    }
    drawArrow(g, m, m, player.camYaw - player.heading, 9 * dpr);
    // rim and north mark
    g.beginPath(); g.arc(m, m, m - 1.5 * dpr, 0, Math.PI * 2); g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(251,246,234,.9)'; g.stroke();
    const na = player.camYaw;                                    // where north sits on the rim
    north.style.transform = `translate(-50%, -50%) translate(${Math.sin(-na) * -(size / 2 - 2)}px, ${-Math.cos(-na) * (size / 2 - 2)}px)`;
  };

  return { update, setOpen, isOpen: () => open, setGoal, el: wrapEl };
}
