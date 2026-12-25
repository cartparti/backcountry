// river.js: rivers you can run. Canoe, raft or drift boat from Mercer's; the current follows the channel,
// riffles and rapids speed it up and throw whitewater and boulders at you, eddies behind the banks spin you
// back upstream. Lean wrong in a rapid and you swim: a life jacket keeps you up, a dry bag keeps your gear.
// Fish from the boat, camp on sandbars, run named stretches from put-in to take-out for pay and skill.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };

export const BOATS = {
  canoe: { name: 'Prospector canoe', price: 650, L: 4.9, W: 0.9, speed: 3.6, turn: 1.9, tip: 1.0, seat: 0.28, crew: 'Paddle from the stern. Quick and light; tippy in big water.' },
  raft: { name: 'Self-bailing raft', price: 1200, L: 4.3, W: 2.0, speed: 2.4, turn: 1.5, tip: 0.38, seat: 0.55, crew: 'Rubber tubes shrug off rocks. Slow, forgiving, built for whitewater.' },
  drift: { name: 'McKenzie drift boat', price: 2400, L: 4.9, W: 1.9, speed: 2.8, turn: 1.3, tip: 0.55, seat: 0.62, crew: 'Row facing downstream, anchor up on the best runs. The fishing boat.' },
};
const RIVERS = ['basin', 'redcanyon', 'wasatch'];
const RUN_NAMES = { basin: ['Split Mountain run', 'Swallow Canyon float'], redcanyon: ['Daily stretch', 'Westwater run'], wasatch: ['Bear River riffles', 'Provo flats'] };

export class River {
  constructor(E) {
    this.E = E;
    this.boat = null; this.on = false; this.rocks = new Map(); this.runs = {};
    const rock = new THREE.MeshLambertMaterial({ color: 0x6a645c });
    this.rockM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), rock, 160); this.rockM.count = 0; this.rockM.frustumCulled = false; this.rockM.castShadow = true; E.scene.add(this.rockM);
    this.foamM = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf4fbff, transparent: true, opacity: 0.38, depthWrite: false }), 400); this.foamM.count = 0; this.foamM.frustumCulled = false; E.scene.add(this.foamM);
    this.d = new THREE.Object3D(); this.scanT = 0; this.foam = [];
    this.anchor = false; this.paddle = 0;
  }  get R() { const S = this.E.S(); if (!S.river || !S.river.boats) S.river = Object.assign({ boats: {}, pfd: false, dry: false, runs: {}, flips: 0 }, S.river || {}); return S.river; }

  // ---------------------------------------------------------------- the water
  inRiver(x, z) { const E = this.E; return RIVERS.includes(E.regionAt(x, z).id) && Math.abs(E.rvF(x, z)) < 0.035 && E.waterAt(x, z) - E.groundAt(x, z) > 0.4; }
  // which way and how fast the river runs here: along the channel's contour; rapids where the noise says so
  current(x, z) {
    const E = this.E, f = E.rvF(x, z), e = 1.2, gx = (E.rvF(x + e, z) - E.rvF(x - e, z)) / (2 * e), gz = (E.rvF(x, z + e) - E.rvF(x, z - e)) / (2 * e), g = Math.hypot(gx, gz) || 1e-6;
    let tx = -gz / g, tz = gx / g; const R = E.regionAt(x, z); if (R.flow === undefined) R.flow = 1; tx *= R.flow; tz *= R.flow;
    const rap = this.rapidK(x, z), edge = clamp(Math.abs(f) / 0.035, 0, 1);
    let sp = lerp(1.3, 4.6, rap) * (1 - edge * edge * 0.7);
    // eddies: in the slack water along the edge below a bend the water circles back upstream
    if (edge > 0.78 && E.fbm(x * 0.02, z * 0.02, 2, 33) > 0.15) sp = -0.6;
    // the current also pushes you toward the middle of the channel a little
    const toMid = -Math.sign(f) * 0.25 * edge;
    return { x: tx * sp + gx / g * toMid, z: tz * sp + gz / g * toMid, sp, rap, tx, tz };
  }
  rapidK(x, z) { const n = this.E.fbm(x * 0.006 + 13, z * 0.006 - 8, 2, 404); return clamp((n - 0.18) / 0.22, 0, 1); }
  // boulders and whitewater near you, regenerated as you float
  scan() {
    const E = this.E, S = E.S(), P = this.on ? this.boat : S.p, C = 6, r = 60, d = this.d;
    if (!RIVERS.includes(E.regionAt(P.x, P.z).id)) { this.rockM.count = 0; this.foamM.count = 0; this.rocks.clear(); return; }
    let n = 0; const live = [];
    for (let i = Math.floor((P.x - r) / C); i <= Math.floor((P.x + r) / C); i++) for (let j = Math.floor((P.z - r) / C); j <= Math.floor((P.z + r) / C); j++) {
      const h = hash(i, j); const x = (i + 0.2 + h * 0.6) * C, z = (j + 0.2 + hash(j, i) * 0.6) * C;
      if (!this.inRiver(x, z)) continue;
      const rap = this.rapidK(x, z); if (h > 0.12 + rap * 0.5) continue;
      const s = 0.6 + hash(i + 7, j) * (0.6 + rap * 1.1); live.push({ x, z, r: s });
      if (n < 160) { d.position.set(x, E.waterAt(x, z) - s * 0.45, z); d.rotation.set(h * 6, h * 9, 0); d.scale.set(s, s * 0.75, s * 1.1); d.updateMatrix(); this.rockM.setMatrixAt(n++, d.matrix); }
    }
    this.rockM.count = n; this.rockM.instanceMatrix.needsUpdate = true; this.rockList = live;
  }
  foamTick(dt) {
    const E = this.E, S = E.S(), P = this.on ? this.boat : S.p, d = this.d;
    if (!RIVERS.includes(E.regionAt(P.x, P.z).id)) return;
    for (let k = 0; k < 6; k++) { const x = P.x + rand(-45, 45), z = P.z + rand(-45, 45); if (!this.inRiver(x, z)) continue; const rap = this.rapidK(x, z); if (Math.random() < rap * 0.9 + 0.03) { const c = this.current(x, z); this.foam.push({ x, z, vx: c.x, vz: c.z, l: 0, L: rand(2, 4), s: rand(0.4, 1.4) * (0.5 + rap) }); } }
    if (this.rockList) for (const r of this.rockList) if (Math.random() < dt * 2 && Math.hypot(r.x - P.x, r.z - P.z) < 45) { const c = r.c || (r.c = this.current(r.x, r.z)); this.foam.push({ x: r.x + c.tx * r.r, z: r.z + c.tz * r.r, vx: c.x, vz: c.z, l: 0, L: rand(1.5, 3), s: r.r * 0.55 }); }
    if (this.foam.length > 400) this.foam.splice(0, this.foam.length - 400);
    let n = 0;
    for (let i = this.foam.length - 1; i >= 0; i--) { const f = this.foam[i]; f.l += dt; if (f.l > f.L) { this.foam.splice(i, 1); continue; } f.x += f.vx * dt; f.z += f.vz * dt; }
    for (const f of this.foam) { const k = f.l / f.L, s = f.s * (0.6 + k * 0.8) * (1 - k * k); d.position.set(f.x, E.waterAt(f.x, f.z) + 0.03, f.z); d.rotation.set(0, 0, 0); d.scale.set(s, 1, s * 1.6); d.updateMatrix(); this.foamM.setMatrixAt(n++, d.matrix); }
    this.foamM.count = n; this.foamM.instanceMatrix.needsUpdate = true;
  }
  // ---------------------------------------------------------------- the boats
  mesh(type) {
    const B = BOATS[type], g = new THREE.Group();
    const lam = c => new THREE.MeshLambertMaterial({ color: c });
    if (type === 'canoe' || type === 'drift') {
      // a hull from a lens-shaped outline, sides flared, gunwales on top
      const L = B.L, W = B.W, H = type === 'drift' ? 0.75 : 0.42, col = type === 'drift' ? 0x3a6a8a : 0x2a7a4a, inside = type === 'drift' ? 0xe8e0d0 : 0xb8a888;
      const rings = 14, seg = 10, pos = [], idx = [];
      for (let i = 0; i <= rings; i++) {
        const u = i / rings, z = (u - 0.5) * L, w = Math.pow(Math.sin(u * Math.PI), type === 'drift' ? 0.6 : 0.8) * W / 2, rock = Math.pow(Math.abs(u - 0.5) * 2, 3) * (type === 'drift' ? 0.35 : 0.22);
        for (let j = 0; j <= seg; j++) { const a = Math.PI * (j / seg), x = Math.cos(a) * w * (type === 'drift' ? 1.12 - 0.12 * Math.sin(a) : 1), y = -Math.sin(a) * H + rock + H; pos.push(x, Math.max(rock, y), z); }
      }
      for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
      const hull = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: col, side: THREE.FrontSide })); const lining = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: inside, side: THREE.BackSide }));
      hull.castShadow = true; g.add(hull, lining);
      const wood = lam(0x8a6a44);
      for (const s of [-1, 1]) { const gw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, L * 0.9), wood); gw.position.set(s * W / 2 * 0.96, H + 0.02, 0); g.add(gw); }
      for (const z of type === 'drift' ? [-1.4, 0, 1.3] : [-1.5, 0.2, 1.5]) { const th = new THREE.Mesh(new THREE.BoxGeometry(W * 0.86, 0.05, 0.3), wood); th.position.set(0, H * 0.62, z); g.add(th); }
      if (type === 'drift') { for (const s of [-1, 1]) { const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 6), wood); oar.rotation.z = Math.PI / 2 - s * 0.25; oar.position.set(s * 1.5, H + 0.12, 0); g.add(oar); const bl = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.16), wood); bl.position.set(s * 2.75, H - 0.25, 0); g.add(bl); g.userData['oar' + s] = oar; } }
    } else {
      // the raft: a ring of fat tubes, cross-thwarts and a frame
      const tube = lam(0xd84a2a), L = B.L, W = B.W, r = 0.27;
      const curve = new THREE.CatmullRomCurve3([[0, -L / 2], [W / 2 - r, -L / 2 + 0.6], [W / 2 - r, L / 2 - 0.6], [0, L / 2], [-W / 2 + r, L / 2 - 0.6], [-W / 2 + r, -L / 2 + 0.6]].map(([x, z]) => new THREE.Vector3(x, r + 0.05 + (Math.abs(z) > L / 2 - 0.4 ? 0.18 : 0), z)), true, 'catmullrom', 0.6);
      const t = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, r, 10, true), tube); t.castShadow = true; g.add(t);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(W - r * 2, 0.08, L - 0.9), lam(0x2a2a2a)); floor.position.y = 0.12; g.add(floor);
      for (const z of [-0.8, 0.8]) { const th = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r * 0.8, W - r * 2, 10), tube); th.rotation.z = Math.PI / 2; th.position.set(0, r + 0.05, z); g.add(th); }
      const frame = lam(0x9a9a9a); const bar = new THREE.Mesh(new THREE.BoxGeometry(W * 0.9, 0.04, 0.04), frame); bar.position.set(0, 0.62, 0); g.add(bar);
    }
    g.userData.type = type; return g;
  }
  launch(type, x, z, h) {
    const E = this.E, S = E.S(), B = BOATS[type];
    const m = this.mesh(type); E.scene.add(m);
    this.boat = { type, B, m, x, z, h: h ?? S.p.face, vx: 0, vz: 0, w: 0, roll: 0, rollV: 0, pitch: 0, flipped: false, scrape: 0 };
    this.on = true; this.anchor = false; E.sfx.splash(); E.splash(x, E.waterAt(x, z), z, 8, 1);
    E.toast(`${B.name} in the water. Stick to paddle and steer; the river does the rest. ${type === 'drift' ? 'Interact to drop anchor and fish.' : ''}`);
    if (!this.R.pfd) E.toast('No life jacket! Mercer sells them for $60. A swim in a rapid without one is serious.');
    this.runStart();
  }
  // ---------------------------------------------------------------- tick
  update(dt) {
    const E = this.E, S = E.S();
    this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.5; this.scan(); }
    this.foamTick(dt);
    if (this.boat && !this.on) this.drift(dt); // empty boat floating off after a flip
  }
  drift(dt) {
    const E = this.E, b = this.boat, c = this.current(b.x, b.z);
    b.vx = lerp(b.vx, c.x, Math.min(1, dt * 0.8)); b.vz = lerp(b.vz, c.z, Math.min(1, dt * 0.8));
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt; if (E.waterAt(nx, nz) - E.groundAt(nx, nz) > 0.3) { b.x = nx; b.z = nz; } else { b.vx *= -0.3; b.vz *= -0.3; }
    b.h += b.w * dt; b.w *= 1 - dt * 0.5;
    this.place(b, dt);
    if (Math.hypot(b.x - E.S().p.x, b.z - E.S().p.z) > 500) { E.scene.remove(b.m); this.boat = null; E.toast('Your boat has floated out of sight downstream. Mercer can sell you another.'); }
  }
  place(b, dt) {
    const E = this.E, wl = E.waterAt(b.x, b.z), t = performance.now() / 1000, rap = this.rapidK(b.x, b.z);
    const bob = Math.sin(t * 2.1 + b.x) * 0.03 + Math.sin(t * 5.3) * 0.04 * rap;
    b.m.position.set(b.x, wl - (b.flipped ? -0.05 : b.B.seat * 0.4) + bob, b.z);
    b.m.rotation.set(b.pitch + Math.sin(t * 3.1) * 0.04 * rap, b.h, b.flipped ? Math.PI : b.roll, 'YXZ');
  }
  // the player's frame while afloat (called from updatePlayer); true = we drove the player
  tick(dt) {
    if (!this.on || !this.boat) return false;
    const E = this.E, S = E.S(), I = E.I(), b = this.boat, B = b.B;
    const c = this.current(b.x, b.z), fishing = E.fishing();
    // paddle: forward/back on the stick, turn with sideways
    let my = fishing ? 0 : I.my, mx = fishing ? 0 : I.mx;
    if (E.iso()) { // in the overhead view, push the stick the way you want to go
      const fy = S.camYaw, wx = -Math.sin(fy) * I.my + Math.cos(fy) * I.mx, wz = -Math.cos(fy) * I.my - Math.sin(fy) * I.mx, wl = Math.hypot(wx, wz);
      if (wl > 0.1 && !fishing) { const want = Math.atan2(wx, wz), dh = wrap(want - b.h); mx = clamp(dh * 1.6, -1, 1); my = clamp(Math.cos(dh), 0, 1) * Math.min(1, wl); } else { mx = 0; my = 0; }
    }
    const fx = Math.sin(b.h), fz = Math.cos(b.h);
    const thrust = my * B.speed * (I.sprint ? 1.25 : 1);
    // the boat moves through the water; the water moves under the boat
    const rvx = b.vx - c.x, rvz = b.vz - c.z, along = rvx * fx + rvz * fz, side = rvx * fz - rvz * fx;
    const dragA = 0.9, dragS = B.W > 1.5 ? 2.2 : 3.2;
    const ta = (thrust - along) * dragA, ts = -side * dragS;
    if (!this.anchor) { b.vx += (fx * ta + fz * ts) * dt; b.vz += (fz * ta - fx * ts) * dt; }
    else { b.vx = lerp(b.vx, 0, Math.min(1, dt * 3)); b.vz = lerp(b.vz, 0, Math.min(1, dt * 3)); }
    // the current also swings a boat that's broadside to it
    const crossK = c.tx * fz - c.tz * fx;
    b.w += (mx * B.turn * 2.2 - b.w * 2.4 + crossK * c.sp * 0.05) * dt;
    b.h = wrap(b.h + b.w * dt);
    // banks and shallows: you run aground; boulders: you hit them
    const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt, deep = E.waterAt(nx, nz) - E.groundAt(nx, nz);
    if (deep > 0.35) { b.x = nx; b.z = nz; } else { const sp = Math.hypot(b.vx, b.vz); if (sp > 1.4 && b.scrape <= 0) { E.sfx.thunk ? E.sfx.thunk() : E.sfx.click(); b.scrape = 0.8; } b.vx *= -0.25; b.vz *= -0.25; }
    b.scrape -= dt;
    if (this.rockList) for (const r of this.rockList) {
      const dx = b.x - r.x, dz = b.z - r.z, d = Math.hypot(dx, dz), R = r.r + B.W * 0.45;
      if (d < R) { const nx2 = dx / d, nz2 = dz / d, vn = b.vx * nx2 + b.vz * nz2; if (vn < 0) { b.vx -= nx2 * vn * 1.6; b.vz -= nz2 * vn * 1.6; const hit = -vn; b.w += (Math.random() - 0.5) * hit * 1.2; b.rollV += (Math.random() < 0.5 ? -1 : 1) * hit * 0.55 * B.tip; if (hit > 1.2 && b.scrape <= 0) { E.sfx.thunk ? E.sfx.thunk() : E.sfx.click(); E.shake && E.shake(0.15 * hit); E.splash(b.x, E.waterAt(b.x, b.z), b.z, 6, 0.8); b.scrape = 0.5; } } b.x = r.x + nx2 * R; b.z = r.z + nz2 * R; }
    }
    // rolling: waves in the rapids, broadside to fast water, and turning hard all lean you over
    const wave = (Math.sin(performance.now() / 260 + b.x * 0.3) + Math.sin(performance.now() / 410 + b.z * 0.2)) * c.rap * 0.45;
    b.rollV += (wave * B.tip + Math.abs(crossK) * c.sp * 0.08 * B.tip * Math.sign(crossK) + b.w * Math.hypot(b.vx, b.vz) * 0.02 * B.tip) * dt;
    // brace: steer against the lean (or press back on the stick) to bring it back
    b.rollV += (-b.roll * (B.tip > 0.8 ? 3.2 : 5.5) - b.rollV * 2.0 + (mx ? -Math.sign(b.roll) * Math.abs(mx) * 0.6 * Math.min(1, Math.abs(b.roll) * 3) : 0)) * dt;
    b.roll += b.rollV * dt;
    b.pitch = lerp(b.pitch, -c.rap * 0.05 * Math.sin(performance.now() / 300), Math.min(1, dt * 4));
    if (Math.abs(b.roll) > 0.95) return this.flip(), false;
    if (c.rap > 0.4 && !this.rapMsg) { this.rapMsg = true; E.toast('Whitewater ahead! Keep the bow pointed downstream and brace into the waves.'); } if (c.rap < 0.1) this.rapMsg = false;
    if (c.rap > 0.3 && Math.random() < dt * 4 * c.rap) E.splash(b.x + rand(-1, 1), E.waterAt(b.x, b.z), b.z + rand(-1, 1), 3, 0.6);
    E.sfx.river && E.sfx.river(c.rap);
    this.place(b, dt);
    // the paddler
    const seatZ = b.type === 'canoe' ? -1.55 : b.type === 'raft' ? 0 : 0, s = Math.sin(b.h), co = Math.cos(b.h);
    const sx = b.x + s * seatZ, sz = b.z + co * seatZ, wl = E.waterAt(b.x, b.z);
    S.p.x = sx; S.p.z = sz; S.p.y = b.m.position.y + B.seat + 0.05 - 0.95 + 0.45; S.p.face = b.type === 'drift' ? b.h : b.h; S.p.vx = b.vx; S.p.vz = b.vz;
    E.player.position.set(S.p.x, S.p.y, S.p.z); E.player.rotation.set(0, b.h, b.roll, 'YXZ');
    this.paddle = lerp(this.paddle, my || mx ? 1 : 0, Math.min(1, dt * 4));
    E.anim(dt, { moving: false, seat: 'boat', paddle: this.paddle, side: mx >= 0 ? 1 : -1, tool: fishing ? 2 : 0, fishing, exert: 0 });
    E.hideTools(fishing ? 2 : -1);
    if (b.type === 'drift') { const t = performance.now() / 1000 * 3.4 * this.paddle; for (const s2 of [-1, 1]) { const o = b.m.userData['oar' + s2]; if (o) o.rotation.y = Math.sin(t) * 0.5 * this.paddle; } }
    S.soaked = Math.min(1, (S.soaked || 0) + dt * c.rap * 0.03);
    this.runTick(dt);
    void wl; return true;
  }
  flip() {
    const E = this.E, S = E.S(), b = this.boat, R = this.R;
    b.flipped = true; this.on = false; b.roll = 0; b.rollV = 0; R.flips++; S.log.flips = (S.log.flips || 0) + 1;
    E.sfx.splash(); E.splash(b.x, E.waterAt(b.x, b.z), b.z, 20, 1.6); E.shake && E.shake(0.5);
    S.p.x = b.x + Math.cos(b.h) * 1.5; S.p.z = b.z - Math.sin(b.h) * 1.5; S.p.y = E.waterAt(S.p.x, S.p.z) - 0.6; S.soaked = 1; S.warmth = Math.max(0, (S.warmth ?? 80) - 20);
    let lost = '';
    if (!R.dry) { const fish = (S.inv.fish || []).length, ven = S.inv.venison || 0; S.inv.fish = []; S.inv.venison = Math.floor(ven / 2); if (fish || ven) lost = ` Without a dry bag you lose ${fish ? fish + ' fish' : ''}${fish && ven ? ' and ' : ''}${ven ? Math.ceil(ven / 2) + ' venison' : ''}.`; }
    if (!R.pfd) { E.SV && E.SV.damage(22, 'The river held you under.'); E.toast('You go under, and the cold punches the air out of you. No life jacket: swim for the bank!' + lost); }
    else E.toast('Over you go! Your life jacket pops you up. Swim to the boat and right it.' + lost);
    if (this.run) { this.run.flips++; }
  }
  rightBoat() {
    const E = this.E, b = this.boat; b.flipped = false; E.sfx.splash(); E.CAR.xp('survival', 10);
    this.on = true; b.vx *= 0.3; b.vz *= 0.3; E.toast('You heave the boat upright and haul yourself back in, dripping.');
  }
  leave() {
    const E = this.E, S = E.S(), b = this.boat;
    // step out onto the nearest bank
    let best = null; for (let a = 0; a < 6.283; a += 0.3) for (let d = 1.5; d < 9; d += 0.5) { const x = b.x + Math.sin(a) * d, z = b.z + Math.cos(a) * d; if (E.waterAt(x, z) - E.groundAt(x, z) < 0.15) { if (!best || d < best.d) best = { x, z, d }; break; } }
    if (!best) { E.toast('Get closer to the bank to climb out.'); return; }
    this.on = false; S.p.x = best.x; S.p.z = best.z; S.p.y = E.groundAt(best.x, best.z);
    // the boat is pulled up on the bank
    b.vx = b.vz = 0; b.beached = true; E.player.rotation.set(0, S.p.face, 0);
    E.toast('You pull the boat up on the bank.');
  }
  pack() { const E = this.E; E.scene.remove(this.boat.m); this.boat = null; E.toast('You load the boat back on your rig.'); }
  // ---------------------------------------------------------------- runs: put-in to take-out
  runStart() {
    const E = this.E, S = E.S(), rid = E.regionAt(S.p.x, S.p.z).id, b = this.boat;
    const c = this.current(b.x, b.z); if (!c.tx && !c.tz) return;
    // the take-out is a long way downstream: trace the current
    let x = b.x, z = b.z, len = 0, rapids = 0, bars = [];
    for (let k = 0; k < 900 && len < 2200; k++) { const q = this.current(x, z); const sx = q.tx * 4, sz = q.tz * 4; if (!this.inRiver(x + sx, z + sz)) { // the channel bends: feel for it
        let ok = false; for (const a of [0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const ca = Math.cos(a), sa = Math.sin(a), tx = sx * ca - sz * sa, tz = sx * sa + sz * ca; if (this.inRiver(x + tx, z + tz)) { x += tx; z += tz; ok = true; break; } } if (!ok) break; } else { x += sx; z += sz; }
      len += 4; if (q.rap > 0.5) rapids++;
      if (k % 60 === 30) bars.push({ x, z }); }
    if (len < 500) return;
    const name = RUN_NAMES[rid][Math.abs(Math.round(b.x / 900)) % 2];
    this.run = { name, region: rid, x0: b.x, z0: b.z, x1: x, z1: z, len, rapids, t: 0, flips: 0, day: S.day, bars: bars.slice(0, 4).map(p => this.bar(p)), camped: 0 };
    E.toast(`${name}: ${(len / 1000).toFixed(1)} km to the take-out, ${rapids > 40 ? 'big rapids' : rapids > 10 ? 'a few rapids' : 'mostly flat water'}. Sandbars marked for camping.`);
  }
  bar(p) { // the nearest dry, flat ground to a point on the river: a sandbar to camp on
    const E = this.E; for (let r = 4; r < 40; r += 2) for (let a = 0; a < 6.283; a += 0.5) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, g = E.groundAt(x, z); if (g > E.waterAt(x, z) + 0.2 && g < E.waterAt(x, z) + 2.5) return { x, z }; } return p;
  }
  runTick(dt) {
    const R = this.run; if (!R) return; const E = this.E, S = E.S(), b = this.boat; R.t += dt;
    if (Math.hypot(b.x - R.x1, b.z - R.z1) < 30) {
      const pay = Math.round(R.len / 1000 * 140 + R.rapids * 4 + (R.flips ? 0 : 150) + R.camped * 60);
      S.cash += pay; E.CAR.xp('survival', 40 + R.rapids); E.CAR.addRep(R.flips ? 3 : 8); this.R.runs[R.name] = (this.R.runs[R.name] || 0) + 1;
      E.card('Take-out!', `${R.name} · ${(R.len / 1000).toFixed(1)} km · ${R.flips ? R.flips + ' swim' + (R.flips > 1 ? 's' : '') : 'clean run'} · +${E.money(pay)} (guided trip fee)`, 'star');
      E.PHN.feedPost('You', `Ran the ${R.name}${R.flips ? '. Swam once, worth it' : ', clean'}. ${R.camped ? 'Slept on a sandbar under a billion stars.' : ''}`);
      this.run = null;
    }
  }
  campBar() {
    const E = this.E, S = E.S(); this.run.camped++;
    E.toast('You pull up on the sandbar, set a tent on the warm sand and fall asleep to the river.');
    E.sleep && E.sleep();
  }
  shuttle() { const E = this.E; this.pack(); E.toRig(); E.toast('A shuttle driver drops you back at your rig. $40.'); E.S().cash = Math.max(0, E.S().cash - 40); }
  // ---------------------------------------------------------------- prompts and markers
  interactions(out, d) {
    const E = this.E, S = E.S(), b = this.boat;
    if (this.on) {
      if (b.type === 'drift' || true) out.push({ d: 0.8, label: this.anchor ? 'Pull the anchor' : 'Drop anchor', fn: () => { this.anchor = !this.anchor; E.sfx.click(); E.toast(this.anchor ? 'Anchor down. Cast to the seams.' : 'Anchor up.'); } });
      out.push({ d: 0.9, label: 'Climb out onto the bank', fn: () => this.leave() });
      if (this.run) for (const p of this.run.bars) if (d(p.x, p.z) < 14) out.push({ d: 0.5, label: 'Camp on the sandbar for the night', fn: () => { this.leave(); this.campBar(); } });
      return;
    }
    if (S.inTruck) return;
    if (b && b.flipped && d(b.x, b.z) < 4) out.push({ d: 0.1, label: 'Right the boat and climb back in', fn: () => this.rightBoat() });
    if (b && b.beached && d(b.x, b.z) < 6) { out.push({ d: 0.3, label: `Get back in the ${BOATS[b.type].name.toLowerCase()}`, fn: () => { b.beached = false; this.on = true; } }); out.push({ d: 0.6, label: 'Load the boat on your rig', fn: () => this.pack() }); if (this.run && Math.hypot(b.x - this.run.x1, b.z - this.run.z1) < 200) out.push({ d: 0.5, label: 'Shuttle back to your rig ($40)', fn: () => this.shuttle() }); }
    if (!b) {
      const owned = Object.keys(BOATS).filter(t => this.R.boats[t]); if (!owned.length) return;
      const v = E.rigPos(), nearRig = Math.hypot(v.x - S.p.x, v.z - S.p.z) < 40;
      if (!nearRig) return;
      // a launch spot: open river water within a few metres
      const fwd = [Math.sin(S.p.face), Math.cos(S.p.face)];
      for (let k = 2; k < 9; k++) { const x = S.p.x + fwd[0] * k, z = S.p.z + fwd[1] * k; if (this.inRiver(x, z)) { for (const t of owned) out.push({ d: 0.35, label: `Launch your ${BOATS[t].name.toLowerCase()}`, fn: () => this.launch(t, x, z) }); break; } }
    }
  }
  markers() {
    const out = [], E = this.E, rid = E.regionAt(E.S().p.x, E.S().p.z).id;
    if (this.run && this.run.region === rid) { out.push({ x: this.run.x1, z: this.run.z1, c: '#5ac8ff', label: `Take-out: ${this.run.name}` }); for (const p of this.run.bars) out.push({ x: p.x, z: p.z, c: '#e8d8a8', label: 'Sandbar camp', small: true }); }
    if (this.boat && !this.on) out.push({ x: this.boat.x, z: this.boat.z, c: '#5ac8ff', label: 'Your boat', small: true });
    return out;
  }
  // what Mercer sells for the river
  store() {
    const R = this.R, out = [];
    for (const [t, B] of Object.entries(BOATS)) out.push({ label: B.name, price: B.price, note: R.boats[t] ? 'Owned · rides on your roof rack' : B.crew, off: !!R.boats[t], fn: () => { R.boats[t] = true; this.E.card(B.name, 'Ride it to a river, walk to the water and launch.', 'star'); } });
    out.push({ label: 'Type V life jacket (PFD)', price: 60, note: R.pfd ? 'Owned' : 'Keeps you afloat when you swim a rapid', off: R.pfd, fn: () => { R.pfd = true; } });
    out.push({ label: 'Roll-top dry bag', price: 40, note: R.dry ? 'Owned' : 'Your catch and gear stay with you in a flip', off: R.dry, fn: () => { R.dry = true; } });
    return out;
  }
}
