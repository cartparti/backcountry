// Backcountry — the player character: a realistic, skinned human.
//
// The body is the MakeHuman base mesh (CC0), shaped in Blender by blender/build_human.py into masculine and
// feminine frames with lean and stocky builds, lowered from its A-pose to arms-at-the-sides and re-weighted
// onto the game's 21-bone skeleton. Clothing is the body's own surface: smoothed where a garment hangs over
// the anatomy and lifted by the garment's thickness, so cuffs, hems and collars come out as real edges. Hair
// is the scalp lifted the same way and feathered at the hairline; hats and packs are sculpted and fitted to
// this head and back.
//
// Motion is procedural and physical: a gait cycle whose stance feet stay planted on the terrain (two-bone
// IK per leg, pelvis height solved so the legs can reach), counter-rotating hips and shoulders, arm swing
// with elbow flex, a forward lean into speed and acceleration, banking into turns, a spring-damped pelvis
// that absorbs landings, breathing and a head that glances around.
//
// The joints are muscles, not keyframes: the spine, neck, head and arms are driven toward their pose by
// angular springs with damping, so they carry momentum, overshoot a little and take impulses (rifle recoil,
// a hard landing). Feet roll to the slope under them. And the whole skeleton can go limp into a verlet
// ragdoll: 27 particles at the joints, bones as rigid distance constraints, a stiff pelvis and ribcage,
// hinge limits on knees and elbows, a neck that can't fold through the chest, terrain collision with
// friction. The particles drive the bones back through the same rest frames, so the skinned body follows.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildHairCards, hairMaterial, STYLIZED, toonify, toonMat } from './hair.js';
import { drape } from './cloth.js';
import { buildBlocky, blockyMaterial } from './blocky.js';
export const BLOCKY = true; // simple chunky characters (blocky.js); false restores the realistic MakeHuman body

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);

// ------------------------------------------------------------------ SDF primitives
function ellipsoid(c, r, k, g, id) {
  const [cx, cy, cz] = c, [rx, ry, rz] = r, ix = 1 / rx, iy = 1 / ry, iz = 1 / rz, ix2 = ix * ix, iy2 = iy * iy, iz2 = iz * iz;
  return { k, g, id, x0: cx - rx, y0: cy - ry, z0: cz - rz, x1: cx + rx, y1: cy + ry, z1: cz + rz,
    f(x, y, z) {
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const k0 = Math.sqrt(dx * dx * ix2 + dy * dy * iy2 + dz * dz * iz2), k1 = Math.sqrt(dx * dx * ix2 * ix2 + dy * dy * iy2 * iy2 + dz * dz * iz2 * iz2);
      return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
    } };
}
// tapered capsule from a (radius r1) to b (radius r2) — iq's round cone
function cone(a, b, r1, r2, k, g, id) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const m = Math.max(r1, r2);
  return { k, g, id, x0: Math.min(a[0], b[0]) - m, y0: Math.min(a[1], b[1]) - m, z0: Math.min(a[2], b[2]) - m, x1: Math.max(a[0], b[0]) + m, y1: Math.max(a[1], b[1]) + m, z1: Math.max(a[2], b[2]) + m,
    f(x, y, z) {
      const pax = x - a[0], pay = y - a[1], paz = z - a[2], yy = pax * bax + pay * bay + paz * baz, zz = yy - l2;
      const qx = pax * l2 - bax * yy, qy = pay * l2 - bay * yy, qz = paz * l2 - baz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
      const kk = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * z2 > kk) return Math.sqrt(x2 + z2) * il2 - r2;
      if (Math.sign(yy) * a2 * y2 < kk) return Math.sqrt(x2 + y2) * il2 - r1;
      return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
    } };
}
// rounded box, optionally pitched about X
function rbox(c, h, r, k, g, id, pitch = 0) {
  const cs = Math.cos(pitch), sn = Math.sin(pitch), m = Math.hypot(h[0], h[1], h[2]) + r;
  return { k, g, id, x0: c[0] - m, y0: c[1] - m, z0: c[2] - m, x1: c[0] + m, y1: c[1] + m, z1: c[2] + m,
    f(x, y, z) {
      const dx = x - c[0], dy0 = y - c[1], dz0 = z - c[2], dy = dy0 * cs + dz0 * sn, dz = -dy0 * sn + dz0 * cs;
      const qx = Math.abs(dx) - h[0], qy = Math.abs(dy) - h[1], qz = Math.abs(dz) - h[2];
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    } };
}
// generic: a custom distance function with its own bounds
const custom = (f, box, k, g, id) => ({ f, k, g, id, x0: box[0], y0: box[1], z0: box[2], x1: box[3], y1: box[4], z1: box[5] });

// Smooth union of "add" primitives, then smooth subtraction of "sub" primitives. Tracks which add
// primitive is nearest (its group drives clothing and skin weights; its id drives accessory colours).
function makeField(adds, subs, post) {
  let lastG = null, lastId = 0;
  const f = (x, y, z) => {
    let d = 1e9, best = 1e9;
    for (let i = 0; i < adds.length; i++) {
      const P = adds[i];
      const bx = Math.max(P.x0 - x, 0, x - P.x1), by = Math.max(P.y0 - y, 0, y - P.y1), bz = Math.max(P.z0 - z, 0, z - P.z1);
      const lb = Math.sqrt(bx * bx + by * by + bz * bz);
      if (lb > d + P.k && lb > best) continue;
      const v = P.f(x, y, z);
      if (v < best) { best = v; lastG = P.g; lastId = P.id; }
      d = P.k ? smin(d, v, P.k) : Math.min(d, v);
    }
    for (let i = 0; i < subs.length; i++) {
      const P = subs[i];
      const bx = Math.max(P.x0 - x, 0, x - P.x1), by = Math.max(P.y0 - y, 0, y - P.y1), bz = Math.max(P.z0 - z, 0, z - P.z1);
      if (Math.sqrt(bx * bx + by * by + bz * bz) > P.k + 0.001) continue;
      d = smax(d, -P.f(x, y, z), P.k);
    }
    return post ? post(d, x, y, z, lastG, lastId) : d;
  };
  f.grp = () => lastG; f.id = () => lastId;
  return f;
}

// ------------------------------------------------------------------ surface nets
function polygonize(field, b, h) {
  const nx = Math.ceil((b[3] - b[0]) / h) + 1, ny = Math.ceil((b[4] - b[1]) / h) + 1, nz = Math.ceil((b[5] - b[2]) / h) + 1;
  const C = 4, cnx = Math.ceil((nx - 1) / C) + 1, cny = Math.ceil((ny - 1) / C) + 1, cnz = Math.ceil((nz - 1) / C) + 1;
  const coarse = new Float32Array(cnx * cny * cnz);
  for (let k = 0; k < cnz; k++) for (let j = 0; j < cny; j++) for (let i = 0; i < cnx; i++)
    coarse[(k * cny + j) * cnx + i] = field(b[0] + i * C * h, b[1] + j * C * h, b[2] + k * C * h);
  const far = C * h * 1.8;
  const V = new Float32Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) {
    const ck = Math.min(cnz - 2, (k / C) | 0), cj = Math.min(cny - 2, (j / C) | 0);
    for (let i = 0; i < nx; i++) {
      const ci = Math.min(cnx - 2, (i / C) | 0);
      let mn = 1e9, pos = 0, neg = 0;
      for (let c = 0; c < 8; c++) { const v = coarse[((ck + (c >> 2)) * cny + cj + ((c >> 1) & 1)) * cnx + ci + (c & 1)]; if (v > 0) pos++; else neg++; const a = Math.abs(v); if (a < mn) mn = a; }
      V[(k * ny + j) * nx + i] = mn > far && (pos === 8 || neg === 8) ? (pos ? mn : -mn) : field(b[0] + i * h, b[1] + j * h, b[2] + k * h);
    }
  }
  const cell = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1), P = [];
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0;
    for (let c = 0; c < 8; c++) { const v = V[((k + (c >> 2)) * ny + j + ((c >> 1) & 1)) * nx + i + (c & 1)]; cv[c] = v; if (v < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, c2] of EDGES) {
      const va = cv[a], vb = cv[c2]; if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      sx += (a & 1) + ((c2 & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((c2 >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((c2 >> 2) - (a >> 2)) * t; n++;
    }
    cell[(k * (ny - 1) + j) * (nx - 1) + i] = P.length / 3;
    P.push(b[0] + (i + sx / n) * h, b[1] + (j + sy / n) * h, b[2] + (k + sz / n) * h);
  }
  const I = [], ci = (i, j, k) => cell[(k * (ny - 1) + j) * (nx - 1) + i];
  const quad = (a, b2, c, d, inside, ax) => {
    if (a < 0 || b2 < 0 || c < 0 || d < 0) return;
    // orient: the quad's normal must point from inside to outside along the edge axis
    const e1 = [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]], e2 = [P[d * 3] - P[b2 * 3], P[d * 3 + 1] - P[b2 * 3 + 1], P[d * 3 + 2] - P[b2 * 3 + 2]];
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    if ((n[ax] > 0) !== inside) { const t = b2; b2 = d; d = t; }
    I.push(a, b2, c, a, c, d);
  };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v0 = V[(k * ny + j) * nx + i], in0 = v0 < 0;
    if (i < nx - 1 && j > 0 && k > 0 && j < ny - 1 && k < nz - 1 && in0 !== (V[(k * ny + j) * nx + i + 1] < 0)) quad(ci(i, j - 1, k - 1), ci(i, j, k - 1), ci(i, j, k), ci(i, j - 1, k), in0, 0);
    if (j < ny - 1 && i > 0 && k > 0 && i < nx - 1 && k < nz - 1 && in0 !== (V[(k * ny + j + 1) * nx + i] < 0)) quad(ci(i - 1, j, k - 1), ci(i - 1, j, k), ci(i, j, k), ci(i, j, k - 1), in0, 1);
    if (k < nz - 1 && i > 0 && j > 0 && i < nx - 1 && j < ny - 1 && in0 !== (V[((k + 1) * ny + j) * nx + i] < 0)) quad(ci(i - 1, j - 1, k), ci(i, j - 1, k), ci(i, j, k), ci(i - 1, j, k), in0, 2);
  }
  // pull every vertex onto the true surface (two Newton steps along the field gradient)
  const e = h * 0.25;
  for (let v = 0; v < P.length; v += 3) for (let it = 0; it < 2; it++) {
    const x = P[v], y = P[v + 1], z = P[v + 2], d = field(x, y, z);
    const gx = (field(x + e, y, z) - d) / e, gy = (field(x, y + e, z) - d) / e, gz = (field(x, y, z + e) - d) / e, g2 = gx * gx + gy * gy + gz * gz;
    if (g2 < 0.2) break;
    const s = clamp(d / g2, -h, h);
    P[v] -= gx * s; P[v + 1] -= gy * s; P[v + 2] -= gz * s;
  }
  return { pos: new Float32Array(P), idx: I };
}


// ------------------------------------------------------------------ skeleton
const BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'uarmL', 'farmL', 'handL', 'clavR', 'uarmR', 'farmR', 'handR', 'thighL', 'shinL', 'footL', 'toesL', 'thighR', 'shinR', 'footR', 'toesR'];
const PARENT = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', clavL: 'chest', uarmL: 'clavL', farmL: 'uarmL', handL: 'farmL', clavR: 'chest', uarmR: 'clavR', farmR: 'uarmR', handR: 'farmR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', toesL: 'footL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', toesR: 'footR' };
// muscle springs for the upper body: [stiffness, damping ratio]; legs stay on their IK targets
const MUSCLE = { spine: [150, 0.62], chest: [125, 0.58], neck: [210, 0.7], head: [170, 0.64], clavL: [220, 0.72], clavR: [220, 0.72],
  uarmL: [85, 0.5], uarmR: [85, 0.5], farmL: [110, 0.52], farmR: [110, 0.52], handL: [150, 0.6], handR: [150, 0.6] };
// inertia: how much each joint is thrown by the body speeding up or braking (fwd), by sideways acceleration (lat)
// and by the body starting or stopping a turn (yaw). Torso lags back on a start, arms swing through on a stop,
// the head counters so the eyes stay level.
const INERTIA = { spine: [-0.05, -0.05, -0.05], chest: [-0.075, -0.07, -0.08], neck: [0.04, 0.03, 0.05], head: [0.03, 0.02, 0.06],
  uarmL: [0.22, 0.12, -0.18], uarmR: [0.22, -0.12, -0.18], farmL: [0.16, 0, 0], farmR: [0.16, 0, 0], handL: [0.12, 0, 0], handR: [0.12, 0, 0] };
// ragdoll particles: every joint, plus the ends of the head, hands and feet, and the eyes (the face's direction)
const RAG_P = ['hips', 'spine', 'chest', 'neck', 'head', 'headTop', 'eyes', 'clavL', 'uarmL', 'farmL', 'handL', 'handEndL', 'clavR', 'uarmR', 'farmR', 'handR', 'handEndR',
  'thighL', 'shinL', 'footL', 'toesL', 'toesEndL', 'thighR', 'shinR', 'footR', 'toesR', 'toesEndR'];
const RAG_PARENT = Object.assign({}, PARENT, { headTop: 'head', eyes: 'head', handEndL: 'handL', handEndR: 'handR', toesEndL: 'toesL', toesEndR: 'toesR' });
const RAG_ON = Object.fromEntries(RAG_P.map(n => [n, BONES.includes(n) ? n : RAG_PARENT[n]]));
const RAG_R = { hips: 0.12, spine: 0.13, chest: 0.13, neck: 0.07, head: 0.13, headTop: 0.11, eyes: 0.09, clavL: 0.08, clavR: 0.08, uarmL: 0.07, uarmR: 0.07, farmL: 0.05, farmR: 0.05,
  handL: 0.04, handR: 0.04, handEndL: 0.03, handEndR: 0.03, thighL: 0.09, thighR: 0.09, shinL: 0.06, shinR: 0.06, footL: 0.05, footR: 0.05, toesL: 0.03, toesR: 0.03, toesEndL: 0.02, toesEndR: 0.02 };
const HEAD_K = 1.13, HAND_K = 1.08;
const EYES = J => [(J.eyeL[0] + J.eyeR[0]) / 2, (J.eyeL[1] + J.eyeR[1]) / 2, (J.eyeL[2] + J.eyeR[2]) / 2];

// ------------------------------------------------------------------ the MakeHuman body (blender/build_human.py)
// One skinned mesh in four parts (skin, eyes, lashes, hair helper) with shape keys for the feminine frame and the
// lean and stocky builds, plus the joint positions of every variant.
let SRC = null;
// The models ship as glTF JSON with the buffer inlined as base64 (the host won't serve .glb). Some phone browsers
// refuse to fetch a multi-megabyte data: URL, so decode it here and hand the loader an in-memory GLB instead.
export function gltfJsonToGlb(text) {
  const j = typeof text === 'string' ? JSON.parse(text) : text, uri = j.buffers[0].uri || '';
  const b64 = uri.slice(uri.indexOf(',') + 1), raw = atob(b64), n = raw.length, bin = new Uint8Array((n + 3) & ~3);
  for (let i = 0; i < n; i++) bin[i] = raw.charCodeAt(i);
  delete j.buffers[0].uri; j.buffers[0].byteLength = n;
  let js = new TextEncoder().encode(JSON.stringify(j));
  const jl = (js.length + 3) & ~3, out = new Uint8Array(12 + 8 + jl + 8 + bin.length), dv = new DataView(out.buffer);
  out.fill(0x20, 20, 20 + jl); out.set(js, 20); js = null;
  dv.setUint32(0, 0x46546C67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4E4F534A, true);
  dv.setUint32(20 + jl, bin.length, true); dv.setUint32(24 + jl, 0x004E4942, true); out.set(bin, 28 + jl);
  return { glb: out.buffer, json: j };
}
async function fetchText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}
export async function loadHuman(url = 'human.json') {
  if (SRC) return SRC;
  const { glb } = gltfJsonToGlb(await fetchText(url));
  const gltf = await new GLTFLoader().parseAsync(glb, '');
  const ex = gltf.parser.json.extras, parts = {};
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry, map = o.skeleton ? o.skeleton.bones.map(b => BONES.indexOf(b.name)) : null;
    if (map) { const a = g.attributes.skinIndex; for (let i = 0; i < a.array.length; i++) a.array[i] = map[a.array[i]]; }
    parts[o.material.name] = g;
  });
  const img = new Image(); img.src = ex.eyeTex; await img.decode();
  const tex = new THREE.Texture(img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false;
  SRC = { parts, J: ex.joints, morphs: ex.morphs, eyeTex: tex, topo: topology(parts.skin) };
  await loadAnim(url.replace(/human\.json$/, 'anim.json'));
  SRC.wear = await loadWear(url.replace(/human\.json$/, 'wear.json'));
  return SRC;
}
// footwear modelled in Blender (blender/build_wear.py): one mesh per style, part ids in the colour's red channel
async function loadWear(url) {
  try {
    const { glb } = gltfJsonToGlb(await fetchText(url));
    const gltf = await new GLTFLoader().parseAsync(glb, ''), out = {};
    gltf.scene.traverse(o => { if (o.isMesh) { o.updateMatrixWorld(true); const g = o.geometry.clone(); g.applyMatrix4(o.matrixWorld); out[o.name] = g; } });
    return out;
  } catch (e) { console.warn('no footwear models', e); return {}; }
}
// ------------------------------------------------------------------ motion capture (blender/build_anim.py)
// CMU mocap retargeted to this skeleton: looping walk / jog / run / creep cycles that start at a left heel
// strike, and a long standing idle. Quaternions are each bone's local rotation; feet are ankle positions
// relative to the hip joint in leg lengths, so the game can stretch the stride and plant them with IK.
let ANIM = null;
async function loadAnim(url) {
  try {
    const j = JSON.parse(await fetchText(url)), map = j.bones.map(b => BONES.indexOf(b)), clips = {};
    for (const [k, c] of Object.entries(j.clips)) {
      const n = c.n, q = new Float32Array(n * BONES.length * 4), src = c.q;
      for (let f = 0; f < n; f++) for (let i = 0; i < map.length; i++) for (let a = 0; a < 4; a++) q[(f * BONES.length + map[i]) * 4 + a] = src[(f * map.length + i) * 4 + a];
      const C = { n, period: c.period, stride: c.stride || 0, q, hip: Float32Array.from(c.hip) };
      if (c.feet) {
        C.feet = Float32Array.from(c.feet); C.ah = new Float32Array(n * 2);
        const mn = [9, 9]; for (let f = 0; f < n; f++) for (let s = 0; s < 2; s++) mn[s] = Math.min(mn[s], c.toeH[f * 4 + 2 + s]);
        for (let f = 0; f < n; f++) for (let s = 0; s < 2; s++) C.ah[f * 2 + s] = c.toeH[f * 4 + 2 + s] - mn[s];
      }
      clips[k] = C;
    }
    ANIM = clips;
  } catch (e) { console.warn('no mocap', e); ANIM = null; }
}
// a blended pose: local quaternions per bone, hip offset, ankle positions and ankle heights
function newPose() { return { q: new Float32Array(BONES.length * 4), hip: new Float32Array(3), feet: new Float32Array(12), ah: new Float32Array(2), w: 0 }; }
function clearPose(P) { P.q.fill(0); P.hip.fill(0); P.feet.fill(0); P.ah.fill(0); P.w = 0; }
function addClip(P, C, u, w) {
  if (!C || w <= 1e-4) return;
  const n = C.n, x = ((u % 1) + 1) % 1 * n, i0 = Math.floor(x) % n, i1 = (i0 + 1) % n, t = x - Math.floor(x), NB = BONES.length;
  for (let b = 0; b < NB; b++) {
    const o0 = (i0 * NB + b) * 4, o1 = (i1 * NB + b) * 4, d = b * 4;
    let ax = C.q[o0], ay = C.q[o0 + 1], az = C.q[o0 + 2], aw = C.q[o0 + 3], bx = C.q[o1], by = C.q[o1 + 1], bz = C.q[o1 + 2], bw = C.q[o1 + 3];
    if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
    let qx = ax + (bx - ax) * t, qy = ay + (by - ay) * t, qz = az + (bz - az) * t, qw = aw + (bw - aw) * t;
    const l = Math.hypot(qx, qy, qz, qw) || 1; qx /= l; qy /= l; qz /= l; qw /= l;
    if (P.w > 0 && P.q[d] * qx + P.q[d + 1] * qy + P.q[d + 2] * qz + P.q[d + 3] * qw < 0) { qx = -qx; qy = -qy; qz = -qz; qw = -qw; }
    P.q[d] += qx * w; P.q[d + 1] += qy * w; P.q[d + 2] += qz * w; P.q[d + 3] += qw * w;
  }
  for (let k = 0; k < 3; k++) P.hip[k] += (C.hip[i0 * 3 + k] + (C.hip[i1 * 3 + k] - C.hip[i0 * 3 + k]) * t) * w;
  if (C.feet) {
    for (let k = 0; k < 12; k++) P.feet[k] += (C.feet[i0 * 12 + k] + (C.feet[i1 * 12 + k] - C.feet[i0 * 12 + k]) * t) * w;
    for (let k = 0; k < 2; k++) P.ah[k] += (C.ah[i0 * 2 + k] + (C.ah[i1 * 2 + k] - C.ah[i0 * 2 + k]) * t) * w;
  }
  P.w += w;
}
function poseQ(P, b, out) { const d = BONES.indexOf(b) * 4; out.set(P.q[d], P.q[d + 1], P.q[d + 2], P.q[d + 3]); const l = out.length(); return l > 1e-6 ? out.normalize() : out.identity(); }
// welded vertex groups (glTF splits vertices along UV seams) and their neighbours, for normals and smoothing
function topology(g) {
  const p = g.attributes.position.array, n = p.length / 3, key = new Map(), grp = new Int32Array(n), rep = [];
  for (let v = 0; v < n; v++) {
    const k = Math.round(p[v * 3] * 2e4) + ',' + Math.round(p[v * 3 + 1] * 2e4) + ',' + Math.round(p[v * 3 + 2] * 2e4);
    let id = key.get(k); if (id === undefined) { id = rep.length; key.set(k, id); rep.push(v); }
    grp[v] = id;
  }
  const ng = rep.length, nb = Array.from({ length: ng }, () => new Set()), idx = g.index.array;
  for (let t = 0; t < idx.length; t += 3) {
    const a = grp[idx[t]], b = grp[idx[t + 1]], c = grp[idx[t + 2]];
    nb[a].add(b); nb[a].add(c); nb[b].add(a); nb[b].add(c); nb[c].add(a); nb[c].add(b);
  }
  const off = new Int32Array(ng + 1); for (let i = 0; i < ng; i++) off[i + 1] = off[i] + nb[i].size;
  const adj = new Int32Array(off[ng]); for (let i = 0; i < ng; i++) { let k = off[i]; for (const j of nb[i]) adj[k++] = j; }
  return { grp, ng, rep, off, adj };
}
function bakeMorph(g, w) {
  const out = Float32Array.from(g.attributes.position.array), M = g.morphAttributes.position || [];
  M.forEach((m, k) => { const s = w[k]; if (s) for (let i = 0; i < out.length; i++) out[i] += s * m.array[i]; });
  return out;
}
// smooth normals that ignore UV seams
function weldedNormals(pos, idx, T) {
  const gn = new Float32Array(T.ng * 3), n = pos.length / 3, out = new Float32Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [idx[t], idx[t + 1], idx[t + 2]]) { const q = T.grp[v] * 3; gn[q] += nx; gn[q + 1] += ny; gn[q + 2] += nz; }
  }
  for (let v = 0; v < n; v++) { const q = T.grp[v] * 3, l = Math.hypot(gn[q], gn[q + 1], gn[q + 2]) || 1; out[v * 3] = gn[q] / l; out[v * 3 + 1] = gn[q + 1] / l; out[v * 3 + 2] = gn[q + 2] / l; }
  return out;
}

// ------------------------------------------------------------------ collars and hoods
// Built on the finished body: the garment's neckline is sampled all round the neck (its height and how far out the cloth
// sits at each angle), then a collar band or a hood is lofted from it. Same attributes as the body, so the same
// material draws its flannel, camo or fleece.
function collarWear(top, J, pos, codes, n, BONES) {
  if (!top.collarFlap && !top.hood) return [];
  const NA = 48, nx = J.neck[0], nz = J.neck[2] + 0.005, ny = J.neck[1], rr = new Float32Array(NA), yy = new Float32Array(NA).fill(-9);
  for (let i = 0; i < n; i++) {
    const c = codes[i]; if (c !== TOP && c !== TOP2 && c !== FUR) continue;
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    if (y < ny - 0.12 || y > ny + 0.12) continue;
    const dx = x - nx, dz = z - nz, r = Math.hypot(dx, dz); if (r > 0.13) continue;
    const a = Math.floor(((Math.atan2(dx, dz) / (Math.PI * 2)) + 1) % 1 * NA);
    if (y > yy[a] + 0.004) { yy[a] = y; rr[a] = r; } else if (y > yy[a] - 0.012) rr[a] = Math.max(rr[a], r);
  }
  for (let a = 0; a < NA; a++) if (yy[a] < -1) { yy[a] = ny; rr[a] = 0.06; }
  for (let it = 0; it < 3; it++) { const r2 = rr.slice(), y2 = yy.slice(); for (let a = 0; a < NA; a++) { const p = (a + NA - 1) % NA, q = (a + 1) % NA; rr[a] = (r2[p] + 2 * r2[a] + r2[q]) / 4; yy[a] = (y2[p] + 2 * y2[a] + y2[q]) / 4; } }
  const ring = th => { const f = ((th / (Math.PI * 2)) % 1 + 1) % 1 * NA, a = Math.floor(f) % NA, b = (a + 1) % NA, t = f - Math.floor(f); return [rr[a] * (1 - t) + rr[b] * t, yy[a] * (1 - t) + yy[b] * t]; };
  const ci = BONES.indexOf('chest'), ni = BONES.indexOf('neck'), out = [];
  const mk = (P, I, code, wNeck) => {
    const g = new THREE.BufferGeometry(), k = P.length / 3, si = new Uint16Array(k * 4), sw = new Float32Array(k * 4);
    for (let v = 0; v < k; v++) { const w = wNeck(P[v * 3 + 1]); si[v * 4] = ci; si[v * 4 + 1] = ni; sw[v * 4] = 1 - w; sw[v * 4 + 1] = w; }
    const F = new Float32Array(P), Z = l => new THREE.BufferAttribute(new Float32Array(k * l), l);
    g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('bpos', new THREE.BufferAttribute(F.slice(), 3));
    g.setIndex(I); g.computeVertexNormals();
    for (const [nm, l] of [['color', 3], ['col2', 3], ['colOut', 3], ['pat', 1], ['fold', 2]]) g.setAttribute(nm, Z(l));
    g.setAttribute('cov', new THREE.BufferAttribute(new Float32Array(k * 2).fill(-1), 2)); g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(k).fill(1), 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.userData.code = code; out.push(g);
  };
  const grid = (U, V, fn) => { // a (U+1) x (V+1) sheet, fn(u, v) -> [x, y, z]
    const P = [], I = [];
    for (let i = 0; i <= U; i++) for (let j = 0; j <= V; j++) P.push(...fn(i / U, j / V));
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = i * (V + 1) + j, b = a + V + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    return [P, I];
  };
  const at = (th, r, y) => [nx + Math.sin(th) * r, y, nz + Math.cos(th) * r];
  if (top.collarFlap) { // a stand that folds over and lies down on the yoke, open at the front with pointed tips
    const open = 0.32;
    const [P, I] = grid(44, 5, (u, v) => {
      const th = open + u * (Math.PI * 2 - 2 * open), [r, y] = ring(th), front = Math.max(0, Math.cos(th)), tip = front ** 3;
      const prof = [[0.0015, 0.0], [0.005, 0.02], [0.01, 0.025], [0.02, 0.008], [0.031, -0.016], [0.04, -0.036 - tip * 0.035]];
      const f = v * 5, k = Math.min(4, Math.floor(f)), t = f - k, pa = prof[k], pb = prof[k + 1];
      return at(th, r + pa[0] + (pb[0] - pa[0]) * t + tip * v * 0.012, y + pa[1] + (pb[1] - pa[1]) * t);
    });
    mk(P, I, TOP, y => smooth((y - ny + 0.02) / 0.05) * 0.6);
  }
  if (top.hood) { // the hood down: a soft roll of cloth lying around the back of the neck and over the shoulders
    const span = 2.25;
    const [P, I] = grid(40, 14, (u, v) => {
      const th = Math.PI - span + u * span * 2, [r, y] = ring(th), e = Math.sin(u * Math.PI), rad = 0.012 + 0.042 * e ** 0.8;
      // fuller at the back, where the empty hood slumps down between the shoulder blades
      const ph = v * Math.PI * 2, cx = r + 0.004 + rad * 0.95, cy = y - 0.006 + rad * 0.35 - (1 - e) * 0.01 - 0.05 * e ** 3;
      const dn = Math.sin(ph) < 0 ? 1 + 0.9 * e ** 2 : 1;
      return at(th, cx + Math.cos(ph) * rad * 1.15, cy + Math.sin(ph) * rad * 0.62 * dn);
    });
    mk(P, I, TOP, y => 0.15);
    if (top.fur) { // the parka's ruff along the hood's rim: a shaggy rope of fur
      const [Q, J2] = grid(60, 8, (u, v) => {
        const th = Math.PI - span * 0.98 + u * span * 1.96, [r, y] = ring(th), e = Math.sin(u * Math.PI), rad = 0.011 + 0.006 * e;
        const ph = v * Math.PI * 2, sh = 1 + 0.35 * Math.sin(u * 97 + v * 13) * Math.sin(u * 41 - v * 7);
        const hr = 0.012 + 0.042 * e ** 0.8, cx = r + 0.012 + hr * 0.7, cy = y - 0.006 + hr * 0.95 - 0.05 * e ** 3;
        return at(th, cx + Math.cos(ph) * rad * sh, cy + Math.sin(ph) * rad * sh);
      });
      mk(Q, J2, FUR, y => 0.15);
    }
  }
  return out;
}

// ------------------------------------------------------------------ outfits
// sleeve: fraction of the arm (shoulder to wrist); hem: height relative to the hip joint; collar: relative to the neck joint
const TOPS = {
  flannel: { sleeve: 0.97, hem: -0.07, collar: 0.0, t: 0.006, pat: 1, loose: 0.55, placket: true, pockets: true, collarFlap: true },
  tee: { sleeve: 0.34, hem: -0.02, collar: 0.006, t: 0.004, pat: 0, band: true, loose: 0.4 },
  hoodie: { sleeve: 0.99, hem: -0.08, collar: 0.012, t: 0.01, pat: 0, cuff: true, hood: true, loose: 0.75, pouch: true },
  vest: { sleeve: 0.97, hem: -0.03, collar: 0.015, t: 0.016, pat: 3, vest: true, loose: 0.7 },
  puffer: { sleeve: 0.99, hem: -0.08, collar: 0.05, t: 0.026, pat: 3, cuff: true, loose: 0.92, zip: true },
  parka: { sleeve: 0.99, hem: -0.2, collar: 0.06, t: 0.02, pat: 0, cuff: true, hood: true, fur: true, loose: 0.95, zip: true, pockets: true },
  camo: { sleeve: 0.97, hem: -0.08, collar: 0.012, t: 0.009, pat: 2, loose: 0.6, placket: true, pockets: true, collarFlap: true },
};
const LEGS = { jeans: { t: 0.005, pat: 4, belt: true, loose: 0.55 }, cargo: { t: 0.008, pat: 0, pockets: true, belt: true, loose: 0.75 }, camo: { t: 0.008, pat: 2, belt: true, loose: 0.7 }, shorts: { t: 0.006, pat: 0, short: true, belt: true, loose: 0.6 }, bibs: { t: 0.012, pat: 0, bib: true, loose: 0.82 } };
const BOOTS = { hiking: { top: 0.17, t: 0.014, trim: true }, cowboy: { top: 0.3, t: 0.009, heel: true, trim: true }, muck: { top: 0.37, t: 0.015, band: true }, runners: { top: 0.09, t: 0.01, stripe: true, light: true } };

// m is the signed distance to the garment's edge (positive on the garment side) and near the garment a bare-skin
// vertex borders; the shader cuts the colour at m = 0 per pixel, so hems and collars are clean lines.
const R = { code: 0, t: 0, m: 1, near: -1, out: 0 };
const set = (c, t, m = 1, out = 0) => { R.code = c; R.t = t; R.m = m; R.out = out; return R; };
const bare = (near, m) => { R.code = SKIN; R.t = 0; R.near = near; R.m = m; return R; };
const SKIN = 0, TOP = 1, TOP2 = 2, PANTS = 3, PANTS2 = 4, BOOT = 5, BOOT2 = 6, SOLE = 7, SCALP = 8, BROW = 9, LIPS = 10, JAW = 11, BAND = 12, FUR = 13;
const CLOTH_SMOOTH = { [TOP]: 6, [TOP2]: 6, [PANTS]: 6, [PANTS2]: 6, [BOOT]: 20, [BOOT2]: 20, [SOLE]: 20, [BAND]: 4, [FUR]: 4, [JAW]: 3 };
// what a bind-pose vertex is covered by. g is its main bone; H holds face landmarks; lips/brow are painted masks
// a garment vertex just below the shirt's hem: its colour edge is the hem
function tucked(hem, top, y, code, t) { if (y < hem - 0.06) { R.code = code; R.t = t; R.near = -1; R.out = code; R.m = -1; return R; } R.code = code; R.t = t; R.near = top.cuff ? TOP2 : TOP; R.m = (y - hem); return R; }
function region(Lk, J, H, g, x, y, z, lips, brow) {
  const top = TOPS[Lk.top] || TOPS.flannel, leg = LEGS[Lk.legs] || LEGS.jeans, boot = BOOTS[Lk.boots] || BOOTS.hiking;
  R.code = SKIN; R.t = 0; R.m = 1; R.near = -1; R.out = SKIN;
  const side = g.endsWith('L') ? 'L' : g.endsWith('R') ? 'R' : x >= 0 ? 'L' : 'R', ax = Math.abs(x);
  const hy = J.hips[1], ny = J.neck[1], knee = J['shin' + side][1], hs = J.headTop[1] / 1.74;
  const hem = hy + top.hem, collar = ny + top.collar - 0.03 * smooth((z - J.neck[2] - 0.01) / 0.045);
  if (g === 'head' || (g === 'neck' && y > H.jawY - 0.03)) {
    const f = beardField(Lk, H, x, y, z);
    if (f > 0) return set(JAW, (Lk.beard === 'mountain' ? 0.006 : Lk.beard === 'full' ? 0.0025 : Lk.beard === 'goatee' ? 0.002 : Lk.beard === 'mustache' ? 0.0015 : 0) * smooth(f / 0.008));
    return R;
  }
  if (g === 'neck') {
    if (Lk.bandana) return y < ny + 0.06 ? set(BAND, 0.008, ny + 0.06 - y) : bare(BAND, ny + 0.06 - y);
    if (top.hood && z < J.neck[2] - 0.02 && y < ny + 0.06) return set(top.fur ? FUR : TOP, top.t * 1.2);
    const cc = top.vest ? TOP2 : TOP;
    if (y < collar) return set(cc, top.t * 0.7, collar - y);
    return bare(cc, collar - y);
  }
  if (g.startsWith('clav') || g.startsWith('uarm') || g.startsWith('farm') || g.startsWith('hand')) {
    const s = J['uarm' + side], w = J['hand' + side], L2 = (w[0] - s[0]) ** 2 + (w[1] - s[1]) ** 2 + (w[2] - s[2]) ** 2;
    const along = g.startsWith('clav') ? 0 : ((x - s[0]) * (w[0] - s[0]) + (y - s[1]) * (w[1] - s[1]) + (z - s[2]) * (w[2] - s[2])) / L2;
    const aL = Math.sqrt(L2);
    if (top.vest) return along < 0.12 ? set(TOP, top.t) : along < 0.97 ? set(TOP2, 0.005, (0.97 - along) * aL) : bare(TOP2, (0.97 - along) * aL);
    const endC = top.cuff ? (top.fur ? FUR : TOP2) : top.band ? TOP2 : TOP, mc = collar - y, m = Math.min((top.sleeve - along) * aL, g.startsWith('clav') || along < 0.15 ? mc : 1);
    if (m < 0 && mc < 0 && (g.startsWith('clav') || along < 0.15)) return bare(top.band || top.cuff ? TOP2 : TOP, mc);
    if (along < top.sleeve) return top.cuff && along > top.sleeve - 0.07 ? set(endC, top.t + (top.fur ? 0.01 : 0.003), m) : top.band && along > top.sleeve - 0.04 ? set(TOP2, top.t + 0.002, m) : set(TOP, top.t, m);
    return bare(endC, m);
  }
  if (g === 'hips' || g === 'spine' || g === 'chest') {
    if (leg.bib && !(top.zip || top.hood || top.vest)) { // bib straps show over shirts; jackets go over the bibs
      const strap = Math.abs(ax - 0.075) < 0.02;
      if ((y < J.chest[1] + (z > 0 ? 0.0 : -0.06) && y > hy - 0.1) || (strap && y < ny)) return set(strap && y > J.chest[1] - 0.04 ? PANTS2 : PANTS, top.t + leg.t);
    }
    if (y > hem) {
      if (y > collar) return bare(top.band || top.cuff ? TOP2 : TOP, collar - y);
      if (y > collar - 0.03) return set(top.band || top.cuff ? TOP2 : TOP, top.t + 0.002, collar - y);
      if (top.cuff && y < hem + 0.035 && !top.vest) return set(TOP2, top.t + 0.003, (y - hem), PANTS);
      return collar - y < y - hem ? set(TOP, top.t, collar - y) : set(TOP, top.t, (y - hem), PANTS);
    }
    return tucked(hem, top, y, leg.belt && y > hy + 0.04 ? PANTS2 : PANTS, leg.t + (leg.belt && y > hy + 0.04 ? 0.004 : 0));
  }
  // legs
  const bt = (boot.top + (Lk.boots === 'cowboy' && leg.short ? 0.12 : 0)) * hs;
  if (SRC && SRC.wear && SRC.wear[Lk.boots]) { // a modelled boot covers the foot and the ankle: tuck the skin inside it
    if (y < bt - 0.03 || g.startsWith('foot') || g.startsWith('toes')) return set(BOOT, -0.011);
    if (leg.short && (!g.startsWith('thigh') || y < hem - 0.09)) return y < knee + 0.09 ? bare(PANTS, y - knee - 0.09) : set(PANTS, leg.t, y - knee - 0.09, y - knee - 0.09 < 0.05 ? SKIN : PANTS);
    if (!g.startsWith('thigh') || y < hem - 0.09) return set(PANTS, leg.t + (y < bt + 0.12 * hs ? 0.008 : 0), 1, PANTS); // the trouser leg runs down over the boot top
  }
  if (y < 0.02 * hs) return set(SOLE, boot.t + 0.004);
  if (y < bt || g.startsWith('foot') || g.startsWith('toes')) {
    if (boot.trim && y > bt - 0.022) return set(BOOT2, boot.t + 0.003, bt - y);
    if (boot.band && y > bt - 0.045) return set(BOOT2, boot.t + 0.002, bt - y);
    if (boot.stripe && Math.abs(y - 0.05 * hs) < 0.01 && ax > J['foot' + side][0] * (side === 'L' ? 1 : -1)) return set(BOOT2, boot.t);
    return set(BOOT, boot.t);
  }
  if (y > hem && g.startsWith('thigh')) return set(top.cuff && y < hem + 0.035 ? TOP2 : TOP, top.t, (y - hem), PANTS);
  if (y > hem - 0.09 && g.startsWith('thigh')) return tucked(hem, top, y, PANTS, leg.t);
  if (leg.short && y < knee + 0.09) { const mb = bt - y, mp = y - knee - 0.09; return Math.abs(mb) < Math.abs(mp) ? bare(boot.trim || boot.band ? BOOT2 : BOOT, mb) : bare(PANTS, mp); }
  if (leg.pockets && g.startsWith('thigh') && y > knee + 0.08 && y < knee + 0.24) {
    const th = J['thigh' + side], k = (y - knee) / (th[1] - knee), lx = Math.abs(lerp(J['shin' + side][0], th[0], k));
    if (ax > lx + 0.045) return set(PANTS2, leg.t + 0.012);
  }
  return set(PANTS, leg.t + (y < bt + 0.12 * hs ? 0.01 : 0), leg.short ? y - knee - 0.09 : 1, leg.short && y - knee - 0.09 < 0.05 ? SKIN : PANTS); // pant legs flare a little over the boot
}
// Hair and beard coverage as signed distances (metres, positive = covered). Interpolated across each triangle and
// thresholded per pixel, they give smooth hairlines and beard edges whatever the mesh's triangles do.
const sm = (a, b, k = 0.004) => smin(a, b, k), sM = (a, b, k = 0.004) => -smin(-a, -b, k);
function hairField(L, H, x, y, z, hat) {
  const st = L.hair, ax = Math.abs(x), u = y - H.eyeY;
  if (st === 'bald') return -1;
  const front = smooth((z - (H.eyeZ - 0.075)) / 0.03), longBack = st === 'long' || st === 'ponytail';
  const lineF = 0.062 - smooth((ax - 0.022) / 0.03) * 0.012 - Math.max(0, ax - 0.052) * 1.6;
  const lineB = longBack ? -0.16 : -0.095 + smooth((ax - 0.035) / 0.02) * 0.03;
  let line = front * lineF + (1 - front) * lineB;
  const sb = smooth((ax - (H.earX - 0.016)) / 0.006) * smooth((z - H.earZ - 0.012) / 0.005) * smooth((H.earZ + 0.034 - z) / 0.005);
  line = lerp(line, Math.min(line, -0.03), sb); // sideburns in front of the ear
  let f = u - line;
  const ex = (ax - H.earX) / 0.03, ey = (u + 0.012) / 0.038, ez = (z - H.earZ) / 0.03;
  f = sm(f, (Math.sqrt(ex * ex + ey * ey + ez * ez) - 1) * 0.03); // ears stay clear
  if (hat) f = sm(f, H.hatU - u);
  return f;
}
function beardField(L, H, x, y, z) {
  const b = L.beard, ax = Math.abs(x), u = y - H.eyeY;
  if (!b || b === 'none') return -1;
  const mous = sm(sm(y - (H.mouthTop - 0.001), H.mouthTop + 0.015 - y), H.mouthW + 0.008 - ax - Math.max(0, y - H.mouthTop) * 0.4);
  const front = z - (H.earZ + 0.014);
  if (b === 'mustache') return sm(mous, front);
  const chin = sm(sm(H.mouthBot - 0.002 - y, 0.024 - ax), y - (H.jawY - 0.012));
  if (b === 'goatee') return sm(sM(mous, sM(chin, sm(sm(y - H.mouthBot + 0.004, H.mouthTop + 0.004 - y), H.mouthW + 0.006 - ax - 0.0) - 0.004)), front);
  const cheek = (b === 'stubble' ? -0.045 : -0.034) - Math.max(0, ax - 0.03) * 0.35 - u;
  const mouth = sm(sm(y - (H.mouthBot - 0.003), H.mouthTop - y), H.mouthW + 0.002 - ax);
  return sm(sm(sm(cheek, front), -mouth), y - (H.jawY - (b === 'stubble' ? 0.025 : 0.045)));
}
const HAT_FIT = { cowboy: [1.737, 0.024], cap: [1.692, 0.004], blaze: [1.692, 0.004], beanie: [1.665, 0], trapper: [1.665, 0], bucket: [1.69, 0.006] };
function hatPrims(L) {
  const st = L.hat, A = [], S = [];
  if (st === 'none') return null;
  const C1 = 1, C2 = 2;
  if (st === 'cowboy') {
    A.push(ellipsoid([0, 1.765, -0.005], [0.097, 0.075, 0.113], 0.01, 'c', C1));
    A.push(custom((x, y, z) => { const r = Math.hypot(x / 0.2, z / 0.215); const yy = y - 1.728 - Math.max(0, Math.abs(x) - 0.08) ** 2 * 3.2 + (z > 0.1 ? (z - 0.1) * 0.15 : 0); return Math.max(Math.abs(yy) - 0.0045, (r - 1) * 0.2); }, [-0.22, 1.7, -0.23, 0.22, 1.82, 0.23], 0.01, 'c', C1));
    A.push(cone([0, 1.737, -0.005], [0, 1.755, -0.005], 0.1, 0.098, 0.004, 'c', C2)); // band
    S.push(ellipsoid([0, 1.85, 0.0], [0.03, 0.03, 0.08], 0.02, 'c')); // crease
    for (const s of [1, -1]) S.push(ellipsoid([s * 0.085, 1.8, 0.07], [0.03, 0.04, 0.03], 0.02, 'c')); // pinch
    S.push(custom((x, y, z) => y - 1.73, [-1, 0, -1, 1, 1.73, 1], 0.003, 'c'));
    return { A, S, box: [-0.24, 1.69, -0.25, 0.24, 1.86, 0.25], band: [1.733, 1.759] };
  }
  if (st === 'cap' || st === 'blaze') {
    A.push(ellipsoid([0, 1.715, -0.008], [0.092, 0.078, 0.107], 0.01, 'c', C1));
    A.push(custom((x, y, z) => { const yy = y - 1.705 + Math.abs(x) * Math.abs(x) * 1.5 + (z - 0.1) * 0.2; return Math.max(Math.abs(yy) - 0.004, Math.hypot(x / 0.078, (z - 0.11) / 0.075) - 1, 0.04 - z); }, [-0.09, 1.68, 0.03, 0.09, 1.73, 0.2], 0.008, 'c', C2));
    A.push(ellipsoid([0, 1.793, -0.008], [0.008, 0.006, 0.008], 0.003, 'c', C2));
    S.push(custom((x, y, z) => y - 1.692 + (z < 0 ? 0.01 : 0), [-1, 0, -1, 1, 1.705, 1], 0.004, 'c'));
    return { A, S, box: [-0.12, 1.65, -0.14, 0.12, 1.81, 0.2] };
  }
  if (st === 'beanie' || st === 'trapper') {
    A.push(ellipsoid([0, 1.712, -0.008], [0.091, 0.09, 0.106], 0.01, 'c', C1));
    if (st === 'beanie') { A.push(cone([0, 1.668, -0.008], [0, 1.695, -0.008], 0.094, 0.094, 0.006, 'c', C2)); A.push(ellipsoid([0, 1.808, -0.01], [0.026, 0.024, 0.026], 0.01, 'c', C2)); }
    else { for (const s of [1, -1]) A.push(ellipsoid([s * 0.083, 1.63, -0.005], [0.022, 0.06, 0.05], 0.015, 'c', C2)); A.push(ellipsoid([0, 1.705, 0.085], [0.075, 0.03, 0.025], 0.01, 'c', C2)); }
    S.push(custom((x, y, z) => y - 1.665 + (st === 'trapper' && Math.abs(x) > 0.06 ? 0.09 : 0), [-1, 0, -1, 1, 1.7, 1], 0.004, 'c'));
    S.push(ellipsoid([0, 1.6, 0.11], [0.065, 0.06, 0.06], 0.01, 'c'));
    return { A, S, box: [-0.13, 1.54, -0.14, 0.13, 1.84, 0.14] };
  }
  if (st === 'bucket') {
    A.push(cone([0, 1.7, -0.006], [0, 1.775, -0.006], 0.104, 0.09, 0.012, 'c', C1));
    A.push(custom((x, y, z) => { const r = Math.hypot(x, z * 0.93); const yy = y - 1.695 + Math.max(0, r - 0.09) * 0.45; return Math.max(Math.abs(yy) - 0.004, r - 0.155); }, [-0.17, 1.62, -0.17, 0.17, 1.72, 0.17], 0.008, 'c', C1));
    A.push(cone([0, 1.7, -0.006], [0, 1.714, -0.006], 0.106, 0.104, 0.003, 'c', C2));
    S.push(custom((x, y, z) => y - 1.69, [-1, 0, -1, 1, 1.7, 1], 0.004, 'c'));
    return { A, S, box: [-0.18, 1.6, -0.18, 0.18, 1.8, 0.18], band: [1.696, 1.718] };
  }
  return null;
}
function packPrims(L) {
  const st = L.pack, A = [], S = [];
  if (st === 'none') return null;
  const C1 = 1, C2 = 2;
  const big = st === 'frame' ? 1.25 : st === 'hunting' ? 1.1 : 1;
  A.push(rbox([0, 1.2 + (big - 1) * 0.1, -0.16 - (big - 1) * 0.05], [0.115 * big, 0.17 * big, 0.05 * big], 0.04, 0.02, 'p', C1, 0.06));
  A.push(rbox([0, 1.12, -0.225 - (big - 1) * 0.09], [0.085, 0.07, 0.025], 0.025, 0.015, 'p', C2, 0.06)); // front pocket
  if (st === 'hunting') for (const s of [1, -1]) A.push(rbox([s * 0.14, 1.18, -0.18], [0.025, 0.09, 0.035], 0.02, 0.012, 'p', C2));
  if (st === 'frame') {
    for (const s of [1, -1]) A.push(cone([s * 0.13, 0.98, -0.13], [s * 0.13, 1.58, -0.13], 0.011, 0.011, 0.004, 'p', 3));
    A.push(cone([-0.13, 1.58, -0.13], [0.13, 1.58, -0.13], 0.011, 0.011, 0.004, 'p', 3));
    A.push(cone([-0.14, 0.98, -0.2], [0.14, 0.98, -0.2], 0.055, 0.055, 0.01, 'p', C2)); // sleeping bag
  }
  for (const s of [1, -1]) { // shoulder straps and hip-belt hint
    A.push(cone([s * 0.085, 1.4, -0.1], [s * 0.095, 1.46, 0.0], 0.014, 0.014, 0.01, 'p', C2));
    A.push(cone([s * 0.095, 1.46, 0.0], [s * 0.1, 1.33, 0.115], 0.014, 0.014, 0.01, 'p', C2));
    A.push(cone([s * 0.1, 1.33, 0.115], [s * 0.125, 1.15, 0.075], 0.013, 0.012, 0.01, 'p', C2));
  }
  return { A, S, box: [-0.22, 0.9, -0.33, 0.22, 1.66, 0.16] };
}

// hairstyles that leave the scalp: ponytail, bun, long hair falling to the shoulders
function hairExtras(L, H) {
  const st = L.hair, A = [], e = H.eyeY, bz = H.back, hat = L.hat && L.hat !== 'none';
  if (st === 'ponytail') { A.push(ellipsoid([0, e + 0.012, bz - 0.006], [0.02, 0.02, 0.018], 0.01, 'h', 2)); A.push(cone([0, e + 0.002, bz - 0.014], [0, e - 0.17, bz - 0.045], 0.024, 0.011, 0.02, 'h', 1)); }
  else if (st === 'bun' && !hat) A.push(ellipsoid([0, H.top - 0.006, bz + 0.04], [0.036, 0.032, 0.036], 0.02, 'h', 1));
  else if (st === 'long') {
    A.push(rbox([0, e - 0.1, bz + 0.014], [H.halfW - 0.015, 0.1, 0.012], 0.02, 0.03, 'h', 1, -0.15));
    for (const s of [1, -1]) A.push(cone([s * (H.halfW - 0.002), e + 0.03, H.earZ - 0.005], [s * (H.halfW - 0.012), e - 0.15, H.earZ - 0.03], 0.016, 0.012, 0.02, 'h', 1));
  } else return null;
  return { A, S: [], box: [-0.13, e - 0.3, bz - 0.1, 0.13, H.top + 0.06, H.front + 0.03], post: (d, x, y, z) => d + 0.0012 * Math.sin(x * 520 + z * 210 + Math.sin(y * 90) * 3) * Math.sin(y * 300 + x * 140) };
}
function beardExtras(L, H) {
  if (L.beard !== 'mountain') return null;
  return { A: [ellipsoid([0, H.jawY - 0.018, H.eyeZ - 0.035], [0.052, 0.05, 0.04], 0.02, 'b', 1)], S: [], box: [-0.08, H.jawY - 0.09, H.eyeZ - 0.1, 0.08, H.jawY + 0.04, H.eyeZ + 0.03],
    post: (d, x, y, z) => d + 0.0015 * Math.sin(x * 400 + y * 160) * Math.sin(y * 330 - z * 120) };
}

// ------------------------------------------------------------------ materials
const glslNoise = `float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`;
function bodyMaterial(shell, twoSided) {
  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 14, specular: 0x141414, side: twoSided ? THREE.DoubleSide : THREE.FrontSide });
  const U = m.userData.u = { uHair: { value: new THREE.Color(0x3e2a1c) }, uScalp: { value: 0.9 }, uBeard: { value: 1 }, uDet: { value: new THREE.Vector4(0, 0, 0, 9) }, uChest: { value: new THREE.Vector3(1.3, 0, 0) }, uEyes: { value: new THREE.Vector4(0.03, 1.66, 0.09, 0) }, uMouth: { value: new THREE.Vector4(1.6, 0.02, 0.09, 0) }, uEyeC: { value: new THREE.Color(0x3a2616) }, uSkinC: { value: new THREE.Color(0xdfab84) } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 bpos;\nattribute vec3 col2;\nattribute float pat;\nattribute vec2 cov;\nattribute float edge;\nattribute vec3 colOut;\nattribute vec2 fold;\nvarying vec2 vFold;\nvarying vec3 vBP;\nvarying vec3 vC2;\nvarying float vPat;\nvarying vec2 vCov;\nvarying float vEdge;\nvarying vec3 vOut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = bpos; vC2 = col2; vPat = pat; vCov = cov; vEdge = edge; vOut = colOut;' + (shell ? '' : ' vFold = fold;'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (foldH != 0.0) { // bump the shading normal by the fold height (screen-space derivatives)
  vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition); float hx = dFdx(foldH), hy = dFdy(foldH);
  vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx); float det = dot(dpx, r1);
  normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2));
}`)
      .replace('#include <common>', `#include <common>\n${shell ? '' : 'varying vec2 vFold;'}\nvarying vec3 vBP;\nvarying vec3 vC2;\nvarying float vPat;\nvarying vec2 vCov;\nvarying float vEdge;\nvarying vec3 vOut;\nuniform vec4 uDet;\nuniform vec3 uChest;\nuniform vec4 uEyes;\nuniform vec4 uMouth;\nuniform vec3 uEyeC;\nuniform vec3 uSkinC;\nuniform vec3 uHair;\nuniform float uScalp;\nuniform float uBeard;\n${glslNoise}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float foldH = 0.0;
${shell ? '' : `if (vFold.x + vFold.y > 0.0 && vEdge > 0.0 && vPat < 4.5) {
  vec3 q = vBP;
  float dr = smoothstep(0.004, 0.03, vFold.x);
  float vert = sin((q.x * 1.3 + q.z) * 62.0 + vn(vec2(q.y * 7.0, q.x * 19.0 + q.z * 11.0)) * 5.0);
  float horz = sin(q.y * 150.0 + vn(vec2(q.x * 31.0 + q.z * 23.0, q.y * 9.0)) * 6.0);
  float onCloth = smoothstep(0.0, 0.02, vEdge);
  foldH = onCloth * dr * 0.0035 * vert * (0.6 + 0.4 * vn(q.xz * 9.0 + q.y * 3.0)) + onCloth * vFold.y * 0.0022 * horz * smoothstep(0.25, 0.75, vn(vec2(q.x * 40.0 + q.z * 40.0, q.y * 25.0)));
  diffuseColor.rgb *= 1.0 - clamp(-foldH * 55.0, 0.0, 0.22);
}`}
{
  vec3 p = vBP;
  if (vPat > 0.5 && vPat < 1.5) { // flannel: a woven check (warp and weft bands, darkest where they cross) with fine accent lines
    float u = (p.x + p.z * 0.55) * 13.0, v = p.y * 13.0;
    float su = smoothstep(0.46, 0.54, fract(u)) * (1.0 - smoothstep(0.96, 1.0, fract(u))), sv = smoothstep(0.46, 0.54, fract(v)) * (1.0 - smoothstep(0.96, 1.0, fract(v)));
    float acc = max(step(0.485, abs(fract(u * 2.0 + 0.25) - 0.5)), step(0.485, abs(fract(v * 2.0 + 0.25) - 0.5)));
    diffuseColor.rgb = mix(diffuseColor.rgb, vC2, (su + sv) * 0.5) * (1.0 + acc * 0.12);
    diffuseColor.rgb *= 0.93 + 0.07 * step(0.5, fract((p.x + p.y + p.z) * 260.0)) + (vn(p.xy * 120.0) - 0.5) * 0.06; // twill and fuzz
  } else if (vPat > 1.5 && vPat < 2.5) { // woodland camo
    float n = vn(vec2(p.x * 11.0 + p.z * 7.0, p.y * 9.0)) * 0.65 + vn(vec2(p.z * 23.0 - p.x * 5.0, p.y * 21.0)) * 0.35;
    float n2 = vn(vec2(p.x * 17.0 - p.z * 13.0 + 7.0, p.y * 15.0 + 3.0));
    diffuseColor.rgb = n > 0.58 ? vC2 : n2 > 0.66 ? diffuseColor.rgb * 0.45 : diffuseColor.rgb;
  } else if (vPat > 2.5 && vPat < 3.5) { // quilted baffles
    float q = abs(fract(p.y * 15.0) - 0.5) * 2.0;
    diffuseColor.rgb *= 0.72 + 0.3 * smoothstep(0.0, 0.5, 1.0 - q) + 0.06 * q;
  } else if (vPat > 3.5 && vPat < 4.5) { // denim twill
    diffuseColor.rgb *= 0.9 + 0.12 * step(0.5, fract((p.x + p.y + p.z) * 160.0)) + (vn(p.xy * 60.0) - 0.5) * 0.1;
  } else if (vPat > 4.5 && vPat < 5.5) { // skin: very soft mottling
    diffuseColor.rgb *= ${STYLIZED ? '1.0' : '0.97 + vn(vec2(p.x * 80.0 + p.z * 60.0, p.y * 80.0)) * 0.06'};
  } else if (vPat > 5.5 && vPat < 6.5) { // hair: fine strands
    float s = vn(vec2(p.x * 420.0 + p.z * 260.0, p.y * 30.0)) * 0.6 + vn(vec2(p.x * 900.0 - p.z * 700.0, p.y * 60.0)) * 0.4;
    diffuseColor.rgb *= 0.78 + s * 0.4;
  }
  ${shell ? '' : `if (vPat < 4.5 && p.y > uDet.w && vEdge > 0.0 && p.z > 0.02) { // garment front details (tops only)
    float ax = abs(p.x);
    if (uDet.x > 0.5) { // button placket: a doubled strip with stitched edges and buttons every few inches
      float pl = 1.0 - smoothstep(0.011, 0.013, ax);
      diffuseColor.rgb *= 1.0 - pl * 0.07 - (1.0 - smoothstep(0.0, 0.0012, abs(ax - 0.012))) * 0.25;
      float by = mod(uChest.y - p.y + 0.02, 0.085) - 0.0425, bd = length(vec2(p.x, by));
      if (p.y < uChest.y + 0.07) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.82, 0.74), (1.0 - smoothstep(0.0045, 0.0058, bd)) * (0.85 + 0.15 * smoothstep(0.0015, 0.0025, bd)));
    }
    if (uDet.y > 0.5) { // zip
      float z = 1.0 - smoothstep(0.003, 0.0045, ax);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12) + step(0.5, fract(p.y * 260.0)) * 0.12, z);
      diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.0015, abs(ax - 0.007))) * 0.3;
    }
    if (uDet.z > 0.5) { // chest pockets with flaps
      vec2 q = vec2(ax - 0.075, p.y - (uChest.y - 0.035));
      float box = max(abs(q.x) - 0.032, abs(q.y) - 0.042), flap = abs(q.y - 0.03);
      if (box < 0.0) diffuseColor.rgb *= 1.0 - (1.0 - smoothstep(0.0, 0.0016, -box)) * 0.35 - (1.0 - smoothstep(0.0, 0.0012, flap)) * 0.35 - step(0.03, q.y) * 0.04;
    }
  }`}
  ${shell ? 'if (vCov.x < 0.0) discard;' : `float fw = max(fwidth(vEdge), 1e-4);
  diffuseColor.rgb = mix(vOut * (0.97 + vn(vec2(p.x * 80.0 + p.z * 60.0, p.y * 80.0)) * 0.06), diffuseColor.rgb, smoothstep(-fw, fw, vEdge));`}
  float strands = ${STYLIZED ? '1.0 + 0.0 * ' : ''}0.8 + 0.4 * (vn(vec2(p.x * 420.0 + p.z * 260.0, p.y * 40.0)) * 0.6 + vn(vec2(p.x * 900.0 - p.z * 700.0, p.y * 90.0)) * 0.4);
  if (vPat > 4.5 && vPat < 5.5) {
    diffuseColor.rgb = mix(diffuseColor.rgb, uHair * mix(0.9, strands, 0.5), smoothstep(-0.0015, 0.0015, vCov.x) * uScalp);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHair * strands, smoothstep(-0.0012, 0.0012, vCov.y) * uBeard);
  }
  ${shell ? '' : `if (uEyes.w > 0.5 && vPat > 4.5 && vPat < 5.5 && p.z > uEyes.z - 0.03 && abs(p.y - uEyes.y) < 0.06) { // painted face: simple and friendly
    float ax = abs(p.x), fw2 = max(fwidth(p.y), 1e-5) * 1.2;
    vec2 e = vec2(ax - uEyes.x, p.y - uEyes.y);
    float eo = length(e / vec2(0.0105, 0.0135)) - 1.0;                         // a tall oval eye
    float eye = 1.0 - smoothstep(-fw2 / 0.011, fw2 / 0.011, eo);
    vec2 hl = vec2(ax - uEyes.x + sign(p.x) * 0.0 - 0.0025, p.y - uEyes.y - 0.0042);
    float spec = 1.0 - smoothstep(0.0024 - fw2, 0.0024 + fw2, length(hl));     // the catch-light
    diffuseColor.rgb = mix(diffuseColor.rgb, uEyeC * 0.35 + 0.02, eye);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), spec * eye);
    float bl = 1.0 - smoothstep(0.0, 0.016, length(vec2(ax - uEyes.x - 0.006, p.y - uEyes.y + 0.024))); // cheeks
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.05, 0.8, 0.78), bl * 0.45);
  }
  if (uMouth.w > 0.5 && vPat > 4.5 && vPat < 5.5 && p.z > uMouth.z - 0.05 && abs(p.y - uMouth.x) < 0.02) {
    float k = p.x / uMouth.y, fw3 = max(fwidth(p.y), 1e-5) * 1.2;
    float curve = uMouth.x - 0.004 * (1.0 - k * k);                            // a small smile
    float m = (1.0 - smoothstep(0.0011 - fw3, 0.0011 + fw3, abs(p.y - curve))) * (1.0 - smoothstep(0.9, 1.0, abs(k)));
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.45, 0.3, 0.28), m);
  }`}
}`);
  };
  const prev = m.onBeforeCompile; if (STYLIZED) m.onBeforeCompile = (sh, r) => { prev(sh, r); toonify(sh); };
  m.customProgramCacheKey = () => (shell ? 'humanShell' : 'humanBodyP') + (STYLIZED ? 'T' : '');
  return m;
}
function eyeMaterial(tex) {
  const m = new THREE.MeshPhongMaterial({ map: tex, shininess: STYLIZED ? 140 : 80, specular: STYLIZED ? 0xbbbbbb : 0x555555 });
  m.userData.iris = { value: new THREE.Color(0x3a2616) };
  m.onBeforeCompile = sh => {
    sh.uniforms.irisCol = m.userData.iris;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 irisCol;')
      .replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 c = diffuseColor.rgb; float ch = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); float l = dot(c, vec3(0.3, 0.59, 0.11));
  ${STYLIZED ? `diffuseColor.rgb = irisCol * 0.22 + 0.015; // simple glossy bead eyes, tinted by the chosen eye colour` :
  `diffuseColor.rgb = mix(c, irisCol * (0.35 + l * 2.4), smoothstep(0.05, 0.14, ch) * smoothstep(0.02, 0.06, l));`} }`);
  };
  m.customProgramCacheKey = () => 'humanEye' + (STYLIZED ? 'S' : '');
  return m;
}

// ------------------------------------------------------------------ the character
export class Human {
  constructor(ground) {
    this.ground = ground || (() => 0);
    this.root = new THREE.Group(); // placed by the game at the feet, rotated to face
    this.root.name = 'human';
    this.mat = bodyMaterial(false); this.shellMat = bodyMaterial(true);
    this.accMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.hand = new THREE.Group(); // tools ride here; -Y runs along the forearm
    this.look = null; this.key = '';
    this.t = 0; this.phase = 0; this.move = 0; this.run = 0;
    this.pel = { y: 0, v: 0 }; this.vel = new THREE.Vector3(); this.acc = new THREE.Vector3(); this.lastPos = null; this.lastYaw = 0; this.turn = 0;
    this.lookYaw = 0; this.lookT = 0; this.eyes = [];
    this.tail = { a: 0, v: 0, b: 0, w: 0 };
  }
  // -------------------------------------------------------------- build / rebuild from a look
  setLook(L) {
    if (!SRC) return; // loadHuman() first
    const shapeKey = BLOCKY ? JSON.stringify(Object.assign({}, L, { name: 0, height: 0 })) : [L.frame || 'm', L.build, L.top, L.legs, L.boots, L.bandana ? 1 : 0, L.hair, L.beard, L.hat, L.pack, L.glasses].join('|');
    this.look = L;
    if (shapeKey !== this.key) { this.key = shapeKey; if (BLOCKY) this.buildBlocky(L); else this.build(L); }
    if (!BLOCKY) this.recolor(L);
    this.root.scale.setScalar(L.height || 1);
  }
  buildBlocky(L) {
    if (this.body) { this.root.remove(this.body); this.body.geometry.dispose(); }
    for (const m of this.extras || []) { m.parent && m.parent.remove(m); m.geometry && m.geometry.dispose(); }
    this.extras = []; this.tailM = null;
    const fem = L.frame === 'f', b = L.build ?? 1, v = (b === 0 ? 'Lean' : b === 2 ? 'Stocky' : '') + (fem ? 'F' : 'M');
    const J = this.J = Object.fromEntries(Object.entries(SRC.J[b === 1 ? (fem ? 'F' : 'M') : v]).map(([k, p]) => [k, p.slice()]));
    const bones = {}, list = [];
    for (const name of BONES) {
      const bn = new THREE.Bone(); bn.name = name; bones[name] = bn; list.push(bn);
      const p = PARENT[name], jp = J[name];
      if (p) { const pp = J[p]; bn.position.set(jp[0] - pp[0], jp[1] - pp[1], jp[2] - pp[2]); bones[p].add(bn); }
      else bn.position.set(jp[0], jp[1], jp[2]);
    }
    this.B = bones;
    for (const name of BONES) { const bn = bones[name]; bn.userData.rest = bn.position.clone(); bn.userData.tq = new THREE.Quaternion(); }
    if (!this.blkMat) this.blkMat = blockyMaterial();
    const R = buildBlocky(L, J, BONES);
    const skel = new THREE.Skeleton(list), mesh = new THREE.SkinnedMesh(R.geo, this.blkMat);
    mesh.castShadow = true; mesh.frustumCulled = false; mesh.add(bones.hips); mesh.updateMatrixWorld(true);
    skel.calculateInverses(); mesh.bind(skel);
    this.root.add(mesh); this.body = mesh;
    if (R.tail) { // ponytail / bun on its own pivot so it can swing
      const at = R.tailAt, m = new THREE.Mesh(R.tail, this.blkMat); m.castShadow = true; m.name = 'tail';
      m.position.set(at[0] - J.head[0], at[1] - J.head[1], at[2] - J.head[2]); bones.head.add(m); this.extras.push(m); this.tailM = m;
    }
    this.hand.position.set(0, -0.085, 0.012); this.hand.quaternion.identity(); this.hand.scale.setScalar(1);
    bones.handR.add(this.hand);
  }
  build(L) {
    if (this.body) { this.root.remove(this.body); this.body.geometry.dispose(); }
    for (const m of this.extras || []) { m.parent && m.parent.remove(m); m.geometry && m.geometry.dispose(); }
    this.extras = [];
    const fem = L.frame === 'f', b = L.build ?? 1, v = (b === 0 ? 'Lean' : b === 2 ? 'Stocky' : '') + (fem ? 'F' : 'M');
    const w = SRC.morphs.map(n => (n === 'Female' && fem) || n === v && v.length > 1 ? 1 : 0);
    const J = this.J = Object.fromEntries(Object.entries(SRC.J[b === 1 ? (fem ? 'F' : 'M') : v]).map(([k, p]) => [k, p.slice()]));
    const T = SRC.topo, sg = SRC.parts.skin, idx = sg.index.array;
    const pos = bakeMorph(sg, w), n = pos.length / 3, nrm0 = weldedNormals(pos, idx, T);
    const si = sg.attributes.skinIndex.array, sw = sg.attributes.skinWeight.array, mask = sg.attributes.color;
    const mainBone = new Uint8Array(n);
    for (let i = 0; i < n; i++) { let bi = 0; for (let k = 1; k < 4; k++) if (sw[i * 4 + k] > sw[i * 4 + bi]) bi = k; mainBone[i] = si[i * 4 + bi]; }
    if (STYLIZED) { // soften the face: Taubin-smooth the head so cheekbones, nose and brow ridge become simple rounded forms (the eye sockets stay put)
      const G = T.ng, gp = new Float64Array(G * 3), gw = new Float32Array(G), tmp = new Float64Array(G * 3), eL = J.eyeL, eR = J.eyeR;
      for (let i = 0; i < n; i++) {
        const q = T.grp[i], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2]; gp[q * 3] = x; gp[q * 3 + 1] = y; gp[q * 3 + 2] = z;
        if (BONES[mainBone[i]] !== 'head') continue;
        // fill the eye sockets level with the front of the eyeball first, so the smoothed face has no hollows
        for (const E of [eL, eR]) { const d = Math.hypot(x - E[0], y - E[1]); if (d < 0.024 && z > E[2] - 0.004) { const zf = E[2] + 0.012 * Math.sqrt(Math.max(0, 1 - (d / 0.026) ** 2)) + 0.002; if (z < zf) gp[q * 3 + 2] = lerp(z, zf, smooth((0.024 - d) / 0.008)); } }
        gw[q] = smooth((y - J.head[1] + 0.01) / 0.03);
      }
      for (let it = 0; it < 40; it++) for (const lam of [0.6, -0.63]) {
        tmp.set(gp);
        for (let q = 0; q < G; q++) {
          if (!gw[q]) continue; let ax = 0, ay = 0, az = 0, c = 0;
          for (let k = T.off[q]; k < T.off[q + 1]; k++) { const j = T.adj[k]; ax += gp[j * 3]; ay += gp[j * 3 + 1]; az += gp[j * 3 + 2]; c++; }
          if (!c) continue; const f = lam * gw[q];
          tmp[q * 3] += f * (ax / c - gp[q * 3]); tmp[q * 3 + 1] += f * (ay / c - gp[q * 3 + 1]); tmp[q * 3 + 2] += f * (az / c - gp[q * 3 + 2]);
        }
        gp.set(tmp);
      }
      for (let i = 0; i < n; i++) { const q = T.grp[i]; if (gw[q]) { pos[i * 3] = gp[q * 3]; pos[i * 3 + 1] = gp[q * 3 + 1]; pos[i * 3 + 2] = gp[q * 3 + 2]; } }
    }
    // the bare feet (for fitting the boots)
    const feetBox = {};
    for (const sd of ['L', 'R']) {
      const fb = feetBox[sd] = { x0: 9, x1: -9, z0: 9, z1: -9 };
      for (let i = 0; i < n; i++) { const bn = BONES[mainBone[i]]; if (bn !== 'foot' + sd && bn !== 'toes' + sd) continue; const x = pos[i * 3], z = pos[i * 3 + 2]; if (pos[i * 3 + 1] > J['foot' + sd][1] + 0.02) continue; fb.x0 = Math.min(fb.x0, x); fb.x1 = Math.max(fb.x1, x); fb.z0 = Math.min(fb.z0, z); fb.z1 = Math.max(fb.z1, z); }
    }
    // face landmarks from the painted masks and the eye joints
    const H = this.H = { eyeY: (J.eyeL[1] + J.eyeR[1]) / 2, eyeZ: J.eyeL[2], mouthTop: -1, mouthBot: 9, mouthW: 0, halfW: 0, top: 0, back: 9, front: -9 };
    const mc = i => mask.getX(i);
    let my = 0, mn = 0;
    for (let i = 0; i < n; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (mc(i) > 0.5) { H.mouthTop = Math.max(H.mouthTop, y); H.mouthBot = Math.min(H.mouthBot, y); H.mouthW = Math.max(H.mouthW, Math.abs(x)); my += y; mn++; }
      if (BONES[mainBone[i]] === 'head') {
        H.top = Math.max(H.top, y);
        if (y > H.eyeY + 0.03) { H.halfW = Math.max(H.halfW, Math.abs(x)); H.back = Math.min(H.back, z); H.front = Math.max(H.front, z); }
      }
    }
    H.mouthY = my / Math.max(1, mn); H.jawY = H.mouthBot - 0.035; H.earX = H.halfW + 0.004; H.earZ = H.eyeZ - 0.105; 
    // hats were sculpted on a reference head: fit them to this one (and settle each style at its own depth)
    const sx = H.halfW / 0.077, sy = (H.top - H.eyeY) / (1.78 - 1.662), sz = (H.front - H.back) / 0.198, cz = (H.front + H.back) / 2;
    const [hb, drop] = HAT_FIT[L.hat] || [1.7, 0];
    H.hatU = (hb - 1.662) * sy - drop + 0.004;
    const headFit = (x, y, z) => [x * sx * 1.03, H.eyeY + (y - 1.662) * sy - drop, cz + (z + 0.01) * sz * 1.03];
    // clothing: which garment covers each vertex, and how thick it is there
    const Lk = { ...L }, codes = new Uint8Array(n), thick = new Float32Array(n), near = new Int8Array(n), outc = new Uint8Array(n), edge = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = region(Lk, J, H, BONES[mainBone[i]], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], mc(i), mask.getY(i));
      codes[i] = r.code; thick[i] = r.t; near[i] = r.near; outc[i] = r.near >= 0 ? r.code : r.out; edge[i] = clamp(r.m, -1, 1);
      if (r.near < 0 && r.out === SKIN && r.m < 0.04) thick[i] *= 0.08 + 0.92 * smooth(r.m / 0.035); // garments thin out to their edge
    }
    // bare skin that borders a garment gets a signed distance to it, so the colour edge falls crisply between them instead of smearing across the triangles
    {
      const G = T.ng, gpos = new Float32Array(G * 3), gE = new Float32Array(G).fill(-9), gSkin = new Uint8Array(G);
      const worn = c => (c >= TOP && c <= SOLE) || c === BAND || c === FUR;
      for (let i = 0; i < n; i++) { const q = T.grp[i]; gpos[q * 3] = pos[i * 3]; gpos[q * 3 + 1] = pos[i * 3 + 1]; gpos[q * 3 + 2] = pos[i * 3 + 2]; if (worn(codes[i]) && near[i] < 0 && outc[i] === SKIN) gE[q] = Math.max(gE[q], edge[i]); if (codes[i] === SKIN && edge[i] > 0.5) gSkin[q] = 1; }
      const fix = new Float32Array(G).fill(1);
      for (let q = 0; q < G; q++) {
        if (!gSkin[q]) continue;
        for (let k = T.off[q]; k < T.off[q + 1]; k++) {
          const j = T.adj[k]; if (gE[j] < 0) continue;
          const d = Math.hypot(gpos[q * 3] - gpos[j * 3], gpos[q * 3 + 1] - gpos[j * 3 + 1], gpos[q * 3 + 2] - gpos[j * 3 + 2]);
          fix[q] = Math.min(fix[q], -Math.max(0.002, d - gE[j]));
        }
      }
      for (let i = 0; i < n; i++) { const f = fix[T.grp[i]]; if (f < 0 && codes[i] === SKIN && edge[i] > 0.5) edge[i] = f; }
    }
    // signed hair and beard coverage, measured on the bare head
    const hat = !!(L.hat && L.hat !== 'none'), cov = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const bn = BONES[mainBone[i]], x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], onHead = bn === 'head' || bn === 'neck';
      cov[i * 2] = onHead ? hairField(L, H, x, y, z, hat) : -1;
      cov[i * 2 + 1] = onHead ? beardField(L, H, x, y, z) : -1;
    }
    this.cov = cov;
    // garments hang over the anatomy rather than hugging it: Taubin-smooth the covered surface, then offset it
    const pos0 = pos.slice(); // where the skin was, for the flush hems below
    const G = T.ng, gp = new Float32Array(G * 3), gt = new Float32Array(G), gk = new Uint8Array(G), gIt = new Uint8Array(G);
    for (let i = 0; i < n; i++) { const q = T.grp[i]; gp[q * 3] = pos[i * 3]; gp[q * 3 + 1] = pos[i * 3 + 1]; gp[q * 3 + 2] = pos[i * 3 + 2]; gt[q] = thick[i] < 0 ? Math.min(gt[q], thick[i]) : gt[q] < 0 ? gt[q] : Math.max(gt[q], thick[i]); gIt[q] = Math.max(gIt[q], CLOTH_SMOOTH[codes[i]] || 0); }
    const tmp = new Float32Array(G * 3);
    for (let it = 0; it < 40; it++) {
      const lam = it % 2 ? -0.53 : 0.5;
      for (let q = 0; q < G; q++) {
        if (gIt[q] * 2 <= it) { tmp[q * 3] = gp[q * 3]; tmp[q * 3 + 1] = gp[q * 3 + 1]; tmp[q * 3 + 2] = gp[q * 3 + 2]; continue; }
        let ax = 0, ay = 0, az = 0; const o0 = T.off[q], o1 = T.off[q + 1];
        for (let k = o0; k < o1; k++) { const j = T.adj[k]; ax += gp[j * 3]; ay += gp[j * 3 + 1]; az += gp[j * 3 + 2]; }
        const c = 1 / (o1 - o0);
        tmp[q * 3] = gp[q * 3] + lam * (ax * c - gp[q * 3]); tmp[q * 3 + 1] = gp[q * 3 + 1] + lam * (ay * c - gp[q * 3 + 1]); tmp[q * 3 + 2] = gp[q * 3 + 2] + lam * (az * c - gp[q * 3 + 2]);
      }
      gp.set(tmp);
    }
    // then let it hang: convex cross-sections that fall from the chest, the shoulders and the thighs (cloth.js)
    const gKind = new Array(G).fill(''), gb = new Array(G);
    for (let i = 0; i < n; i++) { const q = T.grp[i], c = codes[i]; gb[q] = gb[q] || BONES[mainBone[i]]; if (c === TOP || c === TOP2 || c === FUR) gKind[q] = 'top'; else if ((c === PANTS || c === PANTS2) && !gKind[q]) gKind[q] = 'pants'; }
    const topD = TOPS[L.top] || TOPS.flannel, legD = LEGS[L.legs] || LEGS.jeans;
    const gDisp = drape({ gp, G, gk: gKind, gb, J, top: topD, legs: legD, hemY: J.hips[1] + topD.hem });
    this.mat.userData.u.uDet.value.set(topD.placket ? 1 : 0, topD.zip ? 1 : 0, topD.pockets && !topD.zip ? 1 : 0, J.hips[1] + topD.hem + 0.01);
    this.mat.userData.u.uChest.value.set(J.chest[1] + 0.07, 0, 0);
    // soften the thickness a touch across neighbours so hems are crisp but not torn
    const gt2 = Float32Array.from(gt);
    for (let q = 0; q < G; q++) { if (!gt[q]) continue; let s = gt[q] * 2, c = 2; for (let k = T.off[q]; k < T.off[q + 1]; k++) { s += gt[T.adj[k]]; c++; } gt2[q] = Math.max(gt[q] * 0.6, s / c); }
    for (let i = 0; i < n; i++) { const q = T.grp[i]; pos[i * 3] = gp[q * 3]; pos[i * 3 + 1] = gp[q * 3 + 1]; pos[i * 3 + 2] = gp[q * 3 + 2]; }
    const nrm1 = weldedNormals(pos, idx, T);
    for (let i = 0; i < n; i++) { const t = gt2[T.grp[i]]; if (t) { pos[i * 3] += nrm1[i * 3] * t; pos[i * 3 + 1] += nrm1[i * 3 + 1] * t; pos[i * 3 + 2] += nrm1[i * 3 + 2] * t; } }
    // hems lie flush where a garment ends on bare skin: its lift (smoothing, drape, thickness) eases to nothing over the last few cm,
    // so the edge is a clean line on the skin instead of a ledge that steps along the mesh
    const gw = new Float32Array(G).fill(1);
    for (let i = 0; i < n; i++) if (near[i] < 0 && outc[i] === SKIN && codes[i] !== SKIN && codes[i] !== JAW && thick[i] > 0) { const q = T.grp[i]; gw[q] = Math.min(gw[q], smooth(edge[i] / 0.05)); }
    for (let i = 0; i < n; i++) { const w = gw[T.grp[i]]; if (w < 1) for (let a = 0; a < 3; a++) pos[i * 3 + a] = pos0[i * 3 + a] + (pos[i * 3 + a] - pos0[i * 3 + a]) * w; }
    pos.forEach((p, i) => { if (i % 3 === 1 && p < 0) pos[i] = 0; });
    if (SRC.wear && SRC.wear[L.boots]) for (let i = 0; i < n; i++) { // the foot shrinks inside the modelled boot so no toe can poke out
      if (codes[i] !== BOOT) continue;
      const sd = pos[i * 3] > 0 ? 'L' : 'R', a = J['foot' + sd], b = J['toes' + sd];
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], t = clamp(((pos[i * 3] - a[0]) * ex + (pos[i * 3 + 1] - a[1]) * ey + (pos[i * 3 + 2] - a[2]) * ez) / (ex * ex + ey * ey + ez * ez), 0, 1);
      const cx = a[0] + ex * t, cy = a[1] + ey * t, cz = a[2] + ez * t, k = pos[i * 3 + 1] < a[1] + 0.03 ? 0.6 : 0.85;
      pos[i * 3] = cx + (pos[i * 3] - cx) * k; pos[i * 3 + 1] = Math.max(0.035, cy + (pos[i * 3 + 1] - cy) * k); pos[i * 3 + 2] = cz + (pos[i * 3 + 2] - cz) * k;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(weldedNormals(pos, idx, T), 3));
    g.setAttribute('bpos', new THREE.BufferAttribute(pos.slice(), 3));
    g.setAttribute('skinIndex', sg.attributes.skinIndex);
    g.setAttribute('skinWeight', sg.attributes.skinWeight);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('col2', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('pat', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('cov', new THREE.BufferAttribute(cov, 2));
    g.setAttribute('edge', new THREE.BufferAttribute(edge, 1));
    g.setAttribute('colOut', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    // fabric folds: x = how far the cloth hangs off the body (vertical drape folds), y = compression (elbows, knees,
    // the trouser hem stacking on the boot, the waistband)
    const fold = new Float32Array(n * 2), gauss = (d, s) => Math.exp(-d * d / (s * s)), dj = (i, k) => Math.hypot(pos[i * 3] - J[k][0], pos[i * 3 + 1] - J[k][1], pos[i * 3 + 2] - J[k][2]);
    const bootTop = ((BOOTS[L.boots] || BOOTS.hiking).top) * (J.headTop[1] / 1.74);
    for (let i = 0; i < n; i++) {
      const c = codes[i]; if (!(c === TOP || c === TOP2 || c === PANTS || c === PANTS2 || c === FUR)) continue;
      fold[i * 2] = gDisp[T.grp[i]];
      const y = pos[i * 3 + 1];
      fold[i * 2 + 1] = Math.max(gauss(Math.min(dj(i, 'farmL'), dj(i, 'farmR')), 0.08), gauss(Math.min(dj(i, 'shinL'), dj(i, 'shinR')), 0.09) * 0.8,
        (c === PANTS || c === PANTS2) && !legD.short ? gauss(y - bootTop - 0.05, 0.06) : 0, gauss(y - J.hips[1] - 0.05, 0.04) * 0.6);
    }
    g.setAttribute('fold', new THREE.BufferAttribute(fold, 2));
    g.setIndex(sg.index);
    this.parts = [{ g, codes, mask, near, outc }];
    void nrm0;
    // bones at this body's joints
    const bones = {}, list = [];
    for (const name of BONES) {
      const bn = new THREE.Bone(); bn.name = name; bones[name] = bn; list.push(bn);
      const p = PARENT[name], jp = J[name];
      if (p) { const pp = J[p]; bn.position.set(jp[0] - pp[0], jp[1] - pp[1], jp[2] - pp[2]); bones[p].add(bn); }
      else bn.position.set(jp[0], jp[1], jp[2]);
    }
    this.B = bones;
    for (const name of BONES) { const bn = bones[name]; bn.userData.rest = bn.position.clone(); bn.userData.tq = new THREE.Quaternion(); }
    const skel = new THREE.Skeleton(list);
    const mesh = new THREE.SkinnedMesh(g, this.mat);
    mesh.castShadow = true; mesh.frustumCulled = false;
    mesh.add(bones.hips);
    mesh.updateMatrixWorld(true);
    skel.calculateInverses();
    mesh.bind(skel);
    if (STYLIZED) { bones.head.scale.setScalar(HEAD_K); bones.handL.scale.setScalar(HAND_K); bones.handR.scale.setScalar(HAND_K); } // friendlier proportions: a bigger head, sturdier hands
    this.root.add(mesh); this.body = mesh;
    // boots: the Blender model scaled to each foot, turned to its toe-out, skinned to shin, foot and toes
    this.bootM = [];
    const bg = SRC.wear && SRC.wear[L.boots];
    if (bg) {
      if (!this.bootMat) { this.bootMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: 0x262626 }); if (STYLIZED) toonMat(this.bootMat, 'boot'); }
      const hsc = J.headTop[1] / 1.74, BI = k => BONES.indexOf(k);
      for (const sd of ['L', 'R']) {
        const fb = feetBox[sd], fl = fb.z1 - fb.z0, fw = fb.x1 - fb.x0, cx = (fb.x0 + fb.x1) / 2;
        const sx = (fw + 0.008) / 0.1, sz = (fl + 0.014) / 0.268, ft = J['foot' + sd], to = J['toes' + sd];
        const yaw = Math.atan2(to[0] - ft[0], to[2] - ft[2]) * 0.6, cy = Math.cos(yaw), syw = Math.sin(yaw);
        const g2 = bg.clone(), P = g2.attributes.position, nv = P.count, ids = new Uint8Array(nv), si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
        const cIn = g2.attributes.color;
        for (let v = 0; v < nv; v++) {
          ids[v] = Math.round(cIn.getX(v) * 10);
          const bx = P.getX(v) * sx, by = P.getY(v) * hsc, bz = P.getZ(v) * sz - 0.007;
          const X = cx + bx * cy + bz * syw, Z = fb.z0 + bz * cy - bx * syw;
          P.setXYZ(v, X, by, Z);
          const wS = smooth((by - ft[1] - 0.02) / 0.07), wT = smooth((Z - to[2] + 0.012) / 0.03) * (1 - wS) * 0.85;
          si[v * 4] = BI('shin' + sd); si[v * 4 + 1] = BI('foot' + sd); si[v * 4 + 2] = BI('toes' + sd);
          sw[v * 4] = wS; sw[v * 4 + 1] = 1 - wS - wT; sw[v * 4 + 2] = wT;
        }
        g2.deleteAttribute('color'); g2.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
        g2.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g2.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        g2.computeVertexNormals();
        const bm = new THREE.SkinnedMesh(g2, this.bootMat); bm.castShadow = true; bm.frustumCulled = false; bm.name = 'boot' + sd; bm.userData.ids = ids;
        this.root.add(bm); bm.bind(skel, mesh.bindMatrix); this.extras.push(bm); this.bootM.push(bm);
      }
    }
    // garment pieces that stand off the body: a turned-down shirt collar, a hood lying on the shoulders, a fur ruff
    const topW = TOPS[L.top] || TOPS.flannel;
    for (const gg of collarWear(topW, J, pos, codes, n, BONES)) {
      if (!this.wearMat) this.wearMat = bodyMaterial(false, true);
      const wm = new THREE.SkinnedMesh(gg, this.wearMat); wm.castShadow = true; wm.frustumCulled = false; wm.name = 'wear';
      this.root.add(wm); wm.bind(skel, mesh.bindMatrix); this.extras.push(wm);
      const k = gg.attributes.position.count, cd = new Uint8Array(k).fill(gg.userData.code);
      this.parts.push({ g: gg, codes: cd, mask: new THREE.BufferAttribute(new Float32Array(k * 2), 2), near: new Int8Array(k).fill(-1), outc: cd });
    }
    const jh = J.head, onHead = (geo, mat, name) => { geo.translate(-jh[0], -jh[1], -jh[2]); const m = new THREE.Mesh(geo, mat); m.name = name; bones.head.add(m); this.extras.push(m); return m; };
    // eyes and lashes ride the head
    const part = (p, mat) => { const s = SRC.parts[p], gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(bakeMorph(s, w), 3)); if (s.attributes.uv) gg.setAttribute('uv', s.attributes.uv); gg.setIndex(s.index); gg.computeVertexNormals(); return gg; };
    if (!this.eyeMat) { this.eyeMat = eyeMaterial(SRC.eyeTex); this.lashMat = new THREE.MeshLambertMaterial({ color: 0x1c1612, side: THREE.DoubleSide }); this.hairMat = this.mat; }
    if (STYLIZED && !this.accMat.userData.toon) { this.accMat.userData.toon = 1; toonMat(this.accMat, 'acc'); }
    const eg = part('eye', this.eyeMat); eg.computeBoundingBox(); H.eyeFront = eg.boundingBox.max.z;
    if (!STYLIZED) onHead(eg, this.eyeMat, 'eyes');
    else { // the face is painted on the smoothed head: where the eyes, mouth and cheeks go
      let fz = -9; for (let i = 0; i < n; i++) if (Math.abs(pos[i * 3]) < 0.01 && Math.abs(pos[i * 3 + 1] - H.eyeY) < 0.01) fz = Math.max(fz, pos[i * 3 + 2]);
      for (const mt of [this.mat]) { const U = mt.userData.u; U.uEyes.value.set(Math.abs(J.eyeL[0]), H.eyeY + 0.002, fz, 1); U.uMouth.value.set(H.mouthY + 0.002, Math.max(0.014, H.mouthW * 0.75), fz, 1); }
    }
    if (!STYLIZED) onHead(part('lash'), this.lashMat, 'lashes'); // simple faces: no lashes
    // hair: the scalp surface lifted off the head, thinning to nothing at the hairline
    this.hairM = this.buildHair(L, pos, idx, T, mainBone, H, J);
    // strand cards over it: scalp hair, beard and brows (hair.js)
    if (!this.hairCardMat) this.hairCardMat = hairMaterial();
    const browF = new Float32Array(n); for (let i = 0; i < n; i++) browF[i] = mask.getY(i);
    const HC = buildHairCards({ L, pos, nrm: weldedNormals(pos, idx, T), idx, mainBone, BONES, cov: this.cov, brow: browF, H, J });
    const cardMesh = (g, name) => { if (!g) return null; g.translate(-jh[0], -jh[1], -jh[2]); const m = new THREE.Mesh(g, this.hairCardMat); m.name = name; m.castShadow = true; bones.head.add(m); this.extras.push(m); return m; };
    this.cardsM = cardMesh(HC.hair, 'hairCards'); cardMesh(HC.beard, 'beardCards'); if (!STYLIZED) cardMesh(HC.brows, 'browCards'); // stylized brows are painted
    this.tailM = null;
    if (HC.tail) { // ponytail / bun on its own pivot so it can swing
      const pv = new THREE.Vector3(HC.tailAt[0] - jh[0], HC.tailAt[1] - jh[1], HC.tailAt[2] - jh[2]);
      HC.tail.translate(-HC.tailAt[0], -HC.tailAt[1], -HC.tailAt[2]);
      const m = new THREE.Mesh(HC.tail, this.hairCardMat); m.position.copy(pv); m.castShadow = true; m.name = 'tail'; bones.head.add(m); this.extras.push(m); this.tailM = m;
      if (HC.tie) { const tie = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0026, 6, 16), new THREE.MeshLambertMaterial({ color: 0x1a1a1a })); tie.position.set(0, -0.004, -0.012); m.add(tie); }
    }
    // tools ride in the right hand (the character's right is -X)
    this.hand.position.set(0, -0.085, 0.012); this.hand.quaternion.identity(); this.hand.scale.setScalar(STYLIZED ? 1 / HAND_K : 1);
    bones.handR.add(this.hand);
    // sculpted accessories, fitted to this head and back
    let backZ = 9, frontZ = -9;
    for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1]; if (Math.abs(y - (J.chest[1] - 0.06)) < 0.04 && Math.abs(pos[i * 3]) < 0.1 && BONES[mainBone[i]].length < 6) { backZ = Math.min(backZ, pos[i * 3 + 2]); frontZ = Math.max(frontZ, pos[i * 3 + 2]); } }
    const px = Math.abs(J.uarmL[0]) / 0.186, py = (J.neck[1] - J.hips[1]) / (1.46 - 0.97);
    const packFit = (x, y, z) => [x * px, J.hips[1] + (y - 0.97) * py, backZ + (z + 0.11) * (frontZ - backZ) / 0.215];
    const acc = (P, bone, h, colors, name, fit) => {
      if (!P) return null;
      const f = makeField(P.A, P.S, P.post);
      const r = polygonize(f, P.box, h);
      if (!r.idx.length) return null;
      const nv = r.pos.length / 3, col = new Float32Array(nv * 3), ids = new Uint8Array(nv);
      for (let k = 0; k < nv; k++) { const y = r.pos[k * 3 + 1]; f(r.pos[k * 3], y, r.pos[k * 3 + 2]); ids[k] = f.id() || 1; if (P.band && ids[k] === 2 && (y < P.band[0] || y > P.band[1])) ids[k] = 1; }
      const jb = J[bone];
      for (let k = 0; k < nv; k++) { const q = fit(r.pos[k * 3], r.pos[k * 3 + 1], r.pos[k * 3 + 2]); r.pos[k * 3] = q[0] - jb[0]; r.pos[k * 3 + 1] = q[1] - jb[1]; r.pos[k * 3 + 2] = q[2] - jb[2]; }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.BufferAttribute(r.pos, 3));
      gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      gg.setIndex(r.idx); gg.computeVertexNormals();
      const m = new THREE.Mesh(gg, this.accMat); m.castShadow = true; m.userData.ids = ids; m.userData.colors = colors; m.name = name;
      bones[bone].add(m); this.extras.push(m);
      return m;
    };
    const ident = (x, y, z) => [x, y, z];
    this.hatM = acc(hatPrims(L), 'head', 0.005, 'hat', 'hat', headFit);
    this.packM = acc(packPrims(L), 'chest', 0.008, 'pack', 'pack', packFit);
    this.hairX = this.beardX = null; // (the sculpted ponytail / bun / beard blobs are now strand cards)
    void hairExtras; void beardExtras;
    // glasses: frames and lenses in front of the eyes
    this.glasses = null;
    if (L.glasses && L.glasses !== 'none') {
      const gl = new THREE.Group(), frameM = new THREE.MeshLambertMaterial({ color: L.glasses === 'aviators' ? 0xc8a85a : 0x1c1c1c });
      const lensM = new THREE.MeshLambertMaterial({ color: L.glasses === 'round' ? 0xcfe2ee : 0x1a2630, transparent: true, opacity: L.glasses === 'round' ? 0.25 : 0.88 });
      const ex = Math.abs(J.eyeL[0]) + 0.002, depth = H.eyeFront + 0.014 - H.earZ;
      for (const s of [1, -1]) {
        const r = L.glasses === 'round' ? 0.017 : 0.0195;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0016, 6, 20), frameM); rim.position.set(s * ex, 0, 0); if (L.glasses !== 'round') rim.scale.set(1.15, 0.85, 1);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(r, 20), lensM); lens.position.copy(rim.position); lens.scale.copy(rim.scale);
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.0013, 0.0013, depth, 5).rotateX(Math.PI / 2), frameM); arm.position.set(s * (H.halfW + 0.006), 0.004, -depth / 2);
        gl.add(rim, lens, arm);
      }
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(0.0015, 0.0015, ex * 2 - 0.036, 5).rotateZ(Math.PI / 2), frameM); bridge.position.set(0, 0.006, 0.002); gl.add(bridge);
      gl.position.set(0, H.eyeY + 0.003 - J.head[1], H.eyeFront + 0.014 - J.head[2]); bones.head.add(gl); this.glasses = gl; this.extras.push(gl);
    }
  }
  // the hair shell: head triangles inside the hairline, offset along the normal, tapering to zero at the edge
  buildHair(L, pos, idx, T, mainBone, H, J) {
    if (L.hair === 'bald') return null;
    const n = pos.length / 3, hn = weldedNormals(pos, idx, T), cov = this.cov, hc = new Float32Array(T.ng).fill(-1);
    for (let i = 0; i < n; i++) hc[T.grp[i]] = cov[i * 2];
    const st = L.hair, base = st === 'buzz' ? 0.0022 : st === 'curly' ? 0.006 : st === 'short' ? 0.003 : st === 'swept' ? 0.0035 : 0.004;
    const tris = [];
    for (let t = 0; t < idx.length; t += 3) if (Math.max(hc[T.grp[idx[t]]], hc[T.grp[idx[t + 1]]], hc[T.grp[idx[t + 2]]]) > -0.002) tris.push(idx[t], idx[t + 1], idx[t + 2]);
    const used = new Map(), P = [], I = [], C = [];
    for (const v of tris) {
      let k = used.get(T.grp[v]);
      if (k === undefined) {
        k = used.size; used.set(T.grp[v], k); const h = hc[T.grp[v]]; C.push(h, -1);
        const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], u = y - H.eyeY, fr = smooth((z - H.eyeZ + 0.06) / 0.05);
        let th = base * smooth(h / 0.014) + 0.0008;
        if (st === 'swept') th += 0.008 * fr * smooth((u - 0.04) / 0.03) * smooth((H.top - y) / 0.02 + 0.4);
        if (st === 'curly') th += 0.002 * Math.sin(x * 260 + y * 90) * Math.sin(z * 240 - y * 70) * smooth(h / 0.014);
        if (st === 'long') th += 0.003 * smooth((-z + J.head[2]) / 0.05);
        P.push(x + hn[v * 3] * th, y + hn[v * 3 + 1] * th, z + hn[v * 3 + 2] * th);
      }
      I.push(k);
    }
    if (!I.length) return null;
    const gg = new THREE.BufferGeometry(), arr = new Float32Array(P);
    gg.setAttribute('position', new THREE.BufferAttribute(arr, 3)); gg.setAttribute('bpos', new THREE.BufferAttribute(arr.slice(), 3));
    const nc = arr.length / 3;
    gg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nc * 3), 3)); gg.setAttribute('col2', new THREE.BufferAttribute(new Float32Array(nc * 3), 3));
    gg.setAttribute('pat', new THREE.BufferAttribute(new Float32Array(nc).fill(6), 1));
    gg.setAttribute('cov', new THREE.BufferAttribute(new Float32Array(C), 2));
    gg.setIndex(I); gg.computeVertexNormals();
    const jh = J.head; gg.translate(-jh[0], -jh[1], -jh[2]);
    const m = new THREE.Mesh(gg, this.shellMat); m.castShadow = true; m.name = 'hair'; this.B.head.add(m); this.extras.push(m);
    return m;
  }
  recolor(L) {
    if (!this.parts) return;
    const top = TOPS[L.top] || TOPS.flannel, leg = LEGS[L.legs] || LEGS.jeans, boot = BOOTS[L.boots] || BOOTS.hiking;
    const SK = ['#f5d9c4', '#ecc4a4', '#dfab84', '#c99064', '#a8714a', '#865636', '#633d26', '#4a2c1c'];
    const c = h => new THREE.Color(h);
    const skin = c(SK[L.skin] ?? SK[2]), hair = c(L.hairC), lips = skin.clone().lerp(skin.clone().multiply(c('#b86a62')), STYLIZED ? 0.0 : 0.5);
    const jaw = L.beard === 'stubble' ? skin.clone().lerp(hair, 0.3) : hair.clone(), scalp = skin.clone().lerp(hair, 0.35);
    const t1 = c(L.topC), t2 = c(L.topC2), p1 = c(L.legC), p2 = leg.belt && !leg.pockets ? c('#3a2a1e') : c(L.legC2), b1 = c(L.bootC), b2 = c(L.bootC2);
    const sole = boot.light ? c('#e8e4dc') : c('#2a2420'), band = c(L.bandanaC || '#b03028'), fur = c('#d8cbb4');
    // (a tee's ribbed collar and cuffs are its own colour, a shade darker)
    const map = { [SKIN]: [skin, skin, 5], [TOP]: [t1, t2, top.pat], [TOP2]: top.band ? [t1.clone().multiplyScalar(0.82), t1.clone().multiplyScalar(0.82), 0] : [t2, t2, 0], [PANTS]: [p1, p2, leg.pat], [PANTS2]: [p2, p2, 0], [BOOT]: [b1, b1, 0], [BOOT2]: [b2, b2, 0], [SOLE]: [sole, sole, 0],
      [SCALP]: [scalp, scalp, 5], [BROW]: [hair.clone().multiplyScalar(0.8), hair, 0], [LIPS]: [lips, lips, 5], [JAW]: [skin, skin, 5], [BAND]: [band, band, 0], [FUR]: [fur, fur, 0] };
    if (L.legs === 'camo') map[PANTS] = [p1, p2.clone().lerp(c('#4a5a32'), 0.3), 2];
    const tmp = new THREE.Color(), browC = hair.clone().multiplyScalar(0.75);
    for (const { g, codes, mask, near, outc } of this.parts) {
      const col = g.attributes.color.array, col2 = g.attributes.col2.array, pat = g.attributes.pat.array, co = g.attributes.colOut.array;
      for (let v = 0; v < codes.length; v++) {
        const [a, b, p] = map[near[v] >= 0 ? near[v] : codes[v]] || map[SKIN];
        const o = (map[outc[v]] || map[SKIN])[0];
        tmp.copy(a); co[v * 3] = o.r; co[v * 3 + 1] = o.g; co[v * 3 + 2] = o.b;
        if (near[v] < 0 && (codes[v] === SKIN || codes[v] === JAW)) { // soft edges on the painted lips and brows
          const lp = mask.getX(v), br = mask.getY(v);
          if (lp > 0.05) tmp.lerp(lips, Math.min(1, lp * 1.3));
          if (br > 0.05) tmp.lerp(browC, Math.min(0.92, br * 1.2));
        }
        col[v * 3] = tmp.r; col[v * 3 + 1] = tmp.g; col[v * 3 + 2] = tmp.b; col2[v * 3] = b.r; col2[v * 3 + 1] = b.g; col2[v * 3 + 2] = b.b; pat[v] = p;
      }
      g.attributes.color.needsUpdate = g.attributes.col2.needsUpdate = g.attributes.pat.needsUpdate = g.attributes.colOut.needsUpdate = true;
    }
    for (const mt of [this.mat, this.shellMat]) { const U = mt.userData.u; U.uHair.value.copy(hair); U.uScalp.value = L.hair === 'bald' ? 0 : L.hair === 'buzz' ? 0.7 : 0.92; U.uBeard.value = L.beard === 'stubble' ? (STYLIZED ? 0.18 : 0.42) : 1; }
    if (this.hairM) {
      const g = this.hairM.geometry, col = g.attributes.color.array, hc = (L.hair === 'buzz' ? scalp.clone().lerp(hair, 0.75) : hair.clone()).multiplyScalar(0.72);
      for (let v = 0; v < col.length; v += 3) { col[v] = hc.r; col[v + 1] = hc.g; col[v + 2] = hc.b; }
      g.attributes.color.needsUpdate = true;
    }
    if (this.hairCardMat) this.hairCardMat.color.copy(hair).multiplyScalar(1.15);
    for (const bm of this.bootM || []) {
      const ids = bm.userData.ids, arr = bm.geometry.attributes.color.array, lace = boot.light ? c('#eeeae2') : c('#2b2420'), metal = c('#b8b2a4');
      const dk = b1.clone().multiplyScalar(0.58), P = [null, b1, L.boots === 'hiking' || L.boots === 'cowboy' ? dk : b2, sole, L.boots === 'cowboy' ? dk : lace, metal];
      for (let v = 0; v < ids.length; v++) { const cc = P[ids[v]] || b1, k = 0.95 + ((v * 2654435761) % 997) / 997 * 0.07; arr[v * 3] = cc.r * k; arr[v * 3 + 1] = cc.g * k; arr[v * 3 + 2] = cc.b * k; }
      bm.geometry.attributes.color.needsUpdate = true;
    }
    const EY = ['#4a2e18', '#7a5430', '#4f86b8', '#5a8a5a', '#7a8a8a', '#241a14'];
    this.eyeMat.userData.iris.value.set(EY[L.eyes] ?? EY[0]);
    this.mat.userData.u.uEyeC.value.set(EY[L.eyes] ?? EY[0]);
    const pal = { hair: { 1: hair, 2: c('#2a2a2a') }, hat: { 1: c(L.hat === 'blaze' ? '#ff6a12' : L.hatC), 2: c(L.hatC2) }, pack: { 1: c(L.packC), 2: c(L.packC2), 3: c('#9aa0a8') } };
    for (const m of [this.hatM, this.packM, this.hairX, this.beardX]) {
      if (!m) continue;
      const ids = m.userData.ids, Pp = pal[m.userData.colors], arr = m.geometry.attributes.color.array;
      for (let v = 0; v < ids.length; v++) { const cc = Pp[ids[v]] || Pp[1]; const k = 0.94 + ((v * 2654435761) % 997) / 997 * 0.08; arr[v * 3] = cc.r * k; arr[v * 3 + 1] = cc.g * k; arr[v * 3 + 2] = cc.b * k; }
      m.geometry.attributes.color.needsUpdate = true;
    }
  }

  // -------------------------------------------------------------- animation
  // root-space transform of a bone (walks up to the skinned mesh)
  xf(bone, P, Q) {
    const chain = []; for (let b = bone; b && b.isBone; b = b.parent) chain.push(b);
    P.set(0, 0, 0); Q.identity();
    for (let i = chain.length - 1; i >= 0; i--) { const b = chain[i]; P.add(_v.copy(b.position).applyQuaternion(Q)); Q.multiply(b.quaternion); }
  }
  // two-bone IK: aim upper+lower so the end joint reaches `target` (root space), bending toward `pole`
  ik(upper, lower, end, target, pole, restPole) {
    this.xf(upper.parent, _P, _Q);
    const A = _a.copy(upper.position).applyQuaternion(_Q).add(_P);
    const la = lower.userData.rest.length(), lb = end.userData.rest.length();
    const AT = _b.copy(target).sub(A); let dist = AT.length(); const dir = AT.normalize();
    dist = clamp(dist, Math.abs(la - lb) + 0.01, (la + lb) * 0.9995);
    const x = (la * la - lb * lb + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, la * la - x * x));
    const pp = _c.copy(pole).addScaledVector(dir, -pole.dot(dir)); if (pp.lengthSq() < 1e-6) pp.set(0, 0, 1); pp.normalize();
    const K = _d.copy(A).addScaledVector(dir, x).addScaledVector(pp, h), E = _e.copy(A).addScaledVector(dir, dist);
    const q1 = frameQ(_r1.copy(lower.userData.rest).normalize(), restPole, _f.copy(K).sub(A).normalize(), pp, _q1);
    const q2 = frameQ(_r2.copy(end.userData.rest).normalize(), restPole, _g.copy(E).sub(K).normalize(), pp, _q2);
    upper.userData.tq.copy(_Q).invert().multiply(q1);
    lower.userData.tq.copy(q1).invert().multiply(q2);
    return q2;
  }
  // -------------------------------------------------------------- muscles: kick a joint (rad/s, local axes)
  impulse(name, x, y, z) { const b = this.B && this.B[name]; if (!b) return; const w = b.userData.w || (b.userData.w = new THREE.Vector3()); w.x += x; w.y += y; w.z += z; }
  land(v) { this.pel.v -= v; this.impulse('spine', v * 0.9, 0, 0); this.impulse('chest', v * 0.7, 0, 0); this.impulse('neck', -v * 0.5, 0, 0); this.impulse('uarmL', -v * 0.6, 0, v * 0.5); this.impulse('uarmR', -v * 0.6, 0, -v * 0.5); }
  // -------------------------------------------------------------- ragdoll
  jointWorld(name, out) {
    const B = this.B, J = this.J, own = RAG_ON[name];
    if (own === name) return B[name].getWorldPosition(out);
    const j = name === 'eyes' ? EYES(J) : J[name], o = J[own];
    return B[own].localToWorld(out.set(j[0] - o[0], j[1] - o[1], j[2] - o[2]));
  }
  // vel: world velocity of the body (m/s); spin: extra tumble (rad/s about a world axis)
  startRagdoll(vel, spin) {
    if (!this.body) return;
    this.root.updateMatrixWorld(true);
    const J = this.J, P = [], idx = {}, sc = (this.root.scale.y || 1);
    const com = new THREE.Vector3();
    for (const n of RAG_P) { const p = this.jointWorld(n, new THREE.Vector3()); idx[n] = P.length; P.push({ n, p, o: p.clone(), r: RAG_R[n] * sc }); com.add(p); }
    com.divideScalar(P.length);
    const dt = 1 / 60, w = spin || new THREE.Vector3();
    for (const q of P) { const r = _a.copy(q.p).sub(com), v = _b.copy(vel).add(_c.crossVectors(w, r)); q.o.copy(q.p).addScaledVector(v, -dt); }
    const JJ = n => n === 'eyes' ? EYES(J) : J[n];
    const L = (a, b) => { const A = JJ(a), Bq = JJ(b); return Math.hypot(A[0] - Bq[0], A[1] - Bq[1], A[2] - Bq[2]) * sc; };
    const C = [];
    const add = (a, b, k = 1, mn = 1, mx = 1) => { const d = L(a, b); C.push([idx[a], idx[b], d * mn, d * mx, k]); };
    for (const n of RAG_P) { const par = RAG_PARENT[n]; if (par) add(par, n); }
    const rigid = g => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) add(g[i], g[j]); };
    rigid(['hips', 'spine', 'thighL', 'thighR']); rigid(['chest', 'neck', 'clavL', 'clavR', 'uarmL', 'uarmR']);
    rigid(['neck', 'head', 'headTop', 'eyes']); rigid(['footL', 'toesL', 'toesEndL']); rigid(['footR', 'toesR', 'toesEndR']);
    add('farmL', 'handEndL', 1, 0.8, 1); add('farmR', 'handEndR', 1, 0.8, 1); add('shinL', 'toesL', 1, 0.9, 1.04); add('shinR', 'toesR', 1, 0.9, 1.04);
    // the spine bends but doesn't fold, twist or stretch much
    add('hips', 'chest', 0.6, 0.82, 1.02); add('thighL', 'uarmR', 0.4, 0.88, 1.06); add('thighR', 'uarmL', 0.4, 0.88, 1.06); add('spine', 'neck', 0.6, 0.86, 1.02);
    add('chest', 'headTop', 0.7, 0.86, 1.02); add('clavL', 'eyes', 0.5, 0.8, 1.15); add('clavR', 'eyes', 0.5, 0.8, 1.15);
    // knees and elbows can't straighten past straight or close completely; legs don't splay absurdly
    add('thighL', 'footL', 0.8, 0.45, 1); add('thighR', 'footR', 0.8, 0.45, 1); add('uarmL', 'handL', 0.8, 0.3, 1); add('uarmR', 'handR', 0.8, 0.3, 1);
    add('shinL', 'shinR', 0.5, 0.35, 3.2); add('footL', 'footR', 0.3, 0.25, 6);
    this.rag = { P, C, idx, t: 0, still: 0, sc, hook: null };
    this.limp = 1;
    return this.rag;
  }
  ragStep(dt) {
    const R = this.rag; if (!R) return;
    dt = Math.min(dt, 1 / 30); R.t += dt;
    const P = R.P, sub = 3, h = dt / sub, g = -9.81 * h * h; R.hit = 0;
    let vmax = 0;
    for (let s = 0; s < sub; s++) {
      for (const q of P) {
        const vx = (q.p.x - q.o.x) * 0.998, vy = (q.p.y - q.o.y) * 0.998, vz = (q.p.z - q.o.z) * 0.998;
        q.o.copy(q.p); q.p.x += vx; q.p.y += vy + g; q.p.z += vz;
        if (s === sub - 1) vmax = Math.max(vmax, Math.hypot(vx, vy, vz) / h);
      }
      for (let it = 0; it < 6; it++) {
        for (const [a, b, mn, mx, k] of R.C) {
          const A = P[a].p, Bp = P[b].p, dx = Bp.x - A.x, dy = Bp.y - A.y, dz = Bp.z - A.z, d = Math.hypot(dx, dy, dz) || 1e-6;
          const tgt = d < mn ? mn : d > mx ? mx : d; if (tgt === d) continue;
          const f = (d - tgt) / d * 0.5 * k; A.x += dx * f; A.y += dy * f; A.z += dz * f; Bp.x -= dx * f; Bp.y -= dy * f; Bp.z -= dz * f;
        }
        this.hinges(R);
        if (R.hook) R.hook(R, h);
        // the ground: push out, and friction where we touch it
        for (const q of P) {
          const gy = this.ground(q.p.x, q.p.z) + q.r;
          if (q.p.y < gy) {
            const hv = (q.o.y - q.p.y) / h; if (hv > R.hit) R.hit = hv;
            q.p.y = gy;
            const fr = 0.55; q.o.x = lerp(q.o.x, q.p.x, fr); q.o.z = lerp(q.o.z, q.p.z, fr); if (q.o.y < q.p.y) q.o.y = lerp(q.o.y, q.p.y, 0.6);
          }
        }
      }
    }
    R.still = vmax < 0.35 ? R.still + dt : 0;
    this.ragPose();
  }
  // hinge joints: knees bend backward only, elbows forward only
  hinges(R) {
    const P = R.P, I = R.idx, p = n => P[I[n]].p;
    const left = _a.copy(p('thighL')).sub(p('thighR')), up = _b.copy(p('spine')).sub(p('hips')), fwdH = _c.crossVectors(left, up).normalize();
    const cl = _d.copy(p('uarmL')).sub(p('uarmR')), cu = _e.copy(p('neck')).sub(p('chest')), fwdC = _f.crossVectors(cl, cu).normalize();
    for (const [a, m, b, fwd, sgn] of [['thighL', 'shinL', 'footL', fwdH, 1], ['thighR', 'shinR', 'footR', fwdH, 1], ['uarmL', 'farmL', 'handL', fwdC, -1], ['uarmR', 'farmR', 'handR', fwdC, -1]]) {
      const A = p(a), M = p(m), Bq = p(b), ab = _g.copy(Bq).sub(A), l2 = ab.lengthSq() || 1e-6;
      const t = _r1.copy(M).sub(A).dot(ab) / l2, off = _r2.copy(M).sub(A).addScaledVector(ab, -t);
      const s = off.dot(fwd) * sgn;
      if (s < 0.004) M.addScaledVector(fwd, (0.004 - s) * sgn * 0.5);   // push the joint back onto its bending side
    }
    // hips extend only ~30° behind the body: a knee can't swing up over the back
    const upH = _r1.copy(up).normalize();
    for (const k of ['L', 'R']) {
      const H = p('thigh' + k), K = p('shin' + k), v = _r2.copy(K).sub(H), L = v.length() || 1e-6;
      const back = -v.dot(fwdH), lift = v.dot(upH), lim = L * (lift > 0 ? 0.1 : 0.5);
      if (back > lim) K.addScaledVector(fwdH, (back - lim) * 0.8);
    }
  }
  // drive the bones from the particles: each bone's rest frame (direction + side) onto the particles' frame
  ragPose() {
    const R = this.rag, B = this.B, J = this.J, P = R.P, I = R.idx;
    const inv = _m2.copy(B.hips.parent.matrixWorld).invert();
    const S = {}; for (const n of RAG_P) S[n] = P[I[n]].p.clone().applyMatrix4(inv);
    const RJ = n => _v.fromArray(n === 'eyes' ? EYES(J) : J[n]);
    const QR = {};
    const sub = (a, b) => new THREE.Vector3().subVectors(a, b);
    const jv = (a, b) => sub(RJ(a).clone(), RJ(b).clone());
    const leftH0 = jv('thighL', 'thighR'), leftC0 = jv('uarmL', 'uarmR'), leftH = sub(S.thighL, S.thighR), leftC = sub(S.uarmL, S.uarmR);
    const limb = (u0, f0, u1, f1, sgn, fb0, fb1) => { // hinge axis for rest and now
      const a0 = new THREE.Vector3().crossVectors(u0, f0); if (a0.lengthSq() < 1e-4) a0.copy(fb0).multiplyScalar(sgn); a0.normalize();
      const a1 = new THREE.Vector3().crossVectors(u1, f1); a1.addScaledVector(fb1.clone().normalize(), sgn * 0.02 * u1.length() * f1.length()); a1.normalize(); return [a0, a1];
    };
    const frame = (n, from, to, p0, p1) => {
      const d0 = jv(to, from).normalize(), d1 = sub(S[to], S[from]).normalize();
      QR[n] = frameQ(d0, p0, d1, p1, new THREE.Quaternion());
    };
    frame('hips', 'hips', 'spine', leftH0, leftH);
    frame('spine', 'spine', 'chest', leftH0.clone().add(leftC0), leftH.clone().add(leftC));
    frame('chest', 'chest', 'neck', leftC0, leftC);
    frame('neck', 'neck', 'head', leftC0, leftC);
    frame('head', 'head', 'headTop', jv('eyes', 'head'), sub(S.eyes, S.head));
    QR.clavL = QR.clavR = QR.chest;
    for (const k of ['L', 'R']) {
      const [ha0, ha1] = limb(jv('shin' + k, 'thigh' + k), jv('foot' + k, 'shin' + k), sub(S['shin' + k], S['thigh' + k]), sub(S['foot' + k], S['shin' + k]), 1, leftH0, leftH);
      const p = (d, a) => new THREE.Vector3().crossVectors(a, d);
      const legs = [['thigh', 'thigh', 'shin'], ['shin', 'shin', 'foot'], ['foot', 'foot', 'toes']];
      for (const [b, f, t] of legs) { const d0 = jv(t + k, f + k).normalize(), d1 = sub(S[t + k], S[f + k]).normalize(); QR[b + k] = frameQ(d0, p(d0, ha0), d1, p(d1, ha1), new THREE.Quaternion()); }
      QR['toes' + k] = QR['foot' + k];
      const [aa0, aa1] = limb(jv('farm' + k, 'uarm' + k), jv('hand' + k, 'farm' + k), sub(S['farm' + k], S['uarm' + k]), sub(S['hand' + k], S['farm' + k]), -1, leftC0, leftC);
      for (const [b, f, t] of [['uarm', 'uarm', 'farm'], ['farm', 'farm', 'hand'], ['hand', 'hand', 'handEnd']]) { const d0 = jv(t + k, f + k).normalize(), d1 = sub(S[t + k], S[f + k]).normalize(); QR[b + k] = frameQ(d0, p(d0, aa0), d1, p(d1, aa1), new THREE.Quaternion()); }
    }
    B.hips.position.copy(S.hips);
    for (const n of BONES) {
      const par = PARENT[n], q = QR[n] || (par ? QR[par] : new THREE.Quaternion());
      if (!QR[n]) QR[n] = q;
      const local = par ? QR[par].clone().invert().multiply(q) : q.clone();
      B[n].quaternion.copy(local); B[n].userData.tq.copy(local); if (B[n].userData.w) B[n].userData.w.set(0, 0, 0);
    }
  }
  ragCenter(out) { const R = this.rag; return out.copy(R.P[R.idx.hips].p); }
  ragSettled() { const R = this.rag; return !!R && (R.still > 0.7 || R.t > 7); }
  // stand back up: the pose eases from where the body lies to the animated pose, the pelvis rises
  endRagdoll() {
    if (!this.rag) return;
    const B = this.B; this.hipOff = B.hips.position.clone().sub(B.hips.userData.rest);
    this.hipOff.y = Math.min(this.hipOff.y, 0); this.hipOff.x = this.hipOff.z = 0;
    this.rag = null; this.limp = 0; this.getUp = 0.9; this.lastPos = null;
  }
  // On the rock: the wall is ahead at about +z 0.36 m (root space). Each hand and foot sits on a hold; moving cycles
  // the limbs in a cross pattern (left hand with right foot), the reaching hand rising past the head.
  // Rappelling: sitting back in the harness, feet wide on the wall, brake hand low on the rope.
  climbPose(c, T, E, breath) {
    const B = this.B, J = this.J, ph = (c.phase || 0) * Math.PI * 2, hy = B.hips.position.y - J.hips[1];
    const wall = 0.36 + (c.lean || 0) * 0.1;
    if (c.rappel) {
      B.hips.position.z -= 0.18; B.hips.position.y -= 0.22;
      E(T.hips, -0.5, 0, 0); E(T.spine, 0.18, 0, 0); E(T.chest, 0.15, 0, 0); E(T.neck, 0.1, 0.35, 0); E(T.head, 0.35, 0.3, 0);
      for (const [k, s, o] of [['L', 1, 0], ['R', -1, Math.PI]]) {
        const step = Math.sin(ph + o) * 0.1 * (c.moving ? 1 : 0);
        const q2 = this.ik(B['thigh' + k], B['shin' + k], B['foot' + k], _tg.set(s * 0.24, 0.62 + step, wall + 0.2), _p1.set(s * 0.3, 0.6, 1), _rp.set(0, 0, 1));
        B['foot' + k].userData.tq.copy(q2).invert().multiply(_qq.setFromEuler(_eu.set(-0.9, 0, 0)));
      }
      this.ik(B.uarmL, B.farmL, B.handL, _tg.set(0.02, 1.45 + hy, 0.18), _p1.set(1, -1, -0.3), _rp.set(0, 0, -1));
      this.ik(B.uarmR, B.farmR, B.handR, _tg.set(-0.16, 0.86 + hy, -0.08), _p1.set(-1, -0.4, -0.4), _rp.set(0, 0, -1));
      return;
    }
    B.hips.position.z -= 0.02;
    E(T.hips, 0.1, Math.sin(ph) * 0.08, Math.sin(ph) * 0.06); E(T.spine, 0.05 + breath * 0.01, -Math.sin(ph) * 0.06, 0); E(T.chest, 0.04, 0, 0);
    E(T.neck, -0.25, Math.sin(ph) * 0.2, 0); E(T.head, c.look === 'down' ? 0.5 : -0.3, Math.sin(ph) * 0.25, 0);
    const reach = (k, o) => Math.max(0, Math.sin(ph + o));
    for (const [k, s, o] of [['L', 1, 0], ['R', -1, Math.PI]]) {
      // feet: on holds about knee height, the stepping foot high-steps
      const fy = 0.36 + reach(k, o + Math.PI) * 0.22 * (c.moving ? 1 : 0.3), fz = wall - 0.06;
      const q2 = this.ik(B['thigh' + k], B['shin' + k], B['foot' + k], _tg.set(s * 0.2, fy, fz), _p1.set(s * 0.6, 0.2, 1), _rp.set(0, 0, 1));
      B['foot' + k].userData.tq.copy(q2).invert().multiply(_qq.setFromEuler(_eu.set(0.15, 0, 0)));
      // hands: crimping above the shoulders, the reaching hand going high
      const hyk = 1.62 + reach(k, o) * 0.26 * (c.moving ? 1 : 0.35) + hy;
      this.ik(B['uarm' + k], B['farm' + k], B['hand' + k], _tg.set(s * 0.27, hyk, wall - 0.02), _p1.set(s * 1, -1.2, -0.4), _rp.set(0, 0, -1));
      E(T['hand' + k], -0.5, 0, 0);
    }
  }
  // st: { moving, sprint, aiming, tool, dig, fishing, swim, wade, creator, speed, exert, climb }
  update(dt, st) {
    if (!this.body) return;
    const B = this.B, J = this.J, t = (this.t += dt);
    dt = Math.min(dt, 0.05);
    // measure our own motion (the game moves the root directly)
    this.root.updateMatrixWorld();
    const wp = _w.setFromMatrixPosition(this.root.matrixWorld), yaw = this.root.parent ? this.root.parent.rotation.y : 0;
    if (!this.lastPos || wp.distanceTo(this.lastPos) > 3) { this.lastPos = wp.clone(); this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); }
    const nv = _x.copy(wp).sub(this.lastPos).divideScalar(Math.max(dt, 1e-3)); nv.y = 0;
    this.acc.lerp(_y.copy(nv).sub(this.vel).divideScalar(Math.max(dt, 1e-3)), Math.min(1, dt * 6));
    this.vel.lerp(nv, Math.min(1, dt * 12));
    this.lastPos.copy(wp);
    let dy = yaw - this.lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.lastYaw = yaw;
    const turn0 = this.turn; this.turn = lerp(this.turn, dy / Math.max(dt, 1e-3), Math.min(1, dt * 8)); this.turnAcc = lerp(this.turnAcc || 0, (this.turn - turn0) / Math.max(dt, 1e-3), Math.min(1, dt * 10));
    const sc = this.root.scale.y || 1, speed = st.moving ? Math.min(9, this.vel.length() / sc) : 0;
    const sy = Math.sin(yaw), cy = Math.cos(yaw), fwdAcc = (this.acc.x * sy + this.acc.z * cy) / sc, latAcc = (this.acc.x * cy - this.acc.z * sy) / sc;
    // gait parameters
    this.move = lerp(this.move, st.moving && speed > 0.15 ? 1 : 0, Math.min(1, dt * (st.moving ? 4.5 : 3.6)));
    const r = this.run = lerp(this.run, smooth((speed - 2.6) / 2.2), Math.min(1, dt * 3.5));
    const stance = lerp(0.6, 0.36, r);
    let freq = clamp(Math.max(0.85 + speed * 0.16, speed * stance / 0.9), 0.85, 2.9);
    // motion capture: blend walk / jog / run by speed, and stretch cadence and stride
    // together to hit the speed the game is actually moving at
    const MC = ANIM && !st.swim && !st.climb ? ANIM : null, legL = B.shinL.userData.rest.length() + B.footL.userData.rest.length();
    let kz = 1;
    if (MC) {
      const P = this.mp || (this.mp = newPose()), PI = this.mpi || (this.mpi = newPose());
      const a = clamp((speed - 2.6) / 1.4, 0, 1), b2 = clamp((speed - 4.0) / 1.4, 0, 1);
      const W = this.mw || (this.mw = { walk: 1, jog: 0, run: 0 });
      const tw = { walk: 1 - a, jog: a * (1 - b2), run: a * b2 };
      for (const k in W) W[k] = lerp(W[k], tw[k], Math.min(1, dt * 3.2));
      let F = 0, L = 0, ws = 0; for (const k in W) { F += W[k] / MC[k].period; L += W[k] * MC[k].stride * legL; ws += W[k]; }
      F /= ws; L /= ws;
      if (st.moving && speed > 0.15) { const ratio = Math.max(0.35, speed / (L * F)); freq = F * Math.pow(ratio, 0.5); kz = speed / freq / L; } else freq = F;
      clearPose(P); for (const k in W) addClip(P, MC[k], this.phase, W[k] / ws);
      this.idleU = ((this.idleU || Math.random()) + dt / MC.idle.period) % 1;
      clearPose(PI); addClip(PI, MC.idle, this.idleU, 1);
    }
    this.kz = kz;
    if (st.moving) this.phase = (this.phase + freq * dt) % 1;
    const S = Math.min(0.95, speed * stance / freq) * this.move, lift = (lerp(0.07, 0.2, r) + speed * 0.006) * this.move;
    const swim = !!st.swim, dig = st.dig > 0, aim = !!st.aiming, idle = 1 - this.move;
    // breathing & idle glances
    const ex = st.exert || 0; this.bph = (this.bph || 0) + dt * (1.5 + r * this.move * 1.4 + ex * 2.2);
    const breath = Math.sin(this.bph) * (1 + r * this.move + ex * 1.8);
    if ((this.lookT -= dt) < 0) { this.lookT = 1.5 + Math.random() * 3.5; this.lookYaw = st.creator ? (Math.random() - 0.5) * 0.4 : (Math.random() - 0.5) * 1.1 * idle; }
    const T = {}; for (const n of BONES) T[n] = B[n].userData.tq.identity();
    const E = (q, x, y, z, order) => q.setFromEuler(_eu.set(x, y, z, order || 'XYZ'));
    // ---- torso: lean into speed and acceleration, bank into turns, counter-rotate hips and shoulders
    const ph = this.phase * Math.PI * 2;
    const lean = (0.04 + r * 0.16) * this.move + clamp(fwdAcc * 0.012, -0.12, 0.18) + (dig ? 0.3 + Math.sin(st.dig * 9) * 0.12 : 0) + clamp((this.slope || 0) * 0.45, -0.14, 0.22) * (0.4 + 0.6 * this.move);
    const bank = clamp(-this.turn * speed * 0.025 + latAcc * 0.01, -0.22, 0.22);
    const twist = MC ? 0 : Math.sin(ph) * (0.07 + r * 0.08) * this.move;
    E(T.hips, lean * 0.4, twist, bank * 0.5 + Math.sin(ph * 2) * 0.03 * this.move * (1 - r));
    E(T.spine, lean * 0.3 + breath * 0.008, -twist * 0.9, 0);
    E(T.chest, lean * 0.3 - breath * 0.012, -twist * 1.1 + (aim ? 0.35 : 0), bank * 0.4);
    E(T.neck, -lean * 0.45, twist * 0.6 - (aim ? 0.2 : 0), -bank * 0.4);
    E(T.head, -lean * 0.45 + (dig ? 0.2 : 0), this.lookYaw * 0.8 - (aim ? 0.12 : 0) + twist * 0.5, -bank * 0.5);
    if (aim) T.head.multiply(_qq.setFromEuler(_eu.set(0.05, 0, 0)));
    // captured motion under the procedural layer (lean, bank, breathing, glances): idle when standing, the gait when moving
    const mocap = (b, k = 1, ki = k) => {
      poseQ(this.mpi, b, _mq1); if (ki < 1) _mq1.slerp(_qid, 1 - ki);
      poseQ(this.mp, b, _mq2); _mq1.slerp(_mq2, this.move);
      if (k < 1) _mq1.slerp(_qid, 1 - k);
      return _mq1;
    };
    if (MC) for (const b of ['hips', 'spine', 'chest', 'neck', 'head']) T[b].premultiply(b === 'head' || b === 'neck' ? mocap(b, 0.6, 0.15) : mocap(b));
    // clavicles shrug with breath and arm swing
    E(T.clavL, 0, 0, breath * 0.012); E(T.clavR, 0, 0, -breath * 0.012);
    // ---- pelvis height: a spring-damped pelvis that bobs with the gait and drops so the legs can reach
    const bob = MC ? this.move * (this.mp.hip[1] * legL - 0.01 - r * 0.02) : this.move * (r > 0.5 ? -0.035 * Math.cos(ph * 2) - 0.03 : 0.018 * Math.cos(ph * 2) - 0.012);
    let pelTarget = bob - (dig ? 0.14 + Math.sin(st.dig * 9) * 0.05 : 0) - (aim ? 0.03 : 0) - (st.wade > 0.3 ? 0.03 : 0);
    // ---- feet targets in root space, with the ground measured under each foot
    const feet = [];
    for (const [s, k, off] of [[1, 'L', 0], [-1, 'R', 0.5]]) {
      const u = (this.phase + off) % 1, hipJ = J['thigh' + k], an = J['foot' + k];
      let fz, fy, pitch;
      if (u < stance) { const q = u / stance; fz = S / 2 - S * q; fy = 0; pitch = -Math.pow(Math.max(0, q - 0.6) / 0.4, 2) * 0.55 * this.move; }
      else { const q = (u - stance) / (1 - stance); fz = -S / 2 + S * smooth(q) - r * 0.14 * Math.sin(Math.PI * Math.min(1, q * 1.4)) * this.move; fy = lift * Math.sin(Math.PI * q) + r * 0.17 * Math.sin(Math.PI * Math.min(1, q * 1.5)) * this.move; pitch = q < 0.5 ? -0.5 * (1 - q * 2) * this.move : 0.25 * (q - 0.5) * 2 * this.move; }
      // standing: a relaxed stance, staggered when aiming or digging
      if (MC) { // the captured ankle path, stride stretched to the speed
        const P = this.mp, o = k === 'L' ? 0 : 6;
        fz = (P.feet[o + 2] + P.hip[2]) * legL * kz; fy = P.ah[k === 'L' ? 0 : 1] * legL; pitch = 0;
        this.mfx = this.mfx || {}; this.mfx[k] = P.feet[o] * legL;
      }
      const idleZ = aim ? (k === 'L' ? 0.17 : -0.1) : dig ? (k === 'L' ? 0.16 : -0.12) : (k === 'L' ? 0.03 : -0.02);
      const fx0 = lerp(hipJ[0], an[0], 0.3), idleX = fx0 + s * (aim || dig ? 0.04 : 0.012);
      const x = lerp(idleX, fx0 + (MC ? this.mfx[k] * 0.7 : 0), this.move), z = lerp(idleZ, fz + an[2], this.move), y = an[1] + fy * (MC ? this.move : 1);
      // terrain under this foot
      _v.set(x, 0, z).applyMatrix4(this.root.matrixWorld);
      let gh = 0;
      if (!st.creator && !swim) gh = clamp((this.ground(_v.x, _v.z) - wp.y) / sc, -0.45, 0.45);
      // slope under the foot: pitch (toe up on an uphill) and roll, applied while it carries weight
      let sp = 0, sr = 0;
      if (!st.creator && !swim) {
        const fx = Math.sin(yaw), fz = Math.cos(yaw), d1 = 0.14 * sc;
        sp = clamp(Math.atan2(this.ground(_v.x + fx * d1, _v.z + fz * d1) - this.ground(_v.x - fx * d1, _v.z - fz * d1), 2 * d1), -0.5, 0.5);
        sr = clamp(Math.atan2(this.ground(_v.x + fz * d1 * 0.6, _v.z - fx * d1 * 0.6) - this.ground(_v.x - fz * d1 * 0.6, _v.z + fx * d1 * 0.6), 1.2 * d1), -0.4, 0.4);
        this.slope = lerp(this.slope || 0, sp, Math.min(1, dt * 3));
      }
      const plant = MC ? 1 - smooth(fy / 0.05) * this.move : st.moving ? (u < stance ? 1 : clamp(1 - Math.sin(Math.PI * (u - stance) / (1 - stance)) * 2, 0, 1)) : 1;
      feet.push({ k, s, x, y: y + gh, z, pitch, gh, hipJ, sp, sr, plant });
    }
    // drop the pelvis enough that both feet can reach (plus a natural knee bend)
    const legLen = (B.shinL.userData.rest.length() + B.footL.userData.rest.length()) * 0.985;
    for (const f of feet) {
      const hx = f.hipJ[0] - f.x, hz = f.hipJ[2] - f.z + lean * 0.3, reach = Math.sqrt(Math.max(0.01, legLen * legLen - hx * hx - hz * hz));
      pelTarget = Math.min(pelTarget, f.y + reach - f.hipJ[1]);
    }
    if (swim) pelTarget = 0;
    // spring-damper: landings compress, then recover
    const P = this.pel, kS = 220, cS = 26;
    P.v += ((pelTarget - P.y) * kS - P.v * cS) * dt; P.y += P.v * dt;
    if (P.y > pelTarget + 0.002 && P.v > 0) P.y = Math.max(pelTarget, P.y - 0.0); // allow overshoot down only
    B.hips.position.copy(B.hips.userData.rest); B.hips.position.y += Math.min(P.y, pelTarget + 0.01);
    if (MC) B.hips.position.x += (this.mpi.hip[0] * 0.5 * idle + this.mp.hip[0] * 0.6 * this.move) * legL;
    else B.hips.position.x += Math.sin(t * 0.5) * 0.006 * idle; // idle weight shift
    if (this.hipOff) { B.hips.position.add(this.hipOff); this.hipOff.multiplyScalar(Math.max(0, 1 - dt * 3.5)); if (this.hipOff.lengthSq() < 1e-6) this.hipOff = null; }
    // ---- swimming: a horizontal body doing the crawl
    if (swim) {
      B.hips.position.set(0, 0.62, -0.25);
      const k = t * 3.2;
      E(T.hips, 1.32, Math.sin(k) * 0.25, 0); E(T.spine, 0.05, -Math.sin(k) * 0.1, 0); E(T.chest, 0.05, -Math.sin(k) * 0.12, 0);
      E(T.neck, -0.55, Math.max(0, Math.sin(k)) * 0.6, 0); E(T.head, -0.4, 0, 0);
      E(T.uarmR, -k % (Math.PI * 2), 0, -0.15); E(T.uarmL, -(k + Math.PI) % (Math.PI * 2), 0, 0.15);
      E(T.farmR, -0.4 - Math.max(0, Math.sin(k)) * 0.6, 0, 0); E(T.farmL, -0.4 - Math.max(0, Math.sin(k + Math.PI)) * 0.6, 0, 0);
      const kick = Math.sin(t * 9) * 0.32;
      E(T.thighL, kick, 0, 0.03); E(T.thighR, -kick, 0, -0.03); E(T.shinL, 0.2 + Math.max(0, -kick), 0, 0); E(T.shinR, 0.2 + Math.max(0, kick), 0, 0);
      E(T.footL, 0.6, 0, 0); E(T.footR, 0.6, 0, 0);
    } else {
      // ---- legs by IK, knees forward, feet following the ground and rolling heel-to-toe
      for (const f of feet) {
        const th = B['thigh' + f.k], sh = B['shin' + f.k], ft = B['foot' + f.k];
        const pole = _p1.set(f.s * 0.12, 0, 1);
        const q2 = this.ik(th, sh, ft, _tg.set(f.x, f.y, f.z), pole, _rp.set(0, 0, 1));
        _qq.setFromEuler(_eu.set(f.pitch - f.sp * f.plant, 0, f.sr * f.plant));
        if (MC) { // the captured foot's orientation in root space (hips * thigh * shin * foot), on top of the ground's slope
          const P = this.mp; poseQ(P, 'hips', _mq3).multiply(poseQ(P, 'thigh' + f.k, _mq4)).multiply(poseQ(P, 'shin' + f.k, _mq4)).multiply(poseQ(P, 'foot' + f.k, _mq4));
          _mq3.slerp(_qid, 1 - this.move); _qq.multiply(_mq3);
          T['toes' + f.k].copy(poseQ(P, 'toes' + f.k, _mq4)).slerp(_qid, 1 - this.move);
        } else E(T['toes' + f.k], f.pitch < -0.1 ? -f.pitch * 1.4 : 0, 0, 0);
        ft.userData.tq.copy(q2).invert().multiply(_qq);
      }
      // ---- arms: swing opposite the legs, elbows bend more as you run; tool poses on top
      const swing = (0.28 + r * 0.45) * Math.min(1, speed / 2) * this.move, elbow = lerp(0.22, 1.45, r * this.move) + idle * 0.1;
      const sA = Math.sin(ph);
      E(T.uarmL, -sA * swing - r * 0.12, 0, 0.07 + idle * 0.02 + (st.wade > 0.3 ? 0.5 : 0));
      E(T.uarmR, sA * swing - r * 0.12, 0, -0.07 - idle * 0.02 - (st.wade > 0.3 ? 0.5 : 0));
      E(T.farmL, -elbow - Math.max(0, -sA) * 0.3 * this.move, 0, 0); E(T.farmR, -elbow - Math.max(0, sA) * 0.3 * this.move, 0, 0);
      E(T.handL, 0.1, 0, 0); E(T.handR, 0.1, 0, 0);
      if (MC) { // captured arm swing; a touch wider so the hands clear the clothes
        for (const sd of ['L', 'R']) {
          const sg = sd === 'L' ? 1 : -1;
          T['clav' + sd].premultiply(mocap('clav' + sd, 0.7));
          T['uarm' + sd].copy(mocap('uarm' + sd)).premultiply(_qq.setFromEuler(_eu.set(0, 0, sg * (0.06 + (st.wade > 0.3 ? 0.5 : 0)))));
          T['farm' + sd].copy(mocap('farm' + sd));
          T['hand' + sd].copy(mocap('hand' + sd, 0.5));
        }
      }
      if (st.creator) { E(T.uarmL, 0.02, 0, 0.14); E(T.uarmR, -0.02, 0, -0.14); E(T.farmL, -0.15, 0, 0); E(T.farmR, -0.18, 0, 0); }
      const tool = st.tool;
      if (tool === 1 && !aim) { E(T.uarmR, -0.25 + sA * swing * 0.3, 0, -0.12); E(T.farmR, -0.85, 0, 0); E(T.handR, 0.25, 0, 0); }
      if (tool === 2) { if (st.fishing) { E(T.uarmR, -0.95 + Math.sin(t * 3) * 0.04, 0, -0.18); E(T.farmR, -0.45, 0, 0); } else { E(T.uarmR, -0.35 + sA * swing * 0.3, 0, -0.1); E(T.farmR, -0.7, 0, 0); } }
      if (tool === 4 && !dig) { E(T.uarmR, -0.2 + sA * swing * 0.3, 0, -0.1); E(T.farmR, -0.45, 0, 0); }
      if (dig) { const k = Math.sin(st.dig * 9); E(T.uarmR, -0.95 + k * 0.45, 0, -0.15); E(T.farmR, -0.55, 0, 0); E(T.uarmL, -1.0 + k * 0.45, 0, 0.2); E(T.farmL, -0.65, 0, 0); }
      this.aimPose = aim;
    }
    if (st.climb && !swim) this.climbPose(st.climb, T, E, breath);
    // seated: astride a horse (thighs spread, knees bent, hands low on the reins) or sitting in a boat (knees up, paddling)
    if (st.seat && !swim && !st.climb) {
      const pd = st.paddle || 0, ps = Math.sin(t * 3.4), side = st.side || 1;
      B.hips.position.copy(B.hips.userData.rest); this.pel.y = 0; this.pel.v = 0;
      if (st.seat === 'ride') {
        const bounce = Math.sin(t * (st.gait || 0) * 7) * 0.05 * Math.min(1, st.gait || 0);
        E(T.thighL, -0.95, 0, 0.42); E(T.thighR, -0.95, 0, -0.42); E(T.shinL, 1.25 + bounce, 0, 0); E(T.shinR, 1.25 + bounce, 0, 0); E(T.footL, -0.2, 0, 0); E(T.footR, -0.2, 0, 0);
        E(T.spine, 0.05 + bounce * 0.6, 0, 0);
        if (!aim && st.tool !== 2) { E(T.uarmL, -0.45, 0, 0.12); E(T.uarmR, -0.45, 0, -0.12); E(T.farmL, -0.95, 0, 0); E(T.farmR, -0.95, 0, 0); }
      } else {
        E(T.thighL, -1.5, 0, 0.16); E(T.thighR, -1.5, 0, -0.16); E(T.shinL, 1.35, 0, 0); E(T.shinR, 1.35, 0, 0); E(T.footL, -0.1, 0, 0); E(T.footR, -0.1, 0, 0);
        E(T.spine, 0.12, pd ? ps * 0.25 * pd : 0, 0);
        if (pd && !aim && !st.fishing) { E(T.uarmL, -0.75 + ps * 0.45 * side, 0, 0.3); E(T.uarmR, -0.75 - ps * 0.45 * side, 0, -0.3); E(T.farmL, -0.9, 0, 0); E(T.farmR, -0.9, 0, 0); }
        else if (!aim && !st.fishing) { E(T.uarmL, -0.3, 0, 0.2); E(T.uarmR, -0.3, 0, -0.2); E(T.farmL, -0.8, 0, 0); E(T.farmR, -0.8, 0, 0); }
      }
    }
    // ---- ease every bone toward its target (this is the joints' inertia)
    const up = this.getUp > 0 ? (this.getUp -= dt, 1 - smooth(this.getUp / 0.9)) : 1;
    const ease = Math.min(1, dt * lerp(2.5, 16, up));
    for (const n of BONES) {
      const bn = B[n], K = MUSCLE[n];
      if (!K || up < 1) { bn.quaternion.slerp(bn.userData.tq, ease); continue; }
      // a damped angular spring: error -> torque, integrate angular velocity (local frame)
      const w = bn.userData.w || (bn.userData.w = new THREE.Vector3());
      _qe.copy(bn.quaternion).invert().premultiply(bn.userData.tq);   // tq * q^-1
      if (_qe.w < 0) { _qe.x = -_qe.x; _qe.y = -_qe.y; _qe.z = -_qe.z; _qe.w = -_qe.w; }
      const sn = Math.sqrt(_qe.x * _qe.x + _qe.y * _qe.y + _qe.z * _qe.z), ang = 2 * Math.atan2(sn, _qe.w), k = sn > 1e-6 ? ang / sn : 2;
      const st2 = K[0] * (this.limp ? 0.25 : 1), c = 2 * K[1] * Math.sqrt(st2);
      w.x += (_qe.x * k * st2 - w.x * c) * dt; w.y += (_qe.y * k * st2 - w.y * c) * dt; w.z += (_qe.z * k * st2 - w.z * c) * dt;
      const In = INERTIA[n]; if (In && !st.creator && !st.seat && !st.climb && !aim) { // body physics: the joints get thrown by the body's own acceleration
        const fa = clamp(fwdAcc, -9, 9), la = clamp(latAcc, -9, 9), ya = clamp(this.turnAcc || 0, -14, 14);
        w.x += fa * In[0] * dt * 9; w.z -= la * In[1] * dt * 9; w.y += ya * In[2] * dt * 3;
      }
      const wl = w.length(); if (wl > 1e-6) bn.quaternion.premultiply(_qq.setFromAxisAngle(_v.copy(w).divideScalar(wl), wl * dt));
      if (ang > 1.2) bn.quaternion.slerp(bn.userData.tq, 0.5);   // never let a joint lag absurdly
    }
    // ---- aiming: right hand at the cheek-weld grip, rifle level along the facing; left hand under the fore-end
    if (aim && !swim) {
      this.ik(B.uarmR, B.farmR, B.handR, _tg.set(-0.085, J.uarmR[1] - 0.105 + B.hips.position.y - J.hips[1], 0.21), _p1.set(-1, -0.6, -0.3), _rp.set(0, 0, -1));
      B.uarmR.quaternion.copy(B.uarmR.userData.tq); B.farmR.quaternion.copy(B.farmR.userData.tq);
      this.xf(B.farmR, _P, _Q);
      B.handR.quaternion.copy(_Q).invert().multiply(_qq.setFromEuler(_eu.set(-Math.PI / 2, 0, 0)));
      this.ik(B.uarmL, B.farmL, B.handL, _tg.set(-0.075, J.uarmR[1] - 0.125 + B.hips.position.y - J.hips[1], 0.53), _p1.set(1, -1, -0.2), _rp.set(0, 0, -1));
      B.uarmL.quaternion.copy(B.uarmL.userData.tq); B.farmL.quaternion.copy(B.farmL.userData.tq);
      this.xf(B.farmL, _P, _Q);
      B.handL.quaternion.copy(_Q).invert().multiply(_qq.setFromEuler(_eu.set(-Math.PI / 2, 0, Math.PI / 2)));
    }
    // ---- ponytail and long hair sway on a spring driven by head motion
    if (this.hairCardMat) {
      const tl = this.tail, drive = -fwdAcc * 0.004 + (this.move ? Math.sin(ph * 2) * 0.03 * this.move : 0) - speed * 0.004;
      tl.v += (drive - tl.a * 60 - tl.v * 7) * dt; tl.a += tl.v * dt;
      tl.w += ((-latAcc * 0.002 + this.turn * 0.01) - tl.b * 50 - tl.w * 6) * dt; tl.b += tl.w * dt;
      if (this.tailM) { this.tailM.rotation.x = clamp(tl.a, -0.2, 0.2) * (this.look.hair === 'ponytail' ? 2.2 : 0.3); this.tailM.rotation.z = clamp(tl.b, -0.15, 0.15) * 2; }
      this.hairCardMat.userData.u.uSway.value.set(clamp(tl.b, -0.1, 0.1) * 0.5, Math.abs(tl.a) * 0.1, clamp(tl.a, -0.15, 0.15) * 0.6);
    }
  }
}
// rotation that takes basis (d0, p0) onto (d1, p1)
const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _x0 = new THREE.Vector3(), _z0 = new THREE.Vector3(), _x1 = new THREE.Vector3(), _z1 = new THREE.Vector3(), _pp0 = new THREE.Vector3();
function frameQ(d0, p0, d1, p1, out) {
  _pp0.copy(p0).addScaledVector(d0, -p0.dot(d0)).normalize();
  _x0.crossVectors(d0, _pp0); _m0.makeBasis(_x0, d0, _pp0);
  _z1.copy(p1).addScaledVector(d1, -p1.dot(d1)).normalize();
  _x1.crossVectors(d1, _z1); _m1.makeBasis(_x1, d1, _z1);
  _m1.multiply(_m0.transpose());
  return out.setFromRotationMatrix(_m1);
}
const _mq1 = new THREE.Quaternion(), _mq2 = new THREE.Quaternion(), _mq3 = new THREE.Quaternion(), _mq4 = new THREE.Quaternion(), _qid = new THREE.Quaternion();
const _v = new THREE.Vector3(), _P = new THREE.Vector3(), _Q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(),
  _f = new THREE.Vector3(), _g = new THREE.Vector3(), _r1 = new THREE.Vector3(), _r2 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qq = new THREE.Quaternion(),
  _qe = new THREE.Quaternion(), _m2 = new THREE.Matrix4(), _eu = new THREE.Euler(), _w = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _tg = new THREE.Vector3(), _p1 = new THREE.Vector3(), _rp = new THREE.Vector3();
