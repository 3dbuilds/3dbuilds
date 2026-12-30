// Fewer triangles for the people on phones. The figures come with 13 000 to 34 000 triangles each and are drawn again in every mirror; from
// mid and low the ones that carry the least shape are taken out while loading (meshoptimizer, MIT, a part of three.js; about 10 ms a figure).
// The points stay as they are, only the list of triangles gets shorter, so clothes, skin and whatever changes single points work as before
// (but for the visitors' scalp, which is drawn in under hair and hat: scalp.js).
// Anything with bones is a figure; other models have their own *.lod.glb files.
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { tuckScalp, facePoints, seeThrough } from './scalp.js';

const SHARE = { mid: 0.5, low: 0.28 };            // how much of the triangles stays
const ERROR = { mid: 0.006, low: 0.014 };         // but never further off than this share of the part's size
const TUCK = { mid: 0.012, low: 0.02 };           // the visitors' scalp goes this far in under hair and hat, in metres (scalp.js)
const SMALL = 240;                                // buckles and buttons are left alone

const read = (a, n) => { const out = new Float32Array(a.count * n); for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = a.getComponent(i, c); return out; };

// visitor: one of the shared visitors on the trails (isVisitor in scalp.js), who get their hair and faces looked after
export async function lighten(root, tier, visitor = false) {
  if (!SHARE[tier]) return root;
  const parts = []; const visitors = new Map(); root.traverse((o) => { if (visitor && o.isSkinnedMesh) visitors.set(o.geometry, o.material?.map?.image); if (o.isSkinnedMesh && o.geometry.index && o.geometry.index.count >= SMALL * 3 && !parts.includes(o.geometry)) parts.push(o.geometry); });
  if (!parts.length) return root;
  await MeshoptSimplifier.ready;
  for (const g of parts) {
    const { position, normal, uv } = g.attributes; const pos = read(position, 3); const n = position.count; const rest = new Float32Array(n * 5);
    const nn = normal && read(normal, 3); const uu = uv && read(uv, 2); for (let i = 0; i < n; i++) { if (nn) rest.set(nn.subarray(i * 3, i * 3 + 3), i * 5); if (uu) rest.set(uu.subarray(i * 2, i * 2 + 2), i * 5 + 3); }
    const index = Uint32Array.from(g.index.array);
    if (visitors.has(g) && uu && tuckScalp(pos, uu, index, TUCK[tier], seeThrough(visitors.get(g)))) { for (let i = 0; i < n; i++) position.setXYZ(i, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); position.needsUpdate = true; }
    const face = tier === 'low' && visitors.has(g) && uu ? facePoints(pos, uu, index) : null;      // 800 to 1 100 triangles, kept whole on top of the share
    const want = (Math.max(SMALL, Math.round((index.length / 3) * SHARE[tier])) + (face ? Math.round(face.faces * (1 - SHARE[tier])) : 0)) * 3;
    const [less] = MeshoptSimplifier.simplifyWithAttributes(index, pos, 3, rest, 5, [0.4, 0.4, 0.4, 0.6, 0.6], face && face.keep, want, ERROR[tier]);
    if (less.length && less.length < index.length) { const Kind = n > 65535 ? Uint32Array : Uint16Array; g.setIndex([...Kind.from(less)]); }
  }
  return root;
}
