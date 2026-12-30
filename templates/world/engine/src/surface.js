// The ground you see, as heights. The heightmap is a coarse grid (0.5 m) made for walking: on rounded rock it lies up to
// 20 cm above or below the drawn surface, enough for boots, a crouch or a seat to hang in the air. This looks the height
// up on the drawn triangles themselves, whichever model (full or .lod) is loaded.
import { Vector3 } from 'three/webgpu';

const CELL = 1;                  // metres: triangles are listed by the square they touch
const NEAR = 0.45;               // the drawn ground is looked for this far above and below the heightmap's height

// meshes: the drawn ground (static). Only what lies under walkable ground is kept.
export function createSurface(meshes, hm) {
  const nx = Math.ceil((hm.nx - 1) * hm.cell / CELL); const nz = Math.ceil((hm.ny - 1) * hm.cell / CELL);
  const x0 = hm.originX; const z0 = hm.originZ - (hm.ny - 1) * hm.cell;
  // squares with walkable ground in them or right beside them
  const open = new Uint8Array(nx * nz);
  for (let j = 0; j < hm.ny; j++) for (let i = 0; i < hm.nx; i++) {
    if (hm.walk[j * hm.nx + i] !== 1) continue;
    const cx = Math.floor(i * hm.cell / CELL); const cz = Math.floor((hm.originZ - j * hm.cell - z0) / CELL);
    for (let b = Math.max(0, cz - 1); b <= Math.min(nz - 1, cz + 1); b++) for (let a = Math.max(0, cx - 1); a <= Math.min(nx - 1, cx + 1); a++) open[b * nx + a] = 1;
  }
  const v = new Vector3(); let tri = new Float32Array(9 * 65536); let n = 0;
  const count = new Uint32Array(nx * nz + 1);
  const squares = (t, fn) => {
    const c = (a) => Math.floor((Math.min(tri[t + a], tri[t + a + 3], tri[t + a + 6]) - (a ? z0 : x0)) / CELL);
    const d = (a) => Math.floor((Math.max(tri[t + a], tri[t + a + 3], tri[t + a + 6]) - (a ? z0 : x0)) / CELL);
    const a0 = Math.max(0, c(0)); const a1 = Math.min(nx - 1, d(0)); const b0 = Math.max(0, c(2)); const b1 = Math.min(nz - 1, d(2));
    let hit = false;
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) if (open[b * nx + a]) { hit = true; if (fn) fn(b * nx + a); }
    return hit;
  };
  for (const mesh of meshes) {
    mesh.updateWorldMatrix(true, false);
    const p = mesh.geometry.attributes.position; const ix = mesh.geometry.index;
    const w = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); w[i * 3] = v.x; w[i * 3 + 1] = v.y; w[i * 3 + 2] = v.z; }
    for (let i = 0, m = ix ? ix.count : p.count; i < m; i += 3) {
      const a = (ix ? ix.getX(i) : i) * 3; const b = (ix ? ix.getX(i + 1) : i + 1) * 3; const c = (ix ? ix.getX(i + 2) : i + 2) * 3;
      // facing up (seen from above counter-clockwise), so undersides and walls do not count
      const up = (w[b + 2] - w[a + 2]) * (w[c] - w[a]) - (w[b] - w[a]) * (w[c + 2] - w[a + 2]);
      if (up <= 1e-7) continue;
      const t = n * 9;
      if (t + 9 > tri.length) { const more = new Float32Array(tri.length * 2); more.set(tri); tri = more; }
      tri[t] = w[a]; tri[t + 1] = w[a + 1]; tri[t + 2] = w[a + 2]; tri[t + 3] = w[b]; tri[t + 4] = w[b + 1]; tri[t + 5] = w[b + 2]; tri[t + 6] = w[c]; tri[t + 7] = w[c + 1]; tri[t + 8] = w[c + 2];
      if (squares(t, (k) => { count[k + 1]++; })) n++;
    }
  }
  tri = tri.slice(0, n * 9);
  for (let k = 0; k < nx * nz; k++) count[k + 1] += count[k];
  const list = new Uint32Array(count[nx * nz]); const fill = count.slice();
  for (let i = 0; i < n; i++) squares(i * 9, (k) => { list[fill[k]++] = i * 9; });

  return {
    triangles: n, bytes: tri.byteLength + list.byteLength + count.byteLength,
    // the drawn height at x, z that is nearest to h; h itself where nothing is drawn close to it
    at(x, z, h) {
      const a = Math.floor((x - x0) / CELL); const b = Math.floor((z - z0) / CELL);
      if (a < 0 || b < 0 || a >= nx || b >= nz) return h;
      let best = h; let off = NEAR;
      for (let k = count[b * nx + a], e = count[b * nx + a + 1]; k < e; k++) {
        const t = list[k];
        const bx = tri[t + 3] - tri[t]; const bz = tri[t + 5] - tri[t + 2]; const cx = tri[t + 6] - tri[t]; const cz = tri[t + 8] - tri[t + 2];
        const px = x - tri[t]; const pz = z - tri[t + 2];
        const d = bx * cz - bz * cx;
        const u = (px * cz - pz * cx) / d; const w = (bx * pz - bz * px) / d;
        if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
        const y = tri[t + 1] + u * (tri[t + 4] - tri[t + 1]) + w * (tri[t + 7] - tri[t + 1]);
        if (Math.abs(y - h) < off) { off = Math.abs(y - h); best = y; }
      }
      return best;
    },
  };
}
