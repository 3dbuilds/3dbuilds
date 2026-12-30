// A hand closes round a bar (engine/src/grip.js), however it lies in the frame of its bone.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { barIn, bend, readHand } from '../../engine/src/grip.js';
const R = 0.0165;
// a plain hand: a palm, four fingers side by side curling a little towards the palm, a thumb in front of it. turn: how it is turned round the axis of its bone
const hand = (left, turn) => {
  const s = left ? 1 : -1; const out = []; const put = (part, u, v, t) => { const x0 = u; const z0 = t * s; out.push({ part, p: [x0 * Math.cos(turn) - z0 * Math.sin(turn), v, x0 * Math.sin(turn) + z0 * Math.cos(turn)] }); }; const ring = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
  for (let v = 0; v <= 0.07; v += 0.01) for (const t of [-0.034, -0.017, 0, 0.017, 0.034]) for (const u of [-0.012, 0.012]) put('palm', u, v, t);
  for (const t of [-0.03, -0.01, 0.01, 0.03]) for (let v = 0.074; v <= 0.1341; v += 0.006) for (const a of ring) put('finger', 3 * (v - 0.074) ** 2 * 3 + Math.cos(a) * 0.008, v, t + Math.sin(a) * 0.008);
  for (let k = 0; k <= 1; k += 0.1) for (const a of ring) put('thumb', 0.024 + 0.05 * k, 0.045 + 0.03 * k + Math.cos(a) * 0.008, 0.02 + Math.sin(a) * 0.008); return out;
};
for (const [name, left] of [['left', true], ['right', false]]) test(`the ${name} hand closes round the bar, whichever way its bone is turned`, () => {
  for (const turn of [0, 0.7, -1.2, 2.6]) {
    const points = hand(left, turn); const h = readHand(points.map((q) => q.p), left); assert.ok(h, `read at ${turn}`); const [bu, bv] = barIn(h, R); const flat = (p) => [p[0] * h.ux + p[2] * h.uz, p[1]];
    const closed = points.map((q) => ({ ...q, to: bend(h, R, q.p, [1, 0, 0]) })); const from = (q) => { const [u, v] = flat(q.to[0]); return Math.hypot(u - bu, v - bv); };
    for (const q of closed) { assert.ok(q.to[0].every(Number.isFinite)); assert.ok(Math.abs(Math.hypot(...q.to[1]) - 1) < 1e-6, 'the normal keeps its length'); if (q.part === 'finger') assert.ok(from(q) > R * 0.8 && from(q) < R + 0.04, `a finger lies on the bar: ${from(q)}`); if (q.part === 'palm' && q.p[1] < h.v0) assert.deepEqual(q.to[0].map((n) => +n.toFixed(6)), q.p.map((n) => +n.toFixed(6)), 'the palm stays'); }
    const tips = closed.filter((q) => q.part === 'finger' && q.p[1] > 0.13); assert.ok(tips.every((q) => flat(q.to[0])[0] > bu), 'the finger tips come round to the far side of the bar'); assert.ok(closed.filter((q) => q.part === 'thumb').every((q) => from(q) > R * 0.7), 'the thumb goes round it, not through it');
  }
});
test('what is no hand is left alone', () => { assert.equal(readHand([], true), null); const ball = Array.from({ length: 200 }, (_, i) => [Math.sin(i) * 0.05, 0.07 + Math.cos(i * 1.7) * 0.05, Math.cos(i) * 0.05]); assert.doesNotThrow(() => readHand(ball, true)); const h = hand(true, 0).filter((q) => q.part !== 'thumb').map((q) => q.p); assert.equal(readHand(h, true), null, 'no thumb'); });
