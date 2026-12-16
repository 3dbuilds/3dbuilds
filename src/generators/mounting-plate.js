// Two-hole mounting plate. All sizes in millimetres.
// `validate` is pure and has no CAD dependency; `build` takes the replicad module.

export const id = 'mounting-plate';

export const params = {
  length: { default: 80, min: 1, label: 'Length' },
  width: { default: 30, min: 1, label: 'Width' },
  thickness: { default: 4, min: 0.4, label: 'Thickness' },
  radius: { default: 3, min: 0, label: 'Corner radius' },
  hole: { default: 5, min: 0.5, label: 'Hole diameter' },
  spacing: { default: 60, min: 1, label: 'Hole spacing' },
};

export const MIN_WALL = 1.5;

/** Returns { errors, warnings }. Errors block the build. */
export function validate(p) {
  const errors = [];
  const warnings = [];
  for (const k of ['length', 'width', 'thickness', 'hole', 'spacing']) {
    if (!(p[k] > 0)) errors.push(`${k} must be > 0`);
  }
  if (!(p.radius >= 0)) errors.push('radius must be >= 0');
  if (errors.length) return { errors, warnings };
  if (p.radius * 2 >= Math.min(p.length, p.width)) errors.push('corner radius too large for plate');
  if (p.hole >= p.spacing) errors.push('holes overlap: diameter >= spacing');
  const edgeX = (p.length - p.spacing) / 2 - p.hole / 2;
  const edgeY = p.width / 2 - p.hole / 2;
  if (edgeX <= 0 || edgeY <= 0) errors.push('hole breaks through plate edge');
  else if (Math.min(edgeX, edgeY) < MIN_WALL) {
    warnings.push(`edge wall ${Math.min(edgeX, edgeY).toFixed(2)} mm < ${MIN_WALL} mm`);
  }
  return { errors, warnings };
}

/** Analytic volume, used by tests to check the kernel result. */
export function expectedVolume(p) {
  const r = p.radius || 0;
  const area = p.length * p.width - (4 - Math.PI) * r * r - 2 * Math.PI * (p.hole / 2) ** 2;
  return area * p.thickness;
}

export function build(r, p) {
  let s = r.drawRoundedRectangle(p.length, p.width, p.radius || undefined)
    .sketchOnPlane('XY')
    .extrude(p.thickness);
  for (const x of [-p.spacing / 2, p.spacing / 2]) {
    const h = r.drawCircle(p.hole / 2).translate([x, 0]).sketchOnPlane('XY').extrude(p.thickness);
    s = s.cut(h);
  }
  return s;
}
