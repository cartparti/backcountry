// dogs.js: a companion dog. The body is a fauna.js agent (so it walks, trots and gallops like everything else);
// this file is its brain. It follows, ranges, tracks wounded game and lost hikers, points upland birds, retrieves
// what you shoot (labs swim for ducks), growls at predators, and rides in the rig.
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const BREEDS = {
  lab: { sp: 'dog_lab', name: 'Labrador retriever', price: 600, track: 0.6, point: 0.3, retrieve: 1, guard: 0.4, swim: true, range: 160, desc: 'The all-rounder. Lives for the water: swims out for ducks and geese and fetches everything you drop.' },
  gsp: { sp: 'dog_gsp', name: 'German shorthaired pointer', price: 850, track: 0.75, point: 1, retrieve: 0.8, guard: 0.4, range: 200, desc: 'A bird dog. Ranges wide, locks up on grouse, chukar and quail so you can walk in for the flush.' },
  hound: { sp: 'dog_hound', name: 'Bloodhound', price: 750, track: 1, point: 0, retrieve: 0.3, guard: 0.5, range: 420, desc: 'The best nose there is. Follows a cold blood trail or a lost hiker’s scent for hundreds of metres.' },
  heeler: { sp: 'dog_heeler', name: 'Blue heeler', price: 500, track: 0.5, point: 0.2, retrieve: 0.5, guard: 1, range: 150, desc: 'Tough, smart and watchful. Hears predators long before you do, and never lets anything sneak up on camp.' },
  karelian: { sp: 'dog_karelian', name: 'Karelian bear dog', price: 1200, track: 0.6, point: 0, retrieve: 0.3, guard: 1, bear: true, range: 180, desc: 'Bred to face bears. Bays them up and drives them off, and makes cougars think twice about following you.' },
};
const CMDS = { heel: 'Heel', hunt: 'Hunt', stay: 'Stay' };

export class Dogs {
  constructor(E) { this.E = E; this.a = null; this.goal = null; this.barkT = 0; this.alertT = 0; this.think = 0; this.msgT = {}; }
  get D() { return this.E.S().dog || null; }
  get on() { return !!(this.D && this.a); }
  buy(breed, name) {
    const S = this.E.S(), B = BREEDS[breed]; if (!B) return;
    if (S.cash < B.price) { this.E.toast('Not enough cash.'); return; }
    S.cash -= B.price; this.despawn();
    S.dog = { breed, name: (name || '').trim().slice(0, 16) || { lab: 'Duke', gsp: 'Sadie', hound: 'Blue', heeler: 'Rusty', karelian: 'Koda' }[breed], bond: 40, food: 80, cmd: 'hunt', finds: 0, retrieves: 0, days: 0 };
    this.E.card(`Meet ${S.dog.name}`, `${B.name}. Press ${this.E.key('dog')} to switch between Heel, Hunt and Stay.`, 'paw'); this.E.jingle([523, 659, 784]);
    this.spawn();
  }
  spawn() {
    const D = this.D, FA = this.E.FA(); if (!D || !FA || this.a) return;
    const P = this.E.pos(), a = FA.spawnAt(BREEDS[D.breed].sp, P.x - Math.sin(P.face) * 2 + 1, P.z - Math.cos(P.face) * 2, { state: 'ctl', t: 1e9, ctlSpd: 0 });
    if (!a) return; a.h = P.face; this.a = a; this.state = 'follow'; this.goal = null;
  }
  despawn() { const FA = this.E.FA(); if (this.a && FA) FA.remove(this.a); this.a = null; }
  command(c) {
    const D = this.D; if (!D) return;
    D.cmd = c || (D.cmd === 'heel' ? 'hunt' : D.cmd === 'hunt' ? 'stay' : 'heel');
    if (D.cmd === 'stay' && this.a) this.stayAt = { x: this.a.x, z: this.a.z };
    this.E.toast(`${D.name}: ${CMDS[D.cmd]}.`); this.E.whistle(); this.goal = null;
  }
  pet() { const D = this.D; if (!D) return; D.bond = Math.min(100, D.bond + 6); if (this.a) this.a.sit = 1.2; this.E.sound('whine'); this.E.toast(`${D.name} leans into you, tail going. Bond ${Math.round(D.bond)}.`); }
  feed() {
    const D = this.D, S = this.E.S(); if (!D) return;
    if (S.inv.kibble > 0) S.inv.kibble--; else if (S.inv.venison > 0) S.inv.venison--; else { this.E.toast(`Nothing to feed ${D.name}. Buy kibble at a counter, or share raw meat.`); return; }
    D.food = 100; D.bond = Math.min(100, D.bond + 4); this.E.toast(`${D.name} wolfs it down.`);
  }
  // the brain, a few times a second; steering every frame
  update(dt, P) {
    const D = this.D, E = this.E; if (!D) { if (this.a) this.despawn(); return; }
    if (!this.a || !E.FA().list.includes(this.a)) { this.a = null; this.spawn(); if (!this.a) return; }
    const a = this.a, B = BREEDS[D.breed];
    D.food = Math.max(0, D.food - dt * 100 / (E.daySeconds() * 1.5));
    if (D.food < 15) this.say('hungry', `${D.name} is hungry. Feed them from your pack (Dog tab).`);
    if (a.sit) a.sit = Math.max(0, a.sit - dt);
    // in the rig: rides along out of sight, hops out beside you
    if (P.inTruck) { a.mesh.visible = false; a.x = P.vx; a.z = P.vz; a.y = E.ground(a.x, a.z); a.ctlSpd = 0; this.wasIn = true; return; }
    if (this.wasIn) { this.wasIn = false; a.mesh.visible = true; a.x = P.x + Math.cos(P.face) * 1.5; a.z = P.z - Math.sin(P.face) * 1.5; a.y = E.ground(a.x, a.z); }
    a.mesh.visible = true;
    const dP = Math.hypot(a.x - P.x, a.z - P.z);
    if (dP > 120) { a.x = P.x - Math.sin(P.face) * 3; a.z = P.z - Math.cos(P.face) * 3; a.y = E.ground(a.x, a.z); } // never lost for long
    this.think -= dt; if (this.think <= 0) { this.think = 0.3; this.decide(P, B, dP); }
    this.barkT -= dt;
    // steer to the goal
    const g = this.goal; let spd = 0, sit = false;
    if (g) {
      const gx = g.x - a.x, gz = g.z - a.z, gd = Math.hypot(gx, gz);
      if (gd > (g.r || 1.2)) { a.h = Math.atan2(gx, gz); spd = clamp(gd * (g.fast ? 2.2 : 1.4), 0.6, g.fast ? BREEDS[D.breed].swim ? 11 : 12 : 6); if (gd < 3 && !g.fast) spd = Math.min(spd, Math.max(1.2, P.speed)); }
      else { sit = !!g.sit; if (g.face) a.h = Math.atan2(g.face.x - a.x, g.face.z - a.z); }
    }
    a.ctlSpd = spd; a.swim = B.swim || this.state === 'retrieve'; a.point = this.state === 'point'; if (sit && !a.sit) a.sit = 0.5;
    a.state = 'ctl'; a.t = 1e9;
  }
  say(k, msg) { const n = performance.now(); if ((this.msgT[k] || 0) > n) return; this.msgT[k] = n + 60000; this.E.toast(msg); }
  bark(kind = 'bark') { if (this.barkT > 0) return; this.barkT = kind === 'bay' ? 2.5 : 1.4; this.E.sound(kind, this.a.x, this.a.z); }
  decide(P, B, dP) {
    const D = this.D, E = this.E, a = this.a, FA = E.FA(), obey = D.bond > 25 || Math.random() < 0.8;
    const behind = { x: P.x - Math.sin(P.face) * 2.2 + Math.cos(P.face) * 0.9, z: P.z - Math.cos(P.face) * 2.2 - Math.sin(P.face) * 0.9, r: 1.2 };
    // a retrieve in progress always wins
    if (this.state === 'retrieve' && this.fetch) {
      const f = this.fetch;
      if (!f.carried) { if (!FA.list.includes(f.a)) { this.fetch = null; this.state = 'follow'; return; } this.goal = { x: f.a.x, z: f.a.z, fast: true, r: 0.9 }; if (Math.hypot(f.a.x - a.x, f.a.z - a.z) < 1.2) { f.carried = true; f.a.mesh.visible = false; } return; }
      this.goal = { x: P.x, z: P.z, fast: true, r: 1.6 };
      f.a.x = a.x; f.a.z = a.z;
      if (dP < 2) { f.a.mesh.visible = true; D.retrieves++; D.bond = Math.min(100, D.bond + 2); this.fetch = null; this.state = 'follow'; E.toast(`${D.name} drops the ${f.a.sp.name.toLowerCase()} at your feet.`); E.retrieved(f.a); }
      return;
    }
    if (D.cmd === 'stay' && obey) { const s = this.stayAt || { x: a.x, z: a.z }; this.goal = { x: s.x, z: s.z, sit: true, r: 0.8, face: P }; this.state = 'stay'; return; }
    // predators: growl and bark, the bear dog goes after bears
    const pred = FA.nearest(a.x, a.z, 60 + B.guard * 50, o => o.sp.danger === 'charge' || o.sp.danger === 'pounce' || o.sp.b === 'pack' || o.feed);
    if (pred) {
      const pd = Math.hypot(pred.x - P.x, pred.z - P.z);
      this.bark(B.bear ? 'bay' : 'bark');
      if (!pred.dogSeen) { pred.dogSeen = 1; E.toast(`${D.name} ${B.guard >= 1 ? 'goes rigid, hackles up, staring at' : 'growls at'} something ${Math.round(pd)} m off: a ${pred.sp.name.toLowerCase()}.`); E.ping(pred.x, pred.z); }
      if (B.bear && (pred.sp.id === 'bear' || pred.sp.id === 'grizzly' || pred.sp.id === 'cougar') && pd < 60) {
        this.state = 'bay'; this.goal = { x: pred.x + Math.sin(a.h) * -4, z: pred.z + Math.cos(a.h) * -4, fast: true, r: 4 };
        this.bayT = (this.bayT || 0) + 0.3;
        if (this.bayT > 2.5) { this.bayT = 0; if (Math.random() < (pred.sp.id === 'grizzly' ? 0.6 : 0.85)) { FA.startle(pred, a.x, a.z, true); E.toast(`${D.name} bays the ${pred.sp.name.toLowerCase()} and runs it off!`); E.hazed(pred, 'dog'); D.bond = Math.min(100, D.bond + 5); } }
        return;
      }
      if (D.cmd !== 'hunt' || pd < 30) { this.goal = { x: P.x + (pred.x - P.x) / pd * 2, z: P.z + (pred.z - P.z) / pd * 2, r: 1, face: pred }; this.state = 'guard'; return; }
    }
    if (D.cmd === 'heel' && obey) { this.goal = behind; this.state = 'follow'; return; }
    // hunting: find wounded game or a lost hiker, point birds, fetch what's down
    const down = FA.list.find(o => o.state === 'dead' && !o.fetched && o.sp.m.p === 'bird' && o.byPlayer && Math.hypot(o.x - P.x, o.z - P.z) < 120);
    if (down && B.retrieve > 0.25) { down.fetched = true; this.fetch = { a: down }; this.state = 'retrieve'; E.toast(`${D.name}! Fetch!`); this.bark(); return; }
    const lost = E.lostTargets().filter(t => Math.hypot(t.x - P.x, t.z - P.z) < B.range).sort((u, v) => Math.hypot(u.x - P.x, u.z - P.z) - Math.hypot(v.x - P.x, v.z - P.z))[0];
    if (lost && B.track > 0.4) {
      const ld = Math.hypot(lost.x - a.x, lost.z - a.z);
      if (ld < 5) { this.bark(D.breed === 'hound' ? 'bay' : 'bark'); this.goal = { x: lost.x, z: lost.z, r: 2.5, sit: true, face: lost }; if (!lost.found) { lost.found = 1; D.finds++; E.toast(`${D.name} found the ${lost.label}! Follow the barking.`); E.ping(lost.x, lost.z); } this.state = 'found'; return; }
      // lead the way, but never more than ~25 m ahead of you
      const lead = Math.min(ld, 25 + 10 * B.track), dirx = (lost.x - P.x), dirz = (lost.z - P.z), dl = Math.hypot(dirx, dirz) || 1;
      const tx = P.x + dirx / dl * lead, tz = P.z + dirz / dl * lead;
      this.goal = { x: tx, z: tz, r: 2, fast: Math.hypot(tx - a.x, tz - a.z) > 8 }; this.state = 'track';
      if (Math.random() < 0.08) this.bark(D.breed === 'hound' ? 'bay' : 'bark');
      if (!lost.told) { lost.told = 1; E.toast(`${D.name} has their nose down. They’ve picked up the ${lost.label}’s trail.`); }
      return;
    }
    if (B.point > 0.25) {
      const bird = FA.nearest(a.x, a.z, 22 + 18 * B.point, o => o.sp.b === 'fowl' && o.state !== 'flush' && o.state !== 'land' && !o.alt);
      if (bird) {
        const bd = Math.hypot(bird.x - a.x, bird.z - a.z);
        bird.held = 1;
        if (bd > 6) { this.goal = { x: bird.x - (bird.x - a.x) / bd * 5, z: bird.z - (bird.z - a.z) / bd * 5, r: 0.8 }; this.state = 'cast'; }
        else { this.goal = { x: a.x, z: a.z, r: 99, face: bird }; this.state = 'point'; if (!bird.pointed) { bird.pointed = 1; E.toast(`${D.name} is on point! Walk in past them to flush the ${bird.sp.name.toLowerCase()}.`); } }
        return;
      }
    }
    // range out ahead and quarter back and forth, then check in
    if (!this.roam || Math.hypot(this.roam.x - a.x, this.roam.z - a.z) < 2 || Math.random() < 0.02) {
      const ang = P.face + rand(-1.2, 1.2), d = rand(8, 18 + B.point * 14);
      this.roam = { x: P.x + Math.sin(ang) * d, z: P.z + Math.cos(ang) * d, r: 1.5 };
    }
    this.goal = dP > 35 ? { x: P.x, z: P.z, fast: true, r: 3 } : this.roam; this.state = 'roam';
  }
  // the Dog tab
  render(body, ctx) {
    const D = this.D, S = this.E.S();
    let h = '';
    if (D) {
      const B = BREEDS[D.breed];
      h += `<div class="optic on"><div><b>${esc(D.name)}</b><small>${esc(B.name)} · ${esc(CMDS[D.cmd])}</small>
        <small class="gstats"><span>Bond <i class="gbar"><i style="width:${Math.round(D.bond)}%"></i></i></span><span>Fed <i class="gbar"><i style="width:${Math.round(D.food)}%"></i></i></span></small>
        <small>${D.finds} finds · ${D.retrieves} retrieves</small></div>
        <div class="gbtns"><button class="btn" data-dc="heel">Heel</button><button class="btn" data-dc="hunt">Hunt</button><button class="btn" data-dc="stay">Stay</button></div></div>
        <div class="row"><button class="btn" id="dPet">Pet ${esc(D.name)}</button><button class="btn" id="dFeed">Feed (${S.inv.kibble || 0} kibble · ${S.inv.venison} meat)</button><button class="btn" id="dKib" ${ctx.shop && S.cash >= 15 ? '' : 'disabled'}>Buy kibble ×5 · $15</button></div>
        <p class="note">${esc(B.desc)} ${D.name} rides in the rig with you. Use <b>${esc(this.E.key('dog'))}</b> to switch commands.</p>`;
    }
    h += `<h3>${D ? 'The kennel' : 'Get a dog'}</h3>` + (ctx.kennel ? '' : '<p class="warn">Dogs are sold at the kennel at your homestead in Cedar Hollow.</p>') +
      Object.entries(BREEDS).map(([id, B]) => `<div class="optic"><div><b>${esc(B.name)}</b><small>${esc(B.desc)}</small>
        <small class="gstats"><span>Nose <i class="gbar"><i style="width:${B.track * 100}%"></i></i></span><span>Birds <i class="gbar"><i style="width:${Math.max(B.point, B.retrieve) * 100}%"></i></i></span><span>Guard <i class="gbar"><i style="width:${B.guard * 100}%"></i></i></span></small></div>
        <div class="gbtns">${D && D.breed === id ? '<span class="tag">Yours</span>' : `<button class="btn hot" data-dbuy="${id}" ${ctx.kennel && S.cash >= B.price ? '' : 'disabled'}>${D ? 'Swap · ' : ''}$${B.price}</button>`}</div></div>`).join('') +
      (ctx.kennel ? `<div class="row"><label class="dname">Name <input id="dName" maxlength="16" placeholder="Name your dog" value=""></label></div>` : '');
    body.innerHTML = h;
    const on = (id, fn) => { const el = body.querySelector('#' + id); if (el) el.onclick = () => { fn(); ctx.rerender(); }; };
    on('dPet', () => this.pet()); on('dFeed', () => this.feed()); on('dKib', () => { S.cash -= 15; S.inv.kibble = (S.inv.kibble || 0) + 5; });
    body.querySelectorAll('[data-dc]').forEach(b => b.onclick = () => { this.command(b.dataset.dc); ctx.rerender(); });
    body.querySelectorAll('[data-dbuy]').forEach(b => b.onclick = () => { const n = body.querySelector('#dName'); this.buy(b.dataset.dbuy, n && n.value); ctx.rerender(); });
  }
}
