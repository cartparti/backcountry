// survival.js: body temperature, thirst, health, injuries and first aid.
// Light enough not to nag, strong enough that a storm rolling in or a long day on the salt matters.
//   S.warmth   0..100 core warmth (the old meter, now driven by a felt-temperature model)
//   S.body     { hp, water, heat, inj: [{ type, t, sev }], sick }
//   S.inv      water (litres in the canteen), firstaid (kits), filter (0/1), spray (bear-spray cans)

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// how warm each item keeps you (°C of felt temperature)
const INSUL = {
  top: { tee: 0, tank: -1, henley: 2, rolled: 1, rugby: 3, flannel: 4, buffalo: 5, sweater: 7, hoodie: 6, vest: 6, huntvest: 4, denim: 7, shell: 6, puffer: 12, parka: 15, camo: 9 },
  legs: { shorts: -2, skirt: -1, joggers: 2, chinos: 2, jeans: 3, cargo: 3, hiking: 3, camo: 4, overalls: 5, bibs: 9, waders: 4 },
  hat: { none: 0, beanie: 2, pom: 2, trapper: 4, earmuffs: 1, helmet: 1 },
  gloves: { none: 0, work: 1, fingerless: 0.5, mitts: 2 },
  neck: { none: 0, scarf: 1.5, gaiter: 1, bandana: 0 },
  boots: { sandals: -1.5, runners: 0, moccasins: 0.5, hiking: 1, cowboy: 1, muck: 1.5, mountain: 2.5 },
};
// a hat that shades you in the desert sun
const SHADE = { sunhat: 4, boonie: 3, cowboy: 3, bucket: 2.5, cap: 1.5, trucker: 1.5, blaze: 1.5, visor: 1, flatcap: 1 };
const REGION_T = { wasatch: -3, home: 7, basin: 11, salt: 15, silver: 19, redcanyon: 17 };
const DESERT = { salt: 1, silver: 1, redcanyon: 1, basin: 0.6 };

export const INJURY = {
  sprain: { name: 'Sprained ankle', speed: 0.62, sprint: false, heal: 1.0, treat: 'splinted and wrapped', after: 0.25 },
  broken: { name: 'Broken wrist', speed: 0.85, sprint: true, climb: false, aim: 1.8, heal: 2.0, treat: 'splinted', after: 0.4 },
  cut: { name: 'Bleeding', bleed: 0.55, heal: 0.35, treat: 'bandaged', after: 0 },
  bite: { name: 'Snakebite', venom: 0.22, heal: 0.6, treat: 'cleaned and immobilised (get antivenom at a station)', after: 0.5, slow: 0.85 },
  sick: { name: 'Stomach bug', drain: 2, sprint: false, heal: 0.8, treat: 'dosed with meds', after: 0.35 },
  burn: { name: 'Burn', heal: 0.5, treat: 'cooled and dressed', after: 0.2 },
};

export class Survival {
  constructor(E) { this.E = E; this.felt = 15; this.amb = 15; this.hurtT = 0; this.dripT = 0; this.warnT = {}; }
  get B() {
    const S = this.E.S();
    if (!S.body) S.body = { hp: 100, water: 90, heat: 0, inj: [] };
    if (S.inv.water === undefined) { S.inv.water = 1.5; S.inv.firstaid = S.inv.firstaid ?? 2; S.inv.filter = S.inv.filter ?? 0; S.inv.spray = S.inv.spray ?? 1; }
    return S.body;
  }
  has(type) { return this.B.inj.find(i => i.type === type); }
  hurt(type, sev = 1, why) {
    const B = this.B, ex = this.has(type), E = this.E;
    if (ex) { ex.t = Math.max(ex.t, INJURY[type].heal * sev); ex.sev = Math.max(ex.sev, sev); ex.treated = false; }
    else B.inj.push({ type, t: INJURY[type].heal * sev, sev, treated: false });
    if (why) E.toast(`${INJURY[type].name}: ${why}`);
    E.hurtFlash(0.6);
  }
  damage(n, why) {
    const B = this.B; B.hp = clamp(B.hp - n, 0, 100); this.E.hurtFlash(Math.min(1, n / 25));
    if (B.hp <= 0 && !this.down) { this.down = true; this.E.collapse(why || 'You collapse.'); }
  }
  // a fall: speed of the hit in m/s
  fall(v) {
    if (v < 7) return;
    const n = (v - 7) * 4.5; this.damage(n, 'The fall knocks you out.');
    if (v > 15 && !this.E.mods().noBreak) this.hurt('broken', 1, 'you landed badly on your wrist. A first-aid kit can splint it.');
    else if (v > 9.5) this.hurt('sprain', 1, 'you rolled your ankle on the landing. No running until it’s wrapped.');
  }
  // ambient air temperature in °C
  ambient(ctx) {
    const sm = ctx.season, rT = REGION_T[ctx.region] ?? 10, des = DESERT[ctx.region] || 0;
    const seasonal = sm.summer * 13 + sm.spring * 3 + sm.fall * -1 + sm.winter * -12;
    const h = ctx.hour, diurnal = Math.cos((h - 15) / 24 * Math.PI * 2) * (6 + des * 5);
    const alt = -Math.max(0, ctx.alt - 40) * 0.016;
    const wx = ctx.wx, weather = -(wx.k * (wx.snowy ? 7 : 4)) - (ctx.wind || 0) * 0.5;
    return rT + seasonal + diurnal + alt + weather;
  }
  insulation(look) {
    let t = 0; for (const k in INSUL) t += (INSUL[k][look[k]] ?? 0);
    return t;
  }
  update(dt, ctx) {
    const E = this.E, S = E.S(), B = this.B, M = ctx.mods, gdt = dt / E.daySeconds(); // fraction of a game day
    if (ctx.paused) return;
    // ---- temperature
    const amb = this.amb = this.ambient(ctx);
    const wet = (S.soaked || 0) * 9 + (ctx.swimming ? 14 : 0) + (ctx.wDepth > 0.3 && !ctx.swimming ? 4 : 0);
    const src = ctx.inSpring ? 22 : ctx.indoors ? 18 : ctx.inTruck ? 16 : ctx.nearFire ? 20 : ctx.inTent ? 12 : 0;
    const work = ctx.moving ? (ctx.sprint ? 4 : 2) : 0;
    const sun = ctx.dayK * (1 - ctx.wx.k) * (DESERT[ctx.region] ? 1 : 0.5) * (ctx.inTruck || ctx.indoors ? 0 : 1);
    const shade = SHADE[ctx.look.hat] || 0;
    const felt = this.felt = amb + this.insulation(ctx.look) - wet + src + work + sun * Math.max(0, 7 - shade);
    // cold: below 10 °C felt you lose warmth, faster the colder it is; above 14 you recover
    if (felt < 10) S.warmth = Math.max(0, S.warmth - dt * (10 - felt) * 0.055 * M.drain);
    else if (felt > 14) S.warmth = Math.min(100, S.warmth + dt * (src ? 9 : Math.min(3, (felt - 14) * 0.25)));
    // heat: above 30 °C felt in the sun, heat builds unless you're drinking; shade, water and rest clear it
    const hot = felt - 30;
    if (hot > 0 && !ctx.inTruck && !ctx.indoors) B.heat = clamp(B.heat + dt * hot * 0.012 * (B.water < 30 ? 2 : 1) * (ctx.sprint ? 1.6 : 1), 0, 1);
    else B.heat = clamp(B.heat - dt * 0.02 * (ctx.inTruck || ctx.indoors || ctx.swimming ? 3 : 1), 0, 1);
    // ---- thirst: a full canteen-day of water, more in the heat and when working
    const sick = this.has('sick'), drainW = (1 + Math.max(0, hot) * 0.06 + (ctx.sprint ? 0.6 : 0) + (ctx.climbing ? 0.5 : 0)) * (sick ? 2 : 1) * M.drain;
    B.water = clamp(B.water - gdt * 100 / 1.15 * drainW, 0, 100);
    // ---- health
    const warmK = S.warmth / 100;
    let dmg = 0, why = '';
    if (S.warmth < 8) { dmg += dt * 0.35; why = 'Hypothermia: you collapse in the cold.'; this.warn('cold', 'Hypothermia setting in. Get to a fire, your rig or a cabin, now.'); }
    else if (S.warmth < 25) this.warn('cool', `You're shivering hard (${Math.round(felt)}°C felt). Layer up or find warmth.`);
    if (B.water < 4) { dmg += dt * 0.25; why = why || 'Dehydrated, you collapse.'; this.warn('dry', 'Severely dehydrated. Drink now.'); }
    else if (B.water < 22) this.warn('thirst', 'You’re thirsty. Drink from your canteen (Eat/Drink) or refill at a creek.');
    if (B.heat > 0.75) { dmg += dt * 0.3 * B.heat; why = why || 'Heat stroke: you collapse in the sun.'; this.warn('heat', 'Heat exhaustion! Get shade (your rig), drink, and rest.'); }
    else if (B.heat > 0.4) this.warn('warm', 'You’re overheating. Slow down, drink, find shade.');
    if (S.hunger < 3) { dmg += dt * 0.15; why = why || 'Weak with hunger, you collapse.'; }
    // injuries tick
    for (const i of B.inj.slice()) {
      const I = INJURY[i.type];
      if (I.bleed && !i.treated) { dmg += dt * I.bleed * i.sev; why = why || 'You bled out.'; this.dripT -= dt; if (this.dripT <= 0) { this.dripT = 0.8; E.drip(); } }
      if (I.venom && !i.treated) { dmg += dt * I.venom; why = why || 'The venom takes you down.'; }
      i.t -= gdt * (i.treated ? 2.5 : 1) * M.heal * (ctx.resting ? 2 : 1);
      if (i.t <= 0) { B.inj.splice(B.inj.indexOf(i), 1); E.toast(`${I.name}: healed.`); }
    }
    if (dmg > 0) this.damage(dmg, why);
    else if (S.hunger > 25 && B.water > 25 && S.warmth > 40 && !B.inj.some(i => (INJURY[i.type].bleed || INJURY[i.type].venom) && !i.treated)) B.hp = Math.min(100, B.hp + dt * (ctx.resting ? 0.5 : 0.12) * M.heal);
    if (B.hp > 5) this.down = false;
  }
  warn(k, msg) { const n = performance.now(); if ((this.warnT[k] || 0) > n) return; this.warnT[k] = n + 45000; this.E.toast(msg); }
  // ---- what the body does to movement, aim and the screen
  get fx() {
    const B = this.B, S = this.E.S(); let speed = 1, sprint = true, sway = 1, climb = true;
    for (const i of B.inj) { const I = INJURY[i.type], k = i.treated ? I.after : 1; if (I.speed) speed *= lerp(1, I.speed, k); if (I.slow) speed *= lerp(1, I.slow, k); if (I.sprint === false && (!i.treated || I.after > 0.3)) sprint = false; if (I.aim) sway *= lerp(1, I.aim, k); if (I.climb === false && !i.treated) climb = false; }
    if (S.warmth < 30) sway *= 1 + (30 - S.warmth) / 30 * 1.5; // shivering
    if (B.heat > 0.4) { sway *= 1 + B.heat; speed *= 1 - B.heat * 0.25; }
    if (B.hp < 30) { speed *= 0.8; sprint = sprint && B.hp > 15; }
    if (B.water < 10) speed *= 0.85;
    return { speed, sprint, sway, climb, red: clamp((35 - B.hp) / 35, 0, 1), haze: clamp((B.heat - 0.35) / 0.65, 0, 1), cold: clamp((25 - S.warmth) / 25, 0, 1) };
  }
  // ---- actions
  drinkCanteen() {
    const S = this.E.S(), B = this.B;
    if ((S.inv.water || 0) < 0.05) { this.E.toast('Your canteen is empty. Refill it at a creek or lake (filter it), or at any station.'); return false; }
    const need = (100 - B.water) / 100 * 1.6, take = Math.min(S.inv.water, Math.max(0.25, need));
    S.inv.water = Math.round((S.inv.water - take) * 100) / 100; B.water = Math.min(100, B.water + take / 1.6 * 100); B.heat = Math.max(0, B.heat - 0.2);
    this.E.toast(`You drink ${(take * 1000) | 0} ml. ${S.inv.water.toFixed(1)} L left in the canteen.`); this.E.gulp(); return true;
  }
  // straight from a creek: refreshing, and a gamble without a filter
  drinkWild(salty) {
    const S = this.E.S(), B = this.B, E = this.E;
    if (salty) { E.toast('Brine. You spit it out. The salt flats water will only make you thirstier.'); return; }
    B.water = 100; B.heat = Math.max(0, B.heat - 0.4); E.gulp();
    if (!S.inv.filter && Math.random() < 0.3 * E.mods().gut) { setTimeout(() => this.hurt('sick', 1, 'the creek water didn’t agree with you. A filter prevents this.'), 9000); }
    E.toast(S.inv.filter ? 'Cold, filtered creek water. Perfect.' : 'You drink deep from the creek. Hope it was clean…');
  }
  fillCanteen(salty) {
    const S = this.E.S(), E = this.E, cap = S.inv.bigCanteen ? 4 : 2;
    if (salty) { E.toast('Too salty to drink.'); return; }
    S.inv.water = cap; S.inv.dirty = !S.inv.filter;
    E.toast(S.inv.filter ? `Canteen filled through your filter: ${cap} L.` : `Canteen filled: ${cap} L. Unfiltered: boil it at a fire to be safe.`); E.gulp();
  }
  boil() { const S = this.E.S(); if (S.inv.dirty) { S.inv.dirty = false; this.E.toast('You boil your canteen water. Safe to drink.'); } }
  treat() {
    const S = this.E.S(), B = this.B, E = this.E;
    const open = B.inj.filter(i => !i.treated);
    if (!open.length) { if (B.hp < 70 && (S.inv.firstaid || 0) > 0) { S.inv.firstaid--; B.hp = Math.min(100, B.hp + 25); E.toast('You clean up the scrapes and take some painkillers. +25 health.'); return true; } E.toast('Nothing to treat.'); return false; }
    if ((S.inv.firstaid || 0) <= 0) { E.toast('No first-aid kit. Buy one at any ranger counter.'); return false; }
    S.inv.firstaid--;
    for (const i of open) { i.treated = true; E.toast(`${INJURY[i.type].name}: ${INJURY[i.type].treat}.`); }
    B.hp = Math.min(100, B.hp + 10); E.xp('survival', 20); return true;
  }
  // a station's medic fixes everything for a fee
  clinic() {
    const S = this.E.S(), B = this.B, cost = 40 + B.inj.length * 60 + Math.round((100 - B.hp) * 1.5);
    if (S.cash < cost) { this.E.toast(`The medic charges $${cost}. Not enough cash.`); return; }
    S.cash -= cost; B.inj = []; B.hp = 100; B.heat = 0; this.E.toast(`The medic patches you up (and gives antivenom if you needed it). $${cost}.`);
  }
  // the HUD chips
  chips() {
    const B = this.B, S = this.E.S(), out = [];
    for (const i of B.inj) out.push([INJURY[i.type].name + (i.treated ? ' (treated)' : ''), i.treated ? 'ok' : 'bad']);
    if (S.warmth < 30) out.push(['Cold', 'bad']); else if (this.felt < 6) out.push(['Chilly', 'warn']);
    if (B.heat > 0.4) out.push(['Overheating', 'bad']);
    if (B.water < 22) out.push(['Thirsty', 'warn']);
    if (S.soaked > 0.3) out.push(['Soaked', 'warn']);
    return out;
  }
}
