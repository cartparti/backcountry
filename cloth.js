// Garment drape: clothing that hangs instead of being painted on.
// Each garment region (torso of a top, each sleeve, each trouser leg) is sliced along its axis. Every slice's
// cross-section is replaced by its convex hull (so fabric bridges the spine groove, the cleavage, the small of the
// back and the gaps between muscles), and then each slice may be no narrower than the one above it minus a taper
// (so a loose shirt falls from the chest instead of tucking in at the waist, a sleeve falls from the shoulder and
// a trouser leg falls from the thigh over the calf and the boot). Vertices only ever move outward.
// Works on welded vertex groups (gp: xyz per group) in the bind pose.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// 2D convex hull (monotone chain) of [x, y] points
function hull(P) {
  if (P.length < 3) return P;
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  lo.pop(); up.pop(); return lo.concat(up);
}
// distance from the origin to the hull's edge along direction (dx, dy); 0 if the origin is outside
function rayHull(H, dx, dy) {
  let best = 0;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const t = (a[0] * ey - a[1] * ex) / den, u = (a[0] * dy - a[1] * dx) / den;
    if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t);
  }
  return best;
}

// One tube-like region. sel(q) picks the groups that define the cross-sections, mov(q) the ones that move.
// axis: origin o, unit direction d (the way the fabric falls), side vector e1 (e2 = d x e1).
// s runs along d from 0 to len. taper: how much narrower per metre the fabric may get as it falls.
// fade(s): 0..1 how strongly the drape applies at s (hems, cuffs and shoulders blend out).
function tube(gp, G, sel, mov, o, d, e1, len, taper, fade, disp, NA = 64, ds = 0.012) {
  const e2 = [d[1] * e1[2] - d[2] * e1[1], d[2] * e1[0] - d[0] * e1[2], d[0] * e1[1] - d[1] * e1[0]];
  const NS = Math.max(2, Math.ceil(len / ds)), bins = Array.from({ length: NS }, () => []);
  const loc = q => { const x = gp[q * 3] - o[0], y = gp[q * 3 + 1] - o[1], z = gp[q * 3 + 2] - o[2]; return [x * d[0] + y * d[1] + z * d[2], x * e1[0] + y * e1[1] + z * e1[2], x * e2[0] + y * e2[1] + z * e2[2]]; };
  for (let q = 0; q < G; q++) {
    if (!sel(q)) continue;
    const [s, u, v] = loc(q), k = Math.floor(s / ds);
    if (k >= 0 && k < NS) bins[k].push([u, v]);
  }
  // each slice's centre (the hull's centroid, smoothed along the axis) and its radius in every direction
  const cu = new Float32Array(NS), cv = new Float32Array(NS), has = new Uint8Array(NS);
  for (let k = 0; k < NS; k++) {
    const B = bins[k]; if (B.length < 4) continue;
    let a = 0, b = 0; for (const p of B) { a += p[0]; b += p[1]; } cu[k] = a / B.length; cv[k] = b / B.length; has[k] = 1;
  }
  for (let k = 0; k < NS; k++) if (!has[k]) { let j = k; while (j > 0 && !has[j]) j--; if (!has[j]) { j = k; while (j < NS - 1 && !has[j]) j++; } cu[k] = cu[j]; cv[k] = cv[j]; }
  const su = Float32Array.from(cu), sv = Float32Array.from(cv);
  for (let k = 0; k < NS; k++) { let a = 0, b = 0, c = 0; for (let j = k - 3; j <= k + 3; j++) if (j >= 0 && j < NS) { a += cu[j]; b += cv[j]; c++; } su[k] = a / c; sv[k] = b / c; }
  const R = Array.from({ length: NS }, () => new Float32Array(NA));
  for (let k = 0; k < NS; k++) {
    // a slice and its neighbours, so thin slices still make a closed hull
    const P = [];
    for (let j = k - 1; j <= k + 1; j++) if (j >= 0 && j < NS) for (const p of bins[j]) P.push([p[0] - su[k], p[1] - sv[k]]);
    if (P.length < 4) continue;
    const H = hull(P);
    for (let a = 0; a < NA; a++) { const th = a / NA * Math.PI * 2; R[k][a] = rayHull(H, Math.cos(th), Math.sin(th)); }
  }
  // fall: never narrower than the slice above minus the taper
  for (let k = 1; k < NS; k++) for (let a = 0; a < NA; a++) R[k][a] = Math.max(R[k][a], R[k - 1][a] - taper * ds);
  // light smoothing round each slice so the folds of the hull don't print
  for (let k = 0; k < NS; k++) { const r = R[k], c = Float32Array.from(r); for (let a = 0; a < NA; a++) r[a] = Math.max(c[a], (c[(a + NA - 1) % NA] + c[a] * 2 + c[(a + 1) % NA]) / 4); }
  for (let q = 0; q < G; q++) {
    const mw = +mov(q); if (!mw) continue;
    const [s, u, v] = loc(q), kf = clamp(s / ds - 0.5, 0, NS - 1.001), k = Math.floor(kf), f = kf - k;
    const uu = u - (su[k] * (1 - f) + su[k + 1] * f), vv = v - (sv[k] * (1 - f) + sv[k + 1] * f), r = Math.hypot(uu, vv);
    if (r < 1e-5) continue;
    let th = Math.atan2(vv, uu); if (th < 0) th += Math.PI * 2;
    const af = th / (Math.PI * 2) * NA, a0 = Math.floor(af) % NA, a1 = (a0 + 1) % NA, g = af - Math.floor(af);
    const Rk = (R[k][a0] * (1 - g) + R[k][a1] * g) * (1 - f) + (R[k + 1][a0] * (1 - g) + R[k + 1][a1] * g) * f;
    const w = fade(s) * mw, nr = Math.max(r, r + (Rk - r) * w), dr = nr - r;
    if (dr <= 1e-5) continue;
    const ku = uu / r * dr, kv = vv / r * dr;
    gp[q * 3] += e1[0] * ku + e2[0] * kv; gp[q * 3 + 1] += e1[1] * ku + e2[1] * kv; gp[q * 3 + 2] += e1[2] * ku + e2[2] * kv;
    disp[q] = Math.max(disp[q], dr);
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const orth = (v, d) => { const k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return nrm([v[0] - d[0] * k, v[1] - d[1] * k, v[2] - d[2] * k]); };

// gk: per-group garment kind ('top', 'pants' or ''), gb: per-group bone name. Returns per-group drape distance.
export function drape({ gp, G, gk, gb, J, top, legs, hemY }) {
  const disp = new Float32Array(G);
  const torsoB = b => b === 'hips' || b === 'spine' || b === 'chest';
  // ---- the top's body: from the armpits down past the hem
  if (top) {
    const yA = Math.min(J.uarmL[1], J.uarmR[1]) - 0.03, yB = hemY - 0.02, loose = top.loose;
    const o = [0, yA, 0], len = yA - yB;
    tube(gp, G, q => torsoB(gb[q]) && gp[q * 3 + 1] < yA + 0.03, q => (torsoB(gb[q]) || gb[q].startsWith('thigh')) && gp[q * 3 + 1] < yA + 0.04 ? (gk[q] === 'top' ? 1 : gk[q] === 'pants' ? 1 - smooth((hemY - gp[q * 3 + 1]) / 0.06) : 0) : 0,
      o, [0, -1, 0], [1, 0, 0], len, 1.1 - loose, s => smooth((s + 0.03) / 0.07) * (1 - smooth((s - len + 0.01) / 0.03) * 0.6), disp, 72);
    // sleeves: fall from the shoulder to the cuff
    for (const sd of ['L', 'R']) {
      const a = J['uarm' + sd], h = J['hand' + sd], d = nrm(sub(h, a)), L2 = Math.hypot(...sub(h, a)) * top.sleeve;
      if (L2 < 0.05) continue;
      const armB = b => b === 'uarm' + sd || b === 'farm' + sd;
      tube(gp, G, q => armB(gb[q]), q => gk[q] === 'top' && armB(gb[q]), a, d, orth([0, 0, 1], d), L2 + 0.02, 0.9 - loose * 0.7,
        s => smooth((s - 0.02) / 0.06) * (1 - smooth((s - L2 + 0.05) / 0.05) * (top.cuff ? 0.75 : 0.35)), disp, 40);
    }
  }
  // ---- trouser legs: fall from the thigh over the knee and the boot top
  if (legs && !legs.short) {
    for (const sd of ['L', 'R']) {
      const a = J['thigh' + sd], f = J['foot' + sd], d = nrm(sub(f, a)), L2 = Math.hypot(...sub(f, a));
      const legB = b => b === 'thigh' + sd || b === 'shin' + sd;
      tube(gp, G, q => legB(gb[q]) && gp[q * 3 + 1] < a[1] - 0.06, q => gk[q] === 'pants' && legB(gb[q]), a, d, orth([0, 0, 1], d), L2, 1 - legs.loose,
        s => smooth((s - 0.08) / 0.08), disp, 40);
    }
  }
  return disp;
}
