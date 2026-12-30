// The place that is played: the game's own place.js. The engine is made for several places in one game; the template has one.
import { game } from '../brand.js';

export const landmarkNo = (n) => `No. ${String(n).padStart(3, '0')}`;
export const LANDMARKS = [{ key: game.slug, stamp: game.id, open: true, img: game.cover, play: './', load: () => import('@game/place.js') }];
export const pickLandmark = () => LANDMARKS[0];
