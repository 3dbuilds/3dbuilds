// What stands on the land, laid out once when it is cut (tools/long/cut_long.mjs), not in the game. The same every time. Where trees and grass grow is said in change.json.
import { readFileSync } from 'node:fs';
import { grows } from '#engine/country/stretches.js';

const { stretches, water } = JSON.parse(readFileSync(new URL('../change.json', import.meta.url), 'utf8')).level;
const grove = (x, z) => 0.5 + 0.5 * Math.sin(x / 58 + 1.3) * Math.cos(z / 71 - 0.4); const wet = (x, z, y) => Boolean(water) && y < water.altitude + 1.5 && Math.hypot(x - water.at[0], z - water.at[1]) < water.size;
export default function things({ squares, random, near, high, add }) {
  const spot = () => { const [x, z] = squares[Math.floor(random() * squares.length)]; return [x + random() * 16, z + random() * 16]; };
  for (let n = 0; n < 420; n++) { const [x, z] = spot(); const y = high(x, z); if (near(x, z) < 9 || wet(x, z, y) || grove(x, z) < random() * 0.95 || !grows(stretches, 'trees', y, random, 60)) continue; add('tree', x, z, 6 + random() ** 1.4 * 11); }
  for (let n = 0; n < 110; n++) { const [x, z] = spot(); if (near(x, z) < 6.5 || wet(x, z, high(x, z))) continue; add('stone', x, z, 0.35 + random() ** 2.4 * 2.4); }
  for (let n = 0; n < 15000; n++) { const [x, z] = spot(); const d = near(x, z); const y = high(x, z); if (d < 3.4 || d > 17 || random() < (d - 3) / 18 || wet(x, z, y) || !grows(stretches, 'grass', y, random, 8)) continue; if (0.5 + 0.5 * Math.sin(x * 0.31 + 1.7 * Math.sin(z * 0.23)) * Math.cos(z * 0.37) < random() * 0.6) continue; add('grass', x, z, (0.7 + random()) * (d < 4.4 ? 0.55 : 1)); }
}
export function forest({ box: [x0, z0, x1, z1], random, high, add }) { for (let n = 0; n < 9000; n++) { const x = x0 + 70 + random() * (x1 - x0 - 140); const z = z0 + 70 + random() * (z1 - z0 - 140); const y = high(x, z); if (wet(x, z, y) || grove(x, z) < random() * 1.25 || !grows(stretches, 'trees', y, random, 60)) continue; add(x, z, 8 + random() ** 1.4 * 11); } }
