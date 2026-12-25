// buildings.js: every structure in the world, built at real-world scale from real construction: stem walls,
// lap siding and log courses with corner notches, framed windows with sills and mullions, panelled doors,
// porches with posts, brackets, railings and steps, standing-seam metal and shingle roofs with fascia and
// ridge caps, stone chimneys, adobe with vigas and canales, corrugated steel, timber headframes.
//
// Each building is merged into a few meshes (one vertex-coloured body, one glass, one sign) so a whole
// outpost is a handful of draw calls. Vertex colours carry per-board variation and baked contact shading
// (darker where walls meet the ground and on undersides), which is most of what makes them read as "made".
// Windows glow warm after dark: the game sets uGlow on the glass material.
//
// Scale: 1 unit = 1 m. A door is 0.9 × 2.1 m, ceilings 2.7 m, a step 0.18 m, a railing 0.95 m.
// Every model stands on y = 0 with its front (door) facing +z; its foundation reaches below 0 so it sits on slopes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const jr = (a, b) => a + rnd() * (b - a);
const C = new THREE.Color(), C2 = new THREE.Color();

// ------------------------------------------------------------------ the kit
class Kit {
  constructor(s = 1) { seed = s; this.body = []; this.glass = []; this.signs = []; this.stack = [new THREE.Matrix4()]; this.ao = true; }
  get M() { return this.stack[this.stack.length - 1]; }
  // run fn with a local frame at (x, y, z) turned ry (and optionally rx, rz)
  at(x, y, z, ry, fn, rx = 0, rz = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1));
    this.stack.push(this.M.clone().multiply(m)); fn(); this.stack.pop();
  }
  _add(list, g, col, m, jit) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv'); if (g.attributes.uv2) g.deleteAttribute('uv2');
    g.applyMatrix4(m ? this.M.clone().multiply(m) : this.M);
    const n = g.attributes.position.count, col3 = new Float32Array(n * 3);
    C.set(col); if (jit) C.offsetHSL(jr(-0.01, 0.01), jr(-jit, jit) * 0.6, jr(-jit, jit));
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < n; i++) {
      let k = 1;
      if (this.ao && list === this.body) {
        const y = P[i * 3 + 1];
        k *= 0.6 + 0.4 * clamp((y + 0.2) / 1.4, 0, 1);          // contact shade near the ground
        if (N[i * 3 + 1] < -0.6) k *= 0.72;                        // undersides: soffits, eaves, beams
      }
      col3[i * 3] = C.r * k; col3[i * 3 + 1] = C.g * k; col3[i * 3 + 2] = C.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col3, 3));
    list.push(g); return g;
  }
  static tm(x, y, z, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)); }
  // a box by its centre
  box(w, h, d, x, y, z, col, o = {}) { return this._add(o.glass ? this.glass : this.body, new THREE.BoxGeometry(w, h, d), col, Kit.tm(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.jit ?? 0.03); }
  // a box by its base (y is the bottom)
  slab(w, h, d, x, y, z, col, o = {}) { return this.box(w, h, d, x, y + h / 2, z, col, o); }
  rbox(w, h, d, r, x, y, z, col, o = {}) { return this._add(this.body, new RoundedBoxGeometry(w, h, d, o.seg || 2, Math.min(r, w / 2, h / 2, d / 2) * 0.999), col, Kit.tm(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.jit ?? 0.03); }
  cyl(rt, rb, h, x, y, z, col, o = {}) { return this._add(this.body, new THREE.CylinderGeometry(rt, rb, h, o.seg || 8, 1, !!o.open), col, Kit.tm(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), o.jit ?? 0.04); }
  sphere(r, x, y, z, col, o = {}) { const g = new THREE.SphereGeometry(r, o.seg || 10, o.seg2 || 7, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI); return this._add(this.body, g, col, Kit.tm(x, y, z, 0, 0, 0).scale(new THREE.Vector3(o.sx || 1, o.sy || 1, o.sz || 1)), o.jit ?? 0.04); }
  // a square beam from p to q
  beam(p, q, w, h, col, o = {}) {
    const a = new THREE.Vector3(...p), b = new THREE.Vector3(...q), d = b.clone().sub(a), L = d.length(); if (L < 1e-4) return;
    const g = o.round ? new THREE.CylinderGeometry(w / 2, w / 2, L, o.seg || 7, 1) : new THREE.BoxGeometry(w, L, h);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), quat, new THREE.Vector3(1, 1, 1));
    return this._add(this.body, g, col, m, o.jit ?? 0.04);
  }
  // an extruded 2D outline (points in x/y), depth along z, centred on z
  prism(pts, depth, z, col, o = {}) {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.translate(0, 0, z - depth / 2);
    return this._add(o.glass ? this.glass : this.body, g, col, null, o.jit ?? 0.03);
  }
  sign(text, w, h, x, y, z, o = {}) {
    const cv = document.createElement('canvas'), R = 128, W = Math.round(R * w / h * 2) || 256; cv.width = Math.min(2048, W); cv.height = R * 2;
    const g = cv.getContext('2d');
    g.fillStyle = o.bg || '#5a3a22'; g.fillRect(0, 0, cv.width, cv.height);
    // wood grain
    if (!o.flat) for (let i = 0; i < 60; i++) { g.strokeStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.06})`; g.lineWidth = 1 + Math.random() * 3; const yy = Math.random() * cv.height; g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(cv.width * 0.3, yy + jr(-8, 8), cv.width * 0.6, yy + jr(-8, 8), cv.width, yy + jr(-6, 6)); g.stroke(); }
    g.strokeStyle = o.edge || 'rgba(0,0,0,.35)'; g.lineWidth = 10; g.strokeRect(8, 8, cv.width - 16, cv.height - 16);
    g.fillStyle = o.fg || '#f0dca8'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = String(text).split('\n'); let fs = Math.floor(cv.height * (lines.length > 1 ? 0.34 : 0.5));
    g.font = `${o.weight || 800} ${fs}px ${o.font || 'Georgia, "Times New Roman", serif'}`;
    while (lines.some(l => g.measureText(l).width > cv.width * 0.9) && fs > 10) { fs -= 2; g.font = `${o.weight || 800} ${fs}px ${o.font || 'Georgia, serif'}`; }
    lines.forEach((l, i) => { const yy = cv.height / 2 + (i - (lines.length - 1) / 2) * fs * 1.1; if (!o.flat) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText(l, cv.width / 2 + 3, yy + 3); } g.fillStyle = o.fg || '#f0dca8'; g.fillText(l, cv.width / 2, yy); });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: t, emissive: o.glow ? 0xffffff : 0x000000, emissiveMap: o.glow ? t : null, emissiveIntensity: o.glow ? 0.0 : 0 }));
    m.applyMatrix4(this.M.clone().multiply(Kit.tm(x, y, z, 0, o.ry || 0, 0))); m.userData.glow = !!o.glow;
    this.signs.push(m); return m;
  }
  // ---------------------------------------------------------------- assemblies (all in the current frame, facing +z)
  // a window in a wall whose outer face is at z = 0: frame, sill, mullions, glass, optional shutters
  window(w, h, x, y, o = {}) {
    const fr = o.frame || '#efe6d4', t = 0.08, d = o.depth || 0.14;
    this.box(w, h, 0.04, x, y + h / 2, -0.04, '#20262a', { glass: true, jit: 0 });
    this.box(w + t * 2, t, d, x, y + h + t / 2, 0.02, fr); this.box(t, h, d, x - w / 2 - t / 2, y + h / 2, 0.02, fr); this.box(t, h, d, x + w / 2 + t / 2, y + h / 2, 0.02, fr);
    this.box(w + t * 2 + 0.12, 0.06, d + 0.1, x, y - 0.03, 0.06, fr); // sill
    if (o.head !== false) this.box(w + t * 2 + 0.16, 0.1, d + 0.04, x, y + h + t + 0.05, 0.04, fr); // head trim
    const mx = o.mx ?? (w > 1.1 ? 1 : 0), my = o.my ?? 1;
    for (let i = 1; i <= mx; i++) this.box(0.04, h, 0.05, x - w / 2 + w * i / (mx + 1), y + h / 2, 0.0, fr, { jit: 0 });
    for (let i = 1; i <= my; i++) this.box(w, 0.04, 0.05, x, y + h * i / (my + 1), 0.0, fr, { jit: 0 });
    if (o.shutters) for (const s of [-1, 1]) { const sx = x + s * (w / 2 + t + 0.02 + w * 0.26); this.box(w * 0.5, h + 0.06, 0.04, sx, y + h / 2, 0.05, o.shutters); for (let k = 0; k < 5; k++) this.box(w * 0.42, 0.03, 0.02, sx, y + 0.12 + k * (h - 0.2) / 4, 0.08, o.shutters, { jit: 0.06 }); }
  }
  // a door in a wall whose outer face is at z = 0
  door(w, h, x, y, o = {}) {
    const fr = o.frame || '#efe6d4', col = o.color || '#6a3a22';
    this.box(w, h, 0.06, x, y + h / 2, -0.03, col);
    if (o.glassTop) { this.box(w * 0.7, h * 0.32, 0.03, x, y + h * 0.72, 0.005, '#20262a', { glass: true, jit: 0 }); this.box(w * 0.7, 0.04, 0.05, x, y + h * 0.72, 0.01, col, { jit: 0 }); }
    else this.box(w * 0.7, h * 0.3, 0.03, x, y + h * 0.7, 0.01, col, { jit: 0.06 });
    this.box(w * 0.7, h * 0.34, 0.03, x, y + h * 0.27, 0.01, col, { jit: 0.06 }); // panels
    this.box(0.05, 0.05, 0.08, x + w * 0.38, y + 1.0, 0.04, o.knob || '#c8a050', { jit: 0 });
    this.box(w + 0.16, 0.1, 0.14, x, y + h + 0.05, 0.03, fr); this.box(0.08, h, 0.14, x - w / 2 - 0.04, y + h / 2, 0.03, fr); this.box(0.08, h, 0.14, x + w / 2 + 0.04, y + h / 2, 0.03, fr);
  }
  // lap siding on a wall from x0..x1, y0..y1, outer face at z = 0
  siding(x0, x1, y0, y1, col, o = {}) {
    const b = o.board || 0.2, n = Math.ceil((y1 - y0) / b);
    for (let i = 0; i < n; i++) { const y = y0 + i * b, h = Math.min(b + 0.02, y1 - y); this.box(x1 - x0, h, 0.05, (x0 + x1) / 2, y + h / 2, -0.02 + (i % 2) * 0.004, col, { rx: -0.05, jit: o.jit ?? 0.05 }); }
    this.box(x1 - x0 - 0.02, y1 - y0, 0.1, (x0 + x1) / 2, (y0 + y1) / 2, -0.09, col, { jit: 0 }); // sheathing behind
  }
  // board and batten from x0..x1
  battens(x0, x1, y0, y1, col, o = {}) {
    this.box(x1 - x0, y1 - y0, 0.06, (x0 + x1) / 2, (y0 + y1) / 2, -0.03, col, { jit: 0.03 });
    for (let x = x0 + 0.3; x < x1 - 0.1; x += o.step || 0.42) this.box(0.06, y1 - y0, 0.03, x, (y0 + y1) / 2, 0.012, col, { jit: o.jit ?? 0.07 });
  }
  // a log wall along x from x0..x1, rounded logs with notched, overhanging ends
  logs(x0, x1, y0, y1, col, o = {}) {
    const r = o.r || 0.16, n = Math.floor((y1 - y0) / (r * 1.8)), ov = o.over ?? 0.3;
    for (let i = 0; i < n; i++) { const y = y0 + r + i * r * 1.8; this.beam([x0 - ov, y, 0], [x1 + ov, y, 0], r * 2, 0, col, { round: true, seg: 8, jit: o.jit ?? 0.06 }); }
    this.box(x1 - x0, y1 - y0, r * 1.2, (x0 + x1) / 2, (y0 + y1) / 2, 0, o.chink || '#d8ccb0', { jit: 0 }); // chinking between logs
  }
  // a gable roof: ridge along x, from wall plate height y0 at z = ±d/2, pitch k (rise/run), overhang ov
  gable(w, d, y0, k, ov, col, o = {}) {
    const run = d / 2 + ov, rise = run * k, ang = Math.atan(k), slope = Math.hypot(run, rise), t = o.t || 0.12, yR = y0 + (d / 2) * k;
    for (const s of [-1, 1]) {
      // a frame lying in the roof plane: local z runs down the slope from the ridge, y is out of the roof
      this.at(0, yR + t / 2 / Math.cos(ang), 0, 0, () => {
        this.box(w + ov * 2, t, slope, 0, 0, s * slope / 2, col, { jit: 0.02 });
        if (o.seams) for (let x = -w / 2 - ov + 0.25; x < w / 2 + ov; x += o.seams) this.box(0.035, 0.05, slope, x, t / 2 + 0.025, s * slope / 2, o.seamCol || col, { jit: 0 });
        if (o.shingles) for (let r2 = 0.2; r2 < slope; r2 += 0.3) this.box(w + ov * 2, 0.04, 0.34, 0, t / 2 + 0.02, s * r2, o.shingles, { rx: s * 0.05, jit: 0.08 });
        this.box(w + ov * 2, 0.24, 0.05, 0, -0.05, s * (slope + 0.02), o.fascia || '#efe6d4', { jit: 0 }); // fascia at the eave
      }, s * ang);
    }
    this.box(w + ov * 2 + 0.04, 0.12, 0.34, 0, yR + t + 0.03, 0, o.ridge || col, { jit: 0 }); // ridge cap
    // gable ends: triangle infill plus barge boards
    for (const s of [-1, 1]) {
      this.at(s * w / 2, 0, 0, s * Math.PI / 2, () => {
        const pts = [[-d / 2, y0], [d / 2, y0], [0, yR]];
        if (o.gableFill !== false) this.prism(pts, 0.1, -0.05, o.gable || o.wall || '#8a6a48');
        if (o.gableBattens) for (let x = -d / 2 + 0.3; x < d / 2; x += 0.42) { const top = yR - Math.abs(x) * k; this.box(0.06, top - y0, 0.03, x, (y0 + top) / 2, 0.02, o.gableBattens, { jit: 0.06 }); }
      });
      this.at(s * (w / 2 + ov - 0.03), 0, 0, 0, () => { for (const z2 of [-1, 1]) this.beam([0, y0 - ov * k - 0.05, z2 * (d / 2 + ov)], [0, yR + 0.06, 0], 0.06, 0.26, o.fascia || '#efe6d4', { jit: 0 }); });
    }
    return yR;
  }
  // a stone chimney from y0 to y1
  chimney(x, z, w, y0, y1, col) {
    for (let y = y0; y < y1; y += 0.26) for (let i = 0; i < 3; i++) { const sw = w / 3; this.box(sw * jr(0.92, 1.12), 0.24, w * jr(0.95, 1.08), x - w / 2 + sw * (i + 0.5) + jr(-0.03, 0.03), y + 0.12, z, col, { jit: 0.12 }); }
    this.box(w + 0.12, 0.12, w + 0.12, x, y1 + 0.06, z, '#7a746c'); this.box(w * 0.4, 0.3, w * 0.4, x, y1 + 0.27, z, '#3a3632');
  }
  // a porch deck in front of the wall, with posts, railing and steps
  porch(x0, x1, depth, h, o = {}) {
    const deck = o.deck || '#8a6440', post = o.post || '#efe6d4';
    for (let z = 0.08; z < depth; z += 0.15) this.slab(x1 - x0, 0.05, 0.13, (x0 + x1) / 2, h - 0.05, z + 0.07, deck, { jit: 0.07 });
    this.slab(x1 - x0, h - 0.05, 0.2, (x0 + x1) / 2, -0.4, depth - 0.1, o.skirt || '#5a4030'); // rim joist and skirt
    for (const sx of [x0, x1]) this.slab(0.2, h - 0.05, depth, sx + (sx === x0 ? 0.1 : -0.1), -0.4, depth / 2, o.skirt || '#5a4030');
    const posts = o.posts || 4, sw = o.steps ?? 1.6;
    for (let i = 0; i < posts; i++) {
      const px = x0 + 0.15 + (x1 - x0 - 0.3) * i / (posts - 1);
      this.slab(0.18, o.postH || 2.6, 0.18, px, h, depth - 0.15, post);
      if (o.brackets !== false) for (const s of [-1, 1]) if ((s < 0 && i > 0) || (s > 0 && i < posts - 1)) this.beam([px + s * 0.09, h + (o.postH || 2.6) - 0.55, depth - 0.15], [px + s * 0.5, h + (o.postH || 2.6) - 0.05, depth - 0.15], 0.07, 0.07, post, { jit: 0 });
    }
    this.slab(x1 - x0, 0.24, 0.2, (x0 + x1) / 2, h + (o.postH || 2.6) - 0.02, depth - 0.15, post); // beam
    // railings either side of the steps
    if (o.rail !== false) {
      const segs = [[x0 + 0.15, -sw / 2], [sw / 2, x1 - 0.15]];
      for (const [a, b] of segs) {
        if (b - a < 0.3) continue;
        this.slab(b - a, 0.06, 0.1, (a + b) / 2, h + 0.92, depth - 0.15, post); this.slab(b - a, 0.05, 0.06, (a + b) / 2, h + 0.1, depth - 0.15, post);
        for (let x = a + 0.12; x < b; x += 0.13) this.slab(0.04, 0.82, 0.04, x, h + 0.12, depth - 0.15, post, { jit: 0 });
      }
    }
    // steps down to the ground
    const ns = Math.max(1, Math.round((h + 0.2) / 0.18));
    for (let i = 0; i < ns; i++) this.slab(sw, h - i * (h / ns), 0.3, 0, -0.4 + 0, depth + 0.15 + i * 0.3, deck, { jit: 0.05 });
  }
  // build the meshes: body, glass, signs
  build(name, mats) {
    const g = new THREE.Group(); g.name = name;
    if (this.body.length) { const m = new THREE.Mesh(mergeGeometries(this.body), mats.body); m.castShadow = m.receiveShadow = true; m.name = name; g.add(m); }
    if (this.glass.length) { const m = new THREE.Mesh(mergeGeometries(this.glass), mats.glass); m.name = name + ':glass'; g.add(m); }
    for (const s of this.signs) { s.castShadow = true; g.add(s); }
    g.userData.signs = this.signs;
    return g;
  }
}

// ------------------------------------------------------------------ materials
export function buildingMaterials(skyU) {
  const body = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glass = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 110, specular: 0x9aa8b4, emissive: 0xffb860, emissiveIntensity: 0 });
  glass.userData.u = { uGlow: { value: 0 } };
  glass.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, glass.userData.u); if (skyU) sh.uniforms.uSkyC = skyU;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;\nuniform vec3 uSkyC;')
      .replace('#include <opaque_fragment>', `{
  vec3 V = normalize(vViewPosition), N = normalize(normal);
  vec3 Rw = inverseTransformDirection(reflect(-V, N), viewMatrix);
  float fr = 0.08 + 0.92 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 env = mix(vec3(0.18, 0.15, 0.12), uSkyC * 1.1, smoothstep(-0.1, 0.3, Rw.y));
  // lit rooms: a warm glow that varies window to window
  float var = fract(sin(dot(floor(vViewPosition.xz * 0.0 + gl_FragCoord.xy * 0.0) + floor(vColor.rgb * 400.0).xy, vec2(12.9898, 78.233))) * 43758.5);
  outgoingLight = outgoingLight * 0.5 + env * (0.45 * fr + 0.06) * (1.0 - uGlow * 0.6) + vec3(1.0, 0.68, 0.36) * uGlow * 1.6;
}
#include <opaque_fragment>`);
  };
  glass.customProgramCacheKey = () => 'bldGlass';
  return { body, glass };
}

// ------------------------------------------------------------------ the buildings
// Juniper Basin ranger station: a single-storey timber station with a deep front porch
function rangerStation(K, o) {
  const W = 12, D = 8, F = 0.5, H = 2.9, wall = '#9a7650', trim = '#efe6d4', roof = '#3d5a44';
  K.slab(W + 0.3, F + 0.6, D + 0.3, 0, -0.6, 0, '#9a968e'); // concrete stem wall
  // four walls of lap siding with corner boards
  K.at(0, 0, D / 2, 0, () => { K.siding(-W / 2, W / 2, F, F + H, wall); K.door(1.0, 2.15, -0.55, F, { glassTop: true, color: '#3d5a44' }); K.door(1.0, 2.15, 0.55, F, { glassTop: true, color: '#3d5a44' }); for (const x of [-4, -2.3, 2.3, 4]) K.window(1.1, 1.3, x, F + 0.95, { mx: 1, my: 1 }); });
  K.at(0, 0, -D / 2, Math.PI, () => { K.siding(-W / 2, W / 2, F, F + H, wall); for (const x of [-3.5, 0, 3.5]) K.window(1.1, 1.2, x, F + 1.05); });
  K.at(W / 2, 0, 0, Math.PI / 2, () => { K.siding(-D / 2, D / 2, F, F + H, wall); K.window(1.4, 1.2, 1.2, F + 1.05); });
  K.at(-W / 2, 0, 0, -Math.PI / 2, () => { K.siding(-D / 2, D / 2, F, F + H, wall); K.window(0.7, 0.9, -1.8, F + 1.4); });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.slab(0.18, H, 0.18, x * (W / 2 + 0.02), F, z * (D / 2 + 0.02), trim);
  K.slab(W + 0.1, 0.12, D + 0.1, 0, F - 0.02, 0, '#6a5038'); // sill plate
  // the roof: green standing-seam steel, 6/12 pitch, generous eaves
  K.gable(W, D, F + H, 0.5, 0.6, roof, { seams: 0.46, seamCol: '#4e6e56', fascia: trim, gable: wall, gableBattens: '#8a6a48', ridge: '#2e4434' });
  // porch across the front with its own shed roof
  K.at(0, 0, D / 2, 0, () => {
    K.porch(-W / 2, W / 2, 2.6, F, { posts: 5, postH: 2.55, deck: '#8a6440', post: trim, steps: 2.0 });
    const y0 = F + 2.55 + 0.22, y1 = F + H + 0.05;
    K.beam([-W / 2 - 0.2, y1, 0], [-W / 2 - 0.2, y0, 2.85], 0.08, 0.08, trim, { jit: 0 });
    K.at(0, 0, 0, 0, () => { const L = Math.hypot(2.9, y1 - y0), a = Math.atan2(y1 - y0, 2.9); K.box(W + 0.4, 0.1, L, 0, (y0 + y1) / 2 + 0.08, 1.42, roof, { rx: a, jit: 0.02 }); for (let x = -W / 2; x <= W / 2; x += 0.46) K.box(0.035, 0.05, L, x, (y0 + y1) / 2 + 0.15, 1.42, '#4e6e56', { rx: a, jit: 0 }); K.box(W + 0.4, 0.2, 0.05, 0, y0 + 0.02, 2.9, trim); });
    // light by the door
    K.box(0.18, 0.26, 0.12, 1.45, F + 2.3, 0.08, '#20262a', { glass: true, jit: 0 });
  });
  K.chimney(W / 2 - 1.2, -D / 2 + 1.4, 0.9, F + H - 0.6, F + H + 2.8, '#8a8278');
  // a routed park sign on log posts, out front left
  K.at(-5.2, 0, D / 2 + 6.2, 0.35, () => {
    for (const x of [-1.6, 1.6]) K.cyl(0.13, 0.15, 2.4, x, 1.1, 0, '#6a4a30', { seg: 9 });
    K.box(3.6, 1.05, 0.14, 0, 1.55, 0, '#5a3a22'); K.box(3.8, 0.12, 0.3, 0, 2.15, 0, '#4a2e1a');
    K.sign(o.name.replace(' ranger station', '\nRANGER STATION').toUpperCase(), 3.3, 0.85, 0, 1.55, 0.075, { bg: '#5a3a22', fg: '#f3e2b0' });
    for (let i = 0; i < 7; i++) K.box(jr(0.3, 0.6), jr(0.18, 0.3), jr(0.3, 0.5), jr(-1.8, 1.8), 0.08, jr(-0.4, 0.4), '#8a8278', { jit: 0.1 });
  });
  // flagpole
  K.cyl(0.04, 0.07, 9, 4.2, 4.5, D / 2 + 5.5, '#c8ccd0', { seg: 8 }); K.sphere(0.1, 4.2, 9.05, D / 2 + 5.5, '#d8b050');
  K.box(1.5, 0.95, 0.02, 4.97, 8.4, D / 2 + 5.5, '#3a5aa0', { jit: 0 }); for (let i = 0; i < 4; i++) K.box(0.75, 0.1, 0.025, 5.35, 8.85 - i * 0.24, D / 2 + 5.5, '#d03a3a', { jit: 0 });
  // propane tank and a bench on the porch
  K.at(W / 2 + 1.6, 0, -1.5, 0, () => { K.cyl(0.55, 0.55, 2.2, 0, 0.75, 0, '#e8e8e0', { rz: Math.PI / 2, seg: 14 }); for (const s of [-1, 1]) { K.sphere(0.55, s * 1.1, 0.75, 0, '#e8e8e0', { sx: 0.35, seg: 12 }); K.slab(0.15, 0.25, 0.8, s * 0.6, 0, 0, '#6a6a6a'); } K.cyl(0.08, 0.08, 0.2, 0, 1.35, 0, '#b0a040'); });
  K.at(3.2, F, D / 2 + 0.55, 0, () => { K.slab(1.5, 0.06, 0.4, 0, 0.42, 0, '#8a6440'); for (const x of [-0.65, 0.65]) K.slab(0.08, 0.42, 0.36, x, 0, 0, '#5a4030'); K.slab(1.5, 0.4, 0.05, 0, 0.5, -0.18, '#8a6440'); });
  return { W, D, door: { x: 0, z: D / 2 + 1.4 }, foot: [[-W / 2, W / 2, -D / 2, D / 2]], can: { x: W / 2 + 1.0, z: D / 2 + 3.4 } };
}

// Timberline lodge: a log A-frame with a glass gable, a wraparound deck and a stone chimney
function aframeLodge(K, o) {
  const W = 10, D = 11, F = 0.7, ridge = 9.2, logC = '#8a5a34', roofC = '#3a2e26';
  K.slab(W + 0.4, F + 0.6, D + 0.4, 0, -0.6, 0, '#7a746c');
  // short log knee walls under the A
  for (const s of [-1, 1]) K.at(s * (W / 2 - 0.15), 0, 0, Math.PI / 2, () => K.logs(-D / 2, D / 2, F, F + 1.2, logC, { r: 0.17 }));
  // the A: two steep roof planes, cedar shingles, with snow on the upper courses
  const ang = Math.atan2(ridge - (F + 1.2), W / 2 + 0.9), L = Math.hypot(ridge - (F + 1.2), W / 2 + 0.9);
  for (const s of [-1, 1]) K.at(s * (W / 2 + 0.9) / 2, (ridge + F + 1.2) / 2, 0, 0, () => {
    K.box(0.2, L + 0.2, D + 1.6, 0, 0, 0, roofC, { rz: s * (Math.PI / 2 - ang), jit: 0.02 });
    K.at(0, 0, 0, 0, () => { for (let r2 = -L / 2 + 0.2; r2 < L / 2; r2 += 0.34) K.box(0.06, 0.36, D + 1.6, s * 0.12, r2, 0, r2 > L * 0.15 && o.snow ? '#eef2f4' : '#5a4434', { rz: -s * 0.08, jit: 0.1 }); }, 0, s * (Math.PI / 2 - ang));
  });
  K.box(0.5, 0.25, D + 1.7, 0, ridge + 0.1, 0, '#2a221c');
  // glass gable on the front, timber mullions; plank gable on the back
  K.at(0, 0, D / 2 + 0.2, 0, () => {
    const pts = []; const base = F, half = W / 2 + 0.3;
    K.prism([[-half, base], [half, base], [0, ridge - 0.2]], 0.06, -0.1, '#20262a', { glass: true, jit: 0 });
    for (let x = -half + 0.9; x < half; x += 1.3) { const top = (ridge - 0.2) - Math.abs(x) * (ridge - 0.2 - base) / half; K.slab(0.12, top - base, 0.16, x, base, 0, '#6a4428'); }
    for (const y of [base + 2.3, base + 4.8]) { const hw = half * (1 - (y - base) / (ridge - 0.2 - base)); K.slab(hw * 2, 0.12, 0.16, 0, y, 0, '#6a4428'); }
    K.door(1.6, 2.2, 0, base, { glassTop: true, color: '#6a4428', frame: '#4a2e1a' });
    K.porch(-W / 2 - 1.0, W / 2 + 1.0, 3.2, F, { posts: 4, postH: 1.0, brackets: false, deck: '#7a5434', post: '#6a4428', steps: 2.2 });
  });
  K.at(0, 0, -D / 2 - 0.2, Math.PI, () => { K.prism([[-W / 2 - 0.3, F], [W / 2 + 0.3, F], [0, ridge - 0.2]], 0.12, 0, '#7a5434'); K.window(1.2, 1.6, 0, F + 3, { frame: '#4a2e1a' }); });
  K.chimney(-W / 2 + 0.6, -1.5, 1.2, -0.3, ridge + 1.2, '#7c7670');
  K.at(W / 2 + 3, 0, D / 2 + 3, -0.4, () => { for (const x of [-1.4, 1.4]) K.cyl(0.15, 0.17, 2.5, x, 1.15, 0, '#5a3a22', { seg: 9 }); K.box(3.4, 1.0, 0.14, 0, 1.6, 0, '#4a2e1a'); K.sign(o.name.toUpperCase(), 3.1, 0.8, 0, 1.6, 0.075, { bg: '#4a2e1a', fg: '#f0dca8' }); });
  // woodpile under a lean-to
  K.at(W / 2 + 1.6, 0, -2, Math.PI / 2, () => { for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) K.cyl(0.11, 0.11, 0.6, -1.0 + i * 0.24 + (r % 2) * 0.12, 0.12 + r * 0.21, 0, '#8a6a48', { rx: Math.PI / 2, seg: 7, jit: 0.12 }); K.box(2.6, 0.06, 1.0, 0, 1.25, 0, '#4a3a2a', { rx: 0.2 }); });
  return { W: W + 2, D, door: { x: 0, z: D / 2 + 1.8 }, foot: [[-W / 2 - 0.2, W / 2 + 0.2, -D / 2, D / 2]], can: { x: W / 2 + 1.5, z: D / 2 + 4 } };
}

// Slickrock trading post: adobe, rounded parapets, vigas through the walls, a latilla ramada, turquoise trim
function adobePost(K, o) {
  const W = 13, D = 9, H = 3.6, adobe = '#c58a5c', adobe2 = '#b97c50', trim = '#3aa0a0';
  K.rbox(W, H, D, 0.35, 0, H / 2 - 0.3, 0, adobe, { seg: 3, jit: 0.02 });
  // stepped parapet and a smaller block at the back
  K.rbox(W - 0.1, 0.6, 0.5, 0.2, 0, H + 0.0, D / 2 - 0.25, adobe2, { seg: 2 }); K.rbox(4, 0.5, 0.5, 0.2, 0, H + 0.45, D / 2 - 0.25, adobe2, { seg: 2 });
  K.rbox(0.5, 0.6, D - 0.1, 0.2, -W / 2 + 0.25, H, 0, adobe2, { seg: 2 }); K.rbox(0.5, 0.6, D - 0.1, 0.2, W / 2 - 0.25, H, 0, adobe2, { seg: 2 });
  K.rbox(5, 2.8, 4.5, 0.3, -W / 2 - 2.0, 1.1, -1.5, adobe, { seg: 3 });
  // vigas: round log beam ends through the front wall
  for (let x = -W / 2 + 0.7; x < W / 2; x += 0.95) K.cyl(0.13, 0.13, 0.9, x, H - 0.55, D / 2 + 0.25, '#7a5434', { rx: Math.PI / 2, seg: 9, jit: 0.08 });
  for (const x of [-W / 2 + 1.2, W / 2 - 1.2]) K.box(0.22, 0.14, 0.9, x, H + 0.05, D / 2 + 0.35, '#8a6a48'); // canales
  // deep-set windows and the door, turquoise
  K.at(0, 0, D / 2 + 0.02, 0, () => {
    K.door(1.1, 2.2, 0, -0.3, { color: trim, frame: '#7a5434', knob: '#2a2a2a' });
    for (const x of [-4.2, -2.3, 2.3, 4.2]) K.window(1.0, 1.25, x, 0.7, { frame: trim, mx: 1, my: 2, head: false });
    for (const x of [-4.2, -2.3, 2.3, 4.2]) K.box(1.4, 0.14, 0.2, x, 2.08, 0.1, '#7a5434'); // wood lintels
  });
  // the ramada: rough posts, a viga beam, latilla ceiling
  K.at(0, 0, D / 2, 0, () => {
    for (const x of [-5.5, -1.8, 1.8, 5.5]) K.cyl(0.14, 0.16, 2.9, x, 1.15, 3.2, '#8a6440', { seg: 8 });
    for (const x of [-5.5, -1.8, 1.8, 5.5]) K.box(0.9, 0.2, 0.3, x, 2.68, 3.2, '#7a5434'); // corbels
    K.cyl(0.15, 0.15, 12.2, 0, 2.86, 3.2, '#7a5434', { rz: Math.PI / 2, seg: 9 });
    for (let x = -5.8; x <= 5.8; x += 0.9) K.cyl(0.1, 0.1, 3.6, x, 3.02, 1.65, '#8a6440', { rx: Math.PI / 2 - 0.04, seg: 7 });
    for (let x = -5.9; x <= 5.9; x += 0.09) K.cyl(0.035, 0.035, 3.5, x, 3.15, 1.65, '#c8a878', { rx: Math.PI / 2 - 0.04, seg: 4, jit: 0.1 });
    K.slab(12.4, 0.12, 3.6, 0, -0.3, 1.7, '#a87858'); // flagstone floor
    // ristras: strings of red chiles hanging from the beam
    for (const x of [-3.6, 3.6]) for (let i = 0; i < 9; i++) K.sphere(0.07, x + jr(-0.04, 0.04), 2.6 - i * 0.1, 3.2, '#b02a1a', { sy: 1.6, seg: 6, seg2: 4 });
    K.box(5.4, 0.7, 0.1, 0, 3.55, 0.35, '#3a2a1a'); K.sign('SLICKROCK TRADING POST', 5.2, 0.6, 0, 3.55, 0.41, { bg: '#e8d8b0', fg: '#2a6a6a', font: 'Georgia, serif', flat: true });
  });
  // a horno oven and a rain barrel
  K.sphere(1.1, W / 2 + 2.2, -0.2, -1.5, adobe, { half: true, sy: 1.15, seg: 14 }); K.box(0.4, 0.45, 0.2, W / 2 + 2.2, 0.25, -0.45, '#2a1a12');
  K.cyl(0.4, 0.38, 1.0, -W / 2 + 0.7, 0.2, D / 2 + 0.8, '#6a4a2a', { seg: 12 }); for (const y of [0.0, 0.5]) K.cyl(0.41, 0.41, 0.05, -W / 2 + 0.7, y, D / 2 + 0.8, '#3a3a3a', { seg: 12 });
  return { W, D, door: { x: 0, z: D / 2 + 1.5 }, foot: [[-W / 2, W / 2, -D / 2, D / 2], [-W / 2 - 4.5, -W / 2, -3.8, 0.8]], can: { x: W / 2 - 1, z: D / 2 + 4.6 } };
}

// Salt flats station: a mid-century service station, white stucco, red stripe, a canopy and a pole sign
function serviceStation(K, o) {
  const W = 11, D = 7, H = 3.4, white = '#eeeae0', red = '#c0302a';
  K.slab(W + 0.3, 0.6, D + 0.3, 0, -0.45, 0, '#a8a49a');
  K.rbox(W, H, D, 0.08, 0, H / 2 + 0.1, 0, white, { seg: 1 });
  K.box(W + 0.06, 0.4, D + 0.06, 0, H - 0.3, 0, red, { jit: 0 }); K.box(W + 0.3, 0.16, D + 0.3, 0, H + 0.18, 0, '#d8d4cc');
  K.at(0, 0, D / 2 + 0.02, 0, () => {
    K.box(6, 2.1, 0.05, -1.4, 1.55, -0.02, '#20262a', { glass: true, jit: 0 });
    for (let x = -4.4; x <= 1.6; x += 1.5) K.slab(0.08, 2.2, 0.1, x, 0.5, 0, '#c8ccd0');
    K.slab(6.1, 0.08, 0.1, -1.4, 2.6, 0, '#c8ccd0'); K.slab(6.1, 0.08, 0.1, -1.4, 0.48, 0, '#c8ccd0');
    K.door(1.0, 2.2, 3.2, 0.15, { glassTop: true, color: '#c8ccd0', frame: '#c8ccd0', knob: '#2a2a2a' });
  });
  // service bay on the side with a roll door
  K.at(W / 2 + 2.5, 0, -0.5, 0, () => { K.rbox(5, 3.6, 6, 0.08, 0, 1.9, 0, white, { seg: 1 }); K.box(5.06, 0.4, 6.06, 0, 3.4, 0, red, { jit: 0 }); for (let y = 0.3; y < 3.0; y += 0.22) K.box(3.4, 0.18, 0.05, 0, y + 0.1, 3.02, '#b8bcc0', { jit: 0.02 }); });
  // the canopy over the pump island, on two slim columns
  K.slab(8, 0.35, 6, 0, 4.2, D / 2 + 4.2, white); K.box(8.04, 0.22, 6.04, 0, 4.35, D / 2 + 4.2, red, { jit: 0 });
  for (const x of [-2.5, 2.5]) K.cyl(0.12, 0.12, 4.2, x, 2.1, D / 2 + 4.6, '#c8ccd0', { seg: 10 });
  K.rbox(5.5, 0.2, 1.4, 0.06, 0, 0.1, D / 2 + 4.6, '#d0ccc4');
  for (const x of [-1.4, 1.4]) K.at(x, 0.2, D / 2 + 4.6, 0, () => { K.rbox(0.55, 1.5, 0.45, 0.12, 0, 0.75, 0, red, { seg: 2 }); K.box(0.35, 0.3, 0.05, 0, 1.1, 0.23, '#f0f0e8', { glass: true, jit: 0 }); K.sphere(0.22, 0, 1.75, 0, '#f4f0e0', { seg: 12 }); K.cyl(0.03, 0.03, 0.8, 0.3, 0.8, 0.2, '#1a1a1a', { rz: 0.3, seg: 5 }); });
  // pole sign
  K.cyl(0.14, 0.18, 8, -W / 2 - 2, 4, D / 2 + 3, '#c8ccd0', { seg: 10 });
  K.cyl(1.3, 1.3, 0.25, -W / 2 - 2, 8.4, D / 2 + 3, red, { rx: Math.PI / 2, seg: 24 });
  K.sign('SALT FLATS\nSTATION', 2.0, 1.2, -W / 2 - 2, 8.4, D / 2 + 3.13, { bg: '#c0302a', fg: '#fff4dc', flat: true, font: 'system-ui, sans-serif', edge: '#fff4dc', glow: true });
  K.at(-W / 2 - 2, 8.4, D / 2 + 2.87, Math.PI, () => K.sign('SALT FLATS\nSTATION', 2.0, 1.2, 0, 0, 0, { bg: '#c0302a', fg: '#fff4dc', flat: true, font: 'system-ui, sans-serif', edge: '#fff4dc', glow: true }));
  // a water tank on a stand behind
  K.at(-3, 0, -D / 2 - 3, 0, () => { for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.beam([x * 1.2, 0, z * 1.2], [x * 0.9, 5, z * 0.9], 0.12, 0.12, '#6a4a30'); K.cyl(1.4, 1.4, 2.2, 0, 6.1, 0, '#8a6a48', { seg: 16 }); for (const y of [5.3, 6.1, 6.9]) K.cyl(1.42, 1.42, 0.06, 0, y, 0, '#3a3a3a', { seg: 16 }); K.cyl(0.05, 1.5, 0.6, 0, 7.5, 0, '#6a4a30', { seg: 16 }); });
  return { W, D, door: { x: 3.2, z: D / 2 + 1.0 }, foot: [[-W / 2, W / 2 + 5, -D / 2, D / 2]], can: { x: 4, z: D / 2 + 6.8 } };
}

// a steel workshop: ribbed panels, a sectional door with a window row, a man door, gutters, wall lights
function workshop(K, o) {
  const W = 10, D = 11, H = 4.4, panel = o.panel || '#8a2a24', trim = '#e8e4dc', roof = '#4a4e52';
  K.slab(W + 0.3, 0.5, D + 0.3, 0, -0.4, 0, '#a8a49a');
  K.box(W, H, D, 0, H / 2 + 0.1, 0, panel, { jit: 0.02 });
  const rib = (x0, x1, z, ry) => K.at(0, 0, z, ry, () => { for (let x = x0 + 0.15; x < x1; x += 0.3) K.box(0.05, H - 0.9, 0.05, x, H / 2 + 0.55, 0.02, panel, { jit: 0.02 }); K.box(x1 - x0, 0.9, 0.08, (x0 + x1) / 2, 0.55, 0.02, '#4a4e52', { jit: 0 }); });
  rib(-W / 2, W / 2, -D / 2, Math.PI); K.at(W / 2, 0, 0, Math.PI / 2, () => rib(-D / 2, D / 2, 0, 0)); K.at(-W / 2, 0, 0, -Math.PI / 2, () => rib(-D / 2, D / 2, 0, 0));
  K.at(0, 0, D / 2, 0, () => {
    rib(-W / 2, -2.4, 0, 0); rib(2.4, W / 2, 0, 0);
    for (let y = 0.15; y < 3.7; y += 0.52) { K.box(4.4, 0.5, 0.06, 0, y + 0.25, 0.02, '#e8e4dc', { jit: 0.01 }); K.box(4.4, 0.03, 0.08, 0, y + 0.5, 0.03, '#b8b4ac', { jit: 0 }); }
    for (let x = -1.8; x <= 1.8; x += 0.9) K.box(0.6, 0.28, 0.03, x, 2.9, 0.06, '#20262a', { glass: true, jit: 0 });
    K.box(4.6, 0.14, 0.12, 0, 3.8, 0.05, trim); for (const x of [-2.25, 2.25]) K.box(0.12, 3.7, 0.12, x, 1.95, 0.05, trim);
    K.door(0.9, 2.1, 3.6, 0.1, { color: '#e8e4dc', frame: trim, knob: '#2a2a2a' });
    for (const x of [-2.9, 2.9]) { K.box(0.25, 0.2, 0.2, x, 4.05, 0.1, '#2a2a2a'); K.box(0.2, 0.06, 0.15, x, 3.94, 0.12, '#f0f0e0', { glass: true, jit: 0 }); }
    K.box(3.6, 0.6, 0.06, 0, 4.15, 0.05, '#2a2a2a'); K.sign(o.label || 'WORKSHOP', 3.4, 0.5, 0, 4.15, 0.09, { bg: '#2a2a2a', fg: '#f0dca8', flat: true, font: 'system-ui, sans-serif' });
  });
  K.at(0, 0, 0, Math.PI / 2, () => K.gable(D, W, H + 0.1, 0.3, 0.4, roof, { seams: 0.6, seamCol: '#5a5e62', fascia: trim, gable: panel, ridge: '#3a3e42' }));
  for (const s of [-1, 1]) { K.box(0.14, 0.16, D + 0.8, s * (W / 2 + 0.45), H - 0.08, 0, trim, { jit: 0 }); for (const z of [-1, 1]) K.box(0.1, H - 0.1, 0.1, s * (W / 2 + 0.1), H / 2, z * (D / 2 - 0.15), trim, { jit: 0 }); }
  return { W, D, door: { x: 0, z: D / 2 + 0.8 }, foot: [[-W / 2, W / 2, -D / 2, D / 2]] };
}

// ruins: a log homestead, a false-front storefront, or a stone assay office
function ruin(K, o) {
  const kind = o.style || 'logs';
  if (kind === 'logs') {
    const W = 6.5, D = 5, c = o.snow ? '#9a8068' : '#7a6650';
    const hts = [[2.2, 1.4], [1.1, 0.4], [2.4, 2.1], [0.8, 1.6]];
    K.at(0, 0, D / 2, 0, () => { K.logs(-W / 2, -0.6, 0, hts[0][0], c, { r: 0.15 }); K.logs(0.6, W / 2, 0, hts[0][1], c, { r: 0.15 }); K.slab(1.3, 0.2, 0.25, 0, 1.95, 0, '#5a4a3a'); });
    K.at(0, 0, -D / 2, 0, () => K.logs(-W / 2, W / 2, 0, hts[2][0], c, { r: 0.15 }));
    K.at(W / 2, 0, 0, Math.PI / 2, () => K.logs(-D / 2, D / 2, 0, hts[1][0], c, { r: 0.15 }));
    K.at(-W / 2, 0, 0, Math.PI / 2, () => { K.logs(-D / 2, 0, 0, hts[3][1], c, { r: 0.15 }); K.logs(0, D / 2, 0, hts[3][0], c, { r: 0.15 }); });
    K.chimney(-W / 2 - 0.3, -0.8, 1.0, 0, 3.6, '#8a847c');
    // a fallen ridge pole and rafters, a few scattered logs
    K.beam([-W / 2 + 0.3, 2.0, -D / 2 + 0.3], [W / 2 - 0.5, 0.3, 0.6], 0.24, 0, c, { round: true });
    for (const x of [-1.5, 0.3, 1.8]) K.beam([x, 0.2, -1.4], [x + 0.6, 1.5, -D / 2 + 0.2], 0.12, 0.12, '#5a4a3a');
    for (let i = 0; i < 4; i++) K.cyl(0.14, 0.14, jr(1.2, 2.5), jr(-3.5, 3.5), 0.14, D / 2 + jr(0.8, 2.5), c, { rz: Math.PI / 2, ry: jr(0, 3), seg: 8 });
    if (o.snow) for (let i = 0; i < 8; i++) K.sphere(jr(0.5, 1.1), jr(-3, 3), 0, jr(-2.5, 2.5), '#eef2f6', { half: true, sy: 0.35, seg: 10 });
    return { foot: [[-W / 2, W / 2, -D / 2, D / 2]] };
  }
  if (kind === 'front') {
    const W = 6, D = 7, grey = '#8a8478', grey2 = '#9a9488';
    K.at(0, 0, D / 2, 0, () => {
      K.battens(-W / 2, W / 2, 0, 5.2, grey, { step: 0.3, jit: 0.1 });
      K.door(1.1, 2.3, -1.2, 0, { color: '#5a5048', frame: grey2 });
      K.box(2.2, 1.6, 0.05, 1.3, 1.6, -0.02, '#1a1c1e', { glass: true, jit: 0 }); K.box(0.06, 1.6, 0.08, 1.3, 1.6, 0.02, grey2); // broken shop window
      for (let i = 0; i < 5; i++) K.box(jr(0.2, 0.5), 0.03, jr(0.1, 0.3), jr(0.5, 2.2), 0.02, jr(0.4, 1.2), '#2a2e30', { ry: jr(0, 3) });
      K.slab(W + 0.4, 0.2, 0.25, 0, 5.2, 0, grey2); K.slab(W - 1.2, 0.9, 0.06, 0, 4.0, 0.05, '#6a6258');
      K.sign('MERCANTILE', W - 1.4, 0.7, 0, 4.45, 0.09, { bg: '#7a7064', fg: '#e8e0cc', font: 'Georgia, serif' });
      // a sagging boardwalk awning
      for (const x of [-2.6, 2.6]) K.slab(0.14, 2.8, 0.14, x, 0, 1.8, grey);
      K.box(W + 0.2, 0.08, 2.2, 0, 2.85, 0.95, grey2, { rx: 0.12, rz: 0.05 }); for (let z = 0.1; z < 1.9; z += 0.16) K.slab(W + 0.1, 0.05, 0.14, 0, 0.12, z, grey, { jit: 0.1 });
    });
    for (const s of [-1, 1]) K.at(s * W / 2, 0, 0, s * Math.PI / 2, () => K.battens(-D / 2, D / 2 - 1.2 * (s > 0), 0, s > 0 ? 3.0 : 3.6, grey, { step: 0.3, jit: 0.1 }));
    K.at(0, 0, -D / 2, Math.PI, () => K.battens(-W / 2, W / 2 - 2.2, 0, 2.2, grey, { step: 0.3, jit: 0.1 }));
    for (let x = -2.5; x <= 2.5; x += 0.9) K.beam([x, 3.3, D / 2 - 0.2], [x + jr(-0.3, 0.3), jr(0.4, 2.2), -D / 2 + 0.5], 0.1, 0.18, '#6a6258');
    return { foot: [[-W / 2, W / 2, -D / 2, D / 2]] };
  }
  // stone
  const W = 6, D = 5, st = '#a89a88';
  const wall = (x0, x1, top) => { for (let y = 0; y < top; y += 0.3) for (let x = x0; x < x1 - 0.05;) { const w = jr(0.35, 0.7), h = Math.min(0.28, top - y); if (rnd() < 0.08 * y) { x += w; continue; } K.box(Math.min(w, x1 - x), h, 0.5, x + Math.min(w, x1 - x) / 2, y + h / 2, 0, st, { jit: 0.12 }); x += w + 0.02; } };
  K.at(0, 0, D / 2, 0, () => { wall(-W / 2, -0.6, 3.0); wall(0.6, W / 2, 2.4); K.slab(1.5, 0.3, 0.55, 0, 2.2, 0, '#7a6a58'); });
  K.at(0, 0, -D / 2, 0, () => wall(-W / 2, W / 2, 2.6));
  K.at(W / 2, 0, 0, Math.PI / 2, () => wall(-D / 2, D / 2, 1.4));
  K.at(-W / 2, 0, 0, Math.PI / 2, () => wall(-D / 2, D / 2, 2.8));
  for (let i = 0; i < 12; i++) K.box(jr(0.3, 0.6), jr(0.2, 0.35), jr(0.3, 0.5), jr(-4, 4), 0.12, jr(-3.5, 4), st, { ry: jr(0, 3), jit: 0.12 });
  K.at(0, 0, D / 2 + 0.3, 0, () => K.sign('ASSAY OFFICE', 2.2, 0.4, 0, 2.6, 0, { bg: '#6a5a48', fg: '#e8dcc0' }));
  return { foot: [[-W / 2, W / 2, -D / 2, D / 2]] };
}

// an old silver mine: an adit portal in a rock face, rails, an ore cart, a headframe and a tailings pile
function mine(K, o) {
  const rock = '#8a7a6a', tim = '#6a5038';
  // the hillside the adit goes into
  for (let i = 0; i < 26; i++) { const a = jr(-1.2, 1.2), r = jr(2.5, 4.5); K.sphere(jr(1.4, 2.6), Math.sin(a) * r * 1.4, jr(0.2, 1.6), -2.4 - Math.cos(a) * r * 0.6, rock, { sx: jr(1, 1.5), sy: jr(0.7, 1.1), seg: 7, seg2: 5, jit: 0.1 }); }
  K.box(3.2, 3.2, 2.0, 0, 1.6, -0.9, '#0a0806', { jit: 0 }); // the black of the tunnel
  // timber portal set: posts, cap, lagging
  for (const x of [-1.25, 1.25]) K.slab(0.3, 2.9, 0.3, x, 0, 0.1, tim);
  K.slab(3.2, 0.35, 0.36, 0, 2.9, 0.1, tim);
  for (let x = -1.5; x <= 1.5; x += 0.24) K.slab(0.22, 0.12, 1.2, x, 3.25, -0.4, '#5a4430', { jit: 0.1 });
  K.box(2.4, 0.5, 0.06, 0, 3.55, 0.25, '#4a3a2a'); K.sign('SILVER KING', 2.2, 0.42, 0, 3.55, 0.29, { bg: '#4a3a2a', fg: '#e0d0b0' });
  // rails and ties out to the dump
  for (let z = -0.5; z < 9; z += 0.6) K.slab(1.4, 0.1, 0.18, 0, 0, z, '#5a4430', { jit: 0.12 });
  for (const x of [-0.45, 0.45]) K.slab(0.06, 0.1, 9.6, x, 0.1, 4.2, '#5a5048', { jit: 0 });
  K.at(0, 0.2, 4.2, 0, () => { K.slab(1.1, 0.7, 1.5, 0, 0.35, 0, '#6a4a30'); K.slab(1.2, 0.08, 1.6, 0, 1.05, 0, '#3a3a3a'); for (const x of [-0.45, 0.45]) for (const z of [-0.45, 0.45]) K.cyl(0.17, 0.17, 0.08, x, 0.2, z, '#2a2a2a', { rz: Math.PI / 2, seg: 10 }); for (let i = 0; i < 6; i++) K.sphere(0.2, jr(-0.3, 0.3), 1.1, jr(-0.4, 0.4), '#9a8a7a', { seg: 5, seg2: 4 }); });
  // tailings
  K.sphere(3.2, 3.0, -0.6, 8.5, '#b89a70', { half: true, sy: 0.5, sx: 1.4, seg: 12 }); K.sphere(2.4, -2.5, -0.5, 9.5, '#a8886a', { half: true, sy: 0.45, sx: 1.3, seg: 12 });
  // a small headframe off to the side
  K.at(-5.5, 0, 2.5, 0.3, () => {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.beam([x * 1.2, 0, z * 1.2], [x * 0.6, 6, z * 0.6], 0.2, 0.2, tim);
    for (const y of [2, 4]) for (const s of [-1, 1]) { const k = 1.2 - y / 6 * 0.6; K.beam([-k, y, s * k], [k, y, s * k], 0.14, 0.14, tim); K.beam([s * k, y, -k], [s * k, y, k], 0.14, 0.14, tim); }
    K.beam([-0.8, 0, -1.8], [-0.5, 5.6, 0], 0.18, 0.18, tim); K.beam([0.8, 0, -1.8], [0.5, 5.6, 0], 0.18, 0.18, tim);
    K.cyl(0.8, 0.8, 0.12, 0, 6.3, 0, '#3a3a3a', { rx: Math.PI / 2, seg: 18 }); K.cyl(0.1, 0.1, 0.4, 0, 6.3, 0, '#2a2a2a', { rx: Math.PI / 2 });
  });
  // the hoist shack
  K.at(5.8, 0, 1.5, -0.25, () => { K.at(0, 0, 1.4, 0, () => { K.battens(-1.6, 1.6, 0, 2.4, '#7a6a5a', { step: 0.3, jit: 0.1 }); K.door(0.8, 1.9, -0.5, 0, { color: '#5a4a3a', frame: '#6a5a4a' }); }); K.slab(3.2, 2.4, 2.8, 0, 0, 0, '#6a5a4a'); K.box(3.8, 0.1, 3.4, 0, 2.6, 0, '#7a7a7a', { rx: -0.15 }); for (let x = -1.8; x < 1.9; x += 0.3) K.box(0.04, 0.05, 3.4, x, 2.66, 0, '#8a8a8a', { rx: -0.15, jit: 0.04 }); });
  return { foot: [[-5.5, 5.5, -4.5, -0.6], [4.2, 7.4, 0, 3]] };
}

// a steel fire lookout: a tapering braced tower, switchback stairs, a glass cab with a catwalk and a hip roof
function lookout(K, o) {
  const H = 11, b = 2.6, t = 1.7, st = '#7a8088';
  const leg = (s1, s2) => K.beam([s1 * b, 0, s2 * b], [s1 * t, H, s2 * t], 0.16, 0.16, st);
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) { leg(s1, s2); K.slab(0.5, 0.4, 0.5, s1 * b, -0.3, s2 * b, '#9a968e'); }
  const lev = [0, 2.75, 5.5, 8.25, 11];
  for (let i = 0; i < lev.length - 1; i++) {
    const y0 = lev[i], y1 = lev[i + 1], k0 = b - (b - t) * y0 / H, k1 = b - (b - t) * y1 / H;
    for (const s of [-1, 1]) {
      K.beam([-k1, y1, s * k1], [k1, y1, s * k1], 0.1, 0.1, st); K.beam([s * k1, y1, -k1], [s * k1, y1, k1], 0.1, 0.1, st);
      K.beam([-k0, y0, s * k0], [k1, y1, s * k1], 0.06, 0.06, st); K.beam([k0, y0, s * k0], [-k1, y1, s * k1], 0.06, 0.06, st);
      K.beam([s * k0, y0, -k0], [s * k1, y1, k1], 0.06, 0.06, st); K.beam([s * k0, y0, k0], [s * k1, y1, -k1], 0.06, 0.06, st);
    }
    // a stair flight and landing inside
    const dir = i % 2 ? -1 : 1, xa = -0.9 * dir, xb = 0.9 * dir, n = 14;
    for (let k = 0; k < n; k++) K.slab(0.9, 0.05, 0.28, 0, y0 + (y1 - y0) * k / n, xa + (xb - xa) * k / n, '#8a6a48', { ry: 0 });
    K.beam([0.45, y0, xa], [0.45, y1, xb], 0.06, 0.18, st); K.beam([-0.45, y0, xa], [-0.45, y1, xb], 0.06, 0.18, st);
    K.beam([0.5, y0 + 0.95, xa], [0.5, y1 + 0.95, xb], 0.04, 0.04, '#c8ccd0');
    K.slab(1.1, 0.06, 1.0, 0, y1 - 0.05, xb + 0.4 * dir, '#8a6a48');
  }
  // the cab
  const y = H, cw = 4.2;
  K.slab(cw + 1.8, 0.16, cw + 1.8, 0, y, 0, '#8a6a48'); // catwalk floor
  for (let x = -(cw + 1.8) / 2; x <= (cw + 1.8) / 2; x += 0.6) for (const s of [-1, 1]) { K.slab(0.05, 1.0, 0.05, x, y + 0.16, s * (cw + 1.7) / 2, st, { jit: 0 }); K.slab(0.05, 1.0, 0.05, s * (cw + 1.7) / 2, y + 0.16, x, st, { jit: 0 }); }
  for (const s of [-1, 1]) { K.slab(cw + 1.8, 0.05, 0.05, 0, y + 1.15, s * (cw + 1.7) / 2, '#c8ccd0', { jit: 0 }); K.slab(0.05, 0.05, cw + 1.8, s * (cw + 1.7) / 2, y + 1.15, 0, '#c8ccd0', { jit: 0 }); }
  K.slab(cw, 1.0, cw, 0, y + 0.16, 0, '#8a6a48');
  K.box(cw - 0.1, 1.4, cw - 0.1, 0, y + 1.16 + 0.7, 0, '#20262a', { glass: true, jit: 0 });
  for (let i = 0; i <= 6; i++) { const x = -cw / 2 + cw * i / 6; for (const s of [-1, 1]) { K.slab(0.08, 1.4, 0.08, x, y + 1.16, s * cw / 2, '#efe6d4', { jit: 0 }); K.slab(0.08, 1.4, 0.08, s * cw / 2, y + 1.16, x, '#efe6d4', { jit: 0 }); } }
  K.slab(cw + 0.1, 0.12, cw + 0.1, 0, y + 2.56, 0, '#efe6d4');
  // hip roof
  const ry = y + 2.68;
  for (let i = 0; i < 4; i++) K.at(0, ry, 0, i * Math.PI / 2, () => K.prism([[-(cw / 2 + 0.7), 0], [cw / 2 + 0.7, 0], [0, 1.4]], 0.1, (cw / 2 + 0.7) / 2, '#4a4e52'), 0, 0);
  for (let i = 0; i < 4; i++) K.at(0, ry, 0, i * Math.PI / 2, () => K.box(cw + 1.4, 0.1, (cw / 2 + 0.7) * 1.25, 0, 0.7, (cw / 2 + 0.7) / 2, '#5a5e62', { rx: Math.atan2(1.4, cw / 2 + 0.7), jit: 0 }));
  K.cyl(0.02, 0.02, 1.2, 0, ry + 2.0, 0, '#c8a050', { seg: 5 });
  return { top: y + 0.2, foot: [[-b, b, -b, b]] };
}

// a timber fishing dock on pilings, running out along +z; deck top at y = 1.85
function dock(K, o) { let r; K.at(0, 0, -4, 0, () => { r = dock0(K, o); }); return r; }
function dock0(K, o) {
  const L = 14, Wd = 2.4, top = 1.85, wood = '#8a6a48';
  for (let z = -2; z <= L - 2; z += 2.4) for (const x of [-1.05, 1.05]) { K.cyl(0.13, 0.15, top + 0.9, x, (top + 0.9) / 2 - 0.4, z, '#5a4a3a', { seg: 9 }); K.cyl(0.14, 0.14, 0.06, x, top + 0.5, z, '#3a3a3a', { seg: 9 }); }
  for (const x of [-0.95, 0.95]) K.slab(0.12, 0.25, L + 0.4, x, top - 0.33, L / 2 - 2, '#6a5038');
  for (let z = -2.1; z < L - 2; z += 0.18) K.slab(Wd, 0.06, 0.16, 0, top - 0.06, z + 0.08, wood, { jit: 0.08 });
  for (const s of [-1, 1]) { K.slab(0.12, 0.12, L, s * (Wd / 2 - 0.06), top, L / 2 - 2, '#7a5a3a'); for (const z of [2, 7, 11]) K.at(s * (Wd / 2 - 0.15), top, z, 0, () => { K.slab(0.25, 0.05, 0.08, 0, 0.12, 0, '#4a4a4a'); K.slab(0.05, 0.12, 0.05, 0, 0, 0, '#4a4a4a'); }); }
  // a bench at the end, a lamp post, a ladder into the water
  K.at(0, top, L - 2.8, 0, () => { K.slab(1.6, 0.06, 0.4, 0, 0.42, 0, wood); for (const x of [-0.7, 0.7]) K.slab(0.08, 0.42, 0.36, x, 0, 0, '#5a4030'); });
  K.cyl(0.05, 0.06, 2.6, 1.05, top + 1.3, L - 2.2, '#2a2a2a', { seg: 8 }); K.box(0.22, 0.3, 0.22, 1.05, top + 2.65, L - 2.2, '#f0e0b0', { glass: true, jit: 0 }); K.box(0.32, 0.06, 0.32, 1.05, top + 2.84, L - 2.2, '#2a2a2a');
  for (const x of [-0.25, 0.25]) K.slab(0.05, 2.2, 0.05, x - 1.0, top - 2.0, L - 1.9, '#7a7a7a', { jit: 0 }); for (let y = 0; y < 2.0; y += 0.3) K.slab(0.5, 0.04, 0.04, -1.0, top - 2.0 + y, L - 1.9, '#7a7a7a', { jit: 0 });
  // a rowboat tied alongside
  K.at(2.2, 1.28, 6, 0.08, () => { K.sphere(0.75, 0, 0, 0, '#d8d0c0', { sx: 1, sy: 0.45, sz: 2.6, half: false, seg: 14, seg2: 8 }); K.box(1.3, 0.14, 4.0, 0, 0.17, 0, '#3a6a8a', { jit: 0 }); for (const z of [-0.6, 0.5]) K.slab(1.2, 0.05, 0.28, 0, 0.1, z, '#8a6a48'); });
  return { foot: [] };
}


// a western main-street storefront: a false front with a cornice, a sign, display windows, a boardwalk and an awning
function storefront(K, o) {
  const W = o.w || 9, D = o.d || 12, H = o.h || 4.2, FH = o.fh || H + 1.8, wall = o.wall || '#9a7a58', trim = o.trim || '#efe6d4', brick = o.brick;
  K.slab(W + 0.2, 0.6, D + 0.2, 0, -0.55, 0, '#8a847c');
  // the body behind: side walls and a low gable roof hidden by the false front
  for (const s of [-1, 1]) K.at(s * W / 2, 0, 0, s * Math.PI / 2, () => brick ? K.slab(D, H, 0.2, 0, 0, -0.1, brick) : K.siding(-D / 2, D / 2, 0, H, wall));
  K.at(0, 0, -D / 2, Math.PI, () => brick ? K.slab(W, H, 0.2, 0, 0, -0.1, brick) : K.siding(-W / 2, W / 2, 0, H, wall));
  K.gable(W, D, H, 0.22, 0.25, '#5a5e62', { seams: 0.6, seamCol: '#6a6e72', fascia: trim, gable: wall, gableFill: true });
  K.at(0, 0, D / 2, 0, () => {
    // the false front
    if (brick) { K.slab(W + 0.3, FH, 0.3, 0, 0, -0.15, brick); for (let y = 0.3; y < FH; y += 0.32) K.box(W + 0.32, 0.03, 0.02, 0, y, 0.01, '#d8ccb8', { jit: 0 }); }
    else K.battens(-W / 2 - 0.15, W / 2 + 0.15, 0, FH, wall, { step: 0.35 });
    K.slab(W + 0.7, 0.25, 0.4, 0, FH, 0.05, trim); K.slab(W + 0.5, 0.15, 0.3, 0, FH - 0.2, 0.05, trim);
    for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 6) K.slab(0.18, 0.3, 0.32, x, FH - 0.5, 0.05, trim); // corbels
    if (o.peak) K.prism([[-1.6, FH + 0.25], [1.6, FH + 0.25], [0, FH + 1.0]], 0.3, 0.02, trim);
    K.box(W - 1.2, 1.0, 0.08, 0, H + 0.6, 0.06, o.signBg || '#2a3a30');
    K.sign(o.sign || 'GENERAL STORE', W - 1.4, 0.82, 0, H + 0.6, 0.11, { bg: o.signBg || '#2a3a30', fg: o.signFg || '#f0dca8', font: 'Georgia, serif', flat: true, glow: !!o.glow });
    // display windows either side of a recessed glass door
    const ww = (W - 2.4) / 2 - 0.3;
    for (const s of [-1, 1]) { K.window(ww, 1.9, s * (ww / 2 + 1.05), 0.75, { frame: trim, mx: 2, my: 0, head: false }); K.slab(ww + 0.2, 0.5, 0.12, s * (ww / 2 + 1.05), 0.2, 0.02, o.kick || '#5a4030'); }
    K.door(1.2, 2.4, 0, 0.2, { glassTop: true, color: o.door || '#4a2e1a', frame: trim });
    // boardwalk and a shed awning on posts
    for (let z = 0.1; z < 2.6; z += 0.17) K.slab(W + 0.3, 0.06, 0.15, 0, 0.14, z + 0.08, '#8a6a48', { jit: 0.08 });
    K.slab(W + 0.3, 0.2, 0.2, 0, -0.1, 2.6, '#5a4030');
    for (let x = -W / 2; x <= W / 2 + 0.01; x += W / 3) K.slab(0.16, 2.9, 0.16, x, 0.2, 2.5, trim);
    K.box(W + 0.4, 0.08, 2.9, 0, 3.25, 1.35, o.awning || '#5a5e62', { rx: 0.14 });
    if (o.stripes) for (let x = -W / 2; x < W / 2; x += 0.6) K.box(0.3, 0.09, 2.9, x + 0.15, 3.27, 1.35, o.stripes, { rx: 0.14, jit: 0 });
    // hitching rail out front
    for (const x of [-W / 2 + 0.5, W / 2 - 0.5]) K.cyl(0.07, 0.08, 1.1, x, 0.55, 3.4, '#6a4a30', { seg: 6 });
    K.cyl(0.05, 0.05, W - 0.8, 0, 1.05, 3.4, '#6a4a30', { rz: Math.PI / 2, seg: 6 });
    if (o.extra) o.extra(K, W);
  });
  return { W, D, door: { x: 0, z: D / 2 + 2.0 }, foot: [[-W / 2, W / 2, -D / 2, D / 2]] };
}
// a white clapboard church with a bell steeple
function church(K, o) {
  const W = 8, D = 14, H = 4.6, white = '#f2efe6', trim = '#2a3a30';
  K.slab(W + 0.3, 0.8, D + 0.3, 0, -0.7, 0, '#8a847c');
  for (const s of [-1, 1]) K.at(s * W / 2, 0, 0, s * Math.PI / 2, () => { K.siding(-D / 2, D / 2, 0.1, H, white); for (const z of [-4.5, -1.5, 1.5, 4.5]) K.window(0.9, 2.3, z, 1.2, { frame: '#f2efe6', mx: 0, my: 3, head: true }); });
  K.at(0, 0, -D / 2, Math.PI, () => K.siding(-W / 2, W / 2, 0.1, H, white));
  K.gable(W, D, H + 0.1, 0.9, 0.4, '#3a3e42', { shingles: '#4a4e52', fascia: white, gable: white, gableBattens: null, ridge: '#2a2e32' });
  // the tower
  K.at(0, 0, D / 2 + 1.2, 0, () => {
    K.slab(3, H + 3.2, 2.4, 0, 0.1, 0, white); for (let y = 0.3; y < H + 3.2; y += 0.2) K.box(3.02, 0.03, 2.42, 0, y, 0, '#dcd8cc', { jit: 0 });
    K.at(0, 0, 1.2, 0, () => { K.door(1.4, 2.6, 0, 0.1, { color: '#7a2a24', frame: white }); K.prism([[-0.85, 2.8], [0.85, 2.8], [0, 3.5]], 0.12, 0.06, white); K.window(0.8, 1.1, 0, 4.2, { frame: white, mx: 0, my: 1 }); });
    const by = H + 3.3; K.slab(3.2, 0.18, 2.6, 0, by, 0, white);
    for (const [x, z] of [[-1.3, -1], [1.3, -1], [-1.3, 1], [1.3, 1]]) K.slab(0.22, 2.0, 0.22, x, by + 0.18, z, white);
    K.cyl(0.45, 0.6, 0.7, 0, by + 1.2, 0, '#b08a3a', { seg: 12 }); K.slab(3.3, 0.2, 2.7, 0, by + 2.18, 0, white);
    for (let i = 0; i < 4; i++) K.at(0, by + 2.38, 0, i * Math.PI / 2, () => K.box(3.2, 0.08, 2.2, 0, 1.6, 0.9, '#3a3e42', { rx: Math.atan2(3.4, 1.3), jit: 0 }));
    K.cyl(0.03, 0.03, 1.2, 0, by + 6.3, 0, '#c8a050', { seg: 5 }); K.box(0.6, 0.05, 0.05, 0, by + 6.6, 0, '#c8a050', { jit: 0 });
  });
  // steps and a picket fence
  for (let i = 0; i < 4; i++) K.slab(2.4, 0.8 - i * 0.2, 0.35, 0, -0.7, D / 2 + 2.6 + i * 0.35, '#9a968e');
  for (let x = -6; x <= 6; x += 0.25) if (Math.abs(x) > 1.6) K.slab(0.08, 0.9, 0.03, x, 0, D / 2 + 5, white, { jit: 0 });
  K.slab(12, 0.06, 0.05, 0, 0.7, D / 2 + 5, white, { jit: 0 });
  K.sign('FLATS COMMUNITY CHURCH\nSunday service 9 am', 2.8, 1.0, -4, 1.1, D / 2 + 5.06, { bg: '#f2efe6', fg: '#2a3a30', flat: true });
  return { W, D, door: { x: 0, z: D / 2 + 4.0 }, foot: [[-W / 2, W / 2, -D / 2, D / 2 + 2.4]] };
}
// a rodeo arena: an oval pipe-rail fence, roping chutes, a grandstand and an announcer's booth
function arena(K, o) {
  const A = 26, B = 16, rail = '#c8ccd0';
  for (let i = 0; i < 72; i++) {
    const a0 = i / 72 * Math.PI * 2, a1 = (i + 1) / 72 * Math.PI * 2, gate = i >= 34 && i <= 37;
    const p0 = [Math.cos(a0) * A, Math.sin(a0) * B], p1 = [Math.cos(a1) * A, Math.sin(a1) * B];
    if (i % 3 === 0) K.cyl(0.07, 0.07, 1.8, p0[0], 0.9, p0[1], '#6a6e72', { seg: 6 });
    if (gate) continue;
    for (const y of [0.6, 1.1, 1.6]) K.beam([p0[0], y, p0[1]], [p1[0], y, p1[1]], 0.06, 0, rail, { round: true, seg: 5, jit: 0 });
  }
  // chutes on the far side
  K.at(0, 0, -B - 2.2, 0, () => { for (let x = -6; x <= 6; x += 2) { K.slab(0.12, 1.9, 3.5, x, 0, 0, '#8a6a48'); } K.slab(12.2, 0.12, 3.5, 0, 1.9, 0, '#7a5a3a'); K.slab(12.2, 0.15, 0.15, 0, 2.6, -1.6, '#7a5a3a'); });
  // grandstand
  K.at(0, 0, B + 5, Math.PI, () => {
    for (let r = 0; r < 6; r++) { K.slab(22, 0.1, 0.5, 0, 0.45 + r * 0.45, r * 0.75, '#c8ccd0'); K.slab(22, 0.45 + r * 0.45, 0.06, 0, 0, r * 0.75 - 0.25, '#7a7e82'); }
    for (let x = -11; x <= 11; x += 2.75) K.beam([x, 0, -0.3], [x, 3.2, 4.4], 0.12, 0.12, '#6a6e72');
    K.slab(4, 2.4, 3, 0, 3.0, 4.0, '#8a6a48'); K.box(3.4, 0.9, 0.05, 0, 4.3, 2.48, '#20262a', { glass: true, jit: 0 }); K.box(4.6, 0.12, 3.6, 0, 5.5, 4.0, '#5a5e62', { rx: -0.05 });
  });
  K.at(-A - 2, 0, 0, Math.PI / 2, () => { for (const x of [-1.5, 1.5]) K.cyl(0.12, 0.14, 4.2, x, 2.1, 0, '#6a4a30', { seg: 8 }); K.box(3.6, 0.8, 0.12, 0, 3.8, 0, '#5a3a22'); K.sign('FLATS RODEO GROUNDS', 3.4, 0.65, 0, 3.8, 0.07, { bg: '#5a3a22', fg: '#f3e2b0' }); });
  // soft arena dirt
  K.ao = false; K.cyl(1, 1, 0.06, 0, 0.02, 0, '#a88866', { seg: 40, jit: 0 }).applyMatrix4(new THREE.Matrix4().makeScale(A, 1, B)); K.ao = true;
  return { foot: [], A, B };
}
// a livery stable: a big barn with a hayloft, stalls, a corral and a water trough
function livery(K, o) {
  const W = 10, D = 12, H = 3.6, red = '#8a3a2a', trim = '#efe6d4';
  K.slab(W + 0.2, 0.5, D + 0.2, 0, -0.45, 0, '#8a847c');
  for (const s of [-1, 1]) K.at(s * W / 2, 0, 0, s * Math.PI / 2, () => { K.battens(-D / 2, D / 2, 0, H, red); for (const z of [-3, 0, 3]) K.window(0.8, 0.6, z, 2.2, { frame: trim, mx: 0, my: 0 }); });
  K.at(0, 0, -D / 2, Math.PI, () => K.battens(-W / 2, W / 2, 0, H, red));
  // gambrel roof
  const yA = H, yB = H + 2.2, yC = H + 3.4, xA = W / 2 + 0.3, xB = W / 2 - 1.2;
  for (const s of [-1, 1]) {
    K.beam([s * xA, yA, -D / 2 - 0.3], [s * xA, yA, D / 2 + 0.3], 0.1, 0.1, trim);
    K.at(0, 0, 0, 0, () => { const L1 = Math.hypot(xA - xB, yB - yA), a1 = Math.atan2(yB - yA, xA - xB); K.box(L1, 0.12, D + 0.6, s * (xA + xB) / 2, (yA + yB) / 2, 0, '#4a4e52', { rz: s * a1 }); const L2 = Math.hypot(xB, yC - yB), a2 = Math.atan2(yC - yB, xB); K.box(L2, 0.12, D + 0.6, s * xB / 2, (yB + yC) / 2, 0, '#4a4e52', { rz: s * a2 }); });
  }
  for (const z of [-D / 2, D / 2]) K.at(0, 0, z, z > 0 ? 0 : Math.PI, () => K.prism([[-xA + 0.3, yA], [-xB, yB], [0, yC], [xB, yB], [xA - 0.3, yA]], 0.1, 0, red));
  K.at(0, 0, D / 2, 0, () => {
    K.battens(-W / 2, -1.9, 0, H, red); K.battens(1.9, W / 2, 0, H, red);
    for (const s of [-1, 1]) { K.slab(1.8, 3.0, 0.08, s * 2.9, 0.05, 0.6, red); K.beam([s * 2.0, 0.2, 0.65], [s * 3.8, 2.9, 0.65], 0.12, 0.04, trim); K.beam([s * 3.8, 0.2, 0.65], [s * 2.0, 2.9, 0.65], 0.12, 0.04, trim); }
    K.box(1.6, 1.1, 0.06, 0, H + 1.3, 0.05, '#2a1a12'); // hayloft door
    K.slab(2.2, 0.15, 1.0, 0, H + 2.4, 0.5, '#6a4a30');
    K.box(4.4, 0.7, 0.08, 0, H + 0.4, 0.08, '#efe6d4'); K.sign(o.name || 'FLATS LIVERY', 4.2, 0.55, 0, H + 0.4, 0.13, { bg: '#efe6d4', fg: '#8a3a2a', flat: true });
  });
  // corral and trough
  K.at(W / 2 + 7, 0, 2, 0, () => {
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; K.at(0, 0, 0, a, () => { for (let x = -6; x <= 6; x += 3) K.cyl(0.1, 0.12, 1.7, x, 0.85, 6, '#7a5a3a', { seg: 6 }); for (const y of [0.6, 1.25]) K.box(12, 0.12, 0.08, 0, y, 6, '#8a6a48'); }); }
    K.slab(2.4, 0.55, 0.7, 2, 0, -3.5, '#8a8a8a'); K.slab(2.2, 0.05, 0.5, 2, 0.5, -3.5, '#3a6a8a', { glass: true, jit: 0 });
    for (let i = 0; i < 5; i++) K.slab(1.1, 0.5, 0.5, -3 + (i % 3) * 1.15, Math.floor(i / 3) * 0.5, -4, '#d8c070', { jit: 0.08 }); // hay bales
  });
  return { W, D, door: { x: 0, z: D / 2 + 1.5 }, foot: [[-W / 2, W / 2, -D / 2, D / 2]], corral: { x: W / 2 + 7, z: 2 } };
}
// a homestead cabin restored in stages: 0 cleared footings, 1 floor and sill logs, 2 walls, 3 roof, 4 finished with a porch and smoke
function restored(K, o) {
  const st = o.stage ?? 4, W = 8, D = 6.5, H = 2.9, logC = o.logC || '#8a5a34', roofC = '#3d5a44';
  K.slab(W + 0.4, 0.5, D + 0.4, 0, -0.45, 0, '#9a968e'); // stone footings
  if (st >= 1) { for (let z = -D / 2; z <= D / 2; z += 0.2) K.slab(W, 0.08, 0.19, 0, 0.05, z, '#9a7a58', { jit: 0.08 }); K.at(0, 0, D / 2, 0, () => K.logs(-W / 2, W / 2, 0.1, 0.5, logC)); K.at(0, 0, -D / 2, 0, () => K.logs(-W / 2, W / 2, 0.1, 0.5, logC)); }
  if (st >= 2) {
    K.at(0, 0, D / 2, 0, () => { K.logs(-W / 2, -0.6, 0.5, H, logC); K.logs(0.6, W / 2, 0.5, H, logC); K.logs(-0.6, 0.6, 2.3, H, logC); if (st >= 4) { K.door(1.0, 2.0, 0, 0.12, { color: '#5a3a22', frame: '#4a2e1a' }); for (const x of [-2.5, 2.5]) K.window(1.0, 1.0, x, 1.1, { frame: '#efe6d4', shutters: '#3d5a44' }); } });
    K.at(0, 0, -D / 2, 0, () => K.logs(-W / 2, W / 2, 0.5, H, logC));
    for (const s of [-1, 1]) K.at(s * W / 2, 0, 0, Math.PI / 2, () => K.logs(-D / 2, D / 2, 0.1, H, logC));
  } else if (st === 0) for (let i = 0; i < 6; i++) K.cyl(0.15, 0.15, jr(2, 4), jr(-5, 5), 0.15, D / 2 + jr(1, 3), logC, { rz: Math.PI / 2, ry: jr(0, 3), seg: 8 }); // a stack of new logs
  if (st >= 3) K.gable(W, D, H, 0.75, 0.5, roofC, { seams: 0.45, seamCol: '#4e6e56', fascia: '#efe6d4', gable: logC, gableBattens: '#7a4a2a', ridge: '#2e4434' });
  if (st >= 4) {
    K.chimney(-W / 2 - 0.3, 0, 1.0, -0.3, H + 3.2, '#8a8278');
    K.at(0, 0, D / 2, 0, () => K.porch(-W / 2, W / 2, 2.0, 0.5, { posts: 4, postH: 2.2, deck: '#8a6440', post: '#8a5a34' }));
    K.at(W / 2 + 1.4, 0, -1, 0, () => { for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) K.cyl(0.11, 0.11, 0.55, 0, 0.12 + r * 0.21, -0.6 + i * 0.24 + (r % 2) * 0.12, '#8a6a48', { rz: Math.PI / 2, seg: 7, jit: 0.12 }); });
  }
  if (st < 4) { // scaffold, sawhorses and a lumber pile
    K.at(W / 2 + 2, 0, 2, 0.3, () => { for (let i = 0; i < 6; i++) K.slab(3.6, 0.05, 0.2, 0, i * 0.06, i * 0.02, '#c8a878', { jit: 0.06 }); for (const x of [-1.2, 1.2]) { K.beam([x, 0, -0.3], [x, 0.7, 0], 0.06, 0.06, '#8a6a48'); K.beam([x, 0, 0.3], [x, 0.7, 0], 0.06, 0.06, '#8a6a48'); } });
  }
  return { foot: [[-W / 2, W / 2, -D / 2, D / 2]], door: { x: 0, z: D / 2 + 2.6 } };
}
// ------------------------------------------------------------------ the catalogue
const MAKERS = { storefront, church, arena, livery, restored, ranger: rangerStation, aframe: aframeLodge, adobe: adobePost, service: serviceStation, workshop, ruin, mine, lookout, dock };
export function makeBuilding(type, opts, mats) {
  const K = new Kit(opts.seed || 7);
  const meta = MAKERS[type](K, opts);
  const g = K.build(type, mats);
  g.userData.meta = meta;
  return g;
}
