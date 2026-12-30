"""Hikers and visitors on the trails: grown-ups with faces, builds, hair and clothes of their own (never the traveler's).

Run:  Blender -b -P tools/blender/build_walkers.py -- <assets folder> <out folder> [name ...]
      WALKERS_RENDER=<dir> also renders every person from the front, the side and the back.

Needs the MPFB extension (MakeHuman for Blender; a tool, only its CC0 output is used) and the unpacked MakeHuman CC0
system assets pack (skins, hair, clothes). Per person: one mesh, one 1024 px texture, 21 joints, about 12,000 triangles,
so a person is one draw call. The clothes are recoloured, which also takes the MakeHuman logo off the shirts.
"""
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

args = sys.argv[sys.argv.index("--") + 1:]
ASSETS, OUT, ONLY = args[0], args[1], args[2:]
RENDER = os.environ.get("WALKERS_RENDER")
BODY = 1.15                 # the game draws every person at this scale (npc.js)
HEAD = 1.04                 # a slightly larger head, a step from the photo-like body towards the traveler's proportions
ATLAS = 1024
# tiles in the texture, in pixels from the top left: x, y, width, height
TILE = dict(suit=(0, 0, 512, 512), head=(512, 0, 384, 704), skin=(0, 512, 320, 320), hair=(512, 704, 320, 320),
            shoes=(320, 512, 192, 192), hat=(320, 704, 192, 128), eye=(832, 704, 128, 128), brow=(832, 832, 128, 128),
            pack=(0, 832, 256, 192), trim=(256, 832, 128, 192), wood=(384, 832, 128, 192))
FACE = (.635, .15, .995, .828)            # the head in the skin texture: u0, v0, u1, v1

KHAKI, CHARCOAL, SAND, NAVY = (.62, .53, .39), (.23, .24, .26), (.74, .66, .53), (.17, .22, .33)
PEOPLE = {
    # summer clothes, most with a pack
    "w1": dict(sex=0, age=.42, race=(0, 1, 0), height=1.74, weight=.42, muscle=.5, skin="young_caucasian_female", hair="ponytail01", tint=(.50, .27, .15),
               suit="female_casualsuit01", top=(.74, .40, .34), legs=KHAKI, shoes="shoes05", pack=(.16, .42, .44)),
    "m1": dict(sex=1, age=.58, race=(0, 0, 1), height=1.88, weight=.62, muscle=.55, skin="middleage_african_male", hair="short04", tint=(.10, .09, .085),
               suit="male_casualsuit04", top=(.42, .47, .30), legs=KHAKI, shoes="shoes02", hat=(.78, .68, .49)),
    "m5": dict(sex=1, age=.40, race=(0, 1, 0), height=1.91, weight=.45, muscle=.6, skin="young_caucasian_male", hair="short01", tint=(.62, .47, .28),
               suit="male_casualsuit04", top=(.86, .84, .78), legs=(.33, .37, .33), shoes="shoes06", pack=(.72, .28, .16)),
    "w3": dict(sex=0, age=.40, race=(0, 0, 1), height=1.77, weight=.47, muscle=.5, skin="young_african_female", hair="afro01", tint=(.12, .09, .075),
               suit="female_casualsuit01", top=(.88, .66, .25), legs=CHARCOAL, shoes="shoes05", pack=(.35, .30, .48)),
    "m3": dict(sex=1, age=.86, race=(0, 1, 0), height=1.83, weight=.60, muscle=.42, skin="old_caucasian_male", hair="short04", tint=(.78, .77, .75),
               suit="male_casualsuit01", top=(.55, .66, .76), legs=SAND, shoes="shoes01", hat=(.55, .50, .40)),
    "w2": dict(sex=0, age=.60, race=(1, 0, 0), height=1.70, weight=.52, muscle=.45, skin="middleage_asian_female", hair="ponytail01", tint=(.13, .10, .09),
               suit="female_casualsuit01", top=(.60, .50, .70), legs=(.76, .75, .72), shoes="shoes06", hat=(.90, .86, .76)),
    # autumn: long sleeves and jackets
    "m2": dict(sex=1, age=.40, race=(1, 0, 0), height=1.84, weight=.45, muscle=.5, skin="young_asian_male", hair="short02", tint=(.12, .10, .09),
               suit="male_casualsuit05", top=(.62, .24, .18), legs=NAVY, shoes="shoes06", pack=(.28, .30, .33)),
    "w4": dict(sex=0, age=.84, race=(1, 0, 0), height=1.66, weight=.58, muscle=.4, skin="old_asian_female", hair="bob02", tint=(.66, .65, .64),
               suit="male_casualsuit02", top=(.50, .20, .30), legs=CHARCOAL, shoes="shoes05"),
    "m4": dict(sex=1, age=.60, race=(1, 0, 0), height=1.82, weight=.63, muscle=.45, skin="middleage_asian_male", hair="short04", tint=(.14, .12, .11),
               suit="male_casualsuit05", top=(.30, .38, .50), legs=KHAKI, shoes="shoes04"),
    "w5": dict(sex=0, age=.40, race=(1, 0, 0), height=1.73, weight=.42, muscle=.45, skin="young_asian_female", hair="long01", tint=(.20, .13, .10),
               suit="male_casualsuit05", top=(.80, .60, .26), legs=(.42, .52, .64), shoes="shoes05", pack=(.80, .77, .70)),
    "m6": dict(sex=1, age=.84, race=(1, 0, 0), height=1.76, weight=.50, muscle=.4, skin="old_asian_male", hair="short04", tint=(.70, .70, .69),
               suit="male_casualsuit02", top=(.36, .42, .38), legs=(.35, .33, .31), shoes="shoes04", hat=(.42, .43, .42)),
}
# the summer walkers again, dressed for autumn
for new, old, change in (("w1a", "w1", dict(suit="male_casualsuit05", top=(.27, .42, .40), legs=(.30, .34, .42), pack=(.70, .36, .22))),
                         ("m5a", "m5", dict(suit="male_casualsuit02", top=(.66, .60, .50), legs=(.24, .27, .33))),
                         ("w3a", "w3", dict(suit="male_casualsuit02", top=(.76, .42, .24), pack=(.25, .33, .40))),
                         ("m1a", "m1", dict(suit="male_casualsuit05", top=(.45, .42, .34), legs=NAVY)),
                         ("w2a", "w2", dict(suit="male_casualsuit05", top=(.56, .36, .44), legs=CHARCOAL))):
    PEOPLE[new] = {**PEOPLE[old], **change}

CHAIN = [("pelvis", "spine_01"), ("spine_01", "spine_02"), ("spine_02", "spine_03"), ("spine_03", "neck_01"), ("neck_01", "head")]
KEEP = {"Root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"} | {
    b + s for s in ("_l", "_r") for b in ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot")}


def bone_of(n):                          # fingers follow the hand, toes the foot
    if n in KEEP:
        return n
    if n[:-2].rsplit("_", 1)[0] in ("index", "middle", "ring", "pinky", "thumb"):
        return "hand" + n[-2:]
    return {"ball_l": "foot_l", "ball_r": "foot_r"}.get(n)


def image(path, size=None):
    """A picture as an array, row 0 at the bottom, like the UV coordinates."""
    im = bpy.data.images.load(path)
    im.alpha_mode = "CHANNEL_PACKED"
    if size and tuple(im.size) != tuple(size):
        im.scale(*size)
    w, h = im.size
    px = np.empty(w * h * 4, np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)


def find(folder, *ends):
    d = os.path.join(ASSETS, folder)
    for e in ends:
        for f in sorted(os.listdir(d)):
            if f.endswith(e):
                return os.path.join(d, f)
    return None


def lum(a):
    return a[..., 0] * .3 + a[..., 1] * .55 + a[..., 2] * .15


def islands(me):
    """Face -> number of its connected piece."""
    par = list(range(len(me.vertices)))
    def root(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    for e in me.edges:
        a, b = root(e.vertices[0]), root(e.vertices[1])
        if a != b:
            par[a] = b
    return [root(p.vertices[0]) for p in me.polygons]


def raster(me, faces, size, grow=3):
    """Mask of the texture area that the given faces use."""
    m = np.zeros((size, size), bool)
    uv = me.uv_layers.active.data
    for f in faces:
        q = np.array([uv[l].uv for l in me.polygons[f].loop_indices]) * size
        for k in range(1, len(q) - 1):
            a, b, c = q[0], q[k], q[k + 1]
            x0, y0 = np.floor(np.min((a, b, c), 0)).astype(int); x1, y1 = np.ceil(np.max((a, b, c), 0)).astype(int)
            X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, size - 1) + 1), np.arange(max(y0, 0), min(y1, size - 1) + 1))
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9 or not X.size:
                continue
            s = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d
            t = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
            ok = (s > -.05) & (t > -.05) & (s + t < 1.05)
            m[Y[ok], X[ok]] = True
    for _ in range(grow):
        n = m.copy(); n[1:] |= m[:-1]; n[:-1] |= m[1:]; n[:, 1:] |= m[:, :-1]; n[:, :-1] |= m[:, 1:]; m = n
    return m


def curl(base, bones):
    """Relaxed hands: every finger bends a little towards the palm."""
    names = {g.index: g.name for g in base.vertex_groups}
    for s in ("_l", "_r"):
        if "middle_01" + s not in bones: return
        palm = (bones["index_01" + s][0] - bones["pinky_01" + s][0]).cross(bones["middle_01" + s][1] - bones["hand" + s][0]).normalized()
        if palm.z > 0: palm = -palm
        for finger, ang in (("index", 16), ("middle", 21), ("ring", 25), ("pinky", 28), ("thumb", 9)):
            chain = [f"{finger}_0{i}{s}" for i in (1, 2, 3)]; mats, M = {}, Matrix.Identity(4)
            for b in chain:
                h, t = bones[b]; ax = (t - h).cross(palm).normalized()
                M = M @ (Matrix.Translation(h) @ Matrix.Rotation(math.radians(ang), 4, ax) @ Matrix.Translation(-h)); mats[b] = M.copy()
            for v in base.data.vertices:
                ws = {names[g.group]: g.weight for g in v.groups if names[g.group] in mats}
                if ws:
                    k = min(1.0, sum(ws.values())); c = v.co.copy()
                    v.co = c * (1 - k) + sum(((mats[b] @ c) * (w / sum(ws.values())) for b, w in ws.items()), Vector()) * k


def smooth(path, times=3):
    for _ in range(times):
        path = [path[0]] + [(a + b * 2 + c) / 4 for a, b, c in zip(path, path[1:], path[2:])] + [path[-1]]
    return path


def build(name, P):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.preferences.addon_enable(module="bl_ext.user_default.mpfb")
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    rng = np.random.default_rng(sum(map(ord, name[:2])))   # the same face in every outfit
    macro = TargetService.get_default_macro_info_dict()
    macro.update(dict(gender=float(P["sex"]), age=P["age"], muscle=P["muscle"], weight=P["weight"], proportions=.85, height=.62))
    macro["race"] = dict(zip(("asian", "caucasian", "african"), map(float, P["race"])))
    base = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=.1, macro_detail_dict=macro)
    import bl_ext.user_default.mpfb as mp
    face = {"mouth/mouth-angles-up": .55, "eyes/l-eye-scale-incr": .35, "eyes/r-eye-scale-incr": .35, "eyebrows/eyebrows-angle-up": .15}
    for a, b in (("nose/nose-scale-vert-incr", "nose/nose-scale-vert-decr"), ("nose/nose-scale-horiz-incr", "nose/nose-scale-horiz-decr"), ("nose/nose-hump-incr", "nose/nose-hump-decr"),
                 ("chin/chin-width-incr", "chin/chin-width-decr"), ("chin/chin-height-incr", "chin/chin-height-decr"), ("head/head-oval", "head/head-square"),
                 ("mouth/mouth-scale-horiz-incr", "mouth/mouth-scale-horiz-decr"), ("mouth/mouth-lowerlip-volume-incr", "mouth/mouth-lowerlip-volume-decr")):
        k = float(rng.uniform(-.55, .55)); face[a if k > 0 else b] = abs(k)
    for k, w in face.items():
        f = os.path.join(os.path.dirname(mp.__file__), "data", "targets", k + ".target.gz")
        if os.path.exists(f): TargetService.load_target(base, f, weight=w, name=k.split("/")[1])
        else: print("WALKERS missing target", k)
    HumanService.add_builtin_rig(base, "game_engine", import_weights=True)
    rig = base.parent

    def asset(kind, rel):
        return HumanService.add_mhclo_asset(os.path.join(ASSETS, rel), base, asset_type=kind, subdiv_levels=0, material_type="GAMEENGINE")
    parts = dict(eye=asset("Eyes", "eyes/low-poly/low-poly.mhclo"), brow=asset("Eyebrows", "eyebrows/eyebrow%03d/eyebrow%03d.mhclo" % ((P.get("brow", 1 if P["sex"] else 6),) * 2)),
                 hair=asset("Hair", f"hair/{P['hair']}/{P['hair']}.mhclo"), suit=asset("Clothes", f"clothes/{P['suit']}/{P['suit']}.mhclo"),
                 shoes=asset("Clothes", f"clothes/{P['shoes']}/{P['shoes']}.mhclo"))
    if "hat" in P:
        parts["hat"] = asset("Clothes", "clothes/fedora01/fedora01.mhclo")
    TargetService.bake_targets(base)
    parts["skin"] = base
    for o in parts.values():             # take off what the clothes hide; no subdivision
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            if m.type == "MASK":
                try: bpy.ops.object.modifier_apply(modifier=m.name)
                except RuntimeError as e: print("WALKERS mask", name, e); o.modifiers.remove(m)
            else:
                o.modifiers.remove(m)
        o.data.transform(o.matrix_world); o.parent = None; o.matrix_world = Matrix.Identity(4)
    # body without the helper shapes
    bm = bmesh.new(); bm.from_mesh(base.data); dl = bm.verts.layers.deform.verify(); gi = base.vertex_groups["body"].index
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if gi not in v[dl]], context="VERTS"); bm.to_mesh(base.data); bm.free()

    bones = {b.name: (rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local) for b in rig.data.bones}
    curl(base, bones)
    for sg, s_ in ((1, "_l"), (-1, "_r")):           # slimmer sock tops, so they stay inside the trouser legs
        a = bones["foot" + s_][0]; c = bones["calf" + s_][0]
        for v in parts["shoes"].data.vertices:
            if v.co.x * sg > 0 and v.co.z > a.z:
                t = (v.co.z - a.z) / (c.z - a.z); m = a.lerp(c, t); k = 1 - .45 * min(1, (v.co.z - a.z) / .05)
                v.co = Vector((m.x + (v.co.x - m.x) * k, m.y + (v.co.y - m.y) * k, v.co.z))
    for v in parts["brow"].data.vertices:            # clear of the thinned-out forehead
        v.co += Vector((0, -.0022, .0004))
    head = bones["head"][0]
    for o in parts.values():             # the larger head, eased in along the neck by the skin weights
        gr = {g.index: g.name for g in o.vertex_groups}
        for v in o.data.vertices:
            k = sum(g.weight for g in v.groups if gr[g.group] == "head")
            if o is not base and not any(gr[g.group] in KEEP for g in v.groups):
                k = 1.0 if v.co.z > head.z else 0.0
            v.co = v.co.lerp(head + (v.co - head) * HEAD, min(1.0, k))
    if "hat" in P:                       # hair that would stand through the hat is pressed down under it
        hat = parts["hat"].data; tree = BVHTree.FromPolygons([v.co for v in hat.vertices], [p.vertices[:] for p in hat.polygons])
        brim = min(v.co.z for v in hat.vertices); mid = sum((v.co for v in hat.vertices), Vector()) / len(hat.vertices)
        for v in parts["hair"].data.vertices:
            if v.co.z > brim - .005:
                c = Vector((mid.x, mid.y, brim - .03)); d = v.co - c; hit = tree.ray_cast(c, d.normalized())
                if hit[0] is not None and hit[3] < d.length + .012:
                    v.co = c + d.normalized() * max(.0, hit[3] - .014)

    # ---- backpack: a soft box on the back, a lid, a pocket, and straps laid over the shoulders
    pieces = []
    suit = parts["suit"].data
    tree = BVHTree.FromPolygons([v.co for v in suit.vertices], [p.vertices[:] for p in suit.polygons])
    chest, waist = bones["spine_03"][0].z + .06, bones["spine_01"][0].z
    axis = Vector((0, bones["spine_03"][0].y, chest))
    def out(origin, d):
        h, last = tree.ray_cast(origin, d), None     # the outermost layer: a jacket lies over a shirt
        while h[0] is not None and (last is None or h[3] < .06):
            last = h[0]; h = tree.ray_cast(last + d * .001, d)
        return last + d * .013 if last is not None else None
    if "pack" in P:
        back = out(axis, Vector((0, 1, 0))) or axis + Vector((0, .13, 0))
        def soft(w, d, h, at, tile, lean=0):
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
            bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=4, use_grid_fill=True)
            for v in bm.verts:           # between a box and a ball
                n = v.co.normalized() * .5; q = v.co.lerp(n * 1.18, .42)
                wob = 1 + .025 * math.sin(v.co.z * 9 + v.co.x * 7)
                v.co = Vector((q.x * w * wob, q.y * d, q.z * h))
                v.co.y += lean * v.co.z
                v.co += at
            me = bpy.data.meshes.new("pack"); bm.to_mesh(me); bm.free()
            o = bpy.data.objects.new("pack", me); bpy.context.scene.collection.objects.link(o)
            uv = me.uv_layers.new(name="UVMap")
            for f in me.polygons:
                n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
                for l in f.loop_indices:
                    c = me.vertices[me.loops[l].vertex_index].co - at
                    a, b = [(c.y / d, c.z / h), (c.x / w, c.z / h), (c.x / w, c.y / d)][ax]
                    uv.data[l].uv = (min(.98, max(.02, a + .5)), min(.98, max(.02, b + .5)))
            pieces.append((o, tile, "spine_03"))
        hgt = (chest - waist) * 1.55
        mid = back + Vector((0, .085, -.055))
        soft(.29, .19, hgt, mid, "pack", -.05)
        soft(.27, .20, .10, mid + Vector((0, .0, hgt * .47)), "trim", 0)
        soft(.22, .08, hgt * .45, mid + Vector((0, .10, -hgt * .17)), "pack", 0)
        for sg in (1, -1):               # up from the pack over the shoulder, down the chest and back under the arm
            path = []
            c = Vector((sg * .085, axis.y, chest - .02))
            for a in np.linspace(125, -28, 15):
                p = out(c, Vector((0, -math.cos(math.radians(a)), math.sin(math.radians(a)))))
                if p: path.append(p)
            low = path[-1].z if path else chest - .08
            for a in np.linspace(20, 150, 9):
                t = (a - 20) / 130
                o0 = Vector((sg * .05, axis.y, low - .02 - .06 * t))
                p = out(o0, Vector((sg * math.sin(math.radians(a)), -math.cos(math.radians(a)), 0)))
                if p and abs(p.x) < .22: path.append(p)
            if len(path) < 6: continue
            path = smooth(path)
            bm = bmesh.new(); rows = []
            for i, p in enumerate(path):
                t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
                n = (p - Vector((sg * .05, axis.y, p.z if p.z < chest else chest))).normalized()
                s = t.cross(n).normalized() * .021
                rows.append([bm.verts.new(p - s - n * .008), bm.verts.new(p - s + n * .004), bm.verts.new(p + s + n * .004), bm.verts.new(p + s - n * .008)])
            for r0, r1 in zip(rows, rows[1:]):
                for k in range(3):
                    bm.faces.new((r0[k], r0[k + 1], r1[k + 1], r1[k]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
            me = bpy.data.meshes.new("strap"); bm.to_mesh(me); bm.free()
            uv = me.uv_layers.new(name="UVMap")
            for d in uv.data: d.uv = (.5, .5)
            o = bpy.data.objects.new("strap", me); bpy.context.scene.collection.objects.link(o)
            pieces.append((o, "trim", None))

    # ---- the texture: every part drawn into its tile, the clothes recoloured
    atlas = np.zeros((ATLAS, ATLAS, 4), np.float32); atlas[..., 3] = 1
    def put(tile, a):
        x, y, w, h = TILE[tile]
        atlas[ATLAS - y - h:ATLAS - y, x:x + w] = a[:h, :w]
    tint = np.array(P["tint"])
    skin = image(find("skins/" + P["skin"], ".png"), (1024, 1024))
    x, y, w, h = TILE["head"]
    fw, fh = round(w / (FACE[2] - FACE[0])), round(h / (FACE[3] - FACE[1]))
    big = image(find("skins/" + P["skin"], ".png"), (fw, fh)); x0, y0 = round(FACE[0] * fw), round(FACE[1] * fh)
    face = big[y0:y0 + h, x0:x0 + w].copy(); face = np.pad(face, ((0, h - face.shape[0]), (0, w - face.shape[1]), (0, 0)), "edge")
    face[..., 3] = 1; put("head", face)
    s = image(find("skins/" + P["skin"], ".png"), TILE["skin"][2:]); s[..., 3] = 1; put("skin", s)
    eye = image(find("eyes/materials", "brown_eye.png", "brown.png", ".png"), TILE["eye"][2:]); eye[..., 3] = 1; put("eye", eye)
    br = image(find("eyebrows/eyebrow%03d" % P.get("brow", 1 if P["sex"] else 6), ".png"), TILE["brow"][2:])
    br[..., :3] = tint * .8; put("brow", br)
    hr = image(find("hair/" + P["hair"], "diffuse.png", ".png"), TILE["hair"][2:]); L = lum(hr); vis = hr[..., 3] > .4
    L = L / max(1e-3, L[vis].mean()) if vis.any() else L + 1
    hr[..., :3] = np.clip(tint * np.clip(.35 + .65 * L, .2, 1.9)[..., None], 0, 1); put("hair", hr)
    sh = image(find("clothes/" + P["shoes"], "diffuse.png"), TILE["shoes"][2:])
    if P["shoes"] in ("shoes05", "shoes06"):          # the painted stripes look like a brand: blurred away
        soft_ = sh[..., :3].copy()
        for _ in range(14): soft_ = (soft_ + np.roll(soft_, 2, 0) + np.roll(soft_, -2, 0) + np.roll(soft_, 2, 1) + np.roll(soft_, -2, 1)) / 5
        L = lum(soft_)[..., None]; sh[..., :3] = np.array(P.get("shoe", (.46, .44, .42))) * np.clip(.55 + .8 * L, .5, 1.25)
    sh[..., 3] = 1; put("shoes", sh)
    if "hat" in P:
        ht = image(find("clothes/fedora01", "diffuse.png"), TILE["hat"][2:]); L = lum(ht); L = L / L.mean()
        ht[..., :3] = np.clip(np.array(P["hat"]) * np.clip(.6 + .4 * L, .5, 1.3)[..., None], 0, 1); ht[..., 3] = 1; put("hat", ht)
    n = TILE["suit"][2]
    st = image(find("clothes/" + P["suit"], "diffuse.png"), (n, n)); aof = find("clothes/" + P["suit"], "_ao.png")
    ao = lum(image(aof, (n, n))) if aof else np.ones((n, n))
    isl = islands(suit); zs = {}
    for f, i in zip(suit.polygons, isl): zs.setdefault(i, []).append((f.center.z, f.area))
    belt = bones["pelvis"][0].z + .02
    lower = {i for i, z in zs.items() if sum(a * b for a, b in z) / sum(b for _, b in z) < belt}
    legs = raster(suit, [f.index for f, i in zip(suit.polygons, isl) if i in lower], n)
    tops = raster(suit, [f.index for f, i in zip(suit.polygons, isl) if i not in lower], n) & ~legs
    if not lower or not tops.any():      # shirt and trousers in one piece: split by height
        legs = raster(suit, [f.index for f in suit.polygons if f.center.z < belt + .06], n, 1); tops = raster(suit, [f.index for f in suit.polygons if f.center.z >= belt + .06], n) & ~legs
    L = lum(st); sat = (st[..., :3].max(-1) - st[..., :3].min(-1)) / np.maximum(st[..., :3].max(-1), 1e-3)
    grain = 1 + rng.normal(0, .025, (n, n))
    def dye(mask, colour, shade):
        st[mask, :3] = np.clip(np.array(colour) * (shade * ao * grain)[mask][:, None], 0, 1)
    if legs.any(): dye(legs, P["legs"], np.clip(.55 + .45 * L / L[legs].mean(), .4, 1.45))
    if P["suit"] == "male_casualsuit05":
        plain = tops & (sat < .3); dye(plain, P["top"], np.clip(.3 + .7 * L / L[plain].mean(), .3, 1.5))
        inner = tops & ~plain; st[inner, :3] = np.clip(.86 * np.clip(.7 + .3 * L[inner] / max(L[inner].mean(), 1e-3), .6, 1.1)[:, None] * np.array((.92, .9, .86)), 0, 1)
    elif tops.any():
        dye(tops, P["top"], np.clip(.45 + .55 * L / L[tops].mean(), .4, 1.4) if P["suit"] == "male_casualsuit01" else np.ones((n, n)))
    st[..., 3] = 1; put("suit", st)
    if "pack" in P:
        for tile, k in (("pack", 1.0), ("trim", .5)):
            _, _, w, h = TILE[tile]; yy, xx = np.mgrid[0:h, 0:w]
            a = np.ones((h, w, 4), np.float32); weave = 1 + .05 * np.sin(xx * 1.7) * np.sin(yy * 1.7) + rng.normal(0, .02, (h, w))
            seam = np.where((abs(xx - w * .12) < 1.5) | (abs(xx - w * .88) < 1.5) | (abs(yy - h * .55) < 1.5), .62, 1.0)
            edge = .78 + .22 * np.clip(np.minimum.reduce([xx, w - xx, yy, h - yy]) / 22, 0, 1)
            a[..., :3] = np.clip(np.array(P["pack"]) * k * (weave * (seam if k == 1 else 1) * edge)[..., None], 0, 1); put(tile, a)

    # ---- everything into one mesh: UVs into the tiles, bones reduced to the ones the game moves
    objs = [(o, t, None) for t, o in parts.items()] + pieces
    ref = [(v.co.copy(), {parts["suit"].vertex_groups[g.group].name: g.weight for g in v.groups}) for v in suit.vertices]
    kd = KDTree(len(ref)); [kd.insert(p, i) for i, (p, _) in enumerate(ref)]; kd.balance()
    want = dict(skin=6000, suit=3600, hair=2200, shoes=900, hat=500, eye=200)
    for o, tile, bone in objs:
        me = o.data; tri = sum(len(p.vertices) - 2 for p in me.polygons)
        while len(me.uv_layers) > 1: me.uv_layers.remove(next(l for l in me.uv_layers if not l.active_render))
        me.uv_layers[0].name = "UVMap"; me.uv_layers.active_index = 0
        # weights by bone name, before the mesh is thinned out
        acc = []
        for v in me.vertices:
            w = {}
            if bone: w = {bone: 1.0}
            elif o.name.startswith("strap"): w = dict(ref[kd.find(v.co)[1]][1])
            else: w = {o.vertex_groups[g.group].name: g.weight for g in v.groups}
            r = {}
            for b, x in w.items():
                b = bone_of(b)
                if b and x > .01: r[b] = r.get(b, 0) + x
            if tile in ("eye", "brow", "hat") or not r: r = {"head" if v.co.z > bones["neck_01"][0].z else "spine_03": 1.0}
            top = sorted(r.items(), key=lambda t: -t[1])[:4]; tot = sum(x for _, x in top); acc.append([(b, x / tot) for b, x in top])
        o.vertex_groups.clear()
        for b in sorted({b for a in acc for b, _ in a}): o.vertex_groups.new(name=b)
        for i, a in enumerate(acc):
            for b, x in a: o.vertex_groups[b].add([i], x, "REPLACE")
        if tile in want and tri > want[tile] * 1.1:
            bpy.context.view_layer.objects.active = o
            m = o.modifiers.new("d", "DECIMATE"); m.ratio = want[tile] / tri; m.use_collapse_triangulate = True
            bpy.ops.object.modifier_apply(modifier="d"); me = o.data
        uv = me.uv_layers[0].data
        for f in me.polygons:
            f.use_smooth = True; f.material_index = 0
            q = [uv[l].uv.copy() for l in f.loop_indices]; t, c = tile, (0, 0, 1, 1)
            if tile == "skin" and all(FACE[0] <= p.x <= FACE[2] and FACE[1] <= p.y <= FACE[3] for p in q): t, c = "head", FACE
            x, y, w, h = TILE[t]
            for l, p in zip(f.loop_indices, q):
                a = min(1, max(0, (p.x - c[0]) / (c[2] - c[0]))); b = min(1, max(0, (p.y - c[1]) / (c[3] - c[1])))
                uv[l].uv = ((x + 1 + a * (w - 2)) / ATLAS, (ATLAS - y - h + 1 + b * (h - 2)) / ATLAS)
        me.materials.clear()
    img = bpy.data.images.new("walker", ATLAS, ATLAS, alpha=True); img.alpha_mode = "CHANNEL_PACKED"; img.pixels.foreach_set(atlas.ravel()); img.update(); img.pack()
    mat = bpy.data.materials.new("walker"); mat.use_nodes = True; nt = mat.node_tree; bs = next(x for x in nt.nodes if x.type == "BSDF_PRINCIPLED")
    tx = nt.nodes.new("ShaderNodeTexImage"); tx.image = img; nt.links.new(tx.outputs[0], bs.inputs["Base Color"]); nt.links.new(tx.outputs[1], bs.inputs["Alpha"]); bs.inputs["Roughness"].default_value = .85
    for o, _, _ in objs: o.data.materials.append(mat)
    for o in bpy.data.objects: o.select_set(False)
    for o, _, _ in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = base; bpy.ops.object.join(); fig = base; fig.name = fig.data.name = "walker"

    # ---- size, skeleton, file
    top = max(v.co.z for v in fig.data.vertices); lo = min(v.co.z for v in fig.data.vertices); k = P["height"] / BODY / (top - lo)
    M = Matrix.Scale(k, 4) @ Matrix.Translation((0, 0, -lo)); fig.data.transform(M)
    for o in bpy.data.objects: o.select_set(False)
    rig.select_set(True); bpy.context.view_layer.objects.active = rig; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode="EDIT"); eb = rig.data.edit_bones
    for b in eb: b.use_connect = False
    for b in list(eb):
        if b.name not in KEEP: eb.remove(b)
    for b in eb: b.head, b.tail = M @ b.head, M @ b.tail
    bpy.ops.object.mode_set(mode="OBJECT")
    fig.parent = rig; fig.modifiers.new("Armature", "ARMATURE").object = rig
    for o in bpy.data.objects: o.select_set(o in (fig, rig))
    path = os.path.join(OUT, f"{name}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_skins=True, export_animations=False,
                              export_image_format="WEBP", export_image_quality=82, export_tangents=False)
    print("WALKERS:", name, "triangles", sum(len(p.vertices) - 2 for p in fig.data.polygons), "KB", os.path.getsize(path) // 1024)
    if RENDER:
        sc = bpy.context.scene; sc.render.engine = "BLENDER_EEVEE"; sc.view_settings.view_transform = "Standard"
        sc.world = bpy.data.worlds.new("w"); sc.world.use_nodes = True; sc.world.node_tree.nodes["Background"].inputs[0].default_value = (.75, .78, .82, 1)
        l = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); l.data.energy = 2.2; l.rotation_euler = (math.radians(50), 0, math.radians(35)); sc.collection.objects.link(l)
        cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); cam.data.type = "ORTHO"; cam.data.ortho_scale = 1.8; sc.collection.objects.link(cam); sc.camera = cam
        sc.render.resolution_x, sc.render.resolution_y = 420, 760
        for i, a in enumerate((0, 60, 180)):
            r = math.radians(a); cam.location = (math.sin(r) * 5, -math.cos(r) * 5, .82); cam.rotation_euler = (math.radians(90), 0, r)
            sc.render.filepath = os.path.join(RENDER, f"{name}-{i}.png"); bpy.ops.render.render(write_still=True)


os.makedirs(OUT, exist_ok=True)
for n in ONLY or PEOPLE:
    build(n, PEOPLE[n])
