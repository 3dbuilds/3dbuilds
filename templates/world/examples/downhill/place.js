// The sample for a long road: four kilometres down a mountain on a bicycle. The ground arrives in pieces while one is on the way (engine/src/long).
// change.json: what can be changed without code; rules.js: what each of its values may be; land/: the road, the mountain and what stands on it, and how to make them anew.
import texts from './i18n/en.json';
import own from './change.json';
import road from './land/road.json';
import { devBike } from '@engine/dev/bike-model.js';
import { bandsOf } from '@engine/country/stretches.js';
import { longCountry } from '@engine/long/place.js';

const { vehicle, level: { stretches, water } } = own;
export default longCountry({
  own, texts, files: import.meta.glob(['./i18n/*.json', '!./i18n/en.json'], { import: 'default' }), id: 'sample/downhill', slug: 'downhill', road,
  bands: bandsOf(stretches), ...(water && { water: { ...water, level: water.altitude }, end: { at: [water.at[0], water.altitude, water.at[1]], height: 12 } }),      // end: where one looks when the game is over
  vehicle: { id: 'bike', kind: 'bike', model: devBike({ frame: vehicle.frame, fork: vehicle.fork, tyre: 0.075 }), ride: { speed: vehicle.speed, turn: [2.6, 9], lean: 0.32 }, crash: { above: 2.6 } },
});
