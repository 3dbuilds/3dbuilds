// Where one may go, one number for each point of the ground: 0 nobody, 1 everybody, more than 1 only a ride that manages the slope there (`steep` of the vehicle, own-ride.js).
// mark(slope): the number for ground that rises `slope` metres in one; goes(number, steep): may one go there with something that manages `steep`?
export const mark = (slope) => Math.min(255, 1 + Math.max(1, Math.ceil(slope * 20 - 1e-6)));
export const goes = (w, steep = 0) => w === 1 || (w > 1 && (w - 1) / 20 <= steep + 1e-6);
