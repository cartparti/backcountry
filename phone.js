// phone.js: the ranger's phone. A small handset that slides up from the corner of the screen, with
// a status bar (game clock, cell signal that depends on where you are, a battery that runs down and charges in
// the rig or indoors) and apps:
//   Map       the region with your jobs, places, rig, camp, friends; tap to drop a GPS waypoint
//   Quests    active jobs with distance and bearing, the ranger board (with signal), the expedition, photo challenges
//   Tags      licences and tags, seasons open now and soon, buy and apply online (with signal)
//   Camera    opens photo mode; recent shots
//   Trailfeed post your photos: likes come in over game hours, followers grow, posts pay out and earn rep,
//             sponsors get in touch at follower milestones, other rangers post sightings that are real hints
//   Messages  dispatch, the wildlife board, sponsors, friends
//   Weather   conditions now, sun times, the outlook and when game moves
//   Light     the flashlight
// Everything saved lives in S.phone. Text from other players is untrusted: it is always escaped.
import { shopHTML, shopAfter, shopTick, tierCheck } from './market.js';
import { GAME, PERMITS, SKILLS, YEAR, MONTHS, SEASON_NAMES, cal, inRange, rangeText } from './career.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = v => '$' + Math.round(v).toLocaleString();
const kfmt = n => n >= 10000 ? (n / 1000).toFixed(0) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));

const SVG = {
  map: '<path d="M3 6.5 9 4l6 2.5 6-2.5v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  quests: '<path d="M6 3.5h12v17H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  tags: '<path d="M3.5 12.5V4h8.5l8.5 8.5-8.5 8.5z"/><circle cx="8" cy="8.5" r="1.5"/>',
  camera: '<path d="M2.5 7.5h4l2-3h7l2 3h4v12h-19z"/><circle cx="12" cy="13" r="4"/>',
  feed: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1" fill="currentColor"/>',
  msgs: '<path d="M3.5 5.5h17v11h-9l-5 4v-4h-3z"/>',
  weather: '<circle cx="9" cy="9" r="3.5"/><path d="M9 2.5v1.5M2.5 9H4M4.4 4.4l1 1M13.6 4.4l-1 1"/><path d="M8 19.5h9.5a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.4 1.8A2.6 2.6 0 0 0 8 19.5z"/>',
  light: '<path d="M8 3.5h8l-1.5 5v12h-5v-12z"/><path d="M10 12.5h4"/>',
  ranger: '<path d="M12 2.5l7.5 3v6c0 5-3.4 8.6-7.5 10-4.1-1.4-7.5-5-7.5-10v-6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  log: '<path d="M6 3.5h11a1.5 1.5 0 0 1 1.5 1.5v15.5H7.5A1.5 1.5 0 0 1 6 19z"/><path d="M6 17.5a1.5 1.5 0 0 1 1.5-1.5h11"/><path d="M10 7.5h5M10 10.5h5"/>',
  shop: '<path d="M5 8.5h14l-1.2 12H6.2z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>',
  heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.4 4.4 0 0 1 12 7.4 4.4 4.4 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  pin: '<path d="M12 21.5s6.5-6.6 6.5-11.5a6.5 6.5 0 0 0-13 0c0 4.9 6.5 11.5 6.5 11.5z"/><circle cx="12" cy="10" r="2.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', target: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
};
const ic = (k, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${SVG[k]}</svg>`;
const APPS = [
  ['map', 'Map', '#2f8a5a', '#1d5a3a'], ['quests', 'Quests', '#e08a2a', '#b05a12'], ['tags', 'Tags', '#c0443a', '#8a2a22'], ['camera', 'Camera', '#5a5a64', '#2e2e36'],
  ['feed', 'Trailfeed', '#d0487a', '#7a3ac0'], ['msgs', 'Messages', '#3aa04a', '#1e7a30'], ['weather', 'Weather', '#3a8ad8', '#1a5aa8'], ['ranger', 'Ranger', '#7a6a3a', '#4a3e1e'],
];
// fictional outdoor brands for sponsorships
const SPONSORS = [
  { at: 100, name: 'Switchback Coffee Co.', offer: 180, gift: null, line: 'Love the backcountry content! Could we send you a bag of our Trailhead Roast and a little something for a shout-out?' },
  { at: 400, name: 'Ridgeline Packs', offer: 450, gift: ['firstaid', 2], line: 'We make packs for people who actually go places. Want to field-test our new hauler? We\'ll pay and throw in a couple of med kits.' },
  { at: 1200, name: 'Copper Ridge Optics', offer: 900, gift: ['spray', 2], line: 'Your wildlife shots are the real deal. We\'d love to sponsor a season of posts. Bear spray\'s on us too.' },
  { at: 3500, name: 'Dustline Overland', offer: 2000, gift: ['jerry', 2], line: 'Big fans of the rig shots. Proper sponsorship deal: cash up front plus a couple of jerry cans for the long routes.' },
  { at: 9000, name: 'High Desert Outfitters', offer: 4500, gift: ['tcam', 2], line: 'You\'re one of the most-followed rangers in the state. We want you as an ambassador. Two trail cams included.' },
];
const HANDLES = ['sage_and_stone', 'canyon.kate', 'elk_whisperer', 'drybaghank', 'mesa_maya', 'trailhead_tom', 'the_rut_report', 'boots.and.bits', 'saltflat_sam', 'juniper.jo', 'high.lonesome', 'redrock_rae', 'two_track_ty', 'willow.creek.wes', 'basin_birder', 'hollow_hound'];
const COMMENTS = {
  any: ['Incredible shot 🔥', 'Where is this?? Asking for a friend', 'Wallpaper material', 'Okay this is unreal', 'Living the dream', 'Saving this one', 'The light though…', 'Take me with you next time'],
  pred: ['Hope you had spray on you 😬', 'That is TOO close', 'Respect from a safe distance!', 'My heart rate just went up looking at this'],
  big: ['What a beast', 'Absolute stud', 'That rack!!', 'How long did you sit for that one?'],
  bird: ['Birders unite 🐦', 'Crisp feathers, nice glass', 'Life list material'],
  night: ['Spooky in the best way', 'Those eyes 👀', 'Night shift hits different'],
  rig: ['Rig goals', 'What lift is that?', 'Built not bought 💪', 'Clean build'],
  land: ['Peaceful', 'This view is everything', 'Where do I sign up'],
  fish: ['Nice fish!', 'Grip and grin 🎣', 'Fly or spinner?'],
};
const TAGS_ALL = ['#backcountry', '#wildlife', '#hunting', '#fishing', '#overland', '#goldenhour', '#nightsky', '#ranger', '#publiclands', '#rut', '#birding', '#offroad'];

export class Phone {
  constructor(E) {
    this.E = E; this.on = false; this.app = 'home'; this.el = null; this.t = 0; this.feedT = 0;
    this.mapV = { z: 1, px: 0, pz: 0 }; this.sub = null;
  }
  get P() {
    const S = this.E.S();
    if (!S.phone) S.phone = { bat: 100, followers: 24, posts: [], msgs: [], feed: [], spons: {}, unread: 0, wp: null, handle: null, lastNpc: 0 };
    const P = S.phone; if (!P.handle) P.handle = (S.look.name || 'ranger').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 14) + '.outdoors';
    return P;
  }
  // ---------------------------------------------------------------- open, close, the frame
  toggle() { this.on ? this.close() : this.open(); }
  open(app) {
    this.build(); this.on = true; this.el.hidden = false; this.el.classList.remove('down'); this.go(app || this.app || 'home');
    document.body.classList.add('phoneon'); if (this.shade) this.shade.hidden = false; this.E.click();
  }
  close() { if (!this.on) return; this.on = false; this.el.classList.add('down'); document.body.classList.remove('phoneon'); if (this.shade) this.shade.hidden = true; setTimeout(() => { if (!this.on) this.el.hidden = true; }, 260); }
  build() {
    if (this.el) return;
    const el = this.el = document.createElement('div'); el.id = 'phone'; el.hidden = true;
    el.innerHTML = `<div class="ph-frame"><div class="ph-screen"><div class="ph-bar"><b id="phClock"></b><i class="ph-notch"></i><span id="phSig"></span><span id="phBat"></span></div><div class="ph-body" id="phBody"></div><button class="ph-home" aria-label="Home"></button></div></div>`;
    // a clear way out on every device: the round × on the frame, or a tap anywhere outside the phone
    const x = document.createElement('button'); x.className = 'ph-x'; x.setAttribute('aria-label', 'Close phone'); x.dataset.nopad = '1'; /* touch and mouse only: B closes on a pad */ x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.onclick = e => { e.stopPropagation(); this.close(); }; el.appendChild(x);
    const sh = this.shade = document.createElement('div'); sh.id = 'phShade'; sh.hidden = true;
    sh.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); this.close(); });
    document.body.appendChild(sh);
    document.body.appendChild(el);
    el.querySelector('.ph-home').onclick = () => { if (this.app === 'home') this.close(); else this.go('home'); };
    el.addEventListener('pointerdown', e => e.stopPropagation());
    el.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
    this.body = el.querySelector('#phBody');
  }
  // ---------------------------------------------------------------- signal and battery
  signal() { return this.E.signal(); }
  bars(n) { return `<i class="sig">${[1, 2, 3, 4].map(k => `<b class="${k <= n ? 'on' : ''}" style="height:${2 + k * 2}px"></b>`).join('')}</i>${n ? '' : '<small>No service</small>'}`; }
  status() {
    if (!this.el || !this.on) return;
    const P = this.P, S = this.E.S(), h = Math.floor(S.time), m = Math.floor(S.time % 1 * 60);
    this.el.querySelector('#phClock').textContent = `${h % 12 || 12}:${String(m).padStart(2, '0')}`;
    const sig = this.signal(), ch = this.E.charging();
    const html = this.bars(sig) + `<i class="bat${P.bat < 20 ? ' low' : ''}${ch ? ' ch' : ''}"><b style="width:${Math.round(P.bat)}%"></b></i><small>${Math.round(P.bat)}%</small>`;
    const s = this.el.querySelector('#phSig'); if (s.dataset.h !== html) { s.dataset.h = html; s.innerHTML = html; }
  }
  // called every frame by the game
  update(dt) {
    const P = this.P, E = this.E, S = E.S();
    // battery: about three game days on standby, faster with the screen on, charges in the rig, indoors, at stations
    const ch = E.charging();
    if (ch) P.bat = Math.min(100, P.bat + dt * 0.6);
    else P.bat = Math.max(0, P.bat - dt * (100 / (E.daySeconds() * 3)) * (this.on ? 6 : 1) * (S.torch && !S.inTruck ? 2 : 1));
    if (P.bat <= 0 && this.on && this.app !== 'dead') this.go('dead');
    if (P.bat <= 0 && S.torch && !S.inTruck && E.torchFromPhone()) { S.torch = false; E.toast('Your phone died, and the flashlight with it.'); }
    this.t -= dt; if (this.t <= 0) { this.t = 0.5; this.settle(); shopTick(this); tierCheck(this); this.status(); if (this.on && (this.app === 'feed' || this.app === 'quests' || this.app === 'map' || this.app === 'home')) this.refreshLive(); }
    // other rangers post sightings now and then: real hints at what's around
    this.feedT -= dt; if (this.feedT <= 0) { this.feedT = E.daySeconds() / 4 * rand(0.6, 1.4); this.npcPost(); }
    const hud = E.hudBadge(); if (hud) { const n = P.unread + P.posts.filter(p => p.newLikes).length; hud.textContent = n ? String(Math.min(n, 9)) : ''; hud.hidden = !n; }
  }
  // ---------------------------------------------------------------- navigation
  go(app, sub) {
    if (this.P.bat <= 0 && app !== 'dead') app = 'dead';
    this.app = app; this.sub = sub || null; this.render(); this.status();
  }
  head(title, extra = '') { return `<header class="ph-head"><button class="ph-back" data-go="home">${ic('back')}</button><b>${esc(title)}</b>${extra}</header>`; }
  render() {
    const b = this.body; if (!b) return;
    const fn = this['app_' + this.app]; b.className = 'ph-body app-' + this.app;
    b.innerHTML = fn ? fn.call(this) : '';
    b.scrollTop = 0;
    b.querySelectorAll('[data-go]').forEach(x => x.onclick = () => this.go(x.dataset.go, x.dataset.sub));
    const after = this['after_' + this.app]; if (after) after.call(this, b);
  }
  refreshLive() {
    const b = this.body; if (!b) return;
    if (this.app === 'map') { this.drawMap(); return; }
    if (this.app === 'home') { b.querySelectorAll('[data-badge]').forEach(x => { const n = this.badge(x.dataset.badge); x.textContent = n || ''; x.hidden = !n; }); const w = b.querySelector('.ph-widget'); if (w) w.innerHTML = this.widget(); return; }
    if (this.app === 'feed' && !this.sub) b.querySelectorAll('[data-likes]').forEach(x => { const p = this.P.posts.find(q => q.id === x.dataset.likes); if (p) x.textContent = kfmt(p.likes); });
    if (this.app === 'quests') b.querySelectorAll('[data-dist]').forEach(x => { const m = this.E.markers().find(k => k.job && k.job.id === x.dataset.dist) || null; if (m) x.textContent = this.dirText(m.x, m.z); });
  }
  badge(app) {
    const P = this.P, E = this.E;
    if (app === 'msgs') return P.unread;
    if (app === 'log') { const X = E.XT && E.XT(), S = E.S(); return X && S.xt && S.xt.daily ? S.xt.daily.list.filter(i => !i.done).length : 0; }
    if (app === 'feed') return P.posts.filter(p => p.newLikes).length;
    if (app === 'quests') return E.CAR().C.jobs.length;
    if (app === 'tags') { const C = E.CAR().C, y = cal(E.S().day).year; return C.tags.filter(t => t.year === y && t.pending).length; }
    return 0;
  }
  // ---------------------------------------------------------------- home screen
  widget() {
    const E = this.E, S = E.S(), c = cal(S.day), w = E.weather();
    return `<div><b>${esc(MONTHS[c.m])} ${c.dom}</b><small>${esc(SEASON_NAMES[c.si])} · year ${c.year}</small></div><div class="r"><b>${Math.round(w.temp)}°</b><small>${esc(w.name)} · ${esc(E.regionName(E.region()))}</small></div>`;
  }
  app_home() {
    const P = this.P, last = P.posts[0];
    return `<div class="ph-wall"></div><div class="ph-widget">${this.widget()}</div>
      <div class="ph-grid">${APPS.map(([id, n, c1, c2]) => `<button class="ph-app" data-go="${id}"><i style="background:linear-gradient(160deg,${c1},${c2})">${ic(id)}<em data-badge="${id}" ${this.badge(id) ? '' : 'hidden'}>${this.badge(id) || ''}</em></i><span>${n}</span></button>`).join('')}</div>
      ${last ? `<button class="ph-card" data-go="feed"><img src="${last.url && last.url.startsWith('data:image/') ? last.url : ''}" alt=""><div><b>${esc(last.title)}</b><small>${ic('heart', 'hs')} ${kfmt(last.likes)} · ${kfmt(P.followers)} followers</small></div></button>` : `<p class="ph-tip">Tip: take a photo with ${esc(this.E.key('photo'))}, then post it on Trailfeed for rep and money.</p>`}
      <div class="ph-dock"><button class="ph-app sm" data-go="log" aria-label="Logbook"><i style="background:linear-gradient(160deg,#5aa0a0,#2a6a70)">${ic('log')}<em data-badge="log" ${this.badge('log') ? '' : 'hidden'}>${this.badge('log') || ''}</em></i></button><button class="ph-app sm" data-go="shop" aria-label="Trailhead store"><i style="background:linear-gradient(160deg,#f0a040,#c0581a)">${ic('shop')}</i></button><button class="ph-app sm" data-go="light" aria-label="Flashlight"><i style="background:${this.E.S().torch ? 'linear-gradient(160deg,#ffe58a,#e0a020)' : 'linear-gradient(160deg,#4a4a52,#2a2a30)'}">${ic('light')}</i></button></div>`;
  }
  app_log() { const X = this.E.XT && this.E.XT(); return X ? X.html(this, this.sub) : ''; }
  after_log(b) { const X = this.E.XT && this.E.XT(); if (X) X.after(this, b); }
  app_shop() { return shopHTML(this); }
  after_shop(b) { shopAfter(this, b); }
  app_light() { const S = this.E.S(); this.E.toggleTorch(); this.app = 'home'; return this.app_home(); }
  app_dead() {
    return `<div class="ph-dead">${ic('light')}<b>Battery dead</b><p>Charge it in your rig, at a ranger station, in the cabin or the lodge.${(this.E.S().inv.powerbank || 0) > 0 ? '' : ' A power bank from the outfitter keeps you going in the field.'}</p>${(this.E.S().inv.powerbank || 0) > 0 ? '<button class="btn hot" id="phPB">Use a power bank</button>' : ''}</div>`;
  }
  after_dead(b) { const x = b.querySelector('#phPB'); if (x) x.onclick = () => { const S = this.E.S(); S.inv.powerbank--; this.P.bat = 70; this.E.toast('Power bank: phone back to 70%.'); this.go('home'); }; }
  // ---------------------------------------------------------------- map
  app_map() {
    const wp = this.P.wp;
    return this.head('Map', `<button class="ph-iconbtn" data-mz="center" aria-label="Centre on me">${ic('target')}</button>`) +
      `<div class="ph-map"><canvas id="phMap" width="640" height="760"></canvas><div class="ph-zoom"><button data-mz="in">${ic('plus')}</button><button data-mz="out">${ic('minus')}</button></div></div>
      <div class="ph-legend"><span><i style="background:#ff3030"></i>You</span><span><i style="background:#c49a5a"></i>Rig</span><span><i style="background:#ff7a1a"></i>Places</span><span><i style="background:#5fc8f0"></i>Stations</span><span><i style="background:#ffd34d"></i>Jobs</span><span><i style="background:#ff4fd8"></i>Waypoint</span></div>
      <p class="ph-note">${wp ? `Waypoint set ${esc(this.dirText(wp.x, wp.z))}. <button class="link" id="phClr">Clear</button>` : 'Tap the map to drop a GPS waypoint. It shows on your compass and minimap.'}</p>
      <div class="ph-list" id="phMk"></div>`;
  }
  after_map(b) {
    const v = this.mapV, me = this.E.me(); if (!v.init || v.reg !== this.E.region()) { v.init = 1; v.reg = this.E.region(); v.z = 2.2; v.px = me.x; v.pz = me.z; }
    b.querySelectorAll('[data-mz]').forEach(x => x.onclick = () => { const k = x.dataset.mz; if (k === 'in') v.z = Math.min(12, v.z * 1.6); if (k === 'out') v.z = Math.max(1, v.z / 1.6); if (k === 'center') { const m = this.E.me(); v.px = m.x; v.pz = m.z; } this.drawMap(); });
    const c = b.querySelector('#phMap'); let drag = null, moved = 0;
    c.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, px: v.px, pz: v.pz }; moved = 0; c.setPointerCapture(e.pointerId); };
    c.onpointermove = e => { if (!drag) return; const r = c.getBoundingClientRect(), k = this.mapScale() * c.width / r.width; moved += Math.abs(e.movementX) + Math.abs(e.movementY); v.px = drag.px - (e.clientX - drag.x) * k; v.pz = drag.pz - (e.clientY - drag.y) * k; this.drawMap(); };
    c.onpointerup = e => {
      const was = drag; drag = null; if (!was || moved > 6) return;
      const r = c.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * c.width, sy = (e.clientY - r.top) / r.height * c.height;
      const [x, z] = this.fromMap(sx, sy, c);
      // tapping a marker navigates to it; tapping open ground drops a pin
      const hit = this.mapHits.find(h => Math.hypot(h.sx - sx, h.sy - sy) < 22);
      this.P.wp = hit ? { x: hit.x, z: hit.z, label: hit.label, region: this.E.region() } : { x, z, label: 'Waypoint', region: this.E.region() };
      this.E.click(); this.E.toast(`Waypoint: ${this.P.wp.label}, ${this.dirText(this.P.wp.x, this.P.wp.z)}.`); this.render();
    };
    c.addEventListener('wheel', e => { v.z = clamp(v.z * (e.deltaY < 0 ? 1.25 : 0.8), 1, 12); this.drawMap(); }, { passive: true });
    const cl = b.querySelector('#phClr'); if (cl) cl.onclick = () => { this.P.wp = null; this.render(); };
    this.drawMap(); this.listMarkers(b);
  }
  mapScale() { const base = this.E.mapBase(); return base.span / 640 / this.mapV.z; }
  toMap(x, z, c) { const k = this.mapScale(); return [c.width / 2 + (x - this.mapV.px) / k, c.height / 2 + (z - this.mapV.pz) / k]; }
  fromMap(sx, sy, c) { const k = this.mapScale(); return [this.mapV.px + (sx - c.width / 2) * k, this.mapV.pz + (sy - c.height / 2) * k]; }
  drawMap() {
    const c = this.body && this.body.querySelector('#phMap'); if (!c) return;
    const g = c.getContext('2d'), B = this.E.mapBase(), k = this.mapScale();
    g.fillStyle = '#1a2a22'; g.fillRect(0, 0, c.width, c.height);
    // the base image covers the region: span metres across, centred on (cx, cz)
    const [ox, oy] = this.toMap(B.cx - B.span / 2, B.cz - B.span / 2, c), size = B.span / k;
    g.imageSmoothingEnabled = true; g.drawImage(B.canvas, ox, oy, size, size);
    // grid every 250 m
    g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
    const step = 250, [x0, z0] = this.fromMap(0, 0, c), [x1, z1] = this.fromMap(c.width, c.height, c);
    for (let x = Math.ceil(x0 / step) * step; x < x1; x += step) { const [a] = this.toMap(x, 0, c); g.beginPath(); g.moveTo(a, 0); g.lineTo(a, c.height); g.stroke(); }
    for (let z = Math.ceil(z0 / step) * step; z < z1; z += step) { const [, b] = this.toMap(0, z, c); g.beginPath(); g.moveTo(0, b); g.lineTo(c.width, b); g.stroke(); }
    this.mapHits = [];
    const dot = (x, z, col, r, label, ring) => {
      const [a, b] = this.toMap(x, z, c); if (a < -30 || b < -30 || a > c.width + 30 || b > c.height + 30) return;
      if (ring) { g.strokeStyle = col; g.globalAlpha = 0.6; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.arc(a, b, ring / k, 0, 6.283); g.stroke(); g.setLineDash([]); g.globalAlpha = 1; }
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(a, b + 1.5, r + 2.5, 0, 6.283); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(a, b, r, 0, 6.283); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.stroke();
      if (label) { this.mapHits.push({ sx: a, sy: b, x, z, label }); if (this.mapV.z > 1.8) { g.font = '700 19px system-ui,sans-serif'; g.textAlign = 'center'; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(label, a, b - r - 8); g.fillStyle = '#fff4dc'; g.fillText(label, a, b - r - 8); } }
    };
    for (const A of this.E.places()) dot(A.x, A.z, A.kind === 'outpost' ? '#5fc8f0' : A.kind === 'home' ? '#9be36a' : '#ff7a1a', A.kind === 'outpost' ? 9 : 7, A.name);
    for (const m of this.E.markers()) if (!m.wp) dot(m.x, m.z, m.c || '#ffd34d', m.small ? 6 : 9, m.label, m.r);
    const camp = this.E.S().camp; if (camp) dot(camp.x, camp.z, '#ffd34d', 7, 'Camp');
    const rg = this.E.rig(); if (rg) dot(rg.x, rg.z, '#c49a5a', 8, 'Your rig');
    const wp = this.P.wp; if (wp && wp.region === this.E.region()) { const [a, b] = this.toMap(wp.x, wp.z, c); g.fillStyle = '#ff4fd8'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(a, b); g.bezierCurveTo(a - 16, b - 22, a - 12, b - 40, a, b - 40); g.bezierCurveTo(a + 12, b - 40, a + 16, b - 22, a, b); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(a, b - 28, 5, 0, 6.283); g.fill(); }
    // you: an arrow pointing where you face
    const me = this.E.me(), [a, b2] = this.toMap(me.x, me.z, c);
    g.save(); g.translate(a, b2); g.rotate(-me.face + Math.PI);
    g.fillStyle = 'rgba(255,60,60,.25)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 46, Math.PI / 2 - 0.5, Math.PI / 2 + 0.5); g.fill();
    g.fillStyle = '#ff3030'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(0, 15); g.lineTo(10, -10); g.lineTo(0, -4); g.lineTo(-10, -10); g.closePath(); g.fill(); g.stroke(); g.restore();
    // scale bar and north
    const bar = 250 / k; g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(14, c.height - 40, bar + 16, 28); g.fillStyle = '#fff'; g.fillRect(22, c.height - 22, bar, 4); g.font = '700 15px system-ui'; g.textAlign = 'left'; g.fillText('250 m', 22, c.height - 27);
    g.font = '800 20px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('N', c.width - 26, 34);
    g.font = '800 17px system-ui'; g.fillStyle = '#f3e6c4'; g.fillText(B.name, c.width / 2, 30);
  }
  listMarkers(b) {
    const el = b.querySelector('#phMk'), ms = this.E.markers().filter(m => !m.wp && m.label);
    el.innerHTML = ms.length ? ms.map((m, i) => `<button class="ph-row" data-mi="${i}"><i style="background:${esc(m.c || '#ffd34d')}"></i><div><b>${esc(m.label)}</b><small>${esc(this.dirText(m.x, m.z))}</small></div>${ic('pin', 'go')}</button>`).join('') : '';
    el.querySelectorAll('[data-mi]').forEach(x => x.onclick = () => { const m = ms[+x.dataset.mi]; this.P.wp = { x: m.x, z: m.z, label: m.label, region: this.E.region() }; this.mapV.px = m.x; this.mapV.pz = m.z; this.E.click(); this.render(); });
  }
  dirText(x, z) {
    const me = this.E.me(), dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
    const deg = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360, card = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
    return d < 1000 ? `${Math.round(d)} m ${card}` : `${(d / 1000).toFixed(1)} km ${card}`;
  }
  // ---------------------------------------------------------------- quests
  app_quests() {
    const E = this.E, CAR = E.CAR(), C = CAR.C, S = E.S(), sig = this.signal(), tab = this.sub || 'active';
    let h = this.head('Quests') + `<nav class="ph-seg"><button class="${tab === 'active' ? 'on' : ''}" data-go="quests" data-sub="active">Active</button><button class="${tab === 'board' ? 'on' : ''}" data-go="quests" data-sub="board">Board</button><button class="${tab === 'photo' ? 'on' : ''}" data-go="quests" data-sub="photo">Challenges</button></nav>`;
    if (tab === 'active') {
      const GD = E.GUIDE && E.GUIDE(), gs = GD && GD.step();
      if (gs) h += `<div class="ph-quest guide"><div class="qh"><b>First season · ${GD.G.i + 1} of ${GD.total}</b><em>+$${gs.pay}</em></div><b class="gt">${esc(gs.title)}</b><small>${esc(GD.hintText(gs))}</small>
          <div class="qb"><button class="btn ghost" data-gskip="1">Skip the guide</button></div></div>`;
      if (!C.jobs.length && !C.exp && !gs) h += `<p class="ph-empty">No active jobs. Check the Board tab, or a ranger station.</p>`;
      const ms = E.markers();
      for (const j of C.jobs) {
        const m = ms.find(k => k.job && k.job.id === j.id);
        h += `<div class="ph-quest"><div class="qh"><b>${esc(j.title)}</b><em>${money(j.reward)}</em></div><small>${esc(j.desc)}</small>
          <div class="qp"><span>${esc(CAR.jobProgress(j))}</span>${m ? `<span data-dist="${esc(j.id)}">${esc(this.dirText(m.x, m.z))}</span>` : j.region !== E.region() ? `<span>In ${esc(E.regionName(j.region))}</span>` : ''}</div>
          <div class="qb">${m ? `<button class="btn" data-nav="${esc(j.id)}">${ic('pin', 'bi')} Navigate</button>` : ''}<button class="btn ghost" data-drop="${esc(j.id)}">Drop</button></div></div>`;
      }
      const X = C.exp;
      if (X) { const p = X.pts[X.i]; h += `<div class="ph-quest exp"><div class="qh"><b>${esc(X.name)}</b><em>Expedition</em></div><small>Checkpoint ${X.i + 1} of ${X.pts.length} · day ${S.day - X.day0 + 1}${p && p.camp && !X.slept[X.i] ? ' · camp at this one' : ''}</small><div class="qp"><span>${'●'.repeat(X.i)}${'○'.repeat(X.pts.length - X.i)}</span>${p && X.region === E.region() ? `<span>${esc(this.dirText(p.x, p.z))}</span>` : ''}</div>${p && X.region === E.region() ? `<div class="qb"><button class="btn" data-navx="1">${ic('pin', 'bi')} Navigate</button></div>` : ''}</div>`; }
    } else if (tab === 'board') {
      if (sig < 1) h += `<p class="ph-empty">No signal. Get to higher ground or back toward a station to load the ranger board.</p>`;
      else {
        const jobs = CAR.boardFor(E.region());
        h += `<p class="ph-note">${esc(E.regionName(E.region()))} · ${C.jobs.length}/3 jobs taken</p>`;
        h += jobs.length ? jobs.map(j => `<div class="ph-quest"><div class="qh"><b>${esc(j.title)}</b><em>${money(j.reward)}</em></div><small>${esc(j.desc)}</small><div class="qp"><span>${Object.entries(j.xp).map(([k, v]) => `${v} ${SKILLS[k].name}`).join(' · ')} XP · +${j.rep} rep</span></div><div class="qb"><button class="btn hot" data-take="${esc(j.id)}" ${C.jobs.length >= 3 ? 'disabled' : ''}>Accept</button></div></div>`).join('') : `<p class="ph-empty">The board's empty today. New jobs post every morning.</p>`;
      }
    } else {
      const done = (S.photo || { done: {} }).done;
      h += E.challenges().map(ch => `<div class="ph-quest${done[ch.id] ? ' got' : ''}"><div class="qh"><b>${esc(ch.name)}</b><em>${done[ch.id] ? 'Done ✓' : money(ch.reward)}</em></div><small>${esc(ch.desc)}</small></div>`).join('');
      h += `<div class="qb"><button class="btn hot" data-go="camera">${ic('camera', 'bi')} Open camera</button></div>`;
    }
    return h;
  }
  after_quests(b) {
    const E = this.E, CAR = E.CAR();
    const gk = b.querySelector('[data-gskip]'); if (gk) gk.onclick = () => { E.GUIDE().skip(); this.render(); };
    b.querySelectorAll('[data-nav]').forEach(x => x.onclick = () => { const m = E.markers().find(k => k.job && k.job.id === x.dataset.nav); if (m) { this.P.wp = { x: m.x, z: m.z, label: m.label, region: E.region() }; this.mapV.px = m.x; this.mapV.pz = m.z; this.go('map'); } });
    b.querySelectorAll('[data-navx]').forEach(x => x.onclick = () => { const X = CAR.C.exp, p = X && X.pts[X.i]; if (p) { this.P.wp = { x: p.x, z: p.z, label: `Checkpoint ${X.i + 1}`, region: E.region() }; this.mapV.px = p.x; this.mapV.pz = p.z; this.go('map'); } });
    b.querySelectorAll('[data-drop]').forEach(x => x.onclick = () => { CAR.drop(x.dataset.drop); this.render(); });
    b.querySelectorAll('[data-take]').forEach(x => x.onclick = () => { const j = CAR.boardFor(E.region()).find(q => q.id === x.dataset.take); if (j) { CAR.accept(j); this.msg('Dispatch', `Copy that, the "${j.title}" job is yours. ${j.desc}`); } this.render(); });
  }
  // ---------------------------------------------------------------- tags and licences
  app_tags() {
    const E = this.E, CAR = E.CAR(), C = CAR.C, S = E.S(), c = cal(S.day), sig = this.signal(), m = CAR.mods, tab = this.sub || 'mine';
    let h = this.head('Tags & licences') + `<nav class="ph-seg"><button class="${tab === 'mine' ? 'on' : ''}" data-go="tags" data-sub="mine">Mine</button><button class="${tab === 'seasons' ? 'on' : ''}" data-go="tags" data-sub="seasons">Seasons</button><button class="${tab === 'shop' ? 'on' : ''}" data-go="tags" data-sub="shop">Buy</button></nav>`;
    if (tab === 'mine') {
      const perms = Object.entries(PERMITS).filter(([id]) => CAR.permit(id));
      h += `<div class="ph-lic">${perms.map(([id, P]) => `<div class="card"><small>STATE OF DESERET · ${c.year}</small><b>${esc(P.name)}</b><span>Valid through Aug 28 · ${esc(S.look.name || 'Ranger')}</span></div>`).join('') || '<p class="ph-empty">No licences. Buy them in the Buy tab or at a counter.</p>'}</div>`;
      const mine = C.tags.filter(t => t.year === c.year);
      h += `<h4>Tags · year ${c.year}</h4>` + (mine.length ? mine.map(t => {
        const g = GAME[t.kind], T = g && g.tags.find(x => x.id === t.id), open = g && inRange(c.doy, g.open), full = (t.filled || 0) >= (t.bag || 1);
        return `<div class="ph-tag ${full ? 'filled' : open ? 'open' : ''}"><div><b>${esc(T ? T.name : t.id)}</b><small>${esc(g ? rangeText(g.open) : '')}</small></div><em>${t.pending ? 'Drawn: pay to activate' : full ? 'Filled' : open ? 'Open now' : 'Closed'}</em>${t.pending ? `<button class="btn hot" data-buy="${esc(t.id)}" ${sig ? '' : 'disabled'}>${money(t.pending * m.discount)}</button>` : ''}</div>`;
      }).join('') : '<p class="ph-empty">No tags this year.</p>');
      const draws = C.draws.filter(d => d.year === c.year);
      if (draws.length) h += `<h4>Draw applications</h4>` + draws.map(d => { const T = Object.values(GAME).flatMap(g => g.tags || []).find(x => x.id === d.id); return `<div class="ph-tag"><div><b>${esc(T ? T.name : d.id)}</b><small>${C.points[d.id] || 0} bonus points</small></div><em>${d.res === null ? 'Pending · results tomorrow' : d.res === 'won' ? 'Drawn ✓' : 'Not drawn'}</em></div>`; }).join('');
    } else if (tab === 'seasons') {
      h += `<p class="ph-note">${esc(MONTHS[c.m])} ${c.dom} · ${esc(SEASON_NAMES[c.si])}${CAR.rut() ? ' · the elk rut is on' : ''}</p>`;
      h += Object.entries(GAME).filter(([, g]) => g.open && g.cat !== 'varmint').map(([k, g]) => { const open = inRange(c.doy, g.open); const soon = !open && g.open.some(([a]) => ((a - c.doy + YEAR) % YEAR) <= 8); return `<div class="ph-tag ${open ? 'open' : ''}"><div><b>${esc(g.name)}</b><small>${esc(rangeText(g.open))}</small></div><em>${open ? 'Open' : soon ? 'Opens soon' : 'Closed'}</em></div>`; }).join('');
    } else {
      if (sig < 1) return h + `<p class="ph-empty">No signal. The licence site needs at least one bar.</p>`;
      h += `<p class="ph-note">Online purchases include a $5 convenience fee.</p><h4>Licences</h4>` + Object.entries(PERMITS).map(([id, P]) => `<div class="ph-tag"><div><b>${esc(P.name)}</b><small>${esc(P.desc)}</small></div>${CAR.permit(id) ? '<em>Held</em>' : `<button class="btn" data-perm="${id}" ${S.cash >= P.price * m.discount + 5 ? '' : 'disabled'}>${money(P.price * m.discount + 5)}</button>`}</div>`).join('');
      h += `<h4>Tags</h4>` + Object.entries(GAME).filter(([, g]) => g.tags).flatMap(([kind, g]) => g.tags.map(T => {
        const mine = C.tags.find(t => t.id === T.id && t.year === c.year), dr = C.draws.find(d => d.id === T.id && d.year === c.year);
        let btn = '<em>—</em>';
        if (mine && !mine.pending) btn = '<em>In your pack</em>';
        else if (mine && mine.pending) btn = `<button class="btn hot" data-buy="${T.id}">${money(T.price * m.discount + 5)}</button>`;
        else if (T.draw) btn = dr ? `<em>${dr.res === null ? 'Applied' : dr.res === 'lost' ? 'Not drawn' : 'Drawn'}</em>` : `<button class="btn" data-apply="${T.id}">Apply · $15</button>`;
        else btn = `<button class="btn" data-buy="${T.id}" ${S.cash >= T.price * m.discount + 5 ? '' : 'disabled'}>${money(T.price * m.discount + 5)}</button>`;
        return `<div class="ph-tag ${inRange(c.doy, g.open) ? 'open' : ''}"><div><b>${esc(T.name)}</b><small>${T.draw ? `Draw · ${Math.round(CAR.drawOdds(T) * 100)}% odds` : 'Over the counter'} · ${esc(rangeText(g.open))}</small></div>${btn}</div>`;
      })).join('');
    }
    return h;
  }
  after_tags(b) {
    const E = this.E, CAR = E.CAR(), S = E.S();
    const fee = fn => { if (this.signal() < 1) { E.toast('No signal.'); return; } const c0 = S.cash; fn(); if (S.cash < c0) S.cash -= 5; this.render(); };
    b.querySelectorAll('[data-perm]').forEach(x => x.onclick = () => fee(() => CAR.buyPermit(x.dataset.perm)));
    b.querySelectorAll('[data-buy]').forEach(x => x.onclick = () => fee(() => CAR.buyTag(x.dataset.buy)));
    b.querySelectorAll('[data-apply]').forEach(x => x.onclick = () => fee(() => CAR.apply(x.dataset.apply)));
  }
  // ---------------------------------------------------------------- camera
  app_camera() {
    return this.head('Camera') + `<div class="ph-viewfinder"><div class="vf"><i></i><i></i><i></i><i></i><span>Point, frame, shoot.<br>Photo mode gives you lenses, filters and a free camera.</span></div>
      <button class="ph-shutter" id="phShoot" aria-label="Open photo mode"></button></div>
      <div class="qb"><button class="btn hot" id="phOpenCam">${ic('camera', 'bi')} Open photo mode</button><button class="btn" id="phQuick">Quick snap</button></div>
      <h4>Recent</h4><div class="ph-roll" id="phRoll"><p class="ph-empty">Loading…</p></div>`;
  }
  after_camera(b) {
    const E = this.E, open = () => { this.close(); E.PH().open(); };
    b.querySelector('#phShoot').onclick = open; b.querySelector('#phOpenCam').onclick = open;
    b.querySelector('#phQuick').onclick = async () => { this.el.style.visibility = 'hidden'; await new Promise(r => setTimeout(r, 60)); await E.PH().shoot(); this.el.style.visibility = ''; this.render(); };
    this.roll(b.querySelector('#phRoll'), p => this.go('feed', 'compose:' + p.id));
  }
  async roll(el, onPick) {
    const list = (await this.E.PH().list()).slice(0, 30);
    if (!el.isConnected) return;
    el.innerHTML = list.length ? list.map(p => `<button data-pid="${esc(p.id)}" class="${this.P.posts.some(q => q.pid === p.id) ? 'posted' : ''}"><img src="${p.url && p.url.startsWith('data:image/') ? p.url : ''}" alt="${esc(p.title)}" loading="lazy">${p.stars ? `<em>${'★'.repeat(p.stars)}</em>` : ''}</button>`).join('') : '<p class="ph-empty">No photos yet.</p>';
    el.querySelectorAll('[data-pid]').forEach(x => x.onclick = () => { const p = list.find(q => q.id === x.dataset.pid); if (p) onPick(p); });
  }
  // ---------------------------------------------------------------- Trailfeed
  app_feed() {
    const P = this.P, sub = this.sub || '';
    if (sub.startsWith('compose')) return this.compose(sub.split(':')[1]);
    if (sub.startsWith('post:')) return this.postView(sub.slice(5));
    const tab = sub || 'mine';
    for (const p of P.posts) p.newLikes = false;
    const tot = P.posts.reduce((a, p) => a + p.likes, 0), earned = P.posts.reduce((a, p) => a + (p.paid || 0), 0);
    let h = this.head('Trailfeed', `<button class="ph-iconbtn" data-go="feed" data-sub="compose" aria-label="New post">${ic('plus')}</button>`);
    h += `<div class="ph-prof"><i class="av">${esc((this.E.S().look.name || 'R')[0].toUpperCase())}</i><div><b>@${esc(P.handle)}</b><small>${esc(this.E.CAR().rankName())}</small></div></div>
      <div class="ph-stats"><div><b>${P.posts.length}</b><small>posts</small></div><div><b id="phFol">${kfmt(P.followers)}</b><small>followers</small></div><div><b>${kfmt(tot)}</b><small>likes</small></div><div><b>${money(earned)}</b><small>earned</small></div></div>`;
    const next = SPONSORS.find(s => !P.spons[s.name]); if (next) h += `<div class="ph-goal"><small>Next sponsor at ${kfmt(next.at)} followers</small><i><b style="width:${Math.min(100, P.followers / next.at * 100)}%"></b></i></div>`;
    h += `<nav class="ph-seg"><button class="${tab === 'mine' ? 'on' : ''}" data-go="feed" data-sub="mine">My posts</button><button class="${tab === 'explore' ? 'on' : ''}" data-go="feed" data-sub="explore">Explore</button></nav>`;
    if (tab === 'mine') {
      h += P.posts.length ? `<div class="ph-posts">${P.posts.map(p => `<button class="ph-thumb" data-go="feed" data-sub="post:${esc(p.id)}"><img src="${p.url && p.url.startsWith('data:image/') ? p.url : ''}" alt="${esc(p.title)}"><em>${ic('heart', 'hs')}<span data-likes="${esc(p.id)}">${kfmt(p.likes)}</span></em>${p.queued ? '<u>Queued</u>' : ''}</button>`).join('')}</div>` : `<div class="ph-empty">Nothing posted yet. Tap + to share a photo. Good wildlife, predators, night shots, golden light and rig shots do best. Fresh photos do better than old ones.</div>`;
    } else {
      h += P.feed.length ? P.feed.slice(0, 25).map(f => `<article class="ph-npc"><div class="nh"><i class="av" style="background:${esc(f.col || '#5a7a5a')}">${esc((f.who || '?')[0].toUpperCase())}</i><b>@${esc(f.who)}</b><small>${esc(f.when || '')}</small></div><div class="nimg" style="background:linear-gradient(150deg,${esc(f.c1 || '#3a5a4a')},${esc(f.c2 || '#1a2a22')})">${f.icon ? `<span>${esc(f.icon)}</span>` : ''}</div><p>${esc(f.text)}</p><small>${ic('heart', 'hs')} ${kfmt(f.likes || 0)}${f.friend ? ' · friend' : ''}</small></article>`).join('') : `<p class="ph-empty">Quiet out there. Check back later.</p>`;
    }
    return h;
  }
  compose(pid) {
    this.draft = this.draft && this.draft.pid === pid ? this.draft : { pid, tags: new Set(['#backcountry']), cap: 0 };
    const sig = this.signal();
    return this.head('New post') + (pid ? `<div class="ph-compose"><img id="phPrev" alt=""><div class="cap" id="phCaps"></div><h4>Hashtags</h4><div class="ph-chips">${TAGS_ALL.map(t => `<button class="${this.draft.tags.has(t) ? 'on' : ''}" data-ht="${t}">${t}</button>`).join('')}</div>
      <p class="ph-note" id="phPred"></p><div class="qb"><button class="btn hot" id="phPost">${sig ? 'Post' : 'Queue (no signal)'}</button><button class="btn ghost" data-go="feed" data-sub="compose">Pick another</button></div></div>`
      : `<p class="ph-note">Pick a photo from your album.</p><div class="ph-roll" id="phRoll"><p class="ph-empty">Loading…</p></div>`);
  }
  async after_feed(b) {
    const sub = this.sub || '';
    if (sub === 'compose') { this.roll(b.querySelector('#phRoll'), p => this.go('feed', 'compose:' + p.id)); return; }
    if (sub.startsWith('compose:')) {
      const p = await this.E.PH().get(this.draft.pid); if (!p || !b.isConnected) return;
      b.querySelector('#phPrev').src = p.url && p.url.startsWith('data:image/') ? p.url : '';
      const caps = this.captions(p), cel = b.querySelector('#phCaps');
      const drawCaps = () => { cel.innerHTML = caps.map((c, i) => `<button class="${i === this.draft.cap ? 'on' : ''}" data-cap="${i}">${esc(c)}</button>`).join(''); cel.querySelectorAll('[data-cap]').forEach(x => x.onclick = () => { this.draft.cap = +x.dataset.cap; drawCaps(); pred(); }); };
      const pred = () => { const sc = this.score(p, [...this.draft.tags], this.draft.cap); b.querySelector('#phPred').textContent = `Predicted reach: ${sc.label}. ${sc.why}`; };
      b.querySelectorAll('[data-ht]').forEach(x => x.onclick = () => { const t = x.dataset.ht; if (this.draft.tags.has(t)) this.draft.tags.delete(t); else if (this.draft.tags.size < 5) this.draft.tags.add(t); x.classList.toggle('on', this.draft.tags.has(t)); pred(); });
      drawCaps(); pred();
      b.querySelector('#phPost').onclick = () => { this.post(p, caps[this.draft.cap], [...this.draft.tags], this.draft.cap); this.draft = null; this.go('feed', 'mine'); };
      return;
    }
    if (sub.startsWith('post:')) {
      const del = b.querySelector('#phDelPost'); if (del) del.onclick = () => { const P = this.P; P.posts = P.posts.filter(q => q.id !== sub.slice(5)); this.go('feed', 'mine'); };
    }
  }
  postView(id) {
    const p = this.P.posts.find(q => q.id === id); if (!p) return this.head('Post') + '<p class="ph-empty">Post not found.</p>';
    return this.head('Post') + `<article class="ph-post"><img src="${p.url && p.url.startsWith('data:image/') ? p.url : ''}" alt="${esc(p.title)}"><div class="pa">${ic('heart', 'hl')}<b>${kfmt(p.likes)} likes</b>${p.queued ? '<em>Waiting for signal</em>' : p.paid ? `<em>Paid ${money(p.paid)}</em>` : '<em>Trending…</em>'}</div>
      <p><b>@${esc(this.P.handle)}</b> ${esc(p.cap)} <span class="ht">${esc(p.tags.join(' '))}</span></p><small>${esc(p.date || '')} · ${esc(p.region || '')}</small>
      <div class="ph-comments">${(p.comments || []).map(c => `<p><b>@${esc(c.who)}</b> ${esc(c.text)}</p>`).join('') || '<p class="ph-empty">No comments yet.</p>'}</div>
      <div class="qb"><button class="btn ghost" id="phDelPost">Delete post</button></div></article>`;
  }
  // caption suggestions written from what's in the shot
  captions(p) {
    const s = p.subs || [], main = s[0], R = p.region || 'the backcountry', n = main ? main.name : '';
    const out = [];
    if (main) out.push(`${n} in ${R}. Never gets old.`, `Patience pays: ${n.toLowerCase()} at ${(p.date || '').split('·')[1] || 'first light'}.`, `Ran into this ${n.toLowerCase()} today. Kept my distance, kept the shutter going.`);
    else out.push(`${R}. That's the post.`, 'Out here the phone is just a camera.', 'Some days you just stop and look.');
    if (p.tcam) out.unshift(`Caught on the trail cam: ${n.toLowerCase() || 'something'} on ${p.date || 'the card'}.`);
    if (p.night) out.push('Night shift in the backcountry.');
    return out.slice(0, 4);
  }
  // how well a post will do. Wildlife quality, rarity, light and drama, hashtags that fit, freshness, and not posting
  // the same thing over and over.
  score(p, tags, cap) {
    const s = p.subs || [], ids = s.map(x => x.id), P = this.P, E = this.E;
    const pred = ids.some(i => ['grizzly', 'wolf', 'cougar'].includes(i)), bear = ids.includes('bear'), big = ids.some(i => ['elk', 'deer', 'bighorn', 'moose', 'bison', 'pronghorn', 'goat'].includes(i));
    const bird = s.some(x => /eagle|hawk|owl|heron|pelican|crane|grouse|turkey|duck|mallard|goose|jay|bluebird|magpie|raven|hummingbird|chukar|quail|osprey|falcon|swallow/i.test(x.name || ''));
    let sc = 18 + (p.stars || 0) * 16, why = [];
    if (pred) { sc += 70; why.push('apex predator'); } else if (bear) { sc += 45; why.push('bear'); } else if (big) { sc += 28; why.push('big game'); } else if (bird) { sc += 16; why.push('birds'); } else if (!s.length) { sc += 4; }
    if (s.length >= 4) { sc += 20; why.push('a whole herd'); }
    if (p.night) { sc += 14; why.push('night'); }
    if (p.tcam) { sc += 10; why.push('trail cam'); }
    const age = E.S().day - (p.day || E.S().day); const fresh = age <= 1 ? 1.25 : age <= 4 ? 1 : 0.75; if (fresh > 1) why.push('fresh');
    // hashtags that fit help; ones that don't hurt a little
    const fit = { '#wildlife': s.length > 0, '#hunting': big || pred, '#fishing': ids.some(i => E.isFish(i)), '#birding': bird, '#nightsky': !!p.night, '#rut': ids.includes('elk') && E.CAR().rut(), '#overland': /rig|truck/i.test(p.title || ''), '#offroad': /rig|truck/i.test(p.title || ''), '#goldenhour': /(0?6|0?7|17|18|19|20):\d\d/.test(p.date || ''), '#ranger': true, '#publiclands': true, '#backcountry': true };
    let tagK = 1; for (const t of tags) tagK += fit[t] ? 0.06 : -0.04;
    const recent = P.posts.slice(0, 4).map(q => (q.subs || [])[0] && q.subs[0].id), rep = s[0] && recent.filter(r => r === s[0].id).length;
    const fatigue = rep ? Math.pow(0.6, rep) : 1; if (rep) why.push('followers have seen a lot of these lately');
    const already = P.posts.some(q => q.pid === p.id) ? 0.15 : 1; if (already < 1) why.push('already posted');
    const capK = cap === 0 ? 1.05 : 1;
    const v = sc * fresh * tagK * fatigue * already * capK;
    const label = v > 170 ? 'Huge' : v > 120 ? 'High' : v > 80 ? 'Good' : v > 50 ? 'Modest' : 'Low';
    return { v, label, why: why.length ? `Boosted by: ${why.join(', ')}.` : 'Try wildlife, predators, night shots or golden light.' };
  }
  post(p, cap, tags, capI) {
    const P = this.P, E = this.E, S = E.S(), sc = this.score(p, tags, capI);
    const viral = (p.stars || 0) >= 4 && Math.random() < 0.06 + (sc.v > 150 ? 0.06 : 0);
    const target = Math.round(sc.v * (P.followers / 40 + 4) * rand(0.75, 1.3) * (viral ? 6 : 1));
    const q = { id: 'p' + Date.now().toString(36), pid: p.id, url: p.url, title: p.title, subs: (p.subs || []).slice(0, 4), cap, tags, date: p.date, region: p.region,
      t: S.day * 24 + S.time, likes: 0, target, viral, comments: [], paid: 0, queued: this.signal() < 1, score: Math.round(sc.v) };
    P.posts.unshift(q); if (P.posts.length > 40) P.posts.pop();
    if (q.queued) E.toast('No signal: the post will go up as soon as you get a bar.');
    else this.goLive(q);
  }
  goLive(q) {
    const E = this.E, S = E.S(); q.queued = false; q.t = S.day * 24 + S.time;
    E.toast(`Posted to Trailfeed: “${q.cap}”`); E.jingle([784, 988, 1175]);
    E.CAR().addRep(Math.max(1, Math.round(q.score / 30)));
    E.xp('field', 5);
    E.coopPost && E.coopPost(q.title, Math.min(5, Math.round(q.score / 40)));
  }
  // likes climb over the following game hours, followers grow, comments arrive, the creator fund pays out
  settle() {
    const P = this.P, E = this.E, S = E.S(), now = S.day * 24 + S.time, sig = this.signal();
    for (const q of P.posts) {
      if (q.queued) { if (sig >= 1) this.goLive(q); continue; }
      if (q.done) continue;
      const hrs = now - q.t, want = Math.round(q.target * (1 - Math.exp(-hrs / (q.viral ? 3 : 5))));
      if (want > q.likes) {
        const add = want - q.likes; q.likes = want; q.newLikes = true;
        P.followers += Math.max(0, Math.round(add * rand(0.03, 0.07)));
        // comments: a few per post, more on big ones
        const n = Math.min(8, 1 + Math.floor(Math.sqrt(q.likes) / 6));
        while ((q.comments || []).length < n && Math.random() < 0.7) q.comments.push({ who: pick(HANDLES), text: pick(this.commentPool(q)) });
        if (q.viral && !q.toldViral && q.likes > 2000) { q.toldViral = true; this.msg('Trailfeed', `Your post “${q.cap}” is blowing up: ${kfmt(q.likes)} likes and climbing.`); }
      }
      if (hrs >= 18 && !q.paid) {
        q.done = true; q.paid = Math.round(10 + q.likes * 0.12); S.cash += q.paid; E.cashSfx();
        this.msg('Trailfeed', `Creator fund: ${money(q.paid)} for “${q.cap}” (${kfmt(q.likes)} likes).`);
        if (q.score > 140) { E.CAR().addRep(Math.round(q.score / 25)); this.msg('Dispatch', 'Your wildlife posts are doing great things for the department\'s outreach. We\'ve noted it in your file.'); }
      }
    }
    // sponsors at follower milestones
    for (const sp of SPONSORS) if (P.followers >= sp.at && !P.spons[sp.name]) {
      P.spons[sp.name] = 'offer'; this.msg(sp.name, sp.line, { sponsor: sp.name });
      E.card('Sponsor offer', `${sp.name} · ${money(sp.offer)}`, 'star'); E.jingle([523, 659, 784, 1046, 1318]);
    }
  }
  commentPool(q) {
    const ids = (q.subs || []).map(s => s.id), pool = COMMENTS.any.slice();
    if (ids.some(i => ['grizzly', 'wolf', 'cougar', 'bear'].includes(i))) pool.push(...COMMENTS.pred, ...COMMENTS.pred);
    if (ids.some(i => ['elk', 'deer', 'bighorn', 'moose', 'bison'].includes(i))) pool.push(...COMMENTS.big);
    if (ids.some(i => this.E.isFish(i))) pool.push(...COMMENTS.fish);
    if ((q.tags || []).includes('#birding')) pool.push(...COMMENTS.bird);
    if ((q.tags || []).includes('#nightsky')) pool.push(...COMMENTS.night);
    if ((q.tags || []).includes('#overland')) pool.push(...COMMENTS.rig);
    if (!ids.length) pool.push(...COMMENTS.land);
    return pool;
  }
  // other rangers post what they've seen: real species from the region you're in, real places
  npcPost() {
    const E = this.E, P = this.P, S = E.S(), rid = E.region(), sp = E.sighting(rid); if (!sp) return;
    const c = cal(S.day), who = pick(HANDLES), place = sp.place || E.regionName(rid);
    const lines = [`Fresh ${sp.name.toLowerCase()} sign near ${place} this morning. Tracks everywhere.`, `Glassed ${sp.n > 1 ? sp.n + ' ' : 'a '}${sp.name.toLowerCase()}${sp.n > 1 ? '' : ''} off ${place} at ${sp.hr}:00. Bring good optics.`, `PSA: ${sp.name.toLowerCase()} hanging around ${place}. Give them space.`, `Best sit of the season by ${place}: ${sp.name.toLowerCase()} came right in.`];
    const pal = [['#4a6a3a', '#1e2e1a'], ['#a0603a', '#3a1e12'], ['#3a5a8a', '#121e3a'], ['#8a7a4a', '#2e2614'], ['#5a4a6a', '#1e1626']];
    const [c1, c2] = pick(pal);
    P.feed.unshift({ who, text: pick(lines), when: `${MONTHS[c.m]} ${c.dom}`, likes: Math.round(rand(20, 900)), c1, c2, icon: sp.name, col: pick(['#5a7a5a', '#7a5a3a', '#3a5a7a', '#7a3a5a']) });
    if (P.feed.length > 30) P.feed.length = 30;
  }
  // the town, search and rescue, and you: a post with no photo
  feedPost(who, text) {
    const S = this.E.S(), c = cal(S.day), pal = [['#8a5a2a', '#2e1a0a'], ['#2a5a6a', '#0a1e26'], ['#5a6a3a', '#1a2210']], [c1, c2] = pick(pal);
    this.P.feed.unshift({ who: String(who).slice(0, 30), text: String(text).slice(0, 200), when: `${MONTHS[c.m]} ${c.dom}`, likes: Math.round(rand(10, 400)), c1, c2, icon: who === 'You' ? 'You' : String(who).split(' ')[0], col: pick(['#5a7a5a', '#7a5a3a', '#3a5a7a']) });
    if (this.P.feed.length > 30) this.P.feed.length = 30;
  }
  peerPost(name, title, stars) {
    const S = this.E.S(), c = cal(S.day);
    this.P.feed.unshift({ who: String(name).slice(0, 24), text: `${'★'.repeat(clamp(stars | 0, 0, 5))} ${String(title).slice(0, 60)}`, when: `${MONTHS[c.m]} ${c.dom}`, likes: Math.round(rand(5, 60)), friend: true, c1: '#2a6a8a', c2: '#0e2a3a', icon: 'Friend', col: '#2a8aaa' });
    this.msg(String(name).slice(0, 24), `Posted on Trailfeed: ${String(title).slice(0, 60)}`);
  }
  // ---------------------------------------------------------------- messages
  msg(from, text, extra = {}) {
    const P = this.P, S = this.E.S(), c = cal(S.day);
    P.msgs.unshift(Object.assign({ from: String(from).slice(0, 40), text: String(text).slice(0, 300), when: `${MONTHS[c.m]} ${c.dom} ${String(Math.floor(S.time)).padStart(2, '0')}:${String(Math.floor(S.time % 1 * 60)).padStart(2, '0')}`, read: false }, extra));
    if (P.msgs.length > 60) P.msgs.length = 60;
    P.unread = P.msgs.filter(m => !m.read).length;
    if (this.on && this.app === 'msgs') this.render();
    else this.E.notify(from);
  }
  app_msgs() {
    const P = this.P, th = this.sub;
    const threads = []; for (const m of P.msgs) { let t = threads.find(x => x.from === m.from); if (!t) threads.push(t = { from: m.from, list: [] }); t.list.push(m); }
    if (th) {
      const t = threads.find(x => x.from === th); if (!t) return this.head('Messages') + '<p class="ph-empty">No messages.</p>';
      for (const m of t.list) m.read = true; P.unread = P.msgs.filter(m => !m.read).length;
      return `<header class="ph-head"><button class="ph-back" data-go="msgs">${ic('back')}</button><b>${esc(th)}</b></header><div class="ph-thread">${t.list.slice().reverse().map(m => `<div class="bub"><p>${esc(m.text)}</p><small>${esc(m.when)}</small>${m.sponsor && P.spons[m.sponsor] === 'offer' ? `<div class="qb"><button class="btn hot" data-acc="${esc(m.sponsor)}">Accept deal</button><button class="btn ghost" data-dec="${esc(m.sponsor)}">Decline</button></div>` : m.sponsor ? `<em>${P.spons[m.sponsor] === 'yes' ? 'Deal accepted ✓' : 'Declined'}</em>` : ''}</div>`).join('')}</div>`;
    }
    return this.head('Messages') + (threads.length ? threads.map(t => { const un = t.list.filter(m => !m.read).length, last = t.list[0]; return `<button class="ph-row msg" data-go="msgs" data-sub="${esc(t.from)}"><i class="av">${esc(t.from[0])}</i><div><b>${esc(t.from)}</b><small>${esc(last.text)}</small></div>${un ? `<em class="un">${un}</em>` : `<small class="tm">${esc(last.when.split(' ').slice(0, 2).join(' '))}</small>`}</button>`; }).join('') : '<p class="ph-empty">No messages yet. Dispatch, the wildlife board and your followers will be in touch.</p>');
  }
  after_msgs(b) {
    const P = this.P, E = this.E, S = E.S();
    b.querySelectorAll('[data-acc]').forEach(x => x.onclick = () => { const sp = SPONSORS.find(s => s.name === x.dataset.acc); if (!sp) return; P.spons[sp.name] = 'yes'; S.cash += sp.offer; if (sp.gift) S.inv[sp.gift[0]] = (S.inv[sp.gift[0]] || 0) + sp.gift[1]; E.cashSfx(); E.card('Sponsorship', `${sp.name} · +${money(sp.offer)}`, 'star'); E.CAR().addRep(25); this.render(); });
    b.querySelectorAll('[data-dec]').forEach(x => x.onclick = () => { P.spons[x.dataset.dec] = 'no'; this.render(); });
  }
  // ---------------------------------------------------------------- weather
  app_weather() {
    const E = this.E, w = E.weather(), S = E.S(), c = cal(S.day);
    const hrs = []; for (let k = 0; k < 6; k++) { const h = (Math.floor(S.time) + k * 2) % 24; hrs.push(`<div><small>${h % 12 || 12}${h < 12 ? 'a' : 'p'}</small><b>${Math.round(w.temp + w.swing * Math.sin((h - 9) / 24 * 6.283) - w.swing * Math.sin((S.time - 9) / 24 * 6.283))}°</b></div>`); }
    const moveT = `${w.rise.toFixed(0)}:00–${(w.rise + 2.5).toFixed(0)}:30 and ${(w.set - 2.5).toFixed(0)}:30–${w.set.toFixed(0)}:30`;
    return this.head('Weather') + `<div class="ph-wx ${esc(w.type)}"><small>${esc(E.regionName(E.region()))}</small><b>${Math.round(w.temp)}°</b><span>${esc(w.name)}</span><small>Wind ${esc(w.windDir)} ${w.wind.toFixed(0)} m/s · feels like ${Math.round(w.feels)}°</small></div>
      <div class="ph-hours">${hrs.join('')}</div>
      <div class="ph-tiles"><div><small>Sunrise</small><b>${fmtH(w.rise)}</b></div><div><small>Sunset</small><b>${fmtH(w.set)}</b></div><div><small>Season</small><b>${esc(SEASON_NAMES[c.si])}</b></div><div><small>Moon</small><b>${esc(w.moon)}</b></div></div>
      <h4>Outlook</h4>${w.outlook.map(o => `<div class="ph-tag"><div><b>${esc(o.day)}</b><small>${esc(o.note)}</small></div><em>${esc(o.name)} · ${Math.round(o.hi)}°/${Math.round(o.lo)}°</em></div>`).join('')}
      <h4>Game movement</h4><p class="ph-note">Peak movement ${esc(moveT)}.${E.CAR().rut() ? ' Bulls are bugling: the rut is on.' : ''} Wind from the ${esc(w.windDir)}: hunt into it.</p>`;
  }
  // ---------------------------------------------------------------- ranger profile
  app_ranger() {
    const E = this.E, CAR = E.CAR(), C = CAR.C;
    return this.head('Ranger') + `<div class="ph-prof big"><i class="av">${esc((E.S().look.name || 'R')[0].toUpperCase())}</i><div><b>${esc(E.S().look.name || 'Ranger')}</b><small>${esc(CAR.rankName())} · ${C.rep} rep · ${C.done || 0} jobs done</small></div></div>
      ${Object.entries(SKILLS).map(([id, sk]) => { const L = CAR.lvl(id); return `<div class="ph-skill"><b>${esc(sk.name)}</b><i><b style="width:${L * 10}%"></b></i><em>${L}</em></div>`; }).join('')}
      <div class="qb"><button class="btn" id="phSk">Skills & perks</button><button class="btn" id="phRec">Record book</button></div>`;
  }
  after_ranger(b) { b.querySelector('#phSk').onclick = () => { this.close(); this.E.openPanel('skills'); }; b.querySelector('#phRec').onclick = () => { this.close(); this.E.openPanel('records'); }; }
}
const fmtH = h => `${Math.floor(h) % 12 || 12}:${String(Math.round(h % 1 * 60)).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
