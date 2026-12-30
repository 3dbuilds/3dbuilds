"""Pack a built place for the web: the site's CDN does not compress .glb or .bin files, so we do it ahead of time.

- every .glb gets a gzip sibling (<name>.glb.gz); meshopt data still shrinks by a quarter to a half
- walk.bin -> walk.bin.gz (a 0/1 grid: a few kilobytes)
- height.bin -> height.q.gz: heights quantised to 2 mm, delta coded along the grid, split into byte planes, gzipped
  (2.5 MB -> about 0.65 MB); the manifest's heightmap.packed tells the game how to read it back
The game fetches the packed file when the browser can decompress (DecompressionStream) and the plain one otherwise.
  python3 pack.py <place dir>
"""
import gzip
import json
import os
import sys

import numpy as np

STEP = 0.002


def gz(path, data):
    with open(path, "wb") as f:
        f.write(gzip.compress(data, 9, mtime=0))
    return os.path.getsize(path)


def main(place):
    m = json.load(open(os.path.join(place, "manifest.json")))
    h = m["heightmap"]
    total0 = total1 = 0
    for name in sorted(os.listdir(place)):
        p = os.path.join(place, name)
        if name.endswith(".glb") and not name.endswith("-mh.glb"):
            a = os.path.getsize(p); b = gz(p + ".gz", open(p, "rb").read())
            total0 += a; total1 += b
            print(f"{name}: {a // 1024}K -> {b // 1024}K")
    walk = os.path.join(place, h["walk"])
    a = os.path.getsize(walk); b = gz(walk + ".gz", open(walk, "rb").read()); total0 += a; total1 += b
    print(f"{h['walk']}: {a // 1024}K -> {b // 1024}K")
    hb = np.fromfile(os.path.join(place, h["file"]), dtype=np.float32)
    lo = float(hb.min())
    q = np.round((hb.astype(np.float64) - lo) / STEP).astype(np.int64)
    d = np.diff(q, prepend=0)
    z = ((d << 1) ^ (d >> 63)).astype(np.uint32)              # zigzag: small signed steps -> small numbers
    planes = int(max(1, (int(z.max()).bit_length() + 7) // 8))
    data = b"".join(((z >> (8 * k)) & 255).astype(np.uint8).tobytes() for k in range(planes))
    b = gz(os.path.join(place, "height.q.gz"), data)
    a = os.path.getsize(os.path.join(place, h["file"])); total0 += a; total1 += b
    print(f"{h['file']}: {a // 1024}K -> height.q.gz {b // 1024}K (max error {STEP / 2 * 1000:.0f} mm)")
    h["packed"] = {"file": "height.q.gz", "walk": h["walk"] + ".gz", "lo": lo, "step": STEP, "planes": planes,
                   "models": "gz"}
    with open(os.path.join(place, "manifest.json"), "w") as f:
        json.dump(m, f, ensure_ascii=False, separators=(",", ":"))
    print(f"total {total0 // 1024}K -> {total1 // 1024}K")


if __name__ == "__main__":
    main(sys.argv[1])
