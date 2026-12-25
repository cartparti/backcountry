// Hair, beards and eyebrows as strand cards: thin tapered ribbons carrying a painted strand texture with alpha.
// Each card grows from a root on the scalp (or jaw, or brow) through a few segments, steered by the hairstyle's
// flow field and by gravity, and pushed back out of the head so the layers lie over each other the way real hair
// does. Roots come from the same signed hairline / beard-line fields the skin shader uses, so the cards and the
// painted scalp underneath always agree, and hats keep working (hair under the crown is simply never grown).
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const STYLIZED = true;
// Soft cel shading shared by everything on a character: light falls off in a short, soft step instead of a long
// realistic gradient, plus a faint rim so figures read clearly against the ground from the overhead camera.
const toonLight = c => c.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
  'float dotNL = smoothstep(-0.35, 0.6, dot( geometryNormal, directLight.direction )) * 0.75 + 0.25 * saturate( dot( geometryNormal, directLight.direction ) );');
export function toonify(sh) {
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <lights_phong_pars_fragment>', toonLight(THREE.ShaderChunk.lights_phong_pars_fragment))
    .replace('#include <lights_lambert_pars_fragment>', toonLight(THREE.ShaderChunk.lights_lambert_pars_fragment))
    .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.0, 0.96, 0.88) * pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0) * 0.1 * diffuseColor.rgb;\n#include <opaque_fragment>');
}
export function toonMat(m, key) { const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); toonify(sh); }; const k = key || m.type; m.customProgramCacheKey = () => 'toon' + k; return m; }
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------------ the strand texture
// A 4x1 atlas of strand clumps (alpha = coverage, grey = per-strand brightness). Cards pick one column.
let TEX = null;
function strandTexture() {
  if (TEX) return TEX;
  const W = 512, Hh = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = Hh;
  const g = cv.getContext('2d'); g.clearRect(0, 0, W, Hh);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // stylized: each column is a few broad, solid locks with a soft sheen down their middle, so hair reads as
  // simple sculpted clumps (like painted miniatures) instead of thousands of realistic strands
  for (let col = 0; col < 4; col++) {
    const x0 = col * 128, locks = 3 + (col % 2);
    for (let k = 0; k < locks; k++) {
      const cx = x0 + 14 + (k + 0.5) / locks * 100 + (rnd() - 0.5) * 8, w = 100 / locks * (0.62 + rnd() * 0.2), len = Hh * (0.8 + rnd() * 0.2), bend = (rnd() - 0.5) * 14;
      const gr = g.createLinearGradient(cx - w, 0, cx + w, 0);
      gr.addColorStop(0, 'rgb(150,150,150)'); gr.addColorStop(0.45, 'rgb(250,250,250)'); gr.addColorStop(0.6, 'rgb(225,225,225)'); gr.addColorStop(1, 'rgb(140,140,140)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(cx - w, 0); g.lineTo(cx + w, 0);
      g.quadraticCurveTo(cx + w * 0.9 + bend, len * 0.6, cx + bend * 1.4, len); g.quadraticCurveTo(cx - w * 0.9 + bend, len * 0.6, cx - w, 0); g.fill();
    }
  }
  if (STYLIZED) { TEX = new THREE.CanvasTexture(cv); TEX.colorSpace = THREE.SRGBColorSpace; TEX.anisotropy = 4; TEX.wrapS = TEX.wrapT = THREE.ClampToEdgeWrapping; return TEX; }
  g.clearRect(0, 0, W, Hh);
  for (let col = 0; col < 4; col++) {
    const x0 = col * 128, n = 150 + col * 10;
    for (let i = 0; i < n; i++) {
      // strands are densest in the middle of the clump and thin to wisps at its edges and tips
      const u = 0.5 + (rnd() + rnd() - 1) * 0.5, x = x0 + 6 + u * 116, len = Hh * (0.55 + rnd() * 0.45);
      const wav = rnd() * 3, ph = rnd() * 6.28, b = 150 + rnd() * 105, a = 0.55 + rnd() * 0.45;
      const gr = g.createLinearGradient(0, 0, 0, len);
      gr.addColorStop(0, `rgba(${b | 0},${b | 0},${b | 0},${a})`); gr.addColorStop(0.75, `rgba(${b | 0},${b | 0},${b | 0},${a * 0.9})`); gr.addColorStop(1, `rgba(${b | 0},${b | 0},${b | 0},0)`);
      g.strokeStyle = gr; g.lineWidth = 1.1 + rnd() * 1.8; g.beginPath();
      for (let y = 0; y <= len; y += 8) { const xx = x + Math.sin(y / Hh * 6 + ph) * wav; y ? g.lineTo(xx, y) : g.moveTo(xx, y); }
      g.stroke();
    }
  }
  TEX = new THREE.CanvasTexture(cv); TEX.colorSpace = THREE.SRGBColorSpace; TEX.anisotropy = 4;
  TEX.wrapS = THREE.ClampToEdgeWrapping; TEX.wrapT = THREE.ClampToEdgeWrapping;
  return TEX;
}

// one material per Human; colour comes from the uniform, lightness and depth from the vertex colours.
// uSway bends long strands (their tips most) for ponytails and loose hair.
export function hairMaterial() {
  const m = new THREE.MeshPhongMaterial({ map: strandTexture(), vertexColors: true, alphaTest: 0.36, side: THREE.DoubleSide, shininess: STYLIZED ? 8 : 20, specular: STYLIZED ? 0x141414 : 0x24221f });
  m.alphaToCoverage = true;
  const U = m.userData.u = { uSway: { value: new THREE.Vector3() } };
  m.onBeforeCompile = sh => {
    sh.uniforms.uSway = U.uSway;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;\nuniform vec3 uSway;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += uSway * sway * sway;');
    if (STYLIZED) toonify(sh);
  };
  m.customProgramCacheKey = () => 'hairCards';
  return m;
}

// ------------------------------------------------------------------ collision with the head
// The skin's vertices on the head, neck and shoulders in a hash grid; distance above the surface is measured
// along the nearest vertex's normal.
function surfaceGrid(pts, nrm) {
  const C = 0.035, map = new Map(), key = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  for (let i = 0; i < pts.length / 3; i++) {
    const k = key(Math.floor(pts[i * 3] / C), Math.floor(pts[i * 3 + 1] / C), Math.floor(pts[i * 3 + 2] / C));
    let a = map.get(k); if (!a) map.set(k, a = []); a.push(i);
  }
  const R = { d: 0, nx: 0, ny: 1, nz: 0 };
  return (x, y, z) => {
    const cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
    let best = 1e9, bi = -1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
      const L = map.get(key(cx + a, cy + b, cz + c)); if (!L) continue;
      for (const i of L) { const dx = x - pts[i * 3], dy = y - pts[i * 3 + 1], dz = z - pts[i * 3 + 2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bi = i; } }
    }
    if (bi < 0) { R.d = 1; return R; }
    R.nx = nrm[bi * 3]; R.ny = nrm[bi * 3 + 1]; R.nz = nrm[bi * 3 + 2];
    R.d = (x - pts[bi * 3]) * R.nx + (y - pts[bi * 3 + 1]) * R.ny + (z - pts[bi * 3 + 2]) * R.nz;
    return R;
  };
}

// ------------------------------------------------------------------ roots
// area-weighted random points on the triangles of a region, with the field value interpolated at each
function sampleRoots(pos, nrm, idx, field, keepTri, count, seed) {
  const tris = [], areas = []; let total = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (!keepTri(a, b, c)) continue;
    const ux = pos[b * 3] - pos[a * 3], uy = pos[b * 3 + 1] - pos[a * 3 + 1], uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const vx = pos[c * 3] - pos[a * 3], vy = pos[c * 3 + 1] - pos[a * 3 + 1], vz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    tris.push(a, b, c); total += ar; areas.push(total);
  }
  const out = []; if (!total) return out;
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < count; k++) {
    const r = rnd() * total; let lo = 0, hi = areas.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    const a = tris[lo * 3], b = tris[lo * 3 + 1], c = tris[lo * 3 + 2];
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
    const f = field[a] * w + field[b] * u + field[c] * v;
    const p = [0, 1, 2].map(i => pos[a * 3 + i] * w + pos[b * 3 + i] * u + pos[c * 3 + i] * v);
    const n = [0, 1, 2].map(i => nrm[a * 3 + i] * w + nrm[b * 3 + i] * u + nrm[c * 3 + i] * v);
    const nl = Math.hypot(n[0], n[1], n[2]) || 1;
    out.push({ p, n: [n[0] / nl, n[1] / nl, n[2] / nl], f, r: rnd(), r2: rnd(), r3: rnd() });
  }
  return out;
}

// ------------------------------------------------------------------ growing cards
class Cards {
  constructor() { this.P = []; this.N = []; this.UV = []; this.C = []; this.S = []; this.I = []; }
  // pts: centre line [[x,y,z]...], ns: surface normal for the flat orientation, w0: root width
  add(pts, ns, w0, col, dark, swayK, wTip = 0.25) {
    const n = pts.length, base = this.P.length / 3, c0 = col * 0.25 + 0.01, c1 = col * 0.25 + 0.24;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let dx = q[0] - o[0], dy = q[1] - o[1], dz = q[2] - o[2]; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      const sn = ns[i] || ns[ns.length - 1];
      let sx = dy * sn[2] - dz * sn[1], sy = dz * sn[0] - dx * sn[2], sz = dx * sn[1] - dy * sn[0]; const sl = Math.hypot(sx, sy, sz) || 1; sx /= sl; sy /= sl; sz /= sl;
      const t = i / (n - 1), w = w0 * (1 - (1 - wTip) * t) / 2;
      // the card's normal: the surface normal, so the hair shades like a smooth volume rather than flat strips
      for (const k of [-1, 1]) {
        this.P.push(p[0] + sx * w * k, p[1] + sy * w * k, p[2] + sz * w * k);
        this.N.push(sn[0], sn[1], sn[2]);
        this.UV.push(k < 0 ? c0 : c1, t);
        const ao = dark * (0.62 + 0.38 * smooth(t * 2.2));
        this.C.push(ao, ao, ao); this.S.push(t * swayK);
      }
      if (i < n - 1) { const a = base + i * 2; this.I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  geometry() {
    if (!this.I.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.UV, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.S, 1));
    g.setIndex(this.I);
    return g;
  }
}

// one strand: a centre line from the root, steered each step by flow(p, t) and gravity, kept `off` above the head
function grow(root, steps, len, flow, opts, surf) {
  const pts = [], ns = [];
  let p = [root.p[0] + root.n[0] * opts.lift, root.p[1] + root.n[1] * opts.lift, root.p[2] + root.n[2] * opts.lift];
  let nc = root.n;
  let d = flow(p, 0, root, nc);
  const seg = len / steps;
  pts.push(p.slice()); ns.push(root.n);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps, f = flow(p, t, root, nc);
    d = [d[0] * (1 - opts.turn) + f[0] * opts.turn, d[1] * (1 - opts.turn) + f[1] * opts.turn - opts.grav * t, d[2] * (1 - opts.turn) + f[2] * opts.turn];
    const dl = Math.hypot(d[0], d[1], d[2]) || 1; d = [d[0] / dl, d[1] / dl, d[2] / dl];
    p = [p[0] + d[0] * seg, p[1] + d[1] * seg, p[2] + d[2] * seg];
    // stay outside the head (and shoulders), lying in layers: deeper roots sit closer
    const S = surf(p[0], p[1], p[2]), want = opts.off(t, root);
    let n = [S.nx, S.ny, S.nz];
    if (S.d < want) { const k = want - S.d; p = [p[0] + S.nx * k, p[1] + S.ny * k, p[2] + S.nz * k]; }
    else if (opts.slack && S.d < 0.1) { const mx = want + opts.slack(t, p); if (S.d > mx) { const k = S.d - mx; p = [p[0] - S.nx * k, p[1] - S.ny * k, p[2] - S.nz * k]; } }
    if (S.d > 0.12) n = ns[ns.length - 1]; else nc = n;
    pts.push(p.slice()); ns.push(n);
  }
  return { pts, ns };
}

const tang = (v, n) => { const k = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; const t = [v[0] - n[0] * k, v[1] - n[1] * k, v[2] - n[2] * k]; const l = Math.hypot(t[0], t[1], t[2]) || 1; return [t[0] / l, t[1] / l, t[2] / l]; };
const norm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ------------------------------------------------------------------ styles
// H: face landmarks (eyeY, eyeZ, top, back, front, halfW, earX, earZ, jawY, mouthTop/Bot/W); J: joints.
export function buildHairCards({ L, pos, nrm, idx, mainBone, BONES, cov, brow, H, J }) {
  const n = pos.length / 3, out = {};
  const bone = i => BONES[mainBone[i]];
  // collision surface: the skin from the shoulders up
  const cp = [], cn = [];
  for (let i = 0; i < n; i++) { const b = bone(i); if (b === 'head' || b === 'neck' || b === 'chest' || b.startsWith('clav') || (b.startsWith('uarm') && pos[i * 3 + 1] > J.chest[1])) { cp.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); cn.push(nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2]); } }
  const surf = surfaceGrid(cp, cn);
  const onHead = i => { const b = bone(i); return b === 'head' || b === 'neck'; };
  const hair = new Float32Array(n), beard = new Float32Array(n);
  for (let i = 0; i < n; i++) { hair[i] = onHead(i) ? cov[i * 2] : -1; beard[i] = onHead(i) ? cov[i * 2 + 1] : -1; }
  const st = L.hair, crown = [0, H.top - 0.035, H.back + 0.05], eyeY = H.eyeY;

  // ---- scalp hair
  if (st !== 'bald') {
    const C = new Cards();
    const cfg = {
      buzz: { count: 1500, len: [0.007, 0.011], steps: 2, w: 0.01, lift: 0.0015, grav: 0, turn: 0.5 },
      short: { count: 1700, len: [0.035, 0.06], steps: 4, w: 0.017, lift: 0.002, grav: 0.05, turn: 0.45 },
      swept: { count: 1700, len: [0.05, 0.11], steps: 6, w: 0.017, lift: 0.002, grav: 0.02, turn: 0.4 },
      curly: { count: 1500, len: [0.045, 0.07], steps: 7, w: 0.016, lift: 0.004, grav: 0.02, turn: 0.55 },
      long: { count: 1900, len: [0.26, 0.36], steps: 12, w: 0.024, lift: 0.002, grav: 0.22, turn: 0.35 },
      ponytail: { count: 1500, len: [0.05, 0.12], steps: 6, w: 0.017, lift: 0.0015, grav: 0.0, turn: 0.55 },
      bun: { count: 1500, len: [0.05, 0.12], steps: 6, w: 0.017, lift: 0.0015, grav: 0.0, turn: 0.55 },
    }[st] || null;
    if (cfg && STYLIZED) { cfg.count = Math.round(cfg.count * 0.42); cfg.w *= 2.1; cfg.lift *= 1.6; } // fewer, broader locks
    if (cfg) {
      const tie = st === 'bun' ? [0, H.top + 0.005, H.back + 0.055] : [0, eyeY + 0.03, H.back - 0.004];
      const roots = sampleRoots(pos, nrm, idx, hair, (a, b, c) => Math.max(hair[a], hair[b], hair[c]) > -0.001 && onHead(a), cfg.count, 1234 + st.length);
      for (const r of roots) {
        if (r.f < 0.0 || r.r3 > smooth(r.f / 0.008) + 0.08) continue; // thin, soft hairline
        const [x, y, z] = r.p, u = y - eyeY, front = smooth((z - (H.eyeZ - 0.07)) / 0.04), top = smooth((u - 0.05) / 0.04);
        let len = cfg.len[0] + (cfg.len[1] - cfg.len[0]) * r.r;
        let flow;
        if (st === 'short' || st === 'buzz' || st === 'curly') {
          // away from the crown whorl, the fringe combed forward and a little to the side
          flow = (p, t, R, nc) => {
            const away = tang([p[0] - crown[0], p[1] - crown[1], p[2] - crown[2]], nc);
            const side = [Math.sign(p[0] || 1) * 0.35, -0.2, 0];
            const v = [away[0] + side[0] * front * 0.4, away[1] + side[1] * (1 - top), away[2]];
            if (st === 'curly') { const a = t * 14 + R.r2 * 6; v[0] += Math.cos(a) * 0.9 + nc[0] * Math.sin(a) * 0.6; v[1] += nc[1] * Math.sin(a) * 0.6; v[2] += Math.sin(a) * 0.9 + nc[2] * Math.sin(a) * 0.6; }
            return norm(v);
          };
          len *= st === 'curly' ? 0.6 + 0.4 * top : st === 'short' ? 0.4 + 0.6 * top : 1;
          if (front > 0.5 && top > 0.5) len *= 1.2;
        } else if (st === 'swept') {
          // the front sweeps up and back, the sides back over the ears
          flow = (p, t, R, nc) => {
            const back = tang([0.12 * Math.sign(p[0] || 1), 0.0, -1], nc), lift = front * Math.max(0, 0.45 - t) * 1.2;
            return norm([back[0] + nc[0] * lift, back[1] + nc[1] * lift - (1 - top) * 0.4, back[2] + nc[2] * lift]);
          };
          len *= 0.45 + 0.75 * front * top + 0.2 * top;
        } else if (st === 'long') {
          // a centre part: away from the parting, then falling
          flow = (p, t, R, nc) => {
            const away = tang([Math.sign(p[0] || (R.r2 - 0.5)) * 0.8, -1.0, (p[2] - (H.eyeZ - 0.06)) * 2], nc);
            return norm([away[0] * (1 - t * 0.5) + (R.p[0] * 9 + Math.sign(p[0] || 1) * 0.25) * t, away[1] - t * 1.6, away[2] * (1 - t * 0.6)]);
          };
          // the front is shorter (framing the face), the back longest
          len *= 0.55 + 0.45 * smooth((H.eyeZ - 0.05 - z) / 0.08);
          if (STYLIZED && Math.abs(x) < H.halfW * 0.8 && z > H.eyeZ - 0.06) len *= 0.35; // keep the broad locks off the face
        } else {
          // pulled back to the tie
          flow = (p, t, R, nc) => tang([tie[0] - p[0], tie[1] - p[1], tie[2] - p[2]], nc);
          len = Math.hypot(tie[0] - x, tie[1] - y, tie[2] - z) * 1.05;
        }
        // layered: each root gets a depth; cards never stray more than a little above their layer
        const layer = (st === 'curly' ? 0.009 : st === 'long' ? 0.005 : st === 'buzz' ? 0.0015 : 0.0035) * (0.3 + 0.7 * r.r2);
        const slack = st === 'long' ? (t, p) => p[1] > eyeY - 0.06 ? 0.003 + t * 0.01 : 1 : st === 'swept' ? (t) => 0.004 + front * top * 0.016 * Math.sin(Math.PI * Math.min(1, t * 1.4)) : st === 'curly' ? () => 0.007 : () => 0.0025;
        const S = grow(r, cfg.steps, len, flow, { lift: cfg.lift, grav: cfg.grav, turn: cfg.turn, off: () => layer, slack }, surf);
        C.add(S.pts, S.ns, cfg.w * (0.8 + r.r2 * 0.5), (r.r * 4) | 0, 0.75 + 0.25 * r.r2, st === 'long' ? 1 : 0, st === 'buzz' ? 0.6 : 0.25);
      }
      // the ponytail itself, or the bun
      if (st === 'ponytail' || st === 'bun') {
        const T = new Cards(); let s2 = 99; const rnd = () => (s2 = (s2 * 16807) % 2147483647) / 2147483647;
        if (st === 'ponytail') {
          for (let k = 0; k < 260; k++) {
            const a = rnd() * 6.283, rr = Math.sqrt(rnd()) * 0.011, len = 0.17 + rnd() * 0.09, pts = [], ns = [];
            for (let i = 0; i <= 8; i++) {
              const t = i / 8, spread = rr * (1 + Math.sin(Math.PI * Math.min(1, t * 1.3)) * 1.4);
              pts.push([tie[0] + Math.cos(a) * spread, tie[1] - t * len + Math.sin(a) * spread * 0.4, tie[2] - 0.012 - t * 0.04 + Math.sin(a) * spread * 0.6 - Math.sin(t * 3) * 0.015]);
              ns.push(norm([Math.cos(a), 0, Math.sin(a)]));
            }
            T.add(pts, ns, 0.016, (rnd() * 4) | 0, 0.8 + rnd() * 0.2, 1, 0.3);
          }
          // the hair tie
          const band = [];
          for (let i = 0; i <= 10; i++) { const a = i / 10 * 6.283; band.push([tie[0] + Math.cos(a) * 0.012, tie[1] + Math.sin(a) * 0.008, tie[2] - 0.01]); }
          out.tie = { pts: band, at: tie };
        } else {
          for (let k = 0; k < 340; k++) {
            const a0 = rnd() * 6.283, el = (rnd() - 0.5) * 2.4, R = 0.032 + rnd() * 0.006, pts = [], ns = [];
            for (let i = 0; i <= 8; i++) {
              const a = a0 + i / 8 * 2.2, ce = Math.cos(el), nn = [Math.cos(a) * ce, Math.sin(el), Math.sin(a) * ce];
              pts.push([tie[0] + nn[0] * R, tie[1] + 0.012 + nn[1] * R * 0.85, tie[2] + nn[2] * R]); ns.push(nn);
            }
            T.add(pts, ns, 0.016, (rnd() * 4) | 0, 0.8 + rnd() * 0.2, 0, 0.6);
          }
        }
        out.tail = T.geometry(); out.tailAt = tie;
      }
      out.hair = C.geometry();
    }
  }

  // ---- beards: short dense cards following the jaw down; the mountain-man beard hangs and gathers at the chin
  const bd = L.beard;
  if (bd && bd !== 'none' && bd !== 'stubble') {
    const C = new Cards();
    const count = bd === 'mustache' ? 420 : bd === 'goatee' ? 650 : bd === 'mountain' ? 1500 : 1300;
    const roots = sampleRoots(pos, nrm, idx, beard, (a, b, c) => Math.max(beard[a], beard[b], beard[c]) > -0.001 && onHead(a), count, 4321);
    const chin = [0, H.jawY - 0.02, H.eyeZ - 0.02];
    for (const r of roots) {
      if (r.f < 0 || r.r3 > smooth(r.f / 0.004) + 0.1) continue;
      const [x, y, z] = r.p, lip = y > H.mouthBot - 0.002 && Math.abs(x) < H.mouthW + 0.012;
      let len, flow, grav = 0.05;
      if (lip) { // mustache: from the philtrum out and down over the lip
        len = 0.012 + r.r * 0.008;
        flow = (p, t, R) => norm([Math.sign(x || 1) * 0.8, -1, 0.15]);
      } else if (bd === 'mountain') {
        const toChin = smooth((H.mouthBot - y) / 0.05);
        len = 0.03 + 0.09 * toChin * (0.6 + r.r * 0.4) + r.r2 * 0.02; grav = 0.6;
        flow = (p, t, R, nc) => norm([(chin[0] - p[0]) * 3, -1.4, (chin[2] + 0.02 - p[2]) * 3 + 0.25]);
      } else {
        len = (bd === 'goatee' ? 0.016 : 0.014) + r.r * 0.008;
        flow = (p, t, R, nc) => tang([-x * 0.3, -1, 0.2], nc);
      }
      const lay = 0.0015 + 0.0035 * r.r2;
      const S = grow(r, bd === 'mountain' ? 6 : 3, len, flow, { lift: 0.001, grav, turn: 0.5, off: () => lay, slack: bd === 'mountain' ? (t, p) => p[1] > H.jawY - 0.01 ? 0.006 + t * 0.02 : 1 : () => 0.002 }, surf);
      C.add(S.pts, S.ns, bd === 'mountain' ? 0.014 : 0.009, (r.r * 4) | 0, 0.7 + 0.3 * r.r2, 0, 0.3);
    }
    out.beard = C.geometry();
  }

  // ---- eyebrows: short fine cards along the painted brow, combed out toward the temples
  if (brow) {
    const C = new Cards();
    const roots = sampleRoots(pos, nrm, idx, brow, (a, b, c) => Math.max(brow[a], brow[b], brow[c]) > 0.3 && onHead(a), 520, 777);
    for (const r of roots) {
      if (r.f < 0.45 || r.r3 > r.f) continue;
      const s = Math.sign(r.p[0] || 1), inner = smooth(1 - (Math.abs(r.p[0]) - 0.01) / 0.03);
      const flow = (p, t, R, nc) => tang([s, 0.25 + inner * 1.2 - t * 0.5, 0], nc);
      const S = grow(r, 2, 0.008 + r.r * 0.004, flow, { lift: 0.0006, grav: 0, turn: 0.6, off: () => 0.0012 }, surf);
      C.add(S.pts, S.ns, 0.0035, (r.r * 4) | 0, 0.75, 0, 0.3);
    }
    out.brows = C.geometry();
  }
  return out;
}
