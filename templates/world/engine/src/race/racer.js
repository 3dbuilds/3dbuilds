// What a game tells the race about its own rider, once a frame, and what it gets back about each of the others: the same names and units both ways.
//   x, y, z     metres, in the game's own world, where the ride really is: y rises when it jumps      yaw    radians, 0 looks to -z, growing to the left
//   v           metres a second, below 0 backwards                                   lean   radians, over to the right
//   air         true while it is off the ground                                      act    the name of what it is doing, one of the game's `acts`, '' for nothing special
//   how         how far through the act, 0 to 1                                      run    metres from the beginning of the way (on a short cut in proportion), the same scale as race.start, gates and finish
//   side        which way it does it: -1 left, 1 right, 0 for an act without a direction
//   acts        the game's list, in place.js: race: { acts: ['jump', 'whip'] }. New names go to the end: the number of a name is what is sent
export const FIELDS = ['x', 'y', 'z', 'yaw', 'v', 'lean', 'air', 'act', 'how', 'side', 'run'];
export function toWire(r, t, acts = []) {
  for (const k of ['x', 'y', 'z', 'yaw', 'v', 'run']) if (!Number.isFinite(r?.[k])) throw new Error(`race: the rider's ${k} is ${r?.[k]}, it has to be a number (engine/src/race/racer.js)`);
  const act = r.act ? acts.indexOf(r.act) + 1 : 0; if (r.act && !act) throw new Error(`race: "${r.act}" is not in acts: ${acts.join(', ') || 'the list is empty'}`); return { t, x: r.x, y: r.y, z: r.z, yaw: r.yaw, v: r.v, lean: r.lean || 0, air: Boolean(r.air), act, how: r.how || 0, side: Math.sign(r.side || 0), run: r.run };
}
export const fromWire = (s, acts = []) => ({ ...s, act: s.act ? acts[s.act - 1] ?? '' : '' });
