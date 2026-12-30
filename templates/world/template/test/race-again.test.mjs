// A second race in the same room begins at the start, not where the first one ended.
import assert from 'node:assert/strict'; import { test } from 'node:test'; import { putAt, rollOut } from '../../engine/src/race/put.js';
const made = (own = true) => {
  const spot = { x: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } }; const player = { position: spot, heading: 0, camYaw: 0, ride: null }; const at = { x: 0, z: 0 };
  // like ride.js and own-ride.js: getting off puts the player beside the vehicle, getting on brings the vehicle to the player
  const rides = { seat(o, yaw) { if (player.ride) { spot.set(at.x, 0, at.z); player.ride = null; } if (!o) return; at.x = spot.x; at.z = spot.z; player.heading = yaw; player.ride = own ? { own: { put(x, z) { at.x = x; at.z = z; } } } : {}; } };
  return { player, rides, at, heightmap: { settle: () => 7 }, id: 'sledge' };
};
for (const own of [true, false]) test(`put at the start again after a race, ${own ? 'on a ride of the game\'s own' : 'on one of the engine\'s'}`, () => {
  const g = made(own); putAt(g, [10, 20, 1]); assert.deepEqual([g.at.x, g.at.z, g.player.heading], [10, 20, 1]); g.at.x = 500; g.at.z = 900; g.player.position.set(500, 0, 900); putAt(g, [12, 21, 1.1]);
  assert.deepEqual([g.at.x, g.at.z, g.player.position.x, g.player.position.z, g.player.heading], [12, 21, 12, 21, 1.1]); assert.ok(g.player.ride);
});
test('over the line he comes to a stand by himself, forwards or backwards, and is never pushed the other way', () => {
  for (const v of [16.7, -3]) { const S = { v }; let way = 0; let t = 0; for (; t < 10 && S.v; t += 1 / 60) { rollOut(S, 1 / 60); way += S.v / 60; assert.ok(S.v * v >= 0); } assert.equal(S.v === 0, true); assert.ok(t < 3.2 && Math.abs(way) < 24, `${way} m`); }
  rollOut(undefined, 0.1); const still = { v: 0 }; rollOut(still, 0.1); assert.equal(still.v, 0); const odd = { v: NaN }; rollOut(odd, 0.1);
});
