// Safari's engine makes the chip's programs one after the other and lets the whole page wait for each, about 0.4 s. In a worker with its own graphics device the page does not wait, several workers
// go on side by side, and once a worker has made a program the page gets the same one in a few milliseconds. So there every program is first made by a helper (maker.js), then asked for here.
//   const notes = remember(device)               right after the device is there: a helper has to be told in words what the page only holds as objects
//   const crew = helpers(device, notes); await crew.up() → true when at least one can work; crew.stop()
//   notes.forget()
export function remember(device) {
  const words = new WeakMap(); const names = ['createShaderModule', 'createBindGroupLayout', 'createPipelineLayout']; if (!names.every((k) => typeof device?.[k] === 'function')) return null;
  const tell = { createShaderModule: (d) => d.code, createBindGroupLayout: (d) => structuredClone([...d.entries]), createPipelineLayout: (d) => d.bindGroupLayouts.map((l) => words.get(l)) };
  for (const k of names) { const usual = device[k]; device[k] = function (d) { let w; try { w = tell[k](d); } catch { /* it is made without a helper then */ } const o = usual.call(this, d); if (w !== undefined) words.set(o, w); return o; }; }
  return { of: (o) => words.get(o), forget() { for (const k of names) delete device[k]; } };
}
/** What a helper needs to make this program; null: something in it is not known in words */
export function inWords(d, notes) {
  const { layout, vertex, fragment, ...rest } = d; const l = notes.of(layout); const stage = (s) => { const { module, ...more } = s; const code = notes.of(module); return code === undefined ? null : { ...more, code }; };
  const v = stage(vertex); const f = fragment ? stage(fragment) : undefined; if (!Array.isArray(l) || l.some((e) => !e) || !v || f === null) return null;
  for (const k of Object.keys(rest)) if (rest[k] === null || rest[k] === undefined) delete rest[k];
  try { return structuredClone({ layout: l, vertex: v, fragment: f, rest }); } catch { return null; }
}
/** How many helpers: on a computer two processors stay free, and more than six gain little. Each has a graphics device of its own, which takes memory: never more than two on a phone or a tablet, whatever it says of itself */
export const crewFor = ({ touch = false, cores = 4 } = {}) => (touch ? 2 : Math.min(6, Math.max(2, (cores || 4) - 2)));
/** count: how many at most. most: ms without an answer after which a helper is given up. Whatever a helper cannot do the page does itself, one program at a time, as without helpers */
export function helpers(device, notes, { count = 4, start = () => new Worker(new URL('./maker.js', import.meta.url), { type: 'module' }), most = 20000 } = {}) {
  const crew = []; const jobs = []; let next = 1; const usual = device.createRenderPipelineAsync; let on = false; let line = Promise.resolve(); const alive = () => on && crew.some((h) => !h.gone);
  const leave = (h) => { if (h.left) return; h.left = true; h.gone = true; for (const f of [...h.open.values()]) f(false); try { h.w.postMessage({ bye: true }); } catch { /* it is gone already */ } setTimeout(() => h.w.terminate(), 300); };
  const ask = (h, message, ms) => new Promise((done) => { const id = next++; const t = setTimeout(() => { h.open.delete(id); done(false); leave(h); }, ms); h.open.set(id, (ok) => { clearTimeout(t); h.open.delete(id); done(ok); }); h.w.postMessage({ id, ...message }); });
  const turn = () => { for (const h of crew) { if (h.busy || h.gone || !jobs.length) continue; const j = jobs.shift(); h.busy = true; ask(h, { job: j.job }, most).then((ok) => { h.busy = false; j.done(ok); turn(); }); } if (!alive()) while (jobs.length) jobs.shift().done(false); };
  const mine = function (d) {
    const kept = { ...d, multisample: { ...d.multisample } };      // three uses its description again for the next one
    const job = alive() ? inWords(d, notes) : null; const helped = job ? new Promise((done) => { jobs.push({ job, done }); turn(); }) : Promise.resolve(false);
    return helped.then((ok) => { if (ok) return usual.call(this, kept); const own = line.then(() => usual.call(this, kept)); line = own.catch(() => {}); return own; });
  };
  return {
    get alive() { return alive(); }, get count() { return crew.filter((h) => !h.gone).length; },
    /** Starts them. False: no workers here, or no graphics in them; then nothing is changed */
    async up() {
      try { for (let i = 0; i < count; i++) { const h = { w: start(), open: new Map() }; h.w.onmessage = ({ data }) => { if (data.lost) { leave(h); turn(); } else h.open.get(data.id)?.(data.ok); }; h.w.onerror = (e) => { e.preventDefault?.(); leave(h);      /* the page does it itself: no error of the game's */ turn(); }; crew.push(h); } } catch { /* as many as there are */ }
      const features = [...device.features || []]; await Promise.all(crew.map(async (h) => { if (!await ask(h, { up: { adapter: { featureLevel: 'compatibility' }, features } }, Math.min(most, 5000))) leave(h); }));
      on = true; on = alive(); if (on) device.createRenderPipelineAsync = mine; return on;
    },
    /** Sends them all home; what is still open the page makes itself */
    stop() { on = false; for (const h of crew) leave(h); turn(); if (device.createRenderPipelineAsync === mine) delete device.createRenderPipelineAsync; },
  };
}
