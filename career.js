// career.js: the calendar and seasons, hunting rules and tags, the ranger board, skills, the record book and
// overland expeditions. The game hands in an engine object E; everything saved lives in S.career.
//
// A year is 48 game days: four seasons of three months, each month four days (a week a day).
// Day 1 of a new game is the first of October, so deer and elk are open from the start.

const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const YEAR = 48, DAY0 = 4;
export const MONTHS = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
const MONTHS_LONG = ['September', 'October', 'November', 'December', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August'];
export const SEASON_NAMES = ['Fall', 'Winter', 'Spring', 'Summer'];
export function cal(day) {
  const n = day - 1 + DAY0, doy = ((n % YEAR) + YEAR) % YEAR, m = doy >> 2, si = m / 3 | 0;
  return { doy, m, mon: MONTHS[m], month: MONTHS_LONG[m], dom: 1 + (doy & 3) * 7, si, season: SEASON_NAMES[si].toLowerCase(), sk: (doy - si * 12) / 12, year: 1 + Math.floor(n / YEAR) };
}
// a smooth 0..1 for each season (blends across the boundaries) for foliage, snow lines and weather odds
export function seasonMix(day, hour = 12) {
  const t = ((day - 1 + DAY0 + hour / 24) % YEAR + YEAR) % YEAR / YEAR; // 0 = Sep 1
  const w = c => { let d = Math.abs(t - c); d = Math.min(d, 1 - d); return clamp(1 - d / 0.25, 0, 1); };
  const f = w(1.5 / 12), wi = w(4.5 / 12), sp = w(7.5 / 12), su = w(10.5 / 12), s = f + wi + sp + su;
  return { fall: f / s, winter: wi / s, spring: sp / s, summer: su / s, t };
}
export const inRange = (doy, rs) => rs.some(([a, b]) => a <= b ? doy >= a && doy <= b : doy >= a || doy <= b);
export const rangeText = rs => rs.map(([a, b]) => `${MONTHS[a >> 2]} ${1 + (a & 3) * 7} – ${MONTHS[b >> 2]} ${1 + (b & 3) * 7 + 6}`).join(' and ');

// ------------------------------------------------------------------ what you may hunt, when, and with what tag
// kind: herd animals are 'deer' | 'elk' | 'bighorn' (sex matters); fauna by species id
export const GAME = {
  deer: { name: 'Mule deer', cat: 'big', open: [[4, 11]], tags: [{ id: 'deer_m', name: 'General-season buck deer', price: 40, sex: 'm' }, { id: 'deer_f', name: 'Antlerless deer', price: 25, sex: 'f' }] },
  elk: { name: 'Elk', cat: 'big', open: [[0, 11]], tags: [{ id: 'elk_m', name: 'General-season bull elk', price: 85, sex: 'm' }, { id: 'elk_f', name: 'Antlerless elk', price: 45, sex: 'f' }] },
  bighorn: { name: 'Desert bighorn sheep', cat: 'big', open: [[8, 11]], tags: [{ id: 'bighorn_m', name: 'Bighorn ram, Red Canyon unit', price: 300, sex: 'm', draw: 0.10, unit: 'redcanyon' }] },
  pronghorn: { name: 'Pronghorn', cat: 'big', open: [[0, 5]], tags: [{ id: 'pronghorn', name: 'Pronghorn, any unit', price: 70, draw: 0.40 }] },
  moose: { name: 'Shiras moose', cat: 'big', open: [[0, 7]], tags: [{ id: 'moose', name: 'Moose, Elkhorn unit', price: 250, draw: 0.15, unit: 'wasatch' }] },
  goat: { name: 'Mountain goat', cat: 'big', open: [[0, 7]], tags: [{ id: 'goat', name: 'Mountain goat, Elkhorn unit', price: 260, draw: 0.12, unit: 'wasatch' }] },
  bison: { name: 'American bison', cat: 'big', open: [[12, 19]], tags: [{ id: 'bison', name: 'Bison, any unit', price: 400, draw: 0.12 }] },
  bear: { name: 'Black bear', cat: 'big', open: [[0, 7], [28, 35]], tags: [{ id: 'bear', name: 'Black bear', price: 60 }] },
  grizzly: { name: 'Grizzly bear', cat: 'prot' },
  wolf: { name: 'Gray wolf', cat: 'prot' },
  cougar: { name: 'Cougar', cat: 'big', open: [[8, 23]], tags: [{ id: 'cougar', name: 'Cougar (harvest objective)', price: 45 }] },
  turkey: { name: 'Wild turkey', cat: 'turkey', open: [[28, 35]], tags: [{ id: 'turkey', name: 'Spring turkey (bag of 2)', price: 30, bag: 2 }] },
  mallard: { name: 'Mallard', cat: 'water', open: [[4, 19]] }, goose: { name: 'Canada goose', cat: 'water', open: [[4, 19]] },
  duskygrouse: { name: 'Dusky grouse', cat: 'upland', open: [[0, 15]] }, ptarmigan: { name: 'White-tailed ptarmigan', cat: 'upland', open: [[0, 11]] },
  chukar: { name: 'Chukar', cat: 'upland', open: [[0, 15]] }, quail: { name: 'Gambel’s quail', cat: 'upland', open: [[4, 19]] },
  sagegrouse: { name: 'Greater sage-grouse', cat: 'upland', open: [[0, 1]] },
  jackrabbit: { name: 'Jackrabbit', cat: 'small', open: [[0, 47]] }, cottontail: { name: 'Cottontail', cat: 'small', open: [[0, 23]] }, snowshoe: { name: 'Snowshoe hare', cat: 'small', open: [[0, 23]] },
  redfox: { name: 'Red fox', cat: 'fur', open: [[8, 23]] }, bobcat: { name: 'Bobcat', cat: 'fur', open: [[8, 23]] }, badger: { name: 'Badger', cat: 'fur', open: [[8, 23]] },
  coyote: { name: 'Coyote', cat: 'varmint', open: [[0, 47]] },
};
export const PERMITS = {
  hunt: { name: 'Hunting licence', price: 35, desc: 'Needed for every animal you take. Covers small game and coyotes.' },
  fish: { name: 'Fishing licence', price: 25, desc: 'Needed to keep any fish. Wardens check anglers.' },
  water: { name: 'Waterfowl stamp', price: 25, desc: 'Ducks and geese, Oct – Jan. Bag of 6 a day.' },
  upland: { name: 'Upland game permit', price: 20, desc: 'Grouse, chukar, quail and ptarmigan.' },
  fur: { name: 'Furbearer licence', price: 35, desc: 'Fox, bobcat and badger, Nov – Feb.' },
};
const CAT_PERMIT = { water: 'water', upland: 'upland', fur: 'fur' };
const FINES = { big: 750, turkey: 250, water: 150, upland: 150, small: 80, fur: 300, varmint: 80, prot: 1500, other: 400 };

// ------------------------------------------------------------------ skills
export const SKILLS = {
  marks: { name: 'Marksmanship', icon: 'rifle', desc: 'Hits at range and clean kills.', perks: { 2: 'Steadier hold: 15% less scope sway', 4: 'Quick hands: reloads 15% faster', 6: 'Calm breath: sway settles twice as fast while aiming', 8: 'Ballistics: the scope shows your holdover dot', 10: 'Dead eye: 35% less sway, 25% faster reloads' } },
  tracking: { name: 'Tracking', icon: 'hoof', desc: 'Following blood and recovering game.', perks: { 2: 'Keen eye: blood and tracks last twice as long', 4: 'Sign reader: fresh sign glows faintly', 6: 'Pressure: wounded animals bed down sooner', 8: 'Blood map: wounded animals show on the minimap', 10: 'Ghost tracker: every recovery pays +50% meat' } },
  field: { name: 'Fieldcraft', icon: 'binos', desc: 'Getting close without being noticed.', perks: { 2: 'Soft feet: animals notice you 10% later', 4: 'Caller: calls bring in bigger animals', 6: 'Wind sense: your scent carries half as far', 8: 'Ghost: running spooks animals no more than walking', 10: 'Master stalker: animals notice you 30% later' } },
  angling: { name: 'Angling', icon: 'fish', desc: 'Every fish you land.', perks: { 2: 'Patience: bites come 15% sooner', 4: 'Soft hands: line tension builds 20% slower', 6: 'Big water: fish run 10% heavier', 8: 'Local knowledge: rare species bite more', 10: 'Legend: the biggest fish in every lake know your name' } },
  mech: { name: 'Mechanic', icon: 'wrench', desc: 'Repairs, tyres and miles off-road.', perks: { 2: 'Handy: repairs cost 15% less', 4: 'Quick change: flats and misfires are easier', 6: 'Mechanical sympathy: 30% less damage', 8: 'Hypermiler: 15% better fuel economy', 10: 'Bush mechanic: repairs cost 40% less' } },
  climb: { name: 'Climbing', icon: 'rope', desc: 'Height gained on rock.', perks: { 2: 'Strong grip: 15% less stamina drain', 4: 'Chalked up: grip timer lasts longer on the crux', 6: 'Rope work: rappel and rest faster', 8: 'Iron fingers: 40% less stamina drain', 10: 'Alpinist: falls never break bones' } },
  survival: { name: 'Survival', icon: 'fire', desc: 'Fires, meals, nights out and treating wounds.', perks: { 2: 'Tough: hunger, thirst and cold drain 10% slower', 4: 'Fire starter: fires light far easier, even wet', 6: 'Butcher: 20% more meat from every animal', 8: 'Iron gut: wild water rarely makes you sick', 10: 'Mountain man: drains 30% slower, injuries heal twice as fast' } },
};
const xpFor = L => 60 * L * L; // total XP for level L
export const levelOf = xp => { let L = 0; while (L < 10 && xp >= xpFor(L + 1)) L++; return L; };

// ------------------------------------------------------------------ reputation
export const RANKS = [[0, 'Volunteer'], [300, 'Seasonal ranger'], [900, 'Deputy warden'], [2000, 'Ranger'], [4000, 'Chief ranger']];
const rankOf = rep => { let i = 0; for (let k = 0; k < RANKS.length; k++) if (rep >= RANKS[k][0]) i = k; return i; };
const RANK_PERKS = ['', '10% off licences, tags and gear', 'Draw odds +10%', 'Free fuel at every station', 'The ranger’s campaign hat and a gold badge'];

// ------------------------------------------------------------------ expeditions
export const EXPEDITIONS = [
  { id: 'shakedown', region: 'home', name: 'Cedar Hollow Shakedown', days: 1, camps: 0, km: 'short', desc: 'A gentle loop to learn your rig: every track in the hollow, back by dark.', reward: 250 },
  { id: 'rim', region: 'basin', name: 'Juniper Basin Rim Run', days: 2, camps: 1, desc: 'Every landmark around the basin, with a night under the junipers.', reward: 600 },
  { id: 'traverse', region: 'wasatch', name: 'Elkhorn High Traverse', days: 3, camps: 1, desc: 'Deep snow, steep switchbacks and a cold camp above timberline.', reward: 1100 },
  { id: 'red100', region: 'redcanyon', name: 'The Red Canyon 100', days: 3, camps: 2, desc: 'The big one: slickrock, sand washes and two nights under the arches.', reward: 1500 },
  { id: 'ghost', region: 'silver', name: 'Silver Reef Ghost Town Loop', days: 2, camps: 1, desc: 'Old claims, ghost towns and a night in the reef.', reward: 900 },
  { id: 'flats', region: 'salt', name: 'Whitewater Flats Crossing', days: 2, camps: 1, desc: 'Across the white to the far ranges. Bog when wet: check the weather.', reward: 800 },
];

// ------------------------------------------------------------------ the career itself
export class Career {
  constructor(E) { this.E = E; this.spawned = {}; this.t = 0; }
  get C() {
    const S = this.E.S();
    if (!S.career) S.career = { permits: {}, tags: [], draws: [], points: {}, jobs: [], board: {}, rep: 0, sk: {}, done: 0, exp: null, expDone: {}, slams: {}, bag: {} };
    return S.career;
  }
  // a new game (or an old save) starts with the basics for the opening season
  starter() {
    const C = this.C, y = cal(this.E.S().day).year;
    for (const t of C.tags) if (t.id === 'deer_m' && !t.sex) t.sex = 'm';
    if (C.started) return; C.started = 1;
    C.permits.hunt = y; C.permits.fish = y;
    C.tags.push({ id: 'deer_m', kind: 'deer', sex: 'm', year: y, filled: 0 });
    this.E.toast('Your hunting and fishing licences and a general buck deer tag are in your pack. The ranger station sells the rest.');
  }
  // ---------------------------------------------------------------- calendar
  get cal() { return cal(this.E.S().day); }
  dateStr() { const c = this.cal; return `${c.mon} ${c.dom}`; }
  open(kind) { const g = GAME[kind]; return !!(g && g.open && inRange(this.cal.doy, g.open)); }
  rut() { const d = this.cal.doy; return d >= 0 && d <= 6; }
  // ---------------------------------------------------------------- legality
  permit(id) { return this.C.permits[id] === this.cal.year; }
  tagFor(kind, sex) {
    const y = this.cal.year;
    return this.C.tags.find(t => t.kind === kind && t.year === y && (t.filled || 0) < (t.bag || 1) && (!t.sex || !sex || t.sex === sex));
  }
  // what the scope says about the animal under the crosshair
  status(kind, sex, region) {
    const g = GAME[kind];
    if (!g) return { ok: false, label: 'Not a game species' };
    if (g.cat === 'prot') return { ok: false, label: 'Protected' };
    if (!this.permit('hunt')) return { ok: false, label: 'No hunting licence' };
    if (!this.open(kind)) return { ok: false, label: 'Season closed' };
    const per = CAT_PERMIT[g.cat]; if (per && !this.permit(per)) return { ok: false, label: `Needs ${PERMITS[per].name.toLowerCase()}` };
    if (g.tags) {
      const t = this.tagFor(kind, sex);
      if (!t) return { ok: false, label: g.tags.some(x => x.sex) && sex ? `No ${sex === 'm' ? (kind === 'deer' ? 'buck' : kind === 'bighorn' ? 'ram' : 'bull') : 'antlerless'} tag` : 'No tag' };
      if (t.unit && t.unit !== region) return { ok: false, label: 'Wrong unit' };
      return { ok: true, label: 'Tag ✓', tag: t };
    }
    if (g.cat === 'water') { const n = (this.C.bag[this.E.S().day] || 0); if (n >= 6) return { ok: false, label: 'Daily bag filled' }; }
    return { ok: true, label: g.cat === 'varmint' ? 'Open · bounty' : 'Open season' };
  }
  // called when something dies by your hand. Returns { legal, fine, msg }
  onKill(kind, sex, region, opts = {}) {
    const g = GAME[kind], E = this.E, S = E.S();
    if (opts.salvage) { this.jobEvent('kill', { kind, region, salvage: opts.salvage }); return { legal: true }; }
    const st = this.status(kind, sex, region);
    this.jobEvent('kill', { kind, region, legal: st.ok });
    if (st.ok) {
      if (st.tag) { st.tag.filled = (st.tag.filled || 0) + 1; st.tag.day = S.day; if ((st.tag.bag || 1) > st.tag.filled) E.toast(`Tag punched: ${st.tag.filled} of ${st.tag.bag}.`); else E.toast(`Tag filled: ${GAME[kind].name}.`); }
      if (g && g.cat === 'water') this.C.bag[S.day] = (this.C.bag[S.day] || 0) + 1;
      if (kind === 'coyote') { S.cash += 50; E.toast('Predator bounty: +$50 for the coyote.'); }
      return { legal: true };
    }
    if (!g && !opts.nongame) return { legal: true }; // anything the rules don't cover (a mission animal, a varmint the game doesn't list)
    const fine = FINES[g ? g.cat : 'other'] * (st.label === 'Protected' ? 1 : 1);
    S.cash = Math.max(0, S.cash - fine); this.C.rep = Math.max(0, this.C.rep - 60); S.log.fines = (S.log.fines || 0) + 1;
    return { legal: false, fine, msg: `Unlawful take: ${st.label.toLowerCase()}. A game warden writes you a $${fine} fine and confiscates the ${g ? g.name.toLowerCase() : 'animal'}.` };
  }
  onFish(sp, kg, region) {
    const E = this.E, S = E.S();
    this.jobEvent('fish', { sp, kg, region });
    if (!this.permit('fish') && Math.random() < 0.4) { const f = 80; S.cash = Math.max(0, S.cash - f); E.toast(`A warden checks your licence: you don't have one. $${f} fine. Buy a fishing licence at any ranger counter.`); return false; }
    return true;
  }
  // ---------------------------------------------------------------- skills
  lvl(id) { return levelOf(this.C.sk[id] || 0); }
  has(id, L) { return this.lvl(id) >= L; }
  xp(id, n, why) {
    if (!SKILLS[id] || !(n > 0)) return;
    const C = this.C, before = this.lvl(id); C.sk[id] = (C.sk[id] || 0) + n; const after = this.lvl(id);
    if (after > before) {
      const perk = SKILLS[id].perks[after];
      this.E.card(`${SKILLS[id].name} ${after}`, perk ? `Perk: ${perk}` : 'Skill up', SKILLS[id].icon); this.E.jingle([523, 659, 784, 1046, 1318]);
    } else if (why && n >= 10) this.E.xpPop(`+${Math.round(n)} ${SKILLS[id].name}`);
  }
  // multipliers the game reads
  get mods() {
    const L = id => this.lvl(id);
    return {
      sway: (L('marks') >= 2 ? 0.85 : 1) * (L('marks') >= 10 ? 0.76 : 1), swaySettle: L('marks') >= 6 ? 2 : 1, reload: (L('marks') >= 4 ? 0.85 : 1) * (L('marks') >= 10 ? 0.88 : 1), holdover: L('marks') >= 8,
      signLife: L('tracking') >= 2 ? 2 : 1, signGlow: L('tracking') >= 4, woundBed: L('tracking') >= 6 ? 0.7 : 1, bloodMap: L('tracking') >= 8, recoverMeat: L('tracking') >= 10 ? 1.5 : 1,
      sense: (L('field') >= 2 ? 0.9 : 1) * (L('field') >= 10 ? 0.78 : 1), callQ: L('field') >= 4 ? 0.2 : 0, scent: L('field') >= 6 ? 0.5 : 1, quietRun: L('field') >= 8,
      bite: L('angling') >= 2 ? 0.85 : 1, tension: L('angling') >= 4 ? 0.8 : 1, fishKg: (L('angling') >= 6 ? 1.1 : 1) * (L('angling') >= 10 ? 1.15 : 1), rare: L('angling') >= 8 ? 2 : 1,
      repair: L('mech') >= 10 ? 0.6 : L('mech') >= 2 ? 0.85 : 1, mgEase: L('mech') >= 4 ? 0.25 : 0, damage: L('mech') >= 6 ? 0.7 : 1, fuel: L('mech') >= 8 ? 0.85 : 1,
      stamina: L('climb') >= 8 ? 0.6 : L('climb') >= 2 ? 0.85 : 1, grip: L('climb') >= 4 ? 1.3 : 1, noBreak: L('climb') >= 10,
      drain: L('survival') >= 10 ? 0.7 : L('survival') >= 2 ? 0.9 : 1, fireEase: L('survival') >= 4 ? 0.5 : 0, meat: L('survival') >= 6 ? 1.2 : 1, gut: L('survival') >= 8 ? 0.25 : 1, heal: L('survival') >= 10 ? 2 : 1,
      discount: this.rank() >= 1 ? 0.9 : 1, drawBonus: this.rank() >= 2 ? 0.1 : 0, freeFuel: this.rank() >= 3, hat: this.rank() >= 4,
    };
  }
  rank() { return rankOf(this.C.rep); }
  rankName() { return RANKS[this.rank()][1]; }
  addRep(n) {
    const before = this.rank(); this.C.rep += n; const after = this.rank();
    if (after > before) { this.E.card('Promoted', `${RANKS[after][1]}: ${RANK_PERKS[after]}`, 'star'); this.E.jingle([392, 523, 659, 784, 1046]); }
  }
  // ---------------------------------------------------------------- the draw
  apply(tagId) {
    const C = this.C, E = this.E, S = E.S(), y = this.cal.year, g = Object.values(GAME).find(g => g.tags && g.tags.some(t => t.id === tagId)), T = g.tags.find(t => t.id === tagId);
    if (C.draws.some(d => d.id === tagId && d.year === y)) { E.toast('You already applied for that tag this year.'); return; }
    if (C.tags.some(t => t.id === tagId && t.year === y)) { E.toast('You already hold that tag.'); return; }
    const fee = 10; if (S.cash < fee) { E.toast('The application fee is $10.'); return; }
    S.cash -= fee; C.draws.push({ id: tagId, year: y, day: S.day, res: null });
    E.toast(`Applied for the ${T.name} draw. Results tomorrow at any ranger counter. You hold ${C.points[tagId] || 0} bonus points.`);
  }
  drawOdds(T) { return clamp(T.draw + (this.C.points[T.id] || 0) * 0.08 + this.mods.drawBonus, 0, 0.95); }
  settleDraws() {
    const C = this.C, S = this.E.S();
    for (const d of C.draws) if (d.res === null && S.day > d.day) {
      const g = Object.entries(GAME).find(([, g]) => g.tags && g.tags.some(t => t.id === d.id)), T = g[1].tags.find(t => t.id === d.id);
      const won = Math.random() < this.drawOdds(T); d.res = won ? 'won' : 'lost';
      if (won) { C.tags.push({ id: T.id, kind: g[0], year: d.year, sex: T.sex, unit: T.unit, bag: T.bag, filled: 0, pending: T.price }); C.points[T.id] = 0; this.E.card('Tag drawn!', `${T.name} · pay $${T.price} at a counter`, 'star'); this.E.jingle([523, 659, 784, 1046]); }
      else { C.points[T.id] = (C.points[T.id] || 0) + 1; this.E.toast(`Unsuccessful in the ${T.name} draw. +1 bonus point (${C.points[T.id]}).`); }
    }
  }
  buyTag(tagId) {
    const C = this.C, E = this.E, S = E.S(), y = this.cal.year, ent = Object.entries(GAME).find(([, g]) => g.tags && g.tags.some(t => t.id === tagId)); if (!ent) return;
    const [kind, g] = ent, T = g.tags.find(t => t.id === tagId), price = Math.round(T.price * this.mods.discount);
    const pend = C.tags.find(t => t.id === tagId && t.year === y && t.pending);
    if (T.draw && !pend) return;
    if (!pend && C.tags.some(t => t.id === tagId && t.year === y && (t.filled || 0) < (t.bag || 1))) { E.toast('You already hold an unfilled tag for that.'); return; }
    if (S.cash < price) { E.toast('Not enough cash.'); return; }
    S.cash -= price;
    if (pend) delete pend.pending; else C.tags.push({ id: tagId, kind, year: y, sex: T.sex, unit: T.unit, bag: T.bag, filled: 0 });
    E.cashSfx(); E.toast(`${T.name}: tag in your pack. Season ${rangeText(g.open)}.`);
  }
  buyPermit(id) {
    const E = this.E, S = E.S(), price = Math.round(PERMITS[id].price * this.mods.discount);
    if (this.permit(id)) return; if (S.cash < price) { E.toast('Not enough cash.'); return; }
    S.cash -= price; this.C.permits[id] = this.cal.year; E.cashSfx(); E.toast(`${PERMITS[id].name}: good through August.`);
  }
  // ---------------------------------------------------------------- the ranger board
  // jobs are drawn fresh each day for each region; up to three can be active at once
  boardFor(rid) {
    const C = this.C, S = this.E.S(), key = rid + ':' + S.day;
    if (C.board.key !== key) { C.board = { key, jobs: this.genJobs(rid) }; }
    return C.board.jobs;
  }
  genJobs(rid) {
    const E = this.E, out = [], fauna = E.faunaIn(rid), fish = E.fishIn(rid), places = E.places(rid);
    const id = () => Math.random().toString(36).slice(2, 8);
    const near = () => { const p = pick(places); return p || E.spotIn(rid); };
    const types = ['cull', 'wounded', 'rescue', 'survey', 'deliver', 'fish', 'bear', 'photo', 'litter'];
    const shuffled = types.sort(() => Math.random() - 0.5).slice(0, 5);
    for (const ty of shuffled) {
      if (ty === 'cull') {
        const c = ['coyote', 'jackrabbit', 'cottontail'].filter(s => fauna.includes(s)); if (!c.length) continue;
        const sp = pick(c), n = sp === 'coyote' ? 2 + (Math.random() * 2 | 0) : 3 + (Math.random() * 3 | 0);
        out.push({ id: id(), type: 'cull', region: rid, sp, need: n, got: 0, title: sp === 'coyote' ? 'Predator control' : 'Crop damage', desc: sp === 'coyote' ? `Ranchers are losing calves. Take ${n} coyotes in this region.` : `${E.spName(sp)}s are stripping a rancher's alfalfa. Take ${n}.`, reward: sp === 'coyote' ? 90 * n : 35 * n, xp: { marks: 30, field: 30 }, rep: 40 });
      } else if (ty === 'wounded') {
        const kind = rid === 'wasatch' ? 'elk' : rid === 'redcanyon' || rid === 'silver' ? 'bighorn' : 'deer'; const p = E.spotIn(rid, 200);
        out.push({ id: id(), type: 'wounded', region: rid, kind, x: p.x, z: p.z, title: 'Lost animal', desc: `A hunter wounded a ${kind === 'elk' ? 'bull elk' : kind === 'bighorn' ? 'bighorn ram' : 'buck'} and lost the trail. Pick up the blood at the marker, follow it, and finish it. A salvage permit covers you.`, reward: 260, xp: { tracking: 80 }, rep: 60 });
      } else if (ty === 'rescue') {
        const p = E.spotIn(rid, 260);
        out.push({ id: id(), type: 'rescue', region: rid, x: p.x + rand(-40, 40), z: p.z + rand(-40, 40), sx: p.x, sz: p.z, r: 70, title: 'Overdue hiker', desc: `A day hiker didn't come back. Last seen inside the circle. Find them, patch them up and get them to a station.`, reward: 380, xp: { survival: 60, tracking: 40 }, rep: 90 });
      } else if (ty === 'survey') {
        const target = rid === 'wasatch' ? 'goat' : rid === 'redcanyon' ? 'bighorn' : rid === 'basin' || rid === 'salt' ? 'pronghorn' : rid === 'silver' ? 'tortoise' : 'turkey';
        const pts = [0, 1, 2].map(() => E.spotIn(rid, 300, true));
        out.push({ id: id(), type: 'survey', region: rid, target, pts, done: [false, false, false], title: 'Wildlife survey', desc: `Glass from each of the three lookout markers with binoculars for a few seconds and log what you see. The biologists want ${E.spName(target).toLowerCase()} numbers.`, reward: 240, xp: { field: 70 }, rep: 50 });
      } else if (ty === 'deliver') {
        const from = places.find(p => p.kind === 'outpost') || near(), to = pick(places.filter(p => p !== from && Math.hypot(p.x - from.x, p.z - from.z) > 120)) || E.spotIn(rid, 300);
        out.push({ id: id(), type: 'deliver', region: rid, from: { x: from.x, z: from.z, name: from.name || 'the station' }, to: { x: to.x, z: to.z, name: to.name || 'the drop point' }, have: false, title: 'Supply run', desc: `Pick up a crate of supplies at ${from.name || 'the station'} and run it out to ${to.name || 'the marker'}. Bonus if you make it within 3 hours.`, reward: 200, xp: { mech: 60 }, rep: 40 });
      } else if (ty === 'fish') {
        if (!fish.length) continue; const f = pick(fish), kg = Math.round((f.kg[0] + (f.kg[1] - f.kg[0]) * 0.55) * 10) / 10;
        out.push({ id: id(), type: 'fish', region: rid, sp: f.id, kg, title: 'For the hatchery', desc: `The hatchery needs a ${f.name.toLowerCase()} of ${kg} kg or more for broodstock.`, reward: 160 + Math.round(kg * 30), xp: { angling: 70 }, rep: 35 });
      } else if (ty === 'bear') {
        if (!fauna.includes('bear')) continue; const p = E.spotIn(rid, 220);
        out.push({ id: id(), type: 'bear', region: rid, x: p.x, z: p.z, title: 'Problem bear', desc: 'A black bear is raiding campsites. Find it and haze it away with bear spray or by yelling, or take it on a bear tag in season.', reward: 360, xp: { field: 60, survival: 30 }, rep: 80 });
      } else if (ty === 'photo') {
        const c = fauna.filter(s => !['bat', 'swallowtail', 'tarantula'].includes(s)); if (!c.length) continue; const sp = pick(c);
        out.push({ id: id(), type: 'photo', region: rid, sp, title: 'Field guide photo', desc: `The visitor centre wants a good, sharp photo of a ${E.spName(sp).toLowerCase()} (fill a good part of the frame). Use photo mode.`, reward: 150, xp: { field: 50 }, rep: 30 });
      } else if (ty === 'litter') {
        const p = near();
        out.push({ id: id(), type: 'litter', region: rid, x: p.x + rand(-8, 8), z: p.z + rand(-8, 8), name: p.name || 'the trailhead', need: 5, got: 0, title: 'Leave no trace', desc: `Someone trashed a camp near ${p.name || 'the marker'}. Pick up all five pieces of litter.`, reward: 110, xp: { survival: 30 }, rep: 45 });
      }
    }
    return out;
  }
  accept(job) {
    const C = this.C, E = this.E;
    if (C.jobs.length >= 3) { E.toast('You can carry three jobs at once. Finish or drop one first.'); return; }
    const j = JSON.parse(JSON.stringify(job)); j.taken = E.S().day; j.t0 = E.S().day * 24 + E.S().time; C.jobs.push(j);
    C.board.jobs = C.board.jobs.filter(x => x.id !== job.id);
    E.toast(`Job taken: ${j.title}. It's marked on your map and compass.`); E.click();
  }
  drop(id) { const C = this.C, j = C.jobs.find(j => j.id === id); if (!j) return; C.jobs = C.jobs.filter(x => x.id !== id); this.E.despawnJob(j); this.E.toast(`Dropped: ${j.title}.`); }
  complete(j, extra = '') {
    const C = this.C, E = this.E, S = E.S();
    if (!C.jobs.includes(j)) return;
    C.jobs = C.jobs.filter(x => x !== j); C.done++;
    let pay = j.reward; if (j.type === 'deliver' && j.fast) pay += 100;
    S.cash += pay; this.addRep(j.rep || 0);
    for (const [k, v] of Object.entries(j.xp || {})) this.xp(k, v);
    E.despawnJob(j);
    E.card('Job done', `${j.title} · +$${pay}${extra}`, 'star'); E.jingle([523, 659, 784, 1046]);
    E.radio(pick(['Dispatch: copy that, nice work out there.', 'Dispatch: good work. Payment\'s in your account.', 'Dispatch: much appreciated. Stay safe.']));
  }
  // events the game reports; jobs check themselves against them
  jobEvent(ev, d) {
    for (const j of this.C.jobs.slice()) {
      if (ev === 'kill' && j.type === 'cull' && d.kind === j.sp && d.region === j.region) { j.got++; if (j.got >= j.need) this.complete(j); else this.E.toast(`${j.title}: ${j.got} of ${j.need}.`); }
      if (ev === 'kill' && j.type === 'wounded' && d.salvage === j.id) this.complete(j);
      if (ev === 'kill' && j.type === 'bear' && d.kind === 'bear' && d.region === j.region && d.legal) this.complete(j, ' · bear taken on your tag');
      if (ev === 'haze' && j.type === 'bear' && d.problem === j.id) this.complete(j, ' · hazed off');
      if (ev === 'fish' && j.type === 'fish' && d.sp === j.sp && d.kg >= j.kg) this.complete(j, ` · ${d.kg.toFixed(2)} kg`);
      if (ev === 'photo' && j.type === 'photo' && d.subjects.some(s => s.id === j.sp && s.q >= 0.45)) this.complete(j, ' · great shot');
      if (ev === 'litter' && j.type === 'litter' && d.job === j.id) { j.got++; if (j.got >= j.need) this.complete(j); else this.E.toast(`Litter: ${j.got} of ${j.need}.`); }
      if (ev === 'rescued' && j.type === 'rescue' && d.job === j.id) this.complete(j, ' · hiker safe');
      if (ev === 'delivered' && j.type === 'deliver' && d.job === j.id) { j.fast = d.fast; this.complete(j, d.fast ? ' · +$100 fast delivery' : ''); }
      if (ev === 'surveyed' && j.type === 'survey' && d.job === j.id) { j.done[d.i] = true; const n = j.done.filter(Boolean).length; this.E.toast(`Survey: lookout ${n} of 3 logged · ${d.count} ${this.E.spName(j.target).toLowerCase()} counted.`); j.counts = (j.counts || 0) + d.count; if (n === 3) this.complete(j, ` · ${j.counts} counted`); }
    }
    // expedition checkpoints listen too
    if (ev === 'slept') this.expSlept();
  }
  // markers for the map, minimap, compass and the 3D beacons
  markers() {
    const out = [], S = this.E.S(), rid = this.E.region();
    for (const j of this.C.jobs) {
      if (j.region !== rid) continue;
      if (j.type === 'wounded' || j.type === 'bear') out.push({ x: j.x, z: j.z, label: j.title, c: '#ff5a3a', job: j });
      if (j.type === 'rescue') out.push({ x: j.found ? j.dropX : j.sx, z: j.found ? j.dropZ : j.sz, r: j.found ? 0 : j.r, label: j.found ? 'Drop off the hiker' : 'Search area', c: '#ffd34d', job: j });
      if (j.type === 'survey') j.pts.forEach((p, i) => { if (!j.done[i]) out.push({ x: p.x, z: p.z, label: `Lookout ${i + 1}`, c: '#7fd0ff', job: j }); });
      if (j.type === 'deliver') out.push(j.have ? { x: j.to.x, z: j.to.z, label: `Deliver to ${j.to.name}`, c: '#9be36a', job: j } : { x: j.from.x, z: j.from.z, label: 'Pick up the crate', c: '#9be36a', job: j });
      if (j.type === 'litter') out.push({ x: j.x, z: j.z, label: 'Litter', c: '#c9a6ff', job: j });
    }
    const X = this.C.exp; if (X && X.region === rid) { const p = X.pts[X.i]; if (p) out.push({ x: p.x, z: p.z, label: `${X.name}: ${p.camp && !X.slept[X.i] ? 'camp here' : 'checkpoint ' + (X.i + 1)}`, c: '#ff9a2a', exp: true, camp: p.camp }); }
    return out;
  }
  // per-frame checks that need positions (delivery arrival, survey glassing, rescue search, expedition)
  tick(dt, P) {
    this.t += dt; if (this.t < 0.25) return; const step = this.t; this.t = 0;
    const E = this.E, S = E.S(), rid = E.region();
    this.settleDraws();
    for (const j of this.C.jobs.slice()) {
      if (j.region !== rid) continue;
      const d = (x, z) => Math.hypot(P.x - x, P.z - z);
      if (j.type === 'deliver') {
        if (!j.have && d(j.from.x, j.from.z) < 14) { j.have = true; j.th = S.day * 24 + S.time; E.toast(`Crate loaded. Run it to ${j.to.name}.`); E.click(); }
        else if (j.have && d(j.to.x, j.to.z) < 14) { const hrs = S.day * 24 + S.time - j.th; this.jobEvent('delivered', { job: j.id, fast: hrs <= 3 }); }
      }
      if (j.type === 'survey') j.pts.forEach((p, i) => {
        if (j.done[i] || d(p.x, p.z) > 16) { if (j.glassI === i) j.glass = 0; return; }
        if (P.binos) { j.glassI = i; j.glass = (j.glass || 0) + step; E.progress(`Glassing… ${Math.min(100, Math.round(j.glass / 4 * 100))}%`); if (j.glass >= 4) { j.glass = 0; this.jobEvent('surveyed', { job: j.id, i, count: 1 + (Math.random() * 7 | 0) }); } }
        else if (!j.hinted) { j.hinted = 1; E.toast('At the lookout: aim with your binoculars to glass the slopes.'); }
      });
      if ((j.type === 'wounded' || j.type === 'bear' || j.type === 'rescue' || j.type === 'litter') && !this.spawned[j.id] && d(j.x, j.z) < 260) { this.spawned[j.id] = 1; E.spawnJob(j); }
      if (j.type === 'rescue' && j.found && !j.dropX) { const st = E.nearestStation(P.x, P.z); j.dropX = st.x; j.dropZ = st.z; j.dropName = st.name; }
      if (j.type === 'rescue' && j.found && j.dropX && d(j.dropX, j.dropZ) < 16) this.jobEvent('rescued', { job: j.id });
    }
    this.expTick(P, step);
  }
  // ---------------------------------------------------------------- expeditions
  startExp(def) {
    const E = this.E, S = E.S(), pts = E.route(def.region);
    if (pts.length < 3) { E.toast('No route here yet.'); return; }
    // spread camps through the route
    const camps = def.camps; for (let k = 1; k <= camps; k++) pts[Math.round(pts.length * k / (camps + 1))].camp = true;
    this.C.exp = { id: def.id, name: def.name, region: def.region, pts, i: 0, slept: {}, day0: S.day, t0: S.day * 24 + S.time, fuel0: E.fuelUsed(), flats0: S.log.flats || 0, winch0: S.log.winches || 0, km0: S.log.km || 0 };
    E.card(def.name, `${pts.length} checkpoints · ${camps} camp${camps === 1 ? '' : 's'} · ${def.days} day${def.days > 1 ? 's' : ''} for gold`, 'star'); E.jingle([392, 523, 659]);
    E.toast('Drive to each orange checkpoint in order. At a camp checkpoint, pitch camp and sleep before moving on.');
  }
  quitExp() { if (this.C.exp) { this.E.toast(`${this.C.exp.name} abandoned.`); this.C.exp = null; } }
  expTick(P, step) {
    const X = this.C.exp, E = this.E; if (!X || X.region !== E.region()) return;
    const p = X.pts[X.i]; if (!p) return;
    const d = Math.hypot(P.x - p.x, P.z - p.z);
    if (d < 16) {
      if (p.camp && !X.slept[X.i]) { if (!X.campHint) { X.campHint = X.i + 1; E.toast('Camp checkpoint: pitch your camp kit and sleep here to continue.'); } return; }
      X.i++; X.campHint = 0; E.jingle([659, 880]);
      if (X.i >= X.pts.length) return this.finishExp();
      E.toast(`${X.name}: checkpoint ${X.i} of ${X.pts.length} · next marked on your compass.`);
      if (Math.random() < 0.35) E.expEvent();
    }
  }
  expSlept() { const X = this.C.exp; if (!X) return; const p = X.pts[X.i], P = this.E.pos(); if (p && p.camp && Math.hypot(P.x - p.x, P.z - p.z) < 30) { X.slept[X.i] = true; this.xp('survival', 40); this.E.toast(`${X.name}: night logged. Roll on at first light.`); } }
  finishExp() {
    const X = this.C.exp, E = this.E, S = E.S(), def = EXPEDITIONS.find(e => e.id === X.id);
    const days = S.day - X.day0 + 1, hours = Math.round(S.day * 24 + S.time - X.t0), inc = (S.log.flats || 0) - X.flats0 + ((S.log.winches || 0) - X.winch0);
    const medal = days <= def.days && inc <= 1 ? 'Gold' : days <= def.days + 1 ? 'Silver' : 'Bronze', mult = { Gold: 1.5, Silver: 1, Bronze: 0.7 }[medal];
    const pay = Math.round(def.reward * mult); S.cash += pay;
    const prev = this.C.expDone[X.id], rec = { medal, hours, days, inc, day: S.day, km: Math.round(((S.log.km || 0) - X.km0) * 10) / 10 };
    if (!prev || ['Bronze', 'Silver', 'Gold'].indexOf(medal) > ['Bronze', 'Silver', 'Gold'].indexOf(prev.medal) || (medal === prev.medal && hours < prev.hours)) this.C.expDone[X.id] = rec;
    this.xp('mech', 120 * mult); this.xp('survival', 80 * mult); this.addRep(Math.round(80 * mult));
    E.card(`${medal}: ${def.name}`, `${hours} h · ${rec.km} km · ${inc} incident${inc === 1 ? '' : 's'} · +$${pay}`, 'star'); E.jingle([392, 523, 659, 784, 1046, 1318]);
    this.C.exp = null;
  }
  // ---------------------------------------------------------------- records & slams
  slams() {
    const S = this.E.S(), T = S.trophies || [], best = {}; for (const t of T) if (!best[t.kind] || t.score > best[t.kind].score) best[t.kind] = t;
    const fishN = Object.keys(S.log.fish || {}).filter(k => S.log.fish[k].n > 0).length, fl = S.log.fauna || {};
    const up = ['duskygrouse', 'chukar', 'quail', 'ptarmigan'].filter(k => fl[k]).length;
    return [
      { id: 'big5', name: 'Utah Big Five', desc: 'Take an elk, mule deer, bighorn, moose and black bear.', have: ['elk', 'deer', 'bighorn', 'moose', 'bear'].filter(k => best[k] || (S.log[k] > 0) || fl[k]).length, need: 5 },
      { id: 'grand', name: 'Grand Slam', desc: 'A record-book trophy of each of the Big Five.', have: ['elk', 'deer', 'bighorn', 'moose', 'bear'].filter(k => best[k] && best[k].grade === 'Record book').length, need: 5 },
      { id: 'desert', name: 'Desert Slam', desc: 'Pronghorn, bison, bighorn and a cougar.', have: ['pronghorn', 'bison', 'bighorn', 'cougar'].filter(k => best[k] || fl[k] || S.log[k] > 0).length, need: 4 },
      { id: 'upland', name: 'Upland Slam', desc: 'Dusky grouse, chukar, Gambel’s quail and ptarmigan.', have: up, need: 4 },
      { id: 'angler', name: 'Angler’s Dozen', desc: 'Land twelve species of fish.', have: Math.min(12, fishN), need: 12 },
      { id: 'pred', name: 'Predator Patrol', desc: 'Take ten coyotes.', have: Math.min(10, fl.coyote || 0), need: 10 },
      { id: 'over', name: 'Overlander', desc: 'Finish every expedition.', have: Object.keys(this.C.expDone).length, need: EXPEDITIONS.length },
      { id: 'ranger', name: 'Chief Ranger', desc: 'Reach the top rank.', have: this.rank(), need: 4 },
    ];
  }
  // ---------------------------------------------------------------- UI: the ranger tab
  renderRanger(body, ctx) {
    const C = this.C, E = this.E, S = E.S(), c = this.cal, at = ctx.atStation, rid = E.region(), m = this.mods;
    const money = v => '$' + Math.round(v).toLocaleString();
    const openNow = Object.entries(GAME).filter(([k, g]) => g.open && inRange(c.doy, g.open) && g.cat !== 'small' && g.cat !== 'varmint').map(([k, g]) => g.name);
    const soon = Object.entries(GAME).filter(([k, g]) => g.open && !inRange(c.doy, g.open) && g.open.some(([a]) => ((a - c.doy + YEAR) % YEAR) <= 8)).map(([k, g]) => `${g.name} (${MONTHS[g.open.find(([a]) => ((a - c.doy + YEAR) % YEAR) <= 8)[0] >> 2]})`);
    const rk = this.rank(), next = RANKS[rk + 1];
    let h = `<div class="rhead"><div><b>${esc(c.month)} ${c.dom}, year ${c.year}</b><small>${SEASON_NAMES[c.si]}${this.rut() ? ' · the elk rut is on' : ''}</small></div>
      <div><b>${esc(this.rankName())}</b><small>${C.rep} rep${next ? ` · ${next[0] - C.rep} to ${esc(next[1])}` : ''}</small><i class="gbar wide"><i style="width:${next ? Math.round((C.rep - RANKS[rk][0]) / (next[0] - RANKS[rk][0]) * 100) : 100}%"></i></i></div></div>
      <p class="note"><b>Open now:</b> ${esc(openNow.join(', ') || 'nothing but small game and coyotes')}${soon.length ? `<br><b>Opening soon:</b> ${esc(soon.join(', '))}` : ''}</p>`;
    // active jobs
    h += `<h3>Your jobs (${C.jobs.length}/3)</h3>`;
    h += C.jobs.length ? C.jobs.map(j => `<div class="optic job"><div><b>${esc(j.title)}</b><small>${esc(j.desc)}</small><small class="zl">${esc(this.jobProgress(j))} · ${money(j.reward)}</small></div><div class="gbtns"><button class="btn" data-jdrop="${j.id}">Drop</button></div></div>`).join('') : '<p class="note">No jobs. Take some from the board at any ranger station or trading post.</p>';
    // the board
    if (at) {
      const jobs = this.boardFor(rid);
      h += `<h3>Ranger board · ${esc(E.regionName(rid))}</h3>` + (jobs.length ? jobs.map(j => `<div class="optic job"><div><b>${esc(j.title)}</b><small>${esc(j.desc)}</small><small class="zl">${money(j.reward)} · ${Object.entries(j.xp).map(([k, v]) => `${v} ${SKILLS[k].name}`).join(', ')} XP · +${j.rep} rep</small></div><div class="gbtns"><button class="btn hot" data-jtake="${j.id}" ${C.jobs.length >= 3 ? 'disabled' : ''}>Take job</button></div></div>`).join('') : '<p class="note">The board is empty today. New jobs go up tomorrow.</p>');
    }
    // licences and tags
    h += `<h3>Licences & tags</h3>`;
    h += `<div class="lic">` + Object.entries(PERMITS).map(([id, P]) => `<div class="optic"><div><b>${esc(P.name)}</b><small>${esc(P.desc)}</small></div><div class="gbtns">${this.permit(id) ? '<span class="tag">Held</span>' : `<button class="btn" data-perm="${id}" ${at && S.cash >= P.price * m.discount ? '' : 'disabled'}>${money(P.price * m.discount)}</button>`}</div></div>`).join('') + `</div>`;
    const myTags = C.tags.filter(t => t.year === c.year);
    h += `<table class="tags"><tr><th>Tag</th><th>Season</th><th>Status</th><th></th></tr>` + Object.entries(GAME).filter(([, g]) => g.tags).flatMap(([kind, g]) => g.tags.map(T => {
      const mine = myTags.find(t => t.id === T.id), dr = C.draws.find(d => d.id === T.id && d.year === c.year), open = inRange(c.doy, g.open);
      let st = '', btn = '';
      if (mine && mine.pending) { st = 'Drawn! Pay to activate'; btn = `<button class="btn hot" data-tag="${T.id}" ${at ? '' : 'disabled'}>${money(T.price * m.discount)}</button>`; }
      else if (mine) st = (mine.filled || 0) >= (mine.bag || 1) ? `Filled ${MONTHS[cal(mine.day || S.day).m]} ${cal(mine.day || S.day).dom}` : 'In your pack';
      else if (T.draw) { st = dr ? (dr.res === null ? 'Applied · results tomorrow' : dr.res === 'lost' ? 'Not drawn this year' : 'Drawn') : `Draw · ${Math.round(this.drawOdds(T) * 100)}% odds · ${C.points[T.id] || 0} pts`; if (!dr) btn = `<button class="btn" data-apply="${T.id}" ${at ? '' : 'disabled'}>Apply · $10</button>`; }
      else { st = 'Over the counter'; btn = `<button class="btn" data-tag="${T.id}" ${at && S.cash >= T.price * m.discount ? '' : 'disabled'}>${money(T.price * m.discount)}</button>`; }
      return `<tr class="${open ? 'open' : ''}"><td>${esc(T.name)}</td><td>${esc(rangeText(g.open))}${open ? ' <i class="dotopen">open</i>' : ''}</td><td>${esc(st)}</td><td>${btn}</td></tr>`;
    })).join('') + `</table>`;
    if (!at) h += `<p class="warn">Buy licences, apply for draws and take jobs at a ranger station or trading post.</p>`;
    // expeditions
    h += `<h3>Expeditions</h3>`;
    const X = C.exp;
    if (X) h += `<div class="optic on"><div><b>${esc(X.name)}</b><small>Checkpoint ${X.i + 1} of ${X.pts.length} · day ${S.day - X.day0 + 1}</small></div><div class="gbtns"><button class="btn" data-xquit="1">Abandon</button></div></div>`;
    h += EXPEDITIONS.map(x => { const done = C.expDone[x.id]; return `<div class="optic"><div><b>${esc(x.name)}</b><small>${esc(E.regionName(x.region))} · ${x.days} day${x.days > 1 ? 's' : ''} for gold · ${x.camps} camp${x.camps === 1 ? '' : 's'}</small><small>${esc(x.desc)}</small>${done ? `<small class="zl">Best: ${done.medal} · ${done.hours} h · ${done.km} km</small>` : ''}</div><div class="gbtns">${!X && x.region === rid ? `<button class="btn hot" data-xstart="${x.id}" ${ctx.rig ? '' : 'disabled'}>Start</button>` : `<small>${x.region === rid ? '' : 'Start it in ' + esc(E.regionName(x.region))}</small>`}</div></div>`; }).join('');
    body.innerHTML = h;
    const bind = (sel, fn) => body.querySelectorAll(sel).forEach(b => b.onclick = () => { fn(b); ctx.rerender(); });
    bind('[data-jtake]', b => { const j = this.boardFor(rid).find(x => x.id === b.dataset.jtake); if (j) this.accept(j); });
    bind('[data-jdrop]', b => this.drop(b.dataset.jdrop));
    bind('[data-perm]', b => this.buyPermit(b.dataset.perm));
    bind('[data-tag]', b => this.buyTag(b.dataset.tag));
    bind('[data-apply]', b => this.apply(b.dataset.apply));
    bind('[data-xstart]', b => { this.startExp(EXPEDITIONS.find(x => x.id === b.dataset.xstart)); ctx.close(); });
    bind('[data-xquit]', () => this.quitExp());
  }
  jobProgress(j) {
    if (j.type === 'cull' || j.type === 'litter') return `${j.got} of ${j.need}`;
    if (j.type === 'survey') return `${j.done.filter(Boolean).length} of 3 lookouts`;
    if (j.type === 'deliver') return j.have ? `Crate aboard → ${j.to.name}` : `Collect at ${j.from.name}`;
    if (j.type === 'rescue') return j.found ? `Hiker aboard → ${j.dropName || 'a station'}` : 'Searching';
    if (j.type === 'fish') return `${this.E.spName(j.sp)} ≥ ${j.kg} kg`;
    if (j.type === 'photo') return 'Photo needed';
    return 'In progress';
  }
  renderSkills(body) {
    const C = this.C;
    body.innerHTML = `<p class="note">You get better by doing: every hit, track, fish, repair, climb and night out counts. Perks unlock at levels 2, 4, 6, 8 and 10.</p>` + Object.entries(SKILLS).map(([id, K]) => {
      const xp = C.sk[id] || 0, L = levelOf(xp), lo = xpFor(L), hi = xpFor(Math.min(10, L + 1)), k = L >= 10 ? 1 : (xp - lo) / (hi - lo);
      return `<div class="optic skill"><div><b>${esc(K.name)} <span class="lv">${L}</span></b><small>${esc(K.desc)}</small><i class="gbar wide"><i style="width:${Math.round(k * 100)}%"></i></i>
        <small class="perks">${Object.entries(K.perks).map(([n, t]) => `<span class="${L >= +n ? 'got' : ''}">${n} · ${esc(t)}</span>`).join('')}</small></div><div class="gbtns"><small>${L >= 10 ? 'Mastered' : `${Math.round(xp)} / ${hi} XP`}</small></div></div>`;
    }).join('');
  }
  renderRecords(body) {
    const S = this.E.S(), T = S.trophies || [], best = {};
    for (const t of T) if (!best[t.kind] || t.score > best[t.kind].score) best[t.kind] = t;
    const sl = this.slams();
    let h = `<h3>Slams & badges</h3><div class="slams">` + sl.map(s => `<div class="slam${s.have >= s.need ? ' got' : ''}"><b>${esc(s.name)}</b><small>${esc(s.desc)}</small><i class="gbar wide"><i style="width:${Math.round(Math.min(1, s.have / s.need) * 100)}%"></i></i><small>${Math.min(s.have, s.need)} / ${s.need}</small></div>`).join('') + `</div>`;
    h += `<h3>Record book</h3><table><tr><th>Species</th><th>Best</th><th>Grade</th><th>Taken</th></tr>` + Object.values(best).sort((a, b) => b.score - a.score).map(t => `<tr><td>${esc(t.title)}</td><td>${t.score}</td><td>${esc(t.grade)}</td><td>${esc(t.region)} · ${(c => `${c.mon} ${c.dom}, yr ${c.year}`)(cal(t.day))}</td></tr>`).join('') + `</table>`;
    const fish = Object.entries(S.log.fish || {}).filter(([, L]) => L.n).sort((a, b) => b[1].best - a[1].best);
    if (fish.length) h += `<h3>Fish</h3><table><tr><th>Species</th><th>Caught</th><th>Heaviest</th></tr>` + fish.map(([id, L]) => `<tr><td>${esc(this.E.fishName(id))}</td><td>${L.n}</td><td>${L.best.toFixed(2)} kg</td></tr>`).join('') + `</table>`;
    const ex = Object.entries(this.C.expDone);
    if (ex.length) h += `<h3>Expeditions</h3><table><tr><th>Route</th><th>Medal</th><th>Time</th><th>Distance</th></tr>` + ex.map(([id, r]) => `<tr><td>${esc(EXPEDITIONS.find(e => e.id === id).name)}</td><td>${r.medal}</td><td>${r.hours} h</td><td>${r.km} km</td></tr>`).join('') + `</table>`;
    body.innerHTML = h;
  }
}
