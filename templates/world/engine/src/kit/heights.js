// Fine heights before anything is set down. On a long road the engine brings the ground in blocks, one after the other; by its coarse heights stones and grass lie up to a metre too deep or hang in the air.
import { cut } from '../long/cut.js';
import { openLong } from '../long/scene.js';
/** url: the folder of the place; road: game/land/road.json. Reads every block of the road (about 45 kB each, which the browser keeps for the engine): for roads of some kilometres. Longer ones need it stretch by stretch: only, the numbers of the blocks to read */
export async function fineHeights({ url, road, low, only = null }) {
  const long = await openLong({ url: `${url}long/`, road, low }); const { blocks } = cut(road.road, road);
  await Promise.all(blocks.map(async (b, k) => { if (only && !only.includes(k)) return; const raw = await long.get(`${k}.bin`); const d = await long.ask({ what: 'block', k, buffer: raw }, [raw]); long.heightmap.add(k, b.squares, d.high, d.walk); })); long.worker.terminate(); return long.heightmap;
}
