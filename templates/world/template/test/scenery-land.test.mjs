// What scenery.banks and scenery.far cut into the land (engine/src/kit/cutting.js, tools/long/far.mjs), and that nothing else changes.
import assert from 'node:assert/strict'; import { execFileSync, spawnSync } from 'node:child_process'; import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { test } from 'node:test'; import { fileURLToPath } from 'node:url'; import { gunzipSync } from 'node:zlib';
import { banksOf } from '../../engine/src/kit/cutting.js'; import { notCut, sceneryFaults, weighBanks } from '../../engine/src/kit/settings.js'; import { prepare } from '../../tools/long/cut_long.mjs'; import { beyondBox, farOf, range, sector } from '../../tools/long/far.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url)); const HALF = 3;
const straight = [[-400, 0], [400, 0]]; const land = (x, z) => 50 + 4 * Math.sin(x / 90) + 0.05 * z; const bank = { from: 200, to: 500, side: 'left', high: 3, open: [[320, 360]] };

test('a bank: the land behind it stands higher, the other side, the gap and the road do not', () => {
  const a = prepare(straight, land, { half: HALF }); const b = prepare(straight, land, { half: HALF, banks: [bank] }); const up = (m, right) => b.high(m - 400, right) - a.high(m - 400, right);      // the road runs east: z is to its right
  assert.ok(up(260, -10) > 2.9, `${up(260, -10)}`); for (const [m, o] of [[260, 10], [340, -10], [150, -10], [560, -10], [260, 0], [260, -4], [260, -80]]) assert.ok(Math.abs(up(m, o)) < 0.02, `${m} ${o}: ${up(m, o)}`);
  assert.deepEqual(b.road.banks, [bank]); assert.equal('banks' in a.road, false); assert.equal(b.onBank(-140, -6), true); assert.equal(b.onBank(-140, 6), false); assert.equal(b.onBank(-140, 0), false); assert.equal(a.onBank(-140, -6), false);
});
test('where the slope falls away beside the road it is lifted to the road first', () => { const falls = (x, z) => 50 + 0.4 * z; const b = prepare(straight, falls, { half: HALF, banks: [bank] }); assert.ok(b.high(-140, -10) > 52, `${b.high(-140, -10)}`); });
test('a bank that cannot be is refused in words', () => {
  assert.throws(() => prepare(straight, land, { half: HALF, banks: [{ ...bank, to: 900 }] }), /the road is 800 metres long/); assert.throws(() => prepare(straight, land, { kind: 'piste', banks: [bank] }), /ski down/);
  const hairpin = [[-300, 0], [100, 0], [130, 20], [100, 40], [-300, 40]]; assert.throws(() => prepare(hairpin, land, { half: HALF, banks: [{ from: 200, to: 300, side: 'right' }] }), /another piece of the road/); assert.doesNotThrow(() => prepare(hairpin, land, { half: HALF, banks: [{ from: 200, to: 300, side: 'left' }] }));
  const said = (s, l) => sceneryFaults({ land: 'alpine', ...s }, l).map((f) => `${f.at} ${f.say}`).join('\n'); assert.equal(said({ banks: [bank], wear: 0.5, clouds: 0.4, far: { high: 900 } }, 800), ''); assert.match(said({ banks: [{ ...bank, to: 240 }] }), /60 metres after/); assert.match(said({ banks: [bank] }, 400), /beyond the end/); assert.match(said({ banks: [{ ...bank, open: [[100, 340]] }] }), /inside this bank/);
  assert.match(said({ banks: [bank, { from: 450, to: 700, side: 'left' }] }), /overlaps/); assert.equal(said({ banks: [bank, { from: 450, to: 700, side: 'right' }] }), ''); assert.match(said({ ground: false, banks: [bank] }), /photographs/); assert.match(said({ ground: false, wear: 0.5 }), /photographs/); assert.equal(said({ ground: false }), '');
});
test('how much of a bank stands, side by side', () => { const at = banksOf([bank]); assert.equal(at(260, -1).on, 1); assert.equal(at(260, -1).high, 3); assert.equal(at(260, 1).on, 0); assert.equal(at(340, -1).on, 0); assert.equal(banksOf()(260, 1).on, 0); assert.ok(weighBanks([bank], 'high', 0, 400) > weighBanks([bank], 'low', 0, 400)); assert.equal(weighBanks([bank], 'high', 600, 800), 0); assert.equal(weighBanks(undefined, 'high', 0, 400), 0); });
test('changed settings and an old land: it is said; the same ones in another order: nothing', () => {
  assert.equal(notCut(undefined, {}), null); assert.equal(notCut({ land: 'alpine' }, {}), null); assert.match(notCut({ banks: [bank] }, {}), /scenery\.banks changed/); assert.match(notCut({ land: 'alpine' }, { far: { high: 900, lie: {} } }), /scenery\.far/);
  assert.equal(notCut({ banks: [{ side: 'left', high: 3, open: [[320, 360]], to: 500, from: 200 }], far: { from: 3000, high: 900 } }, { banks: [bank], far: { high: 900, from: 3000, lie: {} } }), null);
});
test('mountains on the horizon: where they were asked for, as high as they were asked for, under the near land and never over it', () => {
  const box = [-1600, -1600, 1600, 1600]; const road = [[-400, 100, 0], [400, 110, 0]]; const flat = (x, z) => (beyondBox(box, x, z) < 5000 ? 100 : NaN); const { lie, heights } = farOf({ high: 1500, from: 5000, around: [300, 60] }, { box, dem: flat, road }); assert.equal(heights.length, lie.around * lie.radii.length);
  const top = (a, b, near = 0) => { let y = -1e9; lie.radii.forEach((r, j) => { if (r < near) return; for (let i = 0; i < lie.around; i++) { const g = (i / lie.around) * 360; if (g >= a && g <= b) y = Math.max(y, heights[j * lie.around + i] / 4); } }); return y; };
  assert.ok(top(0, 50) > 700 && top(0, 50) < 1650, `${top(0, 50)}`); assert.ok(top(90, 270) < 101, `${top(90, 270)}`); lie.radii.forEach((r, j) => { if (r < 1600) for (let i = 0; i < lie.around; i += 16) assert.ok(heights[j * lie.around + i] / 4 < 96.5); });
  const r = range(3); let most = 0; for (let k = 0; k < 4000; k++) { const v = r(k * 137.3, k * -91.7); assert.ok(v >= 0 && v <= 1); most = Math.max(most, v); } assert.ok(most > 0.55, `${most}`); assert.equal(sector()(123), 1); const s = sector([290, 80]); assert.equal(s(0), 1); assert.equal(s(-60), 1); assert.equal(s(180), 0); assert.ok(s(85) > 0 && s(85) < 1);
});
test('the cutter reads both out of change.json by itself, and without them writes what it wrote before', () => {
  const d = mkdtempSync(join(tmpdir(), 'banks-')); try {
    mkdirSync(join(d, 'land')); writeFileSync(join(d, 'land/route.json'), JSON.stringify({ routes: [{ id: 0, points: straight }] })); writeFileSync(join(d, 'land/heights.mjs'), 'export default (x, z) => 50 + 4 * Math.sin(x / 90) + 0.05 * z;');
    const cut = (name, own) => { if (own) writeFileSync(join(d, 'change.json'), JSON.stringify(own)); execFileSync(process.execPath, [join(root, 'tools/long/cut_long.mjs'), join(d, 'land/route.json'), join(d, 'land/heights.mjs'), join(d, name)]); return { road: JSON.parse(readFileSync(join(d, name, 'road.json'), 'utf8')), file: (f) => gunzipSync(readFileSync(join(d, name, `${f}.gz`))), list: JSON.parse(readFileSync(join(d, name, 'list.json'), 'utf8')) }; };
    const none = cut('none'); const plain = cut('plain', { scenery: { land: 'alpine', wear: 0.5 } }); assert.deepEqual(plain.road, none.road); assert.deepEqual(plain.file('0.bin'), none.file('0.bin')); assert.throws(() => plain.file('far-land.bin'));
    const both = cut('both', { scenery: { land: 'alpine', banks: [bank], far: { high: 900 } } }); assert.notDeepEqual(both.file('0.bin'), none.file('0.bin')); assert.equal(both.file('far-land.bin').length, both.road.far.lie.around * both.road.far.lie.radii.length * 2); assert.ok(both.list.far.files.includes('far-land.bin.gz')); assert.equal(notCut({ banks: [bank], far: { high: 900 } }, both.road), null);
    writeFileSync(join(d, 'change.json'), JSON.stringify({ scenery: { banks: [{ ...bank, to: 900 }] } })); const r = spawnSync(process.execPath, [join(root, 'tools/long/cut_long.mjs'), join(d, 'land/route.json'), join(d, 'land/heights.mjs'), join(d, 'bad')], { encoding: 'utf8' }); assert.equal(r.status, 1); assert.match(r.stderr, /800 metres long/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('the face of a bank looks up on both sides of the road, and has no point that is not a number', async () => {
  const { cutBank } = await import('../../engine/src/kit/cut.js'); const { cutOf } = await import('../../engine/src/kit/cutting.js');
  for (const side of [1, -1]) for (const tier of ['high', 'low']) {
    const high = (x, z) => 0.15 * Math.max(0, side * z - 5) + 2.5 * Math.min(1, Math.max(0, (side * z - 7) / 2.4));
    const bank = cutBank({ from: 0, to: 300, at: (m, o) => [m, 0, side * o], half: 3.3, toe: 2.3, cut: cutOf([0, 300], [[140, 170]]), high, material: null, tier });
    let all = 0; let down = 0;
    for (const { geometry } of bank.children) for (const v of new Set(geometry.index.array)) { const y = geometry.attributes.normal.getY(v); assert.ok(Number.isFinite(y)); all++; if (y < -0.25) down++; }
    assert.ok(all > 300 && down < all * 0.12, `${side} ${tier}: ${down} of ${all} look down`);
  }
});
