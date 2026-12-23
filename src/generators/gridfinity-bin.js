// Gridfinity bin. Spec numbers follow gridfinity-rebuilt-openscad (MIT) and gridfinity.xyz/specification.
// All sizes in millimetres; grid is 42 mm, height unit is 7 mm.

export const id = 'gridfinity-bin';

export const params = {
  gridX: { default: 2, min: 1, max: 8, label: 'Width (grid units)' },
  gridY: { default: 1, min: 1, max: 8, label: 'Depth (grid units)' },
  heightU: { default: 6, min: 2, max: 20, label: 'Height (7 mm units)' },
  divX: { default: 1, min: 1, max: 8, label: 'Compartments across' },
  divY: { default: 1, min: 1, max: 8, label: 'Compartments deep' },
  label: { default: 0, min: 0, max: 1, label: 'Label shelf (0/1)' },
  lip: { default: 1, min: 0, max: 1, label: 'Stacking lip (0/1)' },
  magnets: { default: 0, min: 0, max: 1, label: 'Magnet holes 6 x 2 mm (0/1)' },
  screws: { default: 0, min: 0, max: 1, label: 'M3 screw holes (0/1)' },
};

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
  if (p.label >= 0.5 && Math.round(p.heightU) < 3) warnings.push('label shelf is very small on a bin under 3U');
  return { errors, warnings };
}

/** Outer footprint in mm: 42 mm per cell minus the 0.5 mm clearance. */
export function footprint(p) {
  return [42 * Math.round(p.gridX) - 0.5, 42 * Math.round(p.gridY) - 0.5];
}

/** Total height in mm, including the 4.4 mm stacking lip when on. */
export function totalHeight(p) {
  return 7 * Math.round(p.heightU) + (p.lip >= 0.5 ? 4.4 : 0);
}

export function build(r, p) {
  const G = 42, GAP = 0.5, R = 3.75, WALL = 0.95, BASE = 7;
  const nx = Math.round(p.gridX), ny = Math.round(p.gridY), H = 7 * Math.round(p.heightU);
  const lip = p.lip >= 0.5;
  const W = G * nx - GAP, D = G * ny - GAP;
  const top = H + (lip ? 4.4 : 0);
  const loft = (secs) => {
    const s = secs.map(([w, d, rad, z]) => r.drawRoundedRectangle(w, d, Math.max(rad, 0.1)).sketchOnPlane('XY', z));
    return s[0].loftWith(s.slice(1), { ruled: true });
  };
  const cells = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) cells.push([(i - (nx - 1) / 2) * G, (j - (ny - 1) / 2) * G]);

  // Body above the feet, then one foot per grid cell (profile 0.8 / 1.8 / 2.15 mm, 41.5 mm across at the top).
  let body = r.drawRoundedRectangle(W, D, R).sketchOnPlane('XY', 4.75).extrude(top - 4.75);
  let foot = loft([[35.6, 35.6, 0.8, 0], [37.2, 37.2, 1.6, 0.8], [37.2, 37.2, 1.6, 2.6], [41.5, 41.5, 3.75, 4.75]]);
  // Magnet holes 6.5 x 2.4 mm and/or M3 screw holes (6 mm deep), 13 mm from the cell centre, 26 mm apart.
  const magnets = p.magnets >= 0.5, screws = p.screws >= 0.5;
  if (magnets || screws) {
    const holes = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      let h = magnets ? r.makeCylinder(3.25, 2.5, [sx * 13, sy * 13, -0.1]) : null;
      if (screws) { const sc = r.makeCylinder(1.5, 5, [sx * 13, sy * 13, -0.1]); h = h ? h.fuse(sc) : sc; }
      holes.push(h);
    }
    foot = foot.cut(r.makeCompound(holes));
  }
  // Holes go in the foot before it is copied: far faster than cutting every hole from the whole bin.

  // Hollow: 0.95 mm walls from the 7 mm floor up; with a lip, the stacking-lip profile (0.7 / 1.8 / 1.9 mm) at the top.
  const sec = (d, z) => [W - 2 * d, D - 2 * d, R - d, z];
  const cavity = lip
    ? loft([sec(WALL, BASE), sec(WALL, H - 2.85), sec(2.6, H - 1.2), sec(2.6, H), sec(1.9, H + 0.7), sec(1.9, H + 2.5), sec(-0.1, H + 4.5)])
    : loft([sec(WALL, BASE), sec(WALL, top + 0.1)]);
  body = body.cut(cavity);

  // Dividers (1.2 mm) and the label shelf along the back wall.
  const inW = W - 2 * WALL, inD = D - 2 * WALL, divTop = lip ? H - 1.2 : H;
  const extra = [];
  const cx = Math.round(p.divX), cy = Math.round(p.divY);
  for (let k = 1; k < cx; k++) { const x = -inW / 2 + (k * inW) / cx; extra.push(r.makeBox([x - 0.6, -inD / 2 - 0.2, BASE - 0.1], [x + 0.6, inD / 2 + 0.2, divTop])); }
  for (let k = 1; k < cy; k++) { const y = -inD / 2 + (k * inD) / cy; extra.push(r.makeBox([-inW / 2 - 0.2, y - 0.6, BASE - 0.1], [inW / 2 + 0.2, y + 0.6, divTop])); }
  if (p.label >= 0.5) {
    const tan = Math.tan((36 * Math.PI) / 180);
    let depth = 15.85, tabH = tan * depth + 1.2;
    const avail = divTop - BASE - 1;
    if (tabH > avail) { tabH = avail; depth = (tabH - 1.2) / tan; }
    if (depth > 3) {
      const yw = inD / 2;
      const prof = r.draw([yw + 0.3, divTop - tabH]).lineTo([yw + 0.3, divTop]).lineTo([yw - depth, divTop]).lineTo([yw - depth, divTop - 1.2]).close();
      extra.push(prof.sketchOnPlane('YZ', -inW / 2 - 0.2).extrude(inW + 0.4));
    }
  }
  // Dividers cross each other and the shelf, so join them first (a compound must not overlap itself).
  if (extra.length) body = body.fuse(extra.slice(1).reduce((a, b) => a.fuse(b), extra[0]));

  // Feet last: every boolean before this works on a simple body, which keeps large bins fast.
  body = body.fuse(r.makeCompound(cells.map(([x, y]) => foot.clone().translate([x, y, 0]))));
  // Screw holes continue through the floor above the feet to 6 mm.
  if (screws) {
    const up = [];
    for (const [x, y] of cells) for (const sx of [-1, 1]) for (const sy of [-1, 1]) up.push(r.makeCylinder(1.5, 1.6, [x + sx * 13, y + sy * 13, 4.4]));
    body = body.cut(r.makeCompound(up));
  }
  return body;
}
