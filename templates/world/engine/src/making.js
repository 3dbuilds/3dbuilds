// The graphics chip's programs, made in the background. Asked for in the ordinary way, each is made while the whole page waits: on a first visit a hundred of them, ten seconds and more, the
// loading picture frozen. Here they are asked for all together and the page goes on; what has no program yet is left out of the picture until it has one.
//   const making = inBackground(renderer, scene); …draw…; await making.ready(ms, (share) => …); making.end()
// Only the scene itself and the full-screen steps after it. What is drawn once and kept (the light worked out from a sky picture) is made the ordinary way: left out once, it would stay empty.
// Some browsers (Safari's engine) make the programs one after the other and let whoever hands the graphics chip a new buffer wait for all that were asked for before: together they stop the page
// for half a minute. A small buffer after every program tells which kind of browser this is. There one program is asked for at a time, and nothing else is handed over until it is made:
// Where helpers can work beside the page (helpers.js) they make the programs first, several at once, and all are asked for together again.
//   await making.settle(draw, (share) => …)    draws until nothing is missing; throws `stuck` when nothing at all has moved for a minute
// It leans on three's own inside (renderer._pipelines, r187). Where that is missing, and on WebGL, there is no background: null, and everything goes as before.
// The same goes for a picture all round of the scene itself, taken once (what a lake or a mirror ball shows). One that is taken again for every picture drawn behind the loading picture, while
// scene.userData.making is true, sets scene.userData.draft meanwhile: only then it may be drawn with things left out, and its programs are made in the background too (country/lake.js).
const later = (ro, scene) => (ro.scene === scene && (ro.camera?.parent?.type !== 'CubeCamera' || scene.userData?.draft === true)) || (ro.object?.isQuadMesh === true && !/^PMREM/.test(ro.material?.name || ''));
/** Loses after `ms` during which the page could be seen: another tab in front does not count. → { gone: a promise, stop() } */
export function patience(ms) {
  let left = ms; const every = Math.min(1000, ms / 2); let t = null; const gone = new Promise((r) => { t = setInterval(() => { if (globalThis.document?.visibilityState === 'hidden') return; left -= every; if (left <= 0) { clearInterval(t); r('still'); } }, every); });
  return { gone, stop: () => clearInterval(t) };
}
export const stuck = (message) => Object.assign(new Error(message), { stuck: true });
/** always: one at a time in every browser, for tests (?slowmaking) */
export function inBackground(renderer, scene, always = false, help = null) {
  const lines = renderer._pipelines; if (!renderer.backend?.isWebGPUBackend || typeof lines?.getForRender !== 'function' || typeof lines.updateForRender !== 'function' || typeof lines.isReady !== 'function') return null;
  const usual = lines.updateForRender; const waiting = new Set(); let asked = 0; let done = 0; let ending = false;
  const device = renderer.backend.device; const direct = renderer._renderObjectDirect; const nodes = renderer._nodes; const objects = renderer._objects;
  const able = !!device?.createBuffer && typeof direct === 'function' && typeof nodes?.updateBefore === 'function' && typeof objects?.get === 'function' && typeof lines.get === 'function';
  let slow = able && always; let crew = null; let waited = 0; let filling = false; const left = new Set();
  const stop = () => { if (lines.updateForRender === mine) lines.updateForRender = usual; if (renderer._renderObjectDirect === onebyone) delete renderer._renderObjectDirect; };
  // showing a picture on the page waits for the programs as well, and nobody sees it behind the loading picture: until end() the slow way draws beside the page
  const page = device && renderer.backend.context; let beside = null;
  const aside = (on) => {
    if (typeof page?.getCurrentTexture !== 'function') return; if (!on) { delete page.getCurrentTexture; beside?.destroy(); beside = null; return; }
    page.getCurrentTexture = () => { const { width, height } = page.canvas; if (beside && (beside.width !== width || beside.height !== height)) { beside.destroy(); beside = null; } return beside ||= device.createTexture({ size: [width, height], format: renderer.backend.utils.getPreferredCanvasFormat(), usage: 17 }); };
  };
  const probe = () => { const b = device.createBuffer({ size: 16, usage: 8, mappedAtCreation: true }); const t = performance.now(); b.getMappedRange(); const ms = performance.now() - t; b.unmap(); b.destroy(); return ms; };
  // in place of three's own drawing of one thing, while the slow way is on
  const onebyone = function (object, material, sc, camera, lights, group, clip, pass) {
    const go = () => direct.call(this, object, material, sc, camera, lights, group, clip, pass);
    if (!slow || ending || crew?.alive) { go(); return; }
    const context = this._currentRenderContext; const ro = objects.get(object, material, sc, camera, lights, context, clip, pass);
    if (!later(ro, scene)) { go(); return; }
    const has = lines.get(ro).pipeline !== undefined;      // also one that could not be made: it stays out of the picture and holds nobody up
    if (has && !filling && !waiting.size) { go(); return; }
    nodes.updateBefore(ro);                 // the pictures it needs itself (shadows, a mirror, the steps before): their programs come first
    if (has) return;
    if (waiting.size) { left.add(`${material.uuid}|${context?.id}|${pass}`); return; }
    go();
  };
  const mine = function (ro) {
    if (!later(ro, scene)) { usual.call(this, ro); return; }
    const list = []; this.getForRender(ro, list);
    for (const p of list) { asked++; const one = Promise.resolve(p).catch(() => {}).then(() => { waiting.delete(one); done++; if (ending && !waiting.size) stop(); }); waiting.add(one); }
    if (able && !slow && list.length) { waited = probe() > 50 ? waited + 1 : 0; if (waited > 1) { slow = true; aside(true); } }      // twice running: a hiccup is no proof
  };
  if (slow) aside(true); lines.updateForRender = mine; if (able) renderer._renderObjectDirect = onebyone;
  let share = 0;
  return {
    get asked() { return asked; }, get waiting() { return waiting.size; }, get slow() { return slow; }, get helped() { return !!crew?.alive; },
    /** Everything asked for so far is made, or ms have gone by → true when made */
    async ready(ms, show) {
      const all = [...waiting]; let left = all.length; const n = left; if (!n) return true; let t = null;
      const late = new Promise((r) => { t = setTimeout(r, Math.max(0, ms)); }); for (const p of all) p.then(() => { left--; show?.(1 - left / n); });
      await Promise.race([Promise.all(all), late]); clearTimeout(t); return left === 0;
    },
    /** Draws with `draw` until every program is made and nothing was left out of the last picture. No limit but one: `still` ms without a single program made, or the chip is gone → throws */
    async settle(draw, show, still = 60000) {
      const next = async () => {
        const n = done; const p = patience(still);
        const why = await Promise.race([...waiting, p.gone, ...(device?.lost ? [device.lost.then(() => 'lost')] : [])]); p.stop();
        if (why === 'lost' || (why === 'still' && done === n)) throw stuck(why === 'lost' ? 'graphics device lost' : 'no progress');
        share = Math.max(share, done / Math.max(1, done + waiting.size + left.size)); show?.(share); await new Promise((r) => { setTimeout(r, 0); });
      };
      for (let round = 0; round < 12; round++) {
        while (waiting.size) await next();
        if (!slow) return;
        if (help && !crew) { crew = help(); await crew.up(); }      // with helpers beside the page all are asked for together after all
        filling = true; try { do { left.clear(); draw(); while (waiting.size) await next(); } while (left.size); } finally { filling = false; }
        left.clear(); draw(); if (!left.size && !waiting.size) return;
      }
    },
    /** From now on the ordinary way; if some are still being made, once they are */
    end() { ending = true; aside(false); crew?.stop(); if (!waiting.size) stop(); },
  };
}
