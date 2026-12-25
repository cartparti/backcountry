// town.js: Juniper Flats, a small basin town with a main street, people who keep their own hours and remember you,
// rumours that lead somewhere, shop counters, and a year of events (fishing derby, big buck contest, rock crawl,
// rodeo barrel racing, the Fourth of July). Everything lives in S.town and is saved with the game.
import * as THREE from 'three';
import { cal } from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const hash = (n, s = 1) => { const x = Math.sin(n * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- the street (local coordinates; the street runs along x)
const LOTS = [
  { id: 'livery', type: 'livery', x: -50, z: -18, rot: 0, name: 'Flats Livery' },
  { id: 'diner', type: 'storefront', x: -24, z: -17, rot: 0, name: 'Sagebrush Diner', o: { w: 10, sign: 'SAGEBRUSH DINER', wall: '#c8b48a', signBg: '#8a2a24', awning: '#efe6d4', stripes: '#c0302a', glow: true } },
  { id: 'hardware', type: 'storefront', x: -8, z: -17, rot: 0, name: 'Mercer Hardware & River Supply', o: { w: 12, d: 14, h: 4.6, sign: 'MERCER HARDWARE · FEED · RIVER', wall: '#7a8a6a', signBg: '#2a3a30', peak: true } },
  { id: 'saloon', type: 'storefront', x: 8, z: -17, rot: 0, name: 'Rusty Spur Saloon', o: { w: 10, sign: 'RUSTY SPUR SALOON', wall: '#7a5a3a', signBg: '#3a1e12', signFg: '#ffcf7a', glow: true, peak: true } },
  { id: 'office', type: 'storefront', x: 21, z: -17, rot: 0, name: 'Basin County Land Office', o: { w: 7, d: 10, h: 4.0, fh: 5.4, sign: 'LAND OFFICE', brick: '#8a4a3a', signBg: '#efe6d4', signFg: '#2a3a30' } },
  { id: 'processor', type: 'storefront', x: -22, z: 17, rot: Math.PI, name: 'Basin Meat Co.', o: { w: 10, sign: 'BASIN MEAT CO. · WILD GAME', brick: '#9a5a44', signBg: '#efe6d4', signFg: '#8a2a24' } },
  { id: 'taxidermy', type: 'storefront', x: -7, z: 17, rot: Math.PI, name: 'Hollis Taxidermy', o: { w: 8, sign: 'HOLLIS TAXIDERMY', wall: '#5a6a5a', signBg: '#2a2a2a', signFg: '#e8d8a8' } },
  { id: 'church', type: 'church', x: 9, z: 27, rot: Math.PI, name: 'Flats Community Church' },
  { id: 'arena', type: 'arena', x: 46, z: 0, rot: 0, name: 'Flats Rodeo Grounds' },
];
// where each person stands when they're "at" a place (local), and the counters you can walk up to
const SPOT = {
  diner: [-21, -9.5], hardware: [-4, -8.8], saloon: [11, -9.5], office: [23, -10.5], processor: [-19, 9.5], taxidermy: [-5, 9.5], church: [12, 11],
  livery: [-44, -9], arena: [30, 6], bench: [14, -9.2], street: [0, 0], edge: [-70, 2], grand: [46, 19],
};
// ---------------------------------------------------------------- the people
// sched: [fromHour, toHour, place] (first match wins; Sundays use sun if given)
const FOLK = [
  { id: 'darla', name: 'Darla Pruitt', role: 'runs the Sagebrush Diner', shop: 'diner', look: { frame: 'f', top: 'tee', topC: '#c0302a', hair: 'bun', hairC: '#c8a070', legs: 'jeans', hat: 'none', pack: 'none' }, sched: [[6, 20, 'diner']], sun: [[8, 11, 'church'], [11, 20, 'diner']], likes: 'fish' },
  { id: 'hank', name: 'Hank Mercer', role: 'owns the hardware store', shop: 'hardware', look: { frame: 'm', top: 'flannel', topC: '#3a5a8a', beard: 'full', hairC: '#8a8a88', hat: 'cap', hatC: '#2a3a30', legs: 'cargo', pack: 'none' }, sched: [[8, 18, 'hardware'], [19, 23, 'saloon']], sun: [[8, 11, 'church'], [12, 16, 'bench']], likes: 'venison' },
  { id: 'ruby', name: 'Ruby Alvarez', role: 'cuts meat at Basin Meat Co.', shop: 'processor', look: { frame: 'f', top: 'hoodie', topC: '#e8e0d0', hair: 'ponytail', hairC: '#2a1a12', legs: 'cargo', hat: 'none', pack: 'none' }, sched: [[7, 12, 'processor'], [12, 13, 'diner'], [13, 17, 'processor']], likes: 'venison' },
  { id: 'walt', name: 'Walt Hollis', role: 'the taxidermist, hunts these hills since the sixties', shop: 'taxidermy', look: { frame: 'm', top: 'vest', topC: '#6a5a3a', beard: 'goatee', hairC: '#e0e0dc', hat: 'cowboy', hatC: '#8a6a48', legs: 'jeans', pack: 'none' }, sched: [[9, 17, 'taxidermy'], [18, 22, 'saloon']], likes: 'antlers', rumor: 'buck' },
  { id: 'jo', name: 'Jo Tanner', role: 'keeps the livery and runs the rodeo', shop: 'livery', look: { frame: 'f', top: 'henley', topC: '#8a3a5a', hair: 'braids', hairC: '#6a3a1a', hat: 'cowboy', hatC: '#e8d8b0', legs: 'jeans', pack: 'none' }, sched: [[6, 12, 'livery'], [12, 15, 'arena'], [15, 19, 'livery']], likes: 'hide', rumor: 'horse' },
  { id: 'eli', name: 'Pastor Eli Brandt', role: 'the preacher at the little white church', shop: 'church', look: { frame: 'm', top: 'henley', topC: '#2a2a2a', hairC: '#4a3a2a', hat: 'none', legs: 'chinos', pack: 'none' }, sched: [[8, 12, 'church'], [12, 14, 'diner'], [14, 17, 'street'], [17, 19, 'church']], likes: 'fish' },
  { id: 'marge', name: 'Marge Kimball', role: 'clerk at the county land office', shop: 'office', look: { frame: 'f', top: 'sweater', topC: '#5a7a5a', hair: 'short', hairC: '#9a9a98', legs: 'chinos', hat: 'none', pack: 'none' }, sched: [[9, 12, 'office'], [12, 13, 'diner'], [13, 17, 'office']], sun: [[8, 11, 'church']], likes: 'fish', rumor: 'land' },
  { id: 'cody', name: 'Cody Rasmussen', role: 'river guide and fly-fishing bum', shop: null, look: { frame: 'm', top: 'shell', topC: '#2a8a7a', hairC: '#c89a5a', hat: 'cap', hatC: '#c8a050', legs: 'hiking', pack: 'daypack', packC: '#3a3a3a' }, sched: [[9, 16, 'hardware'], [18, 24, 'saloon']], likes: 'fish', rumor: 'fish' },
  { id: 'dale', name: 'Sheriff Dale Ochoa', role: 'county sheriff', shop: null, look: { frame: 'm', top: 'henley', topC: '#c8b48a', hairC: '#2a2a2a', hat: 'cowboy', hatC: '#d8c8a8', legs: 'chinos', pack: 'none' }, sched: [[8, 12, 'patrol'], [12, 13, 'diner'], [13, 20, 'patrol']], likes: 'venison', rumor: 'trouble' },
  { id: 'gus', name: 'Gus Pettibone', role: 'an old prospector who never quite struck it', shop: null, look: { frame: 'm', top: 'flannel', topC: '#8a3a2a', beard: 'full', hairC: '#d8d8d4', hat: 'cowboy', hatC: '#5a4a3a', legs: 'cargo', pack: 'none' }, sched: [[10, 18, 'bench'], [18, 25, 'saloon']], likes: 'silver', rumor: 'mine' },
  { id: 'ike', name: 'Ike Delgado', role: 'tends bar at the Rusty Spur', shop: 'saloon', look: { frame: 'm', top: 'vest', topC: '#2a2a2a', hairC: '#1a1a1a', beard: 'mustache', hat: 'none', legs: 'chinos', pack: 'none' }, sched: [[14, 26, 'saloon']], likes: 'venison' },
];
const GREET = {
  new: ["Haven't seen you around. You the new ranger?", "Well, a new face. Welcome to the Flats.", "Howdy, stranger."],
  0: ["Morning.", "How's it going out there?", "Back again, huh?"],
  30: ["Good to see you, {n}.", "{n}! Pull up a chair.", "There's my favourite ranger."],
  70: ["{n}, you're practically family round here.", "If it ain't {n}. Town's better when you're in it.", "Saved you the good seat, {n}."],
};
const ITEM_NAMES = { venison: 'raw venison', fish: 'fish', hides: 'hide', antlers: 'antlers', gold: 'silver nugget' };

// ---------------------------------------------------------------- the year
export const EVENTS = [
  { id: 'crawl', name: 'Slickrock Rock Crawl', at: [28, 29], unit: 's', low: true, desc: 'Fastest clean run through the gates above Slickrock outpost, in any rig.', where: 'redcanyon', prize: [1500, 700, 300] },
  { id: 'derby', name: 'Juniper Flats Fishing Derby', at: [36, 37], unit: 'kg', desc: 'Heaviest single fish caught anywhere while the derby runs.', where: 'basin', prize: [1200, 600, 250] },
  { id: 'rodeo', name: 'Flats Rodeo: barrel racing', at: [40, 41], unit: 's', low: true, desc: 'Cloverleaf barrel pattern in the rodeo arena, on horseback. Knock a barrel: +5 s.', where: 'basin', prize: [1400, 650, 300] },
  { id: 'july4', name: 'Fourth of July in the Flats', at: [40, 40], unit: '', desc: 'Free pie at the diner, the whole town at the rodeo grounds, fireworks after dark.', where: 'basin', party: true },
  { id: 'buck', name: 'Big Buck Contest', at: [5, 11], unit: 'pts', desc: 'Best buck, bull or ram taken during the contest. Elk score at half.', where: 'any', prize: [2000, 900, 400] },
];
const RIVALS = ['Tucker B.', 'Shelby R.', 'Wade Pruitt', 'Lainey M.', 'Boone Castillo', 'Earl Kimball', 'Rosa T.', 'J.D. Hollis'];

export class Town {
  constructor(E) {
    this.E = E; this.folk = []; this.built = false; this.t = 0; this.fw = []; this.race = null; this.barrels = []; this.gates = [];
  }  get T() { const S = this.E.S(); if (!S.town || !S.town.f) S.town = Object.assign({ f: {}, met: {}, talked: {}, rumors: [], req: {}, ev: {}, results: [], announced: {} }, S.town || {}); return S.town; }

  // ---------------------------------------------------------------- building the town
  build() {
    const E = this.E, A = this.A = E.area('town'); if (!A) return;
    const y0 = E.groundAt(A.x, A.z);
    this.lots = {};
    const W = (lx, lz) => ({ x: A.x + lx, z: A.z + lz });
    for (const L of LOTS) {
      const g = E.makeBuilding(L.type, Object.assign({ name: L.name, seed: 31 + L.x * 3 }, L.o || {}), E.BMAT());
      const p = W(L.x, L.z), meta = g.userData.meta;
      g.position.set(p.x, y0 - 0.02, p.z); g.rotation.y = L.rot; E.scene.add(g); E.BLDS.push(g);
      const c = Math.cos(L.rot), s = Math.sin(L.rot), rot = (lx, lz) => ({ x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c });
      for (const [x0, x1, z0, z1] of meta.foot || []) for (let a = x0 + 0.8; a <= x1 - 0.8; a += 1.2) for (let b = z0 + 0.8; b <= z1 - 0.8; b += 1.2) { const q = rot(a, b); E.colliders.push({ x: q.x, z: q.z, r: 0.85 }); }
      this.lots[L.id] = { L, g, meta, door: meta.door ? rot(meta.door.x, meta.door.z) : p, at: rot, p };
    }
    // the arena: fence colliders, barrels, the start gate
    const ar = this.lots.arena; this.ARENA = { x: ar.p.x, z: ar.p.z, A: 26, B: 16 };
    for (let i = 0; i < 72; i++) { if (i >= 34 && i <= 37) continue; const a = i / 72 * Math.PI * 2; E.colliders.push({ x: ar.p.x + Math.cos(a) * 26, z: ar.p.z + Math.sin(a) * 16, r: 0.3 }); }
    const bm = new THREE.MeshLambertMaterial({ color: 0x3a6ab0 }), bm2 = new THREE.MeshLambertMaterial({ color: 0xe8e0d0 });
    for (const [bx, bz] of [[-6, -7], [-6, 7], [12, 0]]) {
      const g = new THREE.Group(), b = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 14), bm); b.position.y = 0.45; b.castShadow = true;
      const r1 = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.08, 14), bm2); r1.position.y = 0.3; const r2 = r1.clone(); r2.position.y = 0.62;
      g.add(b, r1, r2); g.position.set(ar.p.x + bx, y0, ar.p.z + bz); E.scene.add(g); this.barrels.push({ g, x: ar.p.x + bx, z: ar.p.z + bz });
    }
    // the main street: packed dirt, street lamps, a welcome sign, a water tower
    const st = new THREE.Mesh(new THREE.PlaneGeometry(96, 15).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x9a8466, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    st.position.set(A.x - 6, y0 + 0.04, A.z); st.receiveShadow = true; E.scene.add(st);
    this.lamps = [];
    const lampMat = new THREE.MeshLambertMaterial({ color: 0x2a2a2a }), glow = new THREE.MeshBasicMaterial({ color: 0xffd8a0 });
    for (let x = -40; x <= 30; x += 14) for (const s of [-1, 1]) {
      const g = new THREE.Group(), post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.2, 8), lampMat); post.position.y = 2.1;
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), lampMat); arm.position.set(0, 4.1, -s * 0.35);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6), glow); bulb.position.set(0, 3.95, -s * 0.7); g.add(post, arm, bulb);
      g.position.set(A.x + x, y0, A.z + s * 8.3); E.scene.add(g); this.lamps.push(bulb); E.colliders.push({ x: A.x + x, z: A.z + s * 8.3, r: 0.25 });
    }
    this.light = new THREE.PointLight(0xffc890, 0, 70, 1.4); this.light.position.set(A.x - 6, y0 + 9, A.z); E.scene.add(this.light);
    this.boardPos = W(25.5, -9); // the notice board by the land office
    const board = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x6a4a30 });
    for (const x of [-0.8, 0.8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.2, 0.12), wood); p.position.set(x, 1.1, 0); board.add(p); }
    const face = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, 0.08), new THREE.MeshLambertMaterial({ color: 0xc8a878 })); face.position.y = 1.5; board.add(face);
    for (let i = 0; i < 6; i++) { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.5), new THREE.MeshLambertMaterial({ color: [0xf4f0e0, 0xf0e0a0, 0xe0f0f0][i % 3] })); n.position.set(-0.65 + (i % 3) * 0.65, 1.78 - Math.floor(i / 3) * 0.6, 0.05); n.rotation.z = rand(-0.1, 0.1); board.add(n); }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.5), wood); roof.position.set(0, 2.2, 0.1); roof.rotation.x = 0.2; board.add(roof);
    board.position.set(this.boardPos.x, y0, this.boardPos.z); board.rotation.y = 0; board.traverse(o => o.castShadow = true); E.scene.add(board);
    // the town sign on the road in
    const sg = new THREE.Group(); const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g2 = cv.getContext('2d');
    g2.fillStyle = '#2a5a3a'; g2.fillRect(0, 0, 512, 256); g2.strokeStyle = '#f0e8d0'; g2.lineWidth = 10; g2.strokeRect(10, 10, 492, 236);
    g2.fillStyle = '#f0e8d0'; g2.textAlign = 'center'; g2.font = '600 34px Georgia, serif'; g2.fillText('WELCOME TO', 256, 70); g2.font = '800 64px Georgia, serif'; g2.fillText('JUNIPER FLATS', 256, 140); g2.font = '600 28px Georgia, serif'; g2.fillText('POP. 312 · ELEV. 5,640', 256, 200);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshLambertMaterial({ map: tx, side: THREE.DoubleSide })); pl.position.y = 2.2; sg.add(pl);
    for (const x of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.4, 0.12), wood); p.position.set(x, 1.2, -0.05); sg.add(p); }
    sg.position.set(A.x - 62, E.groundAt(A.x - 62, A.z + 10), A.z + 10); sg.rotation.y = -Math.PI / 2 + 0.3; E.scene.add(sg);
    // people
    for (const F of FOLK) this.addFolk(F);
    // fireworks particles
    const N = 1400; this.fwGeo = new THREE.BufferGeometry(); this.fwPos = new Float32Array(N * 3); this.fwCol = new Float32Array(N * 3); this.fwP = [];
    this.fwGeo.setAttribute('position', new THREE.BufferAttribute(this.fwPos, 3)); this.fwGeo.setAttribute('color', new THREE.BufferAttribute(this.fwCol, 3));
    this.fwPts = new THREE.Points(this.fwGeo, new THREE.PointsMaterial({ map: spark(), alphaTest: 0.02, size: 1.6, toneMapped: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.fwPts.frustumCulled = false; E.scene.add(this.fwPts);
    this.fwL = new THREE.PointLight(0xffffff, 0, 160, 1.3); E.scene.add(this.fwL);
    this.buildCourse();
    this.built = true;
  }
  addFolk(F) {
    const E = this.E, h = new E.Human((x, z) => E.groundAt(x, z)), g = new THREE.Group(); g.add(h.root);
    const k = this.folk.length, L = Object.assign({}, E.S().look, { name: F.name.split(' ')[0], beard: 'none', extra: 'none', glasses: F.id === 'marge' || F.id === 'walt' ? 'round' : 'none', skin: [1, 3, 5, 0, 2, 1, 0, 2, 4, 1, 6][k % 11], build: [1, 1.1, 0.95, 0.9, 1, 1.05, 0.95, 0.95, 1.15, 0.9, 1][k % 11], height: [0.95, 1.02, 0.96, 0.97, 0.98, 1.03, 0.94, 1.01, 1.04, 0.95, 1][k % 11], legC: ['#3a5a8a', '#5a4a3a', '#2a2a2a', '#4a5a7a', '#6a5a4a'][k % 5], boots: F.look.hat === 'cowboy' ? 'cowboy' : 'hiking', hatC2: '#3a2a1e', topC2: '#262626', mouth: ['smile', 'flat', 'grin', 'smirk'][k % 4], brows: ['soft', 'thick', 'arched', 'stern'][k % 4] }, F.look);
    try { h.setLook(L); } catch (e) { h.setLook(Object.assign({}, E.S().look)); }
    g.visible = false; E.scene.add(g);
    const n = { F, h, g, x: this.A.x - 70, z: this.A.z + 2, face: 0, path: [], place: null, idleT: rand(2, 6), talkT: 0, wave: 0 };
    this.folk.push(n);
  }
  // ---------------------------------------------------------------- the rock crawl course above Slickrock
  buildCourse() {
    const E = this.E, sr = E.area('slickrock'); if (!sr) return;
    const pts = []; let x = sr.x + 22, z = sr.z + 30, a = 0.9;
    for (let i = 0; i < 9; i++) { pts.push({ x, z }); a += Math.sin(i * 1.7) * 0.5; x += Math.sin(a) * 26; z += Math.cos(a) * 26; }
    const orange = new THREE.MeshLambertMaterial({ color: 0xff6a1a }), white = new THREE.MeshLambertMaterial({ color: 0xf0f0e8 });
    pts.forEach((p, i) => {
      const nx = i < pts.length - 1 ? pts[i + 1].x - p.x : p.x - pts[i - 1].x, nz = i < pts.length - 1 ? pts[i + 1].z - p.z : p.z - pts[i - 1].z, l = Math.hypot(nx, nz) || 1, sx = -nz / l * 3.6, sz = nx / l * 3.6;
      const g = new THREE.Group();
      for (const s of [-1, 1]) {
        const px = p.x + sx * s, pz = p.z + sz * s, gy = E.groundAt(px, pz), post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), white); post.position.set(px, gy + 1.2, pz);
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.4), orange); flag.material.side = THREE.DoubleSide; flag.position.set(px + 0.3, gy + 2.15, pz); flag.rotation.y = Math.atan2(nx, nz) + Math.PI / 2;
        g.add(post, flag);
      }
      if (i === 0 || i === pts.length - 1) { const ban = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.5, 0.05), i ? white : orange); ban.position.set(p.x, E.groundAt(p.x, p.z) + 2.6, p.z); ban.rotation.y = Math.atan2(nx, nz); g.add(ban); }
      E.scene.add(g); this.gates.push({ x: p.x, z: p.z, g });
    });
  }
  // ---------------------------------------------------------------- the clock
  now() { const S = this.E.S(); return { h: S.time, day: S.day, doy: cal(S.day).doy, sunday: S.day % 7 === 6 }; }
  placeFor(F, h, sunday) {
    const sch = sunday && F.sun ? F.sun : F.sched;
    for (const [a, b, p] of sch) { if ((h >= a && h < b) || (h + 24 >= a && h + 24 < b)) return p; }
    return 'home';
  }
  eventOn(id) { const ev = EVENTS.find(e => e.id === id), d = this.now().doy; return ev && d >= ev.at[0] && d <= ev.at[1]; }
  // ---------------------------------------------------------------- tick
  update(dt) {
    const E = this.E; if (!this.built) return;
    const S = E.S(), P = S.p, { h, sunday } = this.now(), A = this.A, near = Math.hypot(P.x - A.x, P.z - A.z) < 260, party = this.eventOn('july4');
    this.t += dt;
    // lamps and window glow after dark
    const night = 1 - E.dayK();
    for (const b of this.lamps) b.visible = night > 0.35;
    this.light.intensity = near && night > 0.35 ? 40 * night : 0; this.light.visible = this.light.intensity > 0;
    // people walk to wherever their day takes them
    for (const n of this.folk) {
      let pl = this.placeFor(n.F, h, sunday);
      if (party && h >= 17) pl = n.F.id === 'darla' ? 'diner' : 'grand';
      if (pl !== n.place) { const first = n.place === null; n.place = pl; this.route(n, pl); if (first && !n.loop && n.path.length) { const q = n.path.at(-1); n.x = A.x + q[0]; n.z = A.z + q[1]; n.path = []; } }
      this.walk(n, dt, near);
    }
    // the year: announcements, results
    this.calendarTick();
    // races
    if (this.race) this.raceTick(dt);
    // the Fourth: fireworks over the rodeo grounds
    if (party && (h >= 21 || h < 0.5) && Math.hypot(P.x - A.x, P.z - A.z) < 700) { this.fwT = (this.fwT || 0) - dt; if (this.fwT <= 0) { this.fwT = rand(0.35, 1.3); this.shell(); } }
    this.fireworks(dt);
    // rumours come alive when you get close
    for (const r of this.T.rumors) if (!r.done && !r.live && E.regionAt(P.x, P.z).id === r.region && Math.hypot(P.x - r.x, P.z - r.z) < 110) this.wake(r);
  }
  route(n, pl) {
    const A = this.A, target = pl === 'patrol' ? null : SPOT[pl === 'home' ? 'edge' : pl] || SPOT.street;
    const lx = n.x - A.x, lz = n.z - A.z, lane = (n.F.id.charCodeAt(0) % 3 - 1) * 1.6;
    n.path = [];
    if (pl === 'patrol') { for (let k = 0; k < 4; k++) n.path.push([rand(-40, 30), lane + rand(-2, 2)]); n.loop = true; }
    else {
      n.loop = false;
      const [tx, tz] = target, jx = tx + (hash(n.F.id.length, tx) - 0.5) * 2.4, jz = tz + (hash(n.F.id.length, tz) - 0.5) * 1.2;
      if (Math.abs(lz) > 5) n.path.push([lx, lane]);
      n.path.push([jx, lane]); n.path.push([jx, jz]);
    }
    if (n.place !== 'home') n.g.visible = true;
  }
  walk(n, dt, near) {
    const A = this.A;
    if (n.path.length) {
      const [tx, tz] = n.path[0], X = A.x + tx, Z = A.z + tz, dx = X - n.x, dz = Z - n.z, d = Math.hypot(dx, dz), sp = 1.35 + (n.F.id === 'dale' ? 0.1 : 0);
      if (d < 0.3) { const p = n.path.shift(); if (n.loop) n.path.push(p); }
      else { const k = Math.min(1, sp * dt / d); n.x += dx * k; n.z += dz * k; n.face += Math.atan2(Math.sin(Math.atan2(dx, dz) - n.face), Math.cos(Math.atan2(dx, dz) - n.face)) * Math.min(1, dt * 6); }
      n.moving = d >= 0.3;
    } else {
      n.moving = false;
      if (n.place === 'home') n.g.visible = false;
      // idle: face the street, look about
      n.idleT -= dt; if (n.idleT <= 0) { n.idleT = rand(3, 9); n.lookYaw = (n.z > this.A.z ? Math.PI : 0) + rand(-0.8, 0.8); }
      if (n.lookYaw !== undefined) n.face += Math.atan2(Math.sin(n.lookYaw - n.face), Math.cos(n.lookYaw - n.face)) * Math.min(1, dt * 2);
    }
    // turn toward the player while you talk to them
    if (n.talkT > 0) { n.talkT -= dt; const P = this.E.S().p; const a = Math.atan2(P.x - n.x, P.z - n.z); n.face += Math.atan2(Math.sin(a - n.face), Math.cos(a - n.face)) * Math.min(1, dt * 5); }
    n.g.position.set(n.x, this.E.groundAt(n.x, n.z), n.z); n.g.rotation.y = n.face;
    const P = this.E.S().p, d = Math.hypot(P.x - n.x, P.z - n.z);
    if (near && n.g.visible && d < 90) n.h.update(dt, { moving: n.moving, tool: -1 });
  }
  // ---------------------------------------------------------------- interactions
  interactions(out, d) {
    if (!this.built) return;
    const E = this.E, S = E.S();
    if (Math.hypot(S.p.x - this.A.x, S.p.z - this.A.z) > 120 && !this.race && !this.nearCourse()) return;
    for (const n of this.folk) if (n.g.visible && d(n.x, n.z) < 2.6) out.push({ d: 0.35, label: `Talk to ${n.F.name.split(' ')[0]}`, fn: () => this.talk(n) });
    for (const id of ['diner', 'hardware', 'saloon', 'processor', 'taxidermy', 'church']) { const L = this.lots[id]; if (L && d(L.door.x, L.door.z) < 3.2) out.push({ d: 0.5, label: `Go into ${L.L.name}`, fn: () => this.shop(id) }); }
    if (d(this.boardPos.x, this.boardPos.z) < 3) out.push({ d: 0.6, label: 'Read the town notice board', fn: () => this.board() });
    // races
    if (!this.race) {
      const g0 = this.gates[0];
      if (g0 && S.inTruck && d(g0.x, g0.z) < 9) out.push({ d: 0.2, label: this.eventOn('crawl') ? 'Start your rock crawl run (contest is on!)' : 'Start a practice rock crawl run', fn: () => this.startRace('crawl') });
      const Ar = this.ARENA;
      if (Ar && E.riding && E.riding() && d(Ar.x - 24, Ar.z) < 10) out.push({ d: 0.2, label: this.eventOn('rodeo') ? 'Start your barrel run (rodeo is on!)' : 'Start a practice barrel run', fn: () => this.startRace('rodeo') });
    } else out.push({ d: 0.1, label: 'Abandon the run', fn: () => this.endRace(false, 'Run abandoned.') });
    // rumours you've reached
    for (const r of this.T.rumors) if (r.live && !r.done && r.type === 'mine' && d(r.x, r.z) < 2.5) out.push({ d: 0.3, label: "Dig where Gus said", fn: () => this.dig(r) });
  }
  truckInteractions(out) {
    if (!this.built) return; const v = this.E.rigPos();
    if (this.race && this.race.kind === 'crawl') { out.push({ d: 0.1, label: 'Abandon the run', fn: () => this.endRace(false, 'Run abandoned.') }); return; }
    const g0 = this.gates[0]; if (!this.race && g0 && Math.hypot(v.x - g0.x, v.z - g0.z) < 12) out.push({ d: -3, label: this.eventOn('crawl') ? 'Start your rock crawl run (contest is on!)' : 'Start a practice rock crawl run', fn: () => this.startRace('crawl') });
  }
  nearCourse() { const g = this.gates[0], P = this.E.S().p; return g && Math.hypot(P.x - g.x, P.z - g.z) < 40; }
  markers() {
    const E = this.E, S = E.S(), rid = E.regionAt(S.p.x, S.p.z).id, out = [];
    for (const r of this.T.rumors) if (!r.done && r.region === rid) out.push({ x: r.x, z: r.z, c: '#ffb35a', label: r.label });
    if (this.race) { const g = this.race.kind === 'crawl' ? this.gates[this.race.i] : null; if (g) out.push({ x: g.x, z: g.z, c: '#ff6a1a', label: `Gate ${this.race.i + 1}` }); }
    return out;
  }
  // ---------------------------------------------------------------- people
  friend(id, add = 0) { const T = this.T; T.f[id] = clamp((T.f[id] || 0) + add, 0, 100); return T.f[id]; }
  talk(n) {
    const E = this.E, S = E.S(), T = this.T, F = n.F, nm = (S.look && S.look.name) || 'ranger', today = S.day;
    n.talkT = 6;
    const first = !T.met[F.id]; T.met[F.id] = true;
    if (T.talked[F.id] !== today) { T.talked[F.id] = today; this.friend(F.id, first ? 5 : 3); }
    const f = this.friend(F.id), tier = f >= 70 ? 70 : f >= 30 ? 30 : 0;
    let line = (first ? pick(GREET.new) : pick(GREET[tier])).replace('{n}', nm);
    // they remember what you've been up to
    const mem = this.memory(F);
    // a request, if they have one
    const req = T.req[F.id] || (f >= 10 && Math.random() < 0.5 ? (T.req[F.id] = this.makeReq(F)) : null);
    const have = req ? this.count(req.item) : 0;
    const html = `<div class="say">“${E.esc(line)}${mem ? ' ' + E.esc(mem) : ''}”</div>
      <p style="color:#b9c8b8">${E.esc(F.name)} ${E.esc(F.role)}.</p>
      <div class="bar" title="Friendship"><i style="width:${f}%"></i></div><p style="font-size:12px;color:#9fb09e;margin-top:-6px">Friendship ${f}/100${f >= 60 && F.shop ? ' · 10% off at their counter' : ''}${f >= 30 && F.rumor ? ' · trusts you with rumours' : ''}</p>
      ${req ? `<p>📋 <b>Asks:</b> ${E.esc(req.text)} <span style="color:#9fb09e">(you have ${have})</span></p>` : ''}`;
    const acts = [];
    if (req) acts.push({ label: `Hand over ${req.n} ${ITEM_NAMES[req.item]}`, note: `+${E.money(req.cash)}, friendship +15`, off: have < req.n, hot: have >= req.n, fn: () => { this.take(req.item, req.n); S.cash += req.cash; delete T.req[F.id]; this.friend(F.id, 15); E.CAR.addRep(4); E.toast(`${F.name.split(' ')[0]}: “Much obliged.” +${E.money(req.cash)}`); E.sfx.jingle([523, 659, 784]); } });
    const gift = F.likes && this.count(F.likes) > 0;
    acts.push({ label: `Give ${ITEM_NAMES[F.likes] || 'a gift'}`, note: 'They like it: friendship +8', off: !gift, fn: () => { this.take(F.likes, 1); this.friend(F.id, 8); E.toast(`${F.name.split(' ')[0]} lights up. “Well, ain't that kind.”`); } });
    if (F.rumor) acts.push({ label: 'Heard anything interesting?', note: f >= 30 ? 'Ask for a rumour' : 'They don\'t know you well enough yet', off: f < 30, hot: f >= 30, fn: () => this.rumor(n) });
    acts.push({ label: 'So long', fn: () => {} });
    E.dlg.open({ title: F.name, sub: this.placeName(n.place), icon: '💬', html, actions: acts });
  }
  placeName(p) { const L = this.lots[p]; return L ? L.L.name : p === 'bench' ? 'On the bench outside the Rusty Spur' : p === 'grand' ? 'At the rodeo grounds' : p === 'patrol' ? 'Walking the street' : 'Main Street, Juniper Flats'; }
  memory(F) {
    const S = this.E.S(), L = S.log || {}, last = (S.trophies || []).at(-1), r = Math.random();
    const won = this.T.results.find(x => x.place === 1 && S.day - x.day < 10);
    if (won && r < 0.5) return `Heard you took first at the ${won.name}. Whole town's talking.`;
    if (last && S.day - last.day < 4 && r < 0.6) return `That ${last.title} you brought in, ${last.score} points? ${last.grade === 'Record book' ? 'Walt says it\'s one for the book.' : 'Fine animal.'}`;
    if ((L.rescues || 0) > 0 && r < 0.35) return `Folks say you pulled ${L.rescues === 1 ? 'somebody' : L.rescues + ' people'} out of trouble. That's the job, I guess.`;
    if ((L.flips || 0) > 0 && r < 0.3 && F.id === 'cody') return `Swam a rapid again, did you? Keep your weight low.`;
    if (S.horse && S.horse.name && r < 0.3) return `How's ${S.horse.name} doing?`;
    return '';
  }
  makeReq(F) {
    const item = pick(['venison', 'venison', 'fish', 'hides', 'antlers']), n = item === 'antlers' ? 1 : item === 'hides' ? 1 : 2;
    const cash = { venison: 70, fish: 60, hides: 120, antlers: 260 }[item] * (n > 1 ? 1.5 : 1);
    const text = { venison: `${n} cuts of fresh venison for the freezer`, fish: `${n} fish for a Friday fry`, hides: 'a deer or elk hide to tan', antlers: 'a set of antlers for the wall' }[item];
    return { item, n, cash: Math.round(cash), text };
  }
  count(item) { const S = this.E.S(); return item === 'fish' ? (S.inv.fish || []).length : S.inv[item] || 0; }
  take(item, n) { const S = this.E.S(); if (item === 'fish') { S.inv.fish.sort((a, b) => a.kg - b.kg); S.inv.fish.splice(0, n); } else S.inv[item] = Math.max(0, (S.inv[item] || 0) - n); }
  // ---------------------------------------------------------------- rumours
  rumor(n) {
    const E = this.E, S = E.S(), T = this.T, F = n.F;
    if (T.rumors.some(r => r.who === F.id && !r.done)) { E.dlg.open({ title: F.name, icon: '🤫', html: `<div class="say">“You ain't followed up on the last thing I told you yet.”</div>`, actions: [{ label: 'Fair enough', fn: () => {} }] }); return; }
    let r = null;
    const regionFor = { buck: pick(['wasatch', 'basin', 'home', 'silver']), mine: pick(['silver', 'silver', 'redcanyon']), fish: pick(['basin', 'wasatch', 'redcanyon']), horse: 'salt', land: null, trouble: pick(['basin', 'redcanyon', 'silver']) };
    const kind = F.rumor, region = regionFor[kind];
    if (kind === 'land') {
      const say = E.land ? E.land.tip() : 'Nothing on the books this week.';
      E.dlg.open({ title: F.name, icon: '🤫', html: `<div class="say">“${E.esc(say)}”</div>`, actions: [{ label: 'Thanks, Marge', fn: () => {} }] }); return;
    }
    const spot = E.jobSpot(region, 120, kind === 'buck' || kind === 'mine');
    const place = E.placeNear(spot.x, spot.z);
    if (kind === 'buck') { const k = region === 'wasatch' ? 'elk' : region === 'silver' ? 'bighorn' : 'deer'; r = { type: 'buck', kind: k, label: `Walt's ${k === 'elk' ? 'bull' : k === 'bighorn' ? 'ram' : 'buck'}`, say: `There's a ${k === 'elk' ? 'herd bull' : k === 'bighorn' ? 'full-curl ram' : 'heavy-horned old buck'} beds ${place}. Seen him three seasons running. Go at first light and keep the wind in your face.` }; }
    else if (kind === 'mine') r = { type: 'mine', label: "Gus's stash", say: `My partner cached a poke of silver ${place} back in '71, under a flat rock with a cross scratched on it. He never came back for it. Neither did I. Knees.` };
    else if (kind === 'fish') r = { type: 'fish', label: "Cody's honey hole", say: `Don't tell a soul. There's a deep hole ${place} where the big ones stack up. Fish it before the derby and you'll thank me.` };
    else if (kind === 'horse') r = { type: 'horse', label: 'Wild herd', say: `A wild band's been watering ${place}. There's a blood bay stallion with them you have to see. Look, don't touch: they're protected.` };
    else r = { type: 'trouble', label: 'Reported poaching', say: `Somebody's been spotlighting deer ${place}. Found two carcasses with just the backstraps cut. Have a look if you're out that way, and call it in.` };
    Object.assign(r, { who: F.id, region, x: spot.x, z: spot.z, day: S.day });
    T.rumors.push(r); this.friend(F.id, 2);
    E.dlg.open({ title: F.name, sub: 'A rumour', icon: '🤫', html: `<div class="say">“${E.esc(r.say)}”</div><p style="color:#b9c8b8">Marked on your map and phone: <b>${E.esc(r.label)}</b>.</p>`, actions: [{ label: 'I\'ll check it out', hot: true, fn: () => {} }] });
    E.PHN.msg(F.name, r.say);
  }
  wake(r) {
    const E = this.E; r.live = true;
    if (r.type === 'buck') { E.spawnTrophy(r.kind, r.x, r.z, 0.92 + Math.random() * 0.08); E.toast(`You're close to where ${r.label.split("'")[0]} said. Glass the area.`); r.done = true; this.friend(r.who, 6); }
    else if (r.type === 'fish') { E.toast("This is Cody's honey hole. The big fish hold here."); r.done = true; this.T.hole = { x: r.x, z: r.z, until: E.S().day + 12 }; this.friend(r.who, 6); }
    else if (r.type === 'horse') { E.spawnFauna('horse', r.x, r.z, 6); E.toast('There they are: the wild band, and the blood bay stallion.'); r.done = true; this.friend(r.who, 6); E.CAR.xp('field', 30); }
    else if (r.type === 'trouble') { E.FA && E.FA.addCarcass && E.FA.addCarcass({ x: r.x, z: r.z, big: true, gut: true }); E.toast("Two poached carcasses. You photograph them and call it in to Sheriff Ochoa."); r.done = true; this.E.S().cash += 250; E.CAR.addRep(8); this.friend('dale', 12); E.PHN.msg('Sheriff Dale Ochoa', "Thanks for calling that in. We've got a plate from a game camera. $250 bounty's been paid to your account."); }
  }
  dig(r) {
    const E = this.E, S = E.S(); r.done = true;
    const run = () => { S.inv.gold = (S.inv.gold || 0) + 2; S.cash += 400; E.card('Silver cache!', "Two nuggets and $400 in old coin, right where Gus said", 'star'); E.sfx.jingle([523, 659, 784, 1046]); this.friend('gus', 20); E.CAR.xp('field', 40); E.PHN.msg('Gus Pettibone', "You found it?! Ha! Keep it, kid. Just tell me the cross was still there."); };
    E.MG ? E.MG.run('panning', {}).then(run, run) : run();
  }
  fishK(x, z) { const h = this.T.hole; if (!h || this.E.S().day > h.until) return 1; return Math.hypot(x - h.x, z - h.z) < 40 ? 1.6 : 1; }
  // ---------------------------------------------------------------- counters
  disc(id) { const F = FOLK.find(f => f.shop === id); return F && (this.T.f[F.id] || 0) >= 60 ? 0.9 : 1; }
  isOpen(id) { const F = FOLK.find(f => f.shop === id); if (!F) return true; const n = this.folk.find(q => q.F === F); return n && n.place === id; }
  shop(id) {
    const E = this.E, S = E.S(), L = this.lots[id], k = this.disc(id), m = E.money, party = this.eventOn('july4');
    if (!this.isOpen(id) && id !== 'church') { E.dlg.open({ title: L.L.name, icon: '🔒', html: `<p>The sign on the door says <b>CLOSED</b>. ${this.hoursText(id)}</p>`, actions: [{ label: 'OK', fn: () => {} }] }); return; }
    const buy = (cost, f) => () => { cost = Math.round(cost * k); if (S.cash < cost) { E.toast('Not enough cash.'); return; } S.cash -= cost; E.sfx.cash(); f(); };
    const sell = (item, price, label) => ({ label: `Sell 1 ${label}`, note: `${m(price)} each · you have ${this.count(item)}`, off: this.count(item) < 1, keep: true, fn: () => { this.take(item, 1); S.cash += price; E.sfx.cash(); } });
    let spec;
    if (id === 'diner') {
      const eat = (h, w, msg) => () => { S.hunger = clamp(S.hunger + h, 0, 100); S.warmth = clamp((S.warmth ?? 80) + w, 0, 100); E.toast(msg); };
      spec = () => ({ title: 'Sagebrush Diner', sub: 'Open 6 am to 8 pm · pie made fresh daily', icon: '🍳', html: `<div class="say">“${party ? "Happy Fourth! Pie's on the house today." : pick(['Sit anywhere, hon.', 'Coffee?', "Special's the chicken-fried steak."])}”</div><p>Hunger ${Math.round(S.hunger)} · Warmth ${Math.round(S.warmth ?? 80)}</p>`,
        actions: [
          { label: 'Bottomless coffee', note: m(3 * k), keep: true, fn: buy(3, eat(4, 18, 'Hot, black and strong. You warm right up.')) },
          { label: 'Ranch breakfast', note: m(12 * k) + ' · eggs, hash browns, bacon', keep: true, fn: buy(12, eat(45, 8, 'You clean the plate.')) },
          { label: 'Chicken-fried steak', note: m(16 * k) + ' · fills you all day', keep: true, fn: buy(16, eat(70, 10, 'Gravy and all. You may need a nap.')) },
          { label: party ? 'Slice of pie (free today!)' : 'Slice of pie', note: party ? 'Fourth of July' : m(6 * k), keep: true, fn: party ? eat(18, 4, 'Cherry pie, still warm. Happy Fourth.') : buy(6, eat(18, 4, 'Cherry pie, still warm.')) },
        ] });
    } else if (id === 'hardware') {
      spec = () => ({ title: 'Mercer Hardware & River Supply', sub: 'Building supplies · feed · boats and river gear', icon: '🧰', html: `<p>Cash ${m(S.cash)}</p>${E.storeHtml ? E.storeHtml() : ''}`, actions: (E.storeItems ? E.storeItems() : []).map(it => ({ label: it.label, note: `${m(it.price * k)}${it.note ? ' · ' + it.note : ''}`, off: it.off, keep: true, fn: buy(it.price, it.fn) })) });
    } else if (id === 'saloon') {
      const present = this.folk.filter(n => n.place === 'saloon');
      spec = () => ({ title: 'Rusty Spur Saloon', sub: `Ike's pouring · ${present.length} in tonight`, icon: '🍺', html: `<div class="say">“${pick(['What\'ll it be?', 'Long day out there?', 'Pull up a stool.'])}”</div><div class="tags">${present.map(n => `<span>${E.esc(n.F.name)}</span>`).join('') || '<span>Nobody yet</span>'}</div>`,
        actions: [
          { label: 'Sarsaparilla', note: m(4 * k), keep: true, fn: buy(4, () => { S.hunger = clamp(S.hunger + 4, 0, 100); E.toast('Sweet and fizzy.'); }) },
          { label: 'Whiskey, neat', note: m(8 * k) + ' · warms you through', keep: true, fn: buy(8, () => { S.warmth = clamp((S.warmth ?? 80) + 25, 0, 100); E.toast('It burns the right way.'); }) },
          { label: 'Buy the house a round', note: `${m(30 * k)} · friendship +4 with everyone here`, off: !present.length, keep: true, fn: buy(30, () => { for (const n of present) this.friend(n.F.id, 4); E.CAR.addRep(2); E.toast('Cheers go up all along the bar.'); E.sfx.jingle([392, 523, 659]); }) },
          { label: 'Listen in on the gossip', note: 'Someone might let something slip', off: !present.some(n => n.F.rumor && (this.T.f[n.F.id] || 0) >= 15), fn: () => { const n = present.find(q => q.F.rumor && (this.T.f[q.F.id] || 0) >= 15); if (n) this.rumor(n); } },
        ] });
    } else if (id === 'processor') {
      spec = () => ({ title: 'Basin Meat Co.', sub: 'Wild game processing · we pay better than the counters', icon: '🥩', html: `<p>Ruby pays ${m(34)} a cut of venison (outposts pay ${m(22)}), and ${m(70)} for a whole quarter packed out of the backcountry.</p>`,
        actions: [sell('venison', 34, 'cut of venison'), sell('quarters', 70, 'meat quarter'), { label: 'Sell all venison and quarters', off: !this.count('venison') && !this.count('quarters'), fn: () => { const c = this.count('venison') * 34 + this.count('quarters') * 70; S.inv.venison = 0; S.inv.quarters = 0; S.cash += c; E.toast(`+${m(c)}`); E.sfx.cash(); } }] });
    } else if (id === 'taxidermy') {
      const best = [...(S.trophies || [])].sort((a, b) => b.score - a.score)[0];
      spec = () => ({ title: 'Hollis Taxidermy', sub: 'Mounts · tanning · official scoring', icon: '🦌', html: `<div class="say">“${best ? `Your best is that ${E.esc(best.title)}. ${best.score} points. ${best.grade === 'Record book' ? 'Book animal, no question.' : 'Nice, but there\'s bigger out there.'}` : "Bring me something worth mounting."}”</div><p>Walt pays ${m(85)} a hide and ${m(230)} for antlers or horns.</p>`,
        actions: [sell('hides', 85, 'hide'), sell('antlers', 230, 'set of antlers'), { label: 'Have your best trophy officially scored', note: `${m(60)} · rep for book animals`, off: !best || best.scored, fn: buy(60, () => { best.scored = true; const pts = best.grade === 'Record book' ? 25 : best.grade === 'Trophy class' ? 10 : 3; E.CAR.addRep(pts); E.card('Officially scored', `${best.title}: ${best.score} · ${best.grade}`, 'antler'); }) }] });
    } else if (id === 'church') {
      const { h, sunday } = this.now(), service = sunday && h >= 8.5 && h < 11;
      spec = { title: 'Flats Community Church', sub: service ? 'Sunday service is on' : 'Quiet inside', icon: '⛪', html: `<p>${service ? 'Hymns, a short sermon about patience, and coffee after.' : 'Sunlight through the old windows. It\'s very still.'}</p>`,
        actions: [{ label: service ? 'Sit in on the service' : 'Sit quietly for a while', note: service ? 'An hour · rest, friendship with those there' : 'Half an hour · rest', fn: () => { E.passTime(service ? 1 : 0.5); if (E.SV && S.body) S.body.fatigue = Math.max(0, (S.body.fatigue || 0) - 30); if (service) for (const n of this.folk) if (n.place === 'church') this.friend(n.F.id, 4); E.toast(service ? 'You leave feeling rested. A few people shake your hand.' : 'You feel a little more settled.'); } }] };
    }
    E.dlg.open(spec);
  }
  hoursText(id) { const F = FOLK.find(f => f.shop === id); if (!F) return ''; return 'Hours: ' + F.sched.filter(s => s[2] === id).map(([a, b]) => `${a % 24}:00–${b % 24}:00`).join(', '); }
  // ---------------------------------------------------------------- the notice board
  board() {
    const E = this.E, S = E.S(), T = this.T, d = this.now().doy, m = E.money;
    const rows = EVENTS.map(ev => {
      const st = d >= ev.at[0] && d <= ev.at[1] ? '<b style="color:#7bd389">ON NOW</b>' : ((ev.at[0] - d + 48) % 48) === 1 ? 'tomorrow' : `in ${((ev.at[0] - d + 48) % 48)} days`;
      const c = cal(S.day + ((ev.at[0] - d + 48) % 48));
      const mine = T.ev[ev.id] && T.ev[ev.id].year === this.year() ? T.ev[ev.id].best : null;
      return `<tr><td><b>${E.esc(ev.name)}</b><br><small style="color:#9fb09e">${E.esc(ev.desc)}</small></td><td>${c.mon} ${c.dom}</td><td>${st}${mine != null ? `<br><small>you: ${this.fmt(ev, mine)}</small>` : ''}</td></tr>`;
    }).join('');
    const res = T.results.slice(-5).reverse().map(r => `<tr class="${r.place <= 3 ? 'you' : ''}"><td>${E.esc(r.name)}</td><td>${r.place ? ordinal(r.place) : '—'}</td><td>${r.prize ? m(r.prize) : ''}</td></tr>`).join('');
    E.dlg.open({ title: 'Town notice board', sub: 'Juniper Flats · events this year', icon: '📌', html: `<table><tr><th>Event</th><th>Date</th><th>Status</th></tr>${rows}</table>${res ? `<p style="margin-top:14px"><b>Your results</b></p><table>${res}</table>` : ''}
      <p style="margin-top:12px;color:#b9c8b8;font-size:13px">Entry is free and automatic: whatever you do during an event counts. Results and prize money arrive on your phone the day after.</p>`, actions: [{ label: 'Close', fn: () => {} }] });
  }
  year() { return cal(this.E.S().day).year; }
  fmt(ev, v) { return ev.unit === 's' ? v.toFixed(2) + ' s' : ev.unit === 'kg' ? v.toFixed(2) + ' kg' : ev.unit === 'pts' ? Math.round(v) + ' pts' : ''; }
  // something you did that might count toward an event
  record(id, v) {
    const ev = EVENTS.find(e => e.id === id); if (!ev || !this.eventOn(id)) return false;
    const T = this.T, y = this.year(), cur = T.ev[id] && T.ev[id].year === y ? T.ev[id] : (T.ev[id] = { year: y, best: null });
    const better = cur.best == null || (ev.low ? v < cur.best : v > cur.best);
    if (better) { cur.best = v; this.E.toast(`New best for the ${ev.name}: ${this.fmt(ev, v)}`); }
    return better;
  }
  onFish(kg) { this.record('derby', kg); }
  onTrophy(t) { this.record('buck', t.kind === 'elk' ? t.score * 0.5 : t.score); }
  calendarTick() {
    const E = this.E, S = E.S(), T = this.T, d = this.now().doy, y = this.year();
    for (const ev of EVENTS) {
      const key = ev.id + y, until = (ev.at[0] - d + 48) % 48;
      if (until === 2 && !T.announced[key + 'a']) { T.announced[key + 'a'] = 1; E.PHN.msg('Juniper Flats', `${ev.name} starts in 2 days. ${ev.desc}`); }
      if (until === 0 && !T.announced[key + 's']) { T.announced[key + 's'] = 1; E.PHN.msg('Juniper Flats', `${ev.name} is on! ${ev.desc}`); E.toast(`${ev.name} has started.`); }
      // results the day after it ends
      if (d === (ev.at[1] + 1) % 48 && !T.announced[key + 'r'] && ev.prize) {
        T.announced[key + 'r'] = 1;
        const mine = T.ev[ev.id] && T.ev[ev.id].year === y ? T.ev[ev.id].best : null;
        const field = RIVALS.map((n, i) => ({ n, v: this.rival(ev, i, y) }));
        if (mine != null) field.push({ n: 'You', v: mine, you: true });
        field.sort((a, b) => ev.low ? a.v - b.v : b.v - a.v);
        const place = field.findIndex(f => f.you) + 1, prize = place && place <= 3 ? ev.prize[place - 1] : 0;
        const top = field.slice(0, 3).map((f, i) => `${i + 1}. ${f.n} ${this.fmt(ev, f.v)}`).join(' · ');
        T.results.push({ name: ev.name, place: mine != null ? place : 0, prize, day: S.day });
        if (prize) { S.cash += prize; E.CAR.addRep([40, 20, 10][place - 1]); E.card(`${ordinal(place)} place!`, `${ev.name} · ${E.money(prize)}`, 'star'); E.PHN.feedPost('Juniper Flats', `🏆 ${ev.name} results: ${top}. Congrats to ${place === 1 ? 'our new champion' : 'everyone'}!`); }
        E.PHN.msg('Juniper Flats', mine != null ? `${ev.name} results: you placed ${ordinal(place)} of ${field.length}${prize ? ` and won ${E.money(prize)}` : ''}. ${top}` : `${ev.name} results: ${top}. Enter next year!`);
      }
    }
  }
  rival(ev, i, y) { const r = hash(i + 1, y * 7 + ev.id.length); return ev.id === 'crawl' ? 95 + r * 90 : ev.id === 'derby' ? 1.6 + r * 3.4 : ev.id === 'rodeo' ? 15.2 + r * 4.5 : 150 + r * 42; }
  // ---------------------------------------------------------------- timed runs
  startRace(kind) {
    const E = this.E;
    this.race = { kind, t: -3, i: 0, pen: 0, rounds: [0, 0, 0], ang: [null, null, null], done: [false, false, false], knocked: [false, false, false] };
    this.hud(true); E.sfx.jingle([440]);
    if (kind === 'crawl') E.toast('Rock crawl: drive through every gate in order. Clock starts in 3…');
    else E.toast('Barrel run: round the first barrel to your right, the second to your left, then the far one, and race home. Clock starts in 3…');
  }
  raceTick(dt) {
    const E = this.E, S = E.S(), R = this.race, prevT = R.t; R.t += dt;
    if (prevT < 0 && R.t >= 0) E.sfx.jingle([880]); else if (Math.floor(prevT) !== Math.floor(R.t) && R.t < 0) E.sfx.jingle([440]);
    if (R.t < 0) { this.hud(true, `${Math.ceil(-R.t)}`, 'Get ready'); return; }
    if (R.kind === 'crawl') {
      if (!S.inTruck) { R.pen += dt * 2; }
      const v = E.rigPos(), g = this.gates[R.i];
      if (g && Math.hypot(v.x - g.x, v.z - g.z) < 4.6) { R.i++; E.sfx.click(); if (R.i >= this.gates.length) return this.finish(); }
      if (R.t > 300) return this.endRace(false, 'Out of time.');
      this.hud(true, (R.t + R.pen).toFixed(1) + ' s', `Gate ${R.i + 1} of ${this.gates.length}${R.pen ? ` · +${R.pen.toFixed(0)} s penalty` : ''}`);
    } else {
      if (!E.riding()) return this.endRace(false, 'You left the saddle.');
      const P = S.p, Ar = this.ARENA;
      this.barrels.forEach((b, k) => {
        const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
        if (d < 0.95 && !R.knocked[k]) { R.knocked[k] = true; R.pen += 5; b.g.rotation.z = 1.4; b.g.position.y -= 0.2; E.toast('Knocked the barrel! +5 s'); }
        if (d < 7.5 && !R.done[k] && R.done.slice(0, k).every(Boolean)) { if (R.ang[k] != null) R.rounds[k] += Math.atan2(Math.sin(a - R.ang[k]), Math.cos(a - R.ang[k])); R.ang[k] = a; if (Math.abs(R.rounds[k]) > 5.4) { R.done[k] = true; E.sfx.click(); } }
        else if (d >= 7.5) R.ang[k] = null;
      });
      const left = R.done.filter(x => !x).length;
      if (!left && P.x < Ar.x - 22) return this.finish();
      if (R.t > 60) return this.endRace(false, 'Out of time.');
      this.hud(true, (R.t + R.pen).toFixed(2) + ' s', left ? `Barrel ${3 - left + 1} of 3${R.pen ? ` · +${R.pen} s` : ''}` : 'Ride for home!');
    }
  }
  finish() {
    const E = this.E, R = this.race, t = R.t + R.pen, ev = EVENTS.find(e => e.id === R.kind);
    const counted = this.record(R.kind, t);
    const T = this.T; T.pb = T.pb || {}; const pb = T.pb[R.kind] == null || t < T.pb[R.kind]; if (pb) T.pb[R.kind] = t;
    E.card(`${t.toFixed(2)} s`, `${ev.name}${this.eventOn(R.kind) ? (counted ? ' · your best this year' : ' · counted') : ' · practice'}${pb ? ' · personal best' : ''}`, 'star');
    E.sfx.jingle([523, 659, 784, 1046]); E.CAR.xp(R.kind === 'crawl' ? 'mech' : 'field', 25);
    this.endRace(true);
  }
  endRace(ok, why) {
    if (!ok && why) this.E.toast(why);
    if (this.race && this.race.kind === 'rodeo') for (const b of this.barrels) { b.g.rotation.z = 0; b.g.position.y = this.E.groundAt(b.x, b.z); }
    this.race = null; this.hud(false);
  }
  hud(on, big = '', small = '') {
    let el = document.getElementById('racehud');
    if (!el) { el = document.createElement('div'); el.id = 'racehud'; el.className = 'glass'; document.body.appendChild(el); }
    el.hidden = !on; if (on) el.innerHTML = `${this.E.esc(big)}<small>${this.E.esc(small)}</small>`;
  }
  // ---------------------------------------------------------------- fireworks
  shell() {
    const Ar = this.ARENA, y0 = this.E.groundAt(Ar.x, Ar.z), x = Ar.x + rand(-14, 14), z = Ar.z - 22 + rand(-8, 8), y = y0 + rand(22, 34);
    const cols = [[1, 0.25, 0.2], [0.3, 0.5, 1], [1, 0.95, 0.85], [1, 0.75, 0.2], [0.4, 1, 0.5], [1, 0.4, 0.9]], c = pick(cols), c2 = Math.random() < 0.4 ? pick(cols) : c, n = 90 + (Math.random() * 60 | 0), sp = rand(9, 15), ring = Math.random() < 0.3;
    // the rising trail
    for (let k = 0; k < 14; k++) this.fwP.push({ x, y: y0 + 2 + (y - y0 - 2) * k / 14, z, vx: 0, vy: 0, vz: 0, l: -k * 0.05, L: 0.5, c: [1, 0.7, 0.4] });
    for (let k = 0; k < n; k++) {
      let vx, vy, vz; if (ring) { const a = k / n * Math.PI * 2; vx = Math.cos(a); vy = Math.sin(a) * 0.3; vz = Math.sin(a); } else { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - u * u); vx = r * Math.cos(a); vy = u; vz = r * Math.sin(a); }
      this.fwP.push({ x, y, z, vx: vx * sp, vy: vy * sp, vz: vz * sp, l: -0.7, L: rand(1.4, 2.4), c: k % 2 ? c : c2 });
    }
    if (this.fwP.length > 1400) this.fwP.splice(0, this.fwP.length - 1400);
    this.flash = { x, y, z, c, t: -0.7 };
    const P = this.E.S().p, dist = Math.hypot(P.x - x, P.z - z);
    setTimeout(() => this.E.boom && this.E.boom(clamp(1 - dist / 700, 0.1, 1)), 700 + dist * 2.9);
  }
  fireworks(dt) {
    if (!this.fwPts) return;
    let n = 0;
    for (let i = this.fwP.length - 1; i >= 0; i--) { const p = this.fwP[i]; p.l += dt; if (p.l > p.L) { this.fwP.splice(i, 1); continue; } if (p.l < 0) continue; p.vy -= 3.2 * dt; p.vx *= 1 - dt * 0.9; p.vy *= 1 - dt * 0.9; p.vz *= 1 - dt * 0.9; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    for (const p of this.fwP) { if (p.l < 0 || n >= 1400) continue; const k = 1 - p.l / p.L, f = Math.random() < 0.15 ? 0.4 : 1; this.fwPos.set([p.x, p.y, p.z], n * 3); this.fwCol.set([p.c[0] * k * f, p.c[1] * k * f, p.c[2] * k * f], n * 3); n++; }
    const F = this.flash; if (F) { F.t += dt; const k = F.t < 0 ? 0 : Math.max(0, 1 - F.t / 1.2); this.fwL.position.set(F.x, F.y - 6, F.z); this.fwL.color.setRGB(F.c[0], F.c[1], F.c[2]); this.fwL.intensity = k * k * 220; if (k <= 0 && F.t > 0) this.flash = null; } else this.fwL.intensity = 0;
    this.fwL.visible = this.fwL.intensity > 0;
    this.fwGeo.setDrawRange(0, n); this.fwGeo.attributes.position.needsUpdate = true; this.fwGeo.attributes.color.needsUpdate = true;
  }
}
function spark() { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); }
function ordinal(n) { return n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th'); }
