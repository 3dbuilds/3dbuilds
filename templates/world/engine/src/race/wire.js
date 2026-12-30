// What racers in one room tell each other, about ten times a second: 28 bytes each. No imports, so the game, the room server and the tests all use this one file.
//   t: milliseconds of the room's clock, which begins when the room opens (four bytes: a date would not fit)   x, y, z: metres   yaw: radians, 0 looks to -z, growing to the left   v: metres a second, below 0 backwards
//   lean: radians, over to the right   air: is it off the ground   act: what it is doing, a number of the game's own list (0: nothing special, up to 255)
//   how: how far through that it is, 0 to 1   side: which way it does it, -1 left, 1 right, 0 neither   run: metres from the start, along the way
export const SIZE = 28; export const VERSION = 1; export const RATE = 10;      // RATE: how often a second it is sent
export const KIND = { state: 1, others: 2 };      // the first byte of a message in bytes; everything else is JSON text
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const TAU = Math.PI * 2;

function put(d, o, s) {
  if (!(s.t >= 0 && s.t < 4294967296)) throw new Error(`race: ${s.t} is no time of the room's clock`);
  d.setUint32(o, s.t >>> 0); d.setFloat32(o + 4, s.x); d.setFloat32(o + 8, s.y); d.setFloat32(o + 12, s.z);
  d.setInt16(o + 16, Math.round((Math.atan2(Math.sin(s.yaw), Math.cos(s.yaw)) / Math.PI) * 32767)); d.setInt16(o + 18, Math.round(clamp(s.v, -300, 300) * 100)); d.setInt8(o + 20, Math.round((clamp(s.lean || 0, -1.6, 1.6) / 1.6) * 127));
  d.setUint8(o + 21, (s.air ? 1 : 0) | (s.side < 0 ? 2 : s.side > 0 ? 4 : 0)); d.setUint8(o + 22, clamp(Math.round(s.act || 0), 0, 255)); d.setUint8(o + 23, Math.round(clamp(s.how || 0, 0, 1) * 255)); d.setFloat32(o + 24, s.run || 0);
}
const take = (d, o) => ({ t: d.getUint32(o), x: d.getFloat32(o + 4), y: d.getFloat32(o + 8), z: d.getFloat32(o + 12), yaw: (d.getInt16(o + 16) / 32767) * Math.PI, v: d.getInt16(o + 18) / 100, lean: (d.getInt8(o + 20) / 127) * 1.6, air: (d.getUint8(o + 21) & 1) === 1, side: d.getUint8(o + 21) & 2 ? -1 : d.getUint8(o + 21) & 4 ? 1 : 0, act: d.getUint8(o + 22), how: d.getUint8(o + 23) / 255, run: d.getFloat32(o + 24) });
const sound = (s) => [s.x, s.y, s.z, s.run].every((n) => Number.isFinite(n) && Math.abs(n) < 1e6);

/** One racer's own state, to the server */
export function pack(s) { const b = new ArrayBuffer(1 + SIZE); const d = new DataView(b); d.setUint8(0, KIND.state); put(d, 1, s); return b; }
/** The same back, or null for anything that is not one */
export function unpack(buffer) { if (!(buffer instanceof ArrayBuffer) || buffer.byteLength !== 1 + SIZE) return null; const d = new DataView(buffer); if (d.getUint8(0) !== KIND.state) return null; const s = take(d, 1); return sound(s) ? s : null; }
/** Everybody's latest in one message, from the server: list: [[seat, state], …] */
export function packAll(list) { const b = new ArrayBuffer(2 + list.length * (1 + SIZE)); const d = new DataView(b); d.setUint8(0, KIND.others); d.setUint8(1, list.length); list.forEach(([seat, s], i) => { const o = 2 + i * (1 + SIZE); d.setUint8(o, seat); put(d, o + 1, s); }); return b; }
export function unpackAll(buffer) {
  if (!(buffer instanceof ArrayBuffer) || buffer.byteLength < 2) return null; const d = new DataView(buffer); const n = d.getUint8(1); if (d.getUint8(0) !== KIND.others || buffer.byteLength !== 2 + n * (1 + SIZE)) return null;
  const out = []; for (let i = 0; i < n; i++) { const o = 2 + i * (1 + SIZE); const s = take(d, o + 1); if (!sound(s)) return null; out.push([d.getUint8(o), s]); } return out;
}
export const turnTo = (a, b) => { const d = (b - a) % TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };
