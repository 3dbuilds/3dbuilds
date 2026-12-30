// How much of what stands beside a road (verge.js draws it). No imports: the rules and the scales read it without a browser.
/** Tries on 100 metres of road where the number in the settings is 1 */
export const VERGE = { high: { grass: 6500, shrubs: 520, stones: 560, gravel: 560 }, mid: { grass: 5600, shrubs: 260, stones: 300, gravel: 240 }, low: { grass: 1500, shrubs: 90, stones: 70, gravel: 40 } };
export const vergeOf = (s) => ({ grass: 0.6, shrubs: 0.4, stones: 0.4, reach: 60, ...s.verge });
/** With a verge the tall grass of the land (scenery.grass) stands thinner, where it was not asked for by number: the verge has its own */
export const thinned = (s) => (s.verge && s.grass?.amount === undefined ? 0.45 : 1);
/** How far off it is still drawn: the more of it stands there, the sooner it ends, so that a full verge weighs little more than a usual one. usual: the number for which `far` was chosen */
export const reachOf = (far, much, usual) => far * Math.min(1, usual / Math.max(much, 1e-3)) ** 0.75;
/** Triangles of it on 100 metres of road, about */
export const weighVerge = (s, tier) => { const t = VERGE[tier] || VERGE.low; const v = s.verge ? vergeOf(s) : { grass: 0, shrubs: 0, stones: 0 }; return t.grass * v.grass * 1.5 + t.shrubs * v.shrubs * 3 + (t.stones * v.stones * 0.6 + t.gravel * (s.road ? s.road.shoulder ?? 0.5 : 0)) * 24; };
