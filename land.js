// land.js: buy a ruin, rebuild it, run your land.
//  · The county land office in Juniper Flats sells the deeds to old homesteads and ghost-town buildings.
//  · Rebuild them stage by stage with lumber, roofing and hardware from Mercer's: sill logs and floor,
//    walls, roof, then the door, windows, stove and porch. Each stage takes a long day of work.
//  · A finished place is yours: bunk there, stash meat and trophies, fast-travel between your properties,
//    and rent it out to hunters and river parties for steady income.
//  · Back home: plant food plots, put in a water guzzler, fence the plots. Over the seasons more game
//    comes to Cedar Hollow, and bigger.
import * as THREE from 'three';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];

export const DEEDS = {
  homestead: { price: 4000, rent: 90, blurb: '160 acres of sage flat with a creek and the shell of a settler cabin.' },
  snowcabin: { price: 5500, rent: 140, blurb: 'A miner\'s cabin under the peaks. Skiers and elk hunters will pay for it.' },
  ghost1: { price: 7000, rent: 170, blurb: 'The best lot on Silver Reef\'s old main street. Ghost-town tourists love it.' },
  ghost2: { price: 4500, rent: 110, blurb: 'The old assay office. Thick stone walls, no roof, a lot of history.' },
};
export const STAGES = [
  { name: 'Clear the site and lay the sill logs and floor', need: { lumber: 6, hwkit: 1 }, cash: 0, hours: 6 },
  { name: 'Raise the log walls', need: { lumber: 10, hwkit: 2 }, cash: 0, hours: 8 },
  { name: 'Frame and roof it', need: { lumber: 4, roofing: 4 }, cash: 0, hours: 7 },
  { name: 'Hang the door and windows, set the stove, build the porch', need: { hwkit: 2, lumber: 2 }, cash: 600, hours: 8 },
];
const MATS = { lumber: ['Lumber bundle', 40, 'Rough-sawn logs and planks'], roofing: ['Metal roofing', 60, 'A bundle of standing-seam panels'], hwkit: ['Hardware kit', 35, 'Spikes, hinges, bolts, chinking'], fence: ['Fence roll', 45, 'Wire and T-posts, 60 m'], seed: ['Food plot seed', 25, 'Clover, alfalfa and chicory mix'], tank: ['Water guzzler tank', 220, '1,800 litre tank and drinker'] };
// habitat sites around the cabin (local to HOME.at)
const SITES = [
  { id: 'plotA', kind: 'plot', x: 46, z: 26, r: 9, name: 'North food plot' },
  { id: 'plotB', kind: 'plot', x: -44, z: 34, r: 8, name: 'Creek food plot' },
  { id: 'guzzler', kind: 'tank', x: 58, z: -6, name: 'Water guzzler' },
];

export class Land {
  constructor(E) {
    this.E = E;
    this.objs = {}; this.hab = {}; this.visitT = 30;
  }  get L() { const S = this.E.S(); if (!S.land || !S.land.own) S.land = Object.assign({ own: {}, hab: {}, rentT: S.day }, S.land || {}); for (const k of Object.keys(MATS)) S.inv[k] = S.inv[k] || 0; return S.land; }

  // ---------------------------------------------------------------- the world: replace ruins with whatever stage you've reached
  build() {
    const E = this.E;
    for (const id of Object.keys(this.L.own)) this.show(id);
    this.habitat();
    this.built = true;
  }
  show(id) {
    const E = this.E, A = E.area(id), o = this.L.own[id]; if (!A || !o) return;
    if (o.stage <= 0) return; // still the ruin until you start work
    if (A.mesh) A.mesh.visible = false;
    if (this.objs[id]) E.scene.remove(this.objs[id]);
    const g = E.makeBuilding('restored', { stage: o.stage, seed: A.x * 3, logC: A.region === 'silver' ? '#9a7a5a' : A.region === 'wasatch' ? '#7a5034' : '#8a5a34' }, E.BMAT());
    g.position.set(A.x, (A.by ?? E.groundAt(A.x, A.z)) + 0.02, A.z); g.rotation.y = A.rot || 0; E.scene.add(g); E.BLDS.push(g); this.objs[id] = g;
    if (o.stage >= 4 && !o.lit) { o.lit = true; }
  }
  habitat() {
    const E = this.E, H = E.home(); if (!H) return;
    for (const s of SITES) {
      const st = this.L.hab[s.id]; if (!st) continue;
      const x = H.x + s.x, z = H.z + s.z, y = E.groundAt(x, z);
      if (this.hab[s.id]) E.scene.remove(this.hab[s.id]);
      const g = new THREE.Group();
      if (s.kind === 'plot') {
        const grow = clamp((E.S().day - st.day) / 3, 0.1, 1), col = new THREE.Color(0x6a5a3a).lerp(new THREE.Color(0x5a9a3a), grow);
        const soil = new THREE.Mesh(new THREE.CircleGeometry(s.r, 24).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: col, polygonOffset: true, polygonOffsetFactor: -2 })); soil.position.y = 0.06; g.add(soil);
        if (grow > 0.3) { const leaf = new THREE.MeshLambertMaterial({ color: 0x6aaa44 }), n = Math.round(120 * grow), geo = new THREE.ConeGeometry(0.12, 0.35 * grow, 4); const im = new THREE.InstancedMesh(geo, leaf, n), d = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * s.r * 0.95; d.position.set(Math.sin(a) * r, E.groundAt(x + Math.sin(a) * r, z + Math.cos(a) * r) - y + 0.15, Math.cos(a) * r); d.rotation.y = a; d.updateMatrix(); im.setMatrixAt(i, d.matrix); } g.add(im); }
        if (st.fence) { const post = new THREE.MeshLambertMaterial({ color: 0x5a5a5a }), wire = new THREE.LineBasicMaterial({ color: 0x9a9a9a }), pts = []; for (let i = 0; i <= 20; i++) { const a = i / 20 * 6.283, px = Math.sin(a) * (s.r + 1.2), pz = Math.cos(a) * (s.r + 1.2), py = E.groundAt(x + px, z + pz) - y; if (i < 20) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.3, 0.06), post); p.position.set(px, py + 0.65, pz); g.add(p); } pts.push(new THREE.Vector3(px, py + 1.1, pz)); } g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wire)); g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(p => p.clone().setY(p.y - 0.5))), wire)); }
      } else {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.3, 18), new THREE.MeshLambertMaterial({ color: 0x3a5a3a })); tank.position.y = 0.65; tank.castShadow = true;
        const trough = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 0.8), new THREE.MeshLambertMaterial({ color: 0x8a8a88 })); trough.position.set(0, 0.18, 1.8);
        const water = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.6).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a7a9a })); water.position.set(0, 0.33, 1.8);
        g.add(tank, trough, water);
      }
      g.position.set(x, y, z); E.scene.add(g); this.hab[s.id] = g;
    }
  }
  habScore() { const h = this.L.hab, S = this.E.S(); let k = 0; for (const s of SITES) { const st = h[s.id]; if (!st) continue; if (s.kind === 'plot') k += clamp((S.day - st.day) / 3, 0, 1) * (st.fence ? 1.3 : 0.8); else k += 1; } return k; }
  // ---------------------------------------------------------------- tick: rent and wildlife at home
  update(dt) {
    const E = this.E, S = E.S(), L = this.L; if (!this.built && E.ready()) this.build();
    // rent comes in each morning from finished places
    if (S.day > L.rentT) {
      const days = Math.min(7, S.day - L.rentT); L.rentT = S.day; let sum = 0;
      for (const [id, o] of Object.entries(L.own)) if (o.stage >= 4 && o.rentOut && !o.stayed) { const r = Math.round(DEEDS[id].rent * days * rand(0.6, 1.3)); sum += r; o.earned = (o.earned || 0) + r; }
      for (const o of Object.values(L.own)) o.stayed = false;
      if (sum) { S.cash += sum; E.PHN.msg('Backcountry Stays', `${pick(['A party of elk hunters', 'A family from Salt Lake', 'River guides', 'Two photographers', 'A honeymoon couple'])} checked out. Rental income: ${E.money(sum)}.`); }
      // regrow the plots in the world
      if (Object.keys(L.hab).length) this.habitat();
    }
    // the home herd: more and bigger animals the better the habitat
    const H = E.home(); if (!H || E.regionAt(S.p.x, S.p.z).id !== 'home') return;
    const sc = this.habScore(); if (sc <= 0) return;
    this.visitT -= dt;
    if (this.visitT <= 0) {
      this.visitT = rand(120, 200) / (0.6 + sc * 0.3);
      const dusk = E.hour() > 17 || E.hour() < 8, s = pick(SITES.filter(q => q.kind === 'plot' && L.hab[q.id])); if (!s || !dusk) return;
      const x = H.x + s.x + rand(-20, 20), z = H.z + s.z + rand(-20, 20);
      if (Math.random() < 0.35 + sc * 0.1) E.spawnTrophy(Math.random() < 0.25 ? 'elk' : 'deer', x, z, clamp(0.55 + sc * 0.12 + (S.day - (L.hab[s.id].day || 0)) / 80, 0.5, 0.97));
      else E.spawnFauna(Math.random() < 0.3 ? 'elk' : 'deer', x, z, Math.round(2 + sc));
      if (!this.visitMsg) { this.visitMsg = true; E.toast('Deer are working your food plot at the edge of light.'); }
    }
  }
  // ---------------------------------------------------------------- prompts
  interactions(out, d) {
    const E = this.E, S = E.S(), L = this.L; if (S.inTruck) return;
    for (const [id, o] of Object.entries(L.own)) {
      const A = E.area(id); if (!A || d(A.x, A.z) > 12) continue;
      if (o.stage < 4) out.push({ d: 0.3, label: `Work on ${A.name}: ${STAGES[o.stage].name.toLowerCase()}`, fn: () => this.work(id) });
      else {
        out.push({ d: 0.35, label: `Bunk at ${A.name} tonight`, fn: () => { o.stayed = true; E.sleep(); } });
        out.push({ d: 0.45, label: 'Open your stash', fn: () => this.stash(id) });
        out.push({ d: 0.55, label: o.rentOut ? 'Stop renting it out' : 'Rent it out to guests', fn: () => { o.rentOut = !o.rentOut; E.toast(o.rentOut ? `Listed on Backcountry Stays: about ${E.money(DEEDS[id].rent)} a night when you're not using it.` : 'Unlisted. It\'s all yours.'); } });
        const others = Object.entries(L.own).filter(([k, q]) => k !== id && q.stage >= 4);
        if (others.length || E.home()) out.push({ d: 0.6, label: 'Travel to another of your places', fn: () => this.travel(id) });
      }
    }
    const H = E.home();
    if (H && E.regionAt(S.p.x, S.p.z).id === 'home') for (const s of SITES) {
      const x = H.x + s.x, z = H.z + s.z; if (d(x, z) > (s.r || 3) + 3) continue;
      const st = L.hab[s.id];
      if (s.kind === 'plot' && !st) out.push({ d: 0.3, label: `Plant the ${s.name.toLowerCase()} (2 seed)`, fn: () => { if (S.inv.seed < 2) return E.toast('You need 2 bags of seed from Mercer Hardware.'); S.inv.seed -= 2; L.hab[s.id] = { day: S.day }; E.passTime(3); this.habitat(); E.CAR.xp('field', 20); E.toast('You disc the ground and broadcast clover and chicory. Give it a few days.'); } });
      if (s.kind === 'plot' && st && !st.fence) out.push({ d: 0.4, label: 'Fence the plot (2 fence rolls)', fn: () => { if (S.inv.fence < 2) return E.toast('You need 2 fence rolls from Mercer Hardware.'); S.inv.fence -= 2; st.fence = true; E.passTime(2); this.habitat(); E.toast('Fenced. The plot will grow lush before the deer can mow it flat.'); } });
      if (s.kind === 'tank' && !st) out.push({ d: 0.3, label: 'Install the water guzzler', fn: () => { if (S.inv.tank < 1) return E.toast('Buy a guzzler tank at Mercer Hardware first.'); S.inv.tank--; L.hab[s.id] = { day: S.day }; E.passTime(3); this.habitat(); E.CAR.xp('field', 20); E.toast('Tank set, drinker levelled. Water brings everything in, in the dry months most of all.'); } });
    }
  }
  markers() {
    const E = this.E, S = E.S(), rid = E.regionAt(S.p.x, S.p.z).id, out = [];
    for (const [id, o] of Object.entries(this.L.own)) { const A = E.area(id); if (A && A.region === rid) out.push({ x: A.x, z: A.z, c: '#ffd76a', label: `${A.name} (${o.stage >= 4 ? 'yours' : `restoring ${o.stage}/4`})` }); }
    const H = E.home(); if (H && rid === 'home') for (const s of SITES) out.push({ x: H.x + s.x, z: H.z + s.z, c: '#7bd389', label: s.name + (this.L.hab[s.id] ? '' : ' (site)'), small: true });
    return out;
  }
  // ---------------------------------------------------------------- work
  work(id) {
    const E = this.E, S = E.S(), o = this.L.own[id], st = STAGES[o.stage], A = E.area(id);
    const miss = Object.entries(st.need).filter(([k, n]) => (S.inv[k] || 0) < n).map(([k, n]) => `${n - (S.inv[k] || 0)} × ${MATS[k][0].toLowerCase()}`);
    const html = `<p><b>Stage ${o.stage + 1} of 4:</b> ${st.name}.</p><table><tr><th>Needs</th><th>You have</th></tr>${Object.entries(st.need).map(([k, n]) => `<tr class="${(S.inv[k] || 0) >= n ? 'you' : ''}"><td>${n} × ${MATS[k][0]}</td><td>${S.inv[k] || 0}</td></tr>`).join('')}${st.cash ? `<tr><td>Glass, stove and fittings</td><td>${E.money(st.cash)}</td></tr>` : ''}</table><p style="color:#9fb09e">About ${st.hours} hours of hard work.</p>`;
    E.dlg.open({ title: A.name, sub: 'Restoration', icon: '🔨', html, actions: [
      { label: 'Get to work', hot: !miss.length, off: !!miss.length || S.cash < st.cash, note: miss.length ? 'Missing: ' + miss.join(', ') : '', fn: () => {
        for (const [k, n] of Object.entries(st.need)) S.inv[k] -= n; S.cash -= st.cash;
        E.passTime(st.hours); o.stage++; E.sfx.dig && E.sfx.dig(); E.CAR.xp('mech', 30); E.CAR.xp('survival', 15);
        for (let i = 0; i < 30; i++) E.dust(A.x + rand(-4, 4), E.groundAt(A.x, A.z), A.z + rand(-4, 4));
        this.show(id);
        if (o.stage >= 4) { E.card(`${A.name} restored`, 'Bunk here, stash gear, travel between your places, or rent it out.', 'star'); E.CAR.addRep(20); E.PHN.feedPost('You', `Finished restoring ${A.name}. Every log by hand. 🪵`); }
        else E.toast(`Stage ${o.stage} done. ${STAGES[o.stage].name}: next.`);
      } },
      { label: 'Not now', fn: () => {} },
    ] });
  }
  stash(id) {
    const E = this.E, S = E.S(), o = this.L.own[id]; o.st = o.st || { venison: 0, hides: 0, antlers: 0, quarters: 0 };
    const row = k => ({ label: `Store 1 ${k}`, note: `stored ${o.st[k]} · carrying ${S.inv[k] || 0}`, off: !(S.inv[k] > 0), keep: true, fn: () => { S.inv[k]--; o.st[k]++; } });
    const take = k => ({ label: `Take 1 ${k}`, off: !(o.st[k] > 0), keep: true, fn: () => { o.st[k]--; S.inv[k] = (S.inv[k] || 0) + 1; } });
    E.dlg.open(() => ({ title: 'Stash', sub: 'A cool cellar: meat keeps here', icon: '📦', html: '<p>Stored meat quarters don\'t spoil.</p>', actions: ['venison', 'quarters', 'hides', 'antlers'].flatMap(k => [row(k), take(k)]).concat([{ label: 'Close', fn: () => {} }]) }));
  }
  travel(from) {
    const E = this.E, L = this.L;
    const dests = Object.entries(L.own).filter(([k, q]) => k !== from && q.stage >= 4).map(([k]) => E.area(k));
    const H = E.home();
    E.dlg.open({ title: 'Your places', icon: '🗺️', html: '<p>Drive to one of your properties. Your rig comes with you.</p>', actions: [
      ...(H ? [{ label: 'Cedar Hollow homestead', fn: () => E.travelPoint('home', H.x + 8, H.z + 30) }] : []),
      ...dests.map(A => ({ label: A.name, fn: () => E.travelPoint(A.region, A.x + 6, A.z + 8) })),
      { label: 'Stay', fn: () => {} } ] });
  }
  // ---------------------------------------------------------------- the land office (via the town)
  office() {
    const E = this.E, S = E.S(), L = this.L, m = E.money;
    const rows = Object.entries(DEEDS).map(([id, D]) => { const A = E.area(id), o = L.own[id]; return `<tr class="${o ? 'you' : ''}"><td><b>${E.esc(A.name)}</b><br><small style="color:#9fb09e">${E.esc(D.blurb)}</small></td><td>${E.esc(E.regionName(A.region))}</td><td>${o ? (o.stage >= 4 ? `Yours · ${m(o.earned || 0)} earned` : `Restoring ${o.stage}/4`) : m(D.price)}</td></tr>`; }).join('');
    E.dlg.open({ title: 'Basin County Land Office', sub: 'Marge Kimball, clerk · deeds and records', icon: '📜', html: `<div class="say">“These old places just need somebody stubborn enough to fix them.”</div><table><tr><th>Property</th><th>Region</th><th>Price</th></tr>${rows}</table><p style="color:#9fb09e;font-size:13px">Materials at Mercer Hardware: lumber, roofing, hardware kits. Four stages to make a ruin a home.</p>`,
      actions: [...Object.entries(DEEDS).filter(([id]) => !L.own[id]).map(([id, D]) => ({ label: `Buy the deed to ${E.area(id).name}`, note: m(D.price), off: S.cash < D.price, fn: () => { S.cash -= D.price; L.own[id] = { stage: 0, day: S.day }; E.card('Deed recorded', `${E.area(id).name} is yours. Head out there with lumber.`, 'star'); E.town && E.town.friend('marge', 10); E.sfx.jingle([523, 659, 784]); } })), { label: 'Close', fn: () => {} }] });
  }
  tip() { const L = this.L, left = Object.keys(DEEDS).filter(id => !L.own[id]); if (!left.length) return "You own every old place in the county, near enough."; const id = pick(left), A = this.E.area(id); return `The ${A.name} deed's been sitting in my drawer for years. ${this.E.money(DEEDS[id].price)} and it's yours. Somebody ought to save it.`; }
  // what Mercer sells for building
  store() { return Object.entries(MATS).map(([k, [name, price, note]]) => ({ label: name, price, note: `${note} · you have ${this.E.S().inv[k] || 0}`, fn: () => { const S = this.E.S(); S.inv[k] = (S.inv[k] || 0) + 1; } })); }
}
