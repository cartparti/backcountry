// photo.js: photo mode (a free camera, lenses, filters, a framing grid, depth of field-ish vignette), the album
// (kept in IndexedDB on this device), subject detection that scores every shot for the photo challenges, and
// trail cameras that keep watching while you're away and develop day and infrared night captures.
import * as THREE from 'three';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const FILTERS = [
  ['none', 'Natural', ''],
  ['golden', 'Golden hour', 'sepia(.25) saturate(1.35) contrast(1.05) brightness(1.04) hue-rotate(-8deg)'],
  ['film', 'Kodachrome', 'contrast(1.18) saturate(1.25) sepia(.12)'],
  ['faded', 'Faded film', 'contrast(.86) saturate(.8) brightness(1.08) sepia(.18)'],
  ['mono', 'Black & white', 'grayscale(1) contrast(1.22)'],
  ['cold', 'High country', 'saturate(.9) hue-rotate(12deg) brightness(1.04) contrast(1.05)'],
  ['vivid', 'Vivid', 'saturate(1.6) contrast(1.12)'],
];
// challenges: a list the album checks every new photo against
export const CHALLENGES = [
  { id: 'bull', name: 'Bugling bull', desc: 'A bull elk filling at least a third of the frame.', test: s => s.some(x => x.id === 'elk' && x.male && x.fill > 0.33), reward: 200 },
  { id: 'night', name: 'Night eyes', desc: 'Any animal photographed after dark.', test: (s, m) => m.night && s.length > 0, reward: 150 },
  { id: 'pred', name: 'Apex', desc: 'A grizzly, wolf or cougar in frame.', test: s => s.some(x => ['grizzly', 'wolf', 'cougar'].includes(x.id)), reward: 400 },
  { id: 'herd', name: 'The herd', desc: 'Five or more animals in one shot.', test: s => s.length >= 5, reward: 180 },
  { id: 'bird', name: 'Birder', desc: 'A sharp shot of a bird: fill at least a fifth of the frame.', test: s => s.some(x => x.bird && x.fill > 0.2 && x.q > 0.5), reward: 160 },
  { id: 'rig', name: 'Rig shot', desc: 'Your rig in frame with an arch, a mesa or the salt in the background.', test: (s, m) => m.rig && ['redcanyon', 'salt', 'silver'].includes(m.region), reward: 120 },
  { id: 'snow', name: 'Winter coat', desc: 'Any big-game animal in falling snow.', test: (s, m) => m.snow && s.some(x => x.big), reward: 180 },
  { id: 'fish', name: 'Grip and grin', desc: 'A photo taken within a minute of landing a fish.', test: (s, m) => m.fish, reward: 100 },
  { id: 'selfie', name: 'Self-portrait', desc: 'You, your dog and a sunset.', test: (s, m) => m.me && m.dog && m.golden, reward: 150 },
  { id: 'rainbow', name: 'End of the rainbow', desc: 'A rainbow after a storm.', test: (s, m) => m.rainbow, reward: 250 },
  { id: 'meteor', name: 'Shooting star', desc: 'Catch a meteor streaking across the night sky.', test: (s, m) => m.meteor, reward: 300 },
  { id: 'milky', name: 'Milky Way', desc: 'The galaxy over a dark, clear night.', test: (s, m) => m.milky, reward: 150 },
  { id: 'tcam', name: 'Caught on camera', desc: 'A predator on one of your trail cameras.', test: (s, m) => m.tcam && s.some(x => ['grizzly', 'wolf', 'cougar', 'bear', 'bobcat', 'coyote'].includes(x.id)), reward: 220 },
];

// ---- the album: IndexedDB with an in-memory fallback
const mem = [];
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise(res => {
    try { const r = indexedDB.open('backcountry-album', 1); r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' }); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
  return dbp;
}
async function put(p) { const d = await db(); if (!d) { mem.unshift(p); return; } await new Promise(r => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').put(p); t.oncomplete = r; t.onerror = r; }); }
async function all() { const d = await db(); if (!d) return mem.slice(); return new Promise(r => { const q = d.transaction('p').objectStore('p').getAll(); q.onsuccess = () => r(q.result.sort((a, b) => b.t - a.t)); q.onerror = () => r([]); }); }
async function del(id) { const d = await db(); if (!d) { const i = mem.findIndex(p => p.id === id); if (i >= 0) mem.splice(i, 1); return; } await new Promise(r => { const t = d.transaction('p', 'readwrite'); t.objectStore('p').delete(id); t.oncomplete = r; t.onerror = r; }); }

export class Photo {
  constructor(E) {
    this.E = E; this.on = false; this.cam = new THREE.PerspectiveCamera(50, 1, 0.1, 6000);
    this.yaw = 0; this.pitch = 0.1; this.dist = 4; this.fov = 50; this.filter = 0; this.grid = true; this.roll = 0; this.free = new THREE.Vector3();
    this.el = null; this.count = 0;
  }
  // ---------------------------------------------------------------- photo mode
  open() {
    const E = this.E, P = E.pos(); if (this.on) return;
    this.on = true; this.yaw = E.camYaw() + Math.PI; this.pitch = 0.12; this.dist = 4.5; this.fov = 50; this.roll = 0;
    this.free.set(P.x, P.y + 1.4, P.z);
    this.ui(); document.body.classList.add('photo');
  }
  close() { this.on = false; document.body.classList.remove('photo'); if (this.el) this.el.hidden = true; }
  ui() {
    if (!this.el) {
      const el = this.el = document.createElement('div'); el.id = 'photoui';
      el.innerHTML = `<div class="pgrid"></div><div class="ptop"><b>Photo mode</b><span id="phint"></span></div>
        <div class="pbar"><button class="btn" data-p="filter">Filter: <i id="pfil"></i></button><button class="btn" data-p="lens">Lens: <i id="plens"></i></button><button class="btn" data-p="grid">Grid</button><button class="btn" data-p="post">Post ▲</button><button class="btn" data-p="roll">Tilt</button><button class="btn" data-p="album">Album</button><button class="btn" data-p="close">Done</button></div>
        <button class="shutter" data-p="shoot" aria-label="Take photo"></button><div class="pflash"></div><div id="pres"></div>`;
      document.body.appendChild(el);
      el.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; e.stopPropagation(); this.act(b.dataset.p); });
    }
    this.el.hidden = false; this.sync();
  }
  sync() {
    if (!this.el) return;
    this.el.querySelector('#pfil').textContent = FILTERS[this.filter][1];
    this.el.querySelector('#plens').textContent = Math.round(36 / (2 * Math.tan(this.fov * Math.PI / 360)) * 1.2) + ' mm';
    this.el.querySelector('.pgrid').hidden = !this.grid;
    this.el.querySelector('#phint').textContent = this.E.touch() ? 'Drag to look · pinch-free: Lens button zooms' : 'Mouse to orbit · WASD to move · wheel to zoom · Q/E tilt · Space to shoot';
    document.body.style.setProperty('--pf', FILTERS[this.filter][2] || 'none');
  }
  act(a) {
    if (a === 'filter') this.filter = (this.filter + 1) % FILTERS.length;
    if (a === 'lens') this.fov = this.fov > 40 ? 24 : this.fov > 16 ? 8 : 50;
    if (a === 'grid') this.grid = !this.grid;
    if (a === 'roll') this.roll = this.roll ? 0 : 0.12;
    if (a === 'shoot') this.shoot();
    if (a === 'close') { this.close(); return; }
    if (a === 'album') { this.close(); this.E.openPanel('album'); return; }
    if (a === 'post') { if (!this.last) { this.E.toast('Take a photo first, then post it.'); return; } const p = this.last; this.close(); this.E.postPhoto && this.E.postPhoto(p); return; }
    this.sync();
  }
  // drive the camera: orbit the player, or fly free with WASD
  update(dt, I) {
    if (!this.on) return;
    const E = this.E;
    this.yaw -= I.lx * 1.0; this.pitch = clamp(this.pitch - I.ly * 1.0, -1.2, 1.3);
    if (I.P.toolNext) this.fov = clamp(this.fov * 1.15, 6, 75); if (I.P.toolPrev) this.fov = clamp(this.fov / 1.15, 6, 75);
    if (I.k && I.k('KeyQ')) this.roll -= dt * 0.4; if (I.k && I.k('KeyE')) this.roll += dt * 0.4;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    if (I.mx || I.my) { const sp = (I.sprint ? 12 : 4) * dt; this.free.x += (fx * I.my - fz * I.mx) * sp; this.free.z += (fz * I.my + fx * I.mx) * sp; }
    const P = E.pos(); const dx = this.free.x - P.x, dz = this.free.z - P.z, dd = Math.hypot(dx, dz); if (dd > 40) { this.free.x = P.x + dx / dd * 40; this.free.z = P.z + dz / dd * 40; }
    const gy = E.ground(this.free.x, this.free.z); this.free.y = Math.max(gy + 0.4, Math.min(this.free.y, gy + 40));
    const c = this.cam, A = E.camera();
    c.position.set(this.free.x - fx * Math.cos(this.pitch) * this.dist, this.free.y + Math.sin(this.pitch) * this.dist, this.free.z - fz * Math.cos(this.pitch) * this.dist);
    const g2 = E.ground(c.position.x, c.position.z); if (c.position.y < g2 + 0.3) c.position.y = g2 + 0.3;
    c.lookAt(this.free); c.rotateZ(this.roll);
    c.fov = this.fov; c.aspect = A.aspect; c.near = 0.1; c.far = A.far; c.updateProjectionMatrix();
    A.position.copy(c.position); A.quaternion.copy(c.quaternion); A.fov = c.fov; A.updateProjectionMatrix();
    if (I.P.use) this.shoot();
    if (I.P.esc || I.P.journal) this.close();
  }
  // what's in the frame, and how good a shot it is
  subjects(cam) {
    const E = this.E, out = [], v = new THREE.Vector3(), seen = new Set();
    const consider = (id, name, x, y, z, r, extra) => {
      v.set(x, y, z); const d = v.distanceTo(cam.position); if (d > 260) return;
      v.project(cam); if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return;
      const h = r * 2 / (d * Math.tan(cam.fov * Math.PI / 360)) / 2; // fraction of frame height
      const fill = clamp(h, 0, 1), center = 1 - Math.min(1, Math.hypot(v.x * 0.8, v.y));
      const thirds = 1 - Math.min(1, Math.min(Math.abs(Math.abs(v.x) - 0.33), Math.abs(v.x)) * 2.5);
      const q = clamp(fill * 1.6, 0, 1) * 0.55 + Math.max(center, thirds) * 0.3 + (E.visible(x, y, z, cam.position) ? 0.15 : -0.4);
      out.push(Object.assign({ id, name, fill, q: clamp(q, 0, 1), d }, extra)); seen.add(id);
    };
    for (const a of E.subjects()) consider(a.id, a.name, a.x, a.y, a.z, a.r, a);
    return out.sort((a, b) => b.q - a.q);
  }
  // take the picture
  async shoot() {
    const E = this.E, cam = this.on ? this.cam : E.camera();
    const shot = E.grab(cam, FILTERS[this.filter][2], 1280);
    if (!shot) return;
    const el = this.el; if (el) { const f = el.querySelector('.pflash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
    E.shutter();
    const subs = this.subjects(cam), meta = E.meta(cam);
    meta.me = E.visible(E.pos().x, E.pos().y + 1, E.pos().z, cam.position) && this.dist < 12 && this.on;
    this.last = await this.keep(shot, subs, meta);
  }
  async list() { return all(); }
  async get(id) { return (await all()).find(p => p.id === id) || null; }
  async keep(url, subs, meta) {
    const E = this.E, C = E.S().photo || (E.S().photo = { done: {}, n: 0 });
    const best = subs[0], stars = best ? Math.max(1, Math.round(best.q * 5)) : 0;
    const title = best ? `${best.name}${subs.length > 1 ? ` + ${subs.length - 1}` : ''}` : meta.tcam ? 'Trail camera: nothing' : 'Landscape';
    const p = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), t: Date.now(), url, title, stars, day: meta.day, date: meta.date, region: meta.regionName, subs: subs.map(s => ({ id: s.id, name: s.name, q: Math.round(s.q * 100) / 100 })), tcam: !!meta.tcam, night: !!meta.night };
    await put(p); C.n++;
    const got = [];
    for (const ch of CHALLENGES) if (!C.done[ch.id] && ch.test(subs, meta)) { C.done[ch.id] = E.S().day; got.push(ch); }
    if (got.length) for (const ch of got) { E.S().cash += ch.reward; E.card(`Photo challenge: ${ch.name}`, `+$${ch.reward}`, 'star'); E.jingle([659, 784, 988, 1318]); }
    if (!meta.tcam) {
      E.jobEvent('photo', { subjects: subs });
      if (best) { E.xp('field', 6 + stars * 4); }
      const r = this.el && this.el.querySelector('#pres');
      if (r) { r.textContent = best ? `${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}  ${title}` : 'Saved to your album'; r.classList.remove('go'); void r.offsetWidth; r.classList.add('go'); }
    }
    return p;
  }
  // ---------------------------------------------------------------- trail cameras
  // a camera strapped to a tree watches a spot. Every game hour it has a chance to catch something that lives there.
  placeCam() {
    const E = this.E, S = E.S(), P = E.pos();
    if ((S.inv.tcam || 0) <= 0) { E.toast('No trail camera in your pack. The guns counter sells them ($90).'); return; }
    S.inv.tcam--; const cams = S.tcams || (S.tcams = []);
    cams.push({ id: Math.random().toString(36).slice(2, 7), x: P.x + Math.sin(P.face) * 0.6, z: P.z + Math.cos(P.face) * 0.6, face: P.face, region: E.region(), set: S.day * 24 + S.time, last: S.day * 24 + S.time, caps: [] });
    E.placeCamMesh(); E.toast('Trail camera strapped up and armed. Come back in a day or two and check the card.'); E.click();
  }
  // run the camera's clock forward to now: decide what walked past, and when
  simulate(c) {
    const E = this.E, S = E.S(), now = S.day * 24 + S.time; let h = c.last;
    const pool = E.speciesFor(c.region, c.x, c.z);
    while (h + 1 <= now && c.caps.length < 12) {
      h += 1; const hr = h % 24, night = hr < 6 || hr > 20, dusk = (hr > 5 && hr < 8) || (hr > 17 && hr < 21);
      const odds = 0.05 * (dusk ? 2.2 : night ? 1.4 : 0.8);
      if (Math.random() < odds && pool.length) {
        let tot = 0; for (const p of pool) tot += p.w * (p.night && night ? 1.8 : 1); let r = Math.random() * tot, pick = pool[0];
        for (const p of pool) { r -= p.w * (p.night && night ? 1.8 : 1); if (r <= 0) { pick = p; break; } }
        c.caps.push({ h, sp: pick.id, night, n: pick.herd ? 1 + (Math.random() * 4 | 0) : 1, dev: false });
      }
    }
    c.last = now;
  }
  // pull the card: each capture is staged in the real world at the camera, rendered from its lens, and kept
  async check(c) {
    const E = this.E; this.simulate(c);
    const fresh = c.caps.filter(x => !x.dev);
    if (!fresh.length) { E.toast('Nothing new on the card. Give it more time, or move it to a game trail or water.'); return; }
    E.toast(`Developing ${fresh.length} capture${fresh.length > 1 ? 's' : ''}…`);
    for (const cap of fresh) {
      cap.dev = true;
      const url = await E.stage(c, cap);
      if (!url) continue;
      const day = Math.floor(cap.h / 24), hr = cap.h % 24, sp = E.spName(cap.sp);
      await this.keep(url, [{ id: cap.sp, name: sp, q: 0.6, fill: 0.3 }], { tcam: true, night: cap.night, day, date: `${E.dateOf(day)} ${String(Math.floor(hr)).padStart(2, '0')}:00`, regionName: E.regionName(c.region) });
    }
    E.toast(`${fresh.length} new capture${fresh.length > 1 ? 's' : ''} in your album.`); E.xp('field', 10 * fresh.length);
  }
  // ---------------------------------------------------------------- the album tab
  async renderAlbum(body, ctx) {
    const C = this.E.S().photo || { done: {} }, list = await all();
    body.innerHTML = `<h3>Challenges</h3><div class="slams">${CHALLENGES.map(ch => `<div class="slam${C.done[ch.id] ? ' got' : ''}"><b>${esc(ch.name)}</b><small>${esc(ch.desc)}</small><small>${C.done[ch.id] ? 'Done' : '$' + ch.reward}</small></div>`).join('')}</div>
      <div class="row"><button class="btn hot" id="phOpen">Photo mode (${esc(this.E.key('photo'))})</button>${(this.E.S().inv.tcam || 0) > 0 ? `<button class="btn" id="phCam">Strap a trail camera here (${this.E.S().inv.tcam})</button>` : ''}</div>
      <h3>Album · ${list.length} photo${list.length === 1 ? '' : 's'}</h3>
      <div class="album">${list.map(p => `<figure data-ph="${esc(p.id)}"><img src="${p.url.startsWith('data:image/') ? p.url : ''}" alt="${esc(p.title)}" loading="lazy"><figcaption><b>${esc(p.title)}</b><small>${p.stars ? '★'.repeat(p.stars) : ''} ${esc(p.date || '')} · ${esc(p.region || '')}${p.tcam ? ' · trail cam' : ''}</small></figcaption><button class="btn" data-phdel="${esc(p.id)}" aria-label="Delete">✕</button><a class="btn" download="backcountry-${esc(p.id)}.jpg" href="${p.url.startsWith('data:image/') ? p.url : '#'}">Save</a></figure>`).join('') || '<p class="note">No photos yet. Open photo mode and take one!</p>'}</div>`;
    const o = body.querySelector('#phOpen'); if (o) o.onclick = () => { ctx.close(); this.open(); };
    const cm = body.querySelector('#phCam'); if (cm) cm.onclick = () => { ctx.close(); this.placeCam(); };
    body.querySelectorAll('[data-phdel]').forEach(b => b.onclick = async () => { await del(b.dataset.phdel); ctx.rerender(); });
    body.querySelectorAll('figure img').forEach(img => img.onclick = () => { const f = img.closest('figure'); f.classList.toggle('big'); });
  }
}
