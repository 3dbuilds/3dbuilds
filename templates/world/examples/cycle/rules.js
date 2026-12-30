// What may be changed about this game without code, and within which limits. engine/src/change.js explains the format, engine/src/country/rules.js
// holds what every game on this kind of road shares. '#engine/…' is engine/src for Node and the build alike (package.json).
import { color, countryRules, group, number } from '#engine/country/rules.js';

// half the width of the track, the steepest it may climb, the tightest curve, and how long it may be: metres
export const way = { half: 1.7, grade: 0.07, bend: 14, long: [250, 1400] };
export const { rules, check } = countryRules({ people: ['w1', 'm3'], ...way, vehicle: group({
  frame: color('colour of the frame'), fork: color('colour of the fork'), speed: number(3.5, 9, 'metres a second on level ground; 6 is 22 km/h'),
}, 'the bicycle') });

export const texts = {
  'app.title': 40, 'place.title': 32, 'place.landmark': 32, 'place.trail': 48, 'intro.line': 90, 'hint.turnback': 90, 'tasks.intro': 140, 'objective.gates': 48, 'objective.end': 48, 'press.end': 24, 'stamp.park': 24, 'stamp.name': 24, 'ending.title': 32, 'ending.text': 160, 'pp.where': 40, 'pp.caption': 60, 'pp.shareText': 120, 'map.start': 18, 'map.end': 18, 'banner.gate': 32, 'banner.gates': 32,
};
