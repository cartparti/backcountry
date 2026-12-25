"""Retargets CMU motion capture onto the game's 21-bone skeleton and writes game/anim.json.

Run with any Python that has numpy:  /home/user/blender-env/bin/python build_anim.py

Source: the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu), BVH conversion from
github.com/una-dinosauria/cmu-mocap. Free to use for any purpose, including commercial games.

For every clip:
  * forward kinematics of the BVH skeleton (ZYX Euler channels, Y up, the subject facing +Z);
  * the walking heading is taken out so the clip runs straight down +Z;
  * locomotion clips are cut to one gait cycle that starts at a left heel strike (the game's phase 0) and
    the seam is blended so it loops; idles are cut to the window whose ends match best;
  * each game bone takes its mocap twin's global rotation. Limbs also get a fixed rest alignment (the
    shortest arc from the game's rest direction to the mocap rest direction), so the T-posed capture drives
    the game's arms-down rig; the torso uses the capture's deltas directly;
  * locals are stored as quaternions, plus the hip height and sway and both ankle and toe positions relative
    to their hip joint, scaled by leg length, so the game can plant the feet with IK on any terrain.
"""
import json, os, re, math
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CMU = os.environ.get("CMU_DATA", "/home/user/ext/cmu/data")
OUT = os.path.join(HERE, "..", "game", "anim.json")
HUMAN = os.path.join(HERE, "..", "game", "human.json")

BONES = ["hips", "spine", "chest", "neck", "head", "clavL", "uarmL", "farmL", "handL", "clavR", "uarmR", "farmR", "handR",
         "thighL", "shinL", "footL", "toesL", "thighR", "shinR", "footR", "toesR"]
PARENT = {"hips": None, "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck"}
TAIL = {"hips": "spine", "spine": "chest", "chest": "neck", "neck": "head", "head": "headTop"}
for s in "LR":
    PARENT.update({"clav" + s: "chest", "uarm" + s: "clav" + s, "farm" + s: "uarm" + s, "hand" + s: "farm" + s,
                   "thigh" + s: "hips", "shin" + s: "thigh" + s, "foot" + s: "shin" + s, "toes" + s: "foot" + s})
    TAIL.update({"clav" + s: "uarm" + s, "uarm" + s: "farm" + s, "farm" + s: "hand" + s, "hand" + s: "handEnd" + s,
                 "thigh" + s: "shin" + s, "shin" + s: "foot" + s, "foot" + s: "toes" + s, "toes" + s: "toesEnd" + s})
# game bone -> (mocap joint whose global rotation drives it, mocap joint its direction points at, or None = torso delta)
MAP = {"hips": ("Hips", None), "spine": ("Spine", None), "chest": ("Spine1", None), "neck": ("Neck", None), "head": ("Head", None)}
for s, M in (("L", "Left"), ("R", "Right")):
    MAP.update({"clav" + s: (M + "Shoulder", M + "Arm"), "uarm" + s: (M + "Arm", M + "ForeArm"), "farm" + s: (M + "ForeArm", M + "Hand"),
                "hand" + s: (M + "Hand", M + "HandIndex1"), "thigh" + s: (M + "UpLeg", M + "Leg"), "shin" + s: (M + "Leg", M + "Foot"),
                "foot" + s: (M + "Foot", M + "ToeBase"), "toes" + s: (M + "ToeBase", M + "ToeBase_end")})


# ------------------------------------------------------------------ BVH
def parse_bvh(path):
    txt = open(path).read()
    head, motion = txt.split("MOTION")
    joints, stack, cur = [], [], None
    toks = re.findall(r"[^\s{}]+|[{}]", head)
    i = 0
    while i < len(toks):
        t = toks[i]
        if t in ("ROOT", "JOINT"):
            cur = {"name": toks[i + 1], "parent": stack[-1] if stack else None, "chan": [], "end": False}
            joints.append(cur); i += 2; continue
        if t == "End":
            cur = {"name": joints[stack[-1]]["name"] + "_end", "parent": stack[-1], "chan": [], "end": True}
            joints.append(cur); i += 2; continue
        if t == "{":
            stack.append(len(joints) - 1)
        elif t == "}":
            stack.pop()
        elif t == "OFFSET":
            cur["off"] = np.array([float(x) for x in toks[i + 1:i + 4]]); i += 4; continue
        elif t == "CHANNELS":
            n = int(toks[i + 1]); cur["chan"] = toks[i + 2:i + 2 + n]; i += 2 + n; continue
        i += 1
    lines = motion.strip().split("\n")
    dtf = float(lines[1].split(":")[1])
    data = np.array([[float(x) for x in l.split()] for l in lines[2:] if l.strip()])
    return joints, data, dtf


def rot(axis, a):
    c, s = np.cos(a), np.sin(a)
    o, z = np.ones_like(a), np.zeros_like(a)
    if axis == "X": return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s], -1), np.stack([z, s, c], -1)], -2)
    if axis == "Y": return np.stack([np.stack([c, z, s], -1), np.stack([z, o, z], -1), np.stack([-s, z, c], -1)], -2)
    return np.stack([np.stack([c, -s, z], -1), np.stack([s, c, z], -1), np.stack([z, z, o], -1)], -2)


def fk(joints, data):
    T = len(data)
    G = {}; P = {}
    col = 0
    for j in joints:
        R = np.tile(np.eye(3), (T, 1, 1)); pos = np.zeros((T, 3))
        for c in j["chan"]:
            v = data[:, col]; col += 1
            if c.endswith("position"): pos[:, "XYZ".index(c[0])] = v
            else: R = R @ rot(c[0], np.radians(v))
        n = j["name"]
        if j["parent"] is None:
            G[n] = R; P[n] = pos + j["off"]
        else:
            pn = joints[j["parent"]]["name"]
            P[n] = P[pn] + np.einsum("tij,j->ti", G[pn], j["off"])
            G[n] = G[pn] @ R
    rest = {}
    for j in joints:
        rest[j["name"]] = j["off"] + (rest[joints[j["parent"]]["name"]] if j["parent"] is not None else 0)
    return G, P, rest


# ------------------------------------------------------------------ rotations
def arc(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = np.dot(a, b)
    if c < -0.9999:
        ax = np.cross(a, [1, 0, 0]); ax = ax if np.linalg.norm(ax) > 1e-3 else np.cross(a, [0, 1, 0])
        ax /= np.linalg.norm(ax); return 2 * np.outer(ax, ax) - np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx / (1 + c)


def mat2quat(M):
    q = np.zeros((len(M), 4))
    for i, m in enumerate(M):
        t = np.trace(m)
        if t > 0:
            s = math.sqrt(t + 1) * 2; q[i] = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
        elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
            s = math.sqrt(1 + m[0, 0] - m[1, 1] - m[2, 2]) * 2; q[i] = [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
        elif m[1, 1] > m[2, 2]:
            s = math.sqrt(1 + m[1, 1] - m[0, 0] - m[2, 2]) * 2; q[i] = [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
        else:
            s = math.sqrt(1 + m[2, 2] - m[0, 0] - m[1, 1]) * 2; q[i] = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]
    for i in range(1, len(q)):  # keep one hemisphere so interpolation never takes the long way
        if np.dot(q[i], q[i - 1]) < 0: q[i] = -q[i]
    return q


def qnorm(q): return q / np.linalg.norm(q, axis=-1, keepdims=True)


# ------------------------------------------------------------------ game rest skeleton
hj = json.load(open(HUMAN))
JG = {k: np.array(v) for k, v in hj["extras"]["joints"]["M"].items()}


def retarget(path, start, end, yaw=None):
    joints, data, dtf = parse_bvh(path)
    G, P, rest = fk(joints, data)
    sl = slice(start, end)
    G = {k: v[sl] for k, v in G.items()}; P = {k: v[sl] for k, v in P.items()}
    T = end - start
    # heading: from the travel of the hips (or their facing, standing still)
    if yaw is None:
        d = P["Hips"][-1] - P["Hips"][0]
        if np.hypot(d[0], d[2]) > 3:
            yaw = math.atan2(d[0], d[2])
        else:
            f = np.einsum("tij,j->ti", G["Hips"], [0, 0, 1]).mean(0); yaw = math.atan2(f[0], f[2])
    Ry = rot("Y", np.array(-yaw))
    for k in G: G[k] = Ry @ G[k]
    for k in P: P[k] = P[k] @ Ry.T
    # ground: the lowest the toes and ankles reach
    ground = min(P[n][:, 1].min() for n in ("LeftToeBase", "RightToeBase", "LeftFoot", "RightFoot", "LeftToeBase_end", "RightToeBase_end"))
    legM = np.linalg.norm(rest["LeftLeg"] - rest["LeftUpLeg"]) + np.linalg.norm(rest["LeftFoot"] - rest["LeftLeg"])
    restHip = rest["Hips"][1] - min(rest[n][1] for n in ("LeftToeBase_end", "LeftFoot"))
    # each game bone's global rotation
    Gg = {}
    for b in BONES:
        mj, mc = MAP[b]
        if mc is None:
            Gg[b] = G[mj]
        else:
            dg = JG[TAIL[b]] - JG[b]
            dm = rest[mc] - rest[mj]
            Gg[b] = G[mj] @ arc(dg, dm)
    Q = {}
    for b in BONES:
        p = PARENT[b]
        L = Gg[b] if p is None else np.transpose(Gg[p], (0, 2, 1)) @ Gg[b]
        Q[b] = mat2quat(L)
    hip = np.stack([(P["Hips"][:, 0]) / legM, (P["Hips"][:, 1] - ground) / restHip - 1, P["Hips"][:, 2] / legM], -1)
    feet = []
    for M in ("Left", "Right"):
        feet.append((P[M + "Foot"] - P[M + "UpLeg"]) / legM)
        feet.append((P[M + "ToeBase"] - P[M + "UpLeg"]) / legM)
    toeH = np.stack([(P["LeftToeBase"][:, 1] - ground), (P["RightToeBase"][:, 1] - ground), (P["LeftFoot"][:, 1] - ground), (P["RightFoot"][:, 1] - ground)], -1) / legM
    return dict(Q=Q, hip=hip, feet=np.concatenate(feet, -1), toeH=toeH, dt=dtf, legM=legM, P=P, ground=ground)


def heel_strikes(path, side="Left"):
    joints, data, dtf = parse_bvh(path)
    G, P, rest = fk(joints, data)
    z = P[side + "Foot"]
    v = np.linalg.norm(np.diff(z, axis=0), axis=1) / dtf
    v = np.convolve(v, np.ones(5) / 5, mode="same"); v[:6] = v[6]
    on = v < 0.22 * np.percentile(v[6:], 95)
    s = [i for i in range(7, len(on)) if on[i] and not on[i - 1]]
    out = []
    for i in s:  # a strike needs a real swing before it
        if 3 < i < len(data) - 3 and (not out or (i - out[-1]) * dtf > 0.45): out.append(i)
    return out, len(data)


def resample(arr, n, loop=True):
    T = len(arr); out = []
    for k in range(n):
        x = k * T / n if loop else k * (T - 1) / (n - 1)
        i = int(x); f = x - i; j = (i + 1) % T if loop else min(i + 1, T - 1)
        out.append(arr[i] * (1 - f) + arr[j] * f)
    return np.array(out)


def cycle_clip(name, path, n=32, pick=None):
    hs, T = heel_strikes(path); half = False
    if len(hs) < 2:  # too short for two left strikes: cut from the right foot and turn the cycle half way round
        hs, T = heel_strikes(path, "Right"); half = True
    if len(hs) < 2: raise SystemExit(f"{name}: no full cycle in {path} ({hs})")
    _, _, dtf = parse_bvh(path)
    pairs = [(hs[i], hs[i + 1]) for i in range(len(hs) - 1) if 0.6 < (hs[i + 1] - hs[i]) * dtf < 2.4]
    if not pairs: raise SystemExit(f"{name}: no plausible cycle in {path}")
    if pick == "longest":  # the cycle that covers the most ground (stealth clips pause and shuffle a lot)
        j_, d_, _ = parse_bvh(path); _, P_, _ = fk(j_, d_)
        a, b = max(pairs, key=lambda p: np.hypot(*(P_["Hips"][p[1], [0, 2]] - P_["Hips"][p[0], [0, 2]])))
    else:
        a, b = pairs[len(pairs) // 2 if pick is None else pick]
    r = retarget(path, a, b + 1)
    stride = (r["P"]["Hips"][-1, 2] - r["P"]["Hips"][0, 2]) / r["legM"]
    period = (b - a) * r["dt"]
    out = {"period": round(period, 4), "stride": round(stride, 4), "n": n}
    q = np.concatenate([r["Q"][bn] for bn in BONES], -1)  # T x (21*4)
    # make the last frame continue into the first, then drop it
    q = q[:-1] + (q[0] - q[-1])[None] * np.linspace(0, 1, len(q))[:-1, None]
    hip = r["hip"].copy(); hip[:, 2] -= np.linspace(hip[0, 2], hip[-1, 2], len(hip))[:, None][:, 0]
    hip = hip[:-1] + (hip[0] - hip[-1])[None] * np.linspace(0, 1, len(hip))[:-1, None]
    feet = r["feet"]; feet = feet[:-1] + (feet[0] - feet[-1])[None] * np.linspace(0, 1, len(feet))[:-1, None]
    toeH = r["toeH"][:-1]
    hip[:, 0] -= np.linspace(hip[0, 0], hip[-1, 0], len(hip)); hip[:, 0] -= hip[:, 0].mean(); hip[:, 1] -= hip[:, 1].mean()
    for c in (0, 3, 6, 9): feet[:, c] -= feet[:, c].mean()
    if half:
        sh = len(q) // 2; q, hip, feet, toeH = (np.roll(x, -sh, 0) for x in (q, hip, feet, toeH))
    q = resample(q, n); q = np.concatenate([qnorm(q[:, i * 4:i * 4 + 4]) for i in range(len(BONES))], -1)
    out.update(q=q, hip=resample(hip, n), feet=resample(feet, n), toeH=resample(toeH, n))
    print(f"{name}: frames {a}-{b} period {period:.3f}s stride {stride:.3f} leg  ({len(hs)} strikes)")
    return out


def idle_clip(name, path, secs=8.0, fps=15):
    joints, data, dtf = parse_bvh(path)
    T = len(data); W = int(secs / dtf)
    r = retarget(path, 0, T)
    q = np.concatenate([r["Q"][bn] for bn in BONES], -1)
    best, bs = 1e9, 0
    for s in range(0, T - W, 6):
        e = np.abs(q[s] - q[s + W]).sum() + np.abs(r["hip"][s] - r["hip"][s + W]).sum() * 10
        if e < best: best, bs = e, s
    q = q[bs:bs + W + 1]; hip = r["hip"][bs:bs + W + 1].copy()
    hip[:, 0] -= hip[:, 0].mean(); hip[:, 2] -= hip[:, 2].mean()
    q = q[:-1] + (q[0] - q[-1])[None] * np.linspace(0, 1, len(q))[:-1, None]
    hip = hip[:-1] + (hip[0] - hip[-1])[None] * np.linspace(0, 1, len(hip))[:-1, None]
    n = int(secs * fps)
    q = resample(q, n); q = np.concatenate([qnorm(q[:, i * 4:i * 4 + 4]) for i in range(len(BONES))], -1)
    print(f"{name}: window {bs}-{bs + W} seam error {best:.3f}")
    return {"period": secs, "n": n, "q": q, "hip": resample(hip, n)}


clips = {
    "walk": cycle_clip("walk", f"{CMU}/007/07_01.bvh"),
    "jog": cycle_clip("jog", f"{CMU}/002/02_03.bvh"),
    "run": cycle_clip("run", f"{CMU}/009/09_01.bvh"),
    "idle": idle_clip("idle", f"{CMU}/077/77_02.bvh", secs=6.0),
}


def pack(c):
    o = {}
    for k, v in c.items():
        o[k] = [round(float(x), 4) for x in np.asarray(v).ravel()] if isinstance(v, np.ndarray) else v
    return o


json.dump({"bones": BONES, "credit": "Motion capture: CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu (free for any use)",
           "clips": {k: pack(v) for k, v in clips.items()}}, open(OUT, "w"), separators=(",", ":"))
print("wrote", OUT, os.path.getsize(OUT))
