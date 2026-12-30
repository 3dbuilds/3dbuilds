// The sample for riding: a track through the trees, a bicycle, gates to pass and a needle of rock at the end.
// change.json: everything that can be changed without code; rules.js: what each of its values may be. The ground, the track and what stands beside it come from
// engine/src/country; the bicycle is the plain one of engine/src/dev/bike-model.js: put a model of your own there (engine/src/bike.js says which parts it needs).
import texts from './i18n/en.json';
import own from './change.json';
import { way } from './rules.js';
import { devBike } from '@engine/dev/bike-model.js';
import { makeCountry, sample } from '@engine/country/land.js';
import { country } from '@engine/country/place.js';

const land = makeCountry(own.level, way); const { vehicle } = own; const yaw = land.yaw(land.start); const [px, py, pz] = land.at(land.start + 0.6); const near = { meta: land.meta, height: land.near };
// beside the track it rolls more slowly, and shakes
const off = (x, z) => Math.min(1, Math.max(0, (sample(near, x, z) - way.half) / 1.5));

export default country({
  own, texts, files: import.meta.glob(['./i18n/*.json', '!./i18n/en.json'], { import: 'default' }), land, id: 'sample/cycle', slug: 'cycle', road: 'track', posts: 0, reach: 5, plants: { clump: 38, flowers: 6, fern: 5, log: 0.15 }, detail: { mid: { needle: 40, stones: 4 } },      // detail: this track runs past many stones, too many triangles for mid quality at the usual fineness
  vehicles: [{
    id: 'bike', kind: 'bike', model: devBike({ frame: vehicle.frame, fork: vehicle.fork, tyre: 0.075 }), anywhere: true, ride: { speed: vehicle.speed, turn: [2.6, 9], lean: 0.32 },
    share: (x, z) => 1 - 0.45 * off(x, z), shake: (x, z) => 0.12 + 0.5 * off(x, z), park: [px + Math.cos(yaw) * 0.95, py, pz - Math.sin(yaw) * 0.95, yaw], view: { dist: 5.4 },      // eye: true: the ride begins through the rider's eyes
    crash: { above: 2.6 },      // full into a tree or a stone faster than this (metres a second): a fall, and on from a little before it
  }],
});
