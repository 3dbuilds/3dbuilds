// What stands beside a stretch of road goes with it (engine/src/kit/scans.js, letGo): however often one drives up and down, the graphics card holds no more shapes than the first time.
import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { test } from 'node:test';
import { cutBank, fallenStones } from '../../engine/src/kit/cut.js'; import { tufts } from '../../engine/src/kit/grass.js'; import { letGo, readShapes } from '../../engine/src/kit/scans.js'; import { stones } from '../../engine/src/kit/stones.js'; import { seeded } from '../../engine/src/materials.js';
const file = readFileSync(new URL('../../engine/public/kit/rocks.bin', import.meta.url)); const shape = readShapes(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)); const library = JSON.parse(readFileSync(new URL('../../engine/src/kit/library.json', import.meta.url), 'utf8'));
const scan = (role) => library.materials.find((m) => m.kind === 'rock' && m.serves.includes(role)); const kinds = Object.fromEntries(['wall', 'cliff', 'slab', 'block', 'round', 'flat'].map((r) => [r, scan(r).id])); kinds.rubble = Array.from({ length: scan('rubble').pieces }, (_, i) => `${scan('rubble').id}${i}`);

// counts as the renderer does: a shape comes when it is first drawn and goes when it says "dispose"
const card = () => { const held = new Set(); return { held, draw(objects) { for (const o of objects) o.traverse((m) => { const g = m.geometry; if (!m.isMesh || held.has(g)) return; held.add(g); const gone = () => { held.delete(g); g.removeEventListener('dispose', gone); }; g.addEventListener('dispose', gone); }); } }; };

/** All kinds of things the scenery puts beside a hundred metres of road */
function stretch(k, tier) {
  const rnd = seeded(k + 3); const high = (x, z) => 0.2 * Math.abs(z); const scans = { shape }; const at = (m, o) => [m, 0, o]; const [from, to] = [k * 100, k * 100 + 100]; const out = [];
  const g = tufts({ mat: null, tier, high, rnd }); g.stretch({ at: [from + 50, 0, 0], kind: k, areas: [{ tries: 400, pick: () => [from + rnd() * 100, 5 + rnd() * 30, 0.3] }] }); out.push(...g.all);
  const st = stones({ scans, mat: null, tier, high, rnd, kinds }); st.group({ x: from + 40, z: 20, big: 1, count: 4, head: kinds.round, where: 0, shadow: true }); st.band({ x: from + 60, z: 40, long: 25, tall: 2, count: 5, key: k, where: 0, shadow: true, free: null }); out.push(...st.finish().children);
  const o = { from, to, at, half: 3, toe: 2.3, cut: () => 1, material: null, tier }; out.push(cutBank({ ...o, high }), fallenStones({ ...o, shape: shape(kinds.rubble[0], 1), rnd, many: 60 })); return out;
}
const grassOf = (objects) => { let n = 0; for (const o of objects) o.traverse((m) => { if (m.name === 'tufts') { assert.ok(m.geometry.attributes.position.count > 0); n += m.count; } }); return n; };

for (const tier of ['high', 'mid', 'low']) test(`up and down the road five times, ${tier}: no more shapes than after the first, and the grass is there each time`, () => {
  const { held, draw } = card(); const after = []; const most = []; const grass = [];
  for (let trip = 0; trip < 5; trip++) {
    let top = 0; let blades = 0; let before = null; for (let k = 0; k < 5; k++) { const now = stretch(k, tier); draw(now); blades += grassOf(now); top = Math.max(top, held.size); if (before) letGo(before); before = now; }
    letGo(before); after.push(held.size); most.push(top); grass.push(blades);
  }
  assert.ok(grass[0] > 100, `${grass}`); assert.equal(new Set(grass).size, 1, `grass: ${grass}`); assert.equal(new Set(after).size, 1, `shapes left after each trip: ${after}`); assert.equal(new Set(most).size, 1, `most at a time: ${most}`);
  assert.ok([...held].every((g) => g.userData.shared), 'only the scans stay, which all stretches use');
});
test('the scans themselves stay when a stretch goes: the next one uses them too', () => { let gone = 0; const g = shape(kinds.rubble[0], 1); const count = () => { gone++; }; g.addEventListener('dispose', count); letGo(stretch(0, 'high')); g.removeEventListener('dispose', count); assert.equal(gone, 0); });
