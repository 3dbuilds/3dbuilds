import * as mountingPlate from './mounting-plate.js';

export const generators = { [mountingPlate.id]: mountingPlate };

export function defaults(gen) {
  return Object.fromEntries(Object.entries(gen.params).map(([k, v]) => [k, v.default]));
}
