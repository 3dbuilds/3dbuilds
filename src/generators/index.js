import * as mountingPlate from './mounting-plate.js';
import * as gridfinityBin from './gridfinity-bin.js';
import * as gridfinityBaseplate from './gridfinity-baseplate.js';

export const generators = {
  [mountingPlate.id]: mountingPlate,
  [gridfinityBin.id]: gridfinityBin,
  [gridfinityBaseplate.id]: gridfinityBaseplate,
};

export function defaults(gen) {
  return Object.fromEntries(Object.entries(gen.params).map(([k, v]) => [k, v.default]));
}
