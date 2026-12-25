"""Builds the game's human from the MakeHuman base mesh (CC0) and exports it as glTF.

Run with Blender's Python (bpy):  /home/user/blender-env/bin/python build_human.py

What it does
  * reads base.obj (hm08) and the CC0 macro targets: gender, muscle/weight, the
    three ethnic blends and the "ideal proportions" target;
  * builds a masculine and a feminine body, plus lean and stocky variants of each;
  * lowers the arms from MakeHuman's A-pose to hanging at the sides (the game's
    rest pose), rotating each vertex about the shoulder by its arm skin weight;
  * maps MakeHuman's 163-bone weights onto the game's 21-bone skeleton;
  * fits the low-poly eyes and keeps the eyelashes and the hair helper (a scalp
    shell that the game shapes into haircuts);
  * paints masks into a colour attribute: R lips, G brows, B scalp;
  * assembles all of it in Blender as one skinned mesh with shape keys
    (Female, LeanM, StockyM, LeanF, StockyF) and exports it.
The game joint positions of every variant go in the file's extras.
"""
import json, os, sys, math
import numpy as np

MH = os.environ.get("MH_DATA", "/home/user/ext/mh/makehuman/data")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT_GLB = os.path.join(HERE, "human.glb")
OUT_JSON = os.path.join(HERE, "..", "game", "human.json")
S = 0.1  # MakeHuman works in decimetres

# ------------------------------------------------------------------ base mesh
V0, VT, F = [], [], []  # F: (group, [(v, vt), ...])
grp = None
for line in open(os.path.join(MH, "3dobjs/base.obj")):
    if line.startswith("v "):
        V0.append([float(x) for x in line.split()[1:4]])
    elif line.startswith("vt "):
        VT.append([float(x) for x in line.split()[1:3]])
    elif line.startswith("g "):
        grp = line.split()[1]
    elif line.startswith("f "):
        F.append((grp, [tuple(int(a) - 1 for a in c.split("/")[:2]) for c in line.split()[1:]]))
V0 = np.array(V0)
VT = np.array(VT)
NV = len(V0)


def target(name):
    d = np.zeros((NV, 3))
    for line in open(os.path.join(MH, "targets/macrodetails", name + ".target")):
        if line[:1].isdigit():
            p = line.split()
            d[int(p[0])] = [float(p[1]), float(p[2]), float(p[3])]
    return d


def universal(g, mus, wt):
    return target(f"universal-{g}-young-{mus}muscle-{wt}weight")


def body(g, lean=0.0, stocky=0.0):
    avg = universal(g, "average", "average")
    v = V0 + avg
    for race in ("caucasian", "african", "asian"):
        v += target(f"{race}-{g}-young") / 3
    v += 0.5 * target(f"proportions/{g}-young-averagemuscle-averageweight-idealproportions")
    if lean:
        v += lean * (universal(g, "average", "min") - avg)
    if stocky:
        v += stocky * 0.6 * (universal(g, "max", "average") - avg) + stocky * 0.6 * (universal(g, "average", "max") - avg)
    return v


# ------------------------------------------------------------------ skeleton & weights
SK = json.load(open(os.path.join(MH, "rigs/default.mhskel")))
MHB = SK["bones"]
W = json.load(open(os.path.join(MH, "rigs/default_weights.mhw")))["weights"]


def mh_joints(v):
    return {k: v[ix].mean(0) for k, ix in SK["joints"].items()}


def head(J, b):
    return J[MHB[b]["head"]]


def tail(J, b):
    return J[MHB[b]["tail"]]


GAME = ["hips", "spine", "chest", "neck", "head", "clavL", "uarmL", "farmL", "handL", "clavR", "uarmR", "farmR", "handR",
        "thighL", "shinL", "footL", "toesL", "thighR", "shinR", "footR", "toesR"]
DIRECT = {"root": "hips", "spine05": "hips", "spine04": "spine", "spine03": "spine", "spine02": "chest", "spine01": "chest",
          "neck01": "neck", "neck02": "neck", "neck03": "neck", "head": "head"}
for s in "LR":
    DIRECT.update({f"pelvis.{s}": "hips", f"breast.{s}": "chest", f"clavicle.{s}": "clav" + s, f"shoulder01.{s}": "uarm" + s,
                   f"upperarm01.{s}": "uarm" + s, f"upperarm02.{s}": "uarm" + s, f"lowerarm01.{s}": "farm" + s, f"lowerarm02.{s}": "farm" + s,
                   f"wrist.{s}": "hand" + s, f"upperleg01.{s}": "thigh" + s, f"upperleg02.{s}": "thigh" + s, f"lowerleg01.{s}": "shin" + s,
                   f"lowerleg02.{s}": "shin" + s, f"foot.{s}": "foot" + s})
    for t in range(1, 6):
        DIRECT[f"toe{t}-1.{s}"] = "toes" + s


def game_bone(b):
    while b not in DIRECT:
        b = MHB[b]["parent"]
    return DIRECT[b]


# MakeHuman's .L is the character's left, at +X; the game uses the same convention
GW = np.zeros((NV, len(GAME)))
for b, lst in W.items():
    gi = GAME.index(game_bone(b))
    for i, w in lst:
        GW[i, gi] += w
GW /= np.maximum(GW.sum(1, keepdims=True), 1e-9)

tot = np.zeros(NV)
for b_, lst in W.items():
    for i, w in lst:
        tot[i] += w


def share(prefixes, s, extra=None):
    r = np.zeros(NV)
    for b_ in MHB:
        if b_.endswith("." + s) and any(b_.startswith(p) for p in prefixes):
            for i, w in W.get(b_, []):
                r[i] += w
    for b_, k in (extra or {}).items():
        for i, w in W.get(f"{b_}.{s}", []):
            r[i] += k * w
    return np.clip(r / np.maximum(tot, 1e-9), 0, 1)


ROTW = {s: share(("upperarm", "lowerarm", "wrist", "metacarpal", "finger"), s, {"shoulder01": 0.55}) for s in "LR"}
FOREW = {s: share(("lowerarm", "wrist", "metacarpal", "finger"), s) for s in "LR"}


def rot_mat(axis, ang):
    axis = axis / np.linalg.norm(axis)
    x, y, z = axis
    c, s_ = math.cos(ang), math.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s_, x * z * C + y * s_], [y * x * C + z * s_, c + y * y * C, y * z * C - x * s_], [z * x * C - y * s_, z * y * C + x * s_, c + z * z * C]])


def align(v, pivot, d, t, w):
    """Rotate vertices about pivot by the share w of the rotation taking direction d to t."""
    d = d / np.linalg.norm(d)
    t = t / np.linalg.norm(t)
    axis = np.cross(d, t)
    sn = np.linalg.norm(axis)
    if sn < 1e-8:
        return v
    ang = math.atan2(sn, np.dot(d, t))
    for i in np.nonzero(w > 1e-4)[0]:
        v[i] = pivot + rot_mat(axis, ang * w[i]) @ (v[i] - pivot)
    return v


def arms_down(v):
    """Lower the arms from the A-pose: upper arm hangs a little out and back, forearm a little forward."""
    v = v.copy()
    for s, sg in (("L", 1), ("R", -1)):
        J = mh_joints(v)
        P, E = head(J, f"upperarm01.{s}"), head(J, f"lowerarm01.{s}")
        v = align(v, P, E - P, np.array([sg * 0.13, -1.0, -0.12]), ROTW[s])
        J = mh_joints(v)
        E, H = head(J, f"lowerarm01.{s}"), head(J, f"wrist.{s}")
        v = align(v, E, H - E, np.array([sg * 0.02, -1.0, 0.22]), FOREW[s])
    return v


def game_joints(v):
    J = mh_joints(v)
    g = {}
    g["hips"] = head(J, "spine05")
    g["spine"] = head(J, "spine03")
    g["chest"] = head(J, "spine01")
    g["neck"] = head(J, "neck01")
    g["head"] = head(J, "head")
    g["headTop"] = tail(J, "head")
    for s in "LR":
        g["clav" + s] = head(J, f"clavicle.{s}")
        g["uarm" + s] = head(J, f"upperarm01.{s}")
        g["farm" + s] = head(J, f"lowerarm01.{s}")
        g["hand" + s] = head(J, f"wrist.{s}")
        g["handEnd" + s] = tail(J, f"finger3-3.{s}")
        g["thigh" + s] = head(J, f"upperleg01.{s}")
        g["shin" + s] = head(J, f"lowerleg01.{s}")
        g["foot" + s] = head(J, f"foot.{s}")
        g["toes" + s] = head(J, f"toe3-1.{s}")
        g["toesEnd" + s] = tail(J, f"toe3-3.{s}")
        g["eye" + s] = v[SK["joints"][MHB[f"eye.{s}"]["head"]]].mean(0)
    return g


# ------------------------------------------------------------------ variants
VARIANTS = {"M": body("male"), "F": body("female"),
            "LeanM": body("male", lean=0.75), "StockyM": body("male", stocky=1.0),
            "LeanF": body("female", lean=0.75), "StockyF": body("female", stocky=1.0)}
for k in VARIANTS:
    VARIANTS[k] = arms_down(VARIANTS[k]) * S * (1.03 if k.endswith("F") else 1.0)
# stand everyone on y = 0 (the sole of the foot)
body_idx = sorted({c[0] for g, f in F if g == "body" for c in f})
for k, v in VARIANTS.items():
    v[:, 1] -= v[body_idx, 1].min()
JOINTS = {k: {n: [round(float(x), 5) for x in p] for n, p in game_joints(v).items()} for k, v in VARIANTS.items()}
print("heights", {k: round(float(v[body_idx, 1].max()), 3) for k, v in VARIANTS.items()})

# ------------------------------------------------------------------ pieces
EYE_REF = []
eye_obj_v, eye_obj_vt, eye_f = 0, [], []
lines = open(os.path.join(MH, "eyes/low-poly/low-poly.mhclo")).read().split("\n")
k = lines.index("verts 0") + 1
while k < len(lines) and lines[k].strip() and lines[k].split()[0].isdigit():
    EYE_REF.append(int(lines[k].split()[0]))
    k += 1
for line in open(os.path.join(MH, "eyes/low-poly/low-poly.obj")):
    if line.startswith("vt "):
        eye_obj_vt.append([float(x) for x in line.split()[1:3]])
    elif line.startswith("f "):
        eye_f.append([tuple(int(a) - 1 for a in c.split("/")[:2]) for c in line.split()[1:]])
assert len(EYE_REF) == 96, len(EYE_REF)

PARTS = {"body": 0, "eyes": 1, "lash": 2, "hair": 3}
faces, uvs, mats, verts_used = [], [], [], {}
# vertex list: base vertices for body, lashes and hair (shared indices); eyes are appended as their own vertices
for g, f in F:
    if g == "body":
        m = 0
    elif g.startswith("helper-") and "eyelashes" in g:
        m = 2
    elif g == "helper-hair":
        m = 3
    else:
        continue
    faces.append([c[0] for c in f])
    uvs.append([VT[c[1]] if c[1] >= 0 else (0, 0) for c in f])
    mats.append(m)
used = sorted({i for f in faces for i in f})
remap = {o: n for n, o in enumerate(used)}
faces = [[remap[i] for i in f] for f in faces]
n_base = len(used)
eye_base = n_base
for f in eye_f:
    faces.append([eye_base + c[0] for c in f])
    uvs.append([eye_obj_vt[c[1]] for c in f])
    mats.append(1)
src = used + EYE_REF  # source base-vertex index of every output vertex
NO = len(src)
print("vertices", NO, "faces", len(faces))

# skin weights: eyes, lashes and hair ride the head bone rigidly
part_of = np.zeros(NO, int)
for f, m in zip(faces, mats):
    for i in f:
        part_of[i] = max(part_of[i], m) if m else part_of[i]
OW = GW[src].copy()
rigid = part_of > 0
OW[rigid] = 0
OW[rigid, GAME.index("head")] = 1

# ------------------------------------------------------------------ masks (on the masculine base)
VM = VARIANTS["M"][src]
JM = {k: np.array(v) for k, v in JOINTS["M"].items()}
mask = np.zeros((NO, 4))
mask[:, 3] = 1


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# lips: an ellipse on the front of the mouth, between the corners
mc = (np.array(head(mh_joints(VARIANTS["M"]), "oris05")) + np.array(head(mh_joints(VARIANTS["M"]), "oris01"))) / 2
cornerL = np.array(tail(mh_joints(VARIANTS["M"]), "oris03.L"))
JJ = mh_joints(VARIANTS["M"])
upper_top = head(JJ, "oris05")[1] + 0.001
lower_bot = (head(JJ, "oris01")[1] + tail(JJ, "oris01")[1]) / 2 - 0.001
mouth_y = (tail(JJ, "oris05")[1] + tail(JJ, "oris01")[1]) / 2
half_w = abs(cornerL[0]) + 0.002
x, y, z = VM[:, 0], VM[:, 1], VM[:, 2]
front = z > mc[2] - 0.022
ey = np.where(y > mouth_y, (y - mouth_y) / max(upper_top - mouth_y, 0.004), (mouth_y - y) / max(mouth_y - lower_bot, 0.004))
ex = np.abs(x) / half_w
r = ex ** 2 + ey ** 2 * (1 + 0.6 * ex ** 2)
mask[:, 0] = np.where(front & (part_of == 0), smoothstep(1.15, 0.75, r), 0)
# brows: an arch above each eye
for s in (1, -1):
    e = JM["eyeL" if s > 0 else "eyeR"]
    dx = (x - e[0]) * s
    cy = e[1] + 0.021 - 0.9 * (dx - 0.004) ** 2 * 20
    inside = smoothstep(0.028, 0.02, np.abs(dx - 0.004)) * smoothstep(0.0048, 0.0028, np.abs(y - cy)) * (z > e[2] - 0.004)
    mask[:, 1] = np.maximum(mask[:, 1], np.where(part_of == 0, inside, 0))
# scalp: body vertices near the hair helper shell
hair_pts = VM[part_of == 3]
body_ix = np.nonzero(part_of == 0)[0]
cand = body_ix[VM[body_ix, 1] > JM["neck"][1]]
for i in cand:
    d = np.min(np.linalg.norm(hair_pts - VM[i], axis=1))
    mask[i, 2] = smoothstep(0.022, 0.008, d)

# ------------------------------------------------------------------ Blender
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def to_bl(p):  # three.js (x, y up, z fwd) -> Blender (x, y back, z up)
    return (p[0], -p[2], p[1])


me = bpy.data.meshes.new("human")
me.from_pydata([to_bl(p) for p in VM], [], faces)
me.update()
for poly, m in zip(me.polygons, mats):
    poly.material_index = m
    poly.use_smooth = True
uvl = me.uv_layers.new(name="UVMap")
li = 0
for poly, fu in zip(me.polygons, uvs):
    for k_, lidx in enumerate(poly.loop_indices):
        uvl.data[lidx].uv = (float(fu[k_][0]), float(fu[k_][1]))
col = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
for i in range(NO):
    col.data[i].color = tuple(float(c) for c in mask[i])
me.color_attributes.active_color = col
for name, rgb in (("skin", (0.8, 0.6, 0.5)), ("eye", (1, 1, 1)), ("lash", (0.05, 0.04, 0.03)), ("hair", (0.2, 0.15, 0.1))):
    mt = bpy.data.materials.new(name)
    mt.diffuse_color = (*rgb, 1)
    me.materials.append(mt)
ob = bpy.data.objects.new("human", me)
bpy.context.scene.collection.objects.link(ob)

# shape keys
ob.shape_key_add(name="Basis")
for key, basis in (("Female", "M"), ("LeanM", "M"), ("StockyM", "M"), ("LeanF", "F"), ("StockyF", "F")):
    sk = ob.shape_key_add(name=key)
    tgt = VARIANTS[key if key != "Female" else "F"][src]
    delta = tgt - VARIANTS[basis][src]
    if basis == "F":  # LeanF / StockyF are applied on top of Female
        pass
    pts = VM + delta
    for i in range(NO):
        sk.data[i].co = to_bl(pts[i])

# armature
arm = bpy.data.armatures.new("rig")
ao = bpy.data.objects.new("rig", arm)
bpy.context.scene.collection.objects.link(ao)
bpy.context.view_layer.objects.active = ao
bpy.ops.object.mode_set(mode="EDIT")
PARENT = {"hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck"}
TAIL = {"hips": "spine", "spine": "chest", "chest": "neck", "neck": "head", "head": "headTop"}
for s in "LR":
    PARENT.update({"clav" + s: "chest", "uarm" + s: "clav" + s, "farm" + s: "uarm" + s, "hand" + s: "farm" + s,
                   "thigh" + s: "hips", "shin" + s: "thigh" + s, "foot" + s: "shin" + s, "toes" + s: "foot" + s})
    TAIL.update({"clav" + s: "uarm" + s, "uarm" + s: "farm" + s, "farm" + s: "hand" + s, "hand" + s: "handEnd" + s,
                 "thigh" + s: "shin" + s, "shin" + s: "foot" + s, "foot" + s: "toes" + s, "toes" + s: "toesEnd" + s})
eb = {}
for n in GAME:
    b = arm.edit_bones.new(n)
    b.head = to_bl(JM[n])
    b.tail = to_bl(JM[TAIL[n]])
    if PARENT[n]:
        b.parent = eb[PARENT[n]]
    eb[n] = b
bpy.ops.object.mode_set(mode="OBJECT")
ob.parent = ao
mod = ob.modifiers.new("rig", "ARMATURE")
mod.object = ao
for gi, n in enumerate(GAME):
    vg = ob.vertex_groups.new(name=n)
    for i in np.nonzero(OW[:, gi] > 0.002)[0]:
        vg.add([int(i)], float(OW[i, gi]), "REPLACE")

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_vertex_color="ACTIVE", export_normals=True,
                          export_materials="EXPORT", export_yup=True, export_skins=True, export_morph=True,
                          export_morph_normal=False, export_animations=False, export_texcoords=True)


def glb_to_gltf_json(glb_path, out_path, extras=None):
    import struct, base64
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


import base64
EYE_TEX = "data:image/jpeg;base64," + base64.b64encode(open(os.path.join(HERE, "eye.jpg"), "rb").read()).decode()
glb_to_gltf_json(OUT_GLB, OUT_JSON, {"eyeTex": EYE_TEX, "joints": JOINTS, "bones": GAME, "morphs": ["Female", "LeanM", "StockyM", "LeanF", "StockyF"],
                                     "credit": "Body from the MakeHuman base mesh and targets (CC0), makehumancommunity.org"})
