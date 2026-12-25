"""Backcountry voxel asset builder.

Run with Blender's Python module (bpy):
    ../../blender-env/bin/python build_voxels.py
or inside Blender:  blender -b -P build_voxels.py

Every model is described as voxels (a dict of (x, y, z) -> colour) in this
file. Blender turns each one into a mesh of only the exposed cube faces, with
per-voxel vertex colours, and exports them all into one GLB
(../game/assets.glb). Each model is a named object whose origin is at its
bottom centre. The front of every model faces -Y in Blender (+Z in glTF / three.js).
"""
import bpy, bmesh, math, random, os

random.seed(7)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets.glb")


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


class Vox:
    def __init__(self, unit):
        self.unit = unit
        self.v = {}

    def set(self, x, y, z, c):
        self.v[(x, y, z)] = c

    def box(self, x0, y0, z0, x1, y1, z1, c):
        for x in range(min(x0, x1), max(x0, x1) + 1):
            for y in range(min(y0, y1), max(y0, y1) + 1):
                for z in range(min(z0, z1), max(z0, z1) + 1):
                    self.v[(x, y, z)] = c

    def blob(self, cx, cy, cz, rx, ry, rz, colors, rough=0.0):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
                for z in range(int(cz - rz) - 1, int(cz + rz) + 2):
                    d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2
                    if d <= 1 + random.uniform(-rough, rough):
                        self.v[(x, y, z)] = random.choice(colors)


DIRS = [
    ((1, 0, 0), [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)]),
    ((-1, 0, 0), [(0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)]),
    ((0, 1, 0), [(1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)]),
    ((0, -1, 0), [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]),
    ((0, 0, 1), [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]),
    ((0, 0, -1), [(0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)]),
]


PAINT = "P"   # voxels in this "colour" form a vehicle's paintable shell (tinted in-game)
# Tint channels for the modular character: P primary, Q secondary, S skin, H hair, E eyes.
# A trailing 2 means a darker shade of the same channel (seams, quilting, shadow).
TINT = {"P": "#e8e8e8", "Q": "#e8e8e8", "S": "#e8e8e8", "H": "#e8e8e8", "E": "#e8e8e8",
        "P2": "#b4b4b4", "Q2": "#b4b4b4", "S2": "#cfcfcf", "H2": "#b4b4b4"}


def vox_origin(vox, center=False):
    xs = [k[0] for k in vox.v]; ys = [k[1] for k in vox.v]; zs = [k[2] for k in vox.v]
    oz = (min(zs) + max(zs) + 1) / 2 if center else min(zs)
    return ((min(xs) + max(xs) + 1) / 2, (min(ys) + max(ys) + 1) / 2, oz)


def to_three(vox, origin, p):
    """Voxel-space point (corner coords) -> three.js model space (y up, front +z)."""
    ox, oy, oz = origin; u = vox.unit
    return [round((p[0] - ox) * u, 4), round((p[2] - oz) * u, 4), round(-(p[1] - oy) * u, 4)]


def build(name, vox, jitter=0.05, origin=None, center=False, keep=None):
    """Turn a Vox into a Blender mesh object with exposed faces only.
    origin: shared origin (so split meshes line up); keep: predicate on colour."""
    ox, oy, oz = origin or vox_origin(vox, center)
    u = vox.unit
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    col = bm.loops.layers.color.new("Col")
    n = 0
    for (x, y, z), c in vox.v.items():
        if keep and not keep(c):
            continue
        n += 1
        rgb = hexrgb(TINT.get(c, c))
        j = 1 + random.uniform(-jitter, jitter) * (0.4 if c in TINT else 1)
        rgb = tuple(min(1, max(0, ch * j)) for ch in rgb)
        for (dx, dy, dz), quad in DIRS:
            if (x + dx, y + dy, z + dz) in vox.v:
                continue
            verts = [bm.verts.new(((x + a - ox) * u, (y + b - oy) * u, (z + cc - oz) * u)) for a, b, cc in quad]
            f = bm.faces.new(verts)
            for loop in f.loops:
                loop[col] = (*rgb, 1.0)   # exporter converts to linear
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(me)
    bm.free()
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    mat = bpy.data.materials.get("Voxel") or make_material()
    me.materials.append(mat)
    print(f"{name}: {n} voxels, {len(me.polygons)} faces")
    return obj


def make_material():
    mat = bpy.data.materials.new("Voxel")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 1.0
    return mat


# ---------------------------------------------------------------- models
def truck():
    v = Vox(0.2)
    body, dark, tire, glass = "#c49a5a", "#2b2b2b", "#1e1e1e", "#3b5566"
    v.box(1, 1, 3, 8, 21, 5, body)                 # lower body
    v.box(1, 1, 6, 8, 6, 6, body)                  # hood
    v.box(1, 7, 6, 8, 12, 9, body)                 # cab
    v.box(2, 7, 7, 7, 7, 8, glass)                 # windshield
    for x in (1, 8):
        v.box(x, 8, 7, x, 11, 8, glass)            # side windows
        v.box(x, 13, 6, x, 20, 8, "#a07a44")       # canopy sides
    v.box(2, 13, 6, 7, 21, 8, "#a07a44")           # canopy
    v.box(0, 0, 2, 9, 0, 3, dark)                  # front bumper
    v.box(0, 22, 2, 9, 22, 3, dark)                # rear bumper
    v.box(2, 0, 4, 7, 0, 5, "#3a3a3a")             # grille
    for x in (1, 8):
        v.set(x, 0, 5, "#ffe9a0"); v.set(x, 1, 5, "#ffe9a0")   # headlights
        v.set(x, 21, 5, "#c0302a")                              # tail lights
    # roof rack + rooftop tent
    for y in range(7, 21):
        v.set(1, y, 10, dark); v.set(8, y, 10, dark)
    v.box(1, 7, 10, 8, 7, 10, dark)
    v.box(2, 7, 11, 7, 7, 11, "#ffd34d")           # light bar
    v.box(1, 13, 11, 8, 20, 12, "#3f5a3a")         # rooftop tent
    v.box(8, 5, 6, 8, 5, 11, dark)                 # snorkel
    # spare tire on rear
    for y in (23,):
        for x in range(2, 8):
            for z in range(3, 9):
                if (x - 4.5) ** 2 + (z - 5.5) ** 2 <= 7:
                    v.set(x, y, z, tire)
    # jerry cans on canopy side
    v.box(9, 15, 6, 9, 16, 8, "#b8322a")
    # wheels
    for wy in (4, 18):
        for wx in ((0, 1), (8, 9)):
            for x in wx:
                for y in range(wy - 3, wy + 4):
                    for z in range(-1, 6):
                        d = (y - wy) ** 2 + (z - 2) ** 2
                        if d <= 7.5:
                            hub = d <= 1.5 and x in (0, 9)
                            v.set(x, y, z, "#8a8a8a" if hub else tire)
    return v


def hiker():
    v = Vox(0.12)
    skin, jacket, pants, boot = "#e0b48a", "#c8452c", "#5b6b4a", "#4a3424"
    for x in ((1, 2), (3, 4)):
        v.box(x[0], 1, 0, x[1], 2, 1, boot)
        v.box(x[0], 1, 2, x[1], 2, 6, pants)
    v.box(1, 0, 7, 4, 2, 11, jacket)
    v.box(0, 1, 7, 0, 2, 11, jacket); v.box(5, 1, 7, 5, 2, 11, jacket)
    v.set(0, 1, 6, skin); v.set(5, 1, 6, skin)
    v.box(1, 3, 6, 4, 4, 11, "#6b5a3a")             # backpack
    v.box(1, 5, 7, 4, 5, 8, "#3f5a3a")              # bedroll
    v.box(1, 0, 12, 4, 3, 14, skin)                 # head
    v.box(1, 2, 12, 4, 3, 14, "#5a3a22")            # hair
    v.set(2, 0, 13, "#222222"); v.set(3, 0, 13, "#222222")
    v.box(0, -1, 15, 5, 4, 15, "#6b4a2a")           # hat brim
    v.box(1, 0, 16, 4, 3, 16, "#6b4a2a")            # crown
    v.box(1, 0, 15, 4, 0, 15, "#3a2a1a")            # band
    return v


def deer(elk=False):
    v = Vox(0.12)
    coat = "#7a5230" if elk else "#9a6a40"
    leg = "#4a3220" if elk else "#6d4c30"
    neck = "#4a3220" if elk else coat
    belly = "#b89060" if elk else "#d8b48a"
    for x in (1, 4):
        for y in (3, 11):
            v.box(x, y, 1, x, y, 6, leg)
            v.set(x, y, 0, "#2a2018")
    v.box(1, 2, 8, 4, 12, 10, coat)
    v.box(1, 2, 7, 4, 12, 7, belly)
    v.box(2, 13, 9, 3, 13, 10, "#f2ece0" if not elk else "#d8c49a")   # tail / rump
    v.box(2, 0, 10, 3, 2, 13, neck)                 # neck
    v.box(2, -3, 13, 3, 1, 15, coat)                # head
    v.box(2, -4, 13, 3, -4, 14, "#3a2a1a")          # muzzle
    v.set(2, -1, 15, "#111111"); v.set(3, -1, 15, "#111111")
    v.set(1, 0, 15, coat); v.set(4, 0, 15, coat); v.set(1, 0, 16, coat); v.set(4, 0, 16, coat)  # ears
    ant = "#d8c8a0"
    h = 5 if elk else 3
    for x in (1, 4):
        v.box(x, 0, 16, x, 0, 16 + h, ant)
        v.set(x, -1, 17 + h // 2, ant)
        v.set(x, -1, 16 + h, ant)
        if elk:
            v.set(x, 1, 18, ant); v.set(x, 1, 20, ant); v.set(x, 2, 21, ant)
        side = -1 if x == 1 else 1
        v.set(x + side, 0, 16 + h, ant)
    return v


def pine(tall):
    v = Vox(0.5)
    top = 15 if tall else 11
    v.box(0, 0, 0, 0, 0, 2, "#5a3d22")
    greens = ["#2f5a34", "#264b2d", "#356338"]
    for z in range(2, top):
        r = (top - z) * 0.33 + 0.6
        if z % 3 == 0:
            r -= 0.5
        ri = int(math.ceil(r))
        for x in range(-ri, ri + 1):
            for y in range(-ri, ri + 1):
                if x * x + y * y <= r * r:
                    v.set(x, y, z, random.choice(greens))
    v.set(0, 0, top, "#2f5a34")
    return v


def aspen(autumn):
    v = Vox(0.5)
    for z in range(0, 6):
        v.set(0, 0, z, "#d8d4c8" if z % 2 else "#bcb6a8")
    cols = ["#e0b23a", "#d49a2a", "#e8c45a"] if autumn else ["#8fb04a", "#7a9e3c", "#9cbc56"]
    v.blob(0, 0, 8, 2.6, 2.6, 3.0, cols, 0.25)
    return v


def bush():
    v = Vox(0.4)
    v.blob(0, 0, 1.2, 1.9, 1.6, 1.3, ["#4a7a3a", "#3f6c33", "#567f3f"], 0.3)
    v.set(1, -1, 2, "#c0303a"); v.set(-1, 1, 2, "#c0303a")   # berries
    return v


def rock(seed):
    random.seed(seed)
    v = Vox(0.5)
    v.blob(0, 0, 1.0, 2.2, 1.8, 1.6, ["#7d7f80", "#6e7072", "#8a8c8c"], 0.4)
    for k in list(v.v):
        if k[2] < 0:
            del v.v[k]
    return v


def tent():
    v = Vox(0.2)
    for z in range(0, 8):
        hw = 7 - z
        for x in range(-hw, hw + 1):
            for y in range(0, 12):
                v.set(x, y, z, "#b85a20" if z == 7 else "#e07a2e")
    v.box(-1, 0, 0, 1, 0, 3, "#3a2a20")
    v.box(-2, -1, 0, 2, -1, 0, "#c4a070")   # mat
    return v


def campfire():
    v = Vox(0.15)
    for a in range(10):
        t = a / 10 * math.tau
        x, y = round(math.cos(t) * 4), round(math.sin(t) * 4)
        v.box(x, y, 0, x, y, 1, random.choice(["#777777", "#8a8a8a", "#666666"]))
    v.box(-3, 0, 1, 3, 0, 1, "#6b4a2a"); v.box(0, -3, 2, 0, 3, 2, "#5a3d22")
    v.box(-1, -1, 0, 1, 1, 0, "#2a2018")
    return v


def cabin():
    v = Vox(0.5)
    for z in range(0, 6):
        c = "#7a5534" if z % 2 else "#6a4729"
        v.box(0, 0, z, 11, 8, z, c)
    v.box(5, 0, 0, 6, 0, 3, "#4a3020")
    for x in (2, 9):
        v.box(x, 0, 2, x + 1 if x == 2 else x - 1, 0, 3, "#ffd88a")
    for k in range(0, 6):
        z = 6 + k
        v.box(k - 1, -1, z, 12 - k, 9, z, "#8a3a2a" if k % 2 == 0 else "#7a3022")
    v.box(10, 6, 5, 10, 6, 12, "#888888")
    v.box(0, -3, 0, 11, -2, 0, "#9a7a50")      # porch
    v.box(0, -3, 1, 0, -3, 4, "#6a4729"); v.box(11, -3, 1, 11, -3, 4, "#6a4729")
    return v


def tower():
    v = Vox(0.5)
    wood = "#8a6a44"
    for x in (0, 6):
        for y in (0, 6):
            v.box(x, y, 0, x, y, 17, wood)
    for z in (4, 8, 12, 16):
        for i in range(0, 7):
            v.set(i, 0, z, wood); v.set(i, 6, z, wood); v.set(0, i, z, wood); v.set(6, i, z, wood)
    for z in range(0, 18):
        v.set(3, -1, z, "#6a4a2a") if z % 2 else None   # ladder rungs
    v.box(3, -1, 0, 3, -1, 17, "#6a4a2a")
    v.box(-1, -1, 18, 7, 7, 18, "#6a4a2a")          # floor
    for z in (19, 20, 21):
        for i in range(-1, 8):
            for (x, y) in ((i, -1), (i, 7), (-1, i), (7, i)):
                c = "#9ad0e0" if z == 20 and 0 < i < 6 else "#c9b08a"
                v.set(x, y, z, c)
    for k in range(0, 5):
        v.box(-2 + k, -2 + k, 22 + k, 8 - k, 8 - k, 22 + k, "#5a3a2a")
    return v


def mine():
    v = Vox(0.5)
    for x in range(-3, 9):
        for z in range(0, 9):
            for y in range(1, 4):
                if not (0 < x < 5 and z < 5 and y < 3):
                    v.set(x, y, z, random.choice(["#7d7f80", "#6e7072", "#5e6062"]))
    v.box(0, 0, 0, 0, 0, 5, "#6a4729"); v.box(5, 0, 0, 5, 0, 5, "#6a4729")
    v.box(-1, 0, 5, 6, 0, 5, "#6a4729")
    v.box(1, 1, 0, 4, 2, 4, "#111111")
    v.box(1, -6, 0, 1, 2, 0, "#555555"); v.box(4, -6, 0, 4, 2, 0, "#555555")
    v.box(1, -5, 1, 4, -3, 2, "#5a4a3a")             # ore cart
    v.box(2, -5, 3, 3, -3, 3, "#c8a040")             # gold!
    return v


def dock():
    v = Vox(0.5)
    for y in range(0, 16):
        v.box(0, y, 3, 3, y, 3, "#9a7a50" if y % 2 else "#8a6a44")
    for y in (0, 5, 10, 15):
        v.box(0, y, 0, 0, y, 4, "#5a4030"); v.box(3, y, 0, 3, y, 4, "#5a4030")
    return v


def jerrycan():
    v = Vox(0.08)
    v.box(0, 0, 0, 5, 2, 7, "#b8322a")
    v.box(1, 0, 8, 2, 1, 8, "#888888"); v.box(3, 0, 8, 4, 2, 8, "#8a2a22")
    return v


def fish():
    v = Vox(0.06)
    for y in range(0, 12):
        h = 2 if 2 < y < 9 else 1
        for z in range(-h, h + 1):
            v.box(0, y, z + 2, 1, y, z + 2, "#5f7a4a" if z > 0 else ("#e88a8a" if z == 0 else "#d8d0c0"))
    v.box(0, 12, 0, 1, 13, 4, "#4a6a3a")
    v.set(0, 1, 3, "#111111"); v.set(1, 1, 3, "#111111")
    return v


def rifle():
    v = Vox(0.05)
    v.box(0, 0, 0, 1, 7, 2, "#7a4a2a")        # stock (rear = +y)
    v.box(0, -6, 2, 1, 0, 3, "#7a4a2a")
    v.box(0, -18, 3, 1, -6, 3, "#2a2a2a")      # barrel
    v.box(0, -8, 4, 1, -2, 5, "#1a1a1a")       # scope
    v.box(0, -9, 5, 1, -9, 5, "#3b5566")
    v.box(0, -3, 1, 1, -3, 1, "#2a2a2a")       # trigger guard
    return v


def rod():
    v = Vox(0.05)
    v.box(0, 0, 0, 0, 4, 0, "#3a2a1a")          # handle
    v.box(0, 1, 1, 0, 2, 2, "#999999")          # reel
    v.box(0, -36, 0, 0, -1, 0, "#c8b27a")
    return v


def sign():
    v = Vox(0.25)
    v.box(0, 0, 0, 0, 0, 6, "#6a4729")
    v.box(-3, -1, 5, 3, -1, 7, "#9a7a50")
    v.box(-2, -2, 6, 2, -2, 6, "#efe6cc")
    return v


def lantern_flame():
    v = Vox(0.15)
    v.box(-1, -1, 0, 1, 1, 0, "#ff9a2a")
    v.box(0, 0, 1, 0, 0, 2, "#ffd34d")
    return v


# ---------------------------------------------------------------- Utah red-rock & desert set
RED = ["#b4532a", "#c0602f", "#a84a26"]
ORANGE = ["#cc7038", "#d27a40"]
CREAM = ["#e2c08e", "#d8b47e"]


def band(z, step=2):
    k = (z // step) % 4
    return random.choice(CREAM if k == 3 else ORANGE if k in (1,) else RED)


def arch():
    v = Vox(0.5)
    for x in range(-14, 15):
        for z in range(0, 19):
            outer = (x / 14) ** 2 + (z / 18) ** 2 <= 1
            inner = (x / 9.5) ** 2 + (z / 13) ** 2 <= 1
            if outer and not (inner and z >= 0 and abs(x) < 10):
                for y in range(0, 4 if z > 12 else 5):
                    v.set(x, y - (0 if z > 12 else 1), z, band(z))
    for x in (-15, -14, 13, 14, 15):         # rubble at the feet
        for y in range(-2, 5):
            if random.random() < 0.6:
                v.set(x, y, 0, random.choice(RED))
    return v


def hoodoo(tall):
    v = Vox(0.5)
    top = 12 if tall else 8
    for z in range(0, top):
        r = 1.6 + 0.6 * math.sin(z * 1.3) + (1.2 if z < 2 else 0)
        ri = int(math.ceil(r))
        for x in range(-ri, ri + 1):
            for y in range(-ri, ri + 1):
                if x * x + y * y <= r * r:
                    v.set(x, y, z, band(z))
    v.blob(0, 0, top + 0.5, 2.4, 2.4, 1.0, ["#6e5a48", "#7a6450"], 0.2)   # caprock
    return v


def juniper():
    v = Vox(0.4)
    v.box(0, 0, 0, 0, 0, 2, "#6b4a32"); v.set(1, 0, 2, "#6b4a32"); v.set(1, 0, 3, "#6b4a32")
    v.blob(0.5, 0, 4.5, 2.6, 2.4, 2.6, ["#4a6a50", "#40604a", "#56745a"], 0.35)
    for _ in range(5):
        x, y, z = random.randint(-2, 2), random.randint(-2, 2), random.randint(4, 6)
        if (x, y, z) in v.v:
            v.set(x, y, z, "#7a90b8")      # blue berries
    return v


def sage():
    v = Vox(0.3)
    v.blob(0, 0, 1.0, 2.2, 1.9, 1.3, ["#8a9a78", "#7e8e6e", "#9aa888"], 0.35)
    for k in list(v.v):
        if k[2] < 0:
            del v.v[k]
    return v


def cactus():
    v = Vox(0.12)
    pad = ["#5f8a4a", "#6b9a52"]
    for (cx, cz, r) in ((0, 2, 2.2), (2, 5, 1.8), (-2, 5, 1.7), (0, 8, 1.5)):
        for x in range(-3, 4):
            for z in range(0, 3 * 4):
                if ((x - (cx - 0)) / (r * 0.9)) ** 2 + ((z - cz) / r) ** 2 <= 1:
                    v.set(x, 0, z, random.choice(pad))
    v.set(0, 0, 10, "#e86a9a"); v.set(2, 0, 7, "#f2d24a"); v.set(-2, 0, 7, "#e86a9a")
    return v


def redrock(seed):
    random.seed(seed)
    v = Vox(0.5)
    v.blob(0, 0, 1.2, 2.6, 2.0, 1.8, RED + ORANGE, 0.4)
    for k in list(v.v):
        if k[2] < 0:
            del v.v[k]
    return v


def bighorn(ram):
    v = Vox(0.12)
    coat, leg, rump, horn = "#a08868", "#7a6850", "#efe6d4", "#6a5a44"
    for x in (1, 4):
        for y in (3, 9):
            v.box(x, y, 1, x, y, 5, leg); v.set(x, y, 0, "#2a2018")
    v.box(1, 2, 6, 4, 10, 9, coat)
    v.box(1, 10, 6, 4, 11, 9, rump)
    v.box(1, 2, 6, 4, 9, 6, "#c8b898")
    v.box(2, 0, 8, 3, 2, 11, coat)
    v.box(2, -3, 10, 3, 1, 12, coat)
    v.box(2, -4, 10, 3, -4, 11, "#d8ccb4")
    v.set(2, -1, 12, "#111111"); v.set(3, -1, 12, "#111111")
    if ram:   # curled horns
        for x, s in ((1, -1), (4, 1)):
            for (y, z) in ((0, 13), (1, 13), (2, 13), (3, 12), (3, 11), (2, 10), (1, 10), (0, 11)):
                v.set(x + (s if y >= 2 else 0), y, z, horn)
    else:
        v.set(1, 0, 13, horn); v.set(4, 0, 13, horn)
    return v


MODELS = {
    "hiker": hiker(), "deer": deer(False), "elk": deer(True),
    "pine": pine(False), "pine_tall": pine(True), "aspen": aspen(False), "aspen_gold": aspen(True),
    "bush": bush(), "rock_a": rock(1), "rock_b": rock(2), "tent": tent(), "campfire": campfire(),
    "cabin": cabin(), "tower": tower(), "mine": mine(), "dock": dock(), "jerrycan": jerrycan(),
    "fish": fish(), "rifle": rifle(), "rod": rod(), "sign": sign(),
    "arch": arch(), "hoodoo": hoodoo(False), "hoodoo_tall": hoodoo(True), "juniper": juniper(),
    "sage": sage(), "cactus": cactus(), "redrock_a": redrock(11), "redrock_b": redrock(12),
    "bighorn": bighorn(True), "bighorn_ewe": bighorn(False),
}



def glb_to_gltf_json(glb_path, out_path, extras=None):
    """Repack the GLB as glTF JSON with an embedded base64 buffer (served as .json)."""
    import json, struct, base64
    b = open(glb_path, "rb").read()
    jl = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + jl])
    bl = struct.unpack("<I", b[20 + jl:24 + jl])[0]
    binc = b[28 + jl:28 + jl + bl]
    j["buffers"][0]["uri"] = "data:application/octet-stream;base64," + base64.b64encode(binc).decode()
    if extras:
        j["extras"] = extras
    open(out_path, "w").write(json.dumps(j, separators=(",", ":")))
    print("wrote", out_path, os.path.getsize(out_path), "bytes")





# ---------------------------------------------------------------- vehicles (rigs)
# Each chassis is drawn without wheels. Voxels coloured PAINT are exported as
# <name>_paint (tinted by the player's paint choice), the rest as <name>_trim.
# Wheel centres and part mounts are given in voxel corner coordinates and
# exported (in three.js model space) as glTF extras so the game can place the
# separate wheel and part meshes.
DARK, GLASS = "#2b2b2b", "#3b5566"


def ridgeback():
    v = Vox(0.2)
    v.box(1, 1, 3, 8, 21, 5, PAINT); v.box(1, 1, 6, 8, 6, 6, PAINT); v.box(1, 7, 6, 8, 12, 9, PAINT)
    v.box(2, 7, 7, 7, 7, 8, GLASS)
    for x in (1, 8):
        v.box(x, 8, 7, x, 11, 8, GLASS); v.box(x, 13, 6, x, 20, 8, "#4e5248")
    v.box(2, 13, 6, 7, 21, 8, "#4e5248")
    v.box(0, 0, 2, 9, 0, 3, DARK); v.box(0, 22, 2, 9, 22, 3, DARK)
    v.box(2, 1, 4, 7, 1, 5, "#3a3a3a")
    for x in (1, 8):
        v.set(x, 1, 5, "#ffe9a0"); v.set(x, 21, 5, "#c0302a")
    for y in range(7, 21):
        v.set(1, y, 10, DARK); v.set(8, y, 10, DARK)
    v.box(1, 7, 10, 8, 7, 10, DARK)
    for wy in (4, 18):
        for x in (0, 9):
            v.box(x, wy - 3, 5, x, wy + 3, 5, DARK)   # fender flares
    meta = {"name": "ridgeback", "wheels": [(-0.2, 4.5, 2.5), (10.2, 4.5, 2.5), (-0.2, 18.5, 2.5), (10.2, 18.5, 2.5)],
            "mounts": {"front": (5, -0.2, 2), "snorkel": (9.6, 6, 6), "lightbar": (5, 7.5, 11), "tent": (5, 16.5, 11), "rear": (5, 23, 3),
                       "side": (1, 11.5, 2.4), "bed": (5, 17, 6), "ditch": (1.6, 6.8, 7), "roof": (5, 9.5, 10)}, "width": 1.6}
    return v, meta


def juniper_suv():
    v = Vox(0.2)
    v.box(1, 1, 3, 7, 15, 5, PAINT); v.box(1, 1, 6, 7, 4, 6, PAINT); v.box(1, 5, 6, 7, 14, 10, PAINT)
    v.box(2, 5, 7, 6, 5, 9, GLASS); v.box(2, 14, 8, 6, 14, 9, GLASS)
    for x in (1, 7):
        v.box(x, 6, 8, x, 8, 9, GLASS); v.box(x, 10, 8, x, 13, 9, GLASS)
    v.box(0, 0, 2, 8, 0, 3, DARK); v.box(0, 16, 2, 8, 16, 3, DARK)
    v.box(2, 1, 4, 6, 1, 5, "#3a3a3a"); v.set(1, 1, 5, "#ffe9a0"); v.set(7, 1, 5, "#ffe9a0")
    v.set(1, 15, 5, "#c0302a"); v.set(7, 15, 5, "#c0302a")
    for y in range(6, 14):
        v.set(1, y, 11, DARK); v.set(7, y, 11, DARK)
    for x in range(2, 7):
        for z in range(3, 9):
            if (x - 4) ** 2 + (z - 5.5) ** 2 <= 6:
                v.set(x, 17, z, "#1e1e1e")
    for wy in (3, 13):
        for x in (0, 8):
            v.box(x, wy - 2, 5, x, wy + 3, 5, DARK)
    meta = {"name": "juniper", "wheels": [(-0.2, 3.5, 2.5), (9.2, 3.5, 2.5), (-0.2, 13.5, 2.5), (9.2, 13.5, 2.5)],
            "mounts": {"front": (4.5, -0.2, 2), "snorkel": (8.6, 4.5, 6), "lightbar": (4.5, 6.5, 12), "tent": (4.5, 10, 12), "rear": (4.5, 18, 3),
                       "side": (1, 8.5, 2.4), "ditch": (1.6, 4.8, 7), "roof": (4.5, 10, 11)}, "width": 1.4}
    return v, meta


def basin_expedition():
    v = Vox(0.2)
    v.box(2, 1, 3, 9, 30, 4, DARK)
    v.box(1, 1, 5, 10, 8, 11, PAINT)
    v.box(2, 1, 8, 9, 1, 10, GLASS)
    for x in (1, 10):
        v.box(x, 2, 8, x, 5, 10, GLASS)
    v.box(3, 1, 5, 8, 1, 6, "#3a3a3a"); v.set(2, 1, 6, "#ffe9a0"); v.set(9, 1, 6, "#ffe9a0")
    v.box(1, 10, 5, 10, 30, 13, "#e6dccb")
    for x in (1, 10):
        v.box(x, 14, 9, x, 18, 10, GLASS); v.box(x, 24, 9, x, 27, 10, GLASS)
    v.box(10, 20, 5, 10, 22, 11, "#b8ae9c")
    v.box(1, 10, 12, 10, 30, 12, PAINT)              # painted stripe
    v.box(4, 16, 14, 7, 19, 14, "#b8ae9c")           # roof hatch
    v.box(0, 0, 3, 11, 0, 4, DARK); v.box(0, 31, 3, 11, 31, 4, DARK)
    v.set(1, 30, 6, "#c0302a"); v.set(10, 30, 6, "#c0302a")
    meta = {"name": "basin", "wheels": [(-0.2, 5.5, 3), (12.2, 5.5, 3), (-0.2, 25.5, 3), (12.2, 25.5, 3)],
            "mounts": {"front": (6, -0.2, 3), "snorkel": (11.6, 6, 7), "lightbar": (6, 3, 12), "tent": (6, 20, 15), "rear": (6, 32, 3.5),
                       "side": (2, 15.5, 2.6), "ditch": (1.6, 1, 11), "roof": (6, 20, 14)}, "width": 2.0}
    return v, meta


def wheel():
    v = Vox(0.1)
    for x in range(0, 3):
        for y in range(-5, 5):
            for z in range(-5, 5):
                cy, cz = y + 0.5, z + 0.5
                d = math.hypot(cy, cz)
                if d > 5.05:
                    continue
                if d > 3.9:   # tread, with lugs every few degrees
                    a = math.atan2(cz, cy)
                    c = "#1a1a1a" if int((a + math.pi) / (math.pi / 8)) % 2 else "#303030"
                elif d < 2.0 and x != 1:
                    c = "#a0a0a0" if d > 0.8 else "#5a5a5a"
                elif d < 2.6 and x != 1:
                    c = "#6a6a6a"
                else:
                    c = "#222222"
                v.set(x, y, z, c)
    return v


def winch_bumper():
    v = Vox(0.2)
    v.box(0, 0, 0, 9, 1, 1, "#262626"); v.box(3, -1, 0, 6, -1, 1, "#7a7a7a"); v.box(4, -2, 0, 5, -2, 0, "#c0302a")
    v.box(0, -1, 1, 0, -1, 2, "#262626"); v.box(9, -1, 1, 9, -1, 2, "#262626")
    return v


def snorkel_part():
    v = Vox(0.2)
    v.box(0, 0, 0, 0, 0, 6, "#1e1e1e"); v.box(0, -1, 6, 0, 0, 7, "#1e1e1e")
    return v


def lightbar_part():
    v = Vox(0.2)
    v.box(0, 0, 0, 7, 0, 0, "#2b2b2b"); v.box(1, -1, 0, 6, -1, 0, "#ffe080")
    return v


def rooftent_part():
    v = Vox(0.2)
    v.box(0, 0, 0, 7, 8, 1, "#3f5a3a"); v.box(0, 0, 2, 7, 8, 2, "#355033"); v.box(8, 2, -3, 8, 2, 1, "#555555")
    return v


# ---------------------------------------------------------------- region areas
def crate():
    v = Vox(0.15)
    v.box(0, 0, 0, 5, 3, 3, "#8a6a44")
    for x in (0, 5):
        v.box(x, 0, 0, x, 3, 3, "#5a4030")
    v.box(5, 3, 4, 5, 3, 9, "#5a4030"); v.box(3, 3, 8, 4, 3, 9, "#ff7a1a")
    return v


def ruin():
    random.seed(31)
    v = Vox(0.5)
    for z in range(0, 5):
        c = "#6a5a48" if z % 2 else "#5a4a3a"
        for x in range(0, 10):
            for y in range(0, 8):
                if (x in (0, 9) or y in (0, 7)) and random.random() < (0.95 - z * 0.17):
                    v.set(x, y, z, c)
    v.box(4, 0, 0, 5, 0, 3, "#2a2018")
    for x in range(0, 6):
        v.set(x, 3, 5 + min(x, 2), "#5a3a2a"); v.set(x, 4, 5 + min(x, 2), "#5a3a2a")
    v.box(8, 6, 0, 8, 6, 6, "#888888"); v.box(8, 6, 7, 8, 6, 7, "#777777")
    return v


def glyph_wall():
    random.seed(41)
    v = Vox(0.5)
    for x in range(0, 16):
        top = 7 + int(2 * math.sin(x * 0.6)) + random.randint(0, 1)
        for y in range(0, 3):
            for z in range(0, top):
                v.set(x, y, z, random.choice(RED) if y else "#4a2e22")
    art = ["..L.......L..L.L",
           ".LLL..LL..LLLLL.",
           "..L..L..L...L...",
           ".L.L.L.LL..L.L..",
           "......LL........"]
    for r, row in enumerate(art):
        for x, ch in enumerate(row):
            if ch == "L":
                v.set(x, 0, 6 - r, "#e8d0a0")
    return v


def cairn():
    v = Vox(0.25)
    for z, r in enumerate((3, 3, 2, 2, 1, 1, 0)):
        v.box(-r, -r, z, r, r, z, random.choice(["#8a8c8c", "#7d7f80", "#9a9c9c"]))
    return v


def shed():
    v = Vox(0.5)
    for x in range(0, 12):
        v.box(x, 0, 0, x, 9, 6, "#8a9096" if x % 2 else "#7a8086")
    v.box(3, 0, 0, 8, 0, 4, "#4a5058")
    for x in range(3, 9):
        v.set(x, 0, 2, "#3a4048")
    v.box(-1, -1, 7, 12, 10, 7, "#a83a2a")
    v.box(4, -1, 5, 7, -1, 6, "#efe6cc")
    return v


def picnic():
    v = Vox(0.2)
    v.box(0, 1, 3, 9, 3, 3, "#9a7a50"); v.box(0, 0, 1, 9, 0, 1, "#8a6a44"); v.box(0, 4, 1, 9, 4, 1, "#8a6a44")
    for x in (1, 8):
        v.box(x, 2, 0, x, 2, 2, "#6a4a2a")
    return v


AREA_MODELS = {"crate": crate(), "ruin": ruin(), "glyph": glyph_wall(), "cairn": cairn(), "shed": shed(), "picnic": picnic()}


# ---------------------------------------------------------------- bolt-on parts
# Parts are split like the chassis: PAINT voxels become <name>_a (tinted in-game
# with the accent/armour colour, or the body colour for body-kit panels) and the
# rest <name>_t. Designed for a 1.6 m wide body; the game scales x per chassis.
# Each part's origin is chosen so the mount point is where it bolts on.
STEEL, RED, AMBER, LAMP = "#7a7a7a", "#c0302a", "#ffb040", "#fff2b0"


def build_part(name, vox, origin=None):
    org = origin or vox_origin(vox)
    if any(c == PAINT for c in vox.v.values()):
        build(name + "_a", vox, origin=org, keep=lambda c: c == PAINT, jitter=0.03)
    if any(c != PAINT for c in vox.v.values()):
        build(name + "_t", vox, origin=org, keep=lambda c: c != PAINT, jitter=0.03)


def front_origin(v):   # mount = rear-bottom-centre: the part sticks out forward
    xs = [k[0] for k in v.v]; ys = [k[1] for k in v.v]; zs = [k[2] for k in v.v]
    return ((min(xs) + max(xs) + 1) / 2, max(ys) + 1, min(zs))


def rear_origin(v):    # mount = front-bottom-centre: the part sticks out rearward
    xs = [k[0] for k in v.v]; ys = [k[1] for k in v.v]; zs = [k[2] for k in v.v]
    return ((min(xs) + max(xs) + 1) / 2, min(ys), min(zs))


def bumper_base(v, w=18):
    v.box(0, 0, 0, w - 1, 2, 3, PAINT)
    v.box(0, 3, 0, 1, 4, 3, PAINT); v.box(w - 2, 3, 0, w - 1, 4, 3, PAINT)   # wrap-around ends
    for x in (3, w - 4):
        v.box(x, -1, 1, x, -1, 2, RED)                                       # shackles
    v.box(1, 0, 4, w - 2, 2, 4, PAINT)


def bumper_steel():
    v = Vox(0.1); bumper_base(v); return v


def bullbar():
    v = Vox(0.1); bumper_base(v)
    for x in (4, 13):
        v.box(x, 1, 5, x, 1, 12, PAINT)
    v.box(4, 1, 12, 13, 1, 12, PAINT); v.box(4, 1, 8, 13, 1, 8, PAINT)
    for x in (0, 17):
        v.box(x, 1, 5, x, 1, 8, PAINT); v.set(x, 1, 9, AMBER)
    return v


def stinger():
    v = Vox(0.1); bumper_base(v)
    for i in range(8):
        v.box(8, -i // 2, 5 + i, 9, -i // 2, 5 + i, PAINT)
    v.box(6, -4, 12, 11, -4, 12, PAINT)
    return v


def winch(kind):
    v = Vox(0.1)
    body = {"steel": "#3a3a3a", "syn": "#2a2a2a", "hyd": "#2a3a5a"}[kind]
    rope = {"steel": "#b0b0b0", "syn": "#e05a20", "hyd": "#d8d8d8"}[kind]
    w = 8 if kind != "hyd" else 10
    v.box(0, 0, 0, w - 1, 2, 2, body); v.box(2, 0, 0, w - 3, 2, 2, rope)
    v.box(0, 0, 0, 0, 2, 2, body); v.box(w - 1, 0, 0, w - 1, 2, 2, body)
    v.box(w // 2 - 1, -1, 1, w // 2, -1, 1, "#8a8a8a"); v.set(w // 2, -2, 1, RED)
    if kind == "hyd":
        v.box(w, 0, 0, w + 1, 2, 2, "#3a5a8a")
    return v


def rear_bumper():
    v = Vox(0.1)
    v.box(0, 0, 0, 17, 2, 3, PAINT); v.box(0, -2, 0, 1, -1, 3, PAINT); v.box(16, -2, 0, 17, -1, 3, PAINT)
    v.box(8, 3, 0, 9, 4, 1, "#2a2a2a"); v.set(8, 5, 1, STEEL)
    for x in (2, 15):
        v.box(x, 3, 2, x, 3, 2, RED)
    return v


def tire_carrier():
    v = rear_bumper()
    v.box(1, 3, 4, 2, 3, 12, PAINT); v.box(1, 3, 12, 12, 3, 12, PAINT)   # swing arm
    for x in range(0, 11):
        for z in range(0, 11):
            d = math.hypot(x - 5, z - 5)
            if d <= 5.2:
                v.set(x + 4, 5, z + 3, "#1e1e1e" if d > 3 else ("#6a6a6a" if d > 1.4 else "#9a9a9a"))
                if d <= 4.6:
                    v.set(x + 4, 4, z + 3, "#262626")
    v.box(14, 4, 4, 17, 6, 10, "#b8322a"); v.box(15, 4, 11, 16, 5, 11, "#888888")   # jerry can
    return v


def slider():
    v = Vox(0.1)
    v.box(0, 0, 0, 1, 9, 1, PAINT)
    v.box(0, 0, 2, 0, 0, 2, PAINT); v.box(0, 9, 2, 0, 9, 2, PAINT)
    return v


def skid():
    v = Vox(0.1)
    v.box(0, 0, 0, 13, 11, 0, PAINT)
    for y in range(1, 11, 3):
        v.box(3, y, 0, 10, y, 0, "#3a3a3a")
    v.box(0, 0, 1, 13, 0, 1, PAINT)
    return v


def flare(wide):
    # arch over a 1.0 m wheel: centred on the wheel axis (x thickness, y length, z up)
    v = Vox(0.1)
    th = 5 if wide else 3
    r0, r1 = (5.8, 7.6) if wide else (5.6, 6.6)
    for y in range(-9, 9):
        for z in range(-2, 9):
            d = math.hypot(y + 0.5, z + 0.5)
            if r0 <= d <= r1 and z >= -1:
                for x in range(th):
                    v.set(x, y, z, PAINT if wide or x < th - 1 else "#1c1c1c")
    if wide:
        for y in range(-9, 9):
            for x in range(th):
                if math.hypot(y + 0.5, 7.5) > 7.6:
                    v.set(x, y, 7, PAINT)
    return v


def side_box():
    v = Vox(0.1)
    v.box(0, 0, 0, 3, 11, 4, PAINT); v.box(0, 2, 3, 0, 3, 3, "#c8c8c8"); v.box(0, 8, 3, 0, 9, 3, "#c8c8c8")
    return v


def roof_rack(basket):
    v = Vox(0.1)
    for x in (0, 15):
        v.box(x, 0, 0, x, 17, 0, PAINT)
    for y in (0, 5, 11, 17):
        v.box(0, y, 0, 15, y, 0, PAINT)
    for x in (0, 15):
        v.box(x, 0, 1, x, 0, 1, PAINT); v.box(x, 17, 1, x, 17, 1, PAINT)
    if basket:
        for x in (0, 15):
            v.box(x, 0, 1, x, 17, 3, PAINT)
            for y in range(1, 17):
                if y % 4:
                    v.v.pop((x, y, 1), None); v.v.pop((x, y, 2), None)
        for y in (0, 17):
            v.box(0, y, 3, 15, y, 3, PAINT)
        v.box(2, 2, 1, 6, 4, 6, "#b8322a"); v.box(2, 5, 1, 6, 7, 6, "#b8322a")
        v.box(3, 2, 7, 4, 3, 7, "#888888"); v.box(3, 5, 7, 4, 6, 7, "#888888")
        v.box(8, 3, 1, 13, 9, 4, "#4f5a3a"); v.box(9, 11, 1, 13, 15, 3, "#2d4a6a")
    return v


def tboard():
    v = Vox(0.1)
    v.box(0, 0, 0, 2, 10, 0, "#ff6a10")
    for y in range(1, 10, 2):
        v.set(1, y, 1, "#c4520a")
    return v


def ditch_light():
    v = Vox(0.1)
    v.box(0, 0, 0, 1, 1, 1, "#222222"); v.box(0, -1, 0, 1, -1, 1, LAMP); v.box(0, 1, -2, 0, 1, -1, "#222222")
    return v


def bed_cage():
    v = Vox(0.1)
    for y in (0, 8):
        for x in (0, 15):
            v.box(x, y, 0, x, y, 9, PAINT)
        v.box(0, y, 9, 15, y, 9, PAINT)
    v.box(0, 0, 9, 0, 8, 9, PAINT); v.box(15, 0, 9, 15, 8, 9, PAINT)
    for x in range(0, 11):
        for y in range(0, 11):
            d = math.hypot(x - 5, y - 5)
            if d <= 5.2:
                v.set(x + 3, y - 1, 1, "#1e1e1e" if d > 3 else "#7a7a7a")
                v.set(x + 3, y - 1, 2, "#1e1e1e" if d > 3 else "#9a9a9a")
    return v


def wheel_variant(bead):
    """Tyre plus a separately tintable rim (PAINT). Beadlocks get a bolted outer ring."""
    v = Vox(0.1)
    for x in range(0, 3):
        for y in range(-5, 5):
            for z in range(-5, 5):
                cy, cz = y + 0.5, z + 0.5
                d = math.hypot(cy, cz)
                if d > 5.05:
                    continue
                if d > 3.9:
                    a = math.atan2(cz, cy)
                    c = "#1a1a1a" if int((a + math.pi) / (math.pi / 8)) % 2 else "#303030"
                elif d < 0.9 and x != 1:
                    c = "#3a3a3a"
                elif d < 3.0 and x != 1:
                    c = PAINT
                elif bead and d < 3.9 and x != 1:
                    a = math.atan2(cz, cy)
                    c = "#c8c8c8" if int((a + math.pi) / (math.pi / 6)) % 2 else PAINT
                else:
                    c = "#222222"
                v.set(x, y, z, c)
    return v


def build_parts():
    build_part("bumper_steel", bumper_steel(), front_origin(bumper_steel()))
    build_part("bullbar", bullbar(), front_origin(bullbar()))
    build_part("stinger", stinger(), front_origin(stinger()))
    for k in ("steel", "syn", "hyd"):
        w = winch(k); build_part("winch_" + k, w, front_origin(w))
    build_part("rear_bumper", rear_bumper(), rear_origin(rear_bumper()))
    build_part("tire_carrier", tire_carrier(), rear_origin(tire_carrier()))
    build_part("slider", slider())
    build_part("skid", skid())
    for wide in (False, True):
        f = flare(wide); build_part("flare_wide" if wide else "flare", f, (0 if not wide else 0, 0, 0))
    build_part("side_box", side_box())
    build_part("roof_rack", roof_rack(False)); build_part("roof_basket", roof_rack(True))
    build_part("tboard", tboard()); build_part("ditch_light", ditch_light()); build_part("bed_cage", bed_cage())
    for bead in (False, True):
        build_part("wheel_bead" if bead else "wheel_std", wheel_variant(bead), vox_origin(wheel_variant(bead), center=True))


# ---------------------------------------------------------------- the modular explorer
# Voxel frame (unit 6 cm): torso x 0..7, y 0..3 (front is y 0), z 12..21; legs below,
# head z 22..29 on top. Every piece is built around its own joint so the game can swing
# arms and legs, turn the head and swap clothing. Colours are tint channels (see TINT).
CU = 0.06
CHAR_ORIGIN = (4, 2, 0)
PIVOTS = {"hipL": (2.5, 2, 12), "hipR": (5.5, 2, 12), "shoulderL": (-1.5, 2, 22), "shoulderR": (9.5, 2, 22), "neck": (4, 2, 22)}
DARKSOLE, BUCKLE, MOUTH = "#2a2420", "#c8a040", "#8a4a3a"


def cv():
    return Vox(CU)


def char_build(name, vox, pivot):
    """Split by tint channel; every piece shares its joint as origin."""
    groups = {}
    for k, c in vox.v.items():
        ch = c[0] if c in TINT else "t"
        groups.setdefault(ch, True)
    for ch in groups:
        if ch == "t":
            build(name + "_t", vox, origin=pivot, keep=lambda c: c not in TINT, jitter=0.03)
        else:
            build(name + "_" + ch, vox, origin=pivot, keep=lambda c, ch=ch: c in TINT and c[0] == ch, jitter=0.02)


def leg_pants(style):
    v = cv()   # local leg: x 0..2, y 0..3, z 0..11 (pivot at top centre)
    rnd = random.Random(5)
    for x in range(3):
        for y in range(4):
            for z in range(3, 12):
                c = "P"
                if style == "jeans" and z == 3:
                    c = "P2"
                if style == "jeans" and y == 0 and z in (8, 9) and x == 1:
                    c = "P2"   # knee fade
                if style == "cargo" and x in (0, 2) and 5 <= z <= 7 and 1 <= y <= 2:
                    c = "Q"
                if style == "camo":
                    c = rnd.choice(["P", "P", "Q", "P2", "Q2"])
                if style == "shorts" and z < 8:
                    c = "S"
                if style == "bibs" and z == 3:
                    c = "Q"
                v.set(x, y, z, c)
    return v


def boot(style):
    v = cv()
    if style == "hiking":
        v.box(0, -1, 0, 2, 3, 0, DARKSOLE); v.box(0, -1, 1, 2, 3, 2, "P"); v.box(0, 0, 3, 2, 3, 3, "P2")
        v.set(1, -1, 2, "Q"); v.set(1, -1, 1, "Q2")
    elif style == "cowboy":
        v.box(0, -1, 0, 2, 3, 0, "#3a2414"); v.box(0, -1, 1, 2, 3, 2, "P"); v.set(1, 3, 0, "#3a2414")
        for z in range(3, 7):
            for x in range(-1, 4):
                for y in range(-1, 5):
                    if x in (-1, 3) or y in (-1, 4):
                        v.set(x, y, z, "Q" if z == 6 else "P")
    elif style == "muck":
        v.box(0, -1, 0, 2, 3, 0, DARKSOLE); v.box(0, -1, 1, 2, 3, 2, "P")
        for z in range(3, 8):
            for x in range(-1, 4):
                for y in range(-1, 5):
                    if x in (-1, 3) or y in (-1, 4):
                        v.set(x, y, z, "Q" if z == 7 else "P")
    else:   # trail runners
        v.box(0, -1, 0, 2, 3, 0, "#efefef"); v.box(0, -1, 1, 2, 3, 1, "P"); v.box(0, 0, 2, 2, 3, 2, "P")
        v.set(0, 1, 1, "Q"); v.set(2, 1, 1, "Q"); v.set(1, -1, 1, "Q")
    return v


TOPS = ("tee", "flannel", "puffer", "hoodie", "camo", "vest", "parka")


def torso(style):
    v = cv()
    rnd = random.Random(9)
    out = style in ("puffer", "parka")
    for x in range(8):
        for y in range(4):
            for z in range(12, 22):
                c = "P"
                if style == "flannel":
                    c = "Q" if (x // 2 + z // 2) % 2 else ("P2" if z % 2 else "P")
                if style == "camo":
                    c = rnd.choice(["P", "P", "Q", "P2", "Q2"])
                if style == "vest":
                    c = "Q"
                v.set(x, y, z, c)
    v.box(0, 0, 12, 7, 3, 12, "#3a2a1c"); v.set(3, 0, 12, BUCKLE); v.set(4, 0, 12, BUCKLE)   # belt
    if style == "tee":
        v.set(3, 0, 21, "S"); v.set(4, 0, 21, "S"); v.set(3, 0, 20, "S2"); v.set(4, 0, 20, "S2")
    if style == "flannel":
        for z in (14, 16, 18): v.set(4, 0, z, "#e8e0d0")
        v.box(2, -1, 21, 5, -1, 21, "Q")
    if style in ("puffer", "parka"):
        for x in range(-1, 9):
            for y in range(-1, 5):
                for z in range(13, 22):
                    if x in (-1, 8) or y in (-1, 4):
                        v.set(x, y, z, "P2" if z % 3 == 0 else "P")
        for z in range(13, 22): v.set(4, -1, z, "Q")
        v.box(1, -1, 22, 6, -1, 22, "P"); v.box(-1, 0, 22, -1, 4, 22, "P"); v.box(8, 0, 22, 8, 4, 22, "P"); v.box(0, 4, 22, 7, 4, 22, "P")
        if style == "parka":   # longer, with a fur-ruffed hood down the back
            for x in range(-1, 9):
                for y in range(-1, 5):
                    if x in (-1, 8) or y in (-1, 4):
                        v.set(x, y, 12, "P"); v.set(x, y, 11, "P")
            v.box(1, 5, 18, 6, 5, 23, "P"); v.box(1, 5, 23, 6, 5, 23, "#e8dcc0"); v.box(0, 5, 22, 0, 5, 23, "#e8dcc0"); v.box(7, 5, 22, 7, 5, 23, "#e8dcc0")
            v.box(1, -2, 14, 2, -2, 15, "P2"); v.box(5, -2, 14, 6, -2, 15, "P2")
    if style == "hoodie":
        v.box(2, -1, 13, 5, -1, 15, "Q")
        v.box(1, 4, 18, 6, 4, 21, "P2"); v.box(2, 4, 22, 5, 4, 22, "P2")
        v.set(3, -1, 19, "Q"); v.set(4, -1, 19, "Q"); v.set(3, -1, 18, "Q"); v.set(4, -1, 17, "Q")
    if style == "camo":
        v.box(2, -1, 21, 5, -1, 21, "P2")
    if style == "vest":
        for x in range(-1, 9):
            for y in range(-1, 5):
                for z in range(13, 22):
                    if (x in (-1, 8) or y in (-1, 4)) and not (y == -1 and x in (3, 4)):
                        v.set(x, y, z, "P")
        v.box(0, -2, 15, 2, -2, 16, "P2"); v.box(5, -2, 15, 7, -2, 16, "P2")
    return v


def arm(style):
    v = cv()   # local: x 0..2, y 0..2, z 0..9, hand at the bottom
    rnd = random.Random(3)
    fat = style in ("puffer", "parka")
    for x in range(3):
        for y in range(3):
            for z in range(10):
                if z <= 1:
                    c = "S"
                elif style == "tee":
                    c = "P" if z >= 7 else "S"
                elif style == "flannel":
                    c = "Q" if z == 2 else ("Q" if (x + z // 2) % 2 else "P")
                elif style == "camo":
                    c = rnd.choice(["P", "Q", "P2"])
                elif style == "vest":
                    c = "Q2" if z == 2 else "Q"
                elif style == "hoodie":
                    c = "Q" if z == 2 else "P"
                else:
                    c = "P2" if z % 3 == 0 else "P"
                v.set(x, y, z, c)
    if fat:
        for z in range(3, 10):
            for x in range(-1, 4):
                for y in range(-1, 4):
                    if x in (-1, 3) or y in (-1, 3):
                        v.set(x, y, z, "P2" if z % 3 == 0 else "P")
        v.box(-1, -1, 2, 3, 3, 2, "Q")
    return v


def head():
    v = cv()
    v.box(0, -2, 22, 7, 5, 29, "S")
    for x in (-1, 8):
        v.box(x, 1, 24, x, 2, 25, "S2")
    for z in (25, 26):
        v.set(1, -2, z, "#f4f4f0"); v.set(2, -2, z, "E"); v.set(5, -2, z, "E"); v.set(6, -2, z, "#f4f4f0")
    v.set(2, -2, 26, "#141414"); v.set(5, -2, 26, "#141414")
    v.box(1, -2, 27, 2, -2, 27, "H"); v.box(5, -2, 27, 6, -2, 27, "H")
    v.box(3, -3, 24, 4, -3, 24, "S2")
    v.box(3, -2, 23, 4, -2, 23, MOUTH)
    v.set(1, -2, 24, "S2"); v.set(6, -2, 24, "S2")
    return v


HAIRS = ("bald", "buzz", "short", "swept", "long", "ponytail", "curly", "bun")


def hair(style):
    v = cv()
    if style == "bald":
        return None
    v.box(0, -2, 30, 7, 5, 30, "H")
    v.box(0, 6, 27, 7, 6, 30, "H")
    if style == "buzz":
        return v
    v.box(1, -1, 31, 6, 4, 31, "H")
    for x in (-1, 8):
        v.box(x, -1, 27, x, 5, 30, "H"); v.v.pop((x, 1, 27), None); v.v.pop((x, 2, 27), None)
    v.box(0, 6, 24, 7, 6, 30, "H")
    v.box(0, -3, 29, 7, -3, 29, "H"); v.box(0, -3, 28, 1, -3, 28, "H"); v.box(6, -3, 28, 7, -3, 28, "H")
    if style == "swept":
        v.box(1, -4, 31, 6, -1, 32, "H"); v.box(2, -4, 33, 5, -2, 33, "H2")
    if style == "long":
        for x in (-1, 8):
            v.box(x, -1, 20, x, 5, 30, "H")
        v.box(0, 6, 18, 7, 6, 30, "H"); v.box(0, 7, 19, 7, 7, 26, "H2")
    if style == "ponytail":
        v.box(3, 7, 20, 4, 8, 28, "H"); v.box(3, 7, 28, 4, 7, 29, "H2")
    if style == "curly":
        rnd = random.Random(4)
        for x in range(-1, 9):
            for y in range(-3, 7):
                for z in range(29, 34):
                    if (x - 3.5) ** 2 / 25 + (y - 1.5) ** 2 / 28 + (z - 29) ** 2 / 14 <= 1 and rnd.random() < 0.85:
                        v.set(x, y, z, rnd.choice(["H", "H", "H2"]))
    if style == "bun":
        v.box(2, 3, 32, 5, 6, 34, "H"); v.box(3, 4, 35, 4, 5, 35, "H2")
    return v


BEARDS = ("none", "stubble", "mustache", "goatee", "full", "mountain")


def beard(style):
    if style == "none":
        return None
    v = cv()
    if style == "stubble":
        rnd = random.Random(2)
        for x in range(0, 8):
            for z in (22, 23):
                if rnd.random() < 0.7 and not (z == 23 and x in (3, 4)):
                    v.set(x, -3, z, "H2")
    if style == "mustache":
        v.box(2, -3, 23, 5, -3, 23, "H"); v.set(1, -3, 22, "H"); v.set(6, -3, 22, "H")
    if style == "goatee":
        v.box(2, -3, 23, 5, -3, 23, "H"); v.box(3, -3, 21, 4, -3, 22, "H")
    if style in ("full", "mountain"):
        v.box(0, -3, 21, 7, -3, 23, "H"); v.v.pop((3, -3, 23), None); v.v.pop((4, -3, 23), None)
        v.box(2, -3, 23, 5, -3, 23, "H2")
        for x in (-1, 8):
            v.box(x, -2, 21, x, 0, 25, "H")
        v.box(0, -2, 21, 7, 1, 21, "H")
    if style == "mountain":
        v.box(1, -3, 17, 6, -2, 20, "H"); v.box(2, -4, 16, 5, -3, 18, "H2")
    return v


HATS = ("none", "cowboy", "cap", "beanie", "bucket", "trapper", "blaze")


def hat(style):
    if style == "none":
        return None
    v = cv()
    if style == "cowboy":
        for x in range(-4, 12):
            for y in range(-6, 10):
                if ((x - 3.5) / 8.2) ** 2 + ((y - 1.5) / 8) ** 2 <= 1:
                    v.set(x, y, 30 + (1 if abs(x - 3.5) > 6 else 0), "P")
        v.box(0, -1, 31, 7, 5, 34, "P"); v.box(0, -1, 31, 7, 5, 31, "Q")
        v.box(3, -1, 34, 4, 5, 34, "P2"); v.v.pop((3, -1, 34), None); v.v.pop((4, -1, 34), None)
    if style in ("cap", "blaze"):
        for x in range(-1, 9):
            for y in range(-2, 7):
                for z in range(30, 33):
                    if ((x - 3.5) / 5) ** 2 + ((y - 2) / 5) ** 2 + ((z - 30) / 3.2) ** 2 <= 1:
                        v.set(x, y, z, "P")
        v.box(0, -6, 30, 7, -3, 30, "Q"); v.set(3, 2, 33, "Q"); v.set(4, 2, 33, "Q")
        if style == "blaze":
            for x in (-2, 9):
                v.box(x, -1, 25, x, 4, 30, "P2")
    if style in ("beanie", "trapper"):
        for x in range(-1, 9):
            for y in range(-3, 7):
                for z in range(28, 35):
                    if ((x - 3.5) / 5) ** 2 + ((y - 1.5) / 5.4) ** 2 + ((z - 28) / 6) ** 2 <= 1:
                        v.set(x, y, z, "P" if z > 29 else "Q")
        if style == "beanie":
            v.box(3, 1, 34, 4, 2, 35, "Q")
        else:
            for x in (-2, 9):
                v.box(x, -1, 23, x, 5, 29, "Q")
            v.box(-1, -4, 29, 8, -4, 29, "Q")
    if style == "bucket":
        for x in range(-3, 11):
            for y in range(-5, 9):
                d = ((x - 3.5) / 7) ** 2 + ((y - 1.5) / 7) ** 2
                if d <= 1:
                    v.set(x, y, 29 if d > 0.55 else 30, "P2" if d > 0.55 else "P")
        v.box(-1, -2, 30, 8, 5, 32, "P"); v.box(-1, -2, 30, 8, 5, 30, "Q")
    return v


GLASSES = ("none", "shades", "aviators", "round")


def glasses(style):
    if style == "none":
        return None
    v = cv()
    if style == "shades":
        v.box(0, -3, 25, 7, -3, 26, "#151515"); v.box(-1, -2, 26, -1, 3, 26, "#151515"); v.box(8, -2, 26, 8, 3, 26, "#151515")
    if style == "aviators":
        for x in (0, 1, 2, 5, 6, 7):
            v.set(x, -3, 25, "#4a3a24"); v.set(x, -3, 26, "#5a4a2a")
        v.box(3, -3, 26, 4, -3, 26, BUCKLE); v.box(-1, -2, 26, -1, 3, 26, BUCKLE); v.box(8, -2, 26, 8, 3, 26, BUCKLE)
    if style == "round":
        for cx in (0, 5):
            for x in range(cx, cx + 3):
                for z in (24, 27):
                    v.set(x, -3, z, "#2a2a2a")
            v.box(cx, -3, 25, cx, -3, 26, "#2a2a2a"); v.box(cx + 2, -3, 25, cx + 2, -3, 26, "#2a2a2a")
        v.box(-1, -2, 26, -1, 3, 26, "#2a2a2a"); v.box(8, -2, 26, 8, 3, 26, "#2a2a2a")
    return v


def bandana():
    v = cv()
    for x in range(-1, 9):
        for y in range(-1, 5):
            if x in (-1, 8) or y in (-1, 4):
                v.set(x, y, 21, "P")
    v.box(2, -2, 20, 5, -2, 20, "P"); v.box(3, -2, 19, 4, -2, 19, "P2")
    return v


PACKS = ("none", "daypack", "frame", "hunting")


def pack(style):
    if style == "none":
        return None
    v = cv()
    if style == "daypack":
        v.box(1, 4, 13, 6, 6, 20, "P"); v.box(2, 7, 14, 5, 7, 16, "Q"); v.box(1, 4, 21, 6, 5, 21, "P2")
        for x in (1, 6):
            v.box(x, -1, 15, x, -1, 21, "Q"); v.box(x, 0, 22, x, 3, 22, "Q")
    if style == "frame":
        v.box(0, 4, 12, 7, 7, 24, "P"); v.box(1, 8, 13, 6, 8, 17, "Q")
        for z in (18, 21): v.box(0, 8, z, 7, 8, z, "P2")
        for x in (-1, 8): v.box(x, 6, 11, x, 6, 26, "#7a7a7a")
        v.box(-2, 5, 25, 9, 7, 27, "Q2"); v.box(-2, 5, 26, 9, 7, 26, "Q")
        for x in (0, 7):
            v.box(x, -1, 14, x, -1, 21, "Q2"); v.box(x, 0, 22, x, 3, 22, "Q2")
    if style == "hunting":
        v.box(0, 4, 12, 7, 6, 22, "P")
        for z in (14, 16, 18, 20): v.box(1, 7, z, 6, 7, z, "P2")
        v.box(-1, 5, 16, -1, 6, 21, "Q"); v.box(8, 5, 16, 8, 6, 21, "Q")
        v.box(2, 4, 23, 5, 6, 23, "P2")
        for x in (0, 7):
            v.box(x, -1, 14, x, -1, 21, "P2"); v.box(x, 0, 22, x, 3, 22, "P2")
    return v


def build_character():
    """Exports every clothing and body piece with its joint as origin; returns the joint map."""
    hipP = (1.5, 2, 12)   # local leg frame: top centre
    armP = (1.5, 1.5, 10)
    for st in ("jeans", "cargo", "camo", "shorts", "bibs"):
        char_build("leg_" + st, leg_pants(st), hipP)
    for st in ("hiking", "cowboy", "muck", "runners"):
        char_build("boot_" + st, boot(st), hipP)
    for st in TOPS:
        char_build("top_" + st, torso(st), CHAR_ORIGIN)
        char_build("arm_" + st, arm(st), armP)
    neck = PIVOTS["neck"]
    char_build("head", head(), neck)
    for group in ((hair, HAIRS, "hair_"), (beard, BEARDS, "beard_"), (hat, HATS, "hat_"), (glasses, GLASSES, "glasses_"), (pack, PACKS, "pack_")):
        fn, names, pre = group
        for st in names:
            vx = fn(st)
            if vx:
                char_build(pre + st, vx, CHAR_ORIGIN if pre == "pack_" else neck)
    char_build("bandana", bandana(), CHAR_ORIGIN)
    piv = {k: [round((p[0] - 4) * CU, 4), round(p[2] * CU, 4), round(-(p[1] - 2) * CU, 4)] for k, p in PIVOTS.items()}
    piv["hand"] = [0, round(-9 * CU, 4), 0]
    piv["unit"] = CU
    return piv


# ---------------------------------------------------------------- the living landscape
GREENS = ["#2f5a34", "#356338", "#2a5230", "#3d6c3e"]
SPRUCE = ["#22463a", "#28503f", "#1e3e33", "#2d5646"]
SNOWC = ["#eef3f6", "#e4ecf1"]


def snowcap(v, chance=0.75, seed=3):
    rnd = random.Random(seed)
    for (x, y, z), c in list(v.v.items()):
        if c in GREENS + SPRUCE and (x, y, z + 1) not in v.v and rnd.random() < chance:
            v.set(x, y, z, rnd.choice(SNOWC))
    return v


def ponderosa(seed, snowy=False):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.3)
    h = 7 + rnd.randint(0, 2)
    for z in range(0, h + 6):
        v.set(0, 0, z, "#6e4628" if z % 3 else "#5a3820"); v.set(1, 0, z, "#7a5030"); v.set(0, 1, z, "#6a4426"); v.set(1, 1, z, "#5e3c22")
    v.set(-1, 0, 0, "#5a3820"); v.set(2, 1, 0, "#5a3820")
    tiers = [(h, 3.2), (h + 3, 3.0), (h + 6, 2.5), (h + 9, 1.9), (h + 11, 1.2)]
    for zc, r in tiers:
        for _ in range(5):
            a = rnd.random() * 6.28
            ox, oy = math.cos(a) * r * 0.6, math.sin(a) * r * 0.6
            v.blob(0.5 + ox, 0.5 + oy, zc + rnd.uniform(-0.5, 0.5), r * 0.75, r * 0.75, 1.3, GREENS, 0.3)
    for (x, y, z), c in list(v.v.items()):
        if c in GREENS and (x, y, z + 1) not in v.v and rnd.random() < 0.35:
            v.set(x, y, z, "#4a7a44")
    return snowcap(v, seed=seed) if snowy else v


def spruce(seed, snowy=False):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.3)
    top = 24 + rnd.randint(0, 5)
    for z in range(0, 4):
        v.set(0, 0, z, "#4a3020")
    for z in range(2, top):
        k = (top - z) / top
        r = 0.6 + k * 4.0 + (0.9 if z % 3 == 0 else 0)
        ri = int(math.ceil(r))
        for x in range(-ri, ri + 1):
            for y in range(-ri, ri + 1):
                d = math.hypot(x, y)
                if d <= r and (d < r - 0.8 or rnd.random() < 0.8):
                    v.set(x, y, z - (1 if d > r - 1 and z % 3 == 0 and d > 2 else 0), rnd.choice(SPRUCE))
    v.set(0, 0, top, "#2d5646"); v.set(0, 0, top + 1, "#2d5646")
    return snowcap(v, 0.85, seed) if snowy else v


def aspen2(seed, gold=False, young=False):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.25)
    h = (9 if young else 14) + rnd.randint(0, 3)
    for z in range(0, h):
        v.set(0, 0, z, "#2a2a28" if rnd.random() < 0.14 else rnd.choice(["#e4e0d4", "#d8d4c8", "#ecE8dc".lower()]))
    cols = ["#e0b23a", "#d49a2a", "#e8c45a", "#c8862a"] if gold else ["#8fb04a", "#7a9e3c", "#9cbc56", "#6a8e34"]
    n = 3 if young else 5
    for i in range(n):
        a = i / n * 6.28 + rnd.random()
        rr = 0 if i == 0 else 1.8
        v.blob(math.cos(a) * rr, math.sin(a) * rr, h - 1 + rnd.uniform(-1, 3) + (3 if i == 0 else 0), 2.6, 2.6, 3.0, cols, 0.35)
    return v


def juniper2(seed):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.25)
    bark = ["#6b4a32", "#5a3e2a", "#7a5a3e"]
    x = y = 0.0
    for z in range(0, 7):
        x += rnd.uniform(-0.6, 0.6); y += rnd.uniform(-0.6, 0.6)
        v.set(round(x), round(y), z, rnd.choice(bark)); v.set(round(x) + 1, round(y), z, rnd.choice(bark))
    fol = ["#4a6a50", "#40604a", "#56745a", "#3a5a44"]
    for _ in range(4):
        v.blob(x + rnd.uniform(-2.5, 2.5), y + rnd.uniform(-2.5, 2.5), 7 + rnd.uniform(-1, 3), 2.4, 2.4, 2.2, fol, 0.4)
    for (k, c) in list(v.v.items()):
        if c in fol and rnd.random() < 0.05:
            v.set(*k, "#7a90b8")
    return v


def pinyon(seed):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.25)
    v.box(0, 0, 0, 1, 1, 3, "#5a4030")
    fol = ["#3f5e3a", "#4a6a40", "#36543a"]
    v.blob(0.5, 0.5, 6, 4.2, 4.0, 3.6, fol, 0.35)
    v.blob(0.5 + rnd.uniform(-1, 1), 0.5, 9, 2.6, 2.6, 2.0, fol, 0.3)
    return v


def snag(seed):
    rnd = random.Random(seed)
    v = Vox(0.3)
    top = 14 + rnd.randint(0, 6)
    for z in range(0, top):
        v.set(0, 0, z, rnd.choice(["#8a8478", "#7a7468", "#9a9488"]))
    for z in range(5, top - 2, 3):
        a = rnd.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
        for k in range(1, rnd.randint(2, 4)):
            v.set(a[0] * k, a[1] * k, z + k // 2, "#7a7468")
    return v


def log():
    rnd = random.Random(8)
    v = Vox(0.25)
    for y in range(0, 16):
        for x in range(0, 3):
            for z in range(0, 3):
                if (x, z) in ((0, 0), (2, 0), (0, 2), (2, 2)):
                    continue
                c = rnd.choice(["#6a4a30", "#5a3e28", "#7a5636"])
                if z == 2 and rnd.random() < 0.4:
                    c = rnd.choice(["#5a7a3a", "#4a6a32"])
                if y in (0, 15):
                    c = "#b08a5a" if (x, z) == (1, 1) else "#9a7448"
                v.set(x, y, z, c)
    v.set(3, 5, 1, "#5a3e28"); v.set(4, 5, 2, "#5a3e28")
    return v


def stump():
    v = Vox(0.2)
    for x in range(-1, 2):
        for y in range(-1, 2):
            for z in range(0, 3):
                v.set(x, y, z, "#6a4a30" if (x, y) != (0, 0) or z < 2 else "#c09a68")
    for x, y in ((-2, 0), (2, 0), (0, 2)):
        v.set(x, y, 0, "#5a3e28")
    v.set(0, 0, 2, "#c09a68"); v.set(1, 0, 2, "#b08a5a")
    return v


def shrub(seed, kind):
    rnd = random.Random(seed); random.seed(seed)
    v = Vox(0.2)
    cols = {"green": ["#4a7a3a", "#3f6c33", "#567f3f", "#5f8a44"], "sage": ["#8a9a78", "#7e8e6e", "#9aa888"],
            "rabbit": ["#8a9a70", "#7e8e66"], "manzanita": ["#4a6a3a", "#567a40"]}[kind]
    v.blob(0, 0, 1.6, 2.6, 2.3, 1.9, cols, 0.35)
    for k in list(v.v):
        if k[2] < 0:
            del v.v[k]
    for (x, y, z), c in list(v.v.items()):
        if (x, y, z + 1) not in v.v:
            if kind == "rabbit" and rnd.random() < 0.6:
                v.set(x, y, z + 1, rnd.choice(["#e8c43a", "#d8b030"]))
            if kind == "green" and rnd.random() < 0.08:
                v.set(x, y, z, "#c0303a")
    if kind == "manzanita":
        v.set(0, 0, 0, "#8a2a1a")
    return v


def fern():
    v = Vox(0.08)
    rnd = random.Random(6)
    for a in range(7):
        ang = a / 7 * 6.28
        for t in range(1, 9):
            x, y = round(math.cos(ang) * t), round(math.sin(ang) * t)
            z = round(t * 0.9 - t * t * 0.07)
            v.set(x, y, z, rnd.choice(["#3f7a3a", "#4a8a40", "#2f6a30"]))
    v.set(0, 0, 0, "#2f5a2a")
    return v


def grass(seed, kind="green"):
    rnd = random.Random(seed)
    v = Vox(0.07)
    cols = {"green": (["#5a8a3a", "#4f7f33", "#66983f"], "#8ab04a"), "dry": (["#a8a050", "#98904a", "#b4aa5a"], "#d0c070"),
            "alpine": (["#4a7a3a", "#3f6c33"], "#7aa048")}[kind]
    for _ in range(9):
        x, y = rnd.randint(-3, 3), rnd.randint(-3, 3)
        h = rnd.randint(3, 7)
        lean = rnd.choice([-1, 0, 1])
        for z in range(h):
            v.set(x + (lean if z > h * 0.6 else 0), y, z, rnd.choice(cols[0]) if z < h - 1 else cols[1])
    return v


def flowers(kind):
    rnd = random.Random(len(kind))
    v = Vox(0.07)
    petal = {"paintbrush": ["#e04a2a", "#f06a3a"], "lupine": ["#7a5ac8", "#9a7ae0"], "aster": ["#f4f0e8", "#e8e0f0"],
             "sunflower": ["#f2c43a", "#e8b030"], "penstemon": ["#d04a8a", "#e06aa0"]}[kind]
    for _ in range(5):
        x, y = rnd.randint(-3, 3), rnd.randint(-3, 3)
        h = rnd.randint(4, 7)
        for z in range(h):
            v.set(x, y, z, "#4f7f33")
        v.set(x, y, h, rnd.choice(petal)); v.set(x, y, h + 1, rnd.choice(petal))
        if kind != "lupine":
            v.set(x + 1, y, h, rnd.choice(petal)); v.set(x - 1, y, h, rnd.choice(petal))
        if kind == "sunflower":
            v.set(x, y, h, "#5a3a1a")
    return v


def mushroom():
    v = Vox(0.05)
    for cx, cy, h in ((0, 0, 4), (4, 2, 3)):
        v.box(cx, cy, 0, cx, cy, h - 1, "#efe8d8")
        for x in range(-2, 3):
            for y in range(-2, 3):
                if x * x + y * y <= 5:
                    v.set(cx + x, cy + y, h, "#c8302a" if (x + y) % 3 else "#f4f0e8")
    return v


def pebbles(seed, red=False):
    rnd = random.Random(seed)
    v = Vox(0.1)
    cols = ["#b4532a", "#a84a26", "#c0602f"] if red else ["#8a8c8c", "#7d7f80", "#9a9c9c", "#6e7072"]
    for _ in range(6):
        x, y = rnd.randint(-4, 4), rnd.randint(-4, 4)
        v.set(x, y, 0, rnd.choice(cols))
        if rnd.random() < 0.5:
            v.set(x + 1, y, 0, rnd.choice(cols))
        if rnd.random() < 0.3:
            v.set(x, y, 1, rnd.choice(cols))
    return v


def boulder(seed, red=False, big=False):
    random.seed(seed)
    rnd = random.Random(seed)
    v = Vox(0.25)
    cols = ["#b4532a", "#a84a26", "#c0602f", "#cc7038"] if red else ["#85878a", "#7b7d80", "#8f9194", "#6e7072"]
    s = 1.8 if big else 1.0
    v.blob(0, 0, 1.4 * s, 3.4 * s, 2.8 * s, 2.4 * s, cols, 0.4)
    if big:
        v.blob(2.5, 1.5, 1.6, 2.4, 2.2, 2.0, cols, 0.4)
    for k in list(v.v):
        if k[2] < 0:
            del v.v[k]
    for (x, y, z), c in list(v.v.items()):
        if (x, y, z + 1) not in v.v and rnd.random() < 0.18 and not red:
            v.set(x, y, z, rnd.choice(["#9aa86a", "#c8c070", "#7a8a5a"]))   # lichen
        if z == 0 and rnd.random() < 0.5:
            v.set(x, y, z, "#5a5c5e" if not red else "#8a3a20")
    return v


NATURE = {
    "pine": ponderosa(1), "pine_b": ponderosa(2), "pine_snow": ponderosa(3, True),
    "pine_tall": spruce(1), "spruce_b": spruce(2), "spruce_snow": spruce(3, True),
    "aspen": aspen2(1), "aspen_b": aspen2(2, young=True), "aspen_gold": aspen2(3, True), "aspen_gold_b": aspen2(4, True, True),
    "juniper": juniper2(1), "juniper_b": juniper2(2), "pinyon": pinyon(1), "snag": snag(1), "log": log(), "stump": stump(),
    "bush": shrub(1, "green"), "sage": shrub(2, "sage"), "rabbitbrush": shrub(3, "rabbit"), "manzanita": shrub(4, "manzanita"),
    "fern": fern(), "grass": grass(1), "grass_dry": grass(2, "dry"), "grass_alpine": grass(3, "alpine"),
    "fl_paintbrush": flowers("paintbrush"), "fl_lupine": flowers("lupine"), "fl_aster": flowers("aster"), "fl_sunflower": flowers("sunflower"), "fl_penstemon": flowers("penstemon"),
    "mushroom": mushroom(), "pebbles": pebbles(1), "pebbles_red": pebbles(2, True),
    "rock_a": boulder(1), "rock_b": boulder(2, big=True), "rock_s": boulder(5), "redrock_a": boulder(11, True), "redrock_b": boulder(12, True, True),
}


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for n, vx in {**MODELS, **AREA_MODELS, **NATURE}.items():
        build(n, vx)
    char = build_character()
    rigs = {}
    for fn in (ridgeback, juniper_suv, basin_expedition):
        vx, meta = fn()
        org = vox_origin(vx)
        build(meta["name"] + "_paint", vx, origin=org, keep=lambda c: c == PAINT)
        build(meta["name"] + "_trim", vx, origin=org, keep=lambda c: c != PAINT)
        rigs[meta["name"]] = {"wheels": [to_three(vx, org, w) for w in meta["wheels"]],
                              "mounts": {k: to_three(vx, org, p) for k, p in meta["mounts"].items()},
                              "width": meta["width"]}
    build("wheel", wheel(), center=True)
    for n, fn in (("winch_bumper", winch_bumper), ("snorkel", snorkel_part), ("lightbar", lightbar_part), ("rooftent", rooftent_part)):
        build(n, fn())
    build_parts()
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_vertex_color="ACTIVE",
                              export_normals=False, export_materials="EXPORT", export_yup=True)
    print("wrote", OUT, os.path.getsize(OUT), "bytes")
    glb_to_gltf_json(OUT, os.path.join(os.path.dirname(OUT), "..", "game", "assets.json"), {"rigs": rigs, "char": char})
    print(json.dumps(rigs))


if __name__ == "__main__":
    import json
    main()
