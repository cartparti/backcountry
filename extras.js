// extras.js — the "overnight" features. Everything here hangs off a small engine interface (E) so game.js only
// needs a handful of hooks. Saved state lives in S.xt.
//
//   Logbook (phone): Today (daily challenges), Badges (achievements), Explore (% of each region walked or driven),
//                    Journal (an automatic diary), Kit (ground blind, scent killer, roadside assistance)
//   Field finds:     rockhounding (agate, jasper, geodes, trilobites, petrified wood, obsidian, topaz, quartz) and
//                    shed antlers in late winter and spring
//   Shooting range:  steel plates at 50/100/200/300 m beside the Juniper Basin ranger station
//   Hunting:         ground blind, scent killer spray, hunting pressure (shooting an area makes game jumpy)
//   Sky:             shooting stars and meteor showers, the Milky Way on clear dark nights, rainbows after rain
//   Sound:           a truck radio with three procedural stations, a harmonica by the campfire
//   Fishing:         catch and release

import { cal, MONTHS } from './career.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const hashS = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; };
const money = n => '$' + Math.round(n).toLocaleString('en-US');

// ---------------------------------------------------------------- field finds
export const ROCKS = {
  agate: { name: 'Banded agate', v: 35, c: 0xd0603a, c2: 0xf0d0a0, shape: 'pebble', desc: 'Layers of chalcedony laid down in old gas pockets in lava.' },
  jasper: { name: 'Red jasper', v: 25, c: 0xa8322a, c2: 0x6a1a14, shape: 'pebble', desc: 'Opaque quartz coloured brick red by iron.' },
  geode: { name: 'Geode', v: 60, c: 0x8a8478, c2: 0xc8c0f0, shape: 'geode', desc: 'A plain lump outside. Crack it and it\'s lined with crystal.' },
  trilobite: { name: 'Trilobite fossil', v: 90, c: 0x5a5650, c2: 0x2a2826, shape: 'fossil', desc: 'A 500-million-year-old sea creature from the shale of the western ranges.' },
  wood: { name: 'Petrified wood', v: 45, c: 0x8a5a3a, c2: 0xd0a060, shape: 'log', desc: 'A tree turned to stone, its rings still showing.' },
  obsidian: { name: 'Obsidian', v: 30, c: 0x141418, c2: 0x40404a, shape: 'shard', desc: 'Volcanic glass. Ancient hunters knapped it into points.' },
  topaz: { name: 'Topaz crystal', v: 120, c: 0xe8a040, c2: 0xfff0c0, shape: 'crystal', desc: 'Sherry-coloured crystals weathered out of the rhyolite.' },
  quartz: { name: 'Quartz crystal', v: 40, c: 0xe8eef8, c2: 0xffffff, shape: 'crystal', desc: 'Clear six-sided points from the granite.' },
};
const ROCK_REGIONS = {
  redcanyon: ['agate', 'jasper', 'wood', 'geode'], silver: ['geode', 'agate', 'jasper', 'wood'], salt: ['trilobite', 'topaz', 'obsidian'],
  basin: ['obsidian', 'agate', 'wood'], wasatch: ['quartz', 'quartz', 'jasper'], home: ['jasper', 'agate'],
};
const SHED_REGIONS = { wasatch: 34, basin: 26, home: 14 };
const SHED_VALUE = 45;
const shedSeason = c => c.m >= 5 && c.m <= 8; // Feb to May: bulls and bucks drop their antlers after the rut

// ---------------------------------------------------------------- achievements
const total = o => Object.values(o || {}).reduce((a, b) => a + (typeof b === 'number' ? b : b.n || 0), 0);
export const ST = {
  kills: S => (S.log.deer || 0) + (S.log.elk || 0) + (S.log.bighorn || 0),
  fish: S => total(S.log.fish),
  fishSp: S => Object.keys(S.log.fish || {}).length,
  km: S => S.log.km || 0,
  found: S => Object.keys(S.found || {}).length,
  earned: S => S.earned || 0,
  rocks: S => total(S.xt.rockLog),
  rockTypes: S => Object.keys(S.xt.rockLog).filter(k => S.xt.rockLog[k] > 0).length,
  sheds: S => S.xt.sheds || 0,
  range: S => S.xt.range.hits || 0,
  released: S => S.xt.released || 0,
  fires: S => S.xt.fires || 0,
  tunes: S => S.xt.tunes || 0,
  tows: S => S.xt.tows || 0,
  rainbows: S => S.xt.rainbows || 0,
  meteors: S => S.xt.meteors || 0,
  dailies: S => S.xt.dailyDone || 0,
  posts: S => (S.phone && S.phone.posts ? S.phone.posts.length : 0),
  day: S => S.day,
};
export const ACH = [
  ['first_kill', 'First harvest', 'Take your first legal big-game animal.', S => ST.kills(S) >= 1, 100],
  ['kills10', 'Full freezer', 'Ten legal animals taken.', S => ST.kills(S) >= 10, 400],
  ['first_fish', 'First cast', 'Land a fish.', S => ST.fish(S) >= 1, 50],
  ['fish25', 'Angler', 'Land 25 fish.', S => ST.fish(S) >= 25, 300],
  ['fish_sp5', 'Five of a kind', 'Catch five different species of fish.', S => ST.fishSp(S) >= 5, 300],
  ['release', 'Catch and release', 'Let a fish go.', S => ST.released(S) >= 1, 50],
  ['release10', 'Conservationist', 'Release ten fish.', S => ST.released(S) >= 10, 250],
  ['km10', 'Dirt under the tyres', 'Drive 10 km.', S => ST.km(S) >= 10, 100],
  ['km100', 'Long haul', 'Drive 100 km.', S => ST.km(S) >= 100, 500],
  ['found5', 'Off the map', 'Discover five places.', S => ST.found(S) >= 5, 100],
  ['found20', 'Trailblazer', 'Discover twenty places.', S => ST.found(S) >= 20, 400],
  ['ex50', 'Know the land', 'Explore half of any region.', (S, X) => X.bestPct() >= 50, 500],
  ['ex90', 'Every corner', 'Explore 90% of any region.', (S, X) => X.bestPct() >= 90, 1500],
  ['tour', 'Grand tour', 'Set foot in all six regions.', (S, X) => X.regionsVisited() >= 6, 600],
  ['rock1', 'Rockhound', 'Pick up your first rock or fossil.', S => ST.rocks(S) >= 1, 50],
  ['rockset', 'Cabinet of curiosities', 'Collect every kind of rock and fossil.', S => ST.rockTypes(S) >= Object.keys(ROCKS).length, 800],
  ['shed1', 'Shed hunter', 'Find a shed antler.', S => ST.sheds(S) >= 1, 75],
  ['shed10', 'Bone pile', 'Find ten shed antlers.', S => ST.sheds(S) >= 10, 350],
  ['range1', 'Ring the steel', 'Hit a plate at the range.', S => ST.range(S) >= 1, 40],
  ['range300', 'Long-range steel', 'Hit the 300 m plate.', S => (S.xt.range.at[300] || 0) >= 1, 250],
  ['rangeall', 'Clean card', 'Hit all four plates.', S => [50, 100, 200, 300].every(d => (S.xt.range.at[d] || 0) > 0), 300],
  ['fire1', 'Fire starter', 'Light a campfire.', S => ST.fires(S) >= 1, 40],
  ['tune', 'Campfire song', 'Play the harmonica by the fire.', S => ST.tunes(S) >= 1, 40],
  ['rainbow', 'End of the rainbow', 'See a rainbow after a storm.', S => ST.rainbows(S) >= 1, 120],
  ['meteor', 'Make a wish', 'See a shooting star.', S => ST.meteors(S) >= 1, 80],
  ['earn5k', 'Making a living', 'Earn $5,000.', S => ST.earned(S) >= 5000, 250],
  ['earn50k', 'Backcountry baron', 'Earn $50,000.', S => ST.earned(S) >= 50000, 2000],
  ['week', 'A week in the hills', 'See day 8.', S => ST.day(S) >= 8, 150],
  ['year', 'Full circle', 'Live through a whole year of seasons.', S => ST.day(S) >= 49, 1000],
  ['daily1', 'Odd jobs', 'Finish a daily challenge.', S => ST.dailies(S) >= 1, 50],
  ['daily15', 'Regular', 'Finish fifteen daily challenges.', S => ST.dailies(S) >= 15, 500],
  ['tow', 'Roadside rescue', 'Call a tow truck.', S => ST.tows(S) >= 1, 25],
];

// ---------------------------------------------------------------- daily challenges: three a day, the same for everyone on a given day
const DAILY = [
  { id: 'fish2', text: 'Land 2 fish', st: 'fish', n: 2, pay: 120 },
  { id: 'km5', text: 'Drive 5 km', st: 'km', n: 5, pay: 100 },
  { id: 'find1', text: 'Discover a new place', st: 'found', n: 1, pay: 150 },
  { id: 'rock2', text: 'Find 2 rocks or fossils', st: 'rocks', n: 2, pay: 120 },
  { id: 'range5', text: 'Ring the steel 5 times at the range', st: 'range', n: 5, pay: 120 },
  { id: 'fire1', text: 'Light a campfire', st: 'fires', n: 1, pay: 80 },
  { id: 'earn', text: 'Earn $400', st: 'earned', n: 400, pay: 100 },
  { id: 'kill1', text: 'Take a legal animal', st: 'kills', n: 1, pay: 200, when: c => c.si === 0 },
  { id: 'rel1', text: 'Release a fish', st: 'released', n: 1, pay: 90 },
  { id: 'tune1', text: 'Play a tune by the fire', st: 'tunes', n: 1, pay: 60 },
  { id: 'post1', text: 'Post a photo to Trailfeed', st: 'posts', n: 1, pay: 100 },
  { id: 'shed1', text: 'Find a shed antler', st: 'sheds', n: 1, pay: 140, when: shedSeason },
];

// ---------------------------------------------------------------- radio: three procedural stations
const STATIONS = [
  { id: 'country', name: 'KJNP 94.1 · Juniper Country', bpm: 104 },
  { id: 'desert', name: 'High Desert Public Radio 88.5', bpm: 60 },
  { id: 'wx', name: 'NOAA weather band 162.55', bpm: 0 },
];
const NOTE = n => 440 * Math.pow(2, (n - 69) / 12);
// original little tunes (MIDI notes, 0 = rest), one per beat
const TUNES = [
  [67, 69, 72, 72, 74, 72, 69, 67, 64, 67, 69, 0, 67, 64, 62, 60, 62, 64, 67, 67, 69, 67, 64, 62, 60, 0, 0, 0],
  [60, 64, 67, 69, 67, 64, 62, 0, 62, 64, 67, 64, 62, 60, 57, 0, 57, 60, 62, 64, 67, 69, 72, 69, 67, 64, 60, 0],
  [64, 67, 69, 69, 67, 64, 67, 72, 69, 67, 64, 0, 62, 64, 67, 64, 62, 60, 62, 0, 64, 62, 60, 57, 60, 0, 0, 0],
];

export class Extras {
  constructor(E) {
    this.E = E; this.t = 0; this.exT = 0; this.findT = 0; this.meteors = []; this.lastMeteor = -1e9; this.rain = 0; this.rbK = 0; this.rbT = 0;
    this.radio = { on: false, st: 0, next: 0, bar: 0, step: 0, node: null }; this.tuneUntil = 0; this.findMeshes = new Map(); this.lastCatch = null;
    this.range = null; this.blindMesh = null; this.spots = {}; this.pending = [];
    this.buildSky();
  }
  get S() { return this.E.S(); }
  // ---------------------------------------------------------------- save state
  init() {
    const S = this.S;
    const xt = S.xt || (S.xt = {});
    Object.assign(xt, Object.assign({ ach: {}, daily: null, dailyDone: 0, jr: [], ex: {}, taken: {}, rocks: {}, rockLog: {}, sheds: 0, blind: null, scent: 0, press: {}, range: { hits: 0, at: {}, xpDay: 0, xp: 0 }, released: 0, fires: 0, tunes: 0, tows: 0, rainbows: 0, meteors: 0, last: null }, xt));
    xt.range.at = xt.range.at || {};
    this.exSets = {}; for (const [k, v] of Object.entries(xt.ex)) this.exSets[k] = new Set(v);
    if (!xt.last) xt.last = this.snap();
    this.ensureDaily();
    this.placeBlind(); this.clearFinds();
  }
  snap() { const S = this.S, o = {}; for (const k of Object.keys(ST)) o[k] = ST[k](S); o.foundIds = Object.keys(S.found || {}); o.fishN = Object.fromEntries(Object.entries(S.log.fish || {}).map(([k, v]) => [k, v.n])); return o; }
  hours() { const S = this.S; return S.day * 24 + S.time; }
  // ---------------------------------------------------------------- per-frame
  update(dt, playing) {
    const S = this.S; if (!S || !S.xt) return;
    this.skyTick(dt);
    this.radioTick();
    if (!playing) return;
    this.t -= dt;
    if (this.t <= 0) { this.t = 1; this.poll(); }
    this.exT -= dt; if (this.exT <= 0) { this.exT = 2; this.explore(); }
    this.findT -= dt; if (this.findT <= 0) { this.findT = 0.5; this.findsTick(); }
    if (this.range) this.rangeTick(dt);
    if (this.blindMesh) { const b = S.xt.blind, inB = this.inBlind(); if (inB && !this.wasIn) this.E.toast('You\'re in the blind: game can\'t see you move. Keep the wind in your face, though.'); this.wasIn = inB; }
  }
  // ---------------------------------------------------------------- stat diffs: journal, achievements, dailies
  poll() {
    const S = this.S, xt = S.xt, E = this.E, now = this.snap(), was = xt.last, c = cal(S.day);
    if (now.day !== was.day) this.log('day', `Day ${S.day} · ${c.month} ${c.dom}, ${c.season}. Woke up in ${E.regionName()}.`);
    if (now.kills > was.kills) this.log('hunt', `Took a ${E.lastKill() || 'big-game animal'} in ${E.regionName()}.`);
    for (const [sp, n] of Object.entries(now.fishN)) if (n > (was.fishN[sp] || 0)) { const f = S.log.fish[sp]; this.log('fish', `Landed a ${E.fishName(sp)}${f && f.best ? ` (best so far ${f.best.toFixed(1)} kg)` : ''}.`); }
    for (const id of now.foundIds) if (!was.foundIds.includes(id)) { const A = E.area(id); if (A) this.log('find', `Found ${A.name}.`); }
    xt.last = now;
    // achievements
    for (const [id, name, desc, test, pay] of ACH) if (!xt.ach[id] && test(S, this)) {
      xt.ach[id] = S.day; this.pending.push(() => { E.card('Badge earned', `${name} · +${money(pay)}`, 'star'); E.jingle([659, 784, 988, 1319]); S.cash += pay; S.earned = (S.earned || 0) + pay; });
      this.log('badge', `Badge: ${name}. ${desc}`);
    }
    if (this.pending.length) this.pending.shift()();
    // dailies
    this.ensureDaily(); const D = xt.daily;
    for (const it of D.list) {
      if (it.done) continue; const def = DAILY.find(d => d.id === it.id); if (!def) continue;
      const have = ST[def.st](S) - it.base;
      if (have >= def.n) {
        it.done = true; xt.dailyDone++; S.cash += def.pay; S.earned = (S.earned || 0) + def.pay;
        E.toast(`Daily challenge done: ${def.text} · +${money(def.pay)}`); E.jingle([784, 988]); this.log('daily', `Daily challenge: ${def.text}.`);
        if (D.list.every(x => x.done) && !D.swept) { D.swept = true; S.cash += 150; S.earned += 150; setTimeout(() => { E.card('Daily sweep', 'All three challenges · +$150', 'star'); E.jingle([523, 659, 784, 1046]); }, 1500); }
      }
    }
  }
  ensureDaily() {
    const S = this.S, xt = S.xt; if (xt.daily && xt.daily.day === S.day) return;
    const c = cal(S.day), r = rnd(hashS('daily' + S.day)), pool = DAILY.filter(d => !d.when || d.when(c)), list = [];
    while (list.length < 3 && pool.length) { const d = pool.splice(Math.floor(r() * pool.length), 1)[0]; list.push({ id: d.id, base: ST[d.st](S), done: false }); }
    xt.daily = { day: S.day, list, swept: false };
  }
  dailyProgress(it) { const def = DAILY.find(d => d.id === it.id); if (!def) return [0, 1, '']; return [clamp(ST[def.st](this.S) - it.base, 0, def.n), def.n, def.text, def.pay]; }
  log(kind, txt) {
    const S = this.S, jr = S.xt.jr; jr.unshift({ d: S.day, t: Math.round(S.time * 100) / 100, k: kind, txt }); if (jr.length > 160) jr.length = 160;
  }
  // ---------------------------------------------------------------- exploration: 80 m cells inside each region's circle
  explore() {
    const S = this.S, E = this.E, R = E.regionAt(S.p.x, S.p.z), C = 80;
    const p = S.inTruck ? S.veh : S.p, ix = Math.floor((p.x - R.x) / C), iz = Math.floor((p.z - R.z) / C), n = Math.ceil(R.r / C);
    if (Math.abs(ix) > n || Math.abs(iz) > n) return;
    const set = this.exSets[R.id] || (this.exSets[R.id] = new Set()), before = this.pct(R.id);
    let added = false;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { // you can see a little around you
      const cx = ix + dx, cz = iz + dz; if (((cx + 0.5) * C) ** 2 + ((cz + 0.5) * C) ** 2 > R.r * R.r) continue;
      const key = (cx + 64) * 128 + (cz + 64); if (!set.has(key)) { set.add(key); added = true; }
    }
    if (!added) return;
    S.xt.ex[R.id] = [...set];
    const after = this.pct(R.id);
    for (const m of [25, 50, 75, 100]) if (before < m && after >= m) {
      const pay = { 25: 250, 50: 600, 75: 1200, 100: 3000 }[m]; S.cash += pay; S.earned = (S.earned || 0) + pay;
      E.card(`${R.name}`, `${m}% explored · +${money(pay)}`, 'map'); E.jingle([523, 784, 1046]); this.log('explore', `Explored ${m}% of ${R.name}.`);
    }
  }
  cells(id) {
    if (!this._cells) this._cells = {};
    if (this._cells[id]) return this._cells[id];
    const R = this.E.regions().find(r => r.id === id), C = 80, n = Math.ceil(R.r / C); let k = 0;
    for (let x = -n; x <= n; x++) for (let z = -n; z <= n; z++) if (((x + 0.5) * C) ** 2 + ((z + 0.5) * C) ** 2 <= R.r * R.r) k++;
    return this._cells[id] = k;
  }
  pct(id) { const s = this.exSets[id]; return s ? Math.min(100, Math.floor(s.size / this.cells(id) * 1000) / 10) : 0; }
  bestPct() { return Math.max(0, ...this.E.regions().map(r => this.pct(r.id))); }
  regionsVisited() { return this.E.regions().filter(r => this.exSets[r.id] && this.exSets[r.id].size).length; }
  // ---------------------------------------------------------------- field finds
  spotsFor(R) {
    if (this.spots[R.id]) return this.spots[R.id];
    const E = this.E, r = rnd(hashS('finds' + R.id)), out = [];
    const rk = ROCK_REGIONS[R.id] || [], nR = rk.length ? 70 : 0, nS = SHED_REGIONS[R.id] || 0;
    const place = (kind, type, i) => {
      for (let tries = 0; tries < 12; tries++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R.r * 0.86, x = R.x + Math.cos(a) * d, z = R.z + Math.sin(a) * d;
        if (E.groundAt(x, z) < E.WATER + 0.4) continue;
        out.push({ id: `${R.id}:${kind}:${i}`, kind, type, x, z, rot: r() * 6.283 }); return;
      }
    };
    for (let i = 0; i < nR; i++) place('rock', rk[Math.floor(r() * rk.length)], i);
    for (let i = 0; i < nS; i++) place('shed', r() < 0.55 ? 'elk' : 'deer', i);
    return this.spots[R.id] = out;
  }
  available(f) {
    const S = this.S, t = S.xt.taken[f.id];
    if (f.kind === 'shed' && !shedSeason(cal(S.day))) return false;
    return !(t && S.day - t < (f.kind === 'shed' ? 48 : 8)); // rocks weather out again; sheds come back next spring
  }
  findsTick() {
    const S = this.S, E = this.E; if (S.inTruck) { this.near = null; return; }
    const R = E.regionAt(S.p.x, S.p.z), list = this.spotsFor(R), seen = new Set();
    let best = null, bd = 2.6;
    for (const f of list) {
      const d = Math.hypot(f.x - S.p.x, f.z - S.p.z); if (d > 45 || !this.available(f)) continue;
      seen.add(f.id); if (!this.findMeshes.has(f.id)) this.findMeshes.set(f.id, this.makeFind(f));
      if (d < bd) { bd = d; best = f; }
    }
    for (const [id, m] of this.findMeshes) if (!seen.has(id)) { E.scene.remove(m); this.findMeshes.delete(id); }
    this.near = best;
  }
  clearFinds() { for (const m of this.findMeshes.values()) this.E.scene.remove(m); this.findMeshes.clear(); }
  makeFind(f) { // one template per type; clones share geometry and materials
    const key = f.kind === 'rock' ? f.type : 'shed_' + f.type, tpl = (this._tpl || (this._tpl = {}))[key] || (this._tpl[key] = this.buildFind(f));
    const g = tpl.clone(); g.position.set(f.x, this.E.groundAt(f.x, f.z), f.z); g.rotation.y = f.rot; this.E.scene.add(g); return g;
  }
  buildFind(f) {
    const T = this.E.THREE, g = new T.Group();
    if (f.kind === 'rock') {
      const R = ROCKS[f.type], m = new T.MeshStandardMaterial({ color: R.c, roughness: R.shape === 'shard' || R.shape === 'crystal' ? 0.15 : 0.6, metalness: 0.05, flatShading: true });
      let geo;
      if (R.shape === 'crystal') { geo = new T.CylinderGeometry(0, 0.07, 0.24, 6); const m2 = new T.Mesh(geo, m); m2.position.y = 0.1; m2.rotation.z = 0.3; g.add(m2); const m3 = new T.Mesh(geo, m); m3.position.set(0.06, 0.07, 0.02); m3.rotation.z = -0.5; m3.scale.setScalar(0.7); g.add(m3); }
      else if (R.shape === 'log') { geo = new T.CylinderGeometry(0.11, 0.12, 0.42, 9); const mm = new T.Mesh(geo, m); mm.rotation.z = Math.PI / 2; mm.position.y = 0.1; g.add(mm); const ring = new T.Mesh(new T.CircleGeometry(0.105, 9), new T.MeshStandardMaterial({ color: R.c2, roughness: 0.5 })); ring.position.set(0.211, 0.1, 0); ring.rotation.y = Math.PI / 2; g.add(ring); }
      else if (R.shape === 'fossil') { geo = new T.CylinderGeometry(0.2, 0.22, 0.05, 10); const slab = new T.Mesh(geo, m); slab.position.y = 0.03; g.add(slab); const bug = new T.Mesh(new T.SphereGeometry(0.08, 8, 5), new T.MeshStandardMaterial({ color: R.c2, roughness: 0.7 })); bug.scale.set(0.7, 0.25, 1); bug.position.y = 0.06; g.add(bug); }
      else if (R.shape === 'shard') { geo = new T.TetrahedronGeometry(0.13); const mm = new T.Mesh(geo, m); mm.position.y = 0.07; g.add(mm); }
      else { geo = new T.DodecahedronGeometry(R.shape === 'geode' ? 0.14 : 0.1); const mm = new T.Mesh(geo, m); mm.scale.set(1, 0.7, 0.85); mm.position.y = 0.06; g.add(mm); }
    } else { // an antler: main beam and tines
      const m = new T.MeshStandardMaterial({ color: 0xd8c8a8, roughness: 0.8 }), big = f.type === 'elk' ? 1 : 0.6;
      const beam = new T.Mesh(new T.CylinderGeometry(0.025 * big, 0.04 * big, 1.0 * big, 6), m); beam.rotation.z = Math.PI / 2.3; beam.position.y = 0.05; g.add(beam);
      for (let i = 0; i < (f.type === 'elk' ? 5 : 3); i++) { const t = new T.Mesh(new T.CylinderGeometry(0.012 * big, 0.025 * big, 0.32 * big, 5), m); t.position.set((-0.3 + i * 0.16) * big, 0.12 * big, 0.04); t.rotation.z = -0.4; t.rotation.x = -0.9; g.add(t); }
      const burr = new T.Mesh(new T.SphereGeometry(0.05 * big, 6, 4), m); burr.position.set(0.46 * big, 0.07, 0); g.add(burr);
    }
    // a glint so you can spot it: winks in the light
    const sp = new T.Sprite(this.glintMat()); sp.scale.setScalar(0.5); sp.position.y = 0.25; g.add(sp);
    return g;
  }
  glintMat() {
    if (this._gm) return this._gm;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.2, 'rgba(255,240,200,.5)'); gr.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(255,255,255,.9)'; x.fillRect(30, 4, 4, 56); x.fillRect(4, 30, 56, 4);
    const T = this.E.THREE; return this._gm = new T.SpriteMaterial({ map: new T.CanvasTexture(c), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 });
  }
  glintTick(now) { if (this._gm) this._gm.opacity = Math.max(0, Math.sin(now / 420)) ** 6 * 0.9 * (0.3 + this.E.dayK() * 0.7); }
  pickUp(f) {
    const S = this.S, E = this.E; S.xt.taken[f.id] = S.day;
    const m = this.findMeshes.get(f.id); if (m) { E.scene.remove(m); this.findMeshes.delete(f.id); }
    if (f.kind === 'rock') {
      const R = ROCKS[f.type], first = !(S.xt.rockLog[f.type] > 0); S.xt.rocks[f.type] = (S.xt.rocks[f.type] || 0) + 1; S.xt.rockLog[f.type] = (S.xt.rockLog[f.type] || 0) + 1;
      if (first) { E.card(R.name, R.desc, 'star'); this.log('rock', `Found my first ${R.name.toLowerCase()}.`); } else E.toast(`${R.name} · worth about ${money(R.v)} at a trading counter.`);
      E.jingle([880, 1175]); E.xp('survival', 3);
    } else {
      S.xt.sheds++; S.inv.sheds = (S.inv.sheds || 0) + 1;
      E.toast(`A ${f.type === 'elk' ? 'bull elk' : 'mule deer'} shed antler. Sells for about ${money(f.type === 'elk' ? SHED_VALUE * 1.6 : SHED_VALUE)}.`); E.jingle([659, 880]); E.xp('tracking', 6);
      if (S.xt.sheds === 1) this.log('shed', `Found my first shed antler, from a ${f.type === 'elk' ? 'bull elk' : 'mule deer buck'}.`);
    }
    this.findsTick(); E.save();
  }
  rocksN() { return total(this.S.xt.rocks); }
  rocksValue() { return Object.entries(this.S.xt.rocks).reduce((a, [k, n]) => a + n * ((ROCKS[k] || {}).v || 0), 0); }
  sellRocks() { const v = this.rocksValue(); for (const k of Object.keys(this.S.xt.rocks)) this.S.xt.rocks[k] = 0; this.S.xt.rocksSold = (this.S.xt.rocksSold || 0) + v; return v; }
  // ---------------------------------------------------------------- shooting range
  buildRange(hq) {
    const E = this.E, T = E.THREE; if (this.range || !hq) return;
    // pick the bearing with the clearest line of sight out to 300 m
    const ox = hq.x, oz = hq.z; let best = null;
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * Math.PI * 2, bx = ox + Math.cos(a) * 34, bz = oz + Math.sin(a) * 34, by = E.groundAt(bx, bz) + 1.4;
      let ok = 0, worst = 0;
      for (let d = 10; d <= 310; d += 10) { const g = E.groundAt(bx + Math.cos(a) * d, bz + Math.sin(a) * d); if (g < E.WATER) { worst = 99; break; } const lift = g - (by - 0.6 + d * 0.004); worst = Math.max(worst, lift); }
      if (worst < 99) ok = -worst; if (!best || ok > best.ok) best = { ok, a, bx, bz };
    }
    const a = best.a, ux = Math.cos(a), uz = Math.sin(a), g = new T.Group(), steel = new T.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.4, metalness: 0.3 }), post = new T.MeshStandardMaterial({ color: 0x5a4a3a, roughness: 0.9 });
    const wood = new T.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.85 });
    // shooting bench and a sign
    const by = E.groundAt(best.bx, best.bz);
    const bench = new T.Group(); const top = new T.Mesh(new T.BoxGeometry(1.0, 0.07, 1.6), wood); top.position.y = 0.82; bench.add(top);
    for (const [x, z] of [[-0.4, -0.7], [0.4, -0.7], [-0.4, 0.7], [0.4, 0.7]]) { const l = new T.Mesh(new T.BoxGeometry(0.08, 0.82, 0.08), wood); l.position.set(x, 0.41, z); bench.add(l); }
    const seat = new T.Mesh(new T.BoxGeometry(0.35, 0.06, 0.6), wood); seat.position.set(-0.75, 0.46, 0); bench.add(seat);
    const sg = new T.Mesh(new T.BoxGeometry(1.4, 0.7, 0.06), new T.MeshStandardMaterial({ map: this.signTex(), roughness: 0.8 })); sg.position.set(0, 1.6, -1.6); bench.add(sg);
    const sp = new T.Mesh(new T.BoxGeometry(0.08, 1.6, 0.08), post); sp.position.set(0, 0.8, -1.65); bench.add(sp);
    bench.position.set(best.bx, by, best.bz); bench.rotation.y = -a + Math.PI / 2; g.add(bench);
    const plates = [];
    for (const [d, r] of [[50, 0.22], [100, 0.3], [200, 0.45], [300, 0.6]]) {
      const x = best.bx + ux * d, z = best.bz + uz * d, gy = E.groundAt(x, z), hang = new T.Group();
      const frame = new T.Group();
      for (const s of [-1, 1]) { const p = new T.Mesh(new T.BoxGeometry(0.1, 1.9, 0.1), post); p.position.set(s * (r + 0.35), 0.95, 0); frame.add(p); }
      const bar = new T.Mesh(new T.BoxGeometry(r * 2 + 0.85, 0.1, 0.1), post); bar.position.y = 1.85; frame.add(bar);
      const plate = new T.Mesh(new T.CylinderGeometry(r, r, 0.03, 20), steel); plate.rotation.x = Math.PI / 2; plate.position.y = -0.1 - r; hang.add(plate);
      const chain = new T.Mesh(new T.BoxGeometry(0.02, 0.18, 0.02), post); chain.position.y = -0.05; hang.add(chain);
      hang.position.y = 1.8; frame.add(hang);
      const berm = new T.Mesh(new T.SphereGeometry(r * 3 + 2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ color: 0x8a7656, roughness: 1 })); berm.scale.set(1.3, 0.55, 0.6); berm.position.set(0, -0.2, -2.2); frame.add(berm);
      frame.position.set(x, gy, z); frame.rotation.y = -a + Math.PI / 2; g.add(frame);
      plates.push({ d, r, hang, x, z, y: gy + 1.8 - 0.1 - r, swing: 0, sv: 0 });
    }
    E.scene.add(g); this.range = { g, plates, bench: { x: best.bx, z: best.bz }, a };
  }
  signTex() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
    x.fillStyle = '#5a3d24'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#f0e6cc'; x.lineWidth = 6; x.strokeRect(8, 8, 240, 112);
    x.fillStyle = '#f0e6cc'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText('PUBLIC RANGE', 128, 50); x.font = '17px sans-serif'; x.fillText('Steel at 50 · 100 · 200 · 300 m', 128, 82); x.fillText('Eyes & ears on', 128, 104);
    return new this.E.THREE.CanvasTexture(c);
  }
  rayTarget(origin, dir, maxT, drop) {
    if (!this.range) return null; const T = this.E.THREE, s = new T.Sphere(), c = new T.Vector3(), r = new T.Ray(origin, dir), p = new T.Vector3();
    let best = null;
    for (const P of this.range.plates) {
      c.set(P.x, P.y, P.z); const d = c.distanceTo(origin); if (d > maxT + 1) continue;
      if (drop) c.sub(drop(d)); s.set(c, P.r);
      if (r.intersectSphere(s, p)) { const t = p.distanceTo(origin); if (t <= maxT + 1 && (!best || t < best.t)) best = { P, t, p: p.clone() }; }
    }
    return best;
  }
  hitTarget(h, mv) {
    if (!this.S.xt) return;
    const S = this.S, E = this.E, P = h.P, R = S.xt.range, first = !(R.at[P.d] > 0);
    R.hits++; R.at[P.d] = (R.at[P.d] || 0) + 1; P.sv += 4 + P.d / 80;
    const delay = (h.t / (mv || 800) + h.t / 343) * 1000; // the ding comes back after the bullet's flight and the sound's
    setTimeout(() => E.atPos(P.x, P.z, () => this.ding(P.r)), delay);
    if (R.xpDay !== S.day) { R.xpDay = S.day; R.xp = 0; }
    if (R.xp < 60) { const n = Math.round(2 + P.d / 50); R.xp += n; E.xp('marks', n); }
    const prize = { 50: 40, 100: 80, 200: 150, 300: 300 }[P.d];
    setTimeout(() => {
      if (first) { S.cash += prize; S.earned = (S.earned || 0) + prize; E.card(`${P.d} m steel`, `First hit · +${money(prize)}`, 'rifle'); this.log('range', `Rang the ${P.d} m plate for the first time.`); }
      else E.toast(`Ding! ${P.d} m · ${R.at[P.d]} hit${R.at[P.d] === 1 ? '' : 's'} on that plate · ${R.hits} in all`);
    }, delay + 120);
  }
  ding(r) {
    const E = this.E, AC = E.AC(); if (!AC) return;
    const f = 1500 / (0.6 + r * 2.4); E.tone(f, 1.4, 'sine', 0.12, f * 0.995); E.tone(f * 2.76, 0.8, 'sine', 0.05, f * 2.75); E.tone(f * 5.4, 0.3, 'sine', 0.02);
  }
  rangeTick(dt) { for (const P of this.range.plates) { P.sv += (-P.swing * 30 - P.sv * 2.2) * dt; P.swing += P.sv * dt; P.hang.rotation.x = P.swing * 0.5; } }
  rangeCard() {
    const R = this.S.xt.range;
    return `Hits: ${R.hits}. ` + [50, 100, 200, 300].map(d => `${d} m: ${R.at[d] || 0}`).join(' · ') + `. Steel plates hang at 50, 100, 200 and 300 m down the range. Aim, breathe (${this.E.key('sprint')}), squeeze. Your first hit on each plate pays a prize, and every hit builds marksmanship.`;
  }
  // ---------------------------------------------------------------- ground blind, scent, pressure
  placeBlind() {
    const E = this.E, T = E.THREE, b = this.S.xt.blind;
    if (this.blindMesh) { E.scene.remove(this.blindMesh); this.blindMesh = null; }
    if (!b) return;
    const g = new T.Group(), cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d');
    x.fillStyle = '#5a5a3a'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 40; i++) { x.fillStyle = ['#3a3a24', '#7a6a48', '#4a5a30', '#2a2a1a'][i % 4]; x.beginPath(); x.ellipse(Math.random() * 64, Math.random() * 64, 4 + Math.random() * 8, 2 + Math.random() * 5, Math.random() * 3, 0, 7); x.fill(); }
    const tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(2, 2);
    const cloth = new T.MeshStandardMaterial({ map: tx, roughness: 1 });
    const hub = new T.Mesh(new T.CylinderGeometry(0.9, 1.15, 1.75, 6, 1), cloth); hub.position.y = 0.87; g.add(hub);
    const roof = new T.Mesh(new T.ConeGeometry(1.0, 0.35, 6), cloth); roof.position.y = 1.9; g.add(roof);
    const win = new T.MeshBasicMaterial({ color: 0x0a0a08 });
    for (let i = 0; i < 3; i++) { const w = new T.Mesh(new T.PlaneGeometry(0.55, 0.2), win); const a = i * 2.094; w.position.set(Math.sin(a) * 1.0, 1.25, Math.cos(a) * 1.0); w.rotation.y = a; w.rotation.x = -0.12; g.add(w); }
    g.position.set(b.x, E.groundAt(b.x, b.z), b.z); g.rotation.y = b.r || 0; E.scene.add(g); this.blindMesh = g;
  }
  setBlind() {
    const S = this.S, E = this.E;
    if (S.inTruck) return E.toast('Get out of the rig first.');
    if (!(S.inv.blind > 0) && !S.xt.blind) return E.toast('You don\'t own a ground blind. They\'re in the outfitter list at any trading counter.');
    const R = E.regionAt(S.p.x, S.p.z), f = S.p.face || 0, x = S.p.x + Math.sin(f) * 0.2, z = S.p.z + Math.cos(f) * 0.2;
    S.xt.blind = { x, z, r: f, region: R.id }; this.placeBlind(); E.toast('Blind set up. Sit inside: game won\'t see you move, but they can still smell you.'); E.save();
  }
  packBlind() { this.S.xt.blind = null; this.placeBlind(); this.E.toast('Blind packed away. Set it up again from the Logbook\'s Kit tab.'); this.E.save(); }
  inBlind() { const S = this.S, b = S && S.xt && S.xt.blind; return !!(b && !S.inTruck && Math.hypot(S.p.x - b.x, S.p.z - b.z) < 1.15); }
  useScent() {
    const S = this.S, E = this.E; if (!(S.inv.scent > 0)) return E.toast('Out of scent killer. Buy more at a trading counter.');
    S.inv.scent--; S.xt.scent = this.hours() + 4; E.toast('Psst-psst. Scent killer on boots and clothes: game smells you from half as far for the next 4 hours.'); E.noise(0.4, 5000, 0.05, 'highpass'); E.save();
  }
  scentK() { if (!this.S || !this.S.xt) return 1; return this.S.xt.scent > this.hours() ? 0.5 : 1; }
  pressKey(x, z) { return `${this.E.regionAt(x, z).id}:${Math.floor(x / 250)}:${Math.floor(z / 250)}`; }
  pressure(x, z) { const p = this.S.xt.press[this.pressKey(x, z)]; if (!p) return 0; return Math.max(0, p[0] - (this.hours() - p[1]) / 24); }
  onShot(x, z) {
    if (!this.S || !this.S.xt) return;
    const S = this.S, k = this.pressKey(x, z), v = Math.min(5, this.pressure(x, z) + 1); S.xt.press[k] = [v, this.hours()];
    if (v >= 3 && !(S.xt.pressTold > this.hours() - 24)) { S.xt.pressTold = this.hours(); setTimeout(() => this.E.toast('All this shooting has the game here on edge. Let it rest a day or two, or hunt somewhere quieter.'), 2500); }
    const ks = Object.keys(S.xt.press); if (ks.length > 60) for (const kk of ks) if (this.pressure(...kk.split(':').slice(1).map(n => n * 250 + 1)) <= 0) delete S.xt.press[kk];
  }
  senseK(inTruck) { if (inTruck || !this.S || !this.S.xt) return 1; const S = this.S; let k = 1 + Math.min(0.6, this.pressure(S.p.x, S.p.z) * 0.12); if (this.inBlind()) k *= 0.3; return k; }
  // ---------------------------------------------------------------- roadside assistance
  towQuote() {
    const E = this.E, S = this.S, R = E.regionAt(S.veh.x, S.veh.z), gs = E.garages(R.id);
    if (!gs.length) return null;
    let best = null; for (const A of gs) { const d = Math.hypot(A.x - S.veh.x, A.z - S.veh.z); if (!best || d < best.d) best = { A, d }; }
    return { A: best.A, d: best.d, cost: Math.round((120 + best.d * 0.18) / 5) * 5 };
  }
  tow() {
    const E = this.E, S = this.S, q = this.towQuote();
    if (!q) return E.toast('No tow company will come out this far. You\'ll have to winch yourself out.');
    if (E.signal() < 1) return E.toast('No signal here. Walk up high to call for a tow.');
    if (S.cash < q.cost) return E.toast(`The tow costs ${money(q.cost)}. You don't have enough.`);
    S.cash -= q.cost; S.xt.tows++; this.log('tow', `Called a tow: hauled to ${q.A.name} for ${money(q.cost)}.`);
    E.towTo(q.A); E.toast(`The tow truck hauls your rig to ${q.A.name}. ${money(q.cost)}.`);
  }
  fuelCall() {
    const E = this.E, S = this.S; if (E.signal() < 1) return E.toast('No signal here.');
    const c = E.fuel(); if (!c) return; if (c.fuel > c.tank * 0.6) return E.toast('Your tank is more than half full.');
    const cost = 90; if (S.cash < cost) return E.toast(`Fuel delivery is ${money(cost)}.`);
    S.cash -= cost; c.fuel = Math.min(c.tank, c.fuel + 30); E.toast(`A ranger drops off 30 L of fuel at your rig. ${money(cost)}.`); E.save();
  }
  // ---------------------------------------------------------------- catch and release
  onCatch(sp, kg) { this.lastCatch = { sp, kg, at: performance.now() }; }
  canRelease() { const c = this.lastCatch; return c && performance.now() - c.at < 15000 && !this.S.inTruck; }
  release() {
    const S = this.S, E = this.E, c = this.lastCatch; if (!c) return; this.lastCatch = null;
    const i = S.inv.fish.map(f => f.sp === c.sp && f.kg === c.kg).lastIndexOf(true); if (i >= 0) S.inv.fish.splice(i, 1);
    S.xt.released++; E.xp('angling', 8); E.splash(); E.toast(`You ease the ${E.fishName(c.sp).toLowerCase()} back into the water. It kicks off into the deep.`);
    if (S.xt.released === 1) this.log('fish', `Let a ${E.fishName(c.sp).toLowerCase()} go.`);
  }
  // ---------------------------------------------------------------- campfire harmonica
  playTune() {
    const E = this.E, S = this.S, AC = E.AC(); if (!AC) return;
    if (performance.now() < this.tuneUntil) return;
    const tune = TUNES[S.xt.tunes % TUNES.length], beat = 0.42, t0 = AC.currentTime + 0.1;
    tune.forEach((n, i) => { if (n) this.reed(NOTE(n), t0 + i * beat, beat * (tune[i + 1] === 0 ? 1.9 : 0.95)); });
    this.tuneUntil = performance.now() + tune.length * beat * 1000 + 500; S.xt.tunes++;
    E.xp('survival', 3); E.toast('You pull out the harmonica and play one by the fire.');
    if (E.dogNear()) setTimeout(() => E.howl(), 2500);
    if (E.dayK() < 0.3) setTimeout(() => E.coyote(), tune.length * beat * 1000 + 900); // and something answers from the dark
    E.warm(4);
  }
  reed(f, t, d) {
    const E = this.E, AC = E.AC(), out = E.dest();
    const o1 = AC.createOscillator(), o2 = AC.createOscillator(), lfo = AC.createOscillator(), lg = AC.createGain(), bp = AC.createBiquadFilter(), g = AC.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; o1.frequency.value = f; o2.frequency.value = f * 1.004;
    lfo.frequency.value = 5.5; lg.gain.value = f * 0.008; lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
    bp.type = 'bandpass'; bp.frequency.value = f * 2.2; bp.Q.value = 1.4;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.05); g.gain.setValueAtTime(0.045, t + d * 0.7); g.gain.linearRampToValueAtTime(0, t + d);
    o1.connect(bp); o2.connect(bp); bp.connect(g); g.connect(out);
    for (const o of [o1, o2, lfo]) { o.start(t); o.stop(t + d + 0.05); }
  }
  // ---------------------------------------------------------------- truck radio
  radioToggle() {
    const E = this.E, R = this.radio; if (!this.S.inTruck) return;
    if (!E.AC()) return;
    if (!R.on) { R.on = true; R.st = 0; } else if (R.st < STATIONS.length - 1) R.st++; else R.on = false;
    R.next = 0; R.step = 0; this.S.xt.radio = R.on ? R.st : -1;
    E.toast(R.on ? `📻 ${STATIONS[R.st].name}` : '📻 Radio off'); E.click();
    if (R.on && STATIONS[R.st].id === 'wx') this.wxReport();
  }
  radioOut() {
    const E = this.E, AC = E.AC(), R = this.radio;
    if (!R.node) { // a small dashboard speaker: band-limited and a little crunchy
      const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180;
      const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200;
      const g = AC.createGain(); g.gain.value = 0.9; hp.connect(lp); lp.connect(g); g.connect(E.dest());
      R.node = hp; R.gain = g;
    }
    return R.node;
  }
  radioTick() {
    const E = this.E, R = this.radio, AC = E.AC(); if (!AC || !R.on) return;
    if (!this.S.inTruck) { R.on = false; return; }
    const st = STATIONS[R.st], out = this.radioOut(); R.gain.gain.value = E.signal() < 1 ? 0.4 : 0.9;
    if (st.id === 'wx') { if (AC.currentTime > R.next) { R.next = AC.currentTime + 18; this.wxTone(out); } return; }
    if (R.next < AC.currentTime) R.next = AC.currentTime + 0.05;
    const beat = 60 / st.bpm;
    while (R.next < AC.currentTime + 0.4) { this.radioStep(st, R.step, R.next, beat, out); R.next += beat / 2; R.step++; }
  }
  radioStep(st, i, t, beat, out) {
    const AC = this.E.AC();
    const prog = st.id === 'country' ? [[55, 59, 62], [55, 59, 62], [60, 64, 67], [55, 59, 62], [62, 66, 69], [60, 64, 67], [55, 59, 62], [62, 66, 69]] : [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
    const bar = Math.floor(i / 8) % prog.length, ch = prog[bar], half = i % 8;
    const voice = (f, d, type, g, at = t) => { const o = AC.createOscillator(), gg = AC.createGain(); o.type = type; o.frequency.value = f; gg.gain.setValueAtTime(0, at); gg.gain.linearRampToValueAtTime(g, at + 0.01); gg.gain.exponentialRampToValueAtTime(0.0008, at + d); o.connect(gg); gg.connect(out); o.start(at); o.stop(at + d + 0.05); };
    if (st.id === 'country') {
      if (half % 4 === 0) voice(NOTE(ch[0] - 24), beat * 0.9, 'triangle', 0.09);               // boom
      if (half % 4 === 2) voice(NOTE(ch[2] - 24), beat * 0.9, 'triangle', 0.07);               // chick
      if (half % 2 === 1) { for (const n of ch) voice(NOTE(n), beat * 0.35, 'sawtooth', 0.012); } // strum
      if (half % 2 === 1) { const b = AC.createBufferSource(); b.buffer = this.E.noiseBuf(); const f = AC.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 5000; const g = AC.createGain(); g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.08); b.connect(f); f.connect(g); g.connect(out); b.start(t, Math.random()); b.stop(t + 0.1); }
      const mel = [0, 2, 4, 2, 7, 4, 2, 0][(i * 3 + bar) % 8]; if (half === 0 || half === 3 || half === 6) voice(NOTE(ch[0] + 12 + mel), beat * 0.8, 'square', 0.014);
    } else {
      if (half === 0) for (const n of ch) voice(NOTE(n), beat * 8, 'sine', 0.02);
      if (half % 3 === 0) voice(NOTE(ch[(i >> 1) % ch.length] + 12), beat * 2.5, 'triangle', 0.016);
    }
  }
  wxTone(out) { const E = this.E, AC = E.AC(), o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = 1050; g.gain.value = 0.03; o.connect(g); g.connect(out); o.start(); o.stop(AC.currentTime + 0.5); setTimeout(() => { if (this.radio.on && STATIONS[this.radio.st].id === 'wx') this.wxReport(); }, 700); }
  wxReport() { const w = this.E.weather(); this.E.toast(`📻 "…for ${this.E.regionName()}: ${w.name.toLowerCase()}, ${Math.round(w.temp)} degrees, wind ${w.wind}. ${w.next}"`); }
  // ---------------------------------------------------------------- the sky: meteors, the Milky Way, rainbows
  buildSky() {
    const T = this.E.THREE;
    // the Milky Way: a soft band painted once onto an inside-out sphere that follows the camera
    const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), img = x.createImageData(W, H), r = rnd(77);
    const n2 = new Float32Array(64 * 32).map(() => r());
    const smp = (u, v) => { const X = u * 64, Y = v * 32, i = Math.floor(X), j = Math.floor(Y), fx = X - i, fy = Y - j, g = (a, b) => n2[((b & 31) * 64) + (a & 63)]; return (g(i, j) * (1 - fx) + g(i + 1, j) * fx) * (1 - fy) + (g(i, j + 1) * (1 - fx) + g(i + 1, j + 1) * fx) * fy; };
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const u = px / W, v = py / H, band = v - 0.5 - Math.sin(u * Math.PI * 2) * 0.22, w = Math.exp(-(band * band) / 0.004);
      const cl = smp(u * 3, v * 3) * 0.6 + smp(u * 9, v * 9) * 0.4, dust = smp(u * 14 + 3, v * 14) > 0.62 && Math.abs(band) < 0.03 ? 0.35 : 1;
      const k = clamp(w * (0.35 + cl * 0.9) * dust, 0, 1), o = (py * W + px) * 4;
      img.data[o] = 200 + 40 * cl; img.data[o + 1] = 200 + 30 * cl; img.data[o + 2] = 255; img.data[o + 3] = Math.min(255, k * 330);
    }
    x.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
    this.milky = new T.Mesh(new T.SphereGeometry(570, 32, 16), new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, side: T.BackSide, depthWrite: false, fog: false, blending: T.AdditiveBlending }));
    this.milky.rotation.set(0.5, 0, 0.9); this.milky.renderOrder = -1; this.milky.visible = false; this.E.scene.add(this.milky);
    // meteors: a few short lines with a bright head and a fading tail
    this.metGroup = new T.Group(); this.E.scene.add(this.metGroup);
    for (let i = 0; i < 3; i++) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(6), 3)); g.setAttribute('color', new T.BufferAttribute(new Float32Array([1, 1, 1, 1, 0.7, 0.8, 1, 0]), 4));
      const l = new T.Line(g, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending })); l.visible = false; l.frustumCulled = false; this.metGroup.add(l);
      this.meteors.push({ l, t: 0, life: 0 });
    }
    // the rainbow: a ring 42° around the point opposite the sun, cut at the horizon
    const rg = new T.RingGeometry(0.93, 1, 96, 1, 0, Math.PI * 2);
    this.rainbow = new T.Mesh(rg, new T.ShaderMaterial({
      uniforms: { uK: { value: 0 }, uCamY: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
      vertexShader: 'varying float vR; varying float vY; void main(){ vR = length(position.xy); vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uK; uniform float uCamY; varying float vR; varying float vY;
        vec3 hue(float h){ return clamp(abs(mod(h*6.0+vec3(0.,4.,2.),6.)-3.)-1., 0., 1.); }
        void main(){ float t = (vR - 0.93) / 0.07; if (vY < uCamY - 4.0) discard;
          float a = sin(t * 3.14159) * uK * smoothstep(uCamY - 4.0, uCamY + 30.0, vY);
          gl_FragColor = vec4(hue(0.78 * (1.0 - t)) * a * 0.95, a); }`,
    }));
    this.rainbow.visible = false; this.rainbow.frustumCulled = false; this.E.scene.add(this.rainbow);
  }
  skyTick(dt) {
    const E = this.E, S = this.S, cam = E.camera, now = performance.now(), dayK = E.dayK(), wx = E.wx();
    this.glintTick(now);
    if (!S) return;
    const clear = 1 - clamp((wx.c || 0) * 1.6, 0, 1), dark = clamp((0.22 - dayK) / 0.2, 0, 1);
    // Milky Way
    const mk = dark * clear * (1 - E.moonK() * 0.5) * 0.85;
    this.milky.visible = mk > 0.01; this.milky.material.opacity = mk; this.milky.position.copy(cam.position);
    // meteors
    this.metGroup.position.copy(cam.position);
    const c = cal(S.day), shower = (c.mon === 'Aug' || c.mon === 'Dec') && dark > 0.5;
    if (shower && !this.showerTold && clear > 0.6) { this.showerTold = S.day; E.toast(`${c.mon === 'Aug' ? 'The summer meteor shower peaks tonight.' : 'The winter meteor shower is out tonight. Dress warm.'} Find a dark spot and look up (first person: ${E.key('view')}).`); }
    if (this.showerTold && this.showerTold !== S.day && !shower) this.showerTold = 0;
    if (dark * clear > 0.5 && Math.random() < dt * (shower ? 0.25 : 0.03)) this.spawnMeteor();
    for (const m of this.meteors) {
      if (!m.l.visible) continue; m.t += dt; const k = m.t / m.life;
      if (k >= 1) { m.l.visible = false; continue; }
      const p = m.l.geometry.attributes.position.array, head = m.a.clone().lerp(m.b, k), tail = m.a.clone().lerp(m.b, Math.max(0, k - 0.35));
      p[0] = head.x; p[1] = head.y; p[2] = head.z; p[3] = tail.x; p[4] = tail.y; p[5] = tail.z; m.l.geometry.attributes.position.needsUpdate = true;
      m.l.material.opacity = Math.sin(k * Math.PI);
    }
    // rainbow: needs rain that has just stopped, with the sun out and low
    const raining = !wx.snowy && wx.k > 0.35; if (raining) this.rain = 60; else this.rain = Math.max(0, this.rain - dt);
    const sun = E.sunDir(), elev = Math.asin(clamp(sun.y, -1, 1)) * 57.3;
    const want = this.rain > 0 && !raining && wx.k < 0.15 && dayK > 0.5 && elev > 3 && elev < 40 && !E.indoors();
    if (want && this.rbK < 0.05 && !this.rbArmed) { this.rbArmed = true; this.rbT = 45; S.xt.rainbows++; this.log('sky', `A rainbow over ${E.regionName()} after the rain.`); setTimeout(() => E.toast(`A rainbow! Look away from the sun (first person: ${E.key('view')}) and grab a photo while it lasts.`), 800); }
    if (this.rbArmed) { this.rbT -= dt; if (this.rbT <= 0 || raining) { this.rbArmed = false; this.rain = 0; } }
    this.rbK = clamp(this.rbK + (this.rbArmed ? dt / 5 : -dt / 6), 0, 1);
    this.rainbow.visible = this.rbK > 0.01;
    if (this.rainbow.visible) {
      const D = 420, anti = sun.clone().multiplyScalar(-1).normalize(), R = D * Math.tan(42 / 57.3);
      this.rainbow.position.copy(cam.position).addScaledVector(anti, D); this.rainbow.scale.setScalar(R); this.rainbow.lookAt(cam.position);
      this.rainbow.material.uniforms.uK.value = this.rbK * 0.8; this.rainbow.material.uniforms.uCamY.value = cam.position.y;
    }
  }
  spawnMeteor() {
    const m = this.meteors.find(x => !x.l.visible); if (!m) return; const T = this.E.THREE;
    const az = Math.random() * Math.PI * 2, el = 0.5 + Math.random() * 0.7, d = 480;
    const a = new T.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)).multiplyScalar(d);
    const dir = new T.Vector3(Math.random() - 0.5, -0.6 - Math.random() * 0.4, Math.random() - 0.5).normalize();
    m.a = a; m.b = a.clone().addScaledVector(dir, 60 + Math.random() * 80); m.t = 0; m.life = 0.5 + Math.random() * 0.6; m.l.visible = true;
    const cf = new T.Vector3(); this.E.camera.getWorldDirection(cf);
    if (cf.dot(a.clone().normalize()) > 0.5) { this.lastMeteor = performance.now(); const S = this.S; S.xt.meteors++; if (S.xt.meteors === 1) { this.E.toast('A shooting star! Make a wish.'); this.log('sky', 'Saw my first shooting star.'); } }
  }
  photoFlags(cam) {
    const T = this.E.THREE, f = new T.Vector3(); cam.getWorldDirection(f);
    const anti = this.E.sunDir().clone().multiplyScalar(-1);
    return {
      rainbow: this.rbK > 0.3 && f.angleTo(anti) < 0.95,
      meteor: performance.now() - this.lastMeteor < 1500,
      milky: this.milky.material.opacity > 0.25 && f.y > 0.1,
    };
  }
  // ---------------------------------------------------------------- the interactions this module adds
  interactions(out, d) {
    const S = this.S, E = this.E; if (!S || !S.xt) return;
    if (this.near && !S.inTruck) { const f = this.near; out.push({ d: d(f.x, f.z), label: f.kind === 'rock' ? `Pick up the ${ROCKS[f.type].name.toLowerCase()}` : 'Pick up the shed antler', fn: () => this.pickUp(f) }); }
    if (this.range && !S.inTruck && d(this.range.bench.x, this.range.bench.z) < 2.6) out.push({ d: d(this.range.bench.x, this.range.bench.z), label: 'Read the range card', fn: () => E.card('Range card', this.rangeCard(), 'rifle') });
    const b = S.xt.blind; if (b && !S.inTruck && d(b.x, b.z) < 2.6) out.push({ d: d(b.x, b.z) + 0.4, label: 'Pack up the ground blind', fn: () => this.packBlind() });
    if (this.canRelease()) out.push({ d: 0.2, label: `Release the ${E.fishName(this.lastCatch.sp).toLowerCase()}`, fn: () => this.release() });
  }
  // ---------------------------------------------------------------- the Logbook app (rendered inside the phone)
  html(P, sub) {
    const S = this.S, E = this.E, tab = sub || 'today', xt = S.xt;
    const seg = [['today', 'Today'], ['badges', 'Badges'], ['explore', 'Explore'], ['journal', 'Journal'], ['kit', 'Kit']].map(([k, n]) => `<button class="${tab === k ? 'on' : ''}" data-go="log" data-sub="${k}">${n}</button>`).join('');
    let h = P.head('Logbook') + `<nav class="ph-seg xt-seg">${seg}</nav>`;
    if (tab === 'today') {
      this.ensureDaily(); const D = xt.daily;
      h += `<h4>Daily challenges · day ${S.day}</h4>` + D.list.map(it => { const [have, n, text, pay] = this.dailyProgress(it); return `<div class="xt-row ${it.done ? 'done' : ''}"><div><b>${esc(text)}</b><small>${it.done ? 'Done' : `${Math.floor(have)} of ${n}`} · +${money(pay)}</small></div><i style="--k:${it.done ? 1 : have / n}"></i></div>`; }).join('');
      h += `<p class="ph-tip">${D.swept ? 'All three done: the sweep bonus is paid.' : 'Finish all three for a $150 sweep bonus. New challenges every morning.'}</p>`;
      const pr = this.pressure(S.p.x, S.p.z);
      h += `<h4>Conditions here</h4><div class="xt-kv"><span>Hunting pressure</span><b>${pr < 0.5 ? 'Calm' : pr < 2 ? 'Some' : pr < 3.5 ? 'High' : 'Very high'}</b><span>Scent killer</span><b>${this.scentK() < 1 ? `On · ${Math.max(0, xt.scent - this.hours()).toFixed(1)} h left` : 'Off'}</b><span>Shed season</span><b>${shedSeason(cal(S.day)) ? 'Yes: look under the trees' : 'Feb to May'}</b></div>`;
    } else if (tab === 'badges') {
      const got = ACH.filter(a => xt.ach[a[0]]).length;
      h += `<h4>${got} of ${ACH.length} badges</h4><div class="xt-badges">` + [...ACH].sort((p, q) => (xt.ach[q[0]] ? 1 : 0) - (xt.ach[p[0]] ? 1 : 0)).map(([id, name, desc, , pay]) => `<div class="xt-badge ${xt.ach[id] ? 'got' : ''}"><i>${xt.ach[id] ? '★' : '☆'}</i><div><b>${esc(name)}</b><small>${esc(desc)}${xt.ach[id] ? ` · day ${xt.ach[id]}` : ` · ${money(pay)}`}</small></div></div>`).join('') + '</div>';
    } else if (tab === 'explore') {
      h += '<h4>Explored</h4>' + E.regions().map(R => { const p = this.pct(R.id); return `<div class="xt-row"><div><b>${esc(R.name)}</b><small>${p.toFixed(1)}%${p >= 100 ? ' · every corner' : ''}</small></div><i style="--k:${p / 100}"></i></div>`; }).join('');
      h += `<p class="ph-tip">Rewards at 25, 50, 75 and 100% of each region. Walking, riding and driving all count.</p>`;
      const rocks = Object.entries(ROCKS);
      h += `<h4>Rock collection · ${ST.rockTypes(S)} of ${rocks.length}</h4><div class="xt-kv">` + rocks.map(([k, R]) => `<span>${esc(R.name)}</span><b>${xt.rockLog[k] ? `${xt.rockLog[k]} found${xt.rocks[k] ? ` · ${xt.rocks[k]} in pack` : ''}` : '—'}</b>`).join('') + `<span>Shed antlers found</span><b>${xt.sheds}</b></div>`;
    } else if (tab === 'journal') {
      h += xt.jr.length ? '<div class="xt-jr">' + xt.jr.slice(0, 60).map(j => { const hh = Math.floor(j.t), mm = Math.round((j.t - hh) * 60); return `<p><small>Day ${j.d} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</small>${esc(j.txt)}</p>`; }).join('') + '</div>' : '<p class="ph-empty">Your journal fills itself in as you go: first catches, places found, badges, close calls.</p>';
    } else {
      const q = this.towQuote(), sig = E.signal();
      h += `<h4>Ground blind</h4><p class="ph-tip">${S.xt.blind ? `Set up in ${esc(E.regionName(S.xt.blind.region))}.` : (S.inv.blind > 0 ? 'In your pack.' : 'Not owned: $140 at any trading counter.')} Inside it, game can't see you move.</p><div class="xt-btns"><button class="btn" data-xt="blind" ${S.inv.blind > 0 || S.xt.blind ? '' : 'disabled'}>${S.xt.blind ? 'Move the blind here' : 'Set up the blind here'}</button>${S.xt.blind ? '<button class="btn" data-xt="pack">Pack it up</button>' : ''}</div>`;
      h += `<h4>Scent killer</h4><p class="ph-tip">${S.inv.scent || 0} spray${S.inv.scent === 1 ? '' : 's'} left. Halves how far game can smell you for 4 hours.</p><div class="xt-btns"><button class="btn" data-xt="scent" ${S.inv.scent > 0 ? '' : 'disabled'}>Spray down</button></div>`;
      h += `<h4>Roadside assistance</h4><p class="ph-tip">${sig < 1 ? 'No signal here.' : q ? `Tow to ${esc(q.A.name)}: ${money(q.cost)}. Fuel delivery (30 L): $90.` : 'No tow company covers this region.'}</p><div class="xt-btns"><button class="btn" data-xt="tow" ${q && sig >= 1 ? '' : 'disabled'}>Call a tow</button><button class="btn" data-xt="fuel" ${sig >= 1 ? '' : 'disabled'}>Fuel delivery</button></div>`;
    }
    return h;
  }
  after(P, b) {
    b.querySelectorAll('[data-xt]').forEach(x => x.onclick = () => {
      const k = x.dataset.xt; this.E.click();
      if (k === 'blind') { P.close(); this.setBlind(); }
      else if (k === 'pack') { this.packBlind(); P.render(); }
      else if (k === 'scent') { this.useScent(); P.render(); }
      else if (k === 'tow') { P.close(); this.tow(); }
      else if (k === 'fuel') { this.fuelCall(); P.render(); }
    });
  }
}
