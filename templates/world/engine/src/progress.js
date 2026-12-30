// How far the loading bar is: by what has really arrived. World files come in very different sizes, so a count of them alone stood still for a minute
// on a slow line. The browser tells of every finished file; what a landmark weighs until it opens is measured on the dev server over a slow line
// (t3dProgress.mb once it opens; on a fast line what loads behind the picture gets counted too) and kept here. Rather too little than too much.
const MB = {};              // key: [high, mid, low], files of the world only, not the program
const NONE = [5, 4, 3];
export const weightOf = (key, tier) => (MB[key] || NONE)[{ high: 0, mid: 1 }[tier] ?? 2];
// files of the world: not the program itself, nor what the site's own pages load
export const isWorld = (url) => /\/(places|people|sky|marks)\//.test(url) && !/\.(m?js|css|json|html|mp3|m4a|ogg)(\?|$)|\/src\/|\/@|node_modules/.test(url);
// share of the bar for `mb` arrived out of about `all`: straight up to nine tenths, then ever slower, so a wrong weight never stops it or runs it over
export function share(mb, all) { const x = Math.max(0, mb) / all; return x < 0.9 ? x : 0.9 + 0.09 * (1 - Math.exp(-(x - 0.9) * 6)); }

/** Calls `show(f)` with f from 0 to 1, never less than before. `tick(f)` is the world's own count of its steps; its 1 means all is there. */
export function createProgress(key, tier, show) {
  const all = weightOf(key, tier); let mb = 0; let steps = 0; let was = 0; let watch = null;
  const tell = () => { const f = steps >= 0.99 ? 1 : Math.min(0.98, Math.max(steps, share(mb, all))); if (f > was || !was) { was = Math.max(was, f); show(was); } };
  try {
    watch = new PerformanceObserver((list) => { for (const e of list.getEntries()) if (isWorld(e.name)) mb += (e.encodedBodySize || 0) / 1e6; tell(); });
    watch.observe({ type: 'resource', buffered: true });
  } catch { /* an old browser: the steps alone */ }
  return { tick(f) { steps = f; tell(); if (f >= 0.99) watch?.disconnect(); }, get mb() { return mb; } };
}
