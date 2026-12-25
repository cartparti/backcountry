// guns.js: the gun cabinet. Each gun has its own ballistics, magazine, handling, sound and model.
// Real-world types with made-up maker names. Ballistics are simplified but in the right proportions:
// a .22 drops a metre by 150 m, a .300 Magnum shoots flat, a 12-gauge throws a cloud of shot good to 40 m.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// cal: ammo it shares with other guns. mv: muzzle velocity m/s. zero: sighted-in distance (m).
// power: knock-down relative to a .30-06 (1). pellets/spread: shotguns. cycle: seconds between shots.
// reload: seconds for a full reload (per round when single: true). scope: takes a scope (else open sights).
// kick: recoil. snd: [body Hz, crack length s, boom gain, echo]. look: model parameters.
export const GUNS = {
  r3006: { name: 'Ridgeline .30-06', type: 'Bolt-action rifle', cal: '3006', mv: 820, zero: 150, power: 1, mag: 4, cycle: 1.1, reload: 1.6, scope: true, kick: 1, price: 0,
    snd: [95, 0.55, 1, 1], look: { L: 1.12, barrel: 0.6, stock: '#6a4426', metal: '#2a2c2e', bolt: true }, desc: 'The all-rounder. Deer, elk, bighorn and black bear out to 300 m.' },
  r243: { name: 'Pronghorn .243', type: 'Light bolt-action rifle', cal: '243', mv: 900, zero: 180, power: 0.7, mag: 4, cycle: 1.0, reload: 1.5, scope: true, kick: 0.5, price: 650,
    snd: [130, 0.4, 0.75, 1], look: { L: 1.08, barrel: 0.62, stock: '#8a7a5a', metal: '#3a3c3e', bolt: true, thin: true }, desc: 'Flat and soft-kicking. Made for antelope, deer and coyotes. Too light for elk or bear.' },
  r300: { name: 'Summit .300 Win Mag', type: 'Magnum bolt-action rifle', cal: '300', mv: 900, zero: 200, power: 1.45, mag: 3, cycle: 1.3, reload: 1.8, scope: true, kick: 1.7, price: 1450,
    snd: [80, 0.75, 1.25, 1.2], look: { L: 1.22, barrel: 0.68, stock: '#3a3a36', metal: '#1e2022', bolt: true, brake: true }, desc: 'Long-range magnum for elk, moose and big bears across a canyon. Hits you as hard as it hits them.' },
  l3030: { name: 'Frontier .30-30', type: 'Lever-action carbine', cal: '3030', mv: 720, zero: 100, power: 0.85, mag: 6, cycle: 0.55, reload: 0.45, single: true, scope: false, kick: 0.8, price: 520,
    snd: [110, 0.5, 0.9, 1], look: { L: 0.96, barrel: 0.5, stock: '#7a4a24', metal: '#4a4440', lever: true, tube: true }, desc: 'Quick handling in thick timber. Open sights, fast follow-ups, best inside 150 m.' },
  l4570: { name: 'Buffalo .45-70', type: 'Big-bore lever rifle', cal: '4570', mv: 600, zero: 100, power: 1.6, mag: 4, cycle: 0.7, reload: 0.55, single: true, scope: false, kick: 1.9, price: 980,
    snd: [70, 0.7, 1.3, 1.1], look: { L: 1.02, barrel: 0.52, stock: '#5a3218', metal: '#2a2420', lever: true, tube: true, big: true }, desc: 'A slow, heavy bullet that stops anything inside 120 m: bison, moose, a charging grizzly.' },
  a223: { name: 'Varmint .223', type: 'Semi-auto rifle', cal: '223', mv: 960, zero: 150, power: 0.45, mag: 10, cycle: 0.18, reload: 2.0, scope: true, kick: 0.3, price: 900,
    snd: [160, 0.3, 0.65, 0.8], look: { L: 0.95, barrel: 0.48, stock: '#3e3a30', metal: '#2e302e', mag: true, grip: true }, desc: 'Ten fast rounds for coyotes, prairie dogs and jackrabbits. Wounds big game.' },
  r22: { name: 'Plinker .22 LR', type: 'Rimfire rifle', cal: '22', mv: 370, zero: 50, power: 0.12, mag: 10, cycle: 0.35, reload: 1.6, scope: true, kick: 0.05, price: 180, quiet: true,
    snd: [420, 0.12, 0.3, 0.3], look: { L: 0.92, barrel: 0.46, stock: '#9a6a3a', metal: '#3a3a3a', thin: true, mag: true }, desc: 'Quiet and cheap. Rabbits, squirrels and grouse. Drops fast past 75 m and spooks little.' },
  sg12: { name: 'Marsh 12-gauge pump', type: 'Pump shotgun', cal: '12g', mv: 400, zero: 30, power: 0.18, pellets: 9, spread: 0.035, range: 45, mag: 5, cycle: 0.6, reload: 0.5, single: true, scope: false, kick: 1.3, price: 480,
    snd: [85, 0.45, 1.15, 0.9], look: { L: 1.15, barrel: 0.7, stock: '#4a3a2a', metal: '#2a2a2a', pump: true, tube: true, bore: 0.022 }, desc: 'A spreading charge of shot for flushing birds, ducks, geese and turkey. Useless past 45 m.' },
  sx20: { name: 'Covey 20-gauge side-by-side', type: 'Double-barrel shotgun', cal: '20g', mv: 390, zero: 25, power: 0.13, pellets: 7, spread: 0.045, range: 35, mag: 2, cycle: 0.2, reload: 1.4, scope: false, kick: 0.9, price: 760,
    snd: [100, 0.4, 1, 0.8], look: { L: 1.08, barrel: 0.68, stock: '#8a5a2a', metal: '#5a5650', twin: true, bore: 0.017 }, desc: 'Light and lively for quail, chukar and grouse. Two quick shots, then break it open.' },
  m50: { name: 'Pioneer .50 muzzleloader', type: 'Black-powder rifle', cal: '50bp', mv: 480, zero: 100, power: 1.2, mag: 1, cycle: 0, reload: 7, scope: false, kick: 1.2, price: 420, smoke: true,
    snd: [65, 0.9, 1.1, 1.3], look: { L: 1.25, barrel: 0.78, stock: '#7a3a1a', metal: '#3a3634', ramrod: true }, desc: 'One shot in a cloud of smoke, then seven seconds with the ramrod. Make it count.' },
  p44: { name: 'Bearguard .44 Magnum', type: 'Revolver', cal: '44', mv: 450, zero: 25, power: 0.9, mag: 6, cycle: 0.35, reload: 2.4, scope: false, pistol: true, kick: 1.4, price: 690,
    snd: [100, 0.5, 1.1, 0.9], look: { L: 0.34, barrel: 0.17, stock: '#3a2a1e', metal: '#8a8c8e', revolver: true }, desc: 'Back-up for bear country. Six heavy rounds at close range, one hand free for the rope.' },
};
export const GUN_ORDER = ['r3006', 'r243', 'r300', 'l3030', 'l4570', 'a223', 'r22', 'sg12', 'sx20', 'm50', 'p44'];
// a box of each kind of ammunition at the counter: [rounds, price, label]
export const AMMO = {
  '3006': [20, 45, '.30-06 rifle rounds'], '243': [20, 40, '.243 rifle rounds'], '300': [20, 70, '.300 Win Mag rounds'], '3030': [20, 35, '.30-30 rounds'],
  '4570': [20, 60, '.45-70 rounds'], '223': [40, 30, '.223 rounds'], '22': [100, 12, '.22 LR rounds'], '12g': [25, 28, '12-gauge shells'], '20g': [25, 26, '20-gauge shells'],
  '50bp': [20, 30, '.50 bullets & powder'], '44': [24, 38, '.44 Magnum rounds'],
};

const C = new THREE.Color();
function part(g, pos, rot, col) {
  g = g.index ? g.toNonIndexed() : g;
  if (rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...rot)));
  g.translate(...pos);
  const n = g.attributes.position.count, c = new Float32Array(n * 3); C.set(col);
  for (let i = 0; i < n; i++) { c[i * 3] = C.r; c[i * 3 + 1] = C.g; c[i * 3 + 2] = C.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const tube = (r, L, n = 8) => new THREE.CylinderGeometry(r, r, L, n).rotateX(Math.PI / 2); // along +z
// Built along +z (muzzle forward), grip at the origin, sized in metres like the old rifle model.
const cache = {};
export function gunGeo(id, scoped) {
  const key = id + (scoped ? '+s' : ''); if (cache[key]) return cache[key];
  const G = GUNS[id], o = G.look, P = [], L = o.L, st = o.stock, mt = o.metal, br = o.barrel;
  if (o.revolver) {
    P.push(part(box(0.035, 0.1, 0.05), [0, -0.04, -0.02], [0.35, 0, 0], st));                 // grip
    P.push(part(box(0.03, 0.05, 0.09), [0, 0.03, 0.03], null, mt));                            // frame
    P.push(part(tube(0.022, 0.05, 6), [0, 0.035, 0.05], null, mt));                            // cylinder
    P.push(part(tube(0.01, br), [0, 0.05, 0.08 + br / 2], null, mt));                          // barrel
    P.push(part(box(0.012, 0.012, br), [0, 0.065, 0.08 + br / 2], null, mt));                  // top strap
    P.push(part(box(0.006, 0.012, 0.008), [0, 0.075, 0.08 + br - 0.01], null, '#1a1a1a'));   // front sight
  } else {
    const bL = L * br, back = -L * 0.38, rx = L * 0.32; // receiver ends where the barrel starts
    // stock: butt, wrist, fore-end
    P.push(part(box(0.045, o.big ? 0.13 : 0.12, 0.26), [0, -0.035, back + 0.13], [0.08, 0, 0], st));
    P.push(part(box(0.035, 0.05, 0.14), [0, -0.0, back + 0.3], [-0.12, 0, 0], st));
    if (o.grip) P.push(part(box(0.03, 0.1, 0.04), [0, -0.06, back + 0.36], [0.35, 0, 0], st));
    P.push(part(box(0.04, 0.045, rx + bL * (o.pump ? 0.25 : 0.4)), [0, 0.0, 0.02 + (rx + bL * 0.4) / 2 - 0.02], null, st));
    if (o.pump) P.push(part(box(0.05, 0.05, 0.16), [0, -0.01, rx + bL * 0.35], null, st));
    // receiver and barrel(s)
    P.push(part(box(0.038, 0.05, rx), [0, 0.035, rx / 2 + 0.02], null, mt));
    const bore = o.bore || (o.big ? 0.014 : o.thin ? 0.009 : 0.011);
    if (o.twin) for (const sx of [-0.012, 0.012]) P.push(part(tube(bore, bL), [sx, 0.04, rx + bL / 2], null, mt));
    else P.push(part(tube(bore, bL), [0, 0.04, rx + bL / 2], null, mt));
    if (o.tube) P.push(part(tube(bore * 0.85, bL * 0.75), [0, 0.018, rx + bL * 0.37], null, mt));
    if (o.brake) P.push(part(tube(bore * 1.5, 0.06), [0, 0.04, rx + bL + 0.03], null, '#1a1a1a'));
    if (o.ramrod) P.push(part(tube(0.004, bL * 0.9), [0, 0.012, rx + bL * 0.47], null, '#c8b08a'));
    if (o.mag) P.push(part(box(0.025, 0.08, 0.05), [0, -0.025, rx * 0.6], [-0.2, 0, 0], '#1e1e1e'));
    if (o.bolt) P.push(part(tube(0.006, 0.06), [0.03, 0.045, rx * 0.35], [0, 1.3, 0], mt), part(new THREE.SphereGeometry(0.012, 6, 4), [0.06, 0.04, rx * 0.35], null, mt));
    if (o.lever) P.push(part(new THREE.TorusGeometry(0.03, 0.006, 4, 10, Math.PI * 1.3).rotateY(Math.PI / 2), [0, -0.03, rx * 0.4], [0, 0, 0], mt));
    P.push(part(box(0.012, 0.01, 0.06), [0, -0.025, rx * 0.25], null, mt));                       // trigger guard
    if (scoped && G.scope) {
      P.push(part(tube(0.019, 0.3, 10), [0, 0.1, rx * 0.5 + 0.02], null, '#16181a'));
      P.push(part(tube(0.026, 0.06, 10), [0, 0.1, rx * 0.5 + 0.16], null, '#16181a'), part(tube(0.023, 0.05, 10), [0, 0.1, rx * 0.5 - 0.12], null, '#16181a'));
      for (const z of [rx * 0.25, rx * 0.75]) P.push(part(box(0.02, 0.04, 0.02), [0, 0.075, z], null, '#16181a'));
    } else P.push(part(box(0.006, 0.014, 0.01), [0, 0.06, rx + bL - 0.02], null, '#1a1a1a'));
    if (o.twin || o.pump || id === 'sg12') P.push(part(new THREE.SphereGeometry(0.005, 4, 3), [0, 0.055, rx + bL - 0.01], null, '#e8e0c0')); // bead
  }
  const g = mergeGeometries(P, false); g.computeVertexNormals(); g.computeBoundingBox();
  return (cache[key] = g);
}
