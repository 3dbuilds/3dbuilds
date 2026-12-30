// Whose game this is. Nothing to change here: it all comes from the game's own game.json (settings.js says what can stand in it).
import own from '@game/game.json';
import { keepMotionAs } from './drive-feel.js';
import { settings } from './settings.js';

export const { BRAND, KEYS, game } = settings(own);
keepMotionAs(KEYS.motion);
