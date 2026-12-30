// The numbers of a room seen from one fixed spot (room.js), apart from three.js and the page so that they can be tested.
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// the way from the eye to what it looks at, as a turn about the vertical and a tilt (radians; yaw 0 looks along -z, tilt up is positive)
export const gaze = (eye, aim) => { const x = aim[0] - eye[0]; const y = aim[1] - eye[1]; const z = aim[2] - eye[2]; return { yaw: Math.atan2(-x, -z), tilt: Math.atan2(y, Math.hypot(x, z)) }; };
// the shortest turn from a to b
export const turnTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// the opening angle: `fov` upright, but at least `wide` across, or a phone held upright would see a strip of the room
export const opening = (fov, wide, aspect) => {
  const R = Math.PI / 180; if (!wide) return fov;
  return clamp(Math.max(fov, 2 * Math.atan(Math.tan(wide * R / 2) / aspect) / R), 1, 100);
};
// did a finger or the mouse press on the thing? A drag to look around is none; the thing answers from 44 px around it
export const tapped = ({ down, up, ms, spot, reach = 44 }) => Boolean(down && spot) && ms < 500 && Math.hypot(up[0] - down[0], up[1] - down[1]) < 10 && Math.hypot(up[0] - spot[0], up[1] - spot[1]) < reach;
