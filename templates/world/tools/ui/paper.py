"""The paper behind the words (cards, speech, the statistics question): one sheet of old field-notebook paper with worn,
uneven edges, cut into nine by CSS border-image, so it fits a box of any size. Two sheets: a full one and a strip.
Run: Blender's Python has numpy:  blender -b -P tools/ui/paper.py   ->  game/public/ui/paper.webp
"""
import os, struct, subprocess, zlib
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "game/public/ui")
rng = np.random.default_rng(1906)


def noise(h, w, cell):
    """smooth value noise, cells of `cell` pixels"""
    gh, gw = int(h / cell) + 3, int(w / cell) + 3
    g = rng.random((gh, gw))
    y, x = np.arange(h) / cell, np.arange(w) / cell
    yi, xi = y.astype(int), x.astype(int)
    fy, fx = y - yi, x - xi
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    fy, fx = fy[:, None], fx[None, :]
    a, b = g[yi][:, xi], g[yi][:, xi + 1]
    c, d = g[yi + 1][:, xi], g[yi + 1][:, xi + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def fbm(h, w, cell, octaves=4):
    out, amp, total = np.zeros((h, w)), 1.0, 0.0
    for _ in range(octaves):
        out += amp * noise(h, w, max(cell, 1.01)); total += amp; amp *= 0.5; cell /= 2
    return out / total


def sheet(w, h, margin):
    y, x = np.mgrid[0:h, 0:w].astype(float)
    edge = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))            # distance to the edge
    # corners a little rounded by wear
    cx, cy = np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y)
    r = 16.0
    corner = (cx < r) & (cy < r)
    edge = np.where(corner, r - np.hypot(r - cx, r - cy), edge)
    wear = 2.0 + 9.0 * fbm(h, w, 46, 3) ** 1.6 + 4.0 * fbm(h, w, 9, 3)
    a = np.clip((edge - wear) / 1.6 + 0.5, 0, 1)                                     # the uneven, slightly furry edge
    inside = np.clip(edge - wear, 0, None)

    base = np.array([226, 208, 172], float)
    tone = (fbm(h, w, 190, 4) - 0.5) * 30 + (fbm(h, w, 30, 3) - 0.5) * 12           # damp clouds in the paper
    grain = (rng.random((h, w)) - 0.5) * 7 + (noise(h, w, 2.2) - 0.5) * 9
    img = base[None, None, :] + (tone + grain)[:, :, None] * np.array([1.0, 1.02, 1.12])
    # fibres: short, faint, lying every way
    fib = np.zeros((h, w))
    for _ in range(int(w * h / 900)):
        px, py, ang, ln = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, np.pi), rng.uniform(5, 17)
        bend = rng.uniform(-0.05, 0.05); v = rng.uniform(-1, 0.7)
        for k in range(int(ln)):
            ix, iy = int(px), int(py)
            if 0 <= ix < w and 0 <= iy < h:
                fib[iy, ix] += v
            px += np.cos(ang); py += np.sin(ang); ang += bend
    img += fib[:, :, None] * 7
    # browned towards the edge, as paper goes in a pocket, and a fine light line where the edge is worn thin
    brown = np.exp(-inside / 15.0) * 0.62 + np.exp(-inside / 70.0) * 0.25
    img = img * (1 - brown[:, :, None]) + np.array([150, 108, 66], float) * brown[:, :, None]
    thin = np.exp(-((inside - 1.4) / 1.3) ** 2) * 0.35
    img = img * (1 - thin[:, :, None]) + np.array([214, 186, 140], float) * thin[:, :, None]
    # a few age spots, and one soft fold
    for _ in range(int(w * h / 26000)):
        px, py, rad = rng.uniform(20, w - 20), rng.uniform(20, h - 20), rng.uniform(1.2, 4.2)
        s = np.exp(-(((x - px) ** 2 + (y - py) ** 2) / rad ** 2)) * rng.uniform(0.1, 0.32)
        img = img * (1 - s[:, :, None]) + np.array([146, 96, 54], float) * s[:, :, None]
    return np.dstack([np.clip(img, 0, 255), a * 255]).astype(np.uint8)


def save(img, name, q=82):
    h, w, _ = img.shape
    raw = b"".join(b"\0" + img[k].tobytes() for k in range(h))
    ch = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    png = os.path.join(OUT, name + ".png")
    with open(png, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)) + ch(b"IDAT", zlib.compress(raw, 9)) + ch(b"IEND", b""))
    subprocess.run(["cwebp", "-quiet", "-q", str(q), "-alpha_q", "90", png, "-o", os.path.join(OUT, name + ".webp")], check=True)
    os.remove(png)


os.makedirs(OUT, exist_ok=True)
save(sheet(960, 420, 40), "paper")
print("paper.webp", os.path.getsize(os.path.join(OUT, "paper.webp")))
