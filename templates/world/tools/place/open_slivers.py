"""Open thin false walls in a place's walk mask.

The walk mask blocks every cell steeper than the slope limit. On the sand flats and slickrock that also catches small
banks and ridges only a metre or two high, drawn as one- or two-cell lines across ground that plainly looks walkable:
the player stops at an invisible wall. This keeps every wide blocked area (fins, cliffs, the map edge, buildings) and
every real drop, and opens only steep lines that are thin AND low: at most THIN cells across, with less than STEP
metres of height between their highest and lowest neighbour.

For a built place:  python3 open_slivers.py <place dir> [--dry]
"""
import json
import os
import sys

import numpy as np

SLOPE = 0.62      # the build's slope limit (rise over run)
THIN = 2          # cells; a blocked line this thin or thinner can be a false wall
STEP = 1.3        # metres of height range around the cell; more is a real drop and stays closed


def _shift(a, dj, di, fill):
    out = np.full_like(a, fill)
    ny, nx = a.shape
    out[max(0, dj):ny + min(0, dj), max(0, di):nx + min(0, di)] = a[max(0, -dj):ny + min(0, -dj), max(0, -di):nx + min(0, -di)]
    return out


def _erode(m, n):
    for _ in range(n):
        r = m.copy()
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                r &= _shift(m, dj, di, True)
        m = r
    return m


def _dilate(m, n):
    for _ in range(n):
        r = m.copy()
        for dj in (-1, 0, 1):
            for di in (-1, 0, 1):
                r |= _shift(m, dj, di, False)
        m = r
    return m


def _range(h, n):
    hi, lo = h.copy(), h.copy()
    for dj in range(-n, n + 1):
        for di in range(-n, n + 1):
            s = _shift(h, dj, di, np.nan)
            hi = np.fmax(hi, s)
            lo = np.fmin(lo, s)
    return hi - lo


def open_slivers(walk, height, cell, keep=None):
    """walk: bool grid (True = walkable); height: float grid in metres; keep: bool grid of cells never to open."""
    blocked = ~walk
    thick = _dilate(_erode(blocked, THIN // 2 + 1), THIN // 2 + 1) & blocked
    gy, gx = np.gradient(height, cell)
    steep = np.hypot(gx, gy) >= SLOPE
    low = _range(height, 2) < STEP
    opened = blocked & ~thick & steep & low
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
    if b:                                          # the closed strips beside the footbridge stay closed
        keep |= np.hypot(gx - b["position"][0], gz - b["position"][2]) < b["halfLength"] + 4.0
    new, opened = open_slivers(walk, height, cell, keep)
    print(f"opened {int(opened.sum())} cells ({opened.sum() * cell * cell:.0f} m2); walkable {int(walk.sum())} -> {int(new.sum())}")
    if "--dry" not in sys.argv:
        new.astype(np.uint8).tofile(os.path.join(place, h["walk"]))
    return opened


if __name__ == "__main__":
    main()
