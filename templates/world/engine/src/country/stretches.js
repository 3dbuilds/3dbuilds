// What the land is covered with, by height: rock at the top, a meadow, the forest. Written in change.json as level.stretches: [{ name, above, cover }], above: metres above
// the sea from which it begins; the lowest one goes down to the bottom. Left out, it is forest all over, in the plain colours of the country. No imports: the cutter (tools/long) asks here too, so that trees and ground agree.
// deep: hardly any bare rock looks out. trees, grass: do they grow there
export const COVERS = {
  snow: { color: '#E4EAF0', rough: 0.6, deep: true }, rock: { color: '#8A8578' }, scree: { color: '#A29A8B' }, sand: { color: '#C2A878' },
  meadow: { color: '#7F7B47', grass: true }, forest: { color: '#5C5638', grass: true, trees: true },
};
const upwards = (stretches) => [...(stretches?.length ? stretches : [{ above: -1e5, cover: 'forest' }])].sort((a, b) => a.above - b.above);
export const stretchAt = (stretches, y) => { const up = upwards(stretches); return up.findLast((s) => y >= s.above) ?? up[0]; };
/** The bands for createMaterials(). The country is a meadow anyway, so that needs none at the bottom */
export const bandsOf = (stretches) => (!stretches?.length ? [] : upwards(stretches)).map(({ above, cover }, i) => { const { color, rough, deep, grass } = COVERS[cover]; return { above: i ? above : -1e5, color, rough, deep, ...(grass && { grass }), cover }; }).filter((b, i) => i || b.cover !== 'meadow').map(({ cover, ...band }) => band);
/** Does it grow at this height? Thinner towards the upper edge of a stretch, over `edge` metres */
export const grows = (stretches, what, y, random, edge) => [y, y + random() ** 2 * edge].every((v) => COVERS[stretchAt(stretches, v).cover][what]);
