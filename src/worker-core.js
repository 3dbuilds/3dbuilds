// Message handler for a CAD Web Worker. Kept free of URLs so the host decides
// where replicad and the OpenCascade WASM come from (CDN, npm, self-hosted).
//
//   const handle = createHandler(() => loadReplicadWithOC());
//   self.onmessage = async (ev) => self.postMessage(await handle(ev.data));
//
// Messages: { id, type, payload }
//   init                         -> { initMs }
//   build   { generator, params } -> describe() + { warnings }
//   stl     { tolerance? }        -> { blob }
//   step                          -> { blob }
//   importStep  ArrayBuffer       -> describe()
import { generators } from './generators/index.js';
import { describe } from './describe.js';

export function createHandler(loadReplicad) {
  let ready = null;
  let r = null;
  let current = null;
  const init = () => (ready ??= (async () => {
    const t = performance.now();
    r = await loadReplicad();
    return performance.now() - t;
  })());

  return async function handle({ id, type, payload }) {
    try {
      const initMs = await init();
      const t = performance.now();
      let out;
      if (type === 'init') out = { initMs };
      else if (type === 'build') {
        const gen = generators[payload.generator];
        if (!gen) throw new Error(`unknown generator: ${payload.generator}`);
        const { errors, warnings } = gen.validate(payload.params);
        if (errors.length) throw new Error(errors.join('; '));
        current = gen.build(r, payload.params);
        out = { ...describe(r, current), warnings };
      } else if (type === 'stl') {
        if (!current) throw new Error('nothing to export');
        const tol = payload?.tolerance ?? 0.01;
        out = { blob: current.blobSTL({ tolerance: tol, angularTolerance: 5, binary: true }) };
      } else if (type === 'step') {
        if (!current) throw new Error('nothing to export');
        out = { blob: current.blobSTEP() };
      } else if (type === 'importStep') {
        current = await r.importSTEP(new Blob([payload]));
        out = describe(r, current);
      } else throw new Error(`unknown message type: ${type}`);
      out.ms = performance.now() - t;
      return { id, ok: true, out };
    } catch (e) {
      return { id, ok: false, error: String(e?.message ?? e) };
    }
  };
}
