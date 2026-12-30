// How clearly each of the others is shown, and which of them get a whole figure. No imports, no drawing: tested in Node.
// Racers ride through each other. So that nobody fills the picture or hides the way, one who is where I am, or between the lens and me, thins out; one ahead stays clear.
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const THIN = 0.32;            // how much is left of one who overlaps me
export const START = 4;              // seconds after the start during which everybody close by who is not ahead is thin

/** 1 clear, THIN when in the way, 0 right at the lens. me, lens, other: { x, y, z } in metres; yaw: where I look, 0 to -z, growing to the left; since: seconds since the start, below 0 before it, null outside a race */
export function clarity({ me, yaw, lens, other, since = null }) {
  const dx = other.x - me.x; const dz = other.z - me.z; const d = Math.hypot(dx, dz, (other.y - me.y) * 0.5); const ahead = dx * -Math.sin(yaw) + dz * -Math.cos(yaw);
  let k = THIN + (1 - THIN) * smooth(1.1, 2.3, d);
  // between the lens and me: how near to the line of sight, and only on this side of me
  const lx = me.x - lens.x; const ly = me.y + 1 - lens.y; const lz = me.z - lens.z; const long = Math.hypot(lx, ly, lz); const ox = other.x - lens.x; const oy = other.y + 0.9 - lens.y; const oz = other.z - lens.z;
  if (long > 0.8) { const t = (ox * lx + oy * ly + oz * lz) / (long * long); if (t > 0 && t < 1) { const off = Math.hypot(ox - lx * t, oy - ly * t, oz - lz * t); k = Math.min(k, THIN + (1 - THIN) * smooth(0.9, 1.7, off)); } }
  // nearer to the lens than I am, beside me or behind: he would be larger in the picture than I
  if (long > 0.8) k = Math.min(k, THIN + (1 - THIN) * smooth(0.55, 0.9, Math.hypot(ox, oy, oz) / long));
  if (since !== null && since < START && ahead < 3) k = Math.min(k, THIN + (1 - THIN) * Math.max(smooth(6, 11, d), smooth(START - 1, START, since)));
  return Math.min(k, smooth(0.7, 1.8, Math.hypot(ox, oy, oz)));
}

/** Which get a whole figure: the nearest `most` within `near` metres; the rest a plain shape. had: those who have one now keep it a little longer, or it would flicker at the border */
export function whole(list, { near, most }, had = new Set()) { return new Set(list.filter((o) => o.far < near * (had.has(o.seat) ? 1.15 : 1)).sort((a, b) => a.far * (had.has(a.seat) ? 0.85 : 1) - b.far * (had.has(b.seat) ? 0.85 : 1)).slice(0, most).map((o) => o.seat)); }

/** Names on the screen that would lie on each other move up, the nearest stays where it is. list: [{ x, y, w, far }] in pixels, y: the lower edge; h: height of one */
export function stack(list, h) { const done = []; for (const n of [...list].sort((a, b) => a.far - b.far)) { let y = n.y; for (let i = 0; i < 12; i++) { const on = done.find((m) => Math.abs(m.x - n.x) < (m.w + n.w) / 2 + 4 && Math.abs(m.up - y) < h); if (!on) break; y = on.up - h; } n.up = y; done.push(n); } return list; }
/** The ghost: never clearer than 0.4, and gone where it rides on the very spot of its owner, who would look full of holes */
export const ghostly = (me, o) => 0.4 * Math.min(1, Math.max(0, (Math.hypot(o.x - me.x, o.z - me.z) - 1.2) / 1.6));

/** Where on the screen the sign to a place stands, in pixels, and how its arrow is turned: 0 up, growing clockwise. x, z: the place as the lens has it, z below 0 in front; sx, sy: the same on the
 *  screen, -1 to 1. In the picture it hangs over the place and points down; otherwise it stands at the border, on the side to turn to, at the bottom if the place is behind */
export function pointer({ x, z, sx, sy, w, h }) {
  const [a, b] = [Math.min(110, w * 0.28), Math.min(200, Math.max(150, h * 0.27))];      // b: below the line of text at the top
  if (z < 0 && Math.abs(sx) < 1 - (2 * a) / w && sy < 1 - (2 * b) / h && sy > -0.8) return { x: ((sx + 1) / 2) * w, y: ((1 - sy) / 2) * h, turn: Math.PI };
  const turn = Math.atan2(x, -z); return { x: w / 2 + Math.sin(turn) * (w / 2 - a), y: h / 2 - Math.cos(turn) * (h / 2 - (Math.cos(turn) > 0 ? b : 110)), turn };
}
