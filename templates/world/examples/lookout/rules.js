// What may be changed about this game without code, and within which limits. engine/src/change.js explains the format.
// Runs in Node, on a server and in the build, so it imports nothing but land.js, which is numbers only.
import { makeLand, sample } from './land.js';

const number = (min, max, about, more) => ({ type: 'number', min, max, about, ...more });
const color = (about) => ({ type: 'color', about });
const group = (of, about, more) => ({ type: 'group', of, about, ...more });
const list = (of, min, max, about) => ({ type: 'list', of, min, max, about });
const point = (x, z, about) => ({ type: 'tuple', of: [number(-x, x, 'metres to the east'), number(-z, z, 'metres to the south')], about });
const PEOPLE = ['w1', 'w3', 'm3'];                     // the files in public/people/v1

const stance = group({
  arms: number(0.05, 0.6, 'how far the arms stand off the body'), elbows: number(0, 0.9, 'how far the elbows are bent'), weight: number(-3, 3, 'which leg carries the body; 0 is both'),
  toes: { type: 'tuple', of: [number(-0.1, 0.5, 'left foot'), number(-0.1, 0.5, 'right foot')], about: 'how far the feet point outward' },
}, 'how a figure holds itself, standing', { optional: true });

export const rules = {
  hero: { type: 'choice', of: PEOPLE, about: 'the figure the player walks with' },
  stance,
  light: group({
    sun: color('colour of the sunlight'), strength: number(2, 8, 'strength of the sunlight'), exposure: number(0.4, 0.9, 'brightness of the whole picture'),
    sky: color('light from the sky, seen in the shadows'), ground: color('light thrown back by the ground'), haze: number(0, 0.002, 'how fast the distance fades; 0 is clear air'),
  }, 'late afternoon light; the sky itself is a photograph and stays'),
  camera: group({ up: number(0, 6, 'metres it stands higher'), tilt: number(0, 0.6, 'how far it looks up again; 0.2 is about 11 degrees') }, 'the camera behind the traveler, for tall buildings and steep ways down; leave it out for the usual one', { optional: true }),
  opening: group({ seconds: number(4, 14, 'length of the opening flight'), distance: number(10, 30, 'metres from the hero at its beginning') }, 'the flight before the walk starts'),
  visitors: list(group({
    who: list({ type: 'choice', of: PEOPLE, about: 'a figure' }, 1, 2, 'one or two people, nobody twice'), from: number(0, 400, 'metres along the path'), to: number(0, 400, 'metres along the path, at least 10 after `from`'),
    side: number(-1.2, 1.2, 'metres to the right of the middle of the path'), pace: number(0.6, 1.8, 'metres a second'), stance,
  }, 'one or two people together'), 0, 2, 'other people on the path'),
  level: group({
    path: list(point(80, 62, 'one bend'), 4, 14, 'the bends of the path, from the start to the lookout; at least 6 metres between two of them'),
    start: number(0, 20, 'height of the ground at the start'), top: number(0, 30, 'height at the lookout'),
    hill: group({ at: point(80, 60, 'its middle'), height: number(0, 40, 'metres'), wide: number(12, 60, 'east to west'), deep: number(12, 60, 'north to south') }, 'the hill beside the path'),
    sight: group({ at: point(90, 74, 'where the needle stands'), height: number(12, 60, 'metres') }, 'the tall needle of rock one sees from the lookout'),
    stones: { type: 'whole', min: 0, max: 80, about: 'stones beside the path' }, grass: number(0, 1.2, 'how thick the grass is; 1 is the sample'),
    seed: { type: 'whole', min: 1, max: 9999, about: 'another number lays stones and grass another way' },
  }, 'the ground: metres, x to the east, z to the south'),
};

// every text of i18n/en.json, and how many characters fit
export const texts = {
  'app.title': 40, 'place.title': 32, 'place.landmark': 32, 'place.trail': 48, 'intro.line': 90, 'tasks.intro': 140, 'objective.lookout': 48, 'press.lookout': 24, 'banner.lookout': 32,
  'map.start': 18, 'map.lookout': 18, 'stamp.park': 24, 'stamp.name': 24, 'ending.title': 32, 'ending.text': 160, 'pp.where': 40, 'pp.caption': 60, 'pp.shareText': 120,
};

// what no single range can say
export function check({ hero, visitors, level }) {
  const out = []; const no = (at, say) => out.push({ at, say });
  level.path.forEach((p, i) => { const q = level.path[i - 1]; if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 6) no(`level.path.${i}`, 'is less than 6 metres from the bend before it'); });
  const { height, wide, deep } = level.hill; const most = Math.floor(Math.min(wide, deep) * 0.8); if (height > most) no('level.hill.height', `is too much for a hill this narrow, it would look like a cone: at most ${most}, or make it wider and deeper`);
  if (out.length) return out;
  const land = makeLand(level); const { meta, walk, route, length, stone, lookout } = land;
  if (length < 60 || length > 400) no('level.path', `is ${length.toFixed(0)} metres long, it must be 60 to 400`);
  const cell = (x, z) => Math.round((meta.originZ - z) / meta.cell) * meta.nx + Math.round((x - meta.originX) / meta.cell);
  let steep = 0; let off = null;
  for (let i = 1; i < route.length; i++) { const [a, b] = [route[i - 1], route[i]]; steep = Math.max(steep, Math.abs(b[1] - a[1]) / Math.max(0.2, Math.hypot(b[0] - a[0], b[2] - a[2]))); if (!walk[cell(b[0], b[2])]) off ||= b; }
  if (steep > 0.3) no('level.path', `rises ${(steep * 100).toFixed(0)} in 100 somewhere, more than 30 is too steep: make it longer, or the heights at its ends more alike`);
  if (off) no('level.path', `leaves the ground one can walk on near ${off[0].toFixed(0)}, ${off[2].toFixed(0)}`);
  const [x, , z] = stone.position; const gap = Math.min(...route.map((p) => Math.hypot(p[0] - x, p[2] - z)));
  if (gap < 14) no('level.sight.at', `is ${gap.toFixed(0)} metres from the path, it must be 14 or more`);
  const far = Math.hypot(lookout[0] - x, lookout[2] - z); if (far > 110) no('level.sight.at', `is ${far.toFixed(0)} metres from the lookout, it must be 110 or less`);
  const eye = [lookout[0], lookout[1] + 1.6, lookout[2]]; const top = [x, stone.position[1] + stone.height * 0.8, z]; let hidden = false;
  for (let t = 0.02; t < 0.95; t += 0.01) { const p = eye.map((v, q) => v + (top[q] - v) * t); if (sample(land, p[0], p[2]) > p[1]) hidden = true; }
  if (hidden) no('level.sight', 'cannot be seen from the lookout, the ground hides it');
  const seen = new Set([hero]);
  visitors.forEach((g, i) => {
    if (g.to < g.from + 10) no(`visitors.${i}.to`, 'must be at least 10 metres after `from`'); if (g.to > length - 4) no(`visitors.${i}.to`, `is beyond the end of the path (${length.toFixed(0)} metres)`);
    for (const w of g.who) { if (seen.has(w)) no(`visitors.${i}.who`, `${w} is in the game already, as the hero or as another visitor`); seen.add(w); }
  });
  return out;
}
