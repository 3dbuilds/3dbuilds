// What may be changed about this game without code, and within which limits. engine/src/change.js explains the format, engine/src/country/rules.js
// holds what every game on this kind of road shares. '#engine/…' is engine/src for Node and the build alike (package.json).
import { color, countryRules, group, number } from '#engine/country/rules.js';

// half the width of the road, the steepest it may climb, the tightest curve, and how long it may be: metres
export const way = { half: 3.4, grade: 0.08, bend: 24, long: [500, 2400] };
export const { rules, check } = countryRules({ people: ['w1', 'm3'], ...way, vehicle: group({
  paint: color('colour of the car'), speed: number(8, 18, 'metres a second it reaches quickly; 14 is 50 km/h'), top: number(12, 30, 'metres a second at most; it slows down for bends by itself'),
}, 'the car') });

export const texts = {
  'app.title': 40, 'place.title': 32, 'place.landmark': 32, 'place.trail': 48, 'intro.line': 90, 'hint.turnback': 90, 'tasks.intro': 140, 'objective.gates': 48, 'objective.end': 48, 'press.end': 24, 'stamp.park': 24, 'stamp.name': 24, 'ending.title': 32, 'ending.text': 160, 'pp.where': 40, 'pp.caption': 60, 'pp.shareText': 120, 'map.start': 18, 'map.end': 18, 'banner.gate': 32, 'banner.gates': 32,
};
