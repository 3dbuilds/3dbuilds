"""Scanned rocks and tufts of grass made light enough for a game, out of CC0 models (glTF, 2K, as Poly Haven gives them). For Blender's python:
    Blender -b --python-exit-code 1 --python make_scans.py -- <settings.json> <folder with the models> <out dir>        needs ffmpeg and cwebp
settings: { "rocks": [{ "name", "tone": colour to go to, "keep": share of its own hue that stays, "triangles": [fine, coarse, coarsest], "each": true if every part of the model is a rock of its own }],
            "grass": { "name", "pick": [which clumps, sorted by name, stand in a tuft], "tone": colour } }
rocks.bin: every rock in its sizes, y up, standing on its foot; places as 16-bit numbers. rock-*.webp: one picture under the other, in the colours asked for;
rock-relief.webp: normal x, normal y, roughness. tufts.webp: four tufts seen from the side, their colour evened out, with their outline."""
import json, math, os, struct, subprocess, sys
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector
plan, src, out = sys.argv[sys.argv.index('--') + 1:]; plan = json.load(open(plan)); os.makedirs(out, exist_ok=True); tmp = os.path.join(out, 'work'); os.makedirs(tmp, exist_ok=True)
SETS = [(q['name'], q['tone'], q['keep'], q['triangles'], q.get('each', False)) for q in plan['rocks']]; GRASS = plan['grass']
lin = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32) ** 2.2
def fresh(name): bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f'{src}/{name}/{name}_2k.gltf'); return [o for o in bpy.data.objects if o.type == 'MESH']
def read(f, s):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-vf', f'scale={s}:{s}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout; return np.frombuffer(r, np.uint8).reshape(s, s, 3).astype(np.float32) / 255
def webp(a, name, q):
    a = np.clip(a * 255 + .5, 0, 255).astype(np.uint8); h, w, c = a.shape; p = f'{tmp}/{name}.png'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba' if c == 4 else 'rgb24', '-s', f'{w}x{h}', '-i', '-', p], input=a.tobytes(), check=True); subprocess.run(['cwebp', '-quiet', '-exact', '-m', '6', '-q', str(q), p, '-o', f'{out}/{name}.webp'], check=True)
head = []; blob = bytearray(); cols = []; rels = []; S = 1024
for layer, (name, tone, keep, sizes, each) in enumerate(SETS):
    col = read(f'{src}/{name}/textures/{name}_diff_2k.jpg', S) ** 2.2; arm = f'{src}/{name}/textures/{name}_arm_2k.jpg'; rough = read(arm, S)[..., 1] if os.path.exists(arm) else read(f'{src}/{name}/textures/{name}_rough_2k.jpg', S)[..., 0]; nor = read(f'{src}/{name}/textures/{name}_nor_gl_2k.jpg', S)
    L = col @ np.array([.2126, .7152, .0722], np.float32) + 1e-4; mean = L.mean(); hue = col / L[..., None]; t = lin(tone); tl = t @ np.array([.2126, .7152, .0722], np.float32)
    c = (np.clip(L / mean, .12, 3.2) ** .85)[..., None] * t * (keep * hue / hue.mean((0, 1)) * 1 + (1 - keep)); cols.append(np.clip(c, 0, 1) ** (1 / 2.2)); rels.append(np.dstack([nor[..., 0], nor[..., 1], rough]))
    objs = fresh(name); parts = [[o] for o in sorted(objs, key=lambda o: o.name)] if each else [objs]
    for pi, group in enumerate(parts):
        for si, want in enumerate(sizes):
            o = group[0]; me = o.data.copy(); me.transform(o.matrix_world); q = bpy.data.objects.new('q', me); bpy.context.scene.collection.objects.link(q); bpy.context.view_layer.objects.active = q
            bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); n = len(bm.faces); bm.to_mesh(me); bm.free()
            d = q.modifiers.new('d', 'DECIMATE'); d.ratio = want / n; d.use_collapse_triangulate = True; me = q.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); uv = me.uv_layers.active.data
            P = np.array([v.co for v in me.vertices], np.float32); lo, hi = P.min(0), P.max(0); mid = (lo + hi) / 2; place = {}; V = []; I = []
            for f in me.polygons:
                for li in f.loop_indices:
                    vi = me.loops[li].vertex_index; u = uv[li].uv; k = (vi, round(u[0] * 4096), round(u[1] * 4096))
                    if k not in place: co = me.vertices[vi].co; no = me.vertices[vi].normal; place[k] = len(V); V.append((co.x - mid[0], co.z - lo[2], -(co.y - mid[1]), no.x, no.z, -no.y, u[0], 1 - u[1]))
                    I.append(place[k])
            V = np.array(V, np.float32); assert len(V) < 65536; far = float(np.abs(V[:, :3]).max()); a = len(blob)
            blob += np.round(V[:, :3] / far * 32767).astype('<i2').tobytes(); blob += np.round(np.clip(V[:, 3:6], -1, 1) * 32767).astype('<i2').tobytes(); blob += np.round(np.clip(V[:, 6:8] % 1.0, 0, 1) * 65535).astype('<u2').tobytes(); blob += np.array(I, '<u2').tobytes(); blob += b'\0' * (-len(blob) % 4)
            head.append(dict(name=f'{name}{pi if each else ""}', size=si, layer=layer, at=a, verts=len(V), index=len(I), far=round(far, 4), box=[round(float(x), 3) for x in (hi[0] - lo[0], hi[2] - lo[2], hi[1] - lo[1])])); print('#', head[-1]); bpy.data.objects.remove(q)
h = json.dumps(head).encode(); h += b' ' * (-(len(h) + 4) % 4); open(f'{out}/rocks.bin', 'wb').write(struct.pack('<I', len(h)) + h + bytes(blob))
C = np.concatenate(cols); webp(C, 'rock-high', 80); webp(np.concatenate(rels), 'rock-relief', 80); webp(C.reshape(-1, 2, S // 2, 2, 3).mean((1, 3)), 'rock-low', 76)
# ---- the grass: the clumps of the scan side by side, seen from the side, light on every blade the same
objs = fresh(GRASS['name']); clumps = sorted(objs, key=lambda o: o.name); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 24; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = 256; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
for m in bpy.data.materials:
    nt = m.node_tree; tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE' and 'diff' in n.image.name); e = nt.nodes.new('ShaderNodeEmission'); nt.links.new(tex.outputs[0], e.inputs[0]); o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); nt.links.new(e.outputs[0], o.inputs[0])
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = .52; cam.matrix_world = Matrix.Translation((0, -3, .25)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); rng = np.random.default_rng(3); cells = []
for o in clumps: b = [Vector(c) for c in o.bound_box]; o.data = o.data.copy(); o.data.transform(Matrix.Translation(-Vector(((b[0].x + b[6].x) / 2, (b[0].y + b[6].y) / 2, b[0].z)))); o.matrix_world = Matrix(); o.hide_render = True
for k in range(4):
    made = []
    for j in range(len(GRASS['pick'])):
        s = clumps[GRASS['pick'][j]]; o = bpy.data.objects.new('g', s.data); sc.collection.objects.link(o); z = 1.0 + .35 * rng.random(); o.matrix_world = Matrix.Translation(((rng.random() - .5) * .22, (rng.random() - .5) * .1, 0)) @ Matrix.Rotation(rng.random() * 6.28, 4, 'Z') @ Matrix.Diagonal((.62, .62, z * (1.1 if j % 3 == 0 else .85), 1)); made.append(o)
    sc.render.filepath = f'{tmp}/tuft{k}.png'; bpy.ops.render.render(write_still=True); [bpy.data.objects.remove(o) for o in made]
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{tmp}/tuft{k}.png', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], capture_output=True, check=True).stdout, np.uint8).reshape(256, 256, 4).astype(np.float32) / 255; cells.append(a)
A = np.concatenate(cells, 1); L = A[..., :3].mean(2); on = A[..., 3] > .5; print('# tufts cover', on.mean()); d = np.clip(L / max(1e-3, L[on].mean()), .45, 1.7)[..., None]; straw = np.array([int(GRASS['tone'][i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
webp(np.dstack([np.clip(np.where(on[..., None], d, 1) * straw, 0, 1), A[..., 3]]), 'tufts', 82)
