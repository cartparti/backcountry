// blocky.js: the ranger as a simple, chunky figure. The body is built from soft-edged blocks, and the clothes and
// accessories are blocks too, all riding the same 21-bone skeleton as before (mocap, IK, climbing and ragdoll
// are unchanged). Everything except a swinging ponytail is one skinned mesh, so it costs a single draw call.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toonify } from './hair.js';

export const OPTIONS = {
  hair: [['bald', 'Bald'], ['buzz', 'Buzz'], ['short', 'Short'], ['swept', 'Quiff'], ['curly', 'Curly'], ['mohawk', 'Mohawk'], ['bob', 'Bob'], ['long', 'Long'], ['mullet', 'Mullet'], ['ponytail', 'Ponytail'], ['bun', 'Top bun'], ['braids', 'Braids'], ['afro', 'Afro']],
  beard: [['none', 'None'], ['stubble', 'Stubble'], ['mustache', 'Mustache'], ['goatee', 'Goatee'], ['chops', 'Chops'], ['full', 'Full beard'], ['mountain', 'Mountain man']],
  eyeS: [['dot', 'Dots'], ['round', 'Round'], ['tall', 'Tall'], ['sleepy', 'Sleepy'], ['happy', 'Happy']],
  brows: [['soft', 'Soft'], ['thick', 'Thick'], ['arched', 'Arched'], ['stern', 'Stern'], ['none', 'None']],
  nose: [['button', 'Button'], ['long', 'Long'], ['broad', 'Broad'], ['tiny', 'Tiny']],
  mouth: [['smile', 'Smile'], ['flat', 'Calm'], ['grin', 'Grin'], ['smirk', 'Smirk']],
  hat: [['none', 'None'], ['cowboy', 'Cowboy'], ['cap', 'Ball cap'], ['trucker', 'Trucker'], ['blaze', 'Blaze cap'], ['beanie', 'Beanie'], ['pom', 'Pom beanie'], ['trapper', 'Trapper'], ['bucket', 'Bucket'], ['boonie', 'Boonie'], ['sunhat', 'Sun hat'], ['flatcap', 'Flat cap'], ['visor', 'Visor'], ['headlamp', 'Headlamp'], ['helmet', 'Climbing helmet'], ['earmuffs', 'Earmuffs']],
  glasses: [['none', 'None'], ['shades', 'Shades'], ['aviators', 'Aviators'], ['round', 'Round specs'], ['sport', 'Sport'], ['goggles', 'Goggles']],
  neck: [['none', 'None'], ['bandana', 'Bandana'], ['scarf', 'Scarf'], ['gaiter', 'Gaiter']],
  top: [['flannel', 'Flannel'], ['buffalo', 'Buffalo check'], ['tee', 'Tee'], ['tank', 'Tank'], ['henley', 'Henley'], ['rolled', 'Rolled sleeves'], ['rugby', 'Rugby'], ['sweater', 'Knit sweater'], ['hoodie', 'Hoodie'], ['vest', 'Fleece vest'], ['huntvest', 'Blaze vest'], ['denim', 'Denim jacket'], ['shell', 'Rain shell'], ['puffer', 'Puffer'], ['parka', 'Parka'], ['camo', 'Camo jacket']],
  legs: [['jeans', 'Jeans'], ['cargo', 'Cargo'], ['chinos', 'Chinos'], ['hiking', 'Hiking pants'], ['joggers', 'Joggers'], ['camo', 'Camo'], ['shorts', 'Shorts'], ['skirt', 'Trail skirt'], ['overalls', 'Overalls'], ['bibs', 'Snow bibs'], ['waders', 'Waders']],
  boots: [['hiking', 'Hikers'], ['mountain', 'Mountaineering'], ['cowboy', 'Cowboy'], ['muck', 'Muck boots'], ['runners', 'Trail runners'], ['moccasins', 'Moccasins'], ['sandals', 'Sandals']],
  gloves: [['none', 'None'], ['work', 'Work'], ['fingerless', 'Fingerless'], ['mitts', 'Mittens']],
  pack: [['none', 'None'], ['daypack', 'Daypack'], ['frame', 'Frame pack'], ['hunting', 'Hunting pack'], ['hydration', 'Hydration'], ['sling', 'Sling bag'], ['fanny', 'Hip pack']],
  extra: [['none', 'None'], ['binos', 'Binoculars'], ['radio', 'Radio'], ['camera', 'Camera'], ['knife', 'Knife'], ['spray', 'Bear spray']],
};
// colours an item starts in when you pick it (you can recolour it after)
export const SUGGEST = {
  hat: { cowboy: ['#8a6a44', '#3a2a1e'], cap: ['#3f6a46', '#e6dccb'], trucker: ['#24304a', '#e6dccb'], blaze: ['#ff7a1a', '#262626'], beanie: ['#5a3e28', '#5a3e28'], pom: ['#b03028', '#e6dccb'], trapper: ['#5a6040', '#e6dccb'],
    bucket: ['#b89a6a', '#5a3e28'], boonie: ['#5a6040', '#3a2a1e'], sunhat: ['#d9c38a', '#5a3e28'], flatcap: ['#6a5a4a', '#6a5a4a'], visor: ['#e6dccb', '#2f5a6a'], headlamp: ['#262626', '#4a4f55'], helmet: ['#d4a72c', '#262626'], earmuffs: ['#262626', '#b03028'] },
  top: { flannel: ['#b03028', '#262626'], buffalo: ['#b03028', '#1c1c1c'], tee: ['#e6dccb', '#262626'], tank: ['#3a5a8a', '#262626'], henley: ['#5a6040', '#8a6a44'], rolled: ['#2f5a6a', '#e6dccb'], rugby: ['#24304a', '#d4a72c'], sweater: ['#e6dccb', '#b89a6a'],
    hoodie: ['#4a4f55', '#e6dccb'], vest: ['#3f6a46', '#e6dccb'], huntvest: ['#ff7a1a', '#5a6040'], denim: ['#4a6a9a', '#c89a4a'], shell: ['#d4a72c', '#262626'], puffer: ['#3a5a8a', '#262626'], parka: ['#3f6a46', '#e6dccb'], camo: ['#5a6040', '#3a3a28'] },
  legs: { jeans: ['#3a5a8a', '#5a3e28'], cargo: ['#8a6a44', '#5a3e28'], chinos: ['#b89a6a', '#5a3e28'], hiking: ['#4a4f55', '#262626'], joggers: ['#262626', '#e6dccb'], camo: ['#5a6040', '#3a3a28'], shorts: ['#8a6a44', '#5a3e28'],
    skirt: ['#5a6040', '#262626'], overalls: ['#3a5a8a', '#d4a72c'], bibs: ['#b03028', '#262626'], waders: ['#4a5040', '#262626'] },
  boots: { hiking: ['#8a6a44', '#262626'], mountain: ['#b03028', '#262626'], cowboy: ['#7a4a2a', '#3a2a1e'], muck: ['#3f6a46', '#5a3e28'], runners: ['#4a4f55', '#e6dccb'], moccasins: ['#b89a6a', '#e6dccb'], sandals: ['#5a3e28', '#262626'] },
  pack: { daypack: ['#3f6a46', '#262626'], frame: ['#b03028', '#3a5a8a'], hunting: ['#5a6040', '#3a3a28'], hydration: ['#2f5a6a', '#262626'], sling: ['#8a6a44', '#262626'], fanny: ['#d4a72c', '#262626'] },
};
const SK = ['#f5d9c4', '#ecc4a4', '#dfab84', '#c99064', '#a8714a', '#865636', '#633d26', '#4a2c1c'];
const EY = ['#3a2616', '#6a4a2a', '#4f7fa8', '#5a8a5a', '#7a8a8a', '#202020'];

// ---------------------------------------------------------------- material: soft cel shading + cloth patterns
// patterns are computed from the rest-pose position, so they stay put on the cloth as the body moves
export function blockyMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 c2;\nattribute float pat;\nvarying vec3 vBP;\nvarying vec3 vC2;\nvarying float vPat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = position; vC2 = c2; vPat = pat;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBP; varying vec3 vC2; varying float vPat;
float bh(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float bn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(bh(i), bh(i + vec3(1,0,0)), f.x), mix(bh(i + vec3(0,1,0)), bh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(bh(i + vec3(0,0,1)), bh(i + vec3(1,0,1)), f.x), mix(bh(i + vec3(0,1,1)), bh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float sq(float x, float w) { float f = fract(x), a = fwidth(x) + 1e-4; return smoothstep(0.5 - w - a, 0.5 - w + a, f) - smoothstep(0.5 + w - a, 0.5 + w + a, f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 p = vBP; float k = vPat; vec3 c = diffuseColor.rgb;
  if (k > 0.5 && k < 1.5) { // flannel check
    vec2 q = vec2(p.x + p.z * 0.6, p.y) / 0.055; float a = sq(q.x, 0.2), b = sq(q.y, 0.2), l = max(sq(q.x + 0.5, 0.03), sq(q.y + 0.5, 0.03));
    c = mix(c, vC2, clamp((a + b) * 0.42, 0.0, 0.85)); c = mix(c, vec3(0.85, 0.82, 0.75), l * 0.35);
  } else if (k < 2.5 && k > 1.5) { // buffalo check
    vec2 q = vec2(p.x + p.z * 0.6, p.y) / 0.11; float a = sq(q.x, 0.25), b = sq(q.y, 0.25);
    c = mix(c, vC2, a * b + (a + b - 2.0 * a * b) * 0.45);
  } else if (k < 3.5 && k > 2.5) { // camo
    float n1 = bn(p * 9.0), n2 = bn(p * 9.0 + 7.3), n3 = bn(p * 13.0 + 3.1);
    c = mix(c, vC2, step(0.55, n1)); c = mix(c, c * 0.55, step(0.62, n2)); c = mix(c, mix(c, vec3(0.55, 0.5, 0.38), 0.5), step(0.7, n3));
  } else if (k < 4.5 && k > 3.5) { // quilted puffer
    float d = abs(fract(p.y / 0.065) - 0.5) * 2.0; c *= mix(0.72, 1.06, smoothstep(0.0, 0.5, d));
  } else if (k < 5.5 && k > 4.5) { // knit ribs
    c *= 0.9 + 0.1 * sq((p.x * 0.8 + p.z) / 0.014, 0.22);
  } else if (k < 6.5 && k > 5.5) { // denim
    c *= 0.9 + 0.12 * bn(vec3((p.x + p.y + p.z) * 260.0, p.y * 30.0, 0.0));
  } else if (k < 7.5 && k > 6.5) { // rugby stripes
    c = mix(c, vC2, sq(p.y / 0.085, 0.22));
  } else if (k < 8.5 && k > 7.5) { // fleece
    c *= 0.94 + 0.08 * bn(p * 140.0);
  }
  diffuseColor.rgb = c; }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.8, step(8.5, vPat) * step(vPat, 9.5));\n#include <opaque_fragment>');
    toonify(sh);
  };
  m.customProgramCacheKey = () => 'blocky1';
  return m;
}

// ---------------------------------------------------------------- mesh assembly
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const GEO = new Map();
function rbox(w, h, d, r, seg) {
  const k = `${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${r.toFixed(3)},${seg}`;
  let g = GEO.get(k);
  if (!g) { if (GEO.size > 600) GEO.clear(); g = r > 0.0015 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)) : new THREE.BoxGeometry(w, h, d); GEO.set(k, g); }
  return g;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color(), _c2 = new THREE.Color();
export class Mesher {
  constructor(BI) { this.BI = BI; this.P = []; this.N = []; this.C = []; this.C2 = []; this.T = []; this.SI = []; this.SW = []; this.I = []; this.n = 0; }
  push(geo, m, o) {
    const p = geo.attributes.position, nr = geo.attributes.normal, nm = new THREE.Matrix3().getNormalMatrix(m), base = this.n;
    _c.set(o.c); _c2.set(o.c2 ?? o.c);
    const b0 = this.BI(o.bone), b1 = o.child ? this.BI(o.child) : b0;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(m); _n.fromBufferAttribute(nr, i).applyMatrix3(nm).normalize();
      this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); this.C.push(_c.r, _c.g, _c.b); this.C2.push(_c2.r, _c2.g, _c2.b); this.T.push(o.pat || 0);
      let w = 0;
      if (o.child && o.ja) { const a = o.ja, d = o.jd; const t = ((_v.x - a[0]) * d[0] + (_v.y - a[1]) * d[1] + (_v.z - a[2]) * d[2]) / d[3]; w = 0.5 * smooth((t - 0.8) / 0.32); }
      this.SI.push(b0, b1, 0, 0); this.SW.push(1 - w, w, 0, 0);
    }
    if (geo.index) for (const k of geo.index.array) this.I.push(base + k); else for (let i = 0; i < p.count; i++) this.I.push(base + i);
    this.n += p.count;
  }
  // a block centred at c, size s = [w, h, d], turned by rot (Euler XYZ)
  box(c, s, o) {
    const r = o.r ?? Math.min(s[0], s[1], s[2]) * 0.24;
    _q.setFromEuler(_e.set(...(o.rot || [0, 0, 0])));
    this.push(rbox(s[0], s[1], s[2], r, o.seg || 1), _m.compose(_v.set(c[0], c[1], c[2]), _q, new THREE.Vector3(1, 1, 1)), o);
  }
  cyl(c, rt, rb, h, o) {
    const g = new THREE.CylinderGeometry(rt, rb, h, o.n || 10, 1);
    _q.setFromEuler(_e.set(...(o.rot || [0, 0, 0])));
    this.push(g, _m.compose(_v.set(c[0], c[1], c[2]), _q, new THREE.Vector3(1, 1, o.sz || 1)), o);
  }
  // a block running along the bone from joint a to joint b (t0..t1 of its length, extended by e0 / e1), w across, d front to back
  seg(a, b, w, d, o) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz), u = [dx / L, dy / L, dz / L];
    const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, e0 = o.e0 ?? 0, e1 = o.e1 ?? 0, off = o.off || [0, 0, 0];
    const s0 = t0 * L - e0, s1 = t1 * L + e1, len = s1 - s0, mid = (s0 + s1) / 2;
    const c = [a[0] + u[0] * mid + off[0], a[1] + u[1] * mid + off[1], a[2] + u[2] * mid + off[2]];
    const Y = new THREE.Vector3(...u), ref = Math.abs(Y.x) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
    const X = ref.clone().addScaledVector(Y, -Y.dot(ref)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
    _m.makeBasis(X, Y, Z).setPosition(c[0], c[1], c[2]);
    const r = o.r ?? Math.min(w, d) * 0.28;
    this.push(rbox(w, len, d, r, o.seg || 1), _m.clone(), Object.assign({ ja: a, jd: [u[0], u[1], u[2], L] }, o));
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    g.setAttribute('c2', new THREE.Float32BufferAttribute(this.C2, 3));
    g.setAttribute('pat', new THREE.Float32BufferAttribute(this.T, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.SI, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.SW, 4));
    g.setIndex(this.I);
    return g;
  }
}
const mix = (a, b, t) => '#' + _c.set(a).lerp(_c2.set(b), t).getHexString();
const dark = (a, k) => '#' + _c.set(a).multiplyScalar(k).getHexString();

const TOPS = {
  flannel: { sl: 'long', pat: 1, collar: 1, pockets: 1, placket: 1 }, buffalo: { sl: 'long', pat: 2, collar: 1, pockets: 1, placket: 1 },
  tee: { sl: 'short' }, tank: { sl: 'none' }, henley: { sl: 'long', buttons: 1 }, rolled: { sl: 'rolled', collar: 1, placket: 1, pockets: 1 },
  rugby: { sl: 'long', pat: 7, collar: 2 }, sweater: { sl: 'long', pat: 5, roll: 1, cuff: 1 }, hoodie: { sl: 'long', hood: 1, pouch: 1, strings: 1, cuff: 1 },
  vest: { sl: 'under', pat: 8, zip: 1, high: 1 }, huntvest: { sl: 'under', under: 3, pockets: 1 }, denim: { sl: 'long', pat: 6, collar: 1, pockets: 1, cuff: 1, placket: 1 },
  shell: { sl: 'long', zip: 1, hood: 1, cuff: 1 }, puffer: { sl: 'long', pat: 4, zip: 1, high: 1, bulk: 0.012 }, parka: { sl: 'long', zip: 1, skirt: 1, ruff: 1, hood: 1, bulk: 0.012, pockets: 1 },
  camo: { sl: 'long', pat: 3, collar: 1, pockets: 1 },
};
const LEGS = {
  jeans: { pat: 6, belt: 1 }, cargo: { pockets: 1, belt: 1 }, chinos: { belt: 1 }, hiking: { knee: 1 }, joggers: { cuff: 1, taper: 1 }, camo: { pat: 3, pockets: 1 },
  shorts: { short: 1, belt: 1 }, skirt: { skirt: 1 }, overalls: { pat: 6, bib: 1 }, bibs: { bib: 1, bulk: 0.01, cuff: 1 }, waders: { bib: 1, waders: 1 },
};
const BOOT_TOP = { hiking: 0.17, mountain: 0.22, cowboy: 0.3, muck: 0.36, runners: 0.09, moccasins: 0.12, sandals: 0.03 };

// ---------------------------------------------------------------- the figure
export function buildBlocky(L, J, BONES) {
  const BI = n => BONES.indexOf(n), M = new Mesher(BI), T = new Mesher(BI);
  const fem = L.frame === 'f', bk = [0.88, 1, 1.15][L.build ?? 1] || 1;
  const skin = SK[L.skin] ?? SK[2], hairC = L.hairC || '#3e2a1c', eyeC = EY[L.eyes] ?? EY[0];
  const top = TOPS[L.top] || TOPS.flannel, legs = LEGS[L.legs] || LEGS.jeans;
  const tC = L.topC || '#b03028', tC2 = L.topC2 || '#262626', lC = L.legC || '#3a5a8a', lC2 = L.legC2 || '#24304a';
  let boots = L.boots || 'hiking', bC = L.bootC || '#8a6a44', bC2 = L.bootC2 || '#262626';
  if (legs.waders) { boots = 'muck'; bC = lC2; bC2 = dark(lC2, 0.7); }
  const hatC = L.hatC || '#8a6a44', hatC2 = L.hatC2 || '#3a2a1e', pC = L.packC || '#3f6a46', pC2 = L.packC2 || '#262626';
  const neck = L.neck || (L.bandana ? 'bandana' : 'none'), nC = L.neckC || L.bandanaC || '#b03028';
  const gl = L.gloves || 'none', gC = L.gloveC || '#8a6a44';
  const S = { c: skin };
  const sx = s => (s === 'L' ? 1 : -1);

  // --- proportions: a big friendly head, a sturdy torso
  const hs = fem ? 0.97 : 1, HW = 0.25 * hs, HH = 0.27 * hs, HD = 0.25 * hs;
  const hy = J.neck[1] + 0.045 + HH / 2, hz = J.head[2] + 0.012, yT = hy + HH / 2, zF = hz + HD / 2, zB = hz - HD / 2;
  const TW = (fem ? 0.33 : 0.37) * bk, TD = 0.21 * Math.pow(bk, 0.8), tz = (J.chest[2] + J.neck[2]) / 2;
  const yC0 = J.spine[1] + 0.08, yC1 = J.neck[1] + 0.005, yH = J.hips[1];
  const AW = (fem ? 0.088 : 0.097) * bk, LW = (fem ? 0.158 : 0.155) * bk;
  const head = (c, s, o) => M.box(c, s, Object.assign({ bone: 'head' }, o));

  // --- head, face
  head([0, hy, hz], [HW, HH, HD], { c: skin, r: 0.05, seg: 2 });
  M.seg([0, J.neck[1] - 0.05, J.neck[2] - 0.01], [0, hy - HH / 2 + 0.03, J.neck[2]], 0.1 * bk, 0.1, { c: skin, bone: 'neck' });
  for (const s of ['L', 'R']) head([sx(s) * (HW / 2 + 0.008), hy - 0.01, hz - 0.01], [0.022, 0.058, 0.042], { c: dark(skin, 0.94) });
  const ey = hy + 0.008, ex = 0.056, fz = zF + 0.0015, es = L.eyeS || 'dot', eDark = mix('#0e0b09', eyeC, 0.45);
  for (const s of [1, -1]) {
    const sz = { dot: [0.026, 0.03], round: [0.034, 0.034], tall: [0.024, 0.046], sleepy: [0.034, 0.016], happy: [0.036, 0.01] }[es] || [0.026, 0.03];
    head([s * ex, ey + (es === 'happy' ? 0.006 : 0), fz], [sz[0], sz[1], 0.006], { c: eDark, r: 0.002 });
    if (es !== 'happy') head([s * ex + 0.006, ey + sz[1] * 0.22, fz + 0.003], [0.008, 0.008, 0.004], { c: '#ffffff', r: 0.001 });
    if (es === 'happy') for (const k of [-1, 1]) head([s * ex + k * 0.017, ey - 0.001, fz], [0.01, 0.01, 0.006], { c: eDark, r: 0.002 });
    const br = L.brows || 'soft';
    if (br !== 'none') {
      const bw = br === 'thick' ? [0.05, 0.016] : [0.044, 0.01], tilt = br === 'stern' ? -s * 0.28 : br === 'arched' ? s * 0.22 : 0;
      head([s * ex, ey + 0.04 + (es === 'tall' ? 0.008 : 0), fz + 0.001], [bw[0], bw[1], 0.006], { c: dark(hairC, 0.9), r: 0.002, rot: [0, 0, tilt] });
    }
  }
  const nose = L.nose || 'button';
  const ns = { button: [0.03, 0.03, 0.022], long: [0.026, 0.05, 0.028], broad: [0.046, 0.032, 0.022], tiny: [0.018, 0.018, 0.014] }[nose] || [0.03, 0.03, 0.022];
  head([0, hy - 0.026, zF + ns[2] / 2 - 0.004], ns, { c: dark(skin, 0.97), r: 0.008 });
  // cheeks
  for (const s of [1, -1]) head([s * 0.075, hy - 0.04, zF + 0.0005], [0.03, 0.016, 0.004], { c: mix(skin, '#d86060', 0.25), r: 0.002 });
  const beard = L.beard || 'none', bz = beard === 'full' || beard === 'mountain' ? 0.014 : 0;
  const my = hy - 0.072, mz = zF + 0.002 + bz, mo = L.mouth || 'smile', lipC = mix(skin, '#3a1410', 0.7);
  if (mo === 'smile') { head([0, my, mz], [0.036, 0.008, 0.005], { c: lipC, r: 0.002 }); for (const s of [1, -1]) head([s * 0.021, my + 0.004, mz], [0.012, 0.008, 0.005], { c: lipC, r: 0.002, rot: [0, 0, s * 0.6] }); }
  else if (mo === 'flat') head([0, my, mz], [0.04, 0.007, 0.005], { c: lipC, r: 0.002 });
  else if (mo === 'grin') { head([0, my, mz], [0.052, 0.022, 0.005], { c: '#3a1410', r: 0.004 }); head([0, my + 0.005, mz + 0.002], [0.044, 0.008, 0.004], { c: '#f4f0e6', r: 0.002 }); }
  else { head([0.004, my, mz], [0.034, 0.008, 0.005], { c: lipC, r: 0.002 }); head([0.025, my + 0.006, mz], [0.014, 0.008, 0.005], { c: lipC, r: 0.002, rot: [0, 0, 0.7] }); }

  // --- facial hair
  const fh = (c, s, o = {}) => head(c, s, Object.assign({ c: hairC, r: 0.006 }, o));
  if (beard === 'stubble') { head([0, hy - 0.085, hz + 0.04], [HW + 0.003, 0.1, HD * 0.7], { c: mix(skin, hairC, 0.32), r: 0.03 }); }
  if (beard === 'mustache' || beard === 'goatee' || beard === 'full' || beard === 'mountain' || beard === 'chops') fh([0, my + 0.017, zF + 0.006 + bz * 0.6], [0.07, 0.018, 0.012], { r: 0.005 });
  if (beard === 'goatee') fh([0, hy - HH / 2 + 0.03, zF + 0.004], [0.05, 0.05, 0.014]);
  if (beard === 'chops') for (const s of [1, -1]) fh([s * (HW / 2 - 0.02), hy - 0.06, hz + 0.06], [0.046, 0.1, 0.08]);
  if (beard === 'full' || beard === 'mountain') {
    const drop = beard === 'mountain' ? 0.08 : 0;
    fh([0, hy - HH / 2 + 0.035 - drop / 2, hz + 0.04], [HW + 0.02, 0.09 + drop, HD * 0.75], { r: 0.03 });
    for (const s of [1, -1]) fh([s * (HW / 2 + 0.004), hy - 0.045, hz + 0.02], [0.022, 0.1, HD * 0.6]);
  }

  // --- hair
  const hasHat = L.hat && L.hat !== 'none', hst = L.hair || 'short';
  // under a hat, hair only shows below the hat's lower edge: anything above that line is trimmed away, so no hair
  // pokes through a crown or a brim (straps, visors and earmuffs leave the top of the head bare)
  const COVER = { cowboy: yT - 0.04, cap: yT - 0.05, trucker: yT - 0.05, blaze: yT - 0.05, beanie: yT - 0.082, pom: yT - 0.082, trapper: yT - 0.082,
    bucket: yT - 0.058, boonie: yT - 0.058, sunhat: yT - 0.058, flatcap: yT - 0.045, helmet: yT - 0.06 };
  const cover = hasHat && COVER[L.hat] != null ? COVER[L.hat] : Infinity;
  const hc = hst === 'buzz' ? mix(skin, hairC, 0.7) : hairC;
  const H = (c, s, o = {}) => {
    const top = c[1] + s[1] / 2, bot = c[1] - s[1] / 2;
    if (top > cover) { if (bot >= cover - 0.006) return; const h = cover - bot; c = [c[0], bot + h / 2, c[2]]; s = [s[0], h, s[2]]; o = Object.assign({}, o, { r: Math.min(o.r ?? 0.012, h * 0.4) }); }
    return head(c, s, Object.assign({ c: hc, r: 0.012 }, o));
  };
  if (hst !== 'bald') {
    const inf = hst === 'buzz' ? 0.005 : 0.015, capH = HH * 0.3;
    if (hst !== 'mohawk' && !(hst === 'afro' && !hasHat)) {
      H([0, yT - capH / 2 + inf, hz - inf * 0.2], [HW + inf * 2, capH, HD + inf * 2], { r: 0.03, seg: 2 });                 // crown
      H([0, hy + 0.0, zB + 0.03 - inf], [HW + inf * 2, HH * 0.62, 0.07], { r: 0.02 });                                // back
      for (const s of [1, -1]) H([s * (HW / 2 + inf * 0.6), hy + 0.05, hz - 0.03], [0.022, 0.09, HD * 0.7], { r: 0.008 }); // above the ears
    }
    if (hst === 'short' || hst === 'curly' || hst === 'ponytail' || hst === 'bun' || hst === 'mullet') H([0.02, yT - capH + 0.022, zF - 0.01 + inf], [HW * 0.78, 0.04, 0.04], { rot: [0, 0, -0.08] }); // fringe
    if (hst === 'swept' && !hasHat) H([0, yT + 0.018, zF - 0.035], [HW * 0.82, 0.07, 0.085], { rot: [-0.35, 0, 0], r: 0.025 });
    if (hst === 'swept') H([0, yT - capH + 0.02, zF - 0.01 + inf], [HW * 0.8, 0.03, 0.04]);
    if (hst === 'curly') { let sd = 3; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < (hasHat ? 0 : 14); i++) H([(rn() - 0.5) * HW * 0.9, yT + 0.012 + rn() * 0.015, hz + (rn() - 0.5) * HD * 0.85], [0.05, 0.04, 0.05], { r: 0.015, rot: [rn(), rn(), rn()] }); }
    if (hst === 'mohawk') {
      for (const s of [1, -1]) head([s * (HW / 2 + 0.002), hy + 0.04, hz - 0.01], [0.004, 0.1, HD * 0.8], { c: mix(skin, hairC, 0.45), r: 0.001 });
      H([0, yT + (hasHat ? 0 : 0.03), hz - 0.01], [0.05, hasHat ? 0.02 : 0.08, HD + 0.04], { r: 0.012 });
    }
    if (hst === 'afro' && !hasHat) H([0, yT - 0.02, hz - 0.01], [HW + 0.1, HH * 0.6, HD + 0.08], { r: 0.07, seg: 2 });
    if (hst === 'long' || hst === 'bob' || hst === 'braids') {
      const low = hst === 'long' ? J.neck[1] - 0.1 : hst === 'bob' ? hy - HH / 2 - 0.01 : hy - 0.04;
      H([0, (yT + low) / 2 - 0.02, zB + 0.025], [HW + 0.04, yT - low, 0.08], { r: 0.025 });
      for (const s of [1, -1]) H([s * (HW / 2 + 0.018), (hy + 0.05 + low) / 2 + 0.01, hz - 0.005], [0.04, hy + 0.06 - low, HD * 0.88], { r: 0.015 });
      for (const s of [1, -1]) H([s * 0.055, yT - capH + 0.024, zF - 0.01 + inf], [HW * 0.42, 0.04, 0.04], { rot: [0, 0, s * 0.25] }); // parted fringe
    }
    if (hst === 'braids') for (const s of [1, -1]) for (let i = 0; i < 6; i++) H([s * (HW / 2 + 0.01), hy - 0.07 - i * 0.045, hz + 0.03 + i * 0.012], [0.042, 0.05, 0.042], { r: 0.014, rot: [0, 0.6 * (i % 2), 0] });
    if (hst === 'mullet') H([0, hy - HH / 2 - 0.02, zB + 0.02], [HW * 0.8, 0.14, 0.06], { r: 0.02 });
    if (hst === 'ponytail' || hst === 'bun') {
      T.box([0, 0, 0], [0.04, 0.025, 0.04], { c: '#262626', bone: 'head' });
      if (hst === 'ponytail') { T.box([0, -0.08, -0.02], [0.06, 0.15, 0.05], { c: hairC, r: 0.02, rot: [0.25, 0, 0] }); T.box([0, -0.17, -0.045], [0.045, 0.07, 0.04], { c: hairC, r: 0.016, rot: [0.4, 0, 0] }); }
      else T.box([0, 0.035, 0], [0.085, 0.075, 0.085], { c: hairC, r: 0.03 });
    }
  }
  const tailAt = hst === 'ponytail' ? [0, hy + 0.04, zB - 0.02] : hst === 'bun' ? (hasHat ? [0, hy + 0.02, zB - 0.03] : [0, yT + 0.01, hz - 0.04]) : null;

  // --- headwear
  const hat = L.hat || 'none', hw = (c, s, o = {}) => head(c, s, Object.assign({ c: hatC }, o)), hcy = (c, rt, rb, h, o = {}) => M.cyl(c, rt, rb, h, Object.assign({ c: hatC, bone: 'head' }, o));
  const bandY = yT - 0.055, HWh = HW + 0.045, HDh = HD + 0.045;
  if (hat === 'cowboy') {
    hw([0, yT + 0.025, hz], [HWh - 0.01, 0.12, HDh], { r: 0.035, seg: 2 });
    hw([0, yT + 0.08, hz], [0.04, 0.02, HDh * 0.6], { c: dark(hatC, 0.8), r: 0.008 }); // crease
    hw([0, bandY + 0.03, hz], [HWh + 0.004, 0.03, HDh + 0.004], { c: hatC2, r: 0.01 });
    hcy([0, bandY + 0.01, hz], 0.22, 0.225, 0.016, { sz: 1.12, n: 12 });
    for (const s of [1, -1]) hw([s * 0.2, bandY + 0.035, hz], [0.06, 0.014, 0.34], { rot: [0, 0, s * 0.55], r: 0.006 });
  } else if (hat === 'cap' || hat === 'trucker' || hat === 'blaze') {
    hw([0, yT - 0.005, hz - 0.004], [HWh - 0.01, 0.1, HDh - 0.01], { r: 0.045, seg: 2 });
    if (hat === 'trucker') hw([0, yT - 0.01, zF + 0.016], [HW * 0.86, 0.085, 0.012], { c: hatC2, r: 0.005 });
    hw([0, yT - 0.05, zF + 0.065], [HW * 0.8, 0.014, 0.12], { rot: [0.1, 0, 0], r: 0.006, c: hat === 'cap' ? hatC2 : hatC });
    hw([0, yT + 0.048, hz], [0.022, 0.012, 0.022], { c: hatC2, r: 0.004 });
  } else if (hat === 'beanie' || hat === 'pom' || hat === 'trapper') {
    hw([0, yT - 0.015, hz], [HWh - 0.012, 0.12, HDh - 0.012], { r: 0.05, seg: 2, pat: hat === 'trapper' ? 0 : 5 });
    hw([0, bandY - 0.01, hz], [HWh - 0.002, 0.045, HDh - 0.002], { r: 0.02, pat: 5, c: hat === 'trapper' ? hatC2 : hatC });
    if (hat === 'pom') hw([0, yT + 0.06, hz], [0.065, 0.06, 0.065], { c: hatC2, r: 0.026 });
    if (hat === 'trapper') for (const s of [1, -1]) hw([s * (HW / 2 + 0.022), hy - 0.03, hz - 0.01], [0.03, 0.12, 0.1], { c: hatC2, r: 0.014 });
  } else if (hat === 'bucket' || hat === 'boonie' || hat === 'sunhat') {
    const sun = hat === 'sunhat';
    hcy([0, yT - 0.005, hz], sun ? 0.13 : 0.14, 0.155, sun ? 0.09 : 0.11, { n: 10 });
    hcy([0, bandY + 0.02, hz], 0.158, 0.158, 0.03, { c: hatC2, n: 10 });
    if (hat === 'bucket') hcy([0, bandY - 0.005, hz], 0.16, 0.215, 0.035, { n: 12 });
    else hcy([0, bandY + 0.002, hz], sun ? 0.31 : 0.24, sun ? 0.32 : 0.245, 0.012, { n: 14 });
    if (hat === 'boonie') hw([0, hy - HH / 2 - 0.01, hz + 0.05], [0.12, 0.006, 0.006], { c: hatC2, r: 0.001 });
  } else if (hat === 'flatcap') {
    hw([0, yT - 0.012, hz + 0.012], [HWh, 0.07, HDh + 0.02], { r: 0.03, rot: [0.18, 0, 0], seg: 2 });
    hw([0, yT - 0.048, zF + 0.035], [HW * 0.82, 0.014, 0.06], { r: 0.006, rot: [0.25, 0, 0] });
  } else if (hat === 'visor') {
    hw([0, bandY + 0.005, hz], [HW + 0.046, 0.04, HD + 0.046], { r: 0.015, c: hatC2 });
    hw([0, bandY - 0.01, zF + 0.065], [HW * 0.82, 0.012, 0.11], { rot: [0.12, 0, 0], r: 0.005 });
  } else if (hat === 'headlamp') {
    hw([0, hy + 0.065, hz], [HW + 0.046, 0.032, HD + 0.046], { r: 0.012, c: hatC2 });
    hw([0, hy + 0.065, zF + 0.033], [0.06, 0.04, 0.03], { r: 0.008 });
    hw([0, hy + 0.065, zF + 0.049], [0.036, 0.024, 0.004], { c: '#fff1b0', pat: 9, r: 0.002 });
  } else if (hat === 'helmet') {
    hw([0, yT + 0.002, hz], [HWh + 0.012, 0.13, HDh + 0.01], { r: 0.06, seg: 2 });
    for (const s of [-1, 0, 1]) hw([s * 0.055, yT + 0.064, hz - 0.01], [0.022, 0.006, 0.1], { c: dark(hatC, 0.55), r: 0.002 });
    for (const s of [1, -1]) hw([s * (HW / 2 + 0.012), hy - 0.04, hz + 0.02], [0.008, 0.13, 0.016], { c: hatC2, r: 0.002, rot: [0.2, 0, 0] });
  } else if (hat === 'earmuffs') {
    hw([0, yT + (hst === 'afro' ? 0.075 : hst === 'curly' || hst === 'swept' || hst === 'mohawk' ? 0.05 : 0.024), hz], [hst === 'afro' ? HW + 0.16 : HW + 0.06, 0.018, 0.03], { r: 0.008 });
    for (const s of [1, -1]) { hw([s * (HW / 2 + 0.028), hy + 0.05, hz], [0.018, 0.12, 0.028], { r: 0.006 }); M.cyl([s * (HW / 2 + 0.024), hy - 0.012, hz - 0.01], 0.048, 0.048, 0.038, { c: hatC2, bone: 'head', rot: [0, 0, Math.PI / 2], n: 10 }); }
  }

  // --- eyewear
  const gls = L.glasses || 'none', gF = '#1c1c1c';
  if (gls !== 'none') {
    const gz = zF + 0.012, gy = ey + 0.002, arms = c => { for (const s of [1, -1]) head([s * (HW / 2 + 0.006), gy + 0.008, hz + 0.04], [0.006, 0.008, HD * 0.62], { c, r: 0.002 }); };
    if (gls === 'shades') { head([0, gy, gz], [HW * 0.86, 0.04, 0.012], { c: '#141a20', r: 0.006 }); arms(gF); }
    else if (gls === 'sport') { head([0, gy + 0.004, gz + 0.004], [HW * 0.92, 0.04, 0.014], { c: '#2f8ad0', r: 0.012 }); head([0, gy + 0.022, gz], [HW * 0.92, 0.008, 0.016], { c: '#e6dccb', r: 0.003 }); arms('#e6dccb'); }
    else if (gls === 'goggles') { head([0, gy, hz], [HW + 0.044, 0.03, HD + 0.044], { c: '#262626', r: 0.012 }); head([0, gy + 0.004, gz + 0.006], [HW * 0.9, 0.065, 0.026], { c: '#e8902a', r: 0.02 }); }
    else {
      const gold = gls === 'aviators', fc = gold ? '#c8a85a' : gF;
      for (const s of [1, -1]) {
        if (gold) head([s * ex, gy - 0.004, gz], [0.05, 0.042, 0.006], { c: '#26302a', r: 0.012 });
        M.push(new THREE.TorusGeometry(gold ? 0.026 : 0.022, 0.0035, 4, 8), _m.compose(_v.set(s * ex, gy, gz + 0.002), _q.setFromEuler(_e.set(0, 0, Math.PI / 8)), new THREE.Vector3(gold ? 1.05 : 1, gold ? 0.85 : 1, 1)).clone(), { c: fc, bone: 'head' });
      }
      head([0, gy + 0.008, gz + 0.002], [0.04, 0.006, 0.006], { c: fc, r: 0.002 });
      arms(fc);
    }
  }

  // --- torso and arms (skin under, garments over)
  const bulk = top.bulk || 0, ti = 0.014 + bulk;
  const tb = (c, s, o) => M.box(c, s, Object.assign({ c: tC, c2: tC2, pat: top.pat || 0 }, o));
  tb([0, (yC0 + yC1) / 2, tz], [TW + ti * 2, yC1 - yC0, TD + ti * 2], { bone: 'chest', r: 0.05, seg: 2 });
  tb([0, (yH + 0.035 + yC0 + 0.03) / 2, J.spine[2]], [TW * 0.96 + ti * 2, yC0 + 0.03 - yH - 0.035, TD * 0.97 + ti * 2], { bone: 'spine', r: 0.04 });
  const fz0 = tz + TD / 2 + ti, fzS = J.spine[2] + TD * 0.97 / 2 + ti;
  if (top.skirt) tb([0, yH - 0.06, J.hips[2]], [TW + ti * 2 + 0.02, 0.17, TD + ti * 2 + 0.02], { bone: 'hips', r: 0.04 });
  if (top.collar) for (const s of [1, -1]) M.box([s * 0.045, yC1 - 0.012, fz0 - 0.03], [0.07, 0.016, 0.07], { c: top.collar === 2 ? tC2 : tC, c2: tC2, pat: top.collar === 2 ? 0 : top.pat || 0, bone: 'chest', rot: [0.5, s * 0.45, s * 0.35], r: 0.005 });
  if (top.placket) M.box([0, (yC0 + yC1) / 2 - 0.02, fz0 + 0.002], [0.022, yC1 - yC0 - 0.05, 0.006], { c: dark(tC, 0.82), c2: tC2, pat: top.pat || 0, bone: 'chest', r: 0.002 });
  if (top.buttons) for (let i = 0; i < 3; i++) M.box([0, yC1 - 0.05 - i * 0.035, fz0 + 0.002], [0.012, 0.012, 0.006], { c: tC2, bone: 'chest', r: 0.002 });
  if (top.zip) { M.box([0, (yC0 + yC1) / 2, fz0 + 0.002], [0.012, yC1 - yC0, 0.006], { c: tC2, bone: 'chest', r: 0.002 }); M.box([0, (yH + yC0) / 2 + 0.03, fzS + 0.002], [0.012, yC0 - yH, 0.006], { c: tC2, bone: 'spine', r: 0.002 }); }
  if (top.pockets) for (const s of [1, -1]) M.box([s * TW * 0.26, yC1 - 0.11, fz0 + 0.003], [0.075, 0.08, 0.01], { c: dark(tC, 0.9), c2: tC2, pat: top.pat || 0, bone: 'chest', r: 0.004 });
  if (top.pouch) M.box([0, yH + 0.1, fzS + 0.004], [TW * 0.7, 0.1, 0.014], { c: dark(tC, 0.92), bone: 'spine', r: 0.008 });
  if (top.strings) for (const s of [1, -1]) M.box([s * 0.03, yC1 - 0.07, fz0 + 0.005], [0.008, 0.1, 0.006], { c: tC2, bone: 'chest', r: 0.002 });
  if (top.high || top.roll) M.cyl([0, yC1 + 0.02, (J.neck[2] + tz) / 2], 0.085, 0.1, 0.06, { c: tC, c2: tC2, pat: top.pat || 0, bone: 'chest', n: 10 });
  if (top.hood || top.ruff) M.box([0, yC1 + 0.02, tz - TD / 2 - 0.02], [TW * 0.62, 0.1, 0.09], { c: top.ruff ? tC2 : tC, bone: 'chest', r: 0.035, rot: [-0.4, 0, 0], pat: top.ruff ? 8 : 0 });
  if (top.ruff) M.cyl([0, yC1 + 0.025, (J.neck[2] + tz) / 2], 0.1, 0.12, 0.06, { c: tC2, pat: 8, bone: 'chest', n: 10 });
  for (const s of ['L', 'R']) {
    const off = [sx(s) * 0.022, 0, 0], ua = J['uarm' + s], fa = J['farm' + s], ha = J['hand' + s], he = J['handEnd' + s];
    M.seg(ua, fa, AW, AW, { c: skin, bone: 'uarm' + s, child: 'farm' + s, e0: 0.05, e1: 0.03, off });
    M.seg(fa, ha, AW * 0.9, AW * 0.9, { c: skin, bone: 'farm' + s, child: 'hand' + s, e0: 0.03, e1: 0.012, off });
    const sl = top.sl, sc = sl === 'under' ? tC2 : tC, spat = sl === 'under' ? (top.under || 0) : top.pat || 0, sc2 = sl === 'under' ? dark(tC2, 0.6) : tC2, si = 0.012 + bulk;
    if (sl !== 'none') {
      const t1 = sl === 'short' ? 0.55 : 1;
      M.seg(ua, fa, AW + si * 2, AW + si * 2, { c: sc, c2: sc2, pat: spat, bone: 'uarm' + s, child: 'farm' + s, e0: 0.06, e1: sl === 'short' ? 0 : 0.035, t1, off });
      if (sl === 'short') M.seg(ua, fa, AW + si * 2 + 0.006, AW + si * 2 + 0.006, { c: dark(sc, 0.9), c2: sc2, pat: spat, bone: 'uarm' + s, t0: 0.47, t1: 0.55, off });
      if (sl === 'long' || sl === 'under') M.seg(fa, ha, AW * 0.9 + si * 2, AW * 0.9 + si * 2, { c: sc, c2: sc2, pat: spat, bone: 'farm' + s, child: 'hand' + s, e0: 0.03, t1: 0.97, off });
      if (sl === 'rolled') M.seg(fa, ha, AW * 0.9 + si * 2 + 0.008, AW * 0.9 + si * 2 + 0.008, { c: sc, c2: sc2, pat: spat, bone: 'farm' + s, e0: 0.02, t1: 0.3, off });
      if (top.cuff && sl === 'long') M.seg(fa, ha, AW * 0.9 + si * 2 + 0.005, AW * 0.9 + si * 2 + 0.005, { c: dark(sc, 0.85), bone: 'farm' + s, t0: 0.86, t1: 0.98, off });
    } else M.seg(ua, fa, AW + 0.026, AW + 0.018, { c: tC, bone: 'chest', t0: 0, t1: 0.05, e0: 0.045, off: [sx(s) * 0.0, 0, 0] }); // tank strap
    // hands: a simple mitten with a thumb
    const glove = gl !== 'none', hC = glove && gl !== 'fingerless' ? gC : skin, mt = gl === 'mitts' ? 0.012 : 0;
    M.seg(ha, he, 0.048 + mt, 0.082 + mt, { c: hC, bone: 'hand' + s, t1: 0.78, e0: 0.01, off: [sx(s) * 0.012, 0, 0], r: 0.016 });
    M.seg(ha, he, 0.03 + mt * 0.6, 0.03 + mt * 0.6, { c: hC, bone: 'hand' + s, t0: 0.15, t1: 0.55, off: [sx(s) * 0.004, 0, 0.05], r: 0.01 });
    if (gl === 'fingerless') M.seg(ha, he, 0.056, 0.09, { c: gC, bone: 'hand' + s, t1: 0.42, e0: 0.012, off: [sx(s) * 0.012, 0, 0], r: 0.016 });
    if (glove) M.seg(fa, ha, AW * 0.9 + 0.03 + mt, AW * 0.9 + 0.03 + mt, { c: dark(gC, 0.8), bone: 'hand' + s, t0: 0.9, t1: 1, e1: 0.025, off });
  }

  // --- hips and legs
  const li = 0.012 + (legs.bulk || 0), lb = (c, s, o) => M.box(c, s, Object.assign({ c: lC, c2: lC2, pat: legs.pat || 0 }, o));
  lb([0, yH - 0.01, J.hips[2]], [(fem ? TW * 1.02 : TW * 0.94) + li * 2, 0.17, TD * 0.98 + li * 2], { bone: 'hips', r: 0.04 });
  if (legs.belt) { M.box([0, yH + 0.055, J.hips[2]], [TW * 0.94 + li * 2 + 0.006, 0.03, TD * 0.98 + li * 2 + 0.006], { c: lC2, bone: 'hips', r: 0.01 }); M.box([0, yH + 0.055, J.hips[2] + TD * 0.49 + li + 0.005], [0.04, 0.032, 0.008], { c: '#c8a85a', bone: 'hips', r: 0.003 }); }
  if (legs.bib) {
    const bi = ti + 0.01;
    lb([0, (yH + 0.035 + yC0 + 0.03) / 2, J.spine[2]], [TW * 0.96 + bi * 2, yC0 + 0.03 - yH - 0.035, TD * 0.97 + bi * 2], { bone: 'spine', r: 0.04 });
    lb([0, yC0 + 0.09, fz0 + 0.006], [TW * 0.62, 0.2, 0.014], { bone: 'chest', r: 0.006 });
    for (const s of [1, -1]) {
      lb([s * TW * 0.25, yC1 - 0.02, tz], [0.04, 0.014, TD + ti * 2 + 0.02], { bone: 'chest', r: 0.004 });
      lb([s * TW * 0.25, yC0 + 0.17, fz0 + 0.006], [0.04, 0.12, 0.012], { bone: 'chest', r: 0.004 });
      if (L.legs === 'overalls') M.box([s * TW * 0.25, yC0 + 0.19, fz0 + 0.014], [0.03, 0.022, 0.006], { c: '#c8a85a', bone: 'chest', r: 0.003 });
    }
  }
  const knee = s => J['shin' + s], bt = BOOT_TOP[boots] ?? 0.17;
  for (const s of ['L', 'R']) {
    const th = J['thigh' + s], sh = J['shin' + s], ft = J['foot' + s], to = J['toesEnd' + s], short = legs.short || legs.skirt;
    if (short) { M.seg(th, sh, LW, LW * 1.05, { c: skin, bone: 'thigh' + s, child: 'shin' + s, e1: 0.04 }); M.seg(sh, ft, 0.115 * bk, 0.12 * bk, { c: skin, bone: 'shin' + s, e0: 0.03 }); }
    if (!legs.skirt) M.seg(th, sh, LW + li * 2, LW * 1.05 + li * 2, { c: lC, c2: lC2, pat: legs.pat || 0, bone: 'thigh' + s, child: 'shin' + s, e0: 0.06, e1: short ? 0 : 0.045, t1: short ? 0.72 : 1 });
    if (!short) {
      const yEnd = Math.max(0.1, legs.waders ? 0.2 : 0.1), t1 = (sh[1] - yEnd) / (sh[1] - ft[1]), wT = legs.taper ? 0.9 : 1;
      M.seg(sh, ft, (0.115 * bk + li * 2) * wT, (0.12 * bk + li * 2) * wT, { c: lC, c2: lC2, pat: legs.pat || 0, bone: 'shin' + s, e0: 0.04, t1 });
      if (legs.cuff) M.seg(sh, ft, 0.115 * bk * wT + li * 2 + 0.008, 0.12 * bk * wT + li * 2 + 0.008, { c: lC2, bone: 'shin' + s, t0: t1 - 0.12, t1 });
      if (legs.knee) M.seg(th, sh, LW + li * 2 + 0.006, LW * 1.05 + li * 2 + 0.006, { c: lC2, bone: 'thigh' + s, t0: 0.92, t1: 0.97 });
    }
    if (legs.pockets) M.box([sx(s) * (LW / 2 + li + 0.054), (th[1] + sh[1]) / 2 + 0.02, th[2] - 0.0], [0.016, 0.12, 0.1], { c: dark(lC, 0.88), c2: lC2, pat: legs.pat || 0, bone: 'thigh' + s, r: 0.005 });
    // footwear
    const hz0 = ft[2] - 0.075, tz1 = to[2] + 0.012, fx = ft[0] + sx(s) * 0.005, fl = tz1 - hz0, fzc = (hz0 + tz1) / 2;
    const fb = (c, sz, o) => M.box(c, sz, Object.assign({ c: bC, bone: 'foot' + s }, o));
    if (boots === 'sandals') {
      fb([fx, 0.05, fzc], [0.1, 0.07, fl - 0.01], { c: skin, r: 0.025 });
      fb([fx, 0.012, fzc], [0.112, 0.024, fl + 0.006], { c: bC2, r: 0.008 });
      for (const k of [0.3, 0.65]) fb([fx, 0.06, hz0 + fl * k], [0.114, 0.074, 0.022], { r: 0.008 });
    } else {
      const wide = boots === 'mountain' ? 0.012 : boots === 'cowboy' ? -0.008 : 0;
      fb([fx, 0.058, fzc - (boots === 'cowboy' ? 0.01 : 0)], [0.118 + wide, 0.1, fl - (boots === 'cowboy' ? 0.02 : 0)], { r: 0.03 });
      if (boots === 'cowboy') { fb([fx, 0.04, tz1 - 0.025], [0.07, 0.06, 0.07], { r: 0.02 }); fb([fx, 0.02, hz0 + 0.03], [0.08, 0.04, 0.06], { c: bC2, r: 0.006 }); }
      else fb([fx, 0.013, fzc], [0.124 + wide, boots === 'runners' ? 0.032 : 0.026, fl + 0.008], { c: bC2, r: 0.008 });
      if (boots === 'runners') fb([fx + sx(s) * 0.06, 0.06, fzc], [0.006, 0.02, fl * 0.5], { c: bC2, r: 0.003, rot: [0.3, 0, 0] });
      if (boots === 'mountain') fb([fx, 0.06, tz1 - 0.025], [0.132, 0.06, 0.05], { c: bC2, r: 0.015 });
      if (boots === 'hiking' || boots === 'mountain') fb([fx, 0.1, fzc + 0.035], [0.05, 0.012, 0.08], { c: dark(bC, 0.6), r: 0.004, rot: [-0.35, 0, 0] });
      if (bt > 0.11) {
        const tall = bt > 0.25, sw = tall ? 0.15 : 0.122, t0 = (sh[1] - bt) / (sh[1] - ft[1]);
        M.seg(sh, ft, sw * bk, sw * bk, { c: bC, bone: 'shin' + s, t0, t1: 1, e1: 0.02 });
        M.seg(sh, ft, sw * bk + 0.008, sw * bk + 0.008, { c: bC2, bone: 'shin' + s, t0, t1: t0 + 0.08 });
      }
      if (boots === 'moccasins') M.seg(sh, ft, 0.14, 0.14, { c: bC2, bone: 'shin' + s, t0: (sh[1] - 0.13) / (sh[1] - ft[1]), t1: (sh[1] - 0.1) / (sh[1] - ft[1]) });
    }
  }
  if (legs.skirt) M.cyl([0, (yH + knee('L')[1]) / 2 + 0.06, J.hips[2]], TW * 0.55 + li, TW * 0.72, yH - knee('L')[1] + 0.02, { c: lC, c2: lC2, pat: legs.pat || 0, bone: 'hips', n: 8, sz: 0.75 });

  // --- neckwear
  if (neck === 'bandana') { M.cyl([0, yC1 + 0.005, (J.neck[2] + tz) / 2 + 0.005], 0.07, 0.085, 0.035, { c: nC, bone: 'chest', n: 8 }); M.box([0, yC1 - 0.03, fz0 - 0.005], [0.09, 0.09, 0.012], { c: nC, bone: 'chest', rot: [0.2, 0, Math.PI / 4], r: 0.008 }); }
  if (neck === 'scarf') { M.cyl([0, yC1 + 0.02, (J.neck[2] + tz) / 2], 0.09, 0.105, 0.07, { c: nC, pat: 5, bone: 'chest', n: 10 }); M.box([0.06, yC1 - 0.12, fz0 + 0.01], [0.06, 0.2, 0.02], { c: nC, pat: 5, bone: 'chest', r: 0.008, rot: [0, 0, 0.1] }); }
  if (neck === 'gaiter') M.cyl([0, J.neck[1] + 0.03, J.neck[2]], 0.07, 0.078, 0.09, { c: nC, pat: 8, bone: 'neck', n: 10 });

  // --- packs and extras
  const pk = L.pack || 'none', zBack = tz - TD / 2 - ti, pb = (c, s, o = {}) => M.box(c, s, Object.assign({ c: pC, c2: pC2, bone: 'chest' }, o));
  const straps = () => { for (const s of [1, -1]) { pb([s * TW * 0.27, yC1 - 0.005, tz], [0.04, 0.016, TD + ti * 2 + 0.02], { c: pC2, r: 0.005 }); pb([s * TW * 0.27, yC1 - 0.11, fz0 + 0.005], [0.04, 0.2, 0.012], { c: pC2, r: 0.005 }); } };
  if (pk === 'daypack') { pb([0, yC0 + 0.1, zBack - 0.065], [0.27, 0.34, 0.13], { r: 0.04, seg: 2 }); pb([0, yC0 + 0.02, zBack - 0.135], [0.2, 0.14, 0.03], { c: dark(pC, 0.85), r: 0.012 }); straps(); }
  if (pk === 'hunting') { pb([0, yC0 + 0.08, zBack - 0.075], [0.3, 0.38, 0.15], { r: 0.04, seg: 2, pat: 3 }); for (const s of [1, -1]) pb([s * 0.165, yC0 + 0.03, zBack - 0.07], [0.04, 0.16, 0.1], { r: 0.012, pat: 3 }); straps(); }
  if (pk === 'frame') {
    pb([0, yC0 + 0.17, zBack - 0.1], [0.3, 0.52, 0.19], { r: 0.05, seg: 2 });
    M.cyl([0, yC1 + 0.16, zBack - 0.1], 0.075, 0.075, 0.42, { c: pC2, bone: 'chest', rot: [0, 0, Math.PI / 2], n: 10 });
    for (const s of [1, -1]) pb([s * 0.16, yC0 + 0.15, zBack - 0.012], [0.016, 0.64, 0.016], { c: '#4a4f55', r: 0.004 });
    pb([0, yH + 0.06, zBack - 0.0], [TW + 0.06, 0.05, 0.03], { c: pC2, r: 0.01, bone: 'spine' }); straps();
  }
  if (pk === 'hydration') { pb([0, yC0 + 0.12, zBack - 0.035], [0.22, 0.3, 0.06], { r: 0.02 }); straps(); pb([TW * 0.27 + 0.01, yC1 - 0.06, fz0 + 0.016], [0.014, 0.12, 0.014], { c: '#262626', r: 0.005 }); }
  if (pk === 'sling') {
    pb([0.05, yC0 + 0.1, zBack - 0.05], [0.2, 0.26, 0.1], { r: 0.035, rot: [0, 0, -0.5] });
    pb([0, (yC0 + yC1) / 2 + 0.02, fz0 + 0.006], [0.045, 0.42, 0.012], { c: pC2, r: 0.005, rot: [0, 0, 0.75] });
    pb([0, (yC0 + yC1) / 2 + 0.02, zBack - 0.004], [0.045, 0.42, 0.012], { c: pC2, r: 0.005, rot: [0, 0, -0.75] });
  }
  if (pk === 'fanny') { M.box([0, yH + 0.02, J.hips[2] + TD * 0.49 + li + 0.04], [0.2, 0.09, 0.07], { c: pC, bone: 'hips', r: 0.03 }); M.box([0, yH + 0.03, J.hips[2]], [TW + li * 2 + 0.012, 0.025, TD + li * 2 + 0.012], { c: pC2, bone: 'hips', r: 0.008 }); }
  const xt = L.extra || 'none', xc = (c, s, o = {}) => M.box(c, s, Object.assign({ c: '#262626', bone: 'chest' }, o));
  if (xt === 'binos') { xc([0, yC0 + 0.1, fz0 + 0.035], [0.16, 0.1, 0.06], { c: '#3a3a3a', r: 0.012 }); for (const s of [1, -1]) M.cyl([s * 0.04, yC0 + 0.165, fz0 + 0.035], 0.03, 0.03, 0.04, { c: '#1c1c1c', bone: 'chest', n: 8 }); for (const s of [1, -1]) xc([s * 0.1, yC0 + 0.2, fz0 + 0.01], [0.03, 0.2, 0.01], { rot: [0, 0, -s * 0.5], r: 0.003 }); }
  if (xt === 'radio') { xc([-TW * 0.28, yC1 - 0.1, fz0 + 0.025], [0.05, 0.09, 0.035], { c: '#2a2a2a', r: 0.008 }); xc([-TW * 0.28 - 0.012, yC1 - 0.02, fz0 + 0.025], [0.01, 0.08, 0.01], { r: 0.003 }); }
  if (xt === 'camera') { xc([0, yC0 + 0.1, fz0 + 0.03], [0.12, 0.08, 0.05], { c: '#2a2a2a', r: 0.01 }); M.cyl([0, yC0 + 0.1, fz0 + 0.07], 0.028, 0.028, 0.04, { c: '#111111', bone: 'chest', rot: [Math.PI / 2, 0, 0], n: 10 }); for (const s of [1, -1]) xc([s * 0.08, yC0 + 0.2, fz0 + 0.004], [0.02, 0.2, 0.008], { c: '#b03028', rot: [0, 0, -s * 0.55], r: 0.003 }); }
  if (xt === 'knife') M.box([-(TW * 0.47 + li + 0.015), yH - 0.02, J.hips[2] + 0.04], [0.03, 0.17, 0.05], { c: '#5a3e28', bone: 'hips', r: 0.01, rot: [0.15, 0, 0] });
  if (xt === 'spray') { M.cyl([TW * 0.47 + li + 0.03, yH + 0.0, J.hips[2] + 0.03], 0.028, 0.028, 0.15, { c: '#d4a72c', bone: 'hips', n: 8 }); M.box([TW * 0.47 + li + 0.03, yH + 0.085, J.hips[2] + 0.03], [0.03, 0.025, 0.04], { c: '#262626', bone: 'hips', r: 0.006 }); }

  return { geo: M.geometry(), tail: T.n ? T.geometry() : null, tailAt, eyeY: ey, headTop: yT };
}
