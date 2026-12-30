// Puts a racer on the vehicle at a place. No imports, tested in Node.
/** at: [x, z, yaw]. Off the vehicle first: getting on again leaves the old one, and that would put him back where he stood, which after a race is the finish */
export function putAt({ player, rides, heightmap, id }, [x, z, yaw]) { rides.seat(null); player.position.set(x, heightmap.settle(x, z), z); player.heading = player.camYaw = yaw; rides.seat({ id }, yaw); player.ride?.own?.put?.(x, z, yaw); }
/** S: the vehicle's own state, v in metres a second. 6 m/s²: from 50 km/h it stands after 16 metres */
export function rollOut(S, dt, brake = 6) { if (S && Number.isFinite(S.v) && S.v) S.v = Math.sign(S.v) * Math.max(0, Math.abs(S.v) - brake * dt); }
