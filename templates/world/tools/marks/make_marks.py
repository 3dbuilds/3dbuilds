# The picture of all marks (game/src/marks.js): 4 x 4 cells, red = how strong the mark is, green and blue = its slope (0.5 is level).
# The streaks and damp come from photographs (ambientCG, CC0: see the list below); prints, tyres and tracks are drawn here from numbers.
#   Blender --background --python tools/marks/make_marks.py -- <folder with the unpacked ambientCG sets> <out.png> [cell pixels]
import bpy, numpy as np, os, sys, glob
src, out = sys.argv[sys.argv.index('--') + 1:][:2]; rest = sys.argv[sys.argv.index('--') + 3:]; N = int(rest[0]) if rest else 512
rng = np.random.default_rng(7)

def load(name, kind):
    f = glob.glob(os.path.join(src, name, f'*_{kind}.jpg')); assert f, (name, kind)
    im = bpy.data.images.load(f[0]); im.colorspace_settings.name = 'Non-Color'; a = np.empty(len(im.pixels), np.float32); im.pixels.foreach_get(a)
    return a.reshape(im.size[1], im.size[0], im.channels)[..., 0]              # row 0 is the bottom
def size(a, h=N, w=N):                                                         # box filter down, then linear
    while a.shape[0] >= 2 * h and a.shape[1] >= 2 * w: a = a[:a.shape[0] // 2 * 2, :a.shape[1] // 2 * 2]; a = (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    y = np.linspace(0, a.shape[0] - 1, h); x = np.linspace(0, a.shape[1] - 1, w); y0 = np.floor(y).astype(int); x0 = np.floor(x).astype(int); y1 = np.minimum(y0 + 1, a.shape[0] - 1); x1 = np.minimum(x0 + 1, a.shape[1] - 1); fy = (y - y0)[:, None]; fx = (x - x0)[None]
    return (a[y0][:, x0] * (1 - fx) + a[y0][:, x1] * fx) * (1 - fy) + (a[y1][:, x0] * (1 - fx) + a[y1][:, x1] * fx) * fy
def blur(a, r, wrap_y=False):
    k = np.exp(-0.5 * (np.arange(-3 * int(np.ceil(r)), 3 * int(np.ceil(r)) + 1) / r) ** 2); k /= k.sum(); p = len(k) // 2
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, p, mode='edge'), k, 'valid'), 1, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, p, mode='wrap' if wrap_y else 'edge'), k, 'valid'), 0, a)
def noise(cells, octaves=5, wrap_y=True, ay=1.0):                               # value noise, repeats up and down
    a = np.zeros((N, N)); amp = 1.0; tot = 0
    for o in range(octaves):
        cy = max(1, int(round(cells * ay))) * 2 ** o; cx = cells * 2 ** o; g = rng.random((cy + 1, cx + 1));
        if wrap_y: g[-1] = g[0]
        y = np.linspace(0, cy, N, endpoint=False); x = np.linspace(0, cx, N, endpoint=False); y0 = y.astype(int); x0 = x.astype(int); fy = y - y0; fx = x - x0; fy = (fy * fy * (3 - 2 * fy))[:, None]; fx = (fx * fx * (3 - 2 * fx))[None]
        a += amp * ((g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx) * (1 - fy) + (g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx) * fy); tot += amp; amp *= 0.5
    return a / tot
step = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
V, U = np.meshgrid((np.arange(N) + 0.5) / N, (np.arange(N) + 0.5) / N, indexing='ij')   # u to the right, v up (ahead)
fade_x = lambda w=0.08: step(0, w, U) * step(0, w, 1 - U)
fade_y = lambda w=0.06: step(0, w, V) * step(0, w, 1 - V)
cell = {}
def put(name, mask, height=None, wrap_y=False, depth=6.0):
    h = np.zeros((N, N)) if height is None else height; dx = np.gradient(h, axis=1); dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 if wrap_y else np.gradient(h, axis=0)
    # a slope that faces right (+u) gets more light from a sun on the right: the normal leans against the rise
    cell[name] = np.stack([np.clip(mask, 0, 1), np.clip(0.5 - dx * depth, 0, 1), np.clip(0.5 - dy * depth, 0, 1)], -1)

# ---- from photographs: opacity, a little stronger where the photograph is darker
def leak(name, keep=1.0):
    if not os.path.isdir(os.path.join(src, name)): print('no', name, '- a stand-in is drawn'); s = noise(30, 3, ay=0.1); return step(0.45, 0.7, s) * (V if name in ('Leaking001', 'Leaking003', 'Leaking006', 'Leaking015C', 'Leaking016C') else 1 - V)
    c = size(load(name, 'Color'))
    if not glob.glob(os.path.join(src, name, '*_Opacity.jpg')):                  # water on clean metal: the wet runs are the smooth part
        g = size(load(name, 'Roughness')); m = np.clip(1 - g / np.percentile(g, 75), 0, 1); return m / max(1e-3, np.percentile(m, 99)) * keep * 0.9
    o = size(load(name, 'Opacity')); m = o * (0.55 + 0.6 * (1 - c)); return m / max(1e-3, np.percentile(m, 99.5)) * keep
put('streaks', leak('Leaking001') * fade_x() * step(0, 0.03, 1 - V)); put('streaks2', leak('Leaking003') * fade_x() * step(0, 0.03, 1 - V))
put('damp', np.maximum(leak('Leaking007'), 0.0) * fade_x(0.1)); put('damp2', leak('Leaking008') * fade_x(0.1))
put('drip', leak('Leaking006') * fade_x(0.02)); put('runs', leak('Leaking015C') * fade_x() * step(0, 0.25, V)); put('drip2', leak('Leaking016C') * fade_x(0.15) * step(0, 0.3, V))

# ---- drawn
r = np.hypot(U - 0.5, V - 0.5) * 2; blob = noise(4, 5); fine = noise(40, 3)
put('stain', step(0.0, 0.42, (1 - r) * 0.9 + (blob - 0.5) * 1.5) * (0.55 + 0.45 * noise(9, 4)) * fade_x(0.15) * fade_y(0.15))
put('moss', step(0.45, 0.62, (1 - r) * 0.55 + blob * 0.55 + (fine - 0.5) * 0.5) * (0.6 + 0.4 * fine), blur(fine, 1.2), depth=3)
def crack():                                                                    # a few branching lines that wander
    d = np.full((N, N), 9.0); todo = [(0.5, 0.98, -1.57, 1.0, 1.0)]
    while todo:
        x, y, a, w, l = todo.pop(); n = int(150 * l)
        for i in range(n):
            a += rng.normal(0, 0.16); a += (-1.57 - a) * 0.03; x += np.cos(a) * 0.0066; y += np.sin(a) * 0.0066
            if not (0.04 < x < 0.96 and 0.03 < y < 0.98): break
            ww = 0.0042 * w * (1 - i / n) + 0.0009; ix = int(x * N); iy = int(y * N); q = 14; sl = np.s_[max(0, iy - q):iy + q, max(0, ix - q):ix + q]; d[sl] = np.minimum(d[sl], np.hypot(U[sl] - x, V[sl] - y) / ww)
            if w > 0.35 and rng.random() < 0.035: todo.append((x, y, a + rng.choice([-1, 1]) * rng.uniform(0.5, 1.1), w * 0.55, l * 0.5))
    return d
c = step(1.6, 0.4, crack()); put('crack', c + 0.18 * blur(c, 5), -blur(c, 1.0), depth=2.5)
def boots():                                                                    # eight single prints of a left boot, 4 across and 2 up, each 0.2 x 0.4 m: pits with a pushed-up rim, not drawings of soles
    K = 3; w, h = N // 4 * K, N // 2 * K; px = 0.2 / w; Y, X = np.meshgrid((np.arange(h) + 0.5) * px - 0.2, (np.arange(w) + 0.5) * px - 0.1, indexing='ij'); g = np.random.default_rng(11)
    def soft(size):                                                             # smooth random numbers -1..1 with bumps of about `size` metres
        c = g.random((int(0.4 / size) + 3, int(0.2 / size) + 3)); y = np.linspace(0, c.shape[0] - 1.01, h); x = np.linspace(0, c.shape[1] - 1.01, w); y0 = y.astype(int); x0 = x.astype(int); fy = y - y0; fx = x - x0; fy = (fy * fy * (3 - 2 * fy))[:, None]; fx = (fx * fx * (3 - 2 * fx))[None]
        return ((c[y0][:, x0] * (1 - fx) + c[y0][:, x0 + 1] * fx) * (1 - fy) + (c[y0 + 1][:, x0] * (1 - fx) + c[y0 + 1][:, x0 + 1] * fx) * fy) * 2 - 1
    t = 0.145 * np.sin(np.linspace(-np.pi / 2, np.pi / 2, 320)); half = np.interp(t, (-0.145, -0.10, -0.035, 0.02, 0.07, 0.145), (0.034, 0.036, 0.031, 0.040, 0.047, 0.040)); half = np.convolve(np.pad(half, 12, mode='edge'), np.ones(25) / 25, 'valid')
    ends = np.where(t > 0, np.maximum(0, t - 0.085) / 0.06, np.maximum(0, -t - 0.105) / 0.04); half = half * np.sqrt(np.clip(1 - ends ** 2, 0, 1)); mid = 0.008 * np.sin((t + 0.02) * 11)      # round toe and heel, bent a little inwards
    line = np.concatenate([np.stack([mid - half, t], 1), np.stack([mid + half, t], 1)]); away = np.full((h, w), 9.0)
    for q in line: away = np.minimum(away, np.hypot(X - q[0], Y - q[1]))
    sole = np.where((np.abs(X - np.interp(Y, t, mid)) < np.interp(Y, t, half, left=0, right=0)), -away, away)      # metres to the edge of the sole, inside negative
    sheet = np.zeros((N, N, 3)); sheet[..., 1:] = 0.5
    #          depth  wall   ragged tread  wind: how much is blown in, and from where        toe
    for n, (deep, wall, rough, tread, fill, wind, toe) in enumerate((
        (0.014, 0.007, 0.004, 0.30, 0.0, 0.0, 0.2), (0.012, 0.009, 0.006, 0.18, 0.0, 0.0, 0.5), (0.012, 0.013, 0.008, 0.0, 0.0, 0.0, 0.3), (0.010, 0.016, 0.010, 0.0, 0.0, 0.0, 0.6),
        (0.012, 0.012, 0.008, 0.0, 0.7, 0.6, 0.2), (0.011, 0.014, 0.009, 0.0, 0.8, 2.3, 0.4), (0.010, 0.013, 0.010, 0.0, 1.0, 4.2, 0.9), (0.007, 0.020, 0.012, 0.0, 0.5, 5.4, 0.3))):
        e = sole + rough * soft(0.05) + rough * 0.25 * soft(0.016); inside = step(wall * 0.6, -wall, e)
        ball = np.exp(-(((Y - 0.075) / 0.06) ** 2 + (X / 0.05) ** 2)); heel = np.exp(-(((Y + 0.105) / 0.04) ** 2 + (X / 0.04) ** 2)); floor = 0.75 + 0.3 * toe * ball + 0.25 * heel + 0.1 * soft(0.02)
        lugs = (0.5 + 0.5 * np.sin(Y * 270 + np.abs(X) * 110)) * step(0.012, 0.03, np.abs(Y + 0.04)) * step(-0.002, -0.012, e)
        keep = 1 - fill * step(-0.05, 0.05, X * np.cos(wind) + Y * 0.5 * np.sin(wind) + 0.02 * soft(0.04))
        rim = np.exp(-((e - wall * 0.9) / (wall * 0.8)) ** 2) * (0.55 + 0.45 * soft(0.03)) * (0.6 + 0.4 * keep)
        z = deep * (-inside * floor * keep - tread * inside * lugs + 0.32 * rim); mask = inside * keep * (0.32 + 0.12 * tread * lugs) + 0.08 * np.exp(-((e + wall * 0.6) / (wall * 0.8)) ** 2) * keep
        edge = step(0, 0.02, np.minimum(np.minimum(X + 0.1, 0.1 - X), np.minimum(Y + 0.2, 0.2 - Y))); z = z * edge; dy, dx = np.gradient(z, px)
        one = np.stack([np.clip(mask * edge, 0, 1), np.clip(0.5 - dx * 0.5, 0, 1), np.clip(0.5 - dy * 0.5, 0, 1)], -1).reshape(h // K, K, w // K, K, 3).mean((1, 3))
        cx, cy = n % 4, n // 4; sheet[cy * h // K:(cy + 1) * h // K, cx * w // K:(cx + 1) * w // K] = one
    cell['boots'] = sheet
boots()
rag = (noise(24, 4) - 0.5) * 0.05
def lane(bars, edge=0.08, ragged=1.0, base=0.55):                               # a strip with a pattern pressed into it; repeats up and down
    side = step(0.0, edge, np.minimum(U, 1 - U) + rag * ragged); return side * (base + (1 - base) * bars), side
saw = lambda f: 0.5 + 0.5 * np.sin(2 * np.pi * f)
knob = step(0.35, 0.65, saw(V * 24 + np.abs(U - 0.5) * 3.0) * step(0.1, 0.3, saw((U - 0.5) * 4 + 0.25)))
m, s = lane(knob, 0.1); put('tyre', m, blur(-m + 0.25 * s, 1.3, True), True, 2.6)
bars = step(0.3, 0.6, saw(V * 26)); m, s = lane(bars, 0.05); put('skidoo', m, blur(-m, 1.6, True), True, 3.0)
bars = step(0.45, 0.62, saw(V * 7 + 0.1 * np.sin(U * 6.28))) * step(0.02, 0.05, np.abs(U - 0.5)); m, s = lane(bars, 0.04); put('belt', m, blur(-m, 2.2, True), True, 4.5)
two = np.maximum(step(0.1, 0.06, np.abs(U - 0.25)), step(0.1, 0.06, np.abs(U - 0.75))); groove = np.maximum(step(0.016, 0.006, np.abs(U - 0.25)), step(0.016, 0.006, np.abs(U - 0.75))); put('skis', two * (0.75 + 0.2 * noise(16, 3)) - 0.3 * groove, blur(-two + 0.5 * groove, 1.6, True), True, 3.0)
n = noise(22, 4); m, s = lane(step(0.42, 0.62, n), 0.14, 3.0, 0.25); put('churned', m, blur(n * s, 1.4, True), True, 7.0)
n = noise(3, 6); f = step(0.5, 0.515, n * 0.75 + 0.62 * (1 - r) - 0.16) * step(0.02, 0.05, np.minimum(np.minimum(U, 1 - U), np.minimum(V, 1 - V))); put('flakes', f, blur(-f, 1.1), depth=2.2)

KINDS = ['streaks', 'streaks2', 'damp', 'drip', 'drip2', 'runs', 'stain', 'moss', 'crack', 'boots', 'tyre', 'skidoo', 'belt', 'skis', 'churned', 'flakes']   # as in marks.js
cell['damp'][..., 0] = np.maximum(cell['damp'][..., 0], 0.8 * cell['damp2'][..., 0])
img = np.ones((4 * N, 4 * N, 4), np.float32)
for i, k in enumerate(KINDS): x, y = i % 4, i // 4; img[(3 - y) * N:(4 - y) * N, x * N:(x + 1) * N, :3] = cell[k]
im = bpy.data.images.new('marks', 4 * N, 4 * N, alpha=False); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(img.ravel()); im.filepath_raw = out; im.file_format = 'PNG'; im.save(); print('wrote', out)
