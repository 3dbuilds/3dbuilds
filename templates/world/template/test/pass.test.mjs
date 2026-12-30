// A road over a mountain out of a few numbers (tools/long/shape.mjs): from here to there, so many hairpins, so high a pass, the mountain on this side.
import assert from 'node:assert/strict'; import { test } from 'node:test';
import { cornersOf, heightsOf, landOf, routeOf, shapeFaults } from '../../tools/long/shape.mjs';
const road = (more) => ({ from: [0, 0], to: [0, 1500], bends: 8, apart: 44, wide: 120, ...more }); const pass = (more) => ({ top: 1400, end: 1230, up: 'left', rise: 160, steep: 0.6, fall: 70, ...more }); const shape = (r, p, more) => ({ road: road(r), pass: pass(p), ...more });
const long = (line) => line.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0); const said = (s) => shapeFaults(s).join('\n');
/** How often the road turns right round, by counting where it changes between going to the one side and to the other */
const hairpins = (line) => { let n = 0; let was = 0; for (let i = 6; i < line.length; i++) { const over = line[i][0] - line[i - 6][0]; const on = Math.abs(line[i][1] - line[i - 6][1]); if (Math.abs(over) < 20 || on > 8) continue; if (was && Math.sign(over) !== was) n++; was = Math.sign(over); } return n; };
test('from here to there with as many hairpins as were asked for', () => {
  for (const bends of [1, 4, 8, 13]) { const line = routeOf(road({ bends })); assert.equal(hairpins(line), bends, `${bends}`); assert.deepEqual(line[0], [0, 0]); assert.ok(Math.hypot(line.at(-1)[0], line.at(-1)[1] - 1500) < 6); assert.ok(line.every(([x]) => Math.abs(x) < 95)); }
  assert.equal(hairpins(routeOf(road({ bends: 0 }))), 0); assert.ok(long(routeOf(road())) > long(routeOf(road({ bends: 2 }))) + 500); assert.deepEqual(routeOf(road()), routeOf(road()), 'the same numbers, the same road');
  const first = (side) => { const line = routeOf(road({ first: side, sway: 0 })); return line.find(([x]) => Math.abs(x) > 40)[0]; }; assert.ok(first('right') < 0 && first('left') > 0, 'going south, right is west');
  assert.ok(routeOf(road({ before: 700, sway: 0 })).filter(([, z]) => z < 670).every(([x]) => Math.abs(x) < 2)); assert.equal(cornersOf({ corners: [[0, 0], [9, 9]] }).length, 2);
});
test('no bend is tighter than a car gets round', () => { for (const apart of [28, 44, 90]) { const line = routeOf(road({ apart, bends: 6 })); for (let i = 5; i < line.length - 5; i++) { const [a, b, c] = [line[i - 5], line[i], line[i + 5]]; const l = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(c[0] - a[0], c[1] - a[1])]; const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; assert.ok((l[0] * l[1] * l[2]) / Math.max(1e-9, 4 * area) > 11.5, `${apart}: ${i}`); } } });
test('the road keeps the heights it was given and is nowhere too steep', () => {
  const s = shape({}, { start: 1330 }); const line = routeOf(s.road); const h = heightsOf(line, s.pass); const high = landOf(s); assert.ok(Math.abs(h[0][2] - 1330) < 6 && Math.abs(h.at(-1)[2] - 1230) < 6 && Math.abs(Math.max(...h.map((p) => p[2])) - 1400) < 6);
  const under = line.map((p) => high(...p)); assert.ok(Math.abs(under[0] - 1330) < 12 && Math.abs(under.at(-1) - 1230) < 12 && Math.abs(Math.max(...under) - 1400) < 12);
  assert.ok(Math.abs(heightsOf(line, { top: 1400, start: 1330, end: 1330 }).findIndex((p) => p[2] > 1397) / h.length - 0.5) < 0.06, 'as steep on both sides: in the middle'); for (let i = 1; i < h.length; i++) assert.ok(Math.abs(h[i][2] - h[i - 1][2]) / 16 < 0.12);
});
test('the mountain rises on the side it was given and falls on the other', () => {
  const at = (p, d) => landOf(shape({ sway: 0 }, p))(d, 200); // going south: left is east
  assert.ok(at({}, 160) > at({}, 0) + 45); assert.ok(at({}, -160) < at({}, 0) - 25); assert.ok(at({ up: 'right' }, -160) > at({ up: 'right' }, 0) + 45); assert.ok(at({ up: 'right' }, 160) < at({ up: 'right' }, 0) - 25); for (const d of [-160, 160]) assert.ok(at({ up: 'both' }, d) > at({ up: 'both' }, 0) + 45);
  assert.ok(at({ steep: 1.2 }, 80) > at({ steep: 0.3 }, 80) + 15); assert.ok(at({ rise: 300 }, 700) > at({ rise: 100 }, 700) + 120); const flat = landOf(shape()); for (let z = 620; z < 880; z += 20) assert.ok(Math.abs(flat(12, z) - flat(-12, z)) < 9, 'between the hairpins no wall');
});
test('nowhere a jump in the land', () => { const s = shape({}, { up: 'left' }); const h = landOf(s); for (let z = -600; z <= 2100; z += 90) for (let x = -700; x < 700; x += 4) assert.ok(Math.abs(h(x + 4, z) - h(x, z)) < 6.5, `${x}, ${z}`); for (let x = -600; x <= 600; x += 100) for (let z = -600; z < 2100; z += 4) assert.ok(Math.abs(h(x, z + 4) - h(x, z)) < 6.5, `${x}, ${z}`); });
test('what cannot be is said in words that help', () => {
  assert.equal(said(shape()), ''); assert.match(said(shape({ bends: 40 })), /0 to 30/); assert.match(said(shape({ bends: 30, to: [0, 1400] }, { end: 1390 })), /need 1480 metres.*at most 28 bends/); assert.match(said(shape({}, { end: 900 })), /in 100.*About \d+ more bends/); assert.match(said(shape({ before: 1300 })), /road\.before: 80 to/); assert.match(said(shape({ corners: [[0, 0], [9, 9]] })), /either corners, or from and to/);
  assert.match(said(shape({ to: undefined })), /road\.to/); assert.match(said(shape({}, { end: 1500 })), /not higher than top/); assert.match(said(shape({}, { up: 'north' })), /"left", "right" or "both"/); assert.match(said(shape({}, { hight: 3 })), /pass\.hight is not known/); assert.match(said({ road: road() }), /points: .* or pass/); assert.match(said({ road: road(), pass: 5 }), /a group/); assert.match(said({ road: { from: [0, 0], to: [90, 0] }, pass: { top: 9 } }), /200 metres apart/);
  const ring = [[0, 0], [400, 0], [400, 400], [0, 400], [0, -300]]; assert.match(said({ road: { corners: ring }, pass: { top: 90, start: 80, end: 80 } }), /no left and right side/); assert.equal(said({ road: { corners: ring }, points: [[0, 0, 5]] }), '');
});
