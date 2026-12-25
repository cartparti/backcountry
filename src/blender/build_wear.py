"""Footwear for the game's human, modelled in Blender and exported as glTF (game/wear.json).

Run with Blender's Python (bpy):  /home/user/blender-env/bin/python build_wear.py

Each boot is a lofted cage of horizontal rings (heel to toe, sole to collar) on a reference foot, 0.27 m long
and 0.105 m wide, heel at z = 0, toe toward +z, sole on y = 0 (three.js axes). A Subdivision Surface modifier
smooths the cage into the final shape. Soles, heels, laces and the cowboy boot's pull loops are separate
pieces of the same mesh. Each vertex carries a part id in its colour's red channel (id / 10):
  1 upper   2 trim (toe cap, rand, collar, stripe, band)   3 sole   4 laces   5 metal
In the game, the boot is scaled to the wearer's foot and skinned to the shin, foot and toes bones.
"""
import os, math, json, struct, base64
import bpy, bmesh

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.join(HERE, "wear.glb")
OUT_JSON = os.path.join(HERE, "..", "game", "wear.json")
N = 24  # points per ring


def to_bl(p):  # three.js (x, y up, z fwd) -> Blender (x, y back, z up)
    return (p[0], -p[2], p[1])


def ring(y, cz, azF, azB, axF, axB, p=2.2, x0=0.0):
    """a superellipse ring, its front (+z) and back halves and widths set separately"""
    pts = []
    for i in range(N):
        a = i / N * 2 * math.pi
        c, s = math.cos(a), math.sin(a)  # c: along z (front +), s: along x
        az = azF if c > 0 else azB
        t = (1 + c) / 2
        ax = axB + (axF - axB) * t * t
        e = 2 / p
        z = cz + az * math.copysign(abs(c) ** e, c)
        x = x0 + ax * math.copysign(abs(s) ** e, s)
        pts.append((x, y, z))
    return pts


def loft(bm, rings, cap_bottom=True, cap_top=False):
    vs = [[bm.verts.new(to_bl(p)) for p in r] for r in rings]
    for k in range(len(vs) - 1):
        for i in range(N):
            j = (i + 1) % N
            bm.faces.new((vs[k][i], vs[k][j], vs[k + 1][j], vs[k + 1][i]))
    if cap_bottom:
        bm.faces.new(list(reversed(vs[0])))
    if cap_top:
        bm.faces.new(vs[-1])
    return vs


def box(bm, c, h):  # an axis-aligned box (three.js coords), for laces and loops; subdivision rounds it
    vs = []
    for dx in (-1, 1):
        for dy in (-1, 1):
            for dz in (-1, 1):
                vs.append(bm.verts.new(to_bl((c[0] + dx * h[0], c[1] + dy * h[1], c[2] + dz * h[2]))))
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    for f in F:
        bm.faces.new([vs[i] for i in f])


# ------------------------------------------------------------------ the styles
# rings: (y, centre z, front half-length, back half-length, front half-width, back half-width, squareness)
STYLES = {
    "hiking": {
        "sole": dict(t=0.026, grow=1.07, heel=0),
        "rings": [(0.024, 0.135, 0.136, 0.135, 0.054, 0.043, 2.5), (0.042, 0.134, 0.136, 0.134, 0.055, 0.044, 2.5),
                  (0.062, 0.124, 0.123, 0.124, 0.052, 0.044, 2.3), (0.08, 0.104, 0.098, 0.104, 0.048, 0.044, 2.2),
                  (0.098, 0.088, 0.072, 0.088, 0.045, 0.044, 2.1), (0.118, 0.078, 0.056, 0.074, 0.043, 0.043, 2.0),
                  (0.145, 0.074, 0.05, 0.062, 0.044, 0.044, 2.0), (0.168, 0.073, 0.054, 0.062, 0.048, 0.048, 2.0),
                  (0.172, 0.073, 0.046, 0.054, 0.041, 0.041, 2.0), (0.15, 0.073, 0.043, 0.05, 0.038, 0.038, 2.0)],
        "laces": True,
        "trim": lambda x, y, z: (y > 0.152 and y < 0.175) or (z > 0.205 and y < 0.068) or y < 0.036,
    },
    "cowboy": {
        "sole": dict(t=0.013, grow=1.04, heel=0.042),
        "rings": [(0.012, 0.14, 0.15, 0.13, 0.044, 0.04, 2.3), (0.03, 0.14, 0.15, 0.13, 0.045, 0.041, 2.3),
                  (0.05, 0.13, 0.135, 0.125, 0.043, 0.042, 2.2), (0.072, 0.11, 0.105, 0.11, 0.043, 0.042, 2.1),
                  (0.095, 0.09, 0.075, 0.09, 0.043, 0.043, 2.0), (0.125, 0.078, 0.056, 0.072, 0.043, 0.043, 2.0),
                  (0.18, 0.075, 0.056, 0.064, 0.047, 0.047, 2.0), (0.24, 0.075, 0.06, 0.068, 0.051, 0.051, 2.0),
                  (0.3, 0.076, 0.066, 0.072, 0.056, 0.056, 2.0), (0.296, 0.076, 0.058, 0.064, 0.05, 0.05, 2.0),
                  (0.27, 0.076, 0.055, 0.061, 0.048, 0.048, 2.0)],
        "loops": True,
        "trim": lambda x, y, z: (0.205 < y < 0.218) or (0.24 < y < 0.248) or (z > 0.225 and y < 0.05),
    },
    "muck": {
        "sole": dict(t=0.03, grow=1.06, heel=0),
        "rings": [(0.028, 0.135, 0.136, 0.135, 0.055, 0.046, 2.5), (0.05, 0.133, 0.134, 0.133, 0.056, 0.047, 2.4),
                  (0.075, 0.12, 0.118, 0.12, 0.053, 0.048, 2.2), (0.1, 0.1, 0.09, 0.1, 0.051, 0.05, 2.1),
                  (0.13, 0.085, 0.07, 0.085, 0.052, 0.052, 2.0), (0.2, 0.08, 0.064, 0.072, 0.056, 0.056, 2.0),
                  (0.28, 0.08, 0.068, 0.074, 0.062, 0.062, 2.0), (0.37, 0.08, 0.07, 0.076, 0.065, 0.065, 2.0),
                  (0.374, 0.08, 0.062, 0.068, 0.057, 0.057, 2.0), (0.35, 0.08, 0.06, 0.066, 0.055, 0.055, 2.0)],
        "trim": lambda x, y, z: y > 0.318 or y < 0.062,
    },
    "runners": {
        "sole": dict(t=0.03, grow=1.05, heel=0),
        "rings": [(0.028, 0.134, 0.135, 0.134, 0.052, 0.042, 2.6), (0.042, 0.133, 0.134, 0.133, 0.053, 0.043, 2.5),
                  (0.058, 0.122, 0.12, 0.122, 0.05, 0.043, 2.3), (0.074, 0.105, 0.098, 0.105, 0.047, 0.043, 2.2),
                  (0.09, 0.085, 0.065, 0.085, 0.043, 0.042, 2.0), (0.093, 0.082, 0.05, 0.068, 0.037, 0.037, 2.0),
                  (0.08, 0.082, 0.046, 0.064, 0.035, 0.035, 2.0)],
        "laces": True, "low": True,
        "trim": lambda x, y, z: abs(x) > 0.03 and 0.04 < y < 0.062 and 0.05 < z < 0.2 and abs((y - 0.04) - (z - 0.05) * 0.12) < 0.008,
    },
}


def build(name, S):
    bm = bmesh.new()
    R = [ring(*r) for r in S["rings"]]
    loft(bm, R, cap_bottom=True)
    # the sole: the first ring grown a little, extruded down to the ground, plus a heel block
    so = S["sole"]
    r0 = S["rings"][0]
    soleR = [ring(y, r0[1], r0[2] * so["grow"], r0[3] * so["grow"], r0[4] * so["grow"], r0[5] * so["grow"], r0[6]) for y in (0.0, so["t"] * 0.5, so["t"])]
    loft(bm, soleR, cap_bottom=True, cap_top=True)
    if so["heel"]:  # a stacked riding heel under the back of the foot
        hb = [ring(y, 0.04, 0.038, 0.035, 0.032, 0.032, 2.6) for y in (0.0, so["heel"] * 0.5, so["heel"] + so["t"])]
        loft(bm, hb, cap_bottom=True, cap_top=True)
    if S.get("laces"):
        for k in range(5 if not S.get("low") else 4):
            y = 0.07 + k * (0.019 if not S.get("low") else 0.006)
            # the front of the shoe at this height (interpolated from the rings)
            rs = S["rings"]
            for a, b in zip(rs, rs[1:]):
                if a[0] <= y <= b[0] or (k == 0 and y < a[0]):
                    t = 0 if b[0] == a[0] else max(0, min(1, (y - a[0]) / (b[0] - a[0])))
                    zf = (a[1] + a[2]) * (1 - t) + (b[1] + b[2]) * t
                    break
            else:
                zf = rs[-1][1] + rs[-1][2]
            if S.get("low"):
                zf = 0.2 - k * 0.022; y = 0.066 + k * 0.006
            box(bm, (0, y + 0.003, zf - 0.002), (0.019, 0.0028, 0.004))
    if S.get("loops"):
        for sx in (-1, 1):
            box(bm, (sx * 0.05, 0.31, 0.076), (0.004, 0.018, 0.008))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for pl in me.polygons:
        pl.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    md = ob.modifiers.new("sub", "SUBSURF"); md.levels = 2; md.render_levels = 2
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier="sub")
    ob.select_set(False)
    # part ids by position (three.js coordinates)
    me = ob.data
    col = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    sole_top = so["t"] + 0.002
    heel_top = so["heel"] + so["t"] if so["heel"] else 0
    for v in me.vertices:
        x, z, y = v.co.x, -v.co.y, v.co.z
        pid = 1
        if y < sole_top + 0.001 or (heel_top and y < heel_top + 0.002 and z < 0.085):
            pid = 3
        elif S["trim"](x, y, z):
            pid = 2
        col.data[v.index].color = (pid / 10, 0, 0, 1)
    me.color_attributes.active_color = col
    mt = bpy.data.materials.get("boot") or bpy.data.materials.new("boot")
    me.materials.append(mt)
    return ob


bpy.ops.wm.read_factory_settings(use_empty=True)
objs = [build(k, v) for k, v in STYLES.items()]
# laces get their own id: the small boxes are the only parts above the upper's front surface at those heights;
# mark them by building them as a separate pass would be cleaner, so re-tag by size of connected pieces instead
for ob in objs:
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    seen = set(); col = me.color_attributes["Col"]
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, island = [v], []
        while stack:
            u = stack.pop()
            if u.index in seen:
                continue
            seen.add(u.index); island.append(u.index)
            for e in u.link_edges:
                stack.append(e.other_vert(u))
        if len(island) < 400:  # laces and pull loops
            for i in island:
                col.data[i].color = (0.4 if ob.name != "cowboy" else 0.2, 0, 0, 1)
    bm.free()
    print(ob.name, len(me.vertices), "verts", len(me.polygons), "faces")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_vertex_color="ACTIVE", export_normals=True,
                          export_materials="EXPORT", export_yup=True, export_texcoords=False, export_animations=False)

b = open(OUT_GLB, "rb").read()
jl = struct.unpack("<I", b[12:16])[0]
j = json.loads(b[20:20 + jl])
bl = struct.unpack("<I", b[20 + jl:24 + jl])[0]
j["buffers"][0]["uri"] = "data:application/octet-stream;base64," + base64.b64encode(b[28 + jl:28 + jl + bl]).decode()
j["extras"] = {"ref": {"length": 0.27, "width": 0.105, "heelZ": 0.0}, "parts": ["", "upper", "trim", "sole", "laces", "metal"]}
open(OUT_JSON, "w").write(json.dumps(j, separators=(",", ":")))
print("wrote", OUT_JSON, os.path.getsize(OUT_JSON))
