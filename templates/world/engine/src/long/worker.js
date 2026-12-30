// The ground of a long way is worked out here, beside the page, so that no frame waits for it.
import { createGround } from './ground.js';

let ground = null;
self.onmessage = ({ data: { id, what, k, buffer, road } }) => {
  try {
    if (what === 'road') { ground = createGround(road); self.postMessage({ id, out: null }); return; }
    const out = what === 'far' ? ground.far(buffer) : ground.block(k, buffer); self.postMessage({ id, out }, Object.values(out).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer));
  } catch (e) { self.postMessage({ id, error: String(e.message || e) }); }
};
