// gear.js: what clothes do. Every wearable has stats with upsides and downsides, and the phone's Trailhead
// market sells better versions tuned to a region, unlocked by how much money you've made over your career.
//
// stats (all optional, 0 / 1 when missing):
//   warm   °C of felt temperature it adds (cold protection; also makes heat worse in the sun)
//   vent   °C it sheds in the sun and the heat (breathable, airy)
//   rain   0..1 how much rain it keeps out           wade  0..1 how much river water it keeps out
//   shade  how much it shades your head and neck from the desert sun
//   sense  multiplier on how far animals notice you (camo and soft fabric < 1, rustling nylon > 1)
//   dry / snow / mud / rock  speed multipliers on each ground (footwear mostly)
//   carry  extra meat quarters you can pack out       drink multiplier on thirst (a hydration bladder < 1)
//   sway   multiplier on rifle sway (thick mittens > 1)
export const BASE = {
  top: {
    tee: { vent: 2 }, tank: { warm: -1, vent: 3 }, henley: { warm: 2, vent: 1 }, rolled: { warm: 1, vent: 2 }, rugby: { warm: 3 },
    flannel: { warm: 4, vent: 1 }, buffalo: { warm: 5 }, sweater: { warm: 7, sense: 0.95 }, hoodie: { warm: 6, sense: 0.95 }, vest: { warm: 6, vent: 1 },
    huntvest: { warm: 4, sense: 1.05 }, denim: { warm: 7, rain: 0.15 }, shell: { warm: 6, rain: 0.85, sense: 1.1 },
    puffer: { warm: 12, rain: 0.3, sense: 1.12 }, parka: { warm: 15, rain: 0.5, dry: 0.97 }, camo: { warm: 9, sense: 0.82 },
  },
  legs: {
    shorts: { warm: -2, vent: 2, dry: 1.02 }, skirt: { warm: -1, vent: 2 }, joggers: { warm: 2, sense: 0.95 }, chinos: { warm: 2, vent: 1 },
    jeans: { warm: 3, rain: -0.1 }, cargo: { warm: 3 }, hiking: { warm: 3, rain: 0.3, vent: 1 }, camo: { warm: 4, sense: 0.88 },
    overalls: { warm: 5 }, bibs: { warm: 9, rain: 0.5, snow: 1.08, dry: 0.97 }, waders: { warm: 4, wade: 0.9, rain: 0.4, vent: -2, dry: 0.92 },
  },
  boots: {
    hiking: { rock: 1.04 }, mountain: { warm: 2.5, snow: 1.12, rock: 1.1, dry: 0.96 }, cowboy: { warm: 1, rock: 0.92, mud: 0.95 },
    muck: { warm: 1.5, mud: 1.2, wade: 0.5, vent: -1, rock: 0.94 }, runners: { dry: 1.06, snow: 0.88, mud: 0.9, vent: 1 },
    moccasins: { warm: 0.5, sense: 0.85, rain: -0.1, rock: 0.95, snow: 0.92 }, sandals: { warm: -1.5, vent: 2, dry: 1.02, rock: 0.85, snow: 0.75, mud: 0.85 },
  },
  hat: {
    none: {}, beanie: { warm: 2 }, pom: { warm: 2 }, trapper: { warm: 4, vent: -1 }, earmuffs: { warm: 1 }, helmet: { warm: 1, vent: -1 },
    sunhat: { shade: 4 }, boonie: { shade: 3, sense: 0.95 }, cowboy: { shade: 3 }, bucket: { shade: 2.5 }, cap: { shade: 1.5 }, trucker: { shade: 1.5, vent: 0.5 },
    blaze: { shade: 1.5, sense: 1.04 }, visor: { shade: 1, vent: 1 }, flatcap: { shade: 1, warm: 0.5 }, headlamp: {},
  },
  gloves: { none: {}, work: { warm: 1 }, fingerless: { warm: 0.5 }, mitts: { warm: 2, sway: 1.25 } },
  neck: { none: {}, scarf: { warm: 1.5 }, gaiter: { warm: 1, shade: 0.5 }, bandana: { shade: 0.5, vent: 0.5 } },
  pack: { none: { dry: 1.01 }, daypack: {}, frame: { carry: 1, dry: 0.98 }, hunting: { carry: 1, sense: 0.95 }, hydration: { drink: 0.85 }, sling: {}, fanny: {} },
};

// Trailhead market: better gear for particular country. Tiers open up as your career earnings grow.
// look: the outfit slot and model it wears as; c / c2: its colours; reg: where it shines (shown as a badge).
export const TIERS = [
  { n: 1, name: 'Trail', need: 0 }, { n: 2, name: 'Field', need: 2500 }, { n: 3, name: 'Expedition', need: 9000 }, { n: 4, name: 'Pro', need: 25000 },
];
export const REG = { desert: 'Desert', alpine: 'Alpine & snow', wet: 'Rivers & rain', timber: 'Timber & hunting', any: 'All-round' };
export const REG_OF = { salt: 'desert', silver: 'desert', redcanyon: 'desert', basin: 'desert', wasatch: 'alpine', home: 'timber' };
export const MARKET = [
  // ---- desert
  { id: 'sunhoody', name: 'Sun hoody', slot: 'top', look: 'hoodie', c: '#d9c9a3', c2: '#b89a6a', tier: 1, reg: 'desert', price: 85, s: { warm: 1, vent: 4, shade: 1 }, blurb: 'Thin UPF knit with a hood. Shade without the heat.' },
  { id: 'wideboonie', name: 'Vented wide boonie', slot: 'hat', look: 'boonie', c: '#c8b48a', c2: '#8a6a44', tier: 1, reg: 'desert', price: 45, s: { shade: 4.5, vent: 1, sense: 0.95 }, blurb: 'Mesh crown, neck cape, brim all the way round.' },
  { id: 'desertboot', name: 'Desert suede boots', slot: 'boots', look: 'hiking', c: '#c4a272', c2: '#7a5a3a', tier: 2, reg: 'desert', price: 210, s: { vent: 2, dry: 1.05, rock: 1.08 }, blurb: 'Breathable suede and a sticky slickrock sole.' },
  { id: 'ventpants', name: 'Vented canyon pants', slot: 'legs', look: 'hiking', c: '#b89a6a', c2: '#5a3e28', tier: 2, reg: 'desert', price: 140, s: { warm: 1, vent: 4, rock: 1.04 }, blurb: 'Zip-open thigh vents and stretch for scrambling.' },
  { id: 'coolvest', name: 'Evaporative cooling vest', slot: 'top', look: 'vest', c: '#7fb0c0', c2: '#2f5a6a', tier: 3, reg: 'desert', price: 360, s: { warm: -2, vent: 7 }, blurb: 'Soak it in a creek: it cools you for hours.' },
  { id: 'proshade', name: 'Pro shade sombrero', slot: 'hat', look: 'sunhat', c: '#e6dccb', c2: '#5a3e28', tier: 3, reg: 'desert', price: 190, s: { shade: 6.5, vent: 2 }, blurb: 'The biggest brim in the catalogue, with a cooling band.' },
  { id: 'hydropro', name: 'Desert hydration pack', slot: 'pack', look: 'hydration', c: '#c4a272', c2: '#262626', tier: 2, reg: 'desert', price: 160, s: { drink: 0.7 }, blurb: 'Three-litre insulated bladder. Sip as you walk.' },
  { id: 'saltrunners', name: 'Salt flat racers', slot: 'boots', look: 'runners', c: '#e6dccb', c2: '#d4a72c', tier: 4, reg: 'desert', price: 520, s: { dry: 1.12, vent: 3, rock: 1.02 }, blurb: 'Carbon-plated trail racers. You fly on hardpan.' },
  // ---- alpine & snow
  { id: 'merino', name: 'Merino quarter-zip', slot: 'top', look: 'sweater', c: '#5a6e7a', c2: '#262626', tier: 1, reg: 'alpine', price: 110, s: { warm: 9, vent: 1, sense: 0.93 }, blurb: 'Warm when wet, quiet in the timber.' },
  { id: 'downparka', name: '800-fill down parka', slot: 'top', look: 'parka', c: '#b03028', c2: '#262626', tier: 2, reg: 'alpine', price: 420, s: { warm: 21, rain: 0.6 }, blurb: 'Rated for nights well below zero.' },
  { id: 'insbibs', name: 'Insulated snow bibs', slot: 'legs', look: 'bibs', c: '#24304a', c2: '#262626', tier: 2, reg: 'alpine', price: 260, s: { warm: 12, rain: 0.8, snow: 1.15 }, blurb: 'Waterproof shell, synthetic fill, gaiters built in.' },
  { id: 'crampon', name: 'Crampon-ready mountain boots', slot: 'boots', look: 'mountain', c: '#d4a72c', c2: '#262626', tier: 3, reg: 'alpine', price: 480, s: { warm: 4, snow: 1.25, rock: 1.18, dry: 0.98 }, blurb: 'Stiff, warm and they bite into ice and granite.' },
  { id: 'expmitts', name: 'Expedition mitts', slot: 'gloves', look: 'mitts', c: '#262626', c2: '#b03028', tier: 2, reg: 'alpine', price: 120, s: { warm: 4, sway: 1.1 }, blurb: 'Trigger-finger liner so you can still shoot.' },
  { id: 'balaclava', name: 'Wind balaclava', slot: 'neck', look: 'gaiter', c: '#262626', c2: '#262626', tier: 1, reg: 'alpine', price: 40, s: { warm: 3 }, blurb: 'Stops the wind going straight down your collar.' },
  { id: 'summitsuit', name: 'Summit belay jacket', slot: 'top', look: 'puffer', c: '#d4a72c', c2: '#262626', tier: 4, reg: 'alpine', price: 760, s: { warm: 26, rain: 0.9, sense: 1.05 }, blurb: 'Expedition warmth that packs to the size of a loaf.' },
  // ---- rivers & rain
  { id: 'goreshell', name: 'Storm shell', slot: 'top', look: 'shell', c: '#2f5a6a', c2: '#262626', tier: 1, reg: 'wet', price: 130, s: { warm: 6, rain: 0.95, vent: 1, sense: 1.04 }, blurb: 'Fully taped seams and pit zips. Rain stays out.' },
  { id: 'breathwaders', name: 'Breathable waders', slot: 'legs', look: 'waders', c: '#5a6040', c2: '#3a3a28', tier: 2, reg: 'wet', price: 290, s: { warm: 4, wade: 1, rain: 0.7, dry: 0.98 }, blurb: 'Dry legs in the river all day, without the sweat.' },
  { id: 'insmuck', name: 'Insulated muck boots', slot: 'boots', look: 'muck', c: '#3f6a46', c2: '#5a3e28', tier: 1, reg: 'wet', price: 95, s: { warm: 3, mud: 1.28, wade: 0.7 }, blurb: 'Knee-high, warm, and they never get stuck.' },
  { id: 'rainpants', name: 'Packable rain pants', slot: 'legs', look: 'hiking', c: '#262626', c2: '#262626', tier: 1, reg: 'wet', price: 70, s: { warm: 3, rain: 0.9 }, blurb: 'Pull them on over anything when a storm rolls in.' },
  { id: 'drybag', name: 'Roll-top dry pack', slot: 'pack', look: 'daypack', c: '#d4a72c', c2: '#262626', tier: 2, reg: 'wet', price: 120, s: { rain: 0.1 }, blurb: 'Your gear stays dry even if you swim.' },
  { id: 'guideshell', name: 'River guide drytop', slot: 'top', look: 'shell', c: '#d4a72c', c2: '#24304a', tier: 3, reg: 'wet', price: 390, s: { warm: 9, rain: 1, wade: 0.6 }, blurb: 'Latex gaskets at neck and wrists. Built for flips.' },
  // ---- timber & hunting
  { id: 'wooljacket', name: 'Wool hunting jacket', slot: 'top', look: 'camo', c: '#5a6040', c2: '#3a3a28', tier: 1, reg: 'timber', price: 150, s: { warm: 10, sense: 0.75 }, blurb: 'Silent wool. Brush slides off it without a sound.' },
  { id: 'softpants', name: 'Soft-shell stalking pants', slot: 'legs', look: 'camo', c: '#5a6040', c2: '#3a3a28', tier: 1, reg: 'timber', price: 110, s: { warm: 4, sense: 0.8, vent: 1 }, blurb: 'Brushed face, no swish when you walk.' },
  { id: 'stalkboots', name: 'Stalking boots', slot: 'boots', look: 'hiking', c: '#5a3e28', c2: '#262626', tier: 2, reg: 'timber', price: 230, s: { sense: 0.82, rock: 1.04, mud: 1.05 }, blurb: 'Soft sole you can feel twigs through.' },
  { id: 'packout', name: 'Meat hauler frame pack', slot: 'pack', look: 'frame', c: '#5a6040', c2: '#3a3a28', tier: 2, reg: 'timber', price: 340, s: { carry: 2, sense: 0.97 }, blurb: 'Carries two quarters on a load shelf.' },
  { id: 'ghillie', name: 'Leafy ghillie top', slot: 'top', look: 'camo', c: '#4a5a34', c2: '#2e3a24', tier: 3, reg: 'timber', price: 420, s: { warm: 6, sense: 0.6, dry: 0.98 }, blurb: '3D leaf cut breaks up your outline completely.' },
  { id: 'problaze', name: 'Pro blaze vest', slot: 'top', look: 'huntvest', c: '#ff7a1a', c2: '#3a3a28', tier: 2, reg: 'timber', price: 160, s: { warm: 6, sense: 0.95, carry: 1 }, blurb: 'Quiet fleece blaze with a game bag in the back.' },
  { id: 'elitestalk', name: 'Elite stalker set', slot: 'legs', look: 'camo', c: '#4a4f40', c2: '#2e3a24', tier: 4, reg: 'timber', price: 640, s: { warm: 7, sense: 0.62, rain: 0.6, vent: 1 }, blurb: 'Waterproof, silent and fit for any season.' },
  // ---- all-round
  { id: 'trailsoft', name: 'Trail soft-shell', slot: 'top', look: 'denim', c: '#4a4f55', c2: '#262626', tier: 1, reg: 'any', price: 120, s: { warm: 8, rain: 0.5, vent: 1 }, blurb: 'Stretchy, windproof and shrugs off showers.' },
  { id: 'allboot', name: 'All-terrain hikers', slot: 'boots', look: 'hiking', c: '#4a4f55', c2: '#b03028', tier: 2, reg: 'any', price: 240, s: { warm: 1.5, dry: 1.03, snow: 1.05, mud: 1.06, rock: 1.07, rain: 0.1 }, blurb: 'A little better everywhere.' },
  { id: 'convert', name: 'Convertible pants', slot: 'legs', look: 'cargo', c: '#8a6a44', c2: '#5a3e28', tier: 1, reg: 'any', price: 80, s: { warm: 2, vent: 2, rain: 0.2 }, blurb: 'Zip off the legs when it heats up.' },
  { id: 'proframe', name: 'Ultralight expedition pack', slot: 'pack', look: 'frame', c: '#3a5a8a', c2: '#262626', tier: 3, reg: 'any', price: 480, s: { carry: 2, drink: 0.9 }, blurb: 'Carbon stays, hip belt pockets, a bladder sleeve.' },
  { id: 'guidehat', name: 'Guide felt hat', slot: 'hat', look: 'cowboy', c: '#5a3e28', c2: '#262626', tier: 2, reg: 'any', price: 150, s: { shade: 3.5, warm: 1, rain: 0.05 }, blurb: 'Beaver felt: rain beads off, sun stays out.' },
  { id: 'heatgloves', name: 'Heated gloves', slot: 'gloves', look: 'work', c: '#262626', c2: '#d4a72c', tier: 4, reg: 'any', price: 380, s: { warm: 4 }, blurb: 'Battery warmers and a thin palm for the trigger.' },
];
export const BY_ID = Object.fromEntries(MARKET.map(m => [m.id, m]));
export const SLOTS = ['top', 'legs', 'boots', 'hat', 'gloves', 'neck', 'pack'];

// the stats of what's worn in one slot: a market item if one is equipped there (and still the look you're wearing)
export function itemStats(look, gear, slot) {
  const id = gear && gear[slot], m = id && BY_ID[id];
  if (m && look[slot] === m.look) return m.s;
  return (BASE[slot] && BASE[slot][look[slot]]) || {};
}
// the whole outfit's effect
export function outfit(look, gear) {
  const o = { warm: 0, vent: 0, rain: 0, wade: 0, shade: 0, sense: 1, dry: 1, snow: 1, mud: 1, rock: 1, carry: 0, drink: 1, sway: 1 };
  for (const sl of SLOTS) {
    const s = itemStats(look, gear, sl);
    for (const k of ['warm', 'vent', 'rain', 'wade', 'shade', 'carry']) o[k] += s[k] || 0;
    for (const k of ['sense', 'dry', 'snow', 'mud', 'rock', 'drink', 'sway']) if (s[k]) o[k] *= s[k];
  }
  o.rain = Math.max(0, Math.min(1, o.rain)); o.wade = Math.max(0, Math.min(1, o.wade));
  return o;
}
// plain-language upsides and downsides of one item's stats (what the creator and the market show)
export function traits(s) {
  const up = [], dn = [], pc = v => Math.round(Math.abs(v - 1) * 100);
  const w = s.warm || 0, v = s.vent || 0;
  if (w >= 12) up.push('Very warm'); else if (w >= 6) up.push('Warm'); else if (w >= 3) up.push('A little warmth');
  if (w >= 9 && v < 2) dn.push('Too hot in the desert sun'); else if (w >= 6 && v < 1) dn.push('Hot in the desert');
  if (w < 0) dn.push('Cold at night and up high');
  if (v >= 3) up.push('Stays cool in the heat'); else if (v >= 1.5) up.push('Breathes in the heat');
  if (v < 0) dn.push('Sweaty in the heat');
  if ((s.rain || 0) >= 0.8) up.push('Rainproof'); else if ((s.rain || 0) >= 0.4) up.push('Sheds rain'); else if ((s.rain || 0) < 0) dn.push('Soaks up rain');
  if ((s.wade || 0) >= 0.85) up.push('Dry wading rivers'); else if ((s.wade || 0) >= 0.4) up.push('Keeps feet dry in shallows');
  if ((s.shade || 0) >= 4) up.push('Big sun shade'); else if ((s.shade || 0) >= 2.5) up.push('Shades you from the sun'); else if ((s.shade || 0) >= 1) up.push('Some sun shade');
  if (s.sense && s.sense < 0.9) up.push(`Animals notice you ${pc(s.sense)}% later`); else if (s.sense && s.sense < 1) up.push('Quiet fabric');
  if (s.sense && s.sense > 1) dn.push(s.sense >= 1.08 ? 'Loud, rustly fabric' : 'Easier for animals to spot');
  if (s.dry && s.dry > 1) up.push(`${pc(s.dry)}% faster on dry ground`); if (s.dry && s.dry < 1) dn.push(`${pc(s.dry)}% slower on foot`);
  if (s.snow && s.snow > 1) up.push(`${pc(s.snow)}% faster in snow`); if (s.snow && s.snow < 1) dn.push('Struggles in snow');
  if (s.mud && s.mud > 1) up.push(`${pc(s.mud)}% faster in mud`); if (s.mud && s.mud < 1) dn.push('Slips in mud');
  if (s.rock && s.rock > 1) up.push('Grips on rock'); if (s.rock && s.rock < 1) dn.push('Slick on rock');
  if (s.carry) up.push(`Carries ${s.carry} more meat quarter${s.carry > 1 ? 's' : ''}`);
  if (s.drink && s.drink < 1) up.push(`${pc(s.drink)}% less thirst`);
  if (s.sway && s.sway > 1) dn.push('Clumsy on the trigger');
  return { up, dn };
}
// what a region asks of you, for the market's "Recommended for" line
export function advice(o, reg) {
  const t = [];
  if (reg === 'desert') { if (o.shade < 2.5) t.push('a wide-brim hat'); if (o.warm > 12 && o.vent < 3) t.push('lighter, airier layers'); }
  if (reg === 'alpine') { if (o.warm < 14) t.push('more warmth'); if (o.snow < 1.05) t.push('snow-ready boots'); }
  if (reg === 'wet') { if (o.rain < 0.6) t.push('a rain layer'); if (o.wade < 0.5) t.push('waders or muck boots'); }
  if (reg === 'timber') { if (o.sense > 0.85) t.push('quieter, camo clothing'); if (o.carry < 1) t.push('a pack that hauls meat'); }
  return t;
}
