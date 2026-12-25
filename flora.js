// flora.js: region-specific plants, built as small vertex-coloured meshes at real size (metres).
// Joshua trees, creosote, cholla and Mojave yucca where Silver Reef touches the Mojave; cottonwoods,
// coyote willow and cattails along the water; greasewood and red pickleweed round the salt flats; gnarled
// bristlecone pines at timberline; Gambel oak thickets in the hollow; blackbrush and cliffrose on slickrock.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const C = new THREE.Color(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), SC = new THREE.Vector3();
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a);
function part(g, pos, rot, scl, col, jit = 0.06) {
  g = g.index ? g.toNonIndexed() : g.clone();
  g.applyMatrix4(M4.compose(V.set(...pos), Q.setFromEuler(E.set(...(rot || [0, 0, 0]))), SC.set(...(scl || [1, 1, 1]))));
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 3) { C.set(col).multiplyScalar(1 + (rnd() - 0.5) * jit * 2); for (let k = 0; k < 3 && i + k < n; k++) { c[(i + k) * 3] = C.r; c[(i + k) * 3 + 1] = C.g; c[(i + k) * 3 + 2] = C.b; } }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const cyl = (rt, rb, h, n = 6) => new THREE.CylinderGeometry(rt, rb, h, n, 1).translate(0, h / 2, 0); // base at 0
const blob = (r, d = 0) => new THREE.IcosahedronGeometry(r, d);
const cone = (r, h, n = 5) => new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0);
// a limb from a to b
function limb(out, a, b, r0, r1, col, n = 5) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  const g = cyl(r1, r0, L, n); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
  g.applyQuaternion(q); g.translate(...a); out.push(part(g, [0, 0, 0], null, null, col));
}
const done = parts => { const g = mergeGeometries(parts, false); g.computeVertexNormals(); g.computeBoundingBox(); return g; };

const BUILD = {
  joshua() { // shaggy trunk forking into arms, each tipped with a spiky ball of leaves
    const P = [], bark = '#6a5e4a', leaf = '#7a9a4a';
    limb(P, [0, 0, 0], [0, 2.2, 0], 0.28, 0.22, bark);
    const arms = (o, dir, len, depth) => {
      const e = [o[0] + dir[0] * len, o[1] + dir[1] * len, o[2] + dir[2] * len]; limb(P, o, e, 0.18 - depth * 0.04, 0.14 - depth * 0.04, bark);
      if (depth < 2 && rnd() < 0.85) for (let k = 0; k < 2; k++) { const a = rnd() * 6.28; arms(e, [Math.cos(a) * 0.6, 0.8, Math.sin(a) * 0.6], len * 0.75, depth + 1); }
      else { for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, b = rr(-0.6, 1.4); P.push(part(cone(0.05, 0.55, 3), e, [Math.cos(a) * b, a, Math.sin(a) * b], null, leaf, 0.12)); } P.push(part(blob(0.22), e, null, [1, 0.8, 1], '#5a6a3a')); }
    };
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + rnd(); arms([0, 2.1, 0], [Math.cos(a) * 0.7, 0.7, Math.sin(a) * 0.7], 1.2, 0); }
    return done(P);
  },
  creosote() { const P = []; for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, r = rr(0.1, 0.4), e = [Math.cos(a) * r * 2.2, rr(0.8, 1.4), Math.sin(a) * r * 2.2]; limb(P, [Math.cos(a) * r * 0.3, 0, Math.sin(a) * r * 0.3], e, 0.03, 0.02, '#5a4a3a', 4); for (let j = 0; j < 3; j++) P.push(part(blob(rr(0.28, 0.4)), [e[0] * (1 - j * 0.25), e[1] - j * 0.3, e[2] * (1 - j * 0.25)], null, [1, 0.8, 1], (k + j) % 3 ? '#6a7a3a' : '#7a8a40', 0.1)); } return done(P); },
  cholla() { const P = [], col = '#d8d0a0'; limb(P, [0, 0, 0], [0, 0.6, 0], 0.07, 0.07, '#5a4a3a'); for (let k = 0; k < 7; k++) { const a = rnd() * 6.28, y = rr(0.4, 1.0); P.push(part(cyl(0.07, 0.07, 0.32, 6), [Math.cos(a) * 0.15, y, Math.sin(a) * 0.15], [Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9], null, col, 0.08)); } P.push(part(cyl(0.08, 0.08, 0.35, 6), [0, 0.9, 0], null, null, col)); return done(P); },
  yucca() { const P = []; for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28 + rnd() * 0.3, t = rr(0.2, 0.9); P.push(part(cone(0.04, 0.75, 3), [0, 0.05, 0], [Math.sin(a) * t, a, Math.cos(a) * t], null, '#6a8a5a', 0.1)); } limb(P, [0, 0.3, 0], [0.05, 1.7, 0], 0.03, 0.02, '#7a6a3a', 4); for (let k = 0; k < 7; k++) P.push(part(blob(0.06), [0.05 + rr(-0.06, 0.06), 1.25 + k * 0.07, rr(-0.06, 0.06)], null, null, '#f0ead0')); return done(P); },
  pricklypear() { const P = []; const pad = (p, rz, ry, s) => P.push(part(new THREE.SphereGeometry(0.17, 7, 5), p, [0, ry, rz], [1 * s, 1.25 * s, 0.25 * s], '#6a9a4a', 0.08)); pad([0, 0.2, 0], 0, 0, 1); pad([0.15, 0.48, 0], -0.5, 0.3, 0.9); pad([-0.14, 0.45, 0.05], 0.5, -0.4, 0.85); pad([0.25, 0.72, 0.02], -0.2, 0.1, 0.7); pad([-0.05, 0.62, -0.1], 0.1, 1.2, 0.8); for (let k = 0; k < 5; k++) P.push(part(blob(0.035), [rr(-0.25, 0.3), rr(0.6, 0.95), rr(-0.1, 0.1)], null, null, '#b02a5a')); return done(P); },
  cottonwood() { // Fremont cottonwood: a thick, leaning, forking trunk under a broad billowing crown
    const P = [], bark = '#7a7068';
    limb(P, [0, 0, 0], [0.3, 4.5, 0], 0.55, 0.42, bark, 7);
    const tips = [];
    for (let k = 0; k < 4; k++) { const a = k * 1.6 + rnd(), e = [0.3 + Math.cos(a) * 3.2, rr(8, 10.5), Math.sin(a) * 3.2]; limb(P, [0.3, 4.3, 0], e, 0.32, 0.16, bark, 6); tips.push(e); }
    for (const t of tips) for (let k = 0; k < 5; k++) P.push(part(blob(rr(1.7, 2.6), 1), [t[0] + rr(-1.5, 1.5), t[1] + rr(0, 2.5), t[2] + rr(-1.5, 1.5)], null, [1, 0.78, 1], k % 2 ? '#7aa04a' : '#6a9040', 0.1));
    return done(P);
  },
  willow() { const P = []; for (let k = 0; k < 10; k++) { const a = rnd() * 6.28, r = rr(0.2, 0.7), e = [Math.cos(a) * r * 1.8, rr(2.2, 3.2), Math.sin(a) * r * 1.8]; limb(P, [Math.cos(a) * r * 0.4, 0, Math.sin(a) * r * 0.4], e, 0.05, 0.03, '#8a3a2a', 4); for (let j = 0; j < 3; j++) { const f = 1 - j * 0.3; P.push(part(blob(rr(0.4, 0.6)), [e[0] * f, e[1] * f - 0.2, e[2] * f], null, [0.8, 1.4, 0.8], (k + j) % 2 ? '#8aa05a' : '#7a9850', 0.1)); } } return done(P); },
  cattail() { const P = []; for (let k = 0; k < 12; k++) { const a = rnd() * 6.28, r = rr(0, 0.35), h = rr(1.3, 2.0), x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(part(cone(0.025, h, 3), [x, 0, z], [rr(-0.12, 0.12), a, rr(-0.12, 0.12)], null, k % 3 ? '#6a8a3a' : '#7a9a44', 0.1)); if (k % 3 === 0) { limb(P, [x, 0, z], [x, h + 0.2, z], 0.008, 0.006, '#6a7a3a', 3); P.push(part(cyl(0.025, 0.025, 0.22, 6), [x, h - 0.15, z], null, null, '#5a3a22')); } } return done(P); },
  greasewood() { const P = []; for (let k = 0; k < 8; k++) { const a = rnd() * 6.28, e = [Math.cos(a) * rr(0.2, 0.55), rr(0.7, 1.2), Math.sin(a) * rr(0.2, 0.55)]; limb(P, [0, 0, 0], e, 0.03, 0.015, '#9a9080', 4); P.push(part(blob(rr(0.25, 0.35)), e, null, [1, 0.8, 1], '#6a9a3a', 0.12)); P.push(part(blob(rr(0.22, 0.3)), [e[0] * 0.7, e[1] * 0.5, e[2] * 0.7], null, [1, 0.8, 1], '#5e8a36', 0.12)); } return done(P); },
  pickleweed() { const P = []; for (let k = 0; k < 14; k++) { const a = rnd() * 6.28, r = rr(0, 0.6); P.push(part(cyl(0.03, 0.035, rr(0.15, 0.32), 5), [Math.cos(a) * r, 0, Math.sin(a) * r], [rr(-0.4, 0.4), 0, rr(-0.4, 0.4)], null, k % 3 ? '#a0503a' : '#8a8a3a', 0.12)); } return done(P); },
  bristlecone() { // twisted, half-dead, wind-sculpted: silver deadwood with a few dark bottle-brush limbs
    const P = [], dead = '#c8baa4', bark = '#7a5a3a';
    limb(P, [0, 0, 0], [0.5, 1.8, 0.2], 0.6, 0.4, dead, 7); limb(P, [0.5, 1.8, 0.2], [-0.3, 3.4, 0.1], 0.4, 0.22, bark, 6); limb(P, [0.5, 1.7, 0.2], [1.8, 2.9, -0.3], 0.25, 0.1, dead, 5);
    const brush = (a, b) => { limb(P, a, b, 0.12, 0.06, bark, 5); for (let k = 0; k < 5; k++) { const t = 0.3 + k * 0.17; P.push(part(cyl(0.22, 0.26, 0.55, 6), [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 0.1, a[2] + (b[2] - a[2]) * t], [0, 0, 0.3], null, '#2e4a32', 0.1)); } };
    brush([-0.3, 3.4, 0.1], [-1.5, 4.6, 0.4]); brush([-0.2, 3.2, 0.1], [0.6, 5.2, -0.2]); brush([0, 2.6, 0.1], [-1.3, 3.0, -0.8]);
    return done(P);
  },
  oak() { // a Gambel oak clump: several crooked stems, lobed-leaf crown
    const P = []; for (let k = 0; k < 5; k++) { const a = k * 1.3 + rnd(), r = rr(0.3, 0.9), b = [Math.cos(a) * r, 0, Math.sin(a) * r], e = [b[0] * 1.6 + rr(-0.3, 0.3), rr(2.6, 3.6), b[2] * 1.6 + rr(-0.3, 0.3)]; limb(P, b, e, 0.12, 0.07, '#4a4038', 5); for (let j = 0; j < 3; j++) P.push(part(blob(rr(0.7, 1.0)), [e[0] + rr(-0.5, 0.5), e[1] + rr(-0.3, 0.5), e[2] + rr(-0.5, 0.5)], null, [1, 0.75, 1], j % 2 ? '#5a7a32' : '#6a8a3a', 0.12)); } return done(P);
  },
  blackbrush() { const P = []; for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, e = [Math.cos(a) * rr(0.2, 0.5), rr(0.4, 0.8), Math.sin(a) * rr(0.2, 0.5)]; limb(P, [0, 0, 0], e, 0.025, 0.012, '#3a3430', 3); P.push(part(blob(rr(0.2, 0.28)), e, null, [1, 0.75, 1], '#5a5e4a', 0.1)); P.push(part(blob(rr(0.18, 0.24)), [e[0] * 0.6, e[1] * 0.45, e[2] * 0.6], null, [1, 0.75, 1], '#50543f', 0.1)); } return done(P); },
  cliffrose() { const P = []; for (let k = 0; k < 8; k++) { const a = rnd() * 6.28, e = [Math.cos(a) * rr(0.3, 0.8), rr(1.2, 2.0), Math.sin(a) * rr(0.3, 0.8)]; limb(P, [0, 0, 0], e, 0.05, 0.03, '#6a5a4a', 4); P.push(part(blob(rr(0.35, 0.5)), e, null, [1, 0.8, 1], '#5a6a40', 0.1)); P.push(part(blob(rr(0.3, 0.4)), [e[0] * 0.6, e[1] * 0.5, e[2] * 0.6], null, [1, 0.8, 1], '#526238', 0.1)); for (let j = 0; j < 3; j++) P.push(part(blob(0.06), [e[0] + rr(-0.3, 0.3), e[1] + rr(0, 0.3), e[2] + rr(-0.3, 0.3)], null, null, '#f4ecd0')); } return done(P); },
};
// collision radius (0 = walk through), height, and what the winch calls it
export const FLORA = {
  joshua: { r: 0.3, h: 5, name: 'Joshua tree', sway: 0 }, creosote: { r: 0, h: 1.6, name: 'creosote', sway: 1 }, cholla: { r: 0, h: 1.2, name: 'cholla', sway: 0 },
  yucca: { r: 0, h: 1.7, name: 'yucca', sway: 1 }, pricklypear: { r: 0, h: 0.9, name: 'prickly pear', sway: 0 }, cottonwood: { r: 0.55, h: 14, name: 'cottonwood', sway: 1 },
  willow: { r: 0, h: 3, name: 'willow', sway: 1 }, cattail: { r: 0, h: 2, name: 'cattails', sway: 1 }, greasewood: { r: 0, h: 1.2, name: 'greasewood', sway: 1 },
  pickleweed: { r: 0, h: 0.35, name: 'pickleweed', sway: 0 }, bristlecone: { r: 0.45, h: 5.5, name: 'bristlecone pine', sway: 0 }, oak: { r: 0.25, h: 4, name: 'Gambel oak', sway: 1 },
  blackbrush: { r: 0, h: 0.8, name: 'blackbrush', sway: 1 }, cliffrose: { r: 0, h: 2, name: 'cliffrose', sway: 1 },
};
export function buildFlora(M) { for (const k of Object.keys(BUILD)) { seed = 1000 + k.length * 977 + k.charCodeAt(0) * 31; M[k] = BUILD[k](); } }
