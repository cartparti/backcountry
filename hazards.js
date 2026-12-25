// hazards.js: the land fighting back, and the people who get caught in it.
//  · Wildfire: dry lightning starts fires that spread cell by cell with the wind and the fuel; flames, smoke, char.
//    Dig fire lines with the shovel; standing in it burns. Dispatch sends you to evacuate the campers downwind.
//  · Avalanches: steep, loaded slopes in snow country let go (a gunshot can set one off). Caught: dig yourself out.
//  · Dust storms: the salt desert vanishes in a brown wall; visibility drops to a few metres.
//  · Flash floods: warnings when a desert storm builds (the water itself lives in the game's flood system).
//  · Search and rescue: dispatch calls for a stuck rig, an injured climber, a lost hunter, a buried skier and
//    evacuations. Find them, treat them, bring them out to a station or into town.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const CELL = 5;

export class Hazards {
  constructor(E) {
    this.E = E;
    this.fire = null; this.ava = null; this.dust = 0; this.dustT = 0; this.buried = null; this.objs = {}; this.follower = null;
    const scene = E.scene;
    // flames: additive cones that flicker; smoke: soft grey puffs; char: dark ground patches
    // flame tongues: yellow at the root, orange, then a dark red tip that fades out
    const fg = new THREE.ConeGeometry(0.45, 1.8, 7, 4, true).translate(0, 0.9, 0), fc = [], fp = fg.attributes.position, c0 = new THREE.Color(1, 0.62, 0.12), c1 = new THREE.Color(0.95, 0.26, 0.03), c2 = new THREE.Color(0.3, 0.03, 0.01), tc = new THREE.Color();
    for (let i = 0; i < fp.count; i++) { const k = fp.getY(i) / 1.8; tc.copy(k < 0.5 ? c0 : c1).lerp(k < 0.5 ? c1 : c2, k < 0.5 ? k * 2 : (k - 0.5) * 2); fc.push(tc.r, tc.g, tc.b); fp.setX(i, fp.getX(i) * (1 + Math.sin(i * 2.3) * 0.25)); fp.setZ(i, fp.getZ(i) * (1 + Math.cos(i * 1.7) * 0.25)); }
    fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    this.flM = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.78, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), 540);
    this.flM.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(540 * 3), 3); this.flM.count = 0; this.flM.frustumCulled = false; scene.add(this.flM);
    this.smM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x5a5550, transparent: true, opacity: 0.32, depthWrite: false }), 220);
    this.smM.count = 0; this.smM.frustumCulled = false; scene.add(this.smM); this.smoke = [];
    this.chM = new THREE.InstancedMesh(new THREE.CircleGeometry(CELL * 0.75, 9).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x1a1612, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), 700);
    this.chM.count = 0; this.chM.frustumCulled = false; scene.add(this.chM);
    this.fireL = new THREE.PointLight(0xff7a2a, 0, 90, 1.5); this.fireL.visible = false; scene.add(this.fireL);
    // the avalanche: tumbling blocks of snow
    this.avM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0xf4f7fa }), 90); this.avM.count = 0; this.avM.frustumCulled = false; this.avM.castShadow = true; scene.add(this.avM);
    // dust: streaks blowing past the camera
    this.duM = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.9), new THREE.MeshBasicMaterial({ color: 0xc8a070, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }), 260);
    this.duM.count = 0; this.duM.frustumCulled = false; scene.add(this.duM); this.motes = [];
    this.d = new THREE.Object3D(); this.c = new THREE.Color();
  }  get H() { const S = this.E.S(); if (!S.haz || !S.haz.calls) S.haz = Object.assign({ calls: [], next: S.day + 1, warned: {}, done: 0 }, S.haz || {}); return S.haz; }

  // ---------------------------------------------------------------- tick
  update(dt) {
    const E = this.E, S = E.S();
    this.fireTick(dt); this.avaTick(dt); this.dustTick(dt); this.buriedTick(dt);
    this.callsTick(dt);
    // weather warnings
    const R = E.regionAt(S.p.x, S.p.z), key = S.day + R.id;
    if (S.wx && S.wx.type === 'storm' && R.bio > 0.3 && !this.H.warned['ff' + key]) { this.H.warned['ff' + key] = 1; E.PHN.msg('National Weather Service', `FLASH FLOOD WARNING for ${R.name}. Thunderstorms upstream. Washes and slot canyons can flood in minutes. Move to higher ground and do not drive into running water.`); }
    if (R.id === 'wasatch' && (S.wx && S.wx.type === 'snow' || (S.snowExtra || 0) > 0.4) && !this.H.warned['av' + S.day]) { this.H.warned['av' + S.day] = 1; E.PHN.msg('Avalanche Center', 'Avalanche danger is HIGH above treeline today. Fresh snow on a weak layer. Avoid slopes steeper than 30°, and don\'t shoot near loaded bowls.'); }
  }
  // ---------------------------------------------------------------- wildfire
  lightning() {
    const E = this.E, S = E.S(), R = E.regionAt(S.p.x, S.p.z), sn = E.season();
    if (this.fire || !['basin', 'redcanyon', 'silver', 'home'].includes(R.id) || sn.winter > 0.5 || Math.random() > 0.22) return;
    const a = Math.random() * 6.283, d = rand(140, 330), x = S.p.x + Math.sin(a) * d, z = S.p.z + Math.cos(a) * d;
    if (E.regionAt(x, z).id !== R.id || this.fuel(x, z) < 0.3) return;
    this.ignite(x, z, true);
  }
  ignite(x, z, call) {
    const E = this.E;
    this.fire = { cells: new Map(), burning: 0, spreadT: 0, x, z, t: 0, region: E.regionAt(x, z).id };
    this.light(Math.round(x / CELL), Math.round(z / CELL));
    E.toast('Smoke on the horizon: a lightning strike has started a wildfire.');
    if (call) {
      const S = E.S(), w = E.wind(), cx = x + w.x * rand(70, 110), cz = z + w.z * rand(70, 110);
      const c = this.addCall('evac', this.fire.region, cx, cz, `Wildfire downwind of a campsite`, `Lightning start ${E.placeNear(x, z)}. The wind's pushing it toward a family camped ${E.placeNear(cx, cz)}. Get them out, then stay clear of the flames. If you've a shovel, a fire line will slow it down.`);
      c.fx = x; c.fz = z;
    }
  }
  fuel(x, z) {
    const E = this.E, s = E.surfaceAt(x, z);
    if (s.g < E.waterAt(x, z) + 0.2 || s.snow > 0.05 || E.roadAt(x, z) < 2.5 || E.saltK(x, z) > 0.2) return 0;
    const b = E.biome(x, z); return b > 0.6 ? 0.45 : b > 0.27 ? 0.7 : b < -0.3 ? 1.2 : 1.0;
  }
  light(i, j) {
    const F = this.fire, k = i + ',' + j; if (F.cells.has(k)) return;
    const x = i * CELL, z = j * CELL, f = this.fuel(x, z); if (f <= 0) { F.cells.set(k, { i, j, st: 'none' }); return; }
    F.cells.set(k, { i, j, x, z, y: this.E.groundAt(x, z), st: 'burn', t: rand(22, 38) * f, f, ph: Math.random() * 6 }); F.burning++;
  }
  fireTick(dt) {
    const F = this.fire, E = this.E; this.fireL.visible = !!F; if (!F) { this.flM.count = 0; this.fireL.intensity = 0; this.smokeTick(dt, false); return; }
    const S = E.S(), wet = E.rainK(), w = E.wind(); F.t += dt;
    F.spreadT -= dt;
    if (F.spreadT <= 0) {
      F.spreadT = 0.5;
      const list = [...F.cells.values()].filter(c => c.st === 'burn');
      for (const c of list) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; if (F.burning > 140) break;
        const k = (c.i + di) + ',' + (c.j + dj); if (F.cells.has(k)) continue;
        const dl = Math.hypot(di, dj), along = (di * w.x + dj * w.z) / dl;
        const p = 0.07 * c.f * (1 + along * 1.6 * w.s) * (1 - wet * 0.9) / dl;
        if (Math.random() < p) this.light(c.i + di, c.j + dj);
      }
    }
    // burn down; char what's done
    let n = 0, sx = 0, sz = 0, sy = 0, near = 1e9;
    const d = this.d, P = S.p;
    for (const c of F.cells.values()) {
      if (c.st !== 'burn') continue;
      c.t -= dt * (1 + wet * 3);
      if (c.t <= 0) { c.st = 'out'; F.burning--; this.char(c.x, c.z, c.y); continue; }
      sx += c.x; sz += c.z; sy += c.y; const dd = Math.hypot(P.x - c.x, P.z - c.z); near = Math.min(near, dd);
      if (Math.random() < dt * 1.5) this.puff(c.x + rand(-2, 2), c.y + 2, c.z + rand(-2, 2));
      for (let k = 0; k < 3 && n < 540; k++) {
        const fl = 0.7 + Math.sin(performance.now() * (0.011 + k * 0.003) + c.ph + k * 2) * 0.3, s = Math.min(1, c.t / 6) * (0.7 + c.f * 0.35);
        const ox = [[-1.2, 0.9], [1.1, -0.7], [0.1, 0.2]][k];
        d.position.set(c.x + ox[0], c.y - 0.05, c.z + ox[1]); d.rotation.set(Math.sin(c.ph + k) * 0.12, c.ph + k, Math.cos(c.ph * 2 + k) * 0.12); d.scale.set(s * (k === 2 ? 1.4 : 1), s * fl * (0.9 + c.f * 0.8) * (k === 2 ? 1.5 : 1), s * (k === 2 ? 1.4 : 1)); d.updateMatrix();
        this.flM.setMatrixAt(n, d.matrix); this.flM.instanceColor.setXYZ(n, 0.8 + fl * 0.2, 0.7 + fl * 0.2, 0.7 + fl * 0.2); n++;
      }
    }
    this.flM.count = n; this.flM.instanceMatrix.needsUpdate = true; this.flM.instanceColor.needsUpdate = true;
    const live = F.burning;
    if (live > 0) { this.fireL.position.set(sx / live, sy / live + 6, sz / live); this.fireL.intensity = Math.min(260, 30 + live * 4) * (0.8 + Math.random() * 0.2); F.cx = sx / live; F.cz = sz / live; }
    // too close: it burns
    if (near < 3.2 && !S.inTruck) { E.SV && E.SV.damage(dt * 14, 'The fire caught you.'); if (!this.burnWarn) { this.burnWarn = true; E.toast('You\'re in the flames! Get clear!'); } } else this.burnWarn = false;
    this.F_near = near;
    this.smokeTick(dt, true);
    if (live <= 0) { E.toast('The fire has burned itself out.'); this.fire = null; }
    else if (F.t > 900) { for (const c of F.cells.values()) if (c.st === 'burn') { c.st = 'out'; this.char(c.x, c.z, c.y); } this.fire = null; E.toast('Crews have the fire contained.'); }
  }
  char(x, z, y) {
    const i = this.chM.count % 700, d = this.d; d.position.set(x, y + 0.05, z); d.rotation.set(0, Math.random() * 6, 0); d.scale.setScalar(rand(0.8, 1.2)); d.updateMatrix();
    this.chM.setMatrixAt(i, d.matrix); this.chM.count = Math.min(700, this.chM.count + 1); this.chM.instanceMatrix.needsUpdate = true;
  }
  puff(x, y, z) { if (this.smoke.length >= 220) this.smoke.shift(); this.smoke.push({ x, y, z, l: 0, L: rand(5, 9), s: rand(1, 2) }); }
  smokeTick(dt, on) {
    const w = this.E.wind(), d = this.d; let n = 0;
    for (let i = this.smoke.length - 1; i >= 0; i--) { const p = this.smoke[i]; p.l += dt; if (p.l > p.L) { this.smoke.splice(i, 1); continue; } p.y += dt * 3.2; p.x += w.x * w.s * dt * 4; p.z += w.z * w.s * dt * 4; }
    for (const p of this.smoke) { const k = p.l / p.L; d.position.set(p.x, p.y, p.z); d.rotation.set(0, 0, 0); d.scale.setScalar(p.s * (1 + k * 3.5)); d.updateMatrix(); this.smM.setMatrixAt(n++, d.matrix); }
    this.smM.count = n; this.smM.instanceMatrix.needsUpdate = true;
  }
  fireLine() {
    const E = this.E, S = E.S(), F = this.fire; if (!F) return;
    const i0 = Math.round(S.p.x / CELL), j0 = Math.round(S.p.z / CELL); let n = 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const k = (i0 + di) + ',' + (j0 + dj); const c = F.cells.get(k); if (!c) { F.cells.set(k, { i: i0 + di, j: j0 + dj, st: 'line' }); n++; } }
    E.CAR.xp('survival', 6); E.sfx.click(); E.toast(n ? 'You scrape a line down to bare dirt. The fire won\'t cross it.' : 'This ground is already cleared or burning.');
    E.dig && E.dig();
  }
  // ---------------------------------------------------------------- avalanches
  shot(x, z) {
    const E = this.E, S = E.S(); if (E.regionAt(x, z).id !== 'wasatch' || this.ava) return;
    if (this.loaded() && Math.random() < 0.35) this.slide(S.p.x, S.p.z, true);
  }
  loaded() { const S = this.E.S(); return (S.snowExtra || 0) > 0.25 || (S.wx && S.wx.type === 'snow') || this.E.season().winter > 0.4; }
  avaTick(dt) {
    const E = this.E, S = E.S(), P = S.p, A = this.ava;
    if (!A) {
      this.avT = (this.avT || 0) - dt;
      if (this.avT <= 0) {
        this.avT = 2;
        if (E.regionAt(P.x, P.z).id === 'wasatch' && this.loaded() && !S.inTruck) {
          const [gx, gz] = E.gradAt(P.x, P.z), g = Math.hypot(gx, gz);
          if (g > 0.55 && Math.random() < 0.03 * (g - 0.4)) this.slide(P.x, P.z, false);
        }
      }
      this.avM.count = 0; return;
    }
    A.t += dt; let n = 0, hit = false; const d = this.d;
    for (const b of A.b) {
      const [gx, gz] = E.gradAt(b.x, b.z), g = Math.hypot(gx, gz) || 1e-3;
      b.v = clamp(b.v + (g * 9 - 2.5) * dt, 0, 22); // speeds up on steeps, slows on the flat
      b.x -= gx / g * b.v * dt; b.z -= gz / g * b.v * dt;
      const gy = E.groundAt(b.x, b.z); b.y = gy + b.r * 0.7 + Math.abs(Math.sin(A.t * 6 + b.ph)) * 0.6 * (b.v / 22);
      b.rot += b.v * dt / b.r;
      d.position.set(b.x, b.y, b.z); d.rotation.set(b.rot, b.ph, 0); d.scale.setScalar(b.r * (b.v > 0.5 ? 1 : Math.max(0.2, 1 - A.t * 0.02))); d.updateMatrix(); this.avM.setMatrixAt(n++, d.matrix);
      if (b.v > 3 && Math.random() < dt * 3) E.snowPuff(b.x, gy, b.z, 3);
      if (b.v > 4 && !S.inTruck && Math.hypot(P.x - b.x, P.z - b.z) < b.r + 1.6) hit = true;
      if (b.v > 4 && S.inTruck) { const v = E.rigPos(); if (Math.hypot(v.x - b.x, v.z - b.z) < b.r + 2) { E.rigShove(-gx / g * b.v * 0.02, -gz / g * b.v * 0.02); } }
    }
    this.avM.count = n; this.avM.instanceMatrix.needsUpdate = true;
    if (hit && !this.buried) this.bury('avalanche');
    const moving = A.b.some(b => b.v > 1);
    if ((!moving && A.t > 3) || A.t > 25) { if (!A.fade) { A.fade = A.t; } }
    if (A.fade && A.t - A.fade > 30) this.ava = null;
  }
  slide(px, pz, shot) {
    const E = this.E;
    // walk uphill from the player to find the release zone
    let x = px, z = pz; for (let k = 0; k < 40; k++) { const [gx, gz] = E.gradAt(x, z), g = Math.hypot(gx, gz) || 1; x += gx / g * 2.5; z += gz / g * 2.5; }
    const [gx, gz] = E.gradAt(x, z), g = Math.hypot(gx, gz) || 1, sx = -gz / g, sz = gx / g;
    this.ava = { t: 0, b: [] };
    for (let k = 0; k < 70; k++) { const w = rand(-16, 16), back = rand(0, 8); this.ava.b.push({ x: x + sx * w + gx / g * back, z: z + sz * w + gz / g * back, y: 0, v: rand(0.5, 3), r: rand(0.8, 2.6), ph: Math.random() * 6, rot: 0 }); }
    E.sfx.thunder(); E.shake && E.shake(0.6);
    E.toast(shot ? 'Your shot echoes off the bowl… and the slope above you cracks. AVALANCHE!' : 'A deep WHUMPF, then the whole slope above you breaks loose. AVALANCHE! Run sideways!');
  }
  // caught: dig yourself out by hammering Use before your air runs out
  bury(why) {
    const E = this.E, S = E.S(), kit = (S.inv.beacon ? 3 : 0) + (S.inv.shovel !== 0 ? 2 : 0);
    this.buried = { t: 0, need: 16 - kit, n: 0, T: 11, why };
    let el = document.getElementById('buried');
    if (!el) { el = document.createElement('div'); el.id = 'buried'; document.body.appendChild(el); el.addEventListener('pointerdown', e => { e.preventDefault(); this.dig1(); }); }
    el.hidden = false; this.drawBuried();
    E.sfx.thunder();
  }
  dig1() { if (!this.buried) return; this.buried.n++; this.E.sfx.click(); this.drawBuried(); }
  drawBuried() {
    const B = this.buried, el = document.getElementById('buried'); if (!B || !el) return;
    const p = Math.min(1, B.n / B.need), air = Math.max(0, 1 - B.t / B.T);
    el.innerHTML = `<div><b>BURIED</b><p>Snow packs in like concrete. Dig toward the light: tap here or press ${this.E.useKey()} fast!</p><div class="bb"><i style="width:${p * 100}%"></i></div><small>Air ${Math.round(air * 100)}%</small></div>`;
    el.style.background = `rgba(${Math.round(lerp(40, 236, p))},${Math.round(lerp(46, 242, p))},${Math.round(lerp(54, 248, p))},${0.97 - p * 0.3})`;
  }
  buriedTick(dt) {
    const B = this.buried, E = this.E; if (!B) return;
    const S = E.S(); B.t += dt;
    if (E.I().P.use) this.dig1(); else if (Math.floor(B.t * 4) !== Math.floor((B.t - dt) * 4)) this.drawBuried();
    if (B.n >= B.need) { this.unbury(true); return; }
    if (B.t > B.T) this.unbury(false);
  }
  unbury(ok) {
    if (!this.buried) return; // nobody under the snow
    const E = this.E, S = E.S(); const el = document.getElementById('buried'); if (el) el.hidden = true; this.buried = null;
    if (ok) { E.SV && E.SV.damage(12, ''); S.warmth = Math.max(0, (S.warmth ?? 80) - 25); E.card('Dug out', 'You claw your way into the light, cold and shaking', 'star'); E.CAR.xp('survival', 40); }
    else { E.SV && E.SV.damage(45, ''); S.warmth = Math.max(0, (S.warmth ?? 80) - 50); S.cash = Math.max(0, S.cash - 400); E.passTime(2); E.card('Rescued', 'A ski patrol probe line found you. Their bill: $400', 'star'); }
  }
  // ---------------------------------------------------------------- dust storms
  dustTick(dt) {
    const E = this.E, S = E.S(), P = S.p, R = E.regionAt(P.x, P.z), d = this.d;
    this.dustT -= dt;
    if (this.dustT <= 0) {
      this.dustT = 30;
      if (!this.dustOn && (R.id === 'salt' || R.id === 'silver') && (!S.wx || S.wx.type === 'clear') && E.dayK() > 0.6 && Math.random() < (R.id === 'salt' ? 0.05 : 0.02)) {
        this.dustOn = { t: 0, T: rand(160, 300) }; E.PHN.msg('National Weather Service', `DUST STORM WARNING for ${R.name}. Visibility near zero in blowing dust. Pull off the road, lights off, foot off the brake.`); E.toast('A brown wall is rolling across the flats: dust storm!');
      }
    }
    const D = this.dustOn;
    if (D) { D.t += dt; const k = Math.min(1, D.t / 20) * Math.min(1, (D.T - D.t) / 25); this.dust = clamp(k, 0, 1); if (D.t > D.T || (R.id !== 'salt' && R.id !== 'silver')) { this.dustOn = null; } }
    else this.dust = Math.max(0, this.dust - dt * 0.2);
    // grit in your eyes without goggles or a gaiter; it dries you out
    if (this.dust > 0.5 && !S.inTruck && E.SV && S.body) S.body.water = Math.max(0, S.body.water - dt * 0.08 * (E.covered() ? 0.3 : 1));
    // streaks
    const cam = E.camera, want = Math.round(this.dust * 260);
    while (this.motes.length < want) this.motes.push({ x: cam.position.x + rand(-30, 30), y: cam.position.y + rand(-14, 6), z: cam.position.z + rand(-30, 30), s: rand(14, 26) });
    if (this.motes.length > want) this.motes.length = want;
    const w = E.wind(); let n = 0;
    for (const m of this.motes) {
      m.x += w.x * m.s * dt; m.z += w.z * m.s * dt; m.y -= dt * 0.6;
      if (Math.abs(m.x - cam.position.x) > 32 || Math.abs(m.z - cam.position.z) > 32 || m.y < cam.position.y - 16) { m.x = cam.position.x - w.x * 28 + rand(-20, 20); m.z = cam.position.z - w.z * 28 + rand(-20, 20); m.y = cam.position.y + rand(-14, 4); }
      d.position.set(m.x, m.y, m.z); d.rotation.set(Math.PI / 2 - 0.25, 0, Math.atan2(w.x, w.z)); d.scale.setScalar(1); d.updateMatrix(); this.duM.setMatrixAt(n++, d.matrix);
    }
    this.duM.count = n; this.duM.instanceMatrix.needsUpdate = true;
    document.body.classList.toggle('dusty', this.dust > 0.25);
  }
  // fog and sky: called from the weather after it sets its own
  fog(scene, GP) {
    const S = this.E.S(), P = S.p;
    if (this.dust > 0.01) { const k = this.dust; scene.fog.color.lerp(this.c.setHex(0xa8845a), k * 0.85); scene.fog.far = lerp(scene.fog.far, 45, k); scene.fog.near = lerp(scene.fog.near, 2, k); GP.haze.lerp(this.c, k); GP.hazeK += 0.03 * k; GP.sat *= 1 - 0.3 * k; }
    if (this.fire && this.fire.cx !== undefined) {
      const dd = Math.hypot(P.x - this.fire.cx, P.z - this.fire.cz), k = clamp(1 - dd / 380, 0, 1) * Math.min(1, this.fire.burning / 30);
      if (k > 0) { scene.fog.color.lerp(this.c.setHex(0x9a7a62), k * 0.6); scene.fog.far = lerp(scene.fog.far, 120, k * 0.7); GP.hazeK += 0.012 * k; GP.haze.lerp(this.c, k * 0.5); }
    }
  }
  // ---------------------------------------------------------------- search and rescue
  addCall(type, region, x, z, label, text) {
    const S = this.E.S(), c = { id: Math.random().toString(36).slice(2, 8), type, region, x, z, label, day: S.day, stage: 'open' };
    if (type === 'lost' || type === 'skier') { const a = Math.random() * 6.283, r = rand(25, 70); c.mx = x + Math.sin(a) * r; c.mz = z + Math.cos(a) * r; c.rad = 90; }
    this.H.calls.push(c); this.E.PHN.msg('Dispatch', text); this.E.sfx.jingle([880, 660, 880]);
    this.E.toast(`Dispatch: ${label}. Marked on your map.`);
    return c;
  }
  callsTick(dt) {
    const E = this.E, S = E.S(), H = this.H;
    // new calls every day or two
    if (S.day >= H.next && !H.calls.some(c => c.stage !== 'done') && E.started()) {
      H.next = S.day + rand(1.2, 2.6);
      this.newCall();
    }
    // expire old ones
    for (const c of H.calls) if (c.stage !== 'done' && S.day - c.day > 2.5 && !(this.follower && this.follower.c === c)) { c.stage = 'done'; c.failed = true; E.PHN.msg('Dispatch', `Another unit took the ${c.label.toLowerCase()} call.`); this.despawn(c); }
    H.calls = H.calls.filter(c => c.stage !== 'done' || S.day - c.day < 4).slice(-10);
    // bring call scenes in when you get close
    for (const c of H.calls) {
      if (c.stage === 'done') continue;
      const near = E.regionAt(S.p.x, S.p.z).id === c.region && Math.hypot(S.p.x - c.x, S.p.z - c.z) < 260;
      if (near && !this.objs[c.id]) this.spawn(c);
      this.callTick(c, dt);
    }
    if (this.follower) this.followTick(dt);
  }
  newCall() {
    const E = this.E, S = E.S(), rid = E.regionAt(S.p.x, S.p.z).id === 'home' ? 'basin' : E.regionAt(S.p.x, S.p.z).id, sn = E.season();
    const types = { basin: ['stuck', 'lost', 'climber'], redcanyon: ['stuck', 'climber', 'lost'], silver: ['stuck', 'lost'], salt: ['stuck', 'stuck', 'lost'], wasatch: sn.winter > 0.3 ? ['skier', 'lost', 'climber'] : ['climber', 'lost', 'stuck'] }[rid] || ['lost'];
    const type = pick(types);
    let sp = type === 'climber' ? E.cliffSpot(rid) : E.jobSpot(rid, 150, type === 'skier');
    if (!sp) sp = E.jobSpot(rid, 150);
    const place = E.placeNear(sp.x, sp.z);
    const T = {
      stuck: [`Stuck vehicle`, `A couple in a rented SUV are buried to the axles ${place}. No cell signal, they walked to a ridge to call. Bring a winch or a strap.`],
      climber: [`Injured climber`, `Climber took a ground fall ${place}. Suspected broken ankle, can't walk out alone. Bring a first-aid kit.`],
      lost: [`Overdue hunter`, `A hunter didn't come back to camp last night. Last seen ${place}. Search the area: look for tracks, listen for a whistle after dark.`],
      skier: [`Skier caught in a slide`, `Backcountry skier caught in an avalanche ${place}. Partner has a last-seen point. Every minute counts: get there, follow the beacon, dig.`],
    }[type];
    this.addCall(type, rid, sp.x, sp.z, T[0], T[1]);
  }
  markers() {
    const E = this.E, S = E.S(), rid = E.regionAt(S.p.x, S.p.z).id, out = [];
    for (const c of this.H.calls) {
      if (c.stage === 'done' || c.region !== rid || (this.follower && this.follower.c === c)) continue;
      if (c.mx !== undefined && !c.found) out.push({ x: c.mx, z: c.mz, c: '#ff4040', label: `${c.label}: search here` });
      else out.push({ x: c.x, z: c.z, c: '#ff4040', label: c.label });
    }
    if (this.fire && this.fire.cx !== undefined && this.fire.region === rid) out.push({ x: this.fire.cx, z: this.fire.cz, c: '#ff7a2a', label: 'Wildfire' });
    if (this.follower) { const st = E.nearestStation(S.p.x, S.p.z); if (st) out.push({ x: st.x, z: st.z, c: '#ff4040', label: `Bring ${this.follower.name} here` }); }
    return out;
  }
  person(look, pose) {
    const E = this.E, h = new E.Human((x, z) => E.groundAt(x, z)), g = new THREE.Group(); g.add(h.root);
    h.setLook(Object.assign({}, E.S().look, { name: 'Them', extra: 'none', glasses: 'none' }, look)); g.userData.h = h; return g;
  }
  spawn(c) {
    const E = this.E, O = this.objs[c.id] = { meshes: [], people: [] }, y = E.groundAt(c.x, c.z), S = E.S();
    const look = () => ({ frame: Math.random() < 0.5 ? 'f' : 'm', top: pick(['shell', 'puffer', 'hoodie', 'flannel']), topC: pick(['#c03030', '#3a6ab0', '#e0a020', '#2a8a5a', '#8a3a8a']), hat: pick(['cap', 'beanie', 'none']), hatC: '#d0d0c0', legs: pick(['hiking', 'jeans', 'cargo']), pack: 'daypack', packC: '#3a3a3a', hair: pick(['short', 'ponytail', 'bob', 'buzz']), beard: 'none', skin: Math.random() * 7 | 0 });
    if (c.type === 'stuck') {
      const m = E.rigMesh(pick(['trailrunner', 'cruiser80', 'gwagen', 'quattro'])); m.position.set(c.x, y - 0.45, c.z); m.rotation.set(0.12, Math.random() * 6, 0.08); E.scene.add(m); O.meshes.push(m); O.rig = m;
      const p = this.person(look()); p.position.set(c.x + 3, y, c.z + 2); E.scene.add(p); O.people.push(p);
      const p2 = this.person(look()); p2.position.set(c.x + 3.8, y, c.z + 0.8); p2.rotation.y = 2; E.scene.add(p2); O.people.push(p2);
      for (let k = 0; k < 6; k++) E.addSign && E.addSign(c.x + rand(-2, 2), c.z + rand(-3, 3), 'rut', 1);
    } else if (c.type === 'climber' || c.type === 'lost') {
      const p = this.person(Object.assign(look(), c.type === 'lost' ? { top: 'huntvest', topC: '#ff7a1a', hat: 'blaze', hatC: '#ff7a1a', pack: 'hunting' } : { pack: 'none', hat: 'none' }));
      p.position.set(c.x, y, c.z); E.scene.add(p); O.people.push(p); O.vic = p;
      if (c.type === 'climber') { const rope = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.06, 6, 16), new THREE.MeshLambertMaterial({ color: 0x2a8ac0 })); rope.rotation.x = Math.PI / 2; rope.position.set(c.x + 0.9, y + 0.07, c.z + 0.4); E.scene.add(rope); O.meshes.push(rope); }
      O.flare = new THREE.PointLight(0xff3020, 0, 30, 1.6); O.flare.position.set(c.x + 0.5, y + 0.5, c.z); E.scene.add(O.flare); O.meshes.push(O.flare);
    } else if (c.type === 'skier') {
      const g = new THREE.Group(), pole = new THREE.MeshLambertMaterial({ color: 0x2a2a2a });
      for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5), pole); m.position.set(s * 0.3, 0.4, 0); m.rotation.z = s * 0.3; g.add(m); }
      const ski = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 1.7), new THREE.MeshLambertMaterial({ color: 0xd03030 })); ski.position.set(0.8, 0.25, 0.3); ski.rotation.set(0.6, 0.4, 0.2); g.add(ski);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xeef2f6 })); mound.scale.y = 0.4; g.add(mound);
      g.position.set(c.x, y, c.z); E.scene.add(g); O.meshes.push(g);
    } else if (c.type === 'evac') {
      const tent = new THREE.Mesh(new THREE.ConeGeometry(1.6, 1.6, 4), new THREE.MeshLambertMaterial({ color: 0xe0a020 })); tent.position.set(c.x, y + 0.8, c.z); tent.rotation.y = 0.78; E.scene.add(tent); O.meshes.push(tent);
      for (let k = 0; k < 3; k++) { const p = this.person(Object.assign(look(), k === 2 ? { height: 0.7 } : {})); p.position.set(c.x + 2 + k, y, c.z + 2 - k * 0.5); p.rotation.y = rand(0, 6); E.scene.add(p); O.people.push(p); }
    }
  }
  despawn(c) { const O = this.objs[c.id]; if (!O) return; for (const m of O.meshes) this.E.scene.remove(m); for (const p of O.people) this.E.scene.remove(p); delete this.objs[c.id]; }
  callTick(c, dt) {
    const O = this.objs[c.id], E = this.E, S = E.S(); if (!O) return;
    const near = Math.hypot(S.p.x - c.x, S.p.z - c.z) < 120;
    for (const p of O.people) if (p.visible && near) p.userData.h.update(dt, { moving: false, tool: -1, seat: (c.type === 'climber' || c.type === 'lost') && c.stage === 'open' ? 'boat' : null });
    if (O.flare) O.flare.intensity = c.stage === 'open' && E.dayK() < 0.35 ? 18 + Math.sin(performance.now() / 70) * 6 : 0; if (O.flare) O.flare.visible = O.flare.intensity > 0;
    if (c.type === 'lost' && c.stage === 'open' && E.dayK() < 0.35 && Math.random() < dt * 0.4 && Math.hypot(S.p.x - c.x, S.p.z - c.z) < 220) E.whistle(c.x, c.z);
    if (c.type === 'skier' && c.stage === 'open') {
      const dd = Math.hypot(S.p.x - c.x, S.p.z - c.z); this.beepT = (this.beepT || 0) - dt;
      if (dd < 110 && this.beepT <= 0) { this.beepT = clamp(dd / 40, 0.12, 2); E.beep(dd); }
      if (dd < 40 && !c.found) { c.found = true; E.toast('The beacon is screaming. They\'re close: look for the poles.'); }
    }
    if (c.anim) { c.anim.t += dt; c.anim.fn(c.anim.t, dt); }
  }
  interactions(out, d) {
    const E = this.E, S = E.S();
    if (this.fire && this.F_near < 14 && !S.inTruck) out.push({ d: 0.25, label: 'Dig a fire line here (shovel)', fn: () => this.fireLine() });
    for (const c of this.H.calls) {
      if (c.stage !== 'open' || !this.objs[c.id]) continue;
      const dd = d(c.x, c.z);
      if (c.type === 'stuck' && dd < 9) out.push({ d: 0.2, label: 'Recover their vehicle', fn: () => this.recover(c) });
      if ((c.type === 'climber' || c.type === 'lost') && dd < 2.8) out.push({ d: 0.2, label: c.type === 'climber' ? 'Splint the climber\'s ankle' : 'Help the hunter', fn: () => this.treat(c) });
      if (c.type === 'skier' && dd < 2.8) out.push({ d: 0.2, label: 'Dig the skier out', fn: () => this.digSkier(c) });
      if (c.type === 'evac' && dd < 6) out.push({ d: 0.2, label: 'Tell the campers to evacuate', fn: () => this.evac(c) });
    }
  }
  pay(c, cash, rep, why) {
    const E = this.E, S = E.S(); S.cash += cash; E.CAR.addRep(rep); E.CAR.xp('survival', 40); S.log.rescues = (S.log.rescues || 0) + 1; c.stage = 'done'; this.H.done++;
    E.card('Rescue complete', `${why} · +${E.money(cash)}`, 'star'); E.sfx.jingle([523, 659, 784, 1046]);
    E.PHN.msg('Dispatch', `${why}. Good work out there. ${E.money(cash)} has been paid to your account.`);
    E.PHN.feedPost('County Search & Rescue', `Thanks to our volunteer ranger for ${why.toLowerCase()} today. ${pick(['Carry a beacon, tell someone your plan.', 'Know before you go.', 'Pack the ten essentials.'])}`);
  }
  recover(c) {
    const E = this.E, S = E.S(), v = E.rigPos(), O = this.objs[c.id], dv = Math.hypot(v.x - c.x, v.z - c.z), winch = E.hasWinch(), strap = (S.inv.strap || 0) > 0;
    if (dv > 16) { E.toast('Bring your rig within 15 m to pull them out.'); return; }
    if (!winch && !strap) { E.toast('You need a winch or a recovery strap (Mercer Hardware sells straps).'); return; }
    c.stage = 'work'; E.toast(winch ? 'You rig the winch line to their recovery point and spool in…' : 'You hook up the strap and give it a steady pull…');
    E.sfx.jingle([220, 247]);
    const r = O.rig, x0 = r.position.x, z0 = r.position.z, y0 = r.position.y, dx = (v.x - x0) / dv, dz = (v.z - z0) / dv;
    c.anim = { t: 0, fn: (t) => {
      const k = Math.min(1, t / 4); r.position.set(x0 + dx * 5 * k, lerp(y0, E.groundAt(x0 + dx * 5 * k, z0 + dz * 5 * k), k), z0 + dz * 5 * k); r.rotation.x = lerp(0.12, 0, k); r.rotation.z = lerp(0.08, 0, k);
      if (t > 4.2 && c.stage === 'work') { for (const p of O.people) p.visible = false; this.pay(c, 320, 6, 'Recovered a stuck vehicle'); }
      if (t > 4.2) { const q = (t - 4.2) * 6; r.position.x += Math.sin(r.rotation.y) * q * 0.02; r.position.z += Math.cos(r.rotation.y) * q * 0.02; r.position.y = E.groundAt(r.position.x, r.position.z); }
      if (t > 14) { c.anim = null; this.despawn(c); }
    } };
  }
  treat(c) {
    const E = this.E, S = E.S(), kit = (S.inv.firstaid || 0) > 0;
    if (kit) S.inv.firstaid--;
    c.stage = 'follow'; c.found = true;
    E.toast(c.type === 'climber' ? (kit ? 'You splint the ankle and give them something for the pain. They can hobble with your help.' : 'No kit: you splint it with a trekking pole and tape. It\'ll be a slow walk out.') : (kit ? 'Cold and dehydrated, but OK. Water, a space blanket, and they can walk.' : 'Dehydrated and shivering. You give them your jacket. Let\'s get them out.'));
    this.startFollow(c, c.type === 'climber' ? 'the climber' : 'the hunter', kit ? 2.4 : 1.2);
  }
  digSkier(c) {
    const E = this.E; c.stage = 'work';
    const go = () => { c.stage = 'follow'; E.toast('You find a hand, then a face. They gasp for air: alive!'); this.startFollow(c, 'the skier', 1.8); const O = this.objs[c.id]; if (O) for (const m of O.meshes) m.visible = false; };
    E.MG && E.MG.run ? E.MG.run('panning', { title: 'Dig them out' }).then(go, go) : go();
  }
  evac(c) {
    const E = this.E, O = this.objs[c.id]; c.stage = 'work';
    E.toast('“Fire? Oh God. Kids, in the car, now!” They leave everything and go.');
    c.anim = { t: 0, fn: (t) => { if (O) { O.meshes[0].scale.y = Math.max(0.05, 1 - t); for (const p of O.people) { p.position.x += dt0 * 2.5; p.userData.h.update(dt0, { moving: true, tool: -1 }); if (t > 6) p.visible = false; } } if (t > 6 && c.stage === 'work') { this.pay(c, 380, 8, 'Evacuated a family ahead of the fire'); c.anim = null; this.despawn(c); } } };
    const dt0 = 1 / 60;
  }
  // the rescued walk behind you; they climb into your rig; you deliver them to a station or into town
  startFollow(c, name, sp) {
    const O = this.objs[c.id]; const p = O.vic; O.people.splice(O.people.indexOf(p), 1);
    this.follower = { c, name, p, sp, x: p.position.x, z: p.position.z, inRig: false };
    this.E.toast(`Bring ${name} to the nearest station or into Juniper Flats. They'll ride in your rig.`);
  }
  followTick(dt) {
    const E = this.E, S = E.S(), F = this.follower, p = F.p;
    if (S.inTruck) {
      const v = E.rigPos();
      if (!F.inRig && Math.hypot(v.x - F.x, v.z - F.z) < 10) { F.inRig = true; p.visible = false; E.toast(`${cap(F.name)} climbs into the passenger seat.`); }
      if (F.inRig) { F.x = v.x; F.z = v.z; }
    } else {
      if (F.inRig) { F.inRig = false; p.visible = true; const v = E.rigPos(); F.x = v.x + 1.5; F.z = v.z; }
      const dx = S.p.x - F.x, dz = S.p.z - F.z, d = Math.hypot(dx, dz);
      if (d > 2.4) { const k = Math.min(1, F.sp * dt * (d > 10 ? 1.4 : 1) / d); F.x += dx * k; F.z += dz * k; p.rotation.y = Math.atan2(dx, dz); }
      p.position.set(F.x, E.groundAt(F.x, F.z), F.z); p.userData.h.update(dt, { moving: d > 2.4, tool: -1 });
    }
    const st = E.nearestStation(F.x, F.z);
    if (st && Math.hypot(F.x - st.x, F.z - st.z) < 40) {
      E.scene.remove(p); const c = F.c; this.follower = null; this.despawn(c);
      const pay = { climber: 450, lost: 400, skier: 600 }[c.type] || 350;
      this.pay(c, pay, 10, { climber: 'Carried out an injured climber', lost: 'Found an overdue hunter', skier: 'Dug out an avalanche victim' }[c.type] || 'Completed a rescue');
    }
  }
  status() { return this.follower ? `Escorting ${this.follower.name}` : ''; }
}
function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
