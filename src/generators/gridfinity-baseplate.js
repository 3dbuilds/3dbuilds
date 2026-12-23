// Gridfinity baseplate, split into pieces that fit a printer bed.
// Spec numbers follow gridfinity-rebuilt-openscad (MIT) and gridfinity.xyz/specification.

export const id = 'gridfinity-baseplate';

export const params = {
  drawerW: { default: 210, min: 42, max: 800, label: 'Drawer width' },
  drawerD: { default: 168, min: 42, max: 800, label: 'Drawer depth' },
  fill: { default: 0, min: 0, max: 1, label: 'Fill the leftover edge (0/1)' },
  bed: { default: 220, min: 100, max: 500, label: 'Print bed size' },
};

/** Grid cells and pieces for the given drawer, shared by validate() and tests. */
export function layout(p) {
  const G = 42;
  const nx = Math.floor((p.drawerW + 0.001) / G);
  const ny = Math.floor((p.drawerD + 0.001) / G);
  const fill = p.fill >= 0.5;
  const mx = fill ? (p.drawerW - nx * G) / 2 : 0;
  const my = fill ? (p.drawerD - ny * G) / 2 : 0;
  const kx = Math.max(1, Math.floor((p.bed - 2 * mx + 0.001) / G));
  const ky = Math.max(1, Math.floor((p.bed - 2 * my + 0.001) / G));
  const px = Math.ceil(nx / kx), py = Math.ceil(ny / ky);
  return { nx, ny, px, py, pieces: px * py };
}

/** Returns { errors, warnings }. Errors block the build. */
export function validate(p) {
  const errors = [];
  const warnings = [];
  for (const [k, spec] of Object.entries(params)) {
    const v = p[k];
    if (!Number.isFinite(v)) errors.push(`${k} must be a number`);
    else if (v < spec.min || v > spec.max) errors.push(`${k} must be between ${spec.min} and ${spec.max}`);
  }
  if (errors.length) return { errors, warnings };
  const l = layout(p);
  if (l.nx < 1 || l.ny < 1) errors.push('drawer must be at least 42 mm in each direction');
  else if (l.pieces > 36) errors.push('more than 36 pieces: use a larger bed size');
  return { errors, warnings };
}

export function build(r, p) {
  const G = 42, HP = 5;
  const nx = Math.floor((p.drawerW + 0.001) / G), ny = Math.floor((p.drawerD + 0.001) / G);
  if (nx < 1 || ny < 1) throw new Error('The drawer must be at least 42 mm in each direction.');
  const fill = p.fill >= 0.5;
  const mx = fill ? (p.drawerW - nx * G) / 2 : 0, my = fill ? (p.drawerD - ny * G) / 2 : 0;
  const TW = nx * G + 2 * mx, TD = ny * G + 2 * my;
  const per = (n, m) => Math.max(1, Math.floor((p.bed - 2 * m + 0.001) / G));
  const kx = per(nx, mx), ky = per(ny, my);
  const px = Math.ceil(nx / kx), py = Math.ceil(ny / ky);
  if (px * py > 36) throw new Error('That would be more than 36 pieces. Use a larger bed size.');
  const split = (n, parts) => { const out = [0]; for (let i = 1; i <= parts; i++) out.push(Math.round((n * i) / parts)); return out; };
  const bx = split(nx, px), by = split(ny, py);
  const full = r.drawRoundedRectangle(TW, TD, 4).sketchOnPlane('XY', 0).extrude(HP);
  const s = [[36.3, 1.15, -0.1], [36.3, 1.15, 0.35], [37.7, 1.85, 1.05], [37.7, 1.85, 2.85], [41.9, 3.95, 4.95], [41.9, 3.95, 5.3]]
    .map(([w, rad, z]) => r.drawRoundedRectangle(w, w, rad).sketchOnPlane('XY', z));
  const cutter = s[0].loftWith(s.slice(1), { ruled: true });
  const x0 = -TW / 2 + mx, y0 = -TD / 2 + my;
  const pieces = [];
  for (let a = 0; a < px; a++) for (let b = 0; b < py; b++) {
    const left = a === 0 ? -TW / 2 : x0 + bx[a] * G, right = a === px - 1 ? TW / 2 : x0 + bx[a + 1] * G;
    const front = b === 0 ? -TD / 2 : y0 + by[b] * G, back = b === py - 1 ? TD / 2 : y0 + by[b + 1] * G;
    let piece = full.clone().intersect(r.makeBox([left, front, -1], [right, back, HP + 1]));
    const cuts = [];
    for (let i = bx[a]; i < bx[a + 1]; i++) for (let j = by[b]; j < by[b + 1]; j++) cuts.push(cutter.clone().translate([x0 + (i + 0.5) * G, y0 + (j + 0.5) * G, 0]));
    piece = piece.cut(r.makeCompound(cuts));
    pieces.push(piece.translate([a * 10, b * 10, 0]));
  }
  const shape = pieces.length === 1 ? pieces[0] : r.makeCompound(pieces);
  return shape;
}
