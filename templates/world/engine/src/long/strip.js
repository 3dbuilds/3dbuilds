// The ground one walks on, for a long way: asked like Heightmap (world.js), answered from the blocks that are here. Where none is, the coarse sheet
// gives the height and nobody can walk.
import { Heightmap } from '../world.js';
import { BIG, STEP } from './cut.js';
import { SIDE } from './pack.js';
import { goes } from '../steep.js';

export class StripMap extends Heightmap {
  /** coarse: a Heightmap of the whole land, for the map and for where no block is */
  constructor(coarse) { super({ nx: coarse.nx, ny: coarse.ny, cell: coarse.cell, originX: coarse.originX, originZ: coarse.originZ }, coarse.height, coarse.walk); this.chart = coarse; this.tiles = new Map(); this.solidOf = new Map(); }

  add(k, squares, high, walk) { squares.forEach(([i, j], n) => this.tiles.set(i * 65536 + j, { k, high, walk, at: n * SIDE * SIDE })); }

  drop(k) { for (const [key, t] of this.tiles) if (t.k === k) this.tiles.delete(key); for (const [cell, b] of this.solidOf.get(k) || []) { const l = this.blocks.get(cell).filter((q) => q !== b); if (l.length) this.blocks.set(cell, l); else this.blocks.delete(cell); } this.solidOf.delete(k); }

  // what stands in the way belongs to a block, and goes with it. boxes: [[x, z, halfWidth, halfDepth, yaw], …]; ahead of time, it may take a while
  boxes(boxes) { const m = Object.create(Heightmap.prototype); m.blocks = new Map(); for (const b of boxes) m.block(...b); return m.blocks; }

  /** cells: what boxes() made for block k */
  addBoxes(k, cells) { this.blocks ||= new Map(); const list = this.solidOf.get(k) || []; for (const [cell, l] of cells) { const had = this.blocks.get(cell); if (had) had.push(...l); else this.blocks.set(cell, [...l]); for (const b of l) list.push([cell, b]); } this.solidOf.set(k, list); }

  tile(x, z) { return this.tiles.get(Math.floor(x / BIG) * 65536 + Math.floor(z / BIG)); }

  /** Is the ground at this point here, finely? */
  here(x, z) { return this.tiles.has(Math.floor(x / BIG) * 65536 + Math.floor(z / BIG)); }

  sample(x, z) {
    const t = this.tile(x, z); if (!t) return this.chart.sample(x, z);
    const fi = (x - Math.floor(x / BIG) * BIG) / STEP; const fj = (z - Math.floor(z / BIG) * BIG) / STEP; const i = Math.min(SIDE - 2, Math.floor(fi)); const j = Math.min(SIDE - 2, Math.floor(fj)); const u = fi - i; const v = fj - j; const n = t.at + j * SIDE + i; const h = t.high;
    return (h[n] * (1 - u) + h[n + 1] * u) * (1 - v) + (h[n + SIDE] * (1 - u) + h[n + SIDE + 1] * u) * v;
  }

  walkable(x, z) {
    const t = this.tile(x, z); if (!t || this.solid(x, z)) return false;
    return goes(t.walk[t.at + Math.round((z - Math.floor(z / BIG) * BIG) / STEP) * SIDE + Math.round((x - Math.floor(x / BIG) * BIG) / STEP)], this.steep);
  }
}
