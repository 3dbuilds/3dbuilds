// The rules (engine/src/change.js) that games made with this country share: figure, light, opening flight, road. No imports but land.js.
import { COVERS } from './stretches.js';
import { roadFaults } from './land.js';
import { sceneryFaults, sceneryRule } from '../kit/settings.js';

export const number = (min, max, about, more) => ({ type: 'number', min, max, about, ...more });
export const whole = (min, max, about) => ({ type: 'whole', min, max, about });
export const color = (about) => ({ type: 'color', about });
export const group = (of, about, more) => ({ type: 'group', of, about, ...more });
const point = (most, about) => ({ type: 'tuple', of: [number(-most, most, 'metres to the east'), number(-most, most, 'metres to the south')], about });

/** change.json: vehicle.colors: small parts of the vehicle, found by the names its model gives them (engine/src/left.js, recolor). In the rules of every game on a road by itself */
export const PARTS = { mirror: 'the glass of the mirrors; a dark grey-blue such as #59636B where they shine white', glass: 'windows', trim: 'plastic and rubber round windows and doors', chrome: 'bright metal', inside: 'seats and dashboard', bumper: 'bumpers', rims: 'wheels without tyres', tyres: 'tyres', lamps: 'glass of the lamps' };
export const partColors = { type: 'group', optional: true, about: 'colours of small parts, only for parts the model has under this name; the console names those it has. Leave it out for the colours of the model', of: Object.fromEntries(Object.entries(PARTS).map(([k, about]) => [k, { type: 'color', optional: true, about }])) };
const withParts = (v) => (v?.type === 'group' && !v.of.colors ? { ...v, of: { ...v.of, colors: partColors } } : v);
const arrive = { type: 'yes-no', optional: true, about: 'true: the game ends as soon as one comes to the end of the road; left out or false one presses a key there, and may look round before' };

/** change.json: camera, for a place with a camera: { up, tilt } (engine/src/main.js) */
export const cameraRule = { ...group({ up: number(0, 6, 'metres it stands higher'), tilt: number(0, 0.6, 'how far it looks up again; 0.2 is about 11 degrees') }, 'the camera behind the player, for steep ways down and tall buildings; leave it out for the usual one'), optional: true };

/** people: names of the files in public/people/v1; half, grade, bend, long: land.js, roadFaults */
/** The same for a game on a long road (engine/src/long/place.js): the land comes from files, so only the gates are left of `level` */
/** level.stretches, for a game whose ground changes with the height */
const stretches = { type: 'list', optional: true, min: 1, max: 8, about: 'what the land is covered with, by height; leave it out for forest all over', of: group({ name: { type: 'choice', of: ['Snow', 'Ice', 'Rock', 'Scree', 'Meadow', 'Forest', 'Sand', 'Valley'], about: 'for you and the reports' }, above: number(-500, 9000, 'metres above the sea from which it begins; the lowest goes down to the bottom'), cover: { type: 'choice', of: Object.keys(COVERS), about: 'the kind of ground; trees grow in forest, grass in forest and meadow' } }) };
const lake = { ...group({ altitude: number(-500, 9000, 'height of the water, metres above the sea'), at: { type: 'tuple', of: [number(-20000, 20000, 'metres to the east'), number(-20000, 20000, 'metres to the south')], about: 'middle of the lake' }, size: number(10, 12000, 'metres from the middle to the edge; where the land is higher it stays dry. The sea: 9000, with `at` on the coast') }, 'a lake, seen at the end; leave it out for none'), optional: true };
export function longRules({ people, vehicle }) { const { rules } = countryRules({ people, vehicle, long: [0, 0], bend: 0 }); return { rules: { ...rules, scenery: sceneryRule, level: group({ gates: whole(0, 9, 'gates to pass on the way, spread evenly; 0 for none: a drive or ride for the place and its view has none, a race or a circuit has them'), stretches, water: lake, arrive }, 'the road; its course and the land are made from land/. After a change to stretches or water cut the land again (land/README.md)') }, check: ({ level, scenery }) => [...(level.stretches && new Set(level.stretches.map((s) => s.above)).size < level.stretches.length ? [{ at: 'level.stretches', say: 'has two that begin at the same height' }] : []), ...sceneryFaults(scenery)] }; }

export function countryRules({ people, vehicle, ...way }) {
  return {
    rules: {
      hero: { type: 'choice', of: people, about: 'the figure the player is' }, vehicle: withParts(vehicle),
      light: group({
        sun: color('colour of the sunlight'), strength: number(2, 8, 'strength of the sunlight'), exposure: number(0.4, 0.9, 'brightness of the whole picture'),
        sky: color('light from the sky, seen in the shadows'), ground: color('light thrown back by the ground'), shade: number(0.4, 2, 'how much light the sky gives where the sun does not reach: 1 if left out, less for darker shade, more for paler. The sun and the sky one sees stay as they are', { optional: true }), haze: number(0, 0.0016, 'how fast the distance fades; 0 is clear air'), evening: { type: 'yes-no', optional: true, about: 'false: the light at the end stays as it is; otherwise the sun goes down' },
      }, 'late afternoon light; the sky itself is a photograph and stays'),
      opening: group({ seconds: number(4, 14, 'length of the opening flight'), distance: number(10, 30, 'metres from the hero at its beginning') }, 'the flight before the game starts'),
      camera: cameraRule,
      level: group({
        road: { type: 'list', of: point(330, 'one bend'), min: 4, max: 24, about: `the bends of the road from start to end, ${way.long[0]} to ${way.long[1]} metres in all; curves of ${way.bend} metres or more, two parts never closer than 45 metres` },
        hills: number(0, 26, 'height of the hills in metres; the road is evened out by itself'), gates: whole(0, 6, 'gates to pass on the way, spread evenly; 0 for none: a drive or ride for the place and its view has none, a race or a circuit has them'),
        sight: group({ at: point(372, 'where it stands: 22 metres or more from the road, 160 or less from its end'), height: number(14, 70, 'metres') }, 'the needle of rock one sees from the end of the road'),
        trees: whole(0, 700, 'how many trees'), stones: whole(0, 160, 'stones beside the road'), grass: number(0, 1.2, 'how thick the grass is'), seed: whole(1, 9999, 'another number: other hills, and everything laid out another way'), arrive,
      }, 'the ground: metres, x to the east, z to the south, both 0 in the middle'),
    },
    check: ({ level }) => roadFaults(level, way),
  };
}
/** The texts of a way of moving of the game's own (process/riding.md) and how long each may be: export const texts = { …, ...rideTexts('ski') }. stay: with the line that says one cannot get off here, for a piste */
export const rideTexts = (name, { stay = false } = {}) => ({ ...(stay && { [`ride.${name}.stay`]: 90 }), [`ride.${name}`]: 14, [`ride.${name}.title`]: 24, [`ride.${name}.no`]: 90, [`ride.${name}.hint`]: 110, [`ride.${name}.hint.touch`]: 110, [`keys.ride.${name}`]: 40 });
