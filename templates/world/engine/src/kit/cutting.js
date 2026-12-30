// Where a slope is cut away for a road. No imports: the land is shaped with it (in Node) and the bank built with it (cut.js).
const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How much of the bank stands at a metre of the road, 0 to 1. all: [from, to]; open: stretches where the slope runs down to the road as it was. The land has to be cut with the same numbers */
export const cutOf = ([from, to], open = []) => (m) => Math.min(ease(from, from + 22, m), 1 - ease(to - 26, to, m), ...open.map(([a, b]) => Math.max(1 - ease(a - 7, a + 3, m), ease(b - 3, b + 7, m))));

/** Metres from the edge of the road to the foot of the bank, and to where the land behind it begins */
export const FOOT = 2.3; export const BACK = 6.3;
/** scenery.banks of change.json → one function a side: at(m, side) → { on: 0 … 1, high: metres it is cut into the slope }; side: 1 right, -1 left */
export function banksOf(list = []) { const all = list.map((b) => ({ side: b.side === 'left' ? -1 : 1, high: b.high ?? 2.5, cut: cutOf([b.from, b.to], b.open) })); return (m, side) => { let best = { on: 0, high: 0 }; for (const b of all) if (b.side === side) { const on = b.cut(m); if (on > best.on) best = { on, high: b.high }; } return best; }; }
/** How the land rises behind a bank, for the tool that cuts it. near(x, z, reach) → { d, side, run, past, … } of the road, y: its height there; land: the height without the bank. Where the slope lies lower than the road it is lifted to it first */
export function behindBank(at, { d, side, run, past }, y, land, half) {
  if (past) return land; const { on, high } = at(run, side); if (!on) return land; const up = ease(half + BACK - 2.5, half + BACK - 0.2, d);
  return land + on * up * (high * (1 - ease(20, 72, d)) + Math.max(0, y - land) * (1 - ease(20, 60, d)));
}
