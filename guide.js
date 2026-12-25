// guide.js: "First Season": a guided first hour. One objective at a time, pinned at the top of the message column,
// with a beacon where it needs you to go and a small payout for each step. Teaches the loop: check in, phone, tags,
// driving, glassing, an ethical shot, selling, fishing, camp, fire, sleep, the Trailhead store, the ranger board.
// Skippable any time from the phone's Quests app or Settings. Old saves (already past day 1) never see it.

const fishN = S => Object.values(S.log.fish || {}).reduce((a, f) => a + (f.n || 0), 0);
const kills = S => (S.log.deer || 0) + (S.log.elk || 0) + (S.log.bighorn || 0);

export const STEPS = [
  { id: 'truck', title: 'Walk over to your truck', hint: 'Your rig is parked by the cabin. Follow the yellow beacon.', at: E => ({ x: E.S().veh.x, z: E.S().veh.z }), done: (S, E, G) => S.inTruck || G.near(S.veh, 7), pay: 25 },
  { id: 'phone', title: 'Open your phone', hint: k => k('phone') ? `Press ${k('phone')} or click the phone button at the top.` : 'Tap the phone button at the top of the screen.', done: (S, E) => E.PHN() && E.PHN().on, pay: 25 },
  { id: 'tags', title: 'Look at your deer tag', hint: 'Open the Tags app on your phone. A tag lets you take one animal in season.', done: (S, E) => E.PHN() && E.PHN().on && E.PHN().app === 'tags', pay: 25 },
  { id: 'drive', title: 'Take your truck out', hint: 'Get in your rig and drive 300 m. Slow down on rocks and mud.', base: S => S.log.km || 0, done: (S, E, G, b) => (S.log.km || 0) - b >= 0.3, pay: 75 },
  { id: 'glass', title: 'Glass for game', hint: k => `Put your hands away (1), then hold ${k('aim')} for binoculars. Glassing finds animals before they find you.`, done: (S, E) => E.aimState() === 'binos', pay: 50 },
  { id: 'hunt', title: 'Take a deer with a clean shot', hint: 'Move slowly with the wind in your face. If the eye at the top fills up, freeze. Aim just behind the front leg.', base: S => kills(S), done: (S, E, G, b) => kills(S) > b, pay: 200 },
  { id: 'sell', title: 'Sell meat or a hide', hint: 'Any trading counter at an outpost or in town buys it. Open the journal and use the Trade tab there.', base: S => S.log.sold || 0, done: (S, E, G, b) => (S.log.sold || 0) > b, pay: 75 },
  { id: 'fish', title: 'Catch a fish', hint: 'Pick the rod (3), face open water, cast and reel. Keep the line out of the red.', base: S => fishN(S), done: (S, E, G, b) => fishN(S) > b, pay: 100 },
  { id: 'camp', title: 'Pitch your tent', hint: 'Pick the tent (4) and use it on flat ground away from water.', base: S => S.camp ? `${S.camp.x | 0},${S.camp.z | 0}` : '', done: (S, E, G, b) => !!S.camp && `${S.camp.x | 0},${S.camp.z | 0}` !== b, pay: 50 },
  { id: 'fire', title: 'Light a campfire', hint: k => `Use ${k('camp')} near your tent to build a fire, then light it. Fire keeps you warm at night.`, done: S => (S.fires || []).some(f => f.lit), pay: 50 },
  { id: 'sleep', title: 'Sleep until morning', hint: 'Use your tent to sleep. A night out in the field restores you and moves the season on.', base: S => S.day, done: (S, E, G, b) => S.day > b, pay: 75 },
  { id: 'shop', title: 'Order gear from Trailhead', hint: 'Open the Trailhead store on your phone. Gear for each region has upsides and downsides.', base: S => (S.orders || []).length + Object.keys(S.closet || {}).length, done: (S, E, G, b) => (S.orders || []).length + Object.keys(S.closet || {}).length > b, pay: 50 },
  { id: 'board', title: 'Take a job from the ranger board', hint: 'Open Quests on your phone and pick a job on the Board tab. Jobs pay well and teach the backcountry.', done: (S, E) => E.CAR() && E.CAR().C.jobs.length > 0, pay: 100 },
];
const FINAL = 500;

export class Guide {
  constructor(E) { this.E = E; this.t = 0; this.shown = ''; }
  get G() { return this.E.S().guide; }
  get total() { return STEPS.length; }
  // a fresh save gets the guide; a save from before it existed (already played) gets it marked done
  init(S, fresh) {
    if (!S.guide) S.guide = fresh ? { i: 0, b: null, on: true } : { i: STEPS.length, on: false, done: true };
    this.render(true);
  }
  active() { const g = this.G; return !!(g && g.on && g.i < STEPS.length); }
  step() { return this.active() ? STEPS[this.G.i] : null; }
  skip() { const g = this.G; if (!g) return; g.on = false; g.skipped = true; this.render(true); this.E.toast('Guide closed. Jobs and help are in your phone.'); }
  restart() { const S = this.E.S(); S.guide = { i: 0, b: null, on: true }; this.render(true); }
  marker() {
    const st = this.step(); if (!st || !st.at) return null; const a = st.at(this.E); if (!a) return null;
    return { x: a.x, z: a.z, c: '#ffd34d', label: st.title, guide: true };
  }
  update(dt) {
    if (!this.active()) { this.render(); return; }
    this.t -= dt; if (this.t > 0) return; this.t = 0.4;
    const S = this.E.S(), g = this.G, st = STEPS[g.i];
    if (g.b === null || g.b === undefined) g.b = st.base ? st.base(S) : 0;
    const helpers = { near: (a, r) => a && Math.hypot(a.x - S.p.x, a.z - S.p.z) < r };
    if (st.done(S, this.E, helpers, g.b)) {
      S.cash += st.pay; this.E.jingle([523, 659, 784]);
      this.E.toast(`Done: ${st.title} · +$${st.pay}`);
      g.i++; g.b = null;
      if (g.i >= STEPS.length) {
        g.on = false; g.done = true; S.cash += FINAL;
        this.E.card('First season complete', `You know the backcountry now · +$${FINAL}`, 'star'); this.E.jingle([523, 659, 784, 1047]);
      } else this.E.toast(`Next: ${STEPS[g.i].title}`);
      this.E.save();
    }
    this.render();
  }
  hintText(st) { return typeof st.hint === 'function' ? st.hint(this.E.key) : st.hint; }
  render(force) {
    const el = this.E.$('obj'); if (!el) return;
    const st = this.step();
    if (!st) { if (!el.hidden) { el.hidden = true; this.E.place(); } return; }
    const S = this.E.S(), m = this.marker();
    let dist = '';
    if (m) { const d = Math.hypot(m.x - S.p.x, m.z - S.p.z); dist = d > 15 ? ` · ${d > 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m'} ${this.E.dirName(m.x, m.z)}` : ''; }
    const key = `${this.G.i}|${dist}`;
    if (!force && key === this.shown && !el.hidden) return;
    this.shown = key;
    el.innerHTML = `<small>First season · ${this.G.i + 1}/${STEPS.length}${dist}</small><b></b><span></span>`;
    el.querySelector('b').textContent = st.title; el.querySelector('span').textContent = this.hintText(st);
    if (el.hidden) { el.hidden = false; }
    this.E.place();
  }
}
