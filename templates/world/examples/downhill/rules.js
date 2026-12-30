// What may be changed about this game without code, and within which limits. engine/src/change.js explains the format.
// What covers the land at which height and the lake are among it, but the land has to be cut again after a change. The road and the mountain are not: they are made from the files in land/, see land/README.md
import { color, group, longRules, number } from '#engine/country/rules.js';

export const { rules, check } = longRules({ people: ['w1', 'm3'], vehicle: group({
  frame: color('colour of the frame'), fork: color('colour of the fork'), speed: number(3.5, 9, 'metres a second on level ground; 6 is 22 km/h'),
}, 'the bicycle') });

export const texts = {
  'app.title': 40, 'place.title': 32, 'place.landmark': 32, 'place.trail': 48, 'intro.line': 90, 'hint.turnback': 90, 'tasks.intro': 140, 'objective.gates': 48, 'objective.end': 48, 'press.end': 24, 'stamp.park': 24, 'stamp.name': 24, 'ending.title': 32, 'ending.text': 160, 'pp.where': 40, 'pp.caption': 60, 'pp.shareText': 120, 'map.start': 18, 'map.end': 18, 'banner.gate': 32, 'banner.gates': 32,
};
