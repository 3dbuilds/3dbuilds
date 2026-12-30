// Through a rider's eyes: how far the look goes up or down with the slope, in radians. slope: that of the ground under the ride, below 0 is downhill.
// On gentle ground it follows, so that the handlebar stays in the picture. Where it is steep a person does not go on staring at the ground before the wheel but looks
// up and ahead: from 8 degrees downhill on it follows less and less. share: a number of the game's own instead, 0 the look stays level, 1 it follows all the way.
const GENTLE = 0.14;
export function lookAlong(slope, share) {
  if (Number.isFinite(share)) return slope * share; if (slope > -GENTLE) return slope * 0.85; return -(GENTLE * 0.85 + (-slope - GENTLE) * 0.2);
}

// Where only arms and legs are drawn, the look has an end downwards and to the sides. LOWEST: how far down in all, radians, looking straight ahead; with the head turned the end lies
// up to HIGHER earlier. WIDEST: how far round, to either side.
export const LOWEST = 0.96; export const WIDEST = 1.3; const HIGHER = 0.35; const SOFT = 0.22;
/** One step of the look towards its end: was, the last picture; now, what the hand has made of it since. Away from the end it is free; over the last SOFT it goes ever slower and never past it.
 *  Already past it, as when one comes from the view from behind: it is brought back gently */
export function rest(was, now, end, dt) {
  if (was > end) return end + (Math.min(was, now) - end) * Math.exp(-dt * 10); if (now <= was || now <= end - SOFT) return now;
  const from = Math.max(was, end - SOFT); return end - (end - from) * Math.exp((from - now) / SOFT);
}
export const downTo = (was, now, end, turned, dt) => { const k = Math.min(1, Math.max(0, (Math.abs(turned) - 0.2) / 0.7)); return rest(was, now, end - HIGHER * k * k * (3 - 2 * k), dt); };
export const aroundTo = (was, now, end, dt) => { const side = now < 0 ? -1 : 1; return side * rest(Math.max(0, was * side), now * side, end, dt); };
