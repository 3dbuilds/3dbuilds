// What a computer can take is only known once the picture has started: a browser may offer WebGPU and still have no graphics card for it.
// three.js then draws with WebGL 2, which is slower, and the highest quality would be too much for it.

/** Starts three's renderer. → { gpu: it really draws with WebGPU, failed: the error when nothing could be started at all } */
export async function begin(renderer) {
  try { await renderer.init(); } catch (failed) { return { gpu: false, failed }; }
  return { gpu: Boolean(renderer.backend?.isWebGPUBackend), failed: null };
}

/** The quality a visitor starts with. asked: from the address (?tier=), it always wins. low: asked for with ?low. small: a phone, not a tablet. weak: little memory or few cores. */
export function tierFor({ asked = null, low = false, touch = false, small = false, weak = false, gpu }) {
  if (asked) return asked;
  if (low || (touch && (small || weak || !gpu))) return 'low';
  return touch || weak || !gpu ? 'mid' : 'high';
}
