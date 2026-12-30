"""Shared helpers for the Blender build scripts.

Everything here is original procedural geometry: no photos, scans or third-party
assets are used. Run through Blender's bundled Python (numpy is included).
"""
import math

import bmesh
import bpy
import numpy as np


# ----------------------------------------------------------------------------
# Noise (vectorised value noise, good enough for rock shapes)
# ----------------------------------------------------------------------------
def _hash3(ix, iy, iz, seed):
    n = ix * 374761393 + iy * 668265263 + iz * 2147483647 + seed * 974711
    n = (n ^ (n >> 13)) * 1274126177
    n = n ^ (n >> 16)
    return (n & 0xFFFFFF).astype(np.float64) / float(0xFFFFFF)


def vnoise(x, y, z=0.0, seed=0):
    """Value noise in [-1, 1]. x, y, z are arrays (broadcastable)."""
    x, y, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(y, float), np.asarray(z, float))
    x0 = np.floor(x).astype(np.int64)
    y0 = np.floor(y).astype(np.int64)
    z0 = np.floor(z).astype(np.int64)
    fx, fy, fz = x - x0, y - y0, z - z0
    ux = fx * fx * (3 - 2 * fx)
    uy = fy * fy * (3 - 2 * fy)
    uz = fz * fz * (3 - 2 * fz)

    def h(dx, dy, dz):
        return _hash3(x0 + dx, y0 + dy, z0 + dz, seed)

    c00 = h(0, 0, 0) * (1 - ux) + h(1, 0, 0) * ux
    c10 = h(0, 1, 0) * (1 - ux) + h(1, 1, 0) * ux
    c01 = h(0, 0, 1) * (1 - ux) + h(1, 0, 1) * ux
    c11 = h(0, 1, 1) * (1 - ux) + h(1, 1, 1) * ux
    c0 = c00 * (1 - uy) + c10 * uy
    c1 = c01 * (1 - uy) + c11 * uy
    return (c0 * (1 - uz) + c1 * uz) * 2 - 1


def fbm(x, y, z=0.0, seed=0, octaves=4, lac=2.0, gain=0.5):
    total = 0.0
    amp = 1.0
    norm = 0.0
    f = 1.0
    for i in range(octaves):
        total = total + amp * vnoise(np.asarray(x) * f, np.asarray(y) * f, np.asarray(z) * f, seed + i * 17)
        norm += amp
        amp *= gain
        f *= lac
    return total / norm


def smoothstep(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def terrace(z, step, sharp=0.75):
    """Turn a smooth height into stepped strata benches with sloped risers."""
    q = z / step
    f = q - np.floor(q)
    riser = smoothstep(sharp, 1.0, f)
    return (np.floor(q) + riser) * step


def strata_profile(z, seed=0):
    """Horizontal relief of layered sandstone as a function of height (metres).

    Returns roughly [-1, 1]: positive = a harder layer that sticks out.
    """
    z = np.asarray(z, float)
    a = vnoise(z * 0.55, 0.0, 0.0, seed)            # beds a couple of metres thick
    b = vnoise(z * 1.9, 3.1, 0.0, seed + 5)          # thinner beds
    c = vnoise(z * 6.0, 7.7, 0.0, seed + 9)          # fine laminations
    v = 0.6 * np.tanh(a * 3.0) + 0.3 * np.tanh(b * 3.0) + 0.1 * c
    return v


# ----------------------------------------------------------------------------
# Curves
# ----------------------------------------------------------------------------
def catmull(points, samples_per_seg=16):
    """Centripetal-ish Catmull-Rom through 2D/3D control points."""
    p = np.asarray(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for i in range(1, len(p) - 2):
        p0, p1, p2, p3 = p[i - 1], p[i], p[i + 1], p[i + 2]
        for j in range(samples_per_seg):
            t = j / samples_per_seg
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(p[-2])
    return np.asarray(out)


def interp_along(ctrl_t, ctrl_v, t):
    """Smooth (cosine) interpolation of control values along t."""
    ctrl_t = np.asarray(ctrl_t, float)
    ctrl_v = np.asarray(ctrl_v, float)
    idx = np.clip(np.searchsorted(ctrl_t, t) - 1, 0, len(ctrl_t) - 2)
    t0, t1 = ctrl_t[idx], ctrl_t[idx + 1]
    f = np.clip((t - t0) / (t1 - t0), 0, 1)
    f = f * f * (3 - 2 * f)
    return ctrl_v[idx] * (1 - f) + ctrl_v[idx + 1] * f


def sd_polyline(px, py, line):
    """Unsigned distance from points to a 2D polyline, plus the side sign.

    Returns (dist, side) where side > 0 means the point lies to the right of
    the walking direction.
    """
    px = np.asarray(px, float)
    py = np.asarray(py, float)
    best = np.full(px.shape, 1e9)
    side = np.zeros(px.shape)
    for i in range(len(line) - 1):
        ax, ay = line[i]
        bx, by = line[i + 1]
        dx, dy = bx - ax, by - ay
        l2 = dx * dx + dy * dy
        t = np.clip(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1)
        cx, cy = ax + t * dx, ay + t * dy
        d = np.hypot(px - cx, py - cy)
        cross = dx * (py - ay) - dy * (px - ax)   # >0 = left of direction
        closer = d < best
        best = np.where(closer, d, best)
        side = np.where(closer, -np.sign(cross), side)
    return best, side


# ----------------------------------------------------------------------------
# Mesh helpers
# ----------------------------------------------------------------------------
def grid_faces(nu, nv, wrap_u=False):
    faces = []
    for v in range(nv - 1):
        for u in range(nu - 1 if not wrap_u else nu):
            a = v * nu + u
            b = v * nu + (u + 1) % nu
            c = (v + 1) * nu + (u + 1) % nu
            d = (v + 1) * nu + u
            faces.append((a, b, c, d))
    return faces


def make_object(name, verts, faces, collection=None, smooth=True, material=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    (collection or bpy.context.scene.collection).objects.link(obj)
    if material is not None:
        mesh.materials.append(material)
    return obj


def get_material(name, color=(0.8, 0.8, 0.8), rough=0.9):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get("Principled BSDF")
        if bsdf is not None:
            bsdf.inputs["Base Color"].default_value = (*color, 1.0)
            bsdf.inputs["Roughness"].default_value = rough
    return mat


def paint_vertex_data(obj, seed=0, tint_scale=0.08, extra=None):
    """Bake helper data into a colour attribute for the rock shader.

    R = convexity (0.5 flat, >0.5 ridge, <0.5 crease) for painted edge light
    G = caller supplied channel (defaults to 1)
    B = large-scale random tint so repeated rocks do not look identical
    """
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.normal_update()
    n = len(bm.verts)
    conv = np.zeros(n)
    co = np.zeros((n, 3))
    for v in bm.verts:
        co[v.index] = v.co
        if not v.link_edges:
            continue
        acc = np.zeros(3)
        elen = 0.0
        for e in v.link_edges:
            o = e.other_vert(v)
            acc += np.array(o.co)
            elen += e.calc_length()
        k = len(v.link_edges)
        lap = acc / k - np.array(v.co)
        mean_len = max(elen / k, 1e-5)
        conv[v.index] = -float(np.dot(lap, np.array(v.normal))) / mean_len
    bm.free()
    # light smoothing of the convexity keeps it painterly instead of noisy
    r = np.clip(0.5 + conv * 1.6, 0.0, 1.0)
    wm = obj.matrix_world
    w = co @ np.array(wm.to_3x3()).T + np.array(wm.translation)
    b = np.clip(0.5 + 0.5 * fbm(w[:, 0] * tint_scale, w[:, 1] * tint_scale, w[:, 2] * tint_scale, seed=seed + 31,
                                 octaves=3), 0, 1)
    g = np.ones(n) if extra is None else np.clip(extra, 0, 1)
    attr = mesh.color_attributes.get("Color")
    if attr is None:
        attr = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    data = np.stack([r, g, b, np.ones(n)], axis=1).astype(np.float32)
    attr.data.foreach_set("color", data.ravel())
    mesh.color_attributes.active_color = attr
    mesh.color_attributes.render_color_index = mesh.color_attributes.find("Color")
    mesh.update()


# ----------------------------------------------------------------------------
# Rock generators
# ----------------------------------------------------------------------------
def boulder(name, radius=1.0, seed=0, squash=0.7, subdiv=3, rough=0.28, collection=None, material=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    co = np.array([v.co[:] for v in bm.verts])
    d = co / np.linalg.norm(co, axis=1, keepdims=True)
    big = fbm(d[:, 0] * 1.1, d[:, 1] * 1.1, d[:, 2] * 1.1, seed=seed, octaves=3)
    small = fbm(d[:, 0] * 3.5, d[:, 1] * 3.5, d[:, 2] * 3.5, seed=seed + 3, octaves=2)
    r = 1.0 + rough * big + rough * 0.25 * small
    # chunky facets: flatten towards a few random planes like weathered blocks
    rng = np.random.default_rng(seed)
    p = d * r[:, None]
    for _ in range(5):
        nrm = rng.normal(size=3)
        nrm /= np.linalg.norm(nrm)
        lim = rng.uniform(0.62, 0.9)
        over = p @ nrm - lim
        p = p - np.outer(np.clip(over, 0, None) * 0.85, nrm)
    p[:, 2] *= squash
    p *= radius
    strata = strata_profile(p[:, 2] * 2.2 / max(radius, 0.2), seed)
    hor = p[:, :2] / (np.linalg.norm(p[:, :2], axis=1, keepdims=True) + 1e-6)
    p[:, :2] += hor * strata[:, None] * 0.035 * radius
    for v, c in zip(bm.verts, p):
        v.co = c
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    (collection or bpy.context.scene.collection).objects.link(obj)
    if material is not None:
        mesh.materials.append(material)
    return obj


def butte(name, footprint, height, base_z=0.0, seed=0, skirt=0.0, taper=0.12, n_around=160, n_up=48,
          relief=0.9, crack=0.6, top_bulge=1.5, collection=None, material=None, overhang=0.0):
    """Layered sandstone mass (fin, butte or mesa) grown from a 2D footprint.

    footprint: closed loop of (x, y). The wall is displaced horizontally by a
    strata profile so harder beds stick out, with vertical joints and noise.
    """
    fp = np.asarray(footprint, float)
    # resample the loop evenly
    seg = np.hypot(*(np.roll(fp, -1, axis=0) - fp).T)
    cum = np.concatenate([[0], np.cumsum(seg)])
    total = cum[-1]
    s = np.linspace(0, total, n_around, endpoint=False)
    loop = np.vstack([fp, fp[0]])
    fx = np.interp(s, cum, loop[:, 0])
    fy = np.interp(s, cum, loop[:, 1])
    tx = np.roll(fx, -1) - np.roll(fx, 1)
    ty = np.roll(fy, -1) - np.roll(fy, 1)
    tl = np.hypot(tx, ty) + 1e-9
    nx, ny = ty / tl, -tx / tl
    # make sure normals point outwards
    cx, cy = fx.mean(), fy.mean()
    if np.mean(nx * (fx - cx) + ny * (fy - cy)) < 0:
        nx, ny = -nx, -ny
    size = math.sqrt(max((fx.max() - fx.min()) * (fy.max() - fy.min()), 1.0))

    verts = []
    vs = np.linspace(0, 1, n_up)
    for v in vs:
        z = base_z + v * height
        # inward taper with height, optional talus skirt at the foot
        off = -taper * size * 0.5 * (v ** 1.6)
        if skirt > 0:
            off = off + skirt * size * 0.5 * (1 - smoothstep(0.0, 0.3, v)) ** 1.5
        if overhang > 0:
            off = off + overhang * smoothstep(0.12, 0.45, v)                 # upper beds lean out over the path
            off = off - overhang * 1.1 * (1 - smoothstep(0.0, 0.14, v))   # undercut at walking height
        st = strata_profile(z + 0.6 * vnoise(s * 0.02, 0.0, 0.0, seed + 2), seed)
        joints = np.abs(vnoise(s * 0.16, v * 0.35, 0.0, seed + 11)) ** 0.6     # vertical joints / flutes
        nz = fbm(fx * 0.12, fy * 0.12, z * 0.12, seed=seed + 21, octaves=3)
        fine = fbm(fx * 0.6, fy * 0.6, z * 0.6, seed=seed + 23, octaves=2)
        d = off + relief * 0.55 * st + crack * (0.5 - joints) * 1.2 + 1.2 * relief * nz + 0.18 * fine
        if skirt > 0:
            d = d * (0.35 + 0.65 * smoothstep(0.05, 0.3, v))
        # close in at the very top so the cap is rounded
        d = d - (v ** 6) * size * 0.04
        px = fx + nx * d
        py = fy + ny * d
        pz = np.full_like(px, z) + 0.25 * fbm(fx * 0.05, fy * 0.05, 0.0, seed=seed + 40, octaves=2) * v * height * 0.08
        for a in range(n_around):
            verts.append((px[a], py[a], pz[a]))
    faces = grid_faces(n_around, n_up, wrap_u=True)
    # cap: concentric rings shrinking to the centre with a gentle dome and noise
    top = np.array(verts[-n_around:])
    ccx, ccy, ccz = top[:, 0].mean(), top[:, 1].mean(), top[:, 2].mean()
    rings = 7
    base_index = len(verts) - n_around
    prev = base_index
    for r in range(1, rings + 1):
        k = 1 - r / rings
        ring_start = len(verts)
        if r == rings:
            verts.append((ccx, ccy, ccz + top_bulge))
            for a in range(n_around):
                faces.append((prev + a, prev + (a + 1) % n_around, ring_start))
            break
        for a in range(n_around):
            x = ccx + (top[a, 0] - ccx) * k
            y = ccy + (top[a, 1] - ccy) * k
            dome = top_bulge * (1 - k ** 2)
            z = top[a, 2] * k + ccz * (1 - k) + dome + 0.5 * fbm(x * 0.15, y * 0.15, 0.0, seed=seed + 50, octaves=3)
            verts.append((x, y, z))
        for a in range(n_around):
            faces.append((prev + a, prev + (a + 1) % n_around, ring_start + (a + 1) % n_around, ring_start + a))
        prev = ring_start
    obj = make_object(name, verts, faces, collection=collection, material=material)
    return obj


def export_glb(path, objects, vertex_colors=True, materials=True):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    kwargs = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="EXPORT" if materials else "NONE",
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_cameras=False,
        export_lights=False,
    )
    if vertex_colors:
        kwargs["export_vertex_color"] = "ACTIVE"
        kwargs["export_active_vertex_color_when_no_material"] = True
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError:
        for k in ("export_vertex_color", "export_active_vertex_color_when_no_material"):
            kwargs.pop(k, None)
        bpy.ops.export_scene.gltf(**kwargs)


# ----------------------------------------------------------------------------
# Sculpt pass: turns a smooth generated mass into chiselled, bedded sandstone
# ----------------------------------------------------------------------------
def _bed_offsets(z, seed, thick=(0.25, 1.1)):
    """Piecewise-constant value in [-1, 1] per bed, with a narrow sloped riser between beds."""
    rng = np.random.default_rng(seed)
    z0, z1 = float(z.min()) - 1.0, float(z.max()) + 1.0
    edges = [z0]
    while edges[-1] < z1:
        edges.append(edges[-1] + rng.uniform(*thick))
    edges = np.array(edges)
    vals = rng.uniform(-1, 1, size=len(edges))
    # a few hard caprock beds stick out further
    hard = rng.random(len(edges)) < 0.18
    vals[hard] = rng.uniform(0.9, 1.5, size=int(hard.sum()))
    idx = np.clip(np.searchsorted(edges, z) - 1, 0, len(edges) - 2)
    f = (z - edges[idx]) / (edges[idx + 1] - edges[idx])
    riser = smoothstep(0.0, 0.14, f)                     # undercut just above each joint
    prev = vals[np.clip(idx - 1, 0, len(vals) - 1)]
    return prev * (1 - riser) + vals[idx] * riser


def sculpt(obj, voxel=0.1, seed=0, ledge=0.22, bed_thick=(0.25, 1.1), chips=200, chip_radius=(0.5, 1.6),
           chip_depth=0.35, cracks=30, crack_depth=0.18, decimate=0.45, sharp_angle=0.6):
    """Voxel remesh, stepped beds, fracture facets and joints, then decimate with crisp edges."""
    mesh = obj.data
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.holes_fill(bm, edges=bm.edges[:], sides=0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mats = list(mesh.materials)

    mod = obj.modifiers.new("remesh", "REMESH")
    mod.mode = "VOXEL"
    mod.voxel_size = voxel
    dg = bpy.context.evaluated_depsgraph_get()
    new = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.clear()
    obj.data = new
    bpy.data.meshes.remove(mesh)
    mesh = new
    if not mesh.materials:
        for m in mats:
            mesh.materials.append(m)

    n = len(mesh.vertices)
    co = np.zeros(n * 3)
    mesh.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    nr = np.zeros(n * 3)
    mesh.vertex_normals.foreach_get("vector", nr)
    nr = nr.reshape(-1, 3)
    rng = np.random.default_rng(seed + 77)

    # 1. stepped beds: each bed moves in or out along the horizontal part of the normal
    steep = smoothstep(0.92, 0.6, np.abs(nr[:, 2]))
    hn = nr[:, :2] / (np.linalg.norm(nr[:, :2], axis=1, keepdims=True) + 1e-6)
    zw = co[:, 2] + 0.12 * fbm(co[:, 0] * 0.08, co[:, 1] * 0.08, 0.0, seed=seed + 3, octaves=2)
    bed = _bed_offsets(zw, seed + 5, bed_thick)
    co[:, :2] += hn * (bed * ledge * steep)[:, None]

    # 2. fracture facets: slices that take a flat chip off the surface
    size = float(np.linalg.norm(co.max(axis=0) - co.min(axis=0)))
    for _ in range(chips):
        i = int(rng.integers(0, n))
        c = co[i].copy()
        nrm = nr[i] + rng.normal(scale=0.45, size=3)
        nrm[2] *= 0.5                                      # mostly vertical breaks, like spalled slabs
        nrm /= np.linalg.norm(nrm) + 1e-9
        rad = rng.uniform(*chip_radius)
        depth = rng.uniform(0.25, 1.0) * chip_depth * rad
        d = co - c
        near = np.einsum("ij,ij->i", d, d) < rad * rad
        if not near.any():
            continue
        dn = d[near]
        over = dn @ nrm + depth
        fall = smoothstep(rad, rad * 0.55, np.linalg.norm(dn, axis=1))
        co[near] -= np.outer(np.clip(over, 0, None) * fall, nrm)

    # 3. vertical joints: narrow grooves that run through a few beds
    zmin, zmax = co[:, 2].min(), co[:, 2].max()
    for _ in range(cracks):
        ang = rng.uniform(0, math.pi)
        m = np.array([math.cos(ang), math.sin(ang)])
        i = int(rng.integers(0, n))
        off = co[i, :2] @ m
        za = rng.uniform(zmin, zmax)
        zb = za + rng.uniform(1.0, 5.0)
        w = rng.uniform(0.05, 0.14)
        dist = np.abs(co[:, :2] @ m - off)
        local = np.linalg.norm(co[:, :2] - co[i, :2], axis=1) < max(3.0, size * 0.08)
        sel = (dist < w) & (co[:, 2] > za) & (co[:, 2] < zb) & local
        if sel.any():
            g = (1 - (dist[sel] / w) ** 2) * crack_depth * steep[sel]
            co[sel] -= nr[sel] * g[:, None]

    mesh.vertices.foreach_set("co", co.ravel())
    mesh.update()

    if decimate < 1.0:
        mod = obj.modifiers.new("dec", "DECIMATE")
        mod.ratio = decimate
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
        obj.modifiers.clear()
        obj.data = new
        bpy.data.meshes.remove(mesh)
        mesh = new
        if not mesh.materials:
            for m in mats:
                mesh.materials.append(m)

    bm = bmesh.new()
    bm.from_mesh(mesh)
    for e in bm.edges:
        if len(e.link_faces) == 2:
            e.smooth = e.calc_face_angle(0.0) < sharp_angle
    for f in bm.faces:
        f.smooth = True
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return obj
