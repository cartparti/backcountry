// horses.js: horses, pack mules and the wilderness.
//  · Buy or rent a horse at the Flats Livery; whistle and it comes to you (it rides along in the trailer).
//  · Ride: walk, trot, canter, gallop (stamina). Horses drink when they wade, spook at bears and cougars,
//    and a horse that doesn't know you yet may throw you. Bond grows with every ride, brush and treat.
//  · A pack mule follows on a lead and carries meat quarters, so you can pack a whole elk out of country
//    no truck can reach.
//  · Wilderness areas: no motor vehicles past the boundary signs. The oldest bucks and herd bulls live in there.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const COATS = [
  { v: 0, name: 'Bay', blurb: 'Red-brown with black points. Steady, sure-footed.' },
  { v: 1, name: 'Sorrel', blurb: 'Copper all over. Quick and a little hot.' },
  { v: 2, name: 'Grey', blurb: 'Dappled silver. Calm around predators.', calm: 0.3 },
  { v: 3, name: 'Black', blurb: 'Coal black. Fast in the open.', fast: 1.08 },
  { v: 4, name: 'Buckskin', blurb: 'Gold with a black mane. Tough as boots.', tough: 1.3 },
];
const NAMES = ['Dusty', 'Juniper', 'Cisco', 'Sage', 'Ranger', 'Pepper', 'Bandit', 'Willow', 'Comanche', 'Bonnie', 'Tucker', 'Pistol', 'Maverick', 'Ginger', 'Smoky'];
const MULE_NAMES = ['Ol\' Jack', 'Biscuit', 'Hazel', 'Stubborn Pete', 'Molly'];
const GAITS = [['Walk', 1.8], ['Trot', 4.2], ['Canter', 7.5], ['Gallop', 13]];
const QUARTER_KG = 25;

export class Horses {
  constructor(E) {
    this.E = E;
    this.horse = null; this.mule = null; this.riding = false; this.stam = 1; this.zones = []; this.signs = []; this.spawnT = 20; this.spook = 0; this.buckT = 0; this.wildT = 0;
    this.rope = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xc8b070 })); this.rope.frustumCulled = false; this.rope.visible = false; E.scene.add(this.rope);
  }  get St() { const S = this.E.S(); if (!S.stable || !S.stable.horses) S.stable = Object.assign({ horses: [], mule: null, active: 0, rent: null }, S.stable || {}); S.inv.quarters = S.inv.quarters || 0; return S.stable; }

  get H() { const St = this.St; if (St.rent && St.rent.day === this.E.S().day) return St.rent; return St.horses[St.active] || null; }
  has() { return !!this.H; }
  // ---------------------------------------------------------------- wilderness areas
  buildZones() {
    const E = this.E, defs = [
      { region: 'wasatch', name: 'High Uintas Wilderness', a: 2.2, d: 0.55, r: 620 },
      { region: 'silver', name: 'Deep Creek Wilderness', a: 4.1, d: 0.5, r: 480 },
      { region: 'basin', name: 'Book Cliffs Wilderness', a: 5.5, d: 0.6, r: 520 },
      { region: 'redcanyon', name: 'Box-Death Hollow Wilderness', a: 0.9, d: 0.55, r: 460 },
      { region: 'home', name: 'Ashdown Gorge Wilderness', a: 3.4, d: 0.58, r: 380 },
    ];
    for (const z of defs) {
      const R = E.region(z.region); if (!R) continue;
      let best = null;
      for (let k = 0; k < 24; k++) { // the spot farthest from every outpost and road
        const a = z.a + (k - 12) * 0.06, d = z.d * R.r, x = R.x + Math.sin(a) * d, zz = R.z + Math.cos(a) * d;
        let m = 1e9; for (const A of E.areas()) if (A.region === z.region) m = Math.min(m, Math.hypot(A.x - x, A.z - zz));
        if (!best || m > best.m) best = { x, z: zz, m };
      }
      const Z = { ...z, x: best.x, z: best.z, r: Math.min(z.r, best.m - 90) };
      if (Z.r < 160) continue;
      this.zones.push(Z);
      // boundary signs every so often around the edge, and a trailhead hitching rail where a road comes closest
      const n = Math.round(Z.r * 6.283 / 140);
      for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Z.x + Math.sin(a) * Z.r, zz = Z.z + Math.cos(a) * Z.r; this.sign(x, zz, a + Math.PI, Z.name); }
    }
  }
  sign(x, z, rot, name) {
    const E = this.E, g = new THREE.Group(), y = E.groundAt(x, z), wood = new THREE.MeshLambertMaterial({ color: 0x5a3e28 });
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 160; const c = cv.getContext('2d');
    c.fillStyle = '#5a3e28'; c.fillRect(0, 0, 256, 160); c.fillStyle = '#e8d8a8'; c.textAlign = 'center';
    c.font = '700 22px Georgia, serif'; const words = name.toUpperCase().split(' '); c.fillText(words.slice(0, -1).join(' '), 128, 46); c.font = '800 30px Georgia, serif'; c.fillText(words.at(-1), 128, 84);
    c.font = '600 17px Georgia, serif'; c.fillText('NO MOTOR VEHICLES', 128, 120); c.fillText('OR MECHANIZED TRAVEL', 128, 142);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.82, 0.06), [wood, wood, wood, wood, new THREE.MeshLambertMaterial({ map: tx }), wood]); board.position.y = 1.5;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), wood); post.position.y = 0.95;
    g.add(board, post); g.position.set(x, y, z); g.rotation.y = rot; g.traverse(o => o.castShadow = true); E.scene.add(g); this.signs.push(g);
  }
  zoneAt(x, z, rid) { for (const Z of this.zones) if ((!rid || Z.region === rid) && Math.hypot(x - Z.x, z - Z.z) < Z.r) return Z; return null; }
  // ---------------------------------------------------------------- the animals themselves
  spawnHorse(x, z) {
    const E = this.E, H = this.H; if (!H) return;
    const a = E.FA.add(E.SP.horse, x, z, 'ride', H.coat); a.mount = true; a.h = a.hv = 0; a.state = 'idle'; a.tame = true; a.spd = 0;
    this.horse = a; this.target = null;
  }
  spawnMule(x, z) {
    const E = this.E; if (!this.St.mule) return;
    if (!this.muleSp) { const h = E.SP.horse; this.muleSp = Object.assign({}, h, { id: 'mule', name: 'Mule', m: Object.assign({}, h.m, { H: 1.38, L: 1.75, ear: 'long', c: ['#5a4232'], mane: '#3a2a20', tail: 'puff' }) }); }
    const a = E.FA.add(this.muleSp, x, z, 'ride', 0); a.mount = true; a.h = a.hv = 0; a.spd = 0; a.tame = true;
    // pack saddle and panniers
    const g = new THREE.Group(), can = new THREE.MeshLambertMaterial({ color: 0x8a7a50 }), lth = new THREE.MeshLambertMaterial({ color: 0x5a3a22 });
    const saw = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.18, 0.6), lth); saw.position.y = 1.42; g.add(saw);
    this.panniers = [];
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.5, 0.62), can); p.position.set(s * 0.38, 1.12, 0); g.add(p); this.panniers.push(p); }
    this.load = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.3, 0.7), new THREE.MeshLambertMaterial({ color: 0xe8dcc8 })); this.load.position.y = 1.62; g.add(this.load);
    a.mesh.add(g); this.mule = a;
  }
  despawn() { const FA = this.E.FA; if (this.horse) { FA.remove(this.horse); this.horse = null; } if (this.mule) { FA.remove(this.mule); this.mule = null; } this.rope.visible = false; this.riding = false; }
  // put the tack on: saddle, blanket, bags
  tack(a) {
    if (a.tacked) return; a.tacked = true;
    const g = new THREE.Group(), lth = new THREE.MeshLambertMaterial({ color: 0x6a3e22 }), blk = new THREE.MeshLambertMaterial({ color: 0xb03028 });
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.7), blk); blanket.position.set(0, 1.47, 0.05);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.5), lth); seat.position.set(0, 1.54, 0.05);
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.16, 8), lth); horn.position.set(0, 1.65, 0.3);
    const cantle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.05), lth); cantle.position.set(0, 1.62, -0.2);
    g.add(blanket, seat, horn, cantle);
    for (const s of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.55, 0.06), lth); st.position.set(s * 0.3, 1.25, 0.05); const sb = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.12), lth); sb.position.set(s * 0.26, 1.33, -0.42); g.add(st, sb); }
    a.mesh.add(g);
  }
  // ---------------------------------------------------------------- tick
  update(dt) {
    const E = this.E, S = E.S();
    if (!this.zonesBuilt && E.ready()) { this.zonesBuilt = true; this.buildZones(); }
    // wilderness rules: motor vehicles turn around at the boundary
    if (S.inTruck) { const v = E.rigPos(), Z = this.zoneAt(v.x, v.z); if (Z) { const dx = v.x - Z.x, dz = v.z - Z.z, d = Math.hypot(dx, dz) || 1; E.rigStop(Z.x + dx / d * (Z.r + 0.5), Z.z + dz / d * (Z.r + 0.5)); if (!this.wildT) E.toast(`${Z.name}: no motor vehicles past this point. Go on foot or on horseback.`); this.wildT = 4; } }
    this.wildT = Math.max(0, this.wildT - dt);
    // inside: the big ones
    const Zp = !S.inTruck && this.zoneAt(S.p.x, S.p.z);
    if (Zp && Zp !== this.inZone) { E.card(Zp.name, 'Wilderness: no roads, no engines. The oldest animals live in here.', 'mountain'); }
    this.inZone = Zp;
    if (Zp) { this.spawnT -= dt; if (this.spawnT <= 0) { this.spawnT = rand(70, 130); const deep = 1 - Math.hypot(S.p.x - Zp.x, S.p.z - Zp.z) / Zp.r, a = Math.random() * 6.283, d = rand(110, 190); const k = Zp.region === 'wasatch' ? pick(['elk', 'elk', 'deer', 'moose']) : Zp.region === 'silver' ? pick(['bighorn', 'deer', 'pronghorn']) : pick(['deer', 'elk']); E.spawnTrophy(k, S.p.x + Math.sin(a) * d, S.p.z + Math.cos(a) * d, clamp(0.78 + deep * 0.22 + rand(-0.05, 0.05), 0.6, 1)); } }
    // the horse and mule
    const H = this.H;
    if (!H && this.horse) this.despawn();
    if (this.horse) {
      const a = this.horse, d = Math.hypot(S.p.x - a.x, S.p.z - a.z);
      if (!this.riding) { if (d > 400 || E.regionAt(a.x, a.z).id !== E.regionAt(S.p.x, S.p.z).id) this.despawn(); else this.loose(a, dt); }
      H.water = clamp((H.water ?? 1) - dt / 1500 * (this.riding ? 1 + a.spd / 6 : 0.4), 0, 1);
      if (E.waterAt(a.x, a.z) - E.groundAt(a.x, a.z) > 0.2 && H.water < 0.98) { H.water = Math.min(1, H.water + dt * 0.08); if (!this.drinkMsg) { this.drinkMsg = true; E.toast(`${H.name} drinks deep.`); } } else this.drinkMsg = false;
    }
    if (this.mule) this.follow(this.mule, this.riding ? this.horse : { x: S.p.x, z: S.p.z, hv: S.p.face }, dt, 4.2);
    if (this.mule) { const a = this.mule, P = this.riding ? this.horse : S.p, y0 = E.groundAt(a.x, a.z), y1 = this.riding ? this.horse.y + 1.1 : S.p.y + 1.0; this.rope.geometry.attributes.position.setXYZ(0, a.x + Math.sin(a.hv) * 0.95, y0 + 1.25, a.z + Math.cos(a.hv) * 0.95); this.rope.geometry.attributes.position.setXYZ(1, P.x, y1, P.z); this.rope.geometry.attributes.position.needsUpdate = true; this.rope.visible = true; this.load.visible = (S.inv.quarters || 0) > 2; for (const p of this.panniers) p.scale.y = 0.6 + Math.min(1, (S.inv.quarters || 0) / 2) * 0.5; }
    // meat in quarters spoils if you take too long
    if (S.inv.quarters > 0) { S.qT = (S.qT || 0) + dt; if (S.qT > 720 * 1.5) { S.inv.quarters = Math.max(0, S.inv.quarters - 1); S.qT = 720 * 0.9; E.toast('A meat quarter has spoiled in the heat. Get them to a cooler or the processor sooner.'); } } else S.qT = 0;
  }
  loose(a, dt) {
    const E = this.E, S = E.S(), P = S.p;
    let tx = this.target ? this.target.x : a.x, tz = this.target ? this.target.z : a.z;
    const dd = Math.hypot(tx - a.x, tz - a.z), dp = Math.hypot(P.x - a.x, P.z - a.z);
    if (this.target && dd < 2.5) this.target = null;
    let want = 0;
    if (this.target) { want = this.bolt > 0 ? 12 : dd > 30 ? 7 : 3.5; a.h = Math.atan2(tx - a.x, tz - a.z); }
    else if (Math.random() < dt * 0.05) { a.h += rand(-1.5, 1.5); }
    this.bolt = Math.max(0, (this.bolt || 0) - dt);
    a.spd = lerp(a.spd, want, Math.min(1, dt * 2)); a.hv = a.hv + clamp(wrap(a.h - a.hv), -2 * dt, 2 * dt);
    this.step(a, dt);
    a.state = a.spd < 0.2 ? (Math.sin(performance.now() / 4000 + a.id * 9) > 0 ? 'feed' : 'idle') : 'walk';
    E.FA.pose(a, dt); void dp;
  }
  follow(a, lead, dt, gap) {
    const dx = lead.x - Math.sin(lead.hv || 0) * gap - a.x, dz = lead.z - Math.cos(lead.hv || 0) * gap - a.z, d = Math.hypot(dx, dz);
    const want = d < 1.2 ? 0 : clamp(d * 1.3, 0, 13);
    if (d > 60) { a.x = lead.x - Math.sin(lead.hv || 0) * gap; a.z = lead.z - Math.cos(lead.hv || 0) * gap; a.spd = 0; }
    if (d > 0.5) a.h = Math.atan2(dx, dz);
    a.spd = lerp(a.spd, want, Math.min(1, dt * 3)); a.hv = a.hv + clamp(wrap(a.h - a.hv), -3 * dt, 3 * dt);
    this.step(a, dt, true); a.state = a.spd < 0.2 ? 'idle' : 'walk'; this.E.FA.pose(a, dt);
  }
  // move along the heading, refusing cliffs and deep water; place the mesh on the slope
  step(a, dt, ghost) {
    const E = this.E, nx = a.x + Math.sin(a.hv) * a.spd * dt, nz = a.z + Math.cos(a.hv) * a.spd * dt;
    const g0 = E.groundAt(a.x, a.z), g1 = E.groundAt(nx, nz), rise = (g1 - g0) / Math.max(0.02, Math.hypot(nx - a.x, nz - a.z)), deep = E.waterAt(nx, nz) - g1;
    let ok = rise < 1.1 && deep < 1.6 && (ghost || !E.blocked(nx, nz, 0.5));
    if (ok || ghost) { a.x = nx; a.z = nz; ok = true; }
    else if (!this.riding && this.target) { // loose and coming to you: feel around whatever's in the way
      for (const o of [0.7, -0.7, 1.4, -1.4]) { const h = a.hv + o, tx = a.x + Math.sin(h) * a.spd * dt, tz = a.z + Math.cos(h) * a.spd * dt; if (!E.blocked(tx, tz, 0.5) && E.groundAt(tx, tz) - g0 < Math.max(0.05, a.spd * dt * 1.1)) { a.x = tx; a.z = tz; a.hv = h; ok = true; break; } }
    }
    if (!ok) { a.spd *= 0.3; this.bumped = true; }
    const sf = E.surfaceAt(a.x, a.z); let gy = sf.g + sf.snow * 0.5; const wl = E.waterAt(a.x, a.z); a.swim = wl - gy > 1.15; if (a.swim) gy = wl - 1.15;
    a.y = lerp(a.y, gy, Math.min(1, dt * 12));
    a.mesh.position.set(a.x, a.y, a.z); a.mesh.rotation.y = a.hv;
    const hl = 0.85, fx = Math.sin(a.hv) * hl, fz = Math.cos(a.hv) * hl, pitch = Math.atan2(E.groundAt(a.x - fx, a.z - fz) - E.groundAt(a.x + fx, a.z + fz), hl * 2);
    a.mesh.rotation.x = lerp(a.mesh.rotation.x, clamp(pitch, -0.45, 0.45), Math.min(1, dt * 8));
    a.mesh.rotation.z = lerp(a.mesh.rotation.z, clamp(-(a.yawRate || 0) * a.spd * 0.02, -0.18, 0.18), Math.min(1, dt * 5));
    if (a.spd > 3 && Math.random() < dt * a.spd * 0.3) { if (sf.snow > 0.1) E.snowPuff(a.x, gy, a.z, 2); else if (wl - gy > 0.1) E.splash(a.x, wl, a.z, 3, 0.6); else E.dust(a.x, gy, a.z); }
    if (ok && a.spd > 0.8) { a.stepAcc = (a.stepAcc || 0) + a.spd * dt; if (a.stepAcc > (a.spd > 6 ? 1.9 : 1.1)) { a.stepAcc = 0; E.hoof(a.spd, sf.snow > 0.1 ? 'snow' : wl - gy > 0.05 ? 'water' : 'dirt', Math.hypot(a.x - E.S().p.x, a.z - E.S().p.z)); } }
  }
  // ---------------------------------------------------------------- riding (called from updatePlayer; true = we drove the player this frame)
  tick(dt) {
    if (!this.riding || !this.horse) return false;
    const E = this.E, S = E.S(), I = E.I(), a = this.horse, H = this.H, coat = COATS[H.coat] || COATS[0];
    // the stick: forward means faster, sideways turns; sprint asks for the gallop
    const fy = S.camYaw, fwdX = -Math.sin(fy), fwdZ = -Math.cos(fy), rX = Math.cos(fy), rZ = -Math.sin(fy);
    let mx = I.mx, my = I.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const wx = fwdX * my + rX * mx, wz = fwdZ * my + rZ * mx, wl = Math.hypot(wx, wz);
    let gait = wl < 0.1 ? -1 : wl < 0.5 ? 0 : wl < 0.85 ? 1 : 2;
    if (I.sprint && wl > 0.3 && this.stam > 0.08 && !a.swim) gait = 3;
    if (this.spook > 0) { gait = 3; this.spook -= dt; }
    let want = gait < 0 ? 0 : GAITS[gait][1] * (coat.fast || 1) * (0.6 + 0.4 * (H.water ?? 1));
    const here = E.surfaceAt(a.x, a.z); if (here.snow > 0.3) want *= 0.6; if (here.mud > 0.4) want *= 0.75; if (a.swim) want = Math.min(want, 1.6);
    if (wl > 0.1 && this.spook <= 0) a.h = Math.atan2(wx, wz);
    const turn = a.spd > 8 ? 1.4 : 2.6;
    const dh = clamp(wrap(a.h - a.hv), -turn * dt, turn * dt); a.hv = wrap(a.hv + dh); a.yawRate = lerp(a.yawRate || 0, dh / Math.max(dt, 1e-3), Math.min(1, dt * 6));
    a.spd = lerp(a.spd, want, Math.min(1, dt * (want > a.spd ? 1.6 : 2.6)));
    this.stam = clamp(this.stam + dt * (a.spd > 9 ? -0.06 / (coat.tough || 1) : 0.05), 0, 1);
    if (this.stam < 0.08 && a.spd > 9 && !this.tired) { this.tired = true; E.toast(`${H.name} is blown. Ease off and let them catch their wind.`); } if (this.stam > 0.4) this.tired = false;
    this.bumped = false; this.step(a, dt);
    a.state = a.spd < 0.2 ? 'idle' : 'walk';
    E.FA.pose(a, dt);
    // predators: the horse knows before you do
    const pred = E.FA.nearest(a.x, a.z, 38, q => ['bear', 'grizzly', 'cougar', 'wolf'].includes(q.sp.id));
    if (pred && this.spook <= 0 && !this.spookCd) {
      this.spookCd = 20; const fear = 0.9 - (coat.calm || 0) - (H.bond || 0) / 160;
      if (Math.random() < fear) {
        a.h = Math.atan2(a.x - pred.x, a.z - pred.z); this.spook = 3; E.sfx.whinny && E.sfx.whinny(); E.toast(`${H.name} catches the scent of a ${pred.sp.name.toLowerCase()} and bolts!`);
        if (Math.random() < fear * 0.6) { this.thrown(); return false; }
      }
    }
    this.spookCd = Math.max(0, (this.spookCd || 0) - dt);
    if (a.spd > 0.5) { H.bond = Math.min(100, (H.bond || 0) + dt * 0.02); H.miles = (H.miles || 0) + a.spd * dt / 1609; }
    // the rider sits the saddle; the camera follows the player as always
    const seat = this.seat(a);
    S.p.x = seat.x; S.p.z = seat.z; S.p.y = seat.y - 0.95; S.p.face = a.hv; S.p.vx = Math.sin(a.hv) * a.spd; S.p.vz = Math.cos(a.hv) * a.spd;
    E.player.position.set(S.p.x, S.p.y, S.p.z); E.player.rotation.set(a.mesh.rotation.x * 0.6, a.hv, 0, 'YXZ');
    E.hideTools();
    E.anim(dt, { moving: false, seat: 'ride', gait: a.spd, tool: 0, exert: 0 });
    this.gaitName = gait < 0 ? 'Standing' : GAITS[Math.min(gait, 3)][0];
    return true;
  }
  seat(a) { const up = 1.5, back = -0.02, s = Math.sin(a.hv), c = Math.cos(a.hv), p = a.mesh.rotation.x; return { x: a.x + s * (0.05 + back), y: a.y + up + Math.sin(-p) * 0.05 + (a.spd > 3 ? Math.abs(Math.sin(a.cy * Math.PI * 2)) * 0.06 : 0), z: a.z + c * (0.05 + back) }; }
  mount() {
    const E = this.E, a = this.horse; if (!a) return; this.tack(a);
    this.riding = true; a.spd = 0; this.target = null; E.sfx.click();
    E.toast(`You swing up onto ${this.H.name}. Stick or WASD to ride; sprint to gallop. ${E.useKey ? '' : ''}`);
  }
  dismount(quiet) {
    const E = this.E, S = E.S(), a = this.horse; if (!this.riding) return; this.riding = false;
    const s = Math.cos(a.hv), c = -Math.sin(a.hv); S.p.x = a.x + s * 1.1; S.p.z = a.z + c * 1.1; S.p.y = E.groundAt(S.p.x, S.p.z); a.spd = 0;
    E.player.rotation.set(0, S.p.face, 0); if (!quiet) E.toast(`You step down from ${this.H.name}.`);
  }
  thrown() {
    const E = this.E, H = this.H; this.dismount(true); E.SV && E.SV.damage(10, '') ; E.SV && Math.random() < 0.3 && E.SV.hurt('sprain', 0.6, `${H.name} threw you.`);
    E.toast(`${H.name} bucks and you hit the dirt hard. Whistle when they've settled.`); const a = this.horse;
    this.target = { x: a.x + Math.sin(a.h) * 90, z: a.z + Math.cos(a.h) * 90 }; this.bolt = 6; E.S().log.thrown = (E.S().log.thrown || 0) + 1;
  }
  whistle() {
    const E = this.E, S = E.S(); E.sfx.whistle ? E.sfx.whistle() : E.sfx.jingle([1568, 2093]);
    if (this.horse) { this.target = { x: S.p.x + 1.5, z: S.p.z + 1.5 }; E.toast(`${this.H.name} pricks up their ears and comes.`); return; }
    const a = Math.random() * 6.283, d = 55, x = S.p.x + Math.sin(a) * d, z = S.p.z + Math.cos(a) * d;
    this.spawnHorse(x, z); if (this.St.mule) this.spawnMule(x + 3, z + 3);
    this.target = { x: S.p.x + 1.5, z: S.p.z + 1.5 };
    E.toast(`You whistle. Hoofbeats: ${this.H.name} is coming${this.St.mule ? `, with ${this.St.mule.name} on the lead` : ''}.`);
  }
  // how much meat you can carry, and what it costs you on foot
  cap() { return (this.riding ? 2 : 1) + (this.mule ? 4 : 0) + (this.E.GEAR ? this.E.GEAR().carry : 0); } // a frame pack hauls more
  footK() { const S = this.E.S(), q = S.inv.quarters || 0, over = q - this.cap(); return over > 0 ? clamp(1 - over * 0.22, 0.35, 1) : 1; }
  // a big animal down: the meat comes off in quarters to be packed out
  onHarvest(a) {
    const E = this.E, S = E.S(), n = { elk: 4, moose: 4, deer: 2, bighorn: 2, pronghorn: 2, bear: 2 }[a.sp.id] || 0; if (!n) return 0;
    S.inv.quarters = (S.inv.quarters || 0) + n; S.qT = 0;
    const c = this.cap(); E.toast(`${n} meat quarters, ${n * QUARTER_KG} kg. ${S.inv.quarters > c ? `That's more than you can carry well (${c}): you'll be slow${this.St.mule ? '' : '. A pack mule would carry four'}.` : 'Pack them out to the processor in Juniper Flats.'}`);
    return n;
  }
  // ---------------------------------------------------------------- prompts
  interactions(out, d) {
    const E = this.E, S = E.S();
    if (this.riding) { out.push({ d: 0.85, label: `Get off ${this.H.name}`, fn: () => this.dismount() }); return; }
    if (S.inTruck || E.boating()) return;
    if (this.horse && d(this.horse.x, this.horse.z) < 3) {
      out.push({ d: 0.3, label: `Ride ${this.H.name}`, fn: () => this.mount() });
      const H = this.H; out.push({ d: 0.7, label: `Brush ${H.name} down`, fn: () => { H.bond = Math.min(100, (H.bond || 0) + (H.brushed === S.day ? 0.5 : 6)); H.brushed = S.day; E.toast(`${H.name} leans into the brush. Bond ${Math.round(H.bond)}/100.`); } });
    } else if (this.has() && !this.horse) out.push({ d: 0.95, label: `Whistle for ${this.H.name}`, fn: () => this.whistle() });
    else if (this.horse && d(this.horse.x, this.horse.z) > 12) out.push({ d: 0.95, label: `Whistle for ${this.H.name}`, fn: () => this.whistle() });
    const L = E.town && E.town.lots && E.town.lots.livery; if (L && d(L.door.x, L.door.z) < 6) out.push({ d: 0.4, label: 'Visit the Flats Livery', fn: () => this.livery() });
  }
  markers() {
    const E = this.E, rid = E.regionAt(E.S().p.x, E.S().p.z).id, out = [];
    for (const Z of this.zones) if (Z.region === rid) out.push({ x: Z.x, z: Z.z, c: '#7bd389', label: Z.name, ring: Z.r });
    if (this.horse && !this.riding) out.push({ x: this.horse.x, z: this.horse.z, c: '#c89a5a', label: this.H.name, small: true });
    return out;
  }
  // ---------------------------------------------------------------- the livery counter
  livery() {
    const E = this.E, S = E.S(), St = this.St, m = E.money, k = E.town ? E.town.disc('livery') : 1;
    const pay = (n, f) => () => { n = Math.round(n * k); if (S.cash < n) { E.toast('Not enough cash.'); return; } S.cash -= n; E.sfx.cash(); f(); };
    const buyHorse = c => pay(1800, () => { const name = NAMES.filter(n => !St.horses.some(h => h.name === n))[Math.random() * 10 | 0] || pick(NAMES); St.horses.push({ name, coat: c.v, bond: 10, water: 1, day: S.day }); St.active = St.horses.length - 1; if (this.horse) this.despawn(); E.card(`Meet ${name}`, `${c.name} · yours now. Whistle and they'll come, anywhere you take your rig.`, 'star'); E.CAR.xp('field', 15); E.town && E.town.friend('jo', 10); });
    const spec = () => {
      const H = this.H;
      return {
        title: 'Flats Livery', sub: 'Horses · mules · tack · boarding', icon: '🐴',
        html: `<div class="say">“${H ? `How's ${E.esc(H.name)} treating you?` : "Every ranger needs a good horse. Trucks don't go where the big ones live."}”</div>
          ${St.horses.length ? `<table><tr><th>Horse</th><th>Coat</th><th>Bond</th><th>Miles</th></tr>${St.horses.map((h, i) => `<tr class="${i === St.active ? 'you' : ''}"><td>${E.esc(h.name)}</td><td>${COATS[h.coat].name}</td><td>${Math.round(h.bond || 0)}</td><td>${(h.miles || 0).toFixed(1)}</td></tr>`).join('')}</table>` : ''}
          ${St.mule ? `<p>Pack mule: <b>${E.esc(St.mule.name)}</b> · carries 4 meat quarters</p>` : ''}
          <p style="color:#9fb09e;font-size:13px">Pick a coat to buy (${m(1800 * k)}):</p><div class="tags">${COATS.map(c => `<span title="${c.blurb}">${c.name}</span>`).join('')}</div>`,
        actions: [
          ...COATS.map(c => ({ label: `Buy a ${c.name.toLowerCase()} horse`, note: c.blurb, fn: buyHorse(c) })),
          { label: 'Rent a trail horse for the day', note: `${m(90 * k)} · back by dark`, off: !!H, fn: pay(90, () => { St.rent = { name: pick(['Old Blue', 'Patches', 'Doc']), coat: 2, bond: 30, water: 1, day: S.day }; if (this.horse) this.despawn(); E.toast(`${St.rent.name} is tacked up and waiting outside.`); this.spawnHorse(E.town.lots.livery.door.x + 3, E.town.lots.livery.door.z + 6); }) },
          { label: St.mule ? `${St.mule.name} is yours` : 'Buy a pack mule', note: `${m(1100 * k)} · follows on a lead, carries 4 quarters`, off: !!St.mule, fn: pay(1100, () => { St.mule = { name: pick(MULE_NAMES) }; E.card(`${St.mule.name} the mule`, 'Stubborn, sure-footed, and strong enough to pack out a whole elk.', 'star'); if (this.horse) this.spawnMule(this.horse.x + 3, this.horse.z + 3); }) },
          ...(St.horses.length > 1 ? [{ label: 'Switch horses', note: `Ride ${St.horses[(St.active + 1) % St.horses.length].name} next`, keep: true, fn: () => { St.active = (St.active + 1) % St.horses.length; this.despawn(); } }] : []),
          { label: 'Grain and a carrot', note: `${m(8 * k)} · bond +4, water topped up`, off: !H, keep: true, fn: pay(8, () => { H.bond = Math.min(100, (H.bond || 0) + 4); H.water = 1; }) },
          { label: 'Close', fn: () => {} },
        ],
      };
    };
    E.dlg.open(spec);
  }
}
