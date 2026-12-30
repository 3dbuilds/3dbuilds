// The save of this game, under the name and with the server from its game.json (settings.js). How it is kept: save-store.js; what is in it: save-data.js
import { BRAND, KEYS } from './brand.js';
import { openSave, spotIn } from './save-store.js';

/** world.js tells the landmark, so it loads that part first */
export const savedSpot = (id, land) => spotIn(KEYS.save, id, land);
export const createSave = () => openSave({ key: KEYS.save, api: BRAND.api });
