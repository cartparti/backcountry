"""Backcountry vehicles, workshop props and the home property, modelled in Blender at real-world size.

Run:  ../../blender-env/bin/python build_cars.py   ->  ../game/cars.json

Each rig is built from bevelled side-profile prisms, boxes and cylinders, the
way a hard-surface artist blocks out a car. The shapes follow real trucks of the
kind Utah overlanders drive; the in-game names are fictional and no badges or
logos are modelled.

Coordinates in this file are game coordinates in metres: x right, y up, z forward,
ground at y = 0. Every rig exports as three meshes:
  <id>_paint  body panels (tinted with the paint colour in-game)
  <id>_trim   glass, lights, rubber, chrome, plastic and the like
  <id>_hood   the bonnet, modelled around its hinge, so the workshop can open it
plus meta (wheel centres, mount points, hood hinge) in the glTF extras.
Shared workshop props (engine, lift, tools) are exported here too.
"""
import bpy, bmesh, math, os, json, random

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
random.seed(3)

BLACK, RUBBER, GREY, CHROME, GLASS = "#1c1e20", "#141414", "#5d6166", "#c9ced3", "#1f2d36"
LAMP, AMBER, TAIL, WHITE, PAINT = "#f3efd9", "#e48a22", "#a8221b", "#e9e7e0", "#e8e8e8"


def hexrgb(h):
    h = h.lstrip("#")
    return tuple((int(h[i:i + 2], 16) / 255) for i in (0, 2, 4))


def B(x, y, z):
    """Game coords -> Blender coords (the glTF exporter turns Blender -Y into +Z forward)."""
    return (x, -z, y)


class Model:
    def __init__(self, name, groups=("paint", "trim", "hood")):
        self.name = name
        self.bm = {g: bmesh.new() for g in groups}
        self.cl = {g: b.loops.layers.color.new("Col") for g, b in self.bm.items()}
        self.pivot = {}

    def _finish(self, grp, before, col, bev, seg=2):
        bm = self.bm[grp]
        new = [f for f in bm.faces if f not in before]
        bmesh.ops.recalc_face_normals(bm, faces=new)
        if bev > 0:
            edges = list({e for f in new for e in f.edges})
            bmesh.ops.bevel(bm, geom=edges, offset=bev, offset_type='OFFSET', segments=seg, profile=0.5,
                            affect='EDGES', clamp_overlap=True)
            new = [f for f in bm.faces if f not in before]
        rgb = hexrgb(col)
        for f in new:
            f.smooth = False
            for l in f.loops:
                l[self.cl[grp]] = (*rgb, 1.0)

    def prism(self, grp, col, prof, x0, x1, bev=0.03, tuck=None, seg=2):
        """Extrude a side profile [(z, y), ...] across x0..x1. tuck(x, y) -> x bends the sides."""
        bm = self.bm[grp]; before = set(bm.faces)
        T = tuck or (lambda x, y: x)
        L = [bm.verts.new(B(T(x0, y), y, z)) for z, y in prof]
        R = [bm.verts.new(B(T(x1, y), y, z)) for z, y in prof]
        bm.faces.new(L); bm.faces.new(R[::-1])
        n = len(prof)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new([L[i], R[i], R[j], L[j]])
        self._finish(grp, before, col, bev, seg)

    def box(self, grp, col, c, s, bev=0.02, tuck=None):
        x, y, z = c; sx, sy, sz = s
        self.prism(grp, col, [(z - sz / 2, y - sy / 2), (z + sz / 2, y - sy / 2), (z + sz / 2, y + sy / 2), (z - sz / 2, y + sy / 2)],
                   x - sx / 2, x + sx / 2, bev, tuck)

    def mirror_box(self, grp, col, c, s, bev=0.02):
        self.box(grp, col, c, s, bev); self.box(grp, col, (-c[0], c[1], c[2]), s, bev)

    def cyl(self, grp, col, c, r, length, axis="z", seg=16, r2=None, bev=0.0):
        bm = self.bm[grp]; before = set(bm.faces)
        from mathutils import Matrix
        rot = {"z": Matrix.Rotation(math.pi / 2, 4, 'X'), "x": Matrix.Rotation(math.pi / 2, 4, 'Y'), "y": Matrix.Identity(4)}[axis]
        m = Matrix.Translation(B(*c)) @ rot
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=length, matrix=m)
        self._finish(grp, before, col, bev, 1)

    def tyre(self, grp, c, d, w, axis="z", rim=GREY):
        self.cyl(grp, RUBBER, c, d / 2, w, axis, 20, bev=0.025)
        off = {"z": (0, 0, w / 2), "x": (w / 2, 0, 0), "y": (0, w / 2, 0)}[axis]
        sgn = 1
        self.cyl(grp, rim, tuple(c[i] + off[i] * sgn * 1.02 for i in range(3)), d * 0.3, 0.02, axis, 16)

    def export(self, keep_pivot=()):
        objs = []
        for g, bm in self.bm.items():
            if not bm.faces:
                continue
            me = bpy.data.meshes.new(f"{self.name}_{g}")
            bm.to_mesh(me); bm.free()
            me.color_attributes.active_color_index = 0
            me.color_attributes.render_color_index = 0
            ob = bpy.data.objects.new(f"{self.name}_{g}", me)
            bpy.context.scene.collection.objects.link(ob)
            mat = bpy.data.materials.get("Car") or make_material()
            me.materials.append(mat)
            print(f"{ob.name}: {len(me.polygons)} faces")
            objs.append(ob)
        return objs


def make_material():
    mat = bpy.data.materials.new("Car")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeVertexColor"); attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    return mat


# ---------------------------------------------------------------- shared body-building blocks
def arch_profile(z_rear, z_front, y_bottom, y_top, arches, y_front_top=None, y_rear_top=None, front_round=0.0, rear_round=0.0, segs=10):
    """Side silhouette of a lower body, with semicircular wheel-arch cut-outs.
    arches: [(z_centre, radius, y_centre)], rear to front."""
    pts = [(z_rear, y_bottom)]
    for zc, r, yc in sorted(arches):
        # the arc runs over the top of the wheel, from the rear edge to the front edge
        h = max(0.0, y_bottom - yc)
        a0 = math.asin(min(1, h / r)) if h else 0.0
        pts.append((zc - r * math.cos(a0), y_bottom))
        for k in range(1, segs):
            a = math.pi - a0 - (math.pi - 2 * a0) * k / segs
            pts.append((zc + r * math.cos(a), yc + r * math.sin(a)))
        pts.append((zc + r * math.cos(a0), y_bottom))
    pts.append((z_front, y_bottom))
    yt_f = y_front_top if y_front_top is not None else y_top
    yt_r = y_rear_top if y_rear_top is not None else y_top
    if front_round:
        pts += [(z_front, yt_f - front_round), (z_front - front_round * 0.35, yt_f)]
    else:
        pts.append((z_front, yt_f))
    if rear_round:
        pts += [(z_rear + rear_round * 0.35, yt_r), (z_rear, yt_r - rear_round)]
    else:
        pts.append((z_rear, yt_r))
    return pts


def bottom_line(z_rear, z_front, y_bottom, arches, segs=10):
    pts = arch_profile(z_rear, z_front, y_bottom, y_bottom + 1, arches, segs=segs)
    return pts[:-2]


def body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, arches, floor_y, slab=0.3, fr=0.1, rr=0.06, rear_top=None, x_in=0.0, bev=0.03):
    """Lower body: two side slabs carrying the wheel arches and the fender line, and a centre tub
    that drops to the engine-bay floor under the bonnet, so the bonnet can open onto a real bay."""
    rt = belt if rear_top is None else rear_top
    hw = W / 2 - x_in
    side = bottom_line(zr, zf, sill, arches) + [(zf, hoodF - 0.05 - fr), (zf - fr * 0.4, hoodF - 0.05), (z_ws + 0.02, hoodR - 0.05),
                                               (z_ws, belt), (zr + rr * 0.4, rt), (zr, rt - rr)]
    for s in (-1, 1):
        m.prism("paint", PAINT, side, s * (hw - slab), s * hw, bev)
    ti = hw - slab + 0.02
    tub = [(zr, sill + 0.02), (zf - 0.02, sill + 0.02), (zf - 0.02, hoodF - 0.06), (zf - 0.14, hoodF - 0.06), (zf - 0.14, floor_y),
           (z_ws + 0.02, floor_y), (z_ws + 0.02, belt - 0.02), (zr + 0.02, rt - 0.02)]
    m.prism("paint", PAINT, tub, -ti, ti, 0.0)
    m.box("trim", "#24262a", (0, floor_y + 0.01, (z_ws + zf) / 2 - 0.05), (2 * ti - 0.02, 0.02, zf - z_ws - 0.25), 0)
    m.bay = [round(v, 3) for v in (floor_y, (z_ws + zf - 0.14) / 2, zf - z_ws - 0.2, 2 * ti, hoodR - 0.05)]


def flare(m, grp, col, zc, r_in, r_out, yc, ymin, x0, x1, segs=12, bev=0.012):
    a0 = math.asin(max(-1, min(1, (ymin - yc) / r_out))) if ymin > yc else 0.0
    a1 = math.asin(max(-1, min(1, (ymin - yc) / r_in))) if ymin > yc else 0.0
    outer = [(zc + r_out * math.cos(a), yc + r_out * math.sin(a)) for a in [a0 + (math.pi - 2 * a0) * i / segs for i in range(segs + 1)]]
    inner = [(zc + r_in * math.cos(a), yc + r_in * math.sin(a)) for a in [math.pi - a1 - (math.pi - 2 * a1) * i / segs for i in range(segs + 1)]]
    m.prism(grp, col, outer + inner, x0, x1, bev)


def tuck_fn(W, y0, y1, inset):
    def f(x, y):
        k = 0 if y <= y0 else min(1, (y - y0) / max(1e-3, y1 - y0))
        return x - math.copysign(inset * k, x)
    return f


def greenhouse(m, W, belt, roof, z_ws, z_wt, z_rt, z_rb, inset, pillars, roof_col=None, frame=0.05, roof_th=0.05):
    """Glass cabin on the beltline: glass prism, painted pillars and a roof skin.
    pillars: list of (z_bottom, z_top, width) running from the belt to the roof line."""
    t = tuck_fn(W, belt, roof, inset)
    gx = W / 2 - 0.05
    m.prism("trim", GLASS, [(z_rb, belt), (z_ws, belt), (z_wt, roof), (z_rt, roof)], -gx, gx, 0.02, t)
    rc = roof_col or None
    grp, col = ("trim", rc) if rc else ("paint", PAINT)
    # roof skin, a touch proud of the glass
    m.prism(grp, col, [(z_rt - 0.01, roof - 0.02), (z_wt + 0.01, roof - 0.02), (z_wt - 0.02, roof + roof_th), (z_rt + 0.02, roof + roof_th)],
            -(gx + 0.012 - inset), gx + 0.012 - inset, 0.02)
    for zb, zt, w in pillars:
        for s in (-1, 1):
            x0 = s * (gx - 0.03); x1 = s * (gx + 0.012)
            m.prism(grp if rc else "paint", col, [(zb - w / 2, belt - 0.01), (zb + w / 2, belt - 0.01), (zt + w / 2, roof), (zt - w / 2, roof)],
                    min(x0, x1), max(x0, x1), 0.008, t)
    # header and base frames around the windscreen
    m.prism("paint", PAINT, [(z_ws - 0.02, belt - 0.01), (z_ws + 0.03, belt - 0.01), (z_ws + 0.03, belt + frame), (z_ws - 0.02, belt + frame)], -gx, gx, 0.01)


def lamp_round(m, c, r, bezel=BLACK, lens=LAMP, depth=0.05):
    m.cyl("trim", bezel, c, r * 1.25, depth, "z", 18)
    m.cyl("trim", lens, (c[0], c[1], c[2] + depth / 2 + 0.004), r, 0.012, "z", 18)


def grille_bars(m, cx, cy, z, w, h, n, col=CHROME, back=BLACK, horiz=True):
    m.box("trim", back, (cx, cy, z - 0.01), (w, h, 0.03), 0.008)
    for i in range(n):
        if horiz:
            m.box("trim", col, (cx, cy - h / 2 + (i + 0.5) * h / n, z + 0.008), (w * 0.98, h / n * 0.45, 0.02), 0.004)
        else:
            m.box("trim", col, (cx - w / 2 + (i + 0.5) * w / n, cy, z + 0.008), (w / n * 0.45, h * 0.96, 0.02), 0.004)


def mirrors(m, x, y, z, big=False):
    s = 1.35 if big else 1
    for sg in (-1, 1):
        m.box("trim", BLACK, (sg * (x + 0.06 * s), y, z), (0.12 * s, 0.03, 0.03), 0.008)
        m.box("trim", BLACK, (sg * (x + 0.14 * s), y + 0.05 * s, z - 0.01), (0.04, 0.14 * s, 0.2 * s), 0.015)
        m.box("trim", "#8fa3ad", (sg * (x + 0.14 * s), y + 0.05 * s, z - 0.035 * s), (0.035, 0.12 * s, 0.01), 0.002)


def seam_v(m, x, y0, y1, z):
    for s in (-1, 1):
        m.box("trim", BLACK, (s * x, (y0 + y1) / 2, z), (0.006, y1 - y0, 0.006), 0)


def handle(m, x, y, z):
    for s in (-1, 1):
        m.box("trim", BLACK, (s * (x + 0.004), y, z), (0.012, 0.025, 0.12), 0.004)


def hood_panel(m, W, z0, z1, y0, y1, inset=0.04, crease=False, scoop=False, bulge=0.0):
    """The bonnet. Modelled relative to its hinge at (0, y0, z0) so the workshop can swing it open."""
    m.pivot["hood"] = (0.0, y0, z0)
    hw = W / 2 - inset
    prof = [(0, -0.035), (z1 - z0, y1 - y0 - 0.035), (z1 - z0 + 0.01, y1 - y0 + 0.005), (0, 0.012 + bulge)]
    m.prism("hood", PAINT, prof, -hw, hw, 0.012)
    if crease:
        for s in (-1, 1):
            m.prism("hood", PAINT, [(0.02, 0.0 + bulge), (z1 - z0 - 0.04, y1 - y0 - 0.02), (z1 - z0 - 0.04, y1 - y0 + 0.004), (0.02, 0.022 + bulge)],
                    s * 0.2 - 0.07, s * 0.2 + 0.07, 0.008)
    if scoop:
        L = z1 - z0
        m.prism("hood", PAINT, [(L * 0.35, (y1 - y0) * 0.35), (L * 0.72, (y1 - y0) * 0.72 - 0.01), (L * 0.66, (y1 - y0) * 0.66 + 0.06), (L * 0.38, (y1 - y0) * 0.38 + 0.06)], -0.3, 0.3, 0.02)
        m.box("hood", BLACK, (0, (y1 - y0) * 0.67 + 0.03, L * 0.71), (0.5, 0.04, 0.02), 0.005)


def engine_bay(m, W, z0, z1, y_floor, y_hood):
    """Inner fenders, radiator support and a firewall: the hole the engine sits in."""
    hw = W / 2
    m.box("trim", "#2a2c2e", (0, y_floor, (z0 + z1) / 2), (W - 0.12, 0.04, z1 - z0), 0)
    m.box("trim", "#25272a", (0, (y_floor + y_hood) / 2, z0 + 0.02), (W - 0.12, y_hood - y_floor, 0.04), 0)
    m.box("trim", "#25272a", (0, (y_floor + y_hood) / 2 - 0.03, z1 - 0.08), (W - 0.2, y_hood - y_floor - 0.06, 0.05), 0)


def mount_meta(W, D, zF, zR, z_front_end, z_rear_end, y_bumper, sill, belt, roof, z_ws, z_wt, z_rt, mid_z=None, bed=None, extra=None):
    m = {
        "front": [0, round(y_bumper, 3), round(z_front_end, 3)],
        "rear": [0, round(y_bumper, 3), round(z_rear_end, 3)],
        "snorkel": [round(W / 2 + 0.06, 3), round(belt - 0.05, 3), round(zF - 0.05, 3)],
        "lightbar": [0, round(roof + 0.06, 3), round(z_wt - 0.12, 3)],
        "tent": [0, round(roof + 0.06, 3), round((z_wt + z_rt) / 2 - 0.1, 3)],
        "roof": [0, round(roof + 0.06, 3), round((z_wt + z_rt) / 2, 3)],
        "side": [round(-(W / 2 - 0.1), 3), round(sill + 0.3, 3), round(mid_z if mid_z is not None else (zF + zR) / 2, 3)],
        "ditch": [round(-(W / 2 - 0.12), 3), round(belt + 0.04, 3), round(z_ws + 0.05, 3)],
    }
    if bed:
        m["bed"] = [round(v, 3) for v in bed]
    if extra:
        m.update(extra)
    return m


def wheels_meta(W, D, zF, zR, inset=0.13):
    x = W / 2 - inset
    return [[-x, D / 2, zF], [x, D / 2, zF], [-x, D / 2, zR], [x, D / 2, zR]]


# ---------------------------------------------------------------- the rigs
def trailrunner():
    """Third-generation compact SUV, model year 2000: sloping hood, grey lower cladding, roof rails."""
    m = Model("trailrunner")
    L, W, WB, D = 4.66, 1.69, 2.675, 0.78
    zf, zr = L / 2, -L / 2; zF = zf - 0.83; zR = zF - WB
    sill, belt, roof = 0.5, 1.07, 1.72
    ar = D / 2 + 0.07
    z_ws = zF - 0.62; z_wt = z_ws - 0.66; z_rt = zr + 0.2; z_rb = zr + 0.1
    hoodF, hoodR = 0.96, 1.05
    # lower body: from the rear hatch to the windscreen, then down to the engine-bay sill under the bonnet
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.62, fr=0.16, rr=0.08, bev=0.04)
    hood_panel(m, W, z_ws + 0.02, zf - 0.05, hoodR - 0.05, hoodF - 0.05, bulge=0.01)
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_rt, z_rb, 0.11,
               [(z_ws - 0.03, z_wt - 0.03, 0.07), (zF - 1.62, zF - 1.62 - 0.05, 0.09), (zR + 0.18, zR + 0.12, 0.1), (z_rb + 0.08, z_rt + 0.06, 0.16)])
    # grey SR5 cladding and flares
    m.prism("trim", "#6c7074", arch_profile(zr + 0.04, zf - 0.12, sill - 0.01, sill + 0.2, [(zR, ar + 0.03, D / 2), (zF, ar + 0.03, D / 2)]), -W / 2 - 0.012, W / 2 + 0.012, 0.02)
    for zc in (zR, zF):
        for s in (-1, 1):
            flare(m, "trim", "#6c7074", zc, ar, ar + 0.08, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.04), 10, 0.012)
    # nose: chrome bar grille, wide headlamps, a grey bumper with fog lights
    grille_bars(m, 0, hoodF - 0.16, zf - 0.02, 0.6, 0.16, 3)
    for s in (-1, 1):
        m.box("trim", LAMP, (s * 0.58, hoodF - 0.15, zf - 0.04), (0.42, 0.13, 0.04), 0.015)
        m.box("trim", AMBER, (s * 0.8, hoodF - 0.15, zf - 0.08), (0.06, 0.11, 0.05), 0.01)
    m.prism("trim", "#6c7074", [(zf - 0.25, 0.42), (zf + 0.06, 0.44), (zf + 0.08, 0.62), (zf - 0.05, 0.7), (zf - 0.25, 0.7)], -W / 2 - 0.01, W / 2 + 0.01, 0.04)
    for s in (-1, 1):
        m.box("trim", LAMP, (s * 0.6, 0.52, zf + 0.07), (0.14, 0.06, 0.02), 0.01)
    m.prism("trim", "#6c7074", [(zr - 0.06, 0.44), (zr + 0.25, 0.42), (zr + 0.25, 0.68), (zr - 0.06, 0.66)], -W / 2 - 0.01, W / 2 + 0.01, 0.04)
    for s in (-1, 1):
        m.box("trim", TAIL, (s * (W / 2 - 0.08), 0.92, zr - 0.012), (0.16, 0.34, 0.04), 0.012)
    m.box("trim", GLASS, (0, 1.38, zr - 0.012), (W - 0.36, 0.5, 0.02), 0.01)   # power rear window
    m.box("trim", BLACK, (0, 0.82, zr - 0.012), (0.36, 0.11, 0.02), 0.01)       # plate recess
    for s in (-1, 1):
        m.box("trim", BLACK, (s * (W / 2 - 0.2), roof + 0.08, (z_wt + z_rt) / 2), (0.04, 0.03, z_wt - z_rt - 0.15), 0.01)
        for zz in (z_wt - 0.12, z_rt + 0.12):
            m.box("trim", BLACK, (s * (W / 2 - 0.2), roof + 0.05, zz), (0.05, 0.05, 0.08), 0.01)
    for z in (zF - 0.55, zF - 1.62, zR + 0.3):
        seam_v(m, W / 2 + 0.003, sill + 0.2, belt, z)
    handle(m, W / 2, belt - 0.12, zF - 0.75); handle(m, W / 2, belt - 0.12, zF - 1.78)
    mirrors(m, W / 2 - 0.05, belt + 0.06, z_ws - 0.12)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.08,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.08, zr - 0.06, 0.42, sill, belt, roof + 0.03, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def cruiser80():
    """Big boxy 90s full-size wagon with rounded corners, quad lamps and wide flares."""
    m = Model("cruiser80")
    L, W, WB, D = 4.82, 1.93, 2.85, 0.8
    zf, zr = L / 2, -L / 2; zF = zf - 0.8; zR = zF - WB
    sill, belt, roof = 0.52, 1.12, 1.82
    ar = D / 2 + 0.08
    z_ws = zF - 0.55; z_wt = z_ws - 0.55; z_rt = zr + 0.08; z_rb = zr + 0.05
    hoodF, hoodR = 1.06, 1.1
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.64, fr=0.12, bev=0.05)
    hood_panel(m, W, z_ws + 0.02, zf - 0.04, hoodR - 0.05, hoodF - 0.05, crease=True)
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_rt, z_rb, 0.09,
               [(z_ws - 0.03, z_wt - 0.03, 0.08), (zF - 1.62, zF - 1.62, 0.09), (zR + 0.25, zR + 0.25, 0.1), (z_rb + 0.04, z_rt + 0.04, 0.14)])
    # body-colour overfenders over flat panels
    for zc in (zR, zF):
        for s in (-1, 1):
            flare(m, "paint", PAINT, zc, ar, ar + 0.1, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.05), 10, 0.02)
    m.prism("trim", "#55595e", arch_profile(zr + 0.05, zf - 0.1, sill - 0.01, sill + 0.24, [(zR, ar + 0.04, D / 2), (zF, ar + 0.04, D / 2)]), -W / 2 - 0.012, W / 2 + 0.012, 0.02)
    # quad lamps and a chrome grille
    grille_bars(m, 0, hoodF - 0.17, zf - 0.02, 0.82, 0.2, 5)
    for s in (-1, 1):
        for k in (0, 1):
            m.box("trim", LAMP, (s * (0.52 + k * 0.2), hoodF - 0.17, zf - 0.03), (0.17, 0.12, 0.04), 0.012)
        m.box("trim", AMBER, (s * 0.86, hoodF - 0.17, zf - 0.07), (0.07, 0.12, 0.04), 0.01)
    m.prism("trim", "#9a9ea3", [(zf - 0.2, 0.45), (zf + 0.1, 0.46), (zf + 0.12, 0.66), (zf - 0.2, 0.72)], -W / 2 - 0.02, W / 2 + 0.02, 0.04)
    m.prism("trim", "#9a9ea3", [(zr - 0.1, 0.46), (zr + 0.2, 0.45), (zr + 0.2, 0.72), (zr - 0.1, 0.68)], -W / 2 - 0.02, W / 2 + 0.02, 0.04)
    for s in (-1, 1):
        m.box("trim", TAIL, (s * (W / 2 - 0.15), 0.62, zr - 0.115), (0.26, 0.1, 0.02), 0.008)
        m.box("trim", TAIL, (s * (W / 2 - 0.05), 1.0, zr + 0.06), (0.12, 0.18, 0.14), 0.01)
    seam_v(m, 0.002, 0.6, roof - 0.05, zr - 0.001)   # barn doors
    m.box("trim", BLACK, (0, 0.6 + (roof - 0.65) / 2, zr - 0.004), (0.006, roof - 0.65, 0.006), 0)
    for s in (-1, 1):
        m.box("trim", GLASS, (s * 0.44, 1.45, zr - 0.006), (0.74, 0.45, 0.02), 0.01)
        m.box("trim", BLACK, (s * (W / 2 - 0.15), roof + 0.08, (z_wt + z_rt) / 2), (0.05, 0.04, z_wt - z_rt - 0.2), 0.012)
    for z in (zF - 0.5, zF - 1.62, zR + 0.3):
        seam_v(m, W / 2 + 0.003, sill + 0.25, belt, z)
    handle(m, W / 2, belt - 0.1, zF - 0.72); handle(m, W / 2, belt - 0.1, zF - 1.8)
    mirrors(m, W / 2 - 0.04, belt + 0.08, z_ws - 0.1)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.1,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.12, zr - 0.1, 0.45, sill, belt, roof + 0.03, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def cruiser70():
    """Single-cab workhorse ute: flat panels, upright screen, round lamps, bonnet scoop, steel tray."""
    m = Model("cruiser70")
    L, W, WB, D = 5.2, 1.87, 3.18, 0.8
    zf, zr = L / 2, -L / 2; zF = zf - 0.78; zR = zF - WB
    sill, belt, roof = 0.55, 1.2, 1.94
    ar = D / 2 + 0.08
    z_ws = zF - 0.75; z_wt = z_ws - 0.3; z_cab = z_ws - 1.32
    hoodF, hoodR = 1.18, 1.2
    # cab and front: lower body to the back of the cab
    body(m, W, z_cab, zf, sill, belt, z_ws, hoodF, hoodR, [(zF, ar, D / 2)], 0.66, fr=0.05, rr=0.02)
    hood_panel(m, W, z_ws + 0.02, zf - 0.03, hoodR - 0.05, hoodF - 0.05, scoop=True)
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_cab + 0.04, z_cab + 0.02, 0.05,
               [(z_ws - 0.02, z_wt - 0.02, 0.07), (z_cab + 0.1, z_cab + 0.1, 0.16)])
    m.box("trim", GLASS, (0, (belt + roof) / 2 + 0.05, z_cab - 0.005), (W - 0.6, 0.35, 0.02), 0.01)
    # flared front guards
    for s in (-1, 1):
        flare(m, "trim", BLACK, zF, ar, ar + 0.1, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.05), 10, 0.015)
    # steel tray with drop sides, on a black chassis
    zt0, zt1 = zr, z_cab - 0.08
    m.box("trim", BLACK, (0, 0.62, (zt0 + zt1) / 2 + 0.2), (0.9, 0.16, zt1 - zt0 - 0.3), 0.01)
    m.box("paint", PAINT, (0, 0.78, (zt0 + zt1) / 2), (W + 0.06, 0.12, zt1 - zt0), 0.02)
    for s in (-1, 1):
        m.box("paint", PAINT, (s * (W / 2 + 0.01), 1.0, (zt0 + zt1) / 2), (0.04, 0.34, zt1 - zt0), 0.012)
        m.box("trim", BLACK, (s * (W / 2 + 0.035), 1.0, (zt0 + zt1) / 2), (0.006, 0.3, 0.006), 0)
    m.box("paint", PAINT, (0, 1.0, zt0 + 0.02), (W + 0.06, 0.34, 0.04), 0.012)
    m.box("trim", BLACK, (0, 1.32, zt1 - 0.02), (W + 0.04, 0.9, 0.06), 0.012)       # headboard
    for s in (-1, 1):
        for k in range(3):
            m.box("trim", BLACK, (s * (0.2 + k * 0.3), 1.3, zt1 - 0.02), (0.05, 0.85, 0.08), 0.01)
    m.prism("trim", BLACK, arch_profile(zt0 + 0.3, zt1 - 0.1, 0.3, 0.73, [(zR, ar, D / 2)]), -W / 2 + 0.02, W / 2 - 0.02, 0.02)
    for s in (-1, 1):
        flare(m, "trim", BLACK, zR, ar, ar + 0.06, D / 2, sill, s * (W / 2 - 0.04), s * (W / 2 + 0.03), 10, 0.012)
        m.box("trim", TAIL, (s * (W / 2 - 0.12), 0.58, zr - 0.02), (0.16, 0.12, 0.05), 0.01)
    # nose: round lamps in square bezels, slotted black grille, steel bumper
    m.box("trim", BLACK, (0, hoodF - 0.2, zf + 0.005), (W - 0.12, 0.3, 0.03), 0.01)
    for i in range(6):
        m.box("trim", "#3a3d40", (0, hoodF - 0.31 + i * 0.045, zf + 0.022), (0.86, 0.018, 0.012), 0.002)
    for s in (-1, 1):
        m.box("trim", "#8a8e93", (s * 0.66, hoodF - 0.2, zf + 0.02), (0.27, 0.25, 0.02), 0.01)
        lamp_round(m, (s * 0.66, hoodF - 0.2, zf + 0.04), 0.09)
        m.box("trim", AMBER, (s * 0.86, hoodF - 0.2, zf - 0.06), (0.06, 0.13, 0.06), 0.01)
    m.box("trim", "#3c3f42", (0, 0.58, zf + 0.06), (W + 0.04, 0.22, 0.16), 0.02)
    m.box("trim", "#3c3f42", (0, 0.5, zr - 0.04), (W - 0.1, 0.14, 0.1), 0.015)
    seam_v(m, W / 2 + 0.003, sill + 0.05, belt, z_ws - 0.05); seam_v(m, W / 2 + 0.003, sill + 0.05, belt, z_cab + 0.05)
    handle(m, W / 2, belt - 0.12, z_cab + 0.25)
    mirrors(m, W / 2 - 0.03, belt + 0.12, z_ws - 0.08, big=True)
    m.box("trim", BLACK, (W / 2 + 0.03, 0.42, (zF + z_cab) / 2), (0.08, 0.05, 1.0), 0.01)   # side step
    m.box("trim", BLACK, (-W / 2 - 0.03, 0.42, (zF + z_cab) / 2), (0.08, 0.05, 1.0), 0.01)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.06,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.14, zr - 0.08, 0.47, sill, belt, roof + 0.03, z_ws, z_wt, z_cab + 0.1,
                                 mid_z=(zF + z_cab) / 2 - 0.25, bed=(0, 0.84, (zt0 + zt1) / 2)), "hood": m.pivot["hood"]}
    meta["mounts"]["tent"] = [0, 1.45, round((zt0 + zt1) / 2, 3)]
    meta["mounts"]["roof"] = [0, round(roof + 0.06, 3), round((z_wt + z_cab) / 2, 3)]
    return m, meta


def gwagen():
    """Square-rigged military-derived wagon: flat glass, exposed hinges, fender indicator pods, rear spare."""
    m = Model("gwagen")
    L, W, WB, D = 4.6, 1.76, 2.85, 0.78
    zf, zr = L / 2, -L / 2; zF = zf - 0.7; zR = zF - WB
    sill, belt, roof = 0.52, 1.18, 1.93
    ar = D / 2 + 0.07
    z_ws = zF - 0.75; z_wt = z_ws - 0.12; z_rt = zr + 0.03; z_rb = zr + 0.02
    hoodF, hoodR = 1.1, 1.16
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.66, fr=0.04, rr=0.03, bev=0.025)
    # the bonnet sits between raised wing tops
    hood_panel(m, W - 0.26, z_ws + 0.02, zf - 0.03, hoodR - 0.05, hoodF - 0.05, inset=0.0, crease=True)
    for s in (-1, 1):
        m.prism("paint", PAINT, [(z_ws, hoodR - 0.06), (zf - 0.02, hoodF - 0.07), (zf - 0.02, hoodF + 0.005), (z_ws, hoodR + 0.015)], s * (W / 2 - 0.13), s * W / 2, 0.015)
        m.cyl("trim", AMBER, (s * (W / 2 - 0.065), hoodF + 0.04, zf - 0.12), 0.045, 0.1, "z", 12, bev=0.008)   # indicator pod
        m.box("trim", BLACK, (s * (W / 2 - 0.065), hoodF + 0.01, zf - 0.12), (0.1, 0.03, 0.14), 0.008)
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_rt, z_rb, 0.02,
               [(z_ws - 0.03, z_wt - 0.03, 0.08), (zF - 1.65, zF - 1.65, 0.1), (zR + 0.2, zR + 0.2, 0.1), (z_rb + 0.08, z_rt + 0.08, 0.16)], frame=0.07)
    # black rubbing strip, flares, hinges, door seams
    for s in (-1, 1):
        m.box("trim", BLACK, (s * (W / 2 + 0.012), belt - 0.25, (zf + zr) / 2 - 0.1), (0.03, 0.06, L - 0.9), 0.012)
    for zc in (zR, zF):
        for s in (-1, 1):
            flare(m, "trim", BLACK, zc, ar, ar + 0.06, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.035), 8, 0.01)
    for z in (zF - 0.5, zF - 1.6, zR + 0.4):
        seam_v(m, W / 2 + 0.003, sill + 0.04, roof - 0.02, z)
        for y in (belt - 0.12, sill + 0.25):
            for s in (-1, 1):
                m.box("trim", BLACK, (s * (W / 2 + 0.015), y, z + 0.02), (0.03, 0.08, 0.06), 0.008)
    handle(m, W / 2 + 0.005, belt - 0.05, zF - 0.95); handle(m, W / 2 + 0.005, belt - 0.05, zF - 2.0)
    # face: round lamps, the slatted grille between them, a black bumper with fogs
    m.box("trim", BLACK, (0, hoodF - 0.22, zf + 0.0), (W - 0.1, 0.32, 0.03), 0.01)
    for i in range(3):
        m.box("trim", "#2f3337", (0, hoodF - 0.3 + i * 0.08, zf + 0.018), (0.68, 0.035, 0.012), 0.004)
    for s in (-1, 1):
        lamp_round(m, (s * 0.6, hoodF - 0.2, zf + 0.02), 0.1, bezel="#2a2d30")
        m.box("trim", AMBER, (s * 0.6, hoodF - 0.38, zf + 0.02), (0.14, 0.05, 0.03), 0.008)
    m.box("trim", BLACK, (0, 0.55, zf + 0.06), (W + 0.02, 0.2, 0.14), 0.03)
    m.box("trim", BLACK, (0, 0.55, zr - 0.06), (W + 0.02, 0.2, 0.14), 0.03)
    for s in (-1, 1):
        m.box("trim", TAIL, (s * (W / 2 - 0.12), 0.8, zr - 0.012), (0.12, 0.28, 0.03), 0.01)
    m.box("trim", GLASS, (0, 1.5, zr - 0.006), (W - 0.42, 0.42, 0.02), 0.008)
    # the rear spare with a hard cover
    m.cyl("trim", "#2c2f33", (0, 1.0, zr - 0.18), 0.37, 0.24, "z", 22, bev=0.02)
    m.cyl("paint", PAINT, (0, 1.0, zr - 0.31), 0.3, 0.02, "z", 22)
    mirrors(m, W / 2 - 0.02, belt + 0.1, z_ws - 0.08)
    for s in (-1, 1):
        m.box("trim", BLACK, (s * (W / 2 - 0.08), roof + 0.06, (z_wt + z_rt) / 2), (0.04, 0.03, z_wt - z_rt - 0.2), 0.008)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.08,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.13, zr - 0.42, 0.45, sill, belt, roof + 0.03, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def quattro():
    """Early-80s turbo AWD rally coupe: low wedge, box flares, quad lamps, trunk spoiler."""
    m = Model("quattro")
    L, W, WB, D = 4.4, 1.72, 2.52, 0.62
    zf, zr = L / 2, -L / 2; zF = zf - 0.82; zR = zF - WB
    sill, belt, roof = 0.3, 0.86, 1.33
    ar = D / 2 + 0.05
    z_ws = zF - 0.55; z_wt = z_ws - 0.72; z_rt = z_wt - 0.85; z_rb = zr + 0.72
    hoodF, hoodR = 0.72, 0.83
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.42, fr=0.06, rr=0.05, rear_top=belt + 0.04, x_in=0.06)
    hood_panel(m, W - 0.12, z_ws + 0.02, zf - 0.03, hoodR - 0.05, hoodF - 0.05)
    greenhouse(m, W - 0.12, belt, roof, z_ws, z_wt, z_rt, z_rb, 0.16,
               [(z_ws - 0.03, z_wt - 0.03, 0.06), (zF - 1.65, z_rt + 0.05, 0.08), (z_rb + 0.1, z_rt + 0.05, 0.26)])
    # the square box flares that defined the car
    for zc in (zR, zF):
        for s in (-1, 1):
            m.prism("paint", PAINT, [(zc - ar - 0.12, sill - 0.02), (zc + ar + 0.12, sill - 0.02), (zc + ar + 0.04, belt - 0.02), (zc - ar - 0.04, belt - 0.02)],
                    s * (W / 2 - 0.07), s * (W / 2), 0.02)
            m.prism("trim", "#121314", [(zc - ar, sill - 0.03), (zc + ar, sill - 0.03), (zc + ar * 0.8, D / 2 + ar * 0.8), (zc, D / 2 + ar), (zc - ar * 0.8, D / 2 + ar * 0.8)],
                    s * (W / 2 - 0.2), s * (W / 2 + 0.002), 0.01)
    m.box("trim", BLACK, (0, sill + 0.06, (zF + zR) / 2), (W + 0.005, 0.1, WB - 2 * ar - 0.3), 0.012)
    # quad lamps behind one glass, dark grille, black bumpers, a full-width tail panel
    for s in (-1, 1):
        m.box("trim", BLACK, (s * 0.52, hoodF - 0.14, zf - 0.005), (0.56, 0.17, 0.03), 0.01)
        for k in (0, 1):
            m.box("trim", LAMP, (s * (0.36 + k * 0.3), hoodF - 0.14, zf + 0.008), (0.24, 0.12, 0.02), 0.01)
        m.box("trim", AMBER, (s * 0.8, hoodF - 0.14, zf - 0.04), (0.06, 0.1, 0.06), 0.01)
    grille_bars(m, 0, hoodF - 0.14, zf - 0.01, 0.44, 0.15, 4, col="#2e3135")
    m.box("trim", BLACK, (0, 0.38, zf + 0.05), (W - 0.04, 0.16, 0.14), 0.03)
    m.box("trim", BLACK, (0, 0.4, zr - 0.04), (W - 0.04, 0.16, 0.12), 0.03)
    m.box("trim", TAIL, (0, 0.7, zr - 0.012), (W - 0.18, 0.14, 0.02), 0.01)
    m.box("trim", BLACK, (0, 0.7, zr - 0.02), (0.36, 0.1, 0.02), 0.004)
    # rubber trunk spoiler
    m.prism("trim", BLACK, [(zr + 0.04, belt + 0.03), (zr + 0.28, belt + 0.035), (zr + 0.26, belt + 0.08), (zr + 0.03, belt + 0.075)], -W / 2 + 0.12, W / 2 - 0.12, 0.012)
    m.box("trim", GLASS, (0, (belt + roof) / 2 - 0.03, (z_rb + z_rt) / 2), (W - 0.55, 0.02, 0.6), 0)
    seam_v(m, W / 2 - 0.058, sill + 0.15, belt, zF - 1.65)
    handle(m, W / 2 - 0.06, belt - 0.07, zF - 1.5)
    mirrors(m, W / 2 - 0.12, belt + 0.06, z_ws - 0.1)
    meta = {"wheels": wheels_meta(W, D, zF, zR, 0.12), "width": W, "len": L, "height": roof + 0.06,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.12, zr - 0.1, 0.3, sill, belt, roof + 0.03, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def defender():
    """Long-wheelbase utility wagon: alloy panels, alpine windows, wing tops beside the bonnet, spare on the door."""
    m = Model("defender")
    L, W, WB, D = 4.6, 1.79, 2.79, 0.8
    zf, zr = L / 2, -L / 2; zF = zf - 0.6; zR = zF - WB
    sill, belt, roof = 0.55, 1.2, 1.98
    ar = D / 2 + 0.07
    z_ws = zF - 0.85; z_wt = z_ws - 0.14; z_rt = zr + 0.02; z_rb = zr + 0.02
    hoodF, hoodR = 1.08, 1.17
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.66, fr=0.03, rr=0.03, bev=0.02)
    hood_panel(m, W - 0.5, z_ws + 0.02, zf - 0.04, hoodR - 0.06, hoodF - 0.07, inset=0.0)
    m.box("hood", BLACK, (0, hoodF - hoodR + 0.02, zf - z_ws - 0.6), (0.3, 0.02, 0.5), 0.005)   # chequer plate
    for s in (-1, 1):
        m.prism("paint", PAINT, [(z_ws, hoodR - 0.06), (zf - 0.02, hoodF - 0.08), (zf - 0.02, hoodF + 0.02), (z_ws, hoodR + 0.03)], s * (W / 2 - 0.25), s * W / 2, 0.012)
        m.box("trim", "#3b3e42", (s * (W / 2 - 0.12), hoodR + 0.035, z_ws + 0.45), (0.18, 0.012, 0.6), 0.003)   # wing-top plates
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_rt, z_rb, 0.06,
               [(z_ws - 0.03, z_wt - 0.03, 0.09), (zF - 1.65, zF - 1.65, 0.1), (zR + 0.3, zR + 0.3, 0.12), (z_rb + 0.08, z_rt + 0.08, 0.14)],
               roof_col=WHITE, frame=0.08)
    for s in (-1, 1):
        for k in range(2):   # alpine windows up in the roof edge
            m.box("trim", GLASS, (s * (W / 2 - 0.12), roof - 0.02, zR - 0.1 + k * 0.6), (0.06, 0.08, 0.4), 0.01)
    for zc in (zR, zF):
        for s in (-1, 1):
            flare(m, "trim", BLACK, zc, ar, ar + 0.08, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.045), 6, 0.01)
    for z in (zF - 0.6, zF - 1.65, zR + 0.45):
        seam_v(m, W / 2 + 0.003, sill + 0.03, belt, z)
        for y in (belt - 0.12, sill + 0.2):
            for s in (-1, 1):
                m.box("trim", "#2e3033", (s * (W / 2 + 0.012), y, z + 0.02), (0.022, 0.07, 0.05), 0.006)
    handle(m, W / 2, belt - 0.08, zF - 0.95); handle(m, W / 2, belt - 0.08, zF - 2.0)
    # face: round lamps in square recesses, a black mesh grille, a steel bumper with towing eyes
    m.box("trim", BLACK, (0, hoodF - 0.22, zf - 0.005), (W - 0.06, 0.32, 0.03), 0.008)
    for i in range(5):
        m.box("trim", "#33363a", (0, hoodF - 0.32 + i * 0.05, zf + 0.012), (0.62, 0.02, 0.012), 0.003)
    for s in (-1, 1):
        lamp_round(m, (s * 0.64, hoodF - 0.2, zf + 0.01), 0.09)
        m.box("trim", AMBER, (s * 0.64, hoodF - 0.36, zf + 0.012), (0.12, 0.05, 0.02), 0.006)
    m.box("trim", BLACK, (0, 0.54, zf + 0.08), (W + 0.06, 0.16, 0.12), 0.01)
    for s in (-1, 1):
        m.cyl("trim", BLACK, (s * 0.35, 0.54, zf + 0.15), 0.035, 0.05, "z", 10)
    m.box("trim", BLACK, (0, 0.52, zr - 0.06), (W - 0.2, 0.14, 0.12), 0.01)
    for s in (-1, 1):
        m.box("trim", TAIL, (s * (W / 2 - 0.1), 0.78, zr - 0.012), (0.1, 0.22, 0.03), 0.008)
    m.box("trim", GLASS, (0.12, 1.55, zr - 0.006), (0.6, 0.4, 0.02), 0.008)
    m.tyre("trim", (0.12, 1.0, zr - 0.15), D, 0.24, "z")
    mirrors(m, W / 2 - 0.02, belt + 0.12, z_ws - 0.12)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.08,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.14, zr - 0.4, 0.46, sill, belt, roof + 0.03, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def juniper():
    """Late-60s compact two-door: slab sides, upright screen frame, round lamps in the grille, white hardtop."""
    m = Model("juniper")
    L, W, WB, D = 3.9, 1.76, 2.34, 0.76
    zf, zr = L / 2, -L / 2; zF = zf - 0.63; zR = zF - WB
    sill, belt, roof = 0.52, 1.13, 1.8
    ar = D / 2 + 0.08
    z_ws = zF - 0.88; z_wt = z_ws - 0.1; z_rt = zr + 0.03; z_rb = zr + 0.02
    hoodF, hoodR = 1.08, 1.12
    body(m, W, zr, zf, sill, belt, z_ws, hoodF, hoodR, [(zR, ar, D / 2), (zF, ar, D / 2)], 0.64, fr=0.03, rr=0.03, bev=0.025)
    hood_panel(m, W, z_ws + 0.02, zf - 0.03, hoodR - 0.05, hoodF - 0.05, inset=0.03)
    for s in (-1, 1):   # the body-side swage line
        m.box("paint", PAINT, (s * (W / 2 + 0.006), belt - 0.08, (zf + zr) / 2), (0.014, 0.03, L - 0.2), 0.005)
    # screen frame in body colour, white removable hardtop
    m.prism("paint", PAINT, [(z_ws - 0.04, belt - 0.01), (z_ws + 0.03, belt - 0.01), (z_wt + 0.03, roof - 0.02), (z_wt - 0.04, roof - 0.02)], -W / 2 + 0.04, W / 2 - 0.04, 0.012)
    m.box("trim", GLASS, (0, (belt + roof) / 2, (z_ws + z_wt) / 2 - 0.02), (W - 0.2, roof - belt - 0.1, 0.02), 0.005)
    m.prism("trim", WHITE, [(zr, belt - 0.01), (z_wt - 0.05, belt - 0.01), (z_wt - 0.05, roof), (zr + 0.02, roof)], -W / 2 + 0.03, W / 2 - 0.03, 0.03)
    for s in (-1, 1):
        m.box("trim", GLASS, (s * (W / 2 - 0.022), belt + 0.33, z_wt - 0.45), (0.02, 0.38, 0.62), 0.01)
        m.box("trim", GLASS, (s * (W / 2 - 0.022), belt + 0.33, zR + 0.05), (0.02, 0.38, 0.85), 0.01)
    m.box("trim", GLASS, (0, belt + 0.33, zr - 0.005), (W - 0.4, 0.36, 0.02), 0.01)
    for zc in (zR, zF):
        for s in (-1, 1):
            flare(m, "paint", PAINT, zc, ar, ar + 0.05, D / 2, sill, s * (W / 2 - 0.01), s * (W / 2 + 0.02), 10, 0.01)
    # grille with round lamps set into it, chrome blade bumpers
    m.box("trim", "#cfcfc8", (0, hoodF - 0.2, zf + 0.0), (W - 0.1, 0.3, 0.03), 0.01)
    m.box("trim", BLACK, (0, hoodF - 0.2, zf + 0.012), (0.82, 0.18, 0.02), 0.005)
    for s in (-1, 1):
        lamp_round(m, (s * 0.62, hoodF - 0.2, zf + 0.012), 0.09, bezel=CHROME)
        m.box("trim", AMBER, (s * 0.3, hoodF - 0.32, zf + 0.014), (0.08, 0.04, 0.02), 0.005)
    m.box("trim", CHROME, (0, 0.55, zf + 0.06), (W + 0.04, 0.12, 0.06), 0.02)
    m.box("trim", CHROME, (0, 0.55, zr - 0.06), (W + 0.04, 0.12, 0.06), 0.02)
    for s in (-1, 1):
        m.box("trim", TAIL, (s * (W / 2 - 0.1), 0.78, zr - 0.012), (0.1, 0.18, 0.03), 0.008)
    seam_v(m, W / 2 + 0.003, sill + 0.03, belt, z_ws - 0.05); seam_v(m, W / 2 + 0.003, sill + 0.03, belt, zR + 0.55)
    handle(m, W / 2, belt - 0.1, zR + 0.7)
    mirrors(m, W / 2 - 0.02, belt + 0.12, z_ws - 0.06)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.04,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.09, zr - 0.09, 0.49, sill, belt, roof + 0.02, z_ws, z_wt, z_rt), "hood": m.pivot["hood"]}
    return m, meta


def ridgeback():
    """Early-90s full-size regular-cab long-bed: square body, chrome bumpers, bar grille, big mirrors."""
    m = Model("ridgeback")
    L, W, WB, D = 5.45, 2.0, 3.4, 0.8
    zf, zr = L / 2, -L / 2; zF = zf - 0.82; zR = zF - WB
    sill, belt, roof = 0.55, 1.16, 1.86
    ar = D / 2 + 0.08
    z_ws = zF - 0.78; z_wt = z_ws - 0.52; z_cab = z_ws - 1.3
    hoodF, hoodR = 1.1, 1.16
    body(m, W, z_cab, zf, sill, belt, z_ws, hoodF, hoodR, [(zF, ar, D / 2)], 0.66, fr=0.06, rr=0.02, bev=0.035)
    hood_panel(m, W, z_ws + 0.02, zf - 0.03, hoodR - 0.05, hoodF - 0.05, crease=True)
    greenhouse(m, W, belt, roof, z_ws, z_wt, z_cab + 0.05, z_cab + 0.03, 0.08,
               [(z_ws - 0.03, z_wt - 0.03, 0.08), (z_cab + 0.13, z_cab + 0.13, 0.22)])
    m.box("trim", GLASS, (0, (belt + roof) / 2 + 0.03, z_cab - 0.004), (W - 0.6, 0.4, 0.02), 0.01)
    # the bed: floor, sides with wheel tubs, tailgate
    zb0, zb1 = zr, z_cab - 0.06
    bp = arch_profile(zb0, zb1, sill, belt, [(zR, ar, D / 2)], rear_round=0.04)
    for s in (-1, 1):
        m.prism("paint", PAINT, bp, s * (W / 2 - 0.06), s * W / 2, 0.02)
        m.box("paint", PAINT, (s * (W / 2 - 0.03), belt + 0.005, (zb0 + zb1) / 2), (0.08, 0.02, zb1 - zb0), 0.008)
    m.box("trim", "#2a2b2d", (0, 0.72, (zb0 + zb1) / 2), (W - 0.12, 0.04, zb1 - zb0 - 0.08), 0)
    m.box("paint", PAINT, (0, (0.7 + belt) / 2, zb1 - 0.03), (W - 0.1, belt - 0.7, 0.06), 0.01)
    m.box("paint", PAINT, (0, (sill + belt) / 2, zb0 + 0.03), (W - 0.04, belt - sill, 0.06), 0.015)
    m.box("trim", BLACK, (0, 0.62, (zb0 + zb1) / 2), (W - 0.3, 0.12, zb1 - zb0 - 0.2), 0)
    for s in (-1, 1):
        m.box("trim", "#3a3b3e", (s * (W / 2 - 0.3), 0.8, zR), (0.42, 0.18, 2 * ar - 0.04), 0.03)   # wheel tubs
        m.box("trim", TAIL, (s * (W / 2 - 0.03), 0.92, zb0 - 0.003), (0.07, 0.36, 0.03), 0.008)
    # face
    grille_bars(m, 0, hoodF - 0.18, zf - 0.01, 1.0, 0.22, 2, col=CHROME)
    grille_bars(m, 0, hoodF - 0.18, zf, 1.0, 0.22, 6, col=CHROME, horiz=False)
    for s in (-1, 1):
        m.box("trim", LAMP, (s * 0.72, hoodF - 0.16, zf - 0.02), (0.3, 0.14, 0.04), 0.012)
        m.box("trim", AMBER, (s * 0.72, hoodF - 0.29, zf - 0.02), (0.3, 0.06, 0.04), 0.008)
    m.box("trim", CHROME, (0, 0.55, zf + 0.06), (W + 0.04, 0.2, 0.1), 0.025)
    m.box("trim", CHROME, (0, 0.55, zr - 0.06), (W + 0.04, 0.18, 0.1), 0.025)
    m.box("trim", BLACK, (0, 0.47, zr - 0.13), (0.12, 0.08, 0.1), 0.01)   # hitch
    seam_v(m, W / 2 + 0.003, sill + 0.05, belt, z_ws - 0.05); seam_v(m, W / 2 + 0.003, sill + 0.05, belt, z_cab + 0.05)
    handle(m, W / 2, belt - 0.12, z_cab + 0.25)
    mirrors(m, W / 2 - 0.03, belt + 0.12, z_ws - 0.1, big=True)
    meta = {"wheels": wheels_meta(W, D, zF, zR), "width": W, "len": L, "height": roof + 0.06,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.11, zr - 0.11, 0.46, sill, belt, roof + 0.03, z_ws, z_wt, z_cab + 0.1,
                                 mid_z=(zF + z_cab) / 2 - 0.25, bed=(0, 0.74, (zb0 + zb1) / 2)), "hood": m.pivot["hood"]}
    meta["mounts"]["tent"] = [0, round(belt + 0.25, 3), round((zb0 + zb1) / 2, 3)]
    meta["mounts"]["roof"] = [0, round(roof + 0.06, 3), round((z_wt + z_cab) / 2, 3)]
    return m, meta


def basin():
    """Cab-forward 4x4 expedition truck with a composite camper box."""
    m = Model("basin")
    L, W, WB, D = 7.0, 2.3, 3.85, 1.06
    zf, zr = L / 2, -L / 2; zF = zf - 1.15; zR = zF - WB
    sill, belt, roof = 0.95, 1.85, 2.75
    ar = D / 2 + 0.1
    z_ws = zf - 0.6; z_wt = z_ws - 0.25; z_cab = zf - 2.1
    # cab
    body(m, W, z_cab, zf, sill, belt, z_ws, 1.66, 1.74, [(zF, ar, D / 2)], 1.05, fr=0.06, rr=0.02, x_in=0.05, slab=0.36)
    hood_panel(m, W - 0.3, z_ws + 0.05, zf - 0.04, 1.69, 1.61, inset=0.0)
    greenhouse(m, W - 0.1, belt, roof, z_ws, z_wt, z_cab + 0.04, z_cab + 0.02, 0.06,
               [(z_ws - 0.03, z_wt - 0.03, 0.1), (z_cab + 0.1, z_cab + 0.1, 0.18)])
    # chassis rails, tanks, the camper box with windows, hatch and ladder
    m.box("trim", BLACK, (0, 0.82, (zf + zr) / 2), (0.95, 0.22, L - 0.4), 0.01)
    for s in (-1, 1):
        m.box("trim", "#2c2e30", (s * 0.75, 0.88, z_cab - 0.4), (0.35, 0.45, 0.7), 0.04)
    box_z0, box_z1, box_y0, box_y1 = zr + 0.05, z_cab - 0.12, 1.12, 3.2
    m.box("trim", "#e6dccb", (0, (box_y0 + box_y1) / 2, (box_z0 + box_z1) / 2), (W + 0.04, box_y1 - box_y0, box_z1 - box_z0), 0.08)
    m.box("paint", PAINT, (0, box_y1 - 0.38, (box_z0 + box_z1) / 2), (W + 0.06, 0.12, box_z1 - box_z0 - 0.04), 0.02)
    for s in (-1, 1):
        for zc in (box_z1 - 0.9, box_z0 + 0.9):
            m.box("trim", GLASS, (s * (W / 2 + 0.025), 2.2, zc), (0.02, 0.5, 0.75), 0.03)
        flare(m, "trim", BLACK, zR, ar, ar + 0.06, D / 2, sill, s * (W / 2 - 0.3), s * (W / 2 - 0.05), 8, 0.01)
    m.box("trim", "#b8ae9c", (W / 2 + 0.03, 1.95, (box_z0 + box_z1) / 2 + 0.3), (0.02, 1.4, 0.6), 0.02)   # door
    m.box("trim", "#b8ae9c", (0, box_y1 + 0.05, (box_z0 + box_z1) / 2 - 0.3), (0.7, 0.1, 0.7), 0.03)   # roof hatch
    for k in range(7):
        m.box("trim", GREY, (0.6, 1.3 + k * 0.28, box_z0 - 0.08), (0.4, 0.03, 0.03), 0.005)
    for s in (-1, 1):
        m.box("trim", GREY, (0.6 + s * 0.2, 2.15, box_z0 - 0.08), (0.03, 1.9, 0.03), 0.005)
        m.box("trim", TAIL, (s * (W / 2 - 0.15), 1.0, zr - 0.02), (0.2, 0.12, 0.04), 0.01)
    m.tyre("trim", (-0.45, 2.0, box_z0 - 0.15), D, 0.3, "z")
    # face
    m.box("trim", BLACK, (0, 1.32, zf + 0.0), (W - 0.2, 0.4, 0.03), 0.01)
    for i in range(5):
        m.box("trim", "#3a3d40", (0, 1.18 + i * 0.07, zf + 0.018), (1.0, 0.025, 0.012), 0.003)
    for s in (-1, 1):
        lamp_round(m, (s * 0.82, 1.3, zf + 0.015), 0.1)
    m.box("trim", "#3c3f42", (0, 0.92, zf + 0.06), (W + 0.04, 0.24, 0.14), 0.02)
    mirrors(m, W / 2 - 0.05, belt + 0.1, z_ws - 0.1, big=True)
    meta = {"wheels": wheels_meta(W, D, zF, zR, 0.16), "width": W, "len": L, "height": 3.25,
            "mounts": mount_meta(W, D, zF, zR, zf + 0.13, zr - 0.15, 0.82, sill, belt, roof + 0.03, z_ws, z_wt, z_cab + 0.1, mid_z=z_cab - 0.6), "hood": m.pivot["hood"]}
    meta["mounts"]["tent"] = [0, 3.25, round((box_z0 + box_z1) / 2 + 0.5, 3)]
    meta["mounts"]["roof"] = [0, 3.25, round((box_z0 + box_z1) / 2 + 0.5, 3)]
    meta["mounts"]["lightbar"] = [0, round(roof + 0.06, 3), round(z_wt - 0.1, 3)]
    return m, meta


# ---------------------------------------------------------------- workshop props
def engine():
    """A generic longitudinal engine for the open bay: block, heads, intake, air box, battery, radiator."""
    m = Model("engine", ("trim",))
    m.box("trim", "#4a4d52", (0, 0.2, 0), (0.52, 0.34, 0.62), 0.04)
    for s in (-1, 1):
        m.box("trim", "#6a2a22", (s * 0.2, 0.42, 0), (0.16, 0.1, 0.58), 0.025)   # valve covers
    m.box("trim", "#8a8e93", (0, 0.44, 0.02), (0.18, 0.1, 0.4), 0.02)
    m.cyl("trim", BLACK, (0.32, 0.45, 0.32), 0.13, 0.1, "y", 16, bev=0.01)          # air filter
    m.box("trim", "#1a1a1a", (-0.38, 0.38, 0.3), (0.2, 0.2, 0.28), 0.015)            # battery
    m.box("trim", "#c43a2a", (-0.43, 0.49, 0.36), (0.04, 0.02, 0.04), 0)
    m.box("trim", "#2a2c2e", (0, 0.3, 0.42), (0.75, 0.42, 0.04), 0.01)              # radiator
    m.cyl("trim", "#2a2a2a", (0, 0.24, 0.36), 0.14, 0.04, "z", 14)                   # fan
    m.cyl("trim", "#b8b8b0", (0.18, 0.2, 0.33), 0.06, 0.05, "z", 12)                 # pulleys
    m.cyl("trim", "#b8b8b0", (-0.12, 0.12, 0.33), 0.08, 0.05, "z", 12)
    return m


def lift():
    """Two-post vehicle lift, origin on the floor between the posts."""
    m = Model("shop_lift", ("trim",))
    for s in (-1, 1):
        m.box("trim", "#c43a2a", (s * 1.6, 1.85, 0), (0.28, 3.7, 0.32), 0.03)
        m.box("trim", "#8a2a20", (s * 1.6, 0.06, 0), (0.6, 0.12, 0.6), 0.02)
        m.box("trim", "#e0b23a", (s * 1.47, 2.6, 0.17), (0.02, 0.3, 0.02), 0)
    m.box("trim", "#c43a2a", (0, 3.75, 0), (3.5, 0.18, 0.2), 0.03)
    return m


def lift_arms():
    m = Model("shop_arms", ("trim",))
    for s in (-1, 1):
        for d in (-1, 1):
            m.box("trim", "#3a3d42", (s * 0.95, 0.0, d * 0.55), (1.2, 0.08, 0.12), 0.015)
            m.cyl("trim", "#1a1a1a", (s * 0.55, 0.06, d * 0.95), 0.07, 0.05, "y", 10)
        m.box("trim", "#3a3d42", (s * 1.5, 0.0, 0), (0.22, 0.12, 1.3), 0.02)
    return m


def toolbench():
    m = Model("shop_bench", ("trim",))
    m.box("trim", "#b03228", (0, 0.45, 0), (1.6, 0.9, 0.6), 0.02)
    for k in range(4):
        m.box("trim", "#8a2620", (0, 0.15 + k * 0.2, 0.301), (1.5, 0.15, 0.01), 0.003)
        m.box("trim", CHROME, (0, 0.2 + k * 0.2, 0.31), (0.4, 0.025, 0.02), 0.006)
    m.box("trim", "#6a5a44", (0, 0.92, 0), (1.7, 0.05, 0.66), 0.01)
    m.box("trim", "#3a3d42", (0, 1.6, -0.28), (1.7, 1.2, 0.04), 0.01)   # pegboard
    for i in range(10):
        m.box("trim", random.choice([CHROME, "#c43a2a", "#2a5aa0", "#e0b23a"]), (-0.7 + i * 0.16, 1.55 + random.uniform(-0.3, 0.3), -0.24), (0.03, random.uniform(0.15, 0.3), 0.03), 0.006)
    m.box("trim", "#2a2c2e", (0.5, 1.02, 0.05), (0.3, 0.16, 0.2), 0.02)   # vice
    return m


def tire_stack():
    m = Model("shop_tyres", ("trim",))
    for k in range(4):
        m.tyre("trim", (0, 0.14 + k * 0.27, 0), 0.8, 0.26, "y", rim="#3a3a3a")
    return m


def jack():
    m = Model("shop_jack", ("trim",))
    m.box("trim", "#c43a2a", (0, 0.1, 0), (0.32, 0.16, 0.7), 0.03)
    m.box("trim", "#8a2a20", (0, 0.22, 0.3), (0.12, 0.1, 0.12), 0.02)
    m.cyl("trim", CHROME, (0, 0.24, -0.55), 0.02, 0.8, "z", 8)
    for s in (-1, 1):
        m.cyl("trim", "#1a1a1a", (s * 0.17, 0.05, -0.25), 0.05, 0.04, "x", 10)
        m.cyl("trim", "#1a1a1a", (s * 0.17, 0.05, 0.3), 0.05, 0.04, "x", 10)
    return m


def wrench():
    m = Model("shop_wrench", ("trim",))
    m.box("trim", CHROME, (0, 0, 0), (0.025, 0.012, 0.28), 0.004)
    m.cyl("trim", CHROME, (0, 0, 0.15), 0.03, 0.014, "y", 10)
    return m

# ---------------------------------------------------------------- wheels
def wheel(bead):
    """Unit wheel (1 m tyre, axis along x) the game scales to each tyre size.
    _a is the rim (tinted with the wheel colour), _t the rubber, lugs and hardware."""
    m = Model("wheel_bead" if bead else "wheel_std", ("a", "t"))
    R, Wd = 0.5, 0.34
    m.cyl("t", "#1b1b1b", (0, 0, 0), R - 0.022, Wd, "x", 40, bev=0.07)
    for i in range(30):
        a0 = i / 30 * 2 * math.pi; da = 2 * math.pi / 30 * 0.5
        for half, (x0, x1) in enumerate(((-Wd / 2 + 0.01, -0.01), (0.01, Wd / 2 - 0.01))):
            off = (0.5 if half else 0) * 2 * math.pi / 30
            pts = []
            for r, a in ((R - 0.035, a0 + off), (R - 0.005, a0 + off + 0.012), (R - 0.005, a0 + off + da - 0.012), (R - 0.035, a0 + off + da)):
                pts.append((r * math.cos(a), r * math.sin(a)))
            m.prism("t", "#232323", pts, x0, x1, 0.006)
    for s in (-1, 1):
        m.cyl("a", PAINT, (s * (Wd / 2 - 0.035), 0, 0), 0.31, 0.03, "x", 28, bev=0.008)          # rim face
        m.cyl("a", PAINT, (s * (Wd / 2 - 0.05), 0, 0), 0.33, 0.012, "x", 28)                     # rim lip
        m.cyl("t", "#2a2a2a", (s * (Wd / 2 - 0.012), 0, 0), 0.085, 0.03, "x", 16, bev=0.006)     # hub
        m.cyl("t", "#9a9a9a", (s * (Wd / 2 + 0.004), 0, 0), 0.05, 0.01, "x", 12)
        for k in range(6):
            a = k / 6 * 2 * math.pi
            m.cyl("t", "#141414", (s * (Wd / 2 - 0.018), 0.2 * math.sin(a), 0.2 * math.cos(a)), 0.045, 0.012, "x", 10)   # vent holes
            m.cyl("t", "#b0b0b0", (s * (Wd / 2 - 0.012), 0.12 * math.sin(a + 0.5), 0.12 * math.cos(a + 0.5)), 0.012, 0.02, "x", 6)   # lug nuts
        if bead:
            m.cyl("a", PAINT, (s * (Wd / 2 + 0.005), 0, 0), 0.355, 0.03, "x", 32, bev=0.008)
            m.cyl("t", "#1b1b1b", (s * (Wd / 2 + 0.006), 0, 0), 0.30, 0.034, "x", 28)
            for k in range(20):
                a = k / 20 * 2 * math.pi
                m.cyl("t", "#c8c8c8", (s * (Wd / 2 + 0.022), 0.33 * math.sin(a), 0.33 * math.cos(a)), 0.009, 0.012, "x", 6)
    return m

# ---------------------------------------------------------------- the home property
LOG, LOG2, LOGEND, STONE, PLANK, ROOFM = "#8a5a32", "#7a4e2a", "#c8a070", "#8d8a84", "#a87a4a", "#3e5a44"
CABIN = {"w": 8.6, "d": 7.6, "wall": 3.2, "ridge": 6.8}  # a 1½-storey log home with a loft under a steep roof


def log_wall(m, axis, fixed, a0, a1, y0, y1, holes, r=0.17):
    """A wall of stacked logs from a0 to a1 along x (axis='x') or z, leaving holes [(c0, c1, h0, h1)]."""
    y = y0 + r
    k = 0
    while y < y1:
        segs = [(a0, a1)]
        for c0, c1, h0, h1 in holes:
            if h0 - r * 0.6 < y < h1 + r * 0.6:
                nxt = []
                for s0, s1 in segs:
                    if c1 <= s0 or c0 >= s1:
                        nxt.append((s0, s1)); continue
                    if c0 > s0: nxt.append((s0, c0))
                    if c1 < s1: nxt.append((c1, s1))
                segs = nxt
        col = LOG if k % 2 == 0 else LOG2
        for s0, s1 in segs:
            if s1 - s0 < 0.05:
                continue
            c = (s0 + s1) / 2
            if axis == "x":
                m.cyl("walls", col, (c, y, fixed), r, s1 - s0, "x", 10)
            else:
                m.cyl("walls", col, (fixed, y, c), r, s1 - s0, "z", 10)
        y += r * 1.75
        k += 1


def cabin():
    """Log cabin: walls with a doorway and windows, a stone chimney, plank floor, porch.
    The roof and porch roof are their own mesh so the game can lift them off while you're inside."""
    m = Model("home_cabin", ("walls", "roof", "inside"))
    W, D, H, RH = CABIN["w"], CABIN["d"], CABIN["wall"], CABIN["ridge"]
    hw, hd = W / 2, D / 2
    # stone foundation and plank floor
    m.box("walls", STONE, (0, 0.15, 0), (W + 0.3, 0.3, D + 0.3), 0.04)
    m.box("inside", PLANK, (0, 0.31, 0), (W - 0.3, 0.02, D - 0.3), 0)
    for i in range(int((W - 0.4) / 0.25)):
        m.box("inside", "#946a3e" if i % 2 else "#a87a4a", (-hw + 0.3 + i * 0.25, 0.322, 0), (0.008, 0.004, D - 0.35), 0)
    door = (-0.55, 0.55, 0.3, 2.4)
    front_holes = [door, (-3.3, -2.0, 1.2, 2.2), (2.0, 3.3, 1.2, 2.2)]
    log_wall(m, "x", hd - 0.17, -hw, hw, 0.3, H, front_holes)
    log_wall(m, "x", -hd + 0.17, -hw, hw, 0.3, H, [(-1.0, 1.0, 0.3, 2.4)])          # fireplace in the back wall
    log_wall(m, "z", -hw + 0.17, -hd + 0.34, hd - 0.34, 0.3, H, [(-0.8, 0.8, 1.2, 2.2)])
    log_wall(m, "z", hw - 0.17, -hd + 0.34, hd - 0.34, 0.3, H, [(-0.8, 0.8, 1.2, 2.2)])
    for sx in (-1, 1):   # log ends sticking out at the corners
        for sz in (-1, 1):
            for k in range(8):
                y = 0.3 + 0.17 + k * 0.17 * 1.75 * 2
                m.cyl("walls", LOGEND, (sx * (hw + 0.12), y, sz * (hd - 0.17)), 0.16, 0.28, "x", 10)
    # windows: frames and glass
    for x0, x1, y0, y1, z in ((-3.3, -2.0, 1.2, 2.2, hd - 0.17), (2.0, 3.3, 1.2, 2.2, hd - 0.17)):
        m.box("walls", "#e8e2d0", ((x0 + x1) / 2, (y0 + y1) / 2, z), (x1 - x0, y1 - y0, 0.08), 0.01)
        m.box("walls", "#9cc0d6", ((x0 + x1) / 2, (y0 + y1) / 2, z + 0.01), (x1 - x0 - 0.12, y1 - y0 - 0.12, 0.09), 0)
        m.box("walls", "#e8e2d0", ((x0 + x1) / 2, (y0 + y1) / 2, z + 0.02), (0.05, y1 - y0, 0.1), 0)
    for sx in (-1, 1):
        m.box("walls", "#e8e2d0", (sx * (hw - 0.17), 1.7, 0), (0.08, 1.0, 1.6), 0.01)
        m.box("walls", "#9cc0d6", (sx * (hw - 0.16), 1.7, 0), (0.09, 0.88, 1.48), 0)
    # door frame and an open plank door
    m.box("walls", "#5a3a20", (0, 2.45, hd - 0.17), (1.3, 0.12, 0.4), 0.01)
    m.box("walls", "#6a4424", (0.6, 1.35, hd + 0.3), (0.06, 2.1, 0.95), 0.01)
    # stone chimney and fireplace
    m.box("walls", STONE, (0, 1.4, -hd - 0.25), (2.0, 2.8, 0.7), 0.06)
    m.box("walls", STONE, (0, (2.8 + RH + 1.0) / 2, -hd - 0.3), (1.1, RH + 1.0 - 2.8, 0.6), 0.05)
    m.box("walls", "#6e6a64", (0, RH + 1.05, -hd - 0.3), (1.25, 0.12, 0.72), 0.02)
    m.box("inside", STONE, (0, 1.2, -hd + 0.25), (2.2, 1.8, 0.5), 0.05)
    m.box("inside", "#1a1412", (0, 0.85, -hd + 0.47), (1.0, 0.8, 0.12), 0.02)
    m.box("inside", "#6a5a4a", (0, 2.15, -hd + 0.42), (2.4, 0.12, 0.3), 0.02)    # mantel
    m.box("inside", STONE, (0, 0.38, -hd + 0.85), (2.4, 0.12, 0.7), 0.03)          # hearth
    for k in range(3):
        m.cyl("inside", "#5a3a22", (-0.25 + k * 0.25, 0.55, -hd + 0.62), 0.06, 0.6, "x", 8)
    # roof: two pitched slabs with standing seams, gables, porch roof
    pitch = math.atan2(RH - H, hd + 0.6)
    L = math.hypot(RH - H, hd + 0.6) + 0.1
    for s in (-1, 1):
        zc = s * (hd + 0.6) / 2
        prof = [(s * (hd + 0.7), H - 0.08), (0, RH), (0, RH + 0.14), (s * (hd + 0.7), H + 0.06)]
        m.prism("roof", ROOFM, prof, -hw - 0.6, hw + 0.6, 0.02)
        for i in range(int((W + 1.2) / 0.45) + 1):
            x = -hw - 0.6 + i * 0.45
            m.prism("roof", "#334a38", [(s * (hd + 0.7), H + 0.06), (0, RH + 0.14), (0, RH + 0.18), (s * (hd + 0.7), H + 0.1)], x - 0.02, x + 0.02, 0)
    m.box("roof", "#2c3e30", (0, RH + 0.18, 0), (W + 1.3, 0.1, 0.25), 0.02)
    for sx in (-1, 1):
        m.prism("roof", "#7a5534", [(-hd, H - 0.02), (hd, H - 0.02), (0, RH - 0.02)], sx * (hw - 0.05), sx * (hw - 0.2), 0)
    # loft windows in both gables
    for sx in (-1, 1):
        m.box("roof", "#e8e2d0", (sx * (hw - 0.02), H + 1.35, 0), (0.1, 1.0, 1.3), 0.01)
        m.box("roof", "#9cc0d6", (sx * (hw + 0.0), H + 1.35, 0), (0.11, 0.86, 1.16), 0)
    # porch: deck, posts and a shed roof
    m.box("walls", PLANK, (0, 0.28, hd + 1.0), (W - 1.0, 0.08, 2.0), 0.01)
    for i in range(int((W - 1.0) / 0.25)):
        m.box("walls", "#8a6238", (-hw + 0.6 + i * 0.25, 0.325, hd + 1.0), (0.008, 0.004, 1.95), 0)
    m.box("walls", PLANK, (0, 0.17, hd + 2.1), (1.4, 0.08, 0.35), 0.01)    # step
    for x in (-hw + 0.6, -1.0, 1.0, hw - 0.6):
        m.cyl("walls", LOG, (x, 1.45, hd + 1.9), 0.09, 2.4, "y", 8)
    m.cyl("walls", LOG, (0, 2.62, hd + 1.9), 0.1, W - 0.9, "x", 8)
    m.prism("roof", ROOFM, [(hd - 0.1, H - 0.05), (hd + 2.3, 2.62), (hd + 2.3, 2.72), (hd - 0.1, H + 0.05)], -hw + 0.4, hw - 0.4, 0.015)
    # porch chairs
    for x in (-3.2, -2.3):
        m.box("walls", "#6a4424", (x, 0.6, hd + 1.1), (0.55, 0.06, 0.5), 0.01)
        m.box("walls", "#6a4424", (x, 0.95, hd + 0.86), (0.55, 0.6, 0.06), 0.01)
        for dx in (-0.24, 0.24):
            m.box("walls", "#5a3a20", (x + dx, 0.45, hd + 1.1), (0.05, 0.3, 0.5), 0.005)
    meta = {"door": [0, 0.3, hd + 0.4], "w": W, "d": D, "h": H}
    return m, meta


def interior():
    """Furniture: bed, wardrobe, couch, rug, coffee table, dining table, gun rack, kitchen counter, lamp."""
    m = Model("home_furniture", ("f",))
    W, D = CABIN["w"], CABIN["d"]; hw, hd = W / 2, D / 2
    y0 = 0.32
    # bed, back-left corner, with a quilt
    bx, bz = -hw + 1.25, -hd + 1.4
    m.box("f", "#5a3a22", (bx, y0 + 0.2, bz), (1.6, 0.3, 2.1), 0.03)
    m.box("f", "#e8e0d0", (bx, y0 + 0.42, bz + 0.05), (1.5, 0.16, 1.95), 0.05)
    m.box("f", "#9a2a24", (bx, y0 + 0.52, bz + 0.35), (1.55, 0.06, 1.3), 0.03)
    for i in range(4):
        m.box("f", "#2a4a6a" if i % 2 else "#c89a3a", (bx - 0.6 + i * 0.4, y0 + 0.555, bz + 0.35), (0.3, 0.01, 1.25), 0)
    m.box("f", "#f4efe4", (bx, y0 + 0.57, bz - 0.7), (1.2, 0.14, 0.4), 0.06)
    m.box("f", "#5a3a22", (bx, y0 + 0.75, bz - 1.02), (1.6, 0.9, 0.08), 0.02)
    # wardrobe on the left wall
    wx, wz = -hw + 0.6, 0.9
    m.box("f", "#6a4424", (wx, y0 + 1.0, wz), (0.6, 2.0, 1.3), 0.03)
    m.box("f", "#3a2414", (wx + 0.305, y0 + 1.0, wz), (0.01, 1.9, 0.01), 0)
    for dz in (-0.08, 0.08):
        m.box("f", "#c8a050", (wx + 0.32, y0 + 1.05, wz + dz), (0.03, 0.18, 0.03), 0.005)
    # rug, couch and coffee table facing the fire
    m.box("f", "#8a3a2a", (0, y0 + 0.006, -0.6), (2.8, 0.012, 2.0), 0)
    m.box("f", "#c8a060", (0, y0 + 0.008, -0.6), (2.4, 0.012, 1.6), 0)
    cz = 0.6
    m.box("f", "#4a5a3a", (0, y0 + 0.25, cz), (2.2, 0.3, 0.85), 0.06)
    m.box("f", "#4a5a3a", (0, y0 + 0.6, cz + 0.35), (2.2, 0.5, 0.2), 0.06)
    for sx in (-1, 1):
        m.box("f", "#3e4c30", (sx * 1.05, y0 + 0.42, cz), (0.2, 0.36, 0.85), 0.05)
    m.box("f", "#7a5a3a", (0, y0 + 0.38, -0.6), (1.2, 0.06, 0.6), 0.015)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("f", "#5a3a22", (sx * 0.52, y0 + 0.18, -0.6 + sz * 0.24), (0.05, 0.36, 0.05), 0)
    m.box("f", "#e0d8c0", (0.2, y0 + 0.43, -0.55), (0.2, 0.04, 0.28), 0.005)   # a map on the table
    # dining table and chairs, front-right
    tx, tz = hw - 1.7, hd - 1.6
    m.box("f", "#8a6238", (tx, y0 + 0.75, tz), (1.4, 0.06, 0.9), 0.015)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.box("f", "#5a3a22", (tx + sx * 0.6, y0 + 0.37, tz + sz * 0.38), (0.06, 0.74, 0.06), 0)
    for dz in (-0.7, 0.7):
        m.box("f", "#6a4424", (tx, y0 + 0.45, tz + dz), (0.45, 0.05, 0.42), 0.01)
        m.box("f", "#6a4424", (tx, y0 + 0.75, tz + dz * 1.28), (0.45, 0.55, 0.05), 0.01)
    m.cyl("f", "#e8d8a0", (tx, y0 + 0.86, tz), 0.06, 0.16, "y", 10)   # candle lantern
    # kitchen counter on the right back wall with a stove
    kx = hw - 0.45
    m.box("f", "#7a5534", (kx, y0 + 0.45, -hd + 1.6), (0.6, 0.9, 2.2), 0.02)
    m.box("f", "#d8d0c0", (kx, y0 + 0.92, -hd + 1.6), (0.64, 0.05, 2.25), 0.01)
    m.box("f", "#2a2a2a", (kx - 0.05, y0 + 0.5, -hd + 0.4), (0.6, 1.0, 0.6), 0.03)   # wood stove
    m.cyl("f", "#2a2a2a", (kx - 0.05, y0 + 1.8, -hd + 0.4), 0.08, 1.6, "y", 8)
    for i in range(4):
        m.cyl("f", random.choice(["#b03a2a", "#3a6aa0", "#e0b23a", "#4a8a4a"]), (kx, y0 + 1.02, -hd + 1.0 + i * 0.35), 0.05, 0.14, "y", 8)
    # gun and gear rack on the right wall near the door
    gx, gz = hw - 0.25, 0.9
    m.box("f", "#5a3a22", (gx, y0 + 1.5, gz), (0.08, 0.9, 1.3), 0.01)
    for i in range(3):
        m.box("f", "#2a2420", (gx - 0.08, y0 + 1.5, gz - 0.4 + i * 0.4), (0.05, 0.75, 0.05), 0.005)
        m.box("f", "#6a4424", (gx - 0.08, y0 + 1.25, gz - 0.4 + i * 0.4), (0.06, 0.25, 0.07), 0.005)
    m.box("f", "#c84a1a", (gx - 0.1, y0 + 1.0, gz + 0.5), (0.1, 0.35, 0.25), 0.03)   # blaze-orange pack
    # floor lamp by the couch
    m.cyl("f", "#3a3a3a", (-1.6, y0 + 0.75, 0.8), 0.02, 1.5, "y", 6)
    m.cyl("f", "#f0d8a0", (-1.6, y0 + 1.55, 0.8), 0.22, 0.3, "y", 12, r2=0.14)
    meta = {"bed": [bx, bz], "wardrobe": [wx + 0.6, wz], "couch": [0, cz + 0.4], "fire": [0, -hd + 1.0], "rack": [gx - 0.6, gz], "table": [tx, tz],
            "trophy": [[-2.2, 2.05, -hd + 0.36], [2.2, 2.05, -hd + 0.36], [-hw + 0.36, 2.05, -1.6], [hw - 0.36, 2.05, -0.9], [-3.6, 2.05, -hd + 0.36], [3.6, 2.05, -hd + 0.36]]}
    return m, meta


def garage_building():
    """Steel shop building: board-and-batten walls, a big roll-up door, a man door and a lean-to."""
    m = Model("home_garage", ("walls",))
    W, D, H = 8.0, 8.5, 3.8
    hw, hd = W / 2, D / 2
    m.box("walls", "#9a9a96", (0, 0.08, 0), (W + 0.4, 0.16, D + 0.4), 0.02)
    for sx, sz, w, d in ((0, -hd, W, 0.2), (-hw, 0, 0.2, D), (hw, 0, 0.2, D)):
        m.box("walls", "#7a3a2a", (sx, H / 2, sz), (w, H, d), 0.02)
    for x0, x1 in ((-hw, -2.1), (2.1, hw)):
        m.box("walls", "#7a3a2a", ((x0 + x1) / 2, H / 2, hd), (x1 - x0, H, 0.2), 0.02)
    m.box("walls", "#7a3a2a", (0, H - 0.3, hd), (4.2, 0.6, 0.2), 0.02)
    for i in range(int(W / 0.5) + 1):   # battens
        x = -hw + i * 0.5
        m.box("walls", "#6a3022", (x, H / 2, -hd - 0.11), (0.06, H, 0.03), 0)
    for i in range(int(D / 0.5) + 1):
        z = -hd + i * 0.5
        for sx in (-1, 1):
            m.box("walls", "#6a3022", (sx * (hw + 0.11), H / 2, z), (0.03, H, 0.06), 0)
    m.box("walls", "#e8e4da", (0, H - 0.62, hd + 0.05), (4.3, 0.08, 0.14), 0.01)
    m.box("walls", "#e8e4da", (0, H - 0.9, hd - 0.15), (4.0, 0.5, 0.3), 0.04)   # rolled-up door
    for sx in (-1, 1):
        m.box("walls", "#e8e4da", (sx * 2.12, (H - 0.6) / 2, hd + 0.05), (0.1, H - 0.6, 0.14), 0.01)
        m.box("walls", "#e8e4da", (sx * hw, H / 2, hd + 0.11), (0.12, H, 0.04), 0)
    m.box("walls", "#e8e4da", (hw - 0.9, 1.05, hd + 0.11), (0.95, 2.1, 0.04), 0.01)    # man door
    m.box("walls", "#4a2a1a", (hw - 0.9, 1.05, hd + 0.13), (0.85, 2.0, 0.02), 0)
    # roof
    for s in (-1, 1):
        m.prism("walls", "#5a5e60", [(s * (hd + 0.5), H - 0.05), (0, H + 1.3), (0, H + 1.42), (s * (hd + 0.5), H + 0.07)], -hw - 0.4, hw + 0.4, 0.02)
    for sx in (-1, 1):
        m.prism("walls", "#7a3a2a", [(-hd, H), (hd, H), (0, H + 1.3)], sx * hw - 0.1, sx * hw + 0.1, 0)
    # interior: floor, a lift, a bench visible through the door
    m.box("walls", "#8a8c8c", (0, 0.17, 0), (W - 0.3, 0.02, D - 0.3), 0)
    m.box("walls", "#e0b23a", (0, 0.18, hd - 0.4), (4.0, 0.01, 0.1), 0)
    for sx in (-1, 1):
        m.box("walls", "#c43a2a", (sx * 1.6, 1.85, -0.5), (0.28, 3.7, 0.32), 0.03)
    m.box("walls", "#c43a2a", (0, 3.75, -0.5), (3.5, 0.18, 0.2), 0.03)
    m.box("walls", "#b03228", (-3.2, 0.62, -hd + 0.5), (1.6, 0.9, 0.6), 0.02)
    # sign over the door
    m.box("walls", "#1a2a22", (0, H + 0.4, hd + 0.2), (2.6, 0.55, 0.06), 0.02)
    m.box("walls", "#ff7a1a", (0, H + 0.4, hd + 0.235), (2.4, 0.06, 0.01), 0)
    meta = {"w": W, "d": D, "door": [0, 0, hd + 0.6]}
    return m, meta


def homestead_props():
    """Log-arch gate with a sign, mailbox, fire pit with log benches, woodpile, split-rail fence panel, flagpole."""
    out = {}
    m = Model("home_gate", ("t",))
    for sx in (-1, 1):
        m.cyl("t", LOG, (sx * 3.2, 2.4, 0), 0.2, 4.8, "y", 10)
        m.cyl("t", LOG, (sx * 3.2, 0.25, 0), 0.32, 0.5, "y", 10)
    m.cyl("t", LOG, (0, 4.6, 0), 0.18, 7.4, "x", 10)
    m.box("t", "#5a3a22", (0, 3.95, 0.05), (2.8, 0.7, 0.08), 0.02)
    m.box("t", "#e8d8b0", (0, 3.95, 0.1), (2.5, 0.08, 0.01), 0)
    m.box("t", "#e8d8b0", (0, 3.75, 0.1), (1.6, 0.06, 0.01), 0)
    for i in range(4):
        m.box("t", "#2a2420", (-0.9 + i * 0.6, 4.25, 0.05), (0.02, 0.25, 0.02), 0)
    out["home_gate"] = m
    m = Model("home_mailbox", ("t",))
    m.cyl("t", "#5a3a22", (0, 0.55, 0), 0.05, 1.1, "y", 6)
    m.box("t", "#3a5a8a", (0, 1.2, 0), (0.22, 0.22, 0.48), 0.06)
    m.box("t", "#c43a2a", (0.13, 1.3, 0.1), (0.02, 0.2, 0.05), 0)
    out["home_mailbox"] = m
    m = Model("home_firepit", ("t",))
    for i in range(14):
        a = i / 14 * 2 * math.pi
        m.box("t", random.choice([STONE, "#7a7670", "#9a968e"]), (math.cos(a) * 0.75, 0.12, math.sin(a) * 0.75), (0.28, 0.24, 0.24), 0.06)
    m.box("t", "#2a2420", (0, 0.03, 0), (1.1, 0.04, 1.1), 0)
    for k in range(3):
        m.cyl("t", "#4a3020", (0, 0.12, 0), 0.06, 0.8, "x" if k % 2 else "z", 8)
    for a in (0.4, 2.2, 4.0):
        m.cyl("t", LOG, (math.cos(a) * 2.0, 0.22, math.sin(a) * 2.0), 0.2, 1.7, "x" if abs(math.cos(a)) < 0.6 else "z", 10)
    out["home_firepit"] = m
    m = Model("home_woodpile", ("t",))
    for row in range(5):
        for i in range(9 - row % 2):
            m.cyl("t", random.choice([LOG, LOG2, "#9a6a3a"]), (-1.1 + i * 0.27 + (row % 2) * 0.13, 0.13 + row * 0.24, 0), 0.12, 0.6, "z", 8)
            m.cyl("t", LOGEND, (-1.1 + i * 0.27 + (row % 2) * 0.13, 0.13 + row * 0.24, 0.301), 0.1, 0.004, "z", 8)
    m.box("t", ROOFM, (0, 1.55, -0.05), (2.8, 0.05, 1.0), 0.01)
    for sx in (-1, 1):
        m.cyl("t", LOG2, (sx * 1.3, 0.78, -0.4), 0.05, 1.56, "y", 6)
    out["home_woodpile"] = m
    m = Model("home_fence", ("t",))
    for x in (-2.0, 2.0):
        m.cyl("t", LOG2, (x, 0.65, 0), 0.08, 1.3, "y", 8)
    for y in (0.5, 1.05):
        m.cyl("t", LOG, (0, y, 0), 0.06, 4.1, "x", 8)
    out["home_fence"] = m
    m = Model("home_flag", ("t",))
    m.cyl("t", "#d0d0d0", (0, 3.5, 0), 0.04, 7.0, "y", 8)
    m.cyl("t", "#c8a050", (0, 7.05, 0), 0.07, 0.1, "y", 8)
    m.box("t", "#2a5a3a", (0.6, 6.4, 0), (1.15, 0.7, 0.02), 0)
    m.box("t", "#e8d8b0", (0.6, 6.4, 0.012), (0.8, 0.12, 0.004), 0)
    out["home_flag"] = m
    return out


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rigs = {}
    for fn in (ridgeback, juniper, basin, trailrunner, cruiser80, cruiser70, gwagen, quattro, defender):
        m, meta = fn()
        m.export()
        meta["bay"] = m.bay
        rigs[m.name] = meta
    for fn in (engine, lift, lift_arms, toolbench, tire_stack, jack, wrench):
        fn().export()
    wheel(False).export(); wheel(True).export()
    cm, cmeta = cabin(); cm.export()
    fm, fmeta = interior(); fm.export()
    gm, gmeta = garage_building(); gm.export()
    for pm in homestead_props().values():
        pm.export()
    home_meta = {"cabin": cmeta, "furniture": fmeta, "garage": gmeta}
    glb = os.path.join(OUT_DIR, "cars.glb")
    bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", export_vertex_color="ACTIVE", export_normals=False,
                              export_materials="EXPORT", export_yup=True)
    from build_voxels import glb_to_gltf_json
    glb_to_gltf_json(glb, os.path.join(OUT_DIR, "..", "game", "cars.json"), {"rigs": rigs, "home": home_meta})
    print(json.dumps({k: v["wheels"] for k, v in rigs.items()}))


if __name__ == "__main__":
    main()
