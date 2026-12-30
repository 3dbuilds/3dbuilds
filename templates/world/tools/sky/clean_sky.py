"""Takes smoke or dust near the horizon out of a sky made by make_sky.py: the marked stretch is filled from the clean sky left and right of it.

    Blender -b --python-exit-code 1 --python tools/sky/clean_sky.py -- <name> <work dir with the pngs> <out dir> <from>:<to>:<up> ...

from, to: degrees along the horizon from the left edge of the picture (to may go past 360); up: how many degrees above the horizon it reaches
"""
import subprocess, sys
import bpy  # noqa: F401  (Blender's python has numpy)
import numpy as np

name, work, out, *spans = sys.argv[sys.argv.index('--') + 1:]; rng = np.random.default_rng(11)
for tag, W in (('high', 8192), ('mid', 4096), ('low', 2048)):
    H = W // 4; raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{work}/{name}-{tag}.png', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(H, W, 3).astype(np.float32); done = a.copy()
    for span in spans:
        x0, x1, up = (float(v) for v in span.split(':')); c0, c1 = round(x0 / 360 * W), round(x1 / 360 * W); n = c1 - c0; m = max(8, round(W * 3 / 360))
        r0 = max(0, H - round((up + 3) / 90 * H)); rows = np.arange(r0, H); take = lambda c: done[r0:, np.arange(c, c + m) % W]                       # the clean sky beside it, 3 degrees wide
        left, right = take(c0 - m), take(c1); half = m // 2
        l, r = left.mean(1), right.mean(1); sl = (left[:, half:].mean(1) - left[:, :half].mean(1)) / half; sr = (right[:, half:].mean(1) - right[:, :half].mean(1)) / half
        soft = np.hanning(2 * max(2, H // 200) + 1); soft /= soft.sum(); smooth = lambda v: np.stack([np.convolve(np.pad(v[:, c], len(soft) // 2, mode='edge'), soft, 'valid') for c in range(3)], 1)
        l, r, sl, sr = (smooth(v)[:, None, :] for v in (l, r, sl, sr))
        w = n + m; t = ((np.arange(n) + half + .5) / w)[None, :, None]                                                                             # a smooth curve from the middle of one side to the middle of the other
        fill = (2 * t**3 - 3 * t**2 + 1) * l + (t**3 - 2 * t**2 + t) * w * sl + (-2 * t**3 + 3 * t**2) * r + (t**3 - t**2) * w * sr
        edge = np.clip(np.minimum(np.arange(n) + .5, n - np.arange(n) - .5) / (n * .12), 0, 1); el = (H - rows - .5) / H * 90; high = np.clip((up + 3 - el) / 3, 0, 1)
        k = (edge * edge * (3 - 2 * edge))[None, :, None] * (high * high * (3 - 2 * high))[:, None, None]; cols = np.arange(c0, c1) % W
        done[r0:, cols] = done[r0:, cols] * (1 - k) + fill * k
        done[r0:, cols] = np.where(k > 0, np.floor(done[r0:, cols] + rng.random((len(rows), n, 1))), done[r0:, cols])
    b = np.clip(done, 0, 255).astype(np.uint8); png = f'{work}/{name}-{tag}-clean.png'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-i', '-', png], input=b.tobytes(), check=True)
    subprocess.run(['cwebp', '-quiet', '-q', '96' if tag != 'high' else '94', '-m', '6', '-sharp_yuv', png, '-o', f'{out}/{name}-{tag}.webp'], check=True)
    print('CLEAN', name, tag, 'changed', int((np.abs(b.astype(int) - a.astype(int)).max(2) > 3).sum()), 'pixels', flush=True)
