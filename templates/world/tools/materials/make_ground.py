"""Photographed ground out of CC0 sets of pictures (colour, normal, arm; 2K, as Poly Haven gives them). For Blender's python, which has numpy:
    Blender -b --python-exit-code 1 --python make_ground.py -- <settings.json> <folder with the pictures> <out dir>        needs ffmpeg and cwebp
settings: { "sets": [{ "name", "colour": how its colour file is called (diff, col), "even": 0 … 1, how far large light and dark is evened out, and one of
    "to": [colour, share of its own colour that stays, brightness to go by]        one kind of ground
    "grass": [two colours the patches change between], "stone": colour             grass with stone in it: what has more green than blue is the grass
    "cap": brightness above which stones are held back: a few large white ones would show the repeat }] }
One picture under the other, in that order. ground-*.webp: colour, all equally bright; ground-relief.webp: normal x, normal y, roughness."""
import json, subprocess, sys
import bpy  # noqa: F401
import numpy as np
plan, src, out = sys.argv[sys.argv.index('--') + 1:]; SETS = json.load(open(plan))['sets']
def read(f, s): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{src}/{f}', '-vf', f'scale={s}:{s}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout, np.uint8).reshape(s, s, 3).astype(np.float32) / 255
hexes = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) ** 2.2
def soft(a, r):                                                # average over a wide window, going on over the edges as the pictures do
    f = np.fft.rfft2(a); y = np.fft.fftfreq(a.shape[0])[:, None]; x = np.fft.rfftfreq(a.shape[1])[None]; return np.fft.irfft2(f * np.exp(-2 * (np.pi * r) ** 2 * (x * x + y * y)), a.shape)
S = 1024; cols = []; rels = []
for q in SETS:
    name, col, even = q['name'], q['colour'], q['even']
    c = read(f'{name}_{col}_2k.jpg', S) ** 2.2
    if 'cap' in q: b = c.mean(-1, keepdims=True); c = c * np.minimum(1, (q['cap'] / np.maximum(b, 1e-3)) ** 0.85)
    L = c @ np.array([.2126, .7152, .0722], np.float32)
    if 'grass' in q:
        g = np.clip((c[..., 1] - 1.25 * c[..., 2]) / (c[..., 1] + 1e-3) * 1.7 - 0.25, 0, 1); g = soft(g, 1.2).clip(0, 1)[..., None]; lg = (L[..., None] * g).sum() / g.sum(); ls = (L[..., None] * (1 - g)).sum() / (1 - g).sum()
        dry = L[..., None] / lg; dry = 1 + (dry - 1) * 1.15; tone, redder = map(hexes, q['grass']); w = soft(L, 40); w = ((w - w.min()) / (w.max() - w.min()))[..., None]; c = g * dry * (tone * w + redder * (1 - w)) + (1 - g) * (L[..., None] / ls) * hexes(q['stone'])
    else: to, own, by = q['to']; c = own * c + (1 - own) * L[..., None] * hexes(to) / by
    L = c @ np.array([.2126, .7152, .0722], np.float32); wide = soft(L, S / 7); c = c * ((L.mean() / np.maximum(wide, 1e-3)) ** even)[..., None]     # large light and dark evened out: the repeat would show
    goal = 0.25; c = c * goal / (c @ np.array([.2126, .7152, .0722], np.float32)).mean(); cols.append(np.clip(c, 0, 1) ** (1 / 2.2))
    print(name, 'mean', (c.mean((0, 1)) ** (1 / 2.2) * 255).round(), flush=True)
    n = read(f'{name}_nor_gl_2k.jpg', S); arm = read(f'{name}_arm_2k.jpg', S); rels.append(np.stack([n[..., 0], n[..., 1], arm[..., 1]], -1))
def write(a, name, size, q):
    a = (np.concatenate(a) * 255 + 0.5).clip(0, 255).astype(np.uint8); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{S}x{a.shape[0]}', '-i', '-', f'{out}/{name}.png'], input=a.tobytes(), check=True)
    subprocess.run(['cwebp', '-quiet', '-sharp_yuv', '-m', '6', '-q', str(q), '-resize', str(size), str(size * len(SETS)), f'{out}/{name}.png', '-o', f'{out}/{name}.webp'], check=True)
write(cols, 'ground-high', 1024, 62); write(cols, 'ground-low', 512, 55); write(rels, 'ground-relief', 1024, 60)
