// A game on one long road, several kilometres of it, whose ground arrives while one is on the way: examples/downhill.
//   longCountry({ own: change.json, texts, files, id, slug, road: land/road.json, vehicle, end: { at, height }, water, bands, rails, posts, photo }) → a place, as place.js exports it
// A road that was cut with --kind piste is a slope to ski down: its own width at every point, soft snow beside it, no paint. `vehicle` then gets
//   way(x, z) → { off: metres beyond the edge, below 0 on the piste, side: 1 right of the middle or -1 left, yaw: where it leads, half, soft: metres of soft snow on this side, run }, handed to step() as ground.way
//   leave(x, z) → may one get off here? Not in the soft snow. The game's text for it: ride.<kind>.stay
// rails and posts beside the road: roadside.js. A vehicle of kind 'car' is kept on this road without being told: its `road` (driving.js) may still say how far from the middle it may go (half) and where its lane is.
// own.scenery, in change.json: rock, broken stone, tall grass, photographed ground and a sky that agrees with the sun, out of settings alone (engine/src/kit, process/scenery.md). Left out, nothing of it is loaded.
// turn: false: the road stops at both ends as it did before 0.1.0-dev.135, for a game that built ends of its own. Otherwise it begins and ends in a round place to turn (paved) or is rounded off (a track).
// photo: true: grass, broken stone and rock faces from photographs instead of from noise alone (country/photo.js); some 0.3 to 1 MB more to load.
// road.json and the files in public/places/<slug>/v1/long/ come from tools/long/cut_long.mjs. Coordinates are metres, x to the east, z to the south, for the whole land.
import * as THREE from 'three/webgpu';
import { createLake } from '../country/lake.js';
import { loadPhotos, unused } from '../country/photo.js';
import { country } from '../country/place.js';
import { gatesOver } from '../country/things.js';
import { cut, edgeOf, softOf } from './cut.js';
import { notCut, SKIES, weighBanks, weighScenery } from '../kit/settings.js';
import { blockAt } from './queue.js';
import { railsToDrive, roadside } from './roadside.js';
import { beginAt, createLong, openLong } from './scene.js';
import { thingsOf, weighing } from './things.js';

const BUDGET = { high: 390000, mid: 190000, low: 100000 };      // triangles all blocks together may have. The picture draws most of them twice, and the far land, the figures and the sky come on top
const MORE = { high: 150000, mid: 70000, low: 28000 };      // what the scenery (kit) may add to that
const FAR = { high: 90000, mid: 40000, low: 16000 };      // what mountains on the horizon take of it: they are always there
const MIST = { color: '#E3E9EE', density: 0.02 };

export function longCountry({ own, texts, files, id, slug, road, vehicle, end: goal, water = null, bands = [], begin = 14, far, rails = [], posts = 0, photo = false, turn = true, ...more }) {
  const R = road.road; const c = cut(R, road); const { run, length } = c.index; const { half } = road; const piste = road.kind === 'piste';
  if (piste && !bands.length) bands = [{ above: -1e4, color: '#DCE4EC', rough: 0.85, deep: true }];      // snow all over, unless the game says what lies where
  const at = (m) => { const v = Math.min(length - 0.01, Math.max(0, m)); let a = 0; let b = run.length - 1; while (b - a > 1) { const q = (a + b) >> 1; if (run[q] > v) b = q; else a = q; } const t = (v - run[a]) / (run[a + 1] - run[a]); return R[a].map((q, n) => q + (R[a + 1][n] - q) * t); };
  const yaw = (m) => { const a = at(m - 4); const b = at(m + 4); return Math.atan2(-(b[0] - a[0]), -(b[2] - a[2])); };
  const last = at(length); const way = yaw(length - 4); const sight = goal ?? { at: [last[0] - Math.sin(way) * 200, last[1], last[2] - Math.cos(way) * 200], height: 10 };      // no end given: one looks on along the road
  const end = length - 16; const { gates } = own.level; const land = { length, at, yaw, half, piste, start: begin, end, road: R, spawn: { position: at(begin), yaw: yaw(begin) }, gates: Array.from({ length: gates }, (_, i) => ((i + 1) * end) / (gates + 1)), sight: { position: sight.at, height: sight.height } };
  // both ends of the road, a circle around a point on its middle line; country/look.js paints it, and nothing grows in it
  const round = piste || !turn ? null : { r: half + (own.level.surface === 'track' ? 0 : 2.5) }; const mids = round ? [at(round.r), at(length - round.r)] : []; const bare = (x, z) => mids.some((p) => Math.hypot(x - p[0], z - p[2]) < round.r + 0.3);
  const rings = (r) => mids.map(([x, , z]) => Array.from({ length: 12 }, (_, i) => [x + Math.cos((i * Math.PI) / 6) * r, z + Math.sin((i * Math.PI) / 6) * r]));
  // how far a point is beside the road: 0 on it, 1 a metre and a half off it
  const off = (x, z) => { const n = c.index.near(x, z, Math.max(40, c.reach)); return n ? Math.min(1, Math.max(0, (n.d - edgeOf(R, n, half)) / 1.5)) : 1; };
  const where = (x, z) => { const n = c.index.near(x, z, c.reach + 30); if (!n) return null; const e = edgeOf(R, n, half); const [a, b] = [R[n.i], R[n.i + 1]]; return { off: n.d - e, side: n.side, yaw: Math.atan2(a[0] - b[0], a[2] - b[2]), half: e, soft: softOf(R, n, road.beside ?? 9), run: n.run }; };
  const beside = roadside({ rails, posts, road: { at, yaw, length, start: begin + 10, end: end - 4, half: (m) => at(m)[3] ?? half } }); const drives = vehicle?.kind === 'car';
  const kept = drives && { ...(round && { areas: [...(vehicle.areas || []), ...rings(round.r - 1)] }), road: { points: R, half: Math.max(1, half - 0.8), lane: half / 2, ...vehicle.road, rails: [...(vehicle.road?.rails || []), ...railsToDrive(beside?.rails || [], half, (vehicle.drive?.track ?? 1.36) + 0.4)] } };
  const S = own.scenery || null; const sky = S?.sky ? SKIES[S.sky] : null; const grounded = Boolean(S) && S.ground !== false; let kit = null; let dressed = null; let place = '';
  let long; let forest; let quality; let photos = null; let mountains = null; let L = null; const [px, py, pz] = at(begin + 0.6); const side = yaw(begin);
  const vehicles = [{ anywhere: true, view: { dist: 5.4 }, park: [px + Math.cos(side) * 0.95, py, pz - Math.sin(side) * 0.95, side], shake: (x, z) => 0.05 + 0.5 * off(x, z), way: where, ...(piste && { leave: (x, z) => (where(x, z)?.off ?? 0) < 1 }), ...(own.vehicle?.colors && { colors: own.vehicle.colors }), ...vehicle, ...kept, share: (x, z) => (drives ? 1 : 1 - 0.45 * off(x, z)) * (L ? L.share() : 1) }];
  const lit = sky ? { ...own, light: { ...own.light, evening: false, strength: own.light.strength * (sky.strength ?? 1), haze: Math.max(own.light.haze, sky.haze ?? 0) } } : own;      // the weather decides how much sun comes through and how far one sees
  const base = country({ own: lit, texts, files, id, slug, land, vehicles, road: piste ? 'piste' : 'paved', posts: 0, bands, water, far: far ?? (road.far && 60000) }); const folder = (url) => `${url}long/`;
  if (sky) Object.assign(base.look.R.photo, { skies: [{ name: sky.name, sun: sky.sun, at: sky.sun[1], tint: sky.tint, seen: sky.seen }], ambient: sky.ambient * (own.light.shade ?? 1), ...(sky.disc !== undefined && { disc: sky.disc }) });
  return {
    ...base, ...(piste && { dust: { puff: '#F1F5F9', clothes: [0.9, 0.93, 0.96] }, map: { low: [206, 216, 226], mid: [226, 233, 240], high: [244, 247, 250], beyond: '#e6ecf2' } }),
    async prepare({ url, manifest, quality: q, resume }) {
      quality = q; place = url; if (round) q.roadEnd = round.r; if (sky) manifest.colorScript = { ...manifest.colorScript, sunElevationDeg: sky.sun[1], ...(S.sunFrom !== undefined && { sunAzimuthDeg: S.sunFrom }) };
      const pictures = photo || S ? loadPhotos({ low: q.low }) : null; pictures?.catch(() => {});
      const opening = S && import('../kit/dress.js').then(async (m) => { dressed = m; return m.openKit({ scenery: S, shade: own.light.shade, road, c, at, yaw, half, length, areas: round ? [...(vehicle?.areas || []), ...rings(round.r + 0.4)] : vehicle?.areas, water, stretches: own.level.stretches, quality: q, photos: pictures }); }); opening?.catch(() => {}); const late = notCut(S, road); if (late) console.warn(late);
      manifest.models.character = manifest.models.character.replace(/\w+\.glb$/, `${own.hero}.glb`); const first = beginAt(c, resume, begin); const from = at(first); Object.assign(manifest, { spawn: land.spawn, shadowFocus: from, route: { points: R } });
      long = await openLong({ url: folder(url), road, low: q.low, at: first, max: q.low ? 4 : 7, quick: piste || drives, weigh: ((w) => (k) => w(k) + (S ? weighScenery(S, q.tier) * (c.blocks[k].to - c.blocks[k].from) / 400 + weighBanks(road.banks, q.tier, c.blocks[k].from, c.blocks[k].to) : 0) + (beside ? beside.triangles(c.blocks[k], q.low) * (q.low ? 1 : 1.8) : 0))(weighing(road.counts, q.tier, road.ground && (q.low ? road.ground.low : road.ground.fine) * 1.85)), budget: (BUDGET[q.tier] || BUDGET.low) + (S ? MORE[q.tier] || MORE.low : 0) - (S && road.far?.shape ? FAR[q.tier] || FAR.low : 0) }); const k = blockAt(c.blocks, first);
      const [trees, b] = await Promise.all([long.get('forest.bin'), long.get(`${k}.bin`)]); forest = trees; const d = await long.ask({ what: 'block', k, buffer: b }, [b]); long.first.set(k, d); long.heightmap.add(k, c.blocks[k].squares, d.high, d.walk);
      mountains = S && road.far ? await long.get('far-land.bin') : null; photos = photo || grounded ? await pictures : null; kit = await opening; if (kit && grounded) photos.shots = { ...kit.shots, ...kit.colours }; return { land, quality, heightmap: long.heightmap, photos };
    },
    createTrail(ctx) {
      const forgotten = unused(photos); if (forgotten) console.warn(forgotten);
      const { scene, mats, colliders } = ctx; const high = (x, z) => long.heightmap.sample(x, z); const trees = thingsOf({ scene, mats, quality, forest, ranges: road.forest, counts: road.counts, high, road: R, bare }); let things = beside ? beside.join(trees, { blocks: c.blocks, high, low: quality.low }) : trees; if (kit) things = dressed.dress(things, { kit, c, N: mats.noise, scene, long, url: place }); L = createLong({ long, cut: c, scene, renderer: ctx.renderer, camera: ctx.player.camera, colliders, material: mats.ground, player: ctx.player, things }); if (mountains) { kit.horizon({ buffer: mountains, material: mats.ground, scene, noise: mats.noise }); mountains = null; }
      const steps = gatesOver({ scene, land, mats, high: (x, z, m) => at(m)[1] }); const e = at(end);
      let lake = water && createLake({ scene, renderer: ctx.renderer, water, noise: mats.noise, low: quality.low, ao: quality.ao });
      let mist = 0; const { fog } = base.look.R; const [sx, sy, sz] = sight.at;
      return { props: { long: L }, chain: [
        ...(steps.length ? [{ id: 'gates', steps, step: 0, position: steps[0], radius: piste ? half + 2 : 6, stepBanner: 'banner.gate' }] : []),      // none: one only goes to the end
        { id: 'end', position: e, radius: piste ? half + 2 : 14, press: !own.level.arrive, stamp: true, onDone: () => {}, finale: { at: [sx, sy + sight.height * 0.6, sz], turn: 0.14, pitch: 0.04, dist: 5.5, seconds: 12, portrait: { turn: 0.06, dist: 6, side: 0.7, fov: 64 } } },
      ],
      update(dt, o) {
        if (lake?.take(ctx.player.root)) lake = null;
        L.update(dt, o, () => ctx.act.hint('hint.mist'));
        // while the road ahead is still on its way it lies in the mist, as the words say
        const want = o.state?.started && !o.state.done && L.here.size ? 1 - L.share() : 0; if (mist || want) { mist += (want - mist) * Math.min(1, dt * 0.8); if (mist < 0.004 && !want) mist = 0; o.setFog(mist ? MIST.color : fog.color, fog.density + (MIST.density - fog.density) * mist * mist, mist); }
      } };
    },
    ...more,
  };
}
