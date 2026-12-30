"""Turns a photographed sky (Poly Haven "puresky", CC0, 8K equirectangular HDR) into what the game loads.

    Blender -b --python-exit-code 1 --python tools/sky/make_sky.py -- <file.hdr> <name> <out dir> <work dir> [dusk]

- finds the sun, writes down where it stands, and takes its disc out (the game draws its own, where its light comes from)
- scales the brightness so that the light the sky gives a flat ground is the same for every sky
- writes the upper half in three sizes as 8-bit pictures of c / (1 + c) with the sRGB curve, with a little noise against
  bands, for cwebp; and <name>.json with the sun's place
"""
import json, os, subprocess, sys
import bpy
import numpy as np

src, name, out, work, *more = sys.argv[sys.argv.index('--') + 1:]; dusk = 'dusk' in more      # dusk: the sun is below the horizon
LEVEL = 0.32                                                   # mean radiance of the sky over a flat ground, in the game's units
img = bpy.data.images.load(src); w, h = img.size
px = np.empty(w * h * 4, dtype=np.float32); img.pixels.foreach_get(px)
top = px.reshape(h, w, 4)[h // 2:, :, :3][::-1].astype(np.float32)          # row 0 = straight up, last row = horizon
del px; H = h // 2
lum = lambda a: a @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
el = (1 - (np.arange(H) + 0.5) / H) * np.pi / 2; az = (np.arange(w) + 0.5) / w * 2 * np.pi

# ---- the sun: the brightest spot of a picture made 16 times smaller, then the middle of the bright pixels around it
L = lum(top); s = L.reshape(H // 16, 16, w // 16, 16).mean((1, 3)); r0, c0 = np.unravel_index(np.argmax(s), s.shape)
rows = np.arange(max(0, r0 * 16 - 60), min(H, r0 * 16 + 76)); cols = (np.arange(c0 * 16 - 60, c0 * 16 + 76)) % w
box = L[np.ix_(rows, cols)]; bright = np.where(box > box.max() * 0.4, box, 0)
sr = float((bright.sum(1) * rows).sum() / bright.sum()); sc = float((bright.sum(0) * np.arange(len(cols))).sum() / bright.sum()) + c0 * 16 - 60
sun_el = float((1 - (sr + 0.5) / H) * np.pi / 2); sun_az = float(((sc + 0.5) / w * 2 * np.pi) % (2 * np.pi))

if dusk:                                                       # where the horizon glows, a few degrees under it
    glow = L[-(H * 5 // 90):].mean(0); f = np.fft.rfft(glow); f[4:] = 0; sun_az = float((np.argmax(np.fft.irfft(f, w)) + 0.5) / w * 2 * np.pi); sun_el = float(np.radians(-4))

# ---- take the disc and its flare out: inside `cut` degrees every ring gets the colour of the ring at the edge, a little brighter inward
CE, SE = np.cos(el)[:, None], np.sin(el)[:, None]
cut = 0.0
if not dusk:
    ang = np.degrees(np.arccos(np.clip(SE * np.sin(sun_el) + CE * np.cos(sun_el) * np.cos(az[None, :] - sun_az), -1, 1))).astype(np.float32)
    prof = np.array([np.median(L[(ang >= a) & (ang < a + 0.25)]) if ((ang >= a) & (ang < a + 0.25)).any() else np.nan for a in np.arange(0, 12, 0.25)])
    steep = [i * 0.25 for i in range(2, 40) if prof[i] > prof[i + 4] * 1.9]; cut = float(np.clip((max(steep) if steep else 0) + 0.75, 1.5, 4.0))
    ring = (ang >= cut) & (ang < cut + 0.6); edge = np.median(top[ring], 0); k = np.clip((cut + 0.6 - ang) / 0.6, 0, 1)[..., None]
    inner = edge[None, None, :] * (1 + 0.55 * np.clip(1 - ang / cut, 0, 1)[..., None] ** 1.5)
    top = top * (1 - k) + np.minimum(inner, np.maximum(top, inner)) * k

# ---- one brightness for all: the light on a flat ground (radiance weighted with sin(el), and cos(el) for the size of the pixel)
wgt = (np.sin(el) * np.cos(el))[:, None]; mean = float((lum(top) * wgt).sum() / (wgt.sum() * w)); top *= LEVEL / mean
L = lum(top); top *= np.where(L > 5, (5 + 5 * (1 - np.exp(-(np.maximum(L, 5) - 5) / 5))) / np.maximum(L, 1e-6), 1)[..., None]      # the glare round the sun levels off
L = lum(top); stat = [round(float(np.percentile(L, q)), 3) for q in (1, 50, 99, 100)]

rng = np.random.default_rng(7); os.makedirs(out, exist_ok=True); os.makedirs(work, exist_ok=True); sizes = {}
for tag, W in (('high', 8192), ('mid', 4096), ('low', 2048)):
    f = w // W; a = top if f == 1 else top.reshape(H // f, f, w // f, f, 3).mean((1, 3))
    e = a / (1 + a); e = np.where(e <= 0.0031308, e * 12.92, 1.055 * np.power(np.maximum(e, 1e-8), 1 / 2.4) - 0.055)
    b = np.clip(np.floor(e * 255 + rng.random(e.shape[:2])[..., None]), 0, 255).astype(np.uint8)
    png = f'{work}/{name}-{tag}.png'; webp = f'{out}/{name}-{tag}.webp'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{b.shape[1]}x{b.shape[0]}', '-i', '-', png], input=b.tobytes(), check=True)
    subprocess.run(['cwebp', '-quiet', '-q', '96' if tag != 'high' else '94', '-m', '6', '-sharp_yuv', png, '-o', webp], check=True); sizes[tag] = os.path.getsize(webp)
json.dump({'sun': [round(np.degrees(sun_az), 2), round(np.degrees(sun_el), 2)]}, open(f'{work}/{name}.json', 'w'))
print('SKY', name, 'sun az %.1f el %.1f' % (np.degrees(sun_az), np.degrees(sun_el)), 'cut %.2f' % cut, 'lum', stat, {k: f'{v // 1024} KB' for k, v in sizes.items()}, flush=True)
