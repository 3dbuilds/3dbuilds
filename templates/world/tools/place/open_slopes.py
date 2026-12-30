"""Let the traveler walk up steeper bare rock.

The build blocks every cell steeper than 0.62 rise per metre (about 32 degrees). Real slickrock is walked up to about
40 degrees, and players hit an invisible wall on smooth, open slopes that plainly look climbable. This opens blocked
cells whose slope is between that limit and LIMIT, but only away from anything blocked for another reason (fins,
cliff tops, buildings, the map edge, the footbridge), and never where the height drops sharply nearby.

    python3 tools/place/open_slopes.py <place dir> [--dry]
"""
import json
import os
import sys

import numpy as np

from open_slivers import SLOPE, _dilate, _range

LIMIT = 0.84      # rise over run, about 40 degrees
CLEAR = 3         # cells (1.5 m) away from anything blocked for a reason other than its slope
DROP = 3.5        # metres of height range within 2 cells; more is a ledge and stays closed


def open_slopes(walk, height, cell, keep=None):
    gy, gx = np.gradient(height, cell)
    slope = np.hypot(gx, gy)
    blocked = ~walk
    hard = blocked & (slope < SLOPE)             # blocked though not steep: fins, buildings, edges
    hard[[0, -1], :] = True; hard[:, [0, -1]] = True
    near_hard = _dilate(hard, CLEAR)
    opened = blocked & (slope >= SLOPE) & (slope < LIMIT) & ~near_hard & (_range(height, 2) < DROP)
    opened &= _dilate(walk, 6)                   # only next to ground that is already walkable: no islands
    if keep is not None:
        opened &= ~keep
    return walk | opened, opened


def main():
    place = sys.argv[1]
    m = json.load(open(os.path.join(place, "manifest.json")))
    h = m["heightmap"]
    nx, ny, cell = h["nx"], h["ny"], h["cell"]
    walk = np.fromfile(os.path.join(place, h["walk"]), dtype=np.uint8).reshape(ny, nx).astype(bool)
    height = np.fromfile(os.path.join(place, h["file"]), dtype=np.float32).reshape(ny, nx).astype(np.float64)
    xs = h["originX"] + np.arange(nx) * cell
    zs = h["originZ"] - np.arange(ny) * cell
    gx, gz = np.meshgrid(xs, zs)
    keep = np.zeros_like(walk)
    b = m["pois"].get("bridge")
    if b:
        keep |= np.hypot(gx - b["position"][0], gz - b["position"][2]) < b["halfLength"] + 4.0
    new, opened = open_slopes(walk, height, cell, keep)
    print(f"opened {int(opened.sum())} cells ({opened.sum() * cell * cell:.0f} m2); walkable {int(walk.sum())} -> {int(new.sum())}")
    if "--dry" not in sys.argv:
        new.astype(np.uint8).tofile(os.path.join(place, h["walk"]))
    return opened


if __name__ == "__main__":
    main()
