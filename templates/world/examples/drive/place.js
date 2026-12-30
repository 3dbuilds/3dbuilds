// The sample for driving: a paved road over the hills, a car, gates to pass and a needle of rock at the end.
// change.json: everything that can be changed without code; rules.js: what each of its values may be. The ground, the road and what stands beside it come from
// engine/src/country; the car is the plain one of engine/src/dev/car-model.js: put a model of your own there (engine/src/car.js says which parts it needs).
import texts from './i18n/en.json';
import own from './change.json';
import { way } from './rules.js';
import { devCar } from '@engine/dev/car-model.js';
import { makeCountry } from '@engine/country/land.js';
import { country } from '@engine/country/place.js';

const land = makeCountry(own.level, way); const { vehicle } = own; const LANE = 1.75;
const yaw = land.yaw(land.start); const [x, , z] = land.at(land.start + 1); const [ex, , ez] = land.at(land.end); const end = land.yaw(land.end);
// the car waits in its lane, the driver stands on the grass to its left; at the end there is room to turn round
const beside = (m, o) => { const p = land.at(m); const a = land.yaw(m); return [p[0] + Math.cos(a) * o, p[1], p[2] - Math.sin(a) * o]; };
land.spawn = { position: beside(land.start - 1, -0.6), yaw };
const lot = [[-6, -9], [6, -9], [6, 11], [-6, 11]].map(([r, f]) => [ex + Math.cos(end) * r - Math.sin(end) * f, ez - Math.sin(end) * r - Math.cos(end) * f]);

export default country({
  own, texts, files: import.meta.glob(['./i18n/*.json', '!./i18n/en.json'], { import: 'default' }), land, id: 'sample/drive', slug: 'drive', road: 'paved', posts: 40, reach: 8,
  vehicles: [{
    id: 'car', kind: 'car', model: devCar({ paint: vehicle.paint }), units: 'km/h', park: [x + Math.cos(yaw) * LANE, z - Math.sin(yaw) * LANE, yaw],
    drive: { speed: vehicle.speed, top: Math.max(vehicle.top, vehicle.speed + 1) }, road: { points: land.road, half: way.half - 0.8, lane: LANE }, areas: [lot], feel: { paved: way.half, seams: 0 },
  }],
});
