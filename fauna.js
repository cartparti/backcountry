// fauna.js: the living ecosystem. Dozens of species, each placed where it really lives in this
// Utah-like territory (sagebrush basin, alpine high country, salt desert, red-rock canyons, the Mojave edge
// of Silver Reef, and the wooded hollow round your cabin), at the time of day it is about.
// Every animal is one small blocky model on a tiny skeleton (one draw call), with its own way of moving:
// herds that bolt, rabbits that freeze then zig-zag, prairie dogs and marmots that stand sentry and
// vanish down burrows, lizards doing push-ups, rattlesnakes that rattle and strike, grouse that hold tight
// then flush, ducks that paddle and spring off the water, vultures kettling on thermals, ospreys diving,
// bats at dusk, and bears, moose and cougars that may stand their ground.
import * as THREE from 'three';
import { Mesher, blockyMaterial } from './blocky.js';

const rand = (a, b) => a + Math.random() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const pick = arr => arr[Math.random() * arr.length | 0];

// ---------------------------------------------------------------- the species
// r: weight per region · b: behaviour · hab: habitat · t: when it's about (day, night, dusk, crep = dusk+night, any)
// g: group size · sense: how close you get before it reacts · run: flight speed (m/s)
// meat: raw meat when harvested (0 = not food) · game: you may hunt it · prot: protected (a fine if you shoot it)
export const SPECIES = [
  // ---- big mammals
  { id: 'pronghorn', name: 'Pronghorn', sci: 'Antilocapra americana', cls: 'Mammal', r: { basin: 3, salt: 2 }, b: 'herd', hab: 'flat', t: 'day', g: [3, 7], sense: 70, run: 24, meat: 3, game: 1, trophy: 1, v: 'wheeze',
    m: { p: 'quad', L: 1.3, H: 0.95, W: 0.34, c: '#c58a4a', c2: '#f2ead8', legC: '#d8c09a', rump: '#f2ead8', head: [0.16, 0.18, 0.3], horn: 'prong', ear: 'pt', tail: 'short', face: '#2a2018', neckBand: '#f2ead8' },
    fact: 'The fastest land animal in the Americas: it can hold 70 km/h across open sagebrush, outrunning predators that went extinct 10,000 years ago.' },
  { id: 'bison', name: 'American bison', sci: 'Bison bison', cls: 'Mammal', r: { salt: 0.7, redcanyon: 0.6 }, b: 'herd', hab: 'flat', t: 'any', g: [3, 8], sense: 28, run: 13, meat: 8, game: 1, trophy: 1, danger: 'charge', aggro: 0.25, close: 9, v: 'grunt',
    m: { p: 'quad', L: 2.9, H: 1.8, W: 1.0, c: '#4a3222', c2: '#3a281a', legC: '#2e2016', hump: 0.45, mane: '#2e2016', head: [0.55, 0.55, 0.55], neck: [0.15, 0.2], horn: 'bison', ear: 'rd', tail: 'thin', beard: '#2a1c12', legK: 0.48 },
    fact: 'Free-ranging herds still roam an island in the great salt lake and the remote Henry Mountains. A bull weighs a tonne and sprints faster than a horse.' },
  { id: 'horse', name: 'Wild horse', sci: 'Equus ferus caballus', cls: 'Mammal', r: { salt: 1.3, basin: 0.5 }, b: 'herd', hab: 'flat', t: 'any', g: [3, 8], sense: 55, run: 15, meat: 0, prot: 1, v: 'whinny',
    m: { p: 'quad', L: 1.9, H: 1.5, W: 0.55, c: ['#7a4a2a', '#9a5a2a', '#8a8a86', '#3a2a22', '#b08a5a'], c2: null, legC: '#2a2018', mane: '#2a2018', head: [0.22, 0.25, 0.55], neck: [0.55, 1.0], ear: 'pt', tail: 'long', tailC: '#2a2018' },
    fact: 'Mustangs of the west desert, descended from ranch and cavalry horses. Protected by federal law: they are managed, never hunted.' },
  { id: 'moose', name: 'Shiras moose', sci: 'Alces alces shirasi', cls: 'Mammal', r: { wasatch: 1.2, home: 0.25 }, b: 'herd', hab: 'wet', t: 'any', g: [1, 2], sense: 22, run: 12, meat: 9, game: 1, trophy: 1, danger: 'charge', aggro: 0.55, close: 16, v: 'moan',
    m: { p: 'quad', L: 2.6, H: 1.85, W: 0.75, c: '#3a2a20', c2: '#2a1e16', legC: '#9a9080', head: [0.28, 0.32, 0.7], neck: [0.3, 0.35], horn: 'palm', ear: 'pt', tail: 'short', bell: '#2a1e16', hump: 0.12, legK: 0.6 },
    fact: 'Utah’s biggest animal, fond of willow bottoms and beaver ponds. Cows with calves and rutting bulls will charge: give them 50 metres.' },
  { id: 'goat', name: 'Mountain goat', sci: 'Oreamnos americanus', cls: 'Mammal', r: { wasatch: 1 }, b: 'herd', hab: 'steep', t: 'day', g: [1, 4], sense: 40, run: 6, climb: 3.2, meat: 3, game: 1, trophy: 1, v: 'bleat',
    m: { p: 'quad', L: 1.35, H: 1.0, W: 0.5, c: '#ece6da', c2: '#ddd6c8', legC: '#e4ddd0', head: [0.17, 0.2, 0.32], horn: 'dagger', ear: 'pt', tail: 'short', beard: '#ece6da', hump: 0.12 },
    fact: 'Not a true goat but a goat-antelope. Its split, rubbery hooves grip ledges no other big animal can stand on.' },
  { id: 'bear', name: 'Black bear', sci: 'Ursus americanus', cls: 'Mammal', r: { wasatch: 0.8, home: 0.3, redcanyon: 0.12 }, b: 'forager', hab: 'any', t: 'any', g: [1, 1], sense: 30, run: 13, meat: 5, game: 1, trophy: 1, danger: 'charge', aggro: 0.45, close: 13, bluff: 0.6, v: 'huff',
    m: { p: 'quad', L: 1.55, H: 0.9, W: 0.62, c: ['#1c1a18', '#1c1a18', '#6a3a1e', '#4a2c18'], c2: null, legC: null, head: [0.32, 0.28, 0.3], neck: [0.12, 0.3], muzzle: '#8a6a4a', ear: 'rd', tail: 'stub', legK: 0.5, lt: 0.17, hump: 0.08 },
    fact: 'Utah’s only bear, and many are brown or cinnamon, not black. If one charges, stand your ground, look big, and use bear spray.' },
  { id: 'cougar', name: 'Cougar', sci: 'Puma concolor', cls: 'Mammal', r: { wasatch: 0.35, redcanyon: 0.35, silver: 0.2, home: 0.08 }, b: 'stalker', hab: 'any', t: 'crep', g: [1, 1], sense: 35, run: 15, meat: 2, game: 1, trophy: 1, danger: 'pounce', v: 'scream',
    m: { p: 'quad', L: 1.4, H: 0.72, W: 0.34, c: '#b8905a', c2: '#e6d8c0', head: [0.2, 0.18, 0.22], neck: [0.12, 0.4], ear: 'rd', tail: 'cat', tailTip: '#2a2018', muzzle: '#e6d8c0', lt: 0.1 },
    fact: 'Mountain lions range from desert slickrock to the high peaks and are almost never seen. If you meet one: face it, look big, never run.' },
  { id: 'grizzly', name: 'Grizzly bear', sci: 'Ursus arctos horribilis', cls: 'Mammal', r: { wasatch: 0.14, home: 0.03 }, b: 'forager', hab: 'any', t: 'any', g: [1, 1], sense: 40, run: 15, meat: 8, game: 0, prot: 1, danger: 'charge', aggro: 0.8, close: 24, bluff: 0.4, v: 'growl', eyes: '#ffb04a',
    m: { p: 'quad', L: 2.15, H: 1.18, W: 0.86, c: ['#6a4a2a', '#5a3e24', '#7a5a38', '#4a3420'], c2: null, legC: '#3a2818', head: [0.42, 0.36, 0.4], neck: [0.14, 0.24], muzzle: '#9a7a5a', ear: 'rd', tail: 'stub', legK: 0.48, lt: 0.24, hump: 0.2 },
    fact: 'A few great bears have wandered back into the high country. Grizzlies defend their food and their cubs. Never get between one and a carcass. Bear spray works; running does not.' },
  { id: 'wolf', name: 'Gray wolf', sci: 'Canis lupus', cls: 'Mammal', r: { wasatch: 0.45, home: 0.12, basin: 0.06 }, b: 'pack', hab: 'any', t: 'any', g: [3, 6], sense: 70, run: 17, meat: 0, game: 0, prot: 1, v: 'wolfhowl', eyes: '#b8ff7a',
    m: { p: 'quad', L: 1.25, H: 0.82, W: 0.3, c: ['#6a6560', '#4a4642', '#8a847c', '#2a2826'], c2: '#cfc8bc', legC: '#a09a90', head: [0.19, 0.18, 0.22], neck: [0.13, 0.55], snout: [0.09, 0.08, 0.15], ear: 'pt', tail: 'bushy', tailTip: '#2a2826' },
    fact: 'Wolves returned on their own from the north. A pack covers huge country, howls to gather at dusk, and mostly wants nothing to do with people, unless you look like easy prey.' },
  // ---- dogs: never spawn in the wild; the kennel at home sells them
  { id: 'dog_lab', name: 'Labrador retriever', cls: 'Mammal', r: {}, b: 'companion', hab: 'any', t: 'any', g: [1, 1], sense: 0, run: 11, v: 'bark', dog: 1,
    m: { p: 'quad', L: 0.82, H: 0.6, W: 0.27, c: ['#d8b070', '#1c1a18', '#6a4022', '#e8d0a0'], c2: null, head: [0.15, 0.15, 0.17], neck: [0.12, 0.5], snout: [0.075, 0.07, 0.11], ear: 'flop', tail: 'otter' } },
  { id: 'dog_gsp', name: 'German shorthaired pointer', cls: 'Mammal', r: {}, b: 'companion', hab: 'any', t: 'any', g: [1, 1], sense: 0, run: 13, v: 'bark', dog: 1,
    m: { p: 'quad', L: 0.85, H: 0.62, W: 0.23, c: ['#6a4a34', '#7a6a60', '#5a3a24', '#8a7a70'], c2: '#e6e0d8', head: [0.13, 0.14, 0.17], neck: [0.12, 0.55], snout: [0.07, 0.07, 0.12], ear: 'flop', tail: 'dock' } },
  { id: 'dog_hound', name: 'Bloodhound', cls: 'Mammal', r: {}, b: 'companion', hab: 'any', t: 'any', g: [1, 1], sense: 0, run: 10, v: 'bay', dog: 1,
    m: { p: 'quad', L: 0.9, H: 0.64, W: 0.29, c: ['#8a4a26', '#6a3a1e', '#9a5a2e', '#5a2e18'], c2: '#2a1e18', head: [0.15, 0.17, 0.2], neck: [0.13, 0.45], snout: [0.085, 0.09, 0.13], ear: 'long', tail: 'otter' } },
  { id: 'dog_heeler', name: 'Blue heeler', cls: 'Mammal', r: {}, b: 'companion', hab: 'any', t: 'any', g: [1, 1], sense: 0, run: 13, v: 'bark', dog: 1,
    m: { p: 'quad', L: 0.72, H: 0.5, W: 0.23, c: ['#5a6a7a', '#7a6a5a', '#4a5868', '#6a7a8a'], c2: '#2a2a2a', head: [0.13, 0.13, 0.15], neck: [0.11, 0.55], snout: [0.065, 0.06, 0.1], ear: 'pt', tail: 'bushy' } },
  { id: 'dog_karelian', name: 'Karelian bear dog', cls: 'Mammal', r: {}, b: 'companion', hab: 'any', t: 'any', g: [1, 1], sense: 0, run: 13, v: 'bark', dog: 1,
    m: { p: 'quad', L: 0.8, H: 0.58, W: 0.26, c: ['#1c1a18', '#2a2420', '#1c1a18', '#3a3028'], c2: '#e8e4dc', head: [0.14, 0.14, 0.16], neck: [0.12, 0.55], snout: [0.07, 0.065, 0.11], ear: 'pt', tail: 'curl' } },
  // ---- mid and small mammals
  { id: 'coyote', name: 'Coyote', sci: 'Canis latrans', cls: 'Mammal', r: { basin: 2, salt: 1, redcanyon: 1.2, silver: 1.2, home: 0.6, wasatch: 0.5 }, b: 'hunter', hab: 'any', t: 'any', g: [1, 3], sense: 55, run: 14, meat: 0, game: 1, pelt: 1, v: 'howl',
    m: { p: 'quad', L: 0.95, H: 0.6, W: 0.24, c: '#a08a6a', c2: '#d8ccb0', legC: '#b8a07a', head: [0.14, 0.13, 0.17], neck: [0.12, 0.6], snout: [0.07, 0.06, 0.12], ear: 'pt', tail: 'bushy', tailTip: '#2a2420' },
    fact: 'Trickster of the West. Coyotes have spread to every corner of the territory, and their chorus of yips and howls carries for kilometres at dusk.' },
  { id: 'redfox', name: 'Red fox', sci: 'Vulpes vulpes', cls: 'Mammal', r: { wasatch: 0.6, home: 0.9 }, b: 'hunter', hab: 'any', t: 'any', g: [1, 1], sense: 35, run: 12, meat: 0, game: 1, pelt: 1, v: 'bark',
    m: { p: 'quad', L: 0.7, H: 0.4, W: 0.18, c: '#c8622a', c2: '#f0e8dc', legC: '#2a2018', head: [0.12, 0.11, 0.13], neck: [0.08, 0.6], snout: [0.05, 0.045, 0.1], ear: 'pt', tail: 'bushy', tailTip: '#f4f0e8' },
    fact: 'Listens for mice under the snow, then leaps high and dives in nose first. They hit more often facing north-east: some think they sense the magnetic field.' },
  { id: 'kitfox', name: 'Kit fox', sci: 'Vulpes macrotis', cls: 'Mammal', r: { salt: 1, silver: 0.7 }, b: 'hunter', hab: 'flat', t: 'crep', g: [1, 2], sense: 30, run: 11, meat: 0, v: 'bark',
    m: { p: 'quad', L: 0.5, H: 0.3, W: 0.13, c: '#c8b090', c2: '#f0e8dc', head: [0.1, 0.09, 0.1], neck: [0.05, 0.6], snout: [0.04, 0.035, 0.07], ear: 'big', tail: 'bushy', tailTip: '#2a2420' },
    fact: 'The smallest fox in North America. Those huge ears shed desert heat and pick up kangaroo rats hopping in the dark.' },
  { id: 'badger', name: 'American badger', sci: 'Taxidea taxus', cls: 'Mammal', r: { basin: 0.7, salt: 0.2 }, b: 'digger', hab: 'flat', t: 'any', g: [1, 1], sense: 14, run: 4, meat: 0, v: 'hiss',
    m: { p: 'quad', L: 0.7, H: 0.28, W: 0.32, c: '#8a8070', c2: '#5a5048', legC: '#2a2420', head: [0.15, 0.1, 0.14], stripe: '#f0ece4', ear: 'rd', tail: 'stub', legK: 0.4 },
    fact: 'A low, flat digging machine: it can vanish underground faster than you can dig after it. Coyotes sometimes hunt alongside, catching what bolts.' },
  { id: 'bobcat', name: 'Bobcat', sci: 'Lynx rufus', cls: 'Mammal', r: { redcanyon: 0.6, silver: 0.3, basin: 0.3, home: 0.2 }, b: 'hunter', hab: 'any', t: 'crep', g: [1, 1], sense: 30, run: 12, meat: 0, game: 1, pelt: 1,
    m: { p: 'quad', L: 0.8, H: 0.5, W: 0.22, c: '#a88a62', c2: '#e6dccb', head: [0.15, 0.13, 0.13], neck: [0.05, 0.5], ear: 'tuft', tail: 'stub', spots: '#5a4030', muzzle: '#e6dccb' },
    fact: 'Named for its short, bobbed tail. Ambushes cottontails and rock squirrels among the boulders at dawn and dusk.' },
  { id: 'ringtail', name: 'Ringtail', sci: 'Bassariscus astutus', cls: 'Mammal', r: { redcanyon: 0.6, silver: 0.35 }, b: 'hunter', hab: 'rocky', t: 'night', g: [1, 1], sense: 18, run: 8, meat: 0,
    m: { p: 'quad', L: 0.38, H: 0.18, W: 0.11, c: '#b89a6a', c2: '#e6dccb', head: [0.08, 0.07, 0.08], ear: 'rd', tail: 'ringed', eyeRing: '#f4f0e8' },
    fact: 'Not a cat but a raccoon cousin. Prospectors kept them in their cabins to catch mice, so people still call them "miner’s cats".' },
  { id: 'jackrabbit', name: 'Black-tailed jackrabbit', sci: 'Lepus californicus', cls: 'Mammal', r: { basin: 2, salt: 1.4, silver: 1.5, redcanyon: 0.8 }, b: 'hopper', hab: 'flat', t: 'any', g: [1, 2], sense: 16, run: 14, meat: 1, game: 1, freeze: 1,
    m: { p: 'quad', L: 0.5, H: 0.32, W: 0.15, c: '#a8936e', c2: '#e6dccb', head: [0.1, 0.1, 0.12], ear: 'long', earTip: '#1c1a18', tail: 'puff', tailC: '#1c1a18', legK: 0.45, hind: 1 },
    fact: 'Not a rabbit but a hare. Those giant ears are radiators: blood flowing through them dumps heat on scorching days.' },
  { id: 'cottontail', name: 'Desert cottontail', sci: 'Sylvilagus audubonii', cls: 'Mammal', r: { basin: 1, home: 1.5, redcanyon: 0.8, silver: 0.8 }, b: 'hopper', hab: 'any', t: 'any', g: [1, 2], sense: 10, run: 9, meat: 1, game: 1, freeze: 1, burrow: 1,
    m: { p: 'quad', L: 0.35, H: 0.22, W: 0.13, c: '#9a8466', c2: '#e6dccb', head: [0.09, 0.08, 0.1], ear: 'long', tail: 'puff', tailC: '#f4f0e8', legK: 0.4, hind: 1 },
    fact: 'Freezes when it thinks it’s been spotted, then bolts in a zig-zag for the nearest brush or burrow.' },
  { id: 'snowshoe', name: 'Snowshoe hare', sci: 'Lepus americanus', cls: 'Mammal', r: { wasatch: 1.5 }, b: 'hopper', hab: 'any', t: 'any', g: [1, 1], sense: 10, run: 12, meat: 1, game: 1, freeze: 1,
    m: { p: 'quad', L: 0.45, H: 0.28, W: 0.15, c: '#f0ece4', c2: '#f4f0e8', head: [0.1, 0.09, 0.11], ear: 'long', earTip: '#2a2420', tail: 'puff', tailC: '#f4f0e8', legK: 0.45, hind: 1, bigFeet: 1 },
    fact: 'Turns from brown to snow-white each winter, and its huge furry hind feet work just like snowshoes on deep powder.' },
  { id: 'prairiedog', name: 'Utah prairie dog', sci: 'Cynomys parvidens', cls: 'Mammal', r: { basin: 1.5, home: 0.2 }, b: 'colony', hab: 'flat', t: 'day', g: [4, 8], sense: 40, run: 5, meat: 0, prot: 1, burrow: 1, v: 'yip',
    m: { p: 'quad', L: 0.32, H: 0.14, W: 0.13, c: '#b89a6a', c2: '#d8c8a0', head: [0.09, 0.08, 0.08], ear: 'none', tail: 'stub', legK: 0.35 },
    fact: 'Found only in southern Utah and listed as threatened. Their colonies keep a sentry posted, and their barks name what’s coming: hawk, coyote, human.' },
  { id: 'marmot', name: 'Yellow-bellied marmot', sci: 'Marmota flaviventris', cls: 'Mammal', r: { wasatch: 1.5 }, b: 'colony', hab: 'rocky', t: 'day', g: [1, 3], sense: 30, run: 5, meat: 0, burrow: 1, v: 'whistle',
    m: { p: 'quad', L: 0.55, H: 0.24, W: 0.22, c: '#8a6a44', c2: '#d8a040', head: [0.12, 0.1, 0.11], ear: 'rd', tail: 'bushy', legK: 0.35, face: '#f0e8dc' },
    fact: 'Sunbathes on boulders, whistles at anything suspicious, and sleeps through eight months of the alpine year.' },
  { id: 'pika', name: 'American pika', sci: 'Ochotona princeps', cls: 'Mammal', r: { wasatch: 1 }, b: 'colony', hab: 'rocky', t: 'day', g: [1, 2], sense: 18, run: 5, meat: 0, prot: 1, burrow: 1, v: 'eep',
    m: { p: 'quad', L: 0.18, H: 0.1, W: 0.1, c: '#8a7a66', c2: '#b8a888', head: [0.07, 0.06, 0.06], ear: 'rd', tail: 'none', legK: 0.3 },
    fact: 'A tiny rabbit relative that dries "haypiles" of wildflowers for winter. It can die in a few hours above 25 °C, so it lives only in cold talus.' },
  { id: 'rocksquirrel', name: 'Rock squirrel', sci: 'Otospermophilus variegatus', cls: 'Mammal', r: { redcanyon: 1.5, silver: 1 }, b: 'colony', hab: 'rocky', t: 'day', g: [1, 2], sense: 18, run: 6, meat: 0, burrow: 1, v: 'chip',
    m: { p: 'quad', L: 0.28, H: 0.13, W: 0.11, c: '#8a8070', c2: '#b8a890', head: [0.07, 0.065, 0.07], ear: 'rd', tail: 'bushy', legK: 0.35, mottle: '#6a5a4a' },
    fact: 'The big squirrel of the canyon country, a regular at every viewpoint. Please don’t feed it.' },
  { id: 'redsquirrel', name: 'Red squirrel', sci: 'Tamiasciurus hudsonicus', cls: 'Mammal', r: { home: 1.2, wasatch: 1 }, b: 'colony', hab: 'any', t: 'day', g: [1, 1], sense: 14, run: 6, meat: 0, burrow: 1, v: 'chatter',
    m: { p: 'quad', L: 0.22, H: 0.11, W: 0.09, c: '#a0522d', c2: '#f0e8dc', head: [0.06, 0.06, 0.06], ear: 'tuft', tail: 'bushy', legK: 0.35, eyeRing: '#f4f0e8' },
    fact: 'Fiercely territorial. That angry rattling chatter from the pines is a red squirrel telling you this tree is taken.' },
  { id: 'antsquirrel', name: 'White-tailed antelope squirrel', sci: 'Ammospermophilus leucurus', cls: 'Mammal', r: { silver: 1, salt: 0.5 }, b: 'colony', hab: 'flat', t: 'day', g: [1, 2], sense: 14, run: 6, meat: 0, burrow: 1,
    m: { p: 'quad', L: 0.16, H: 0.08, W: 0.07, c: '#a8927a', c2: '#f0e8dc', head: [0.05, 0.05, 0.05], ear: 'rd', tail: 'flag', stripe: '#f4f0e8', legK: 0.35 },
    fact: 'Runs with its white tail flipped over its back like a parasol, shading itself from the desert sun.' },
  { id: 'skunk', name: 'Striped skunk', sci: 'Mephitis mephitis', cls: 'Mammal', r: { home: 0.7, basin: 0.5 }, b: 'forager', hab: 'any', t: 'night', g: [1, 1], sense: 5, run: 3, meat: 0, danger: 'spray',
    m: { p: 'quad', L: 0.45, H: 0.2, W: 0.18, c: '#1c1a18', c2: '#1c1a18', head: [0.09, 0.08, 0.1], ear: 'rd', tail: 'bushy', stripe: '#f4f0e8', legK: 0.35, tailC: '#1c1a18' },
    fact: 'Stamps its front feet and raises its tail as a warning. Ignore it, and it can hit you from three metres.' },
  { id: 'raccoon', name: 'Raccoon', sci: 'Procyon lotor', cls: 'Mammal', r: { home: 0.6, basin: 0.2 }, b: 'forager', hab: 'shore', t: 'night', g: [1, 2], sense: 12, run: 5, meat: 0, v: 'chitter',
    m: { p: 'quad', L: 0.55, H: 0.28, W: 0.22, c: '#7a746c', c2: '#a8a098', head: [0.13, 0.11, 0.12], ear: 'rd', tail: 'ringed', mask: '#1c1a18', legK: 0.4 },
    fact: 'Feels for crayfish and frogs with sensitive fingers in the shallows, which is why it looks like it’s washing its food.' },
  { id: 'beaver', name: 'North American beaver', sci: 'Castor canadensis', cls: 'Mammal', r: { wasatch: 0.8, home: 0.7, basin: 0.3 }, b: 'swimmer', hab: 'water', t: 'any', g: [1, 2], sense: 18, run: 2, meat: 0, v: 'slap',
    m: { p: 'quad', L: 0.8, H: 0.3, W: 0.3, c: '#5a3a22', c2: '#4a2e1a', head: [0.15, 0.13, 0.15], ear: 'rd', tail: 'paddle', tailC: '#2a2420', legK: 0.3 },
    fact: 'The state mammal. Its dams build ponds and wet meadows that moose, trout, ducks and songbirds all depend on.' },
  { id: 'porcupine', name: 'North American porcupine', sci: 'Erethizon dorsatum', cls: 'Mammal', r: { home: 0.4, wasatch: 0.35, basin: 0.15 }, b: 'forager', hab: 'any', t: 'any', g: [1, 1], sense: 3, run: 1.2, meat: 0, danger: 'quills',
    m: { p: 'quad', L: 0.6, H: 0.3, W: 0.3, c: '#3a3028', c2: '#2a2420', head: [0.12, 0.1, 0.11], ear: 'none', tail: 'stub', legK: 0.3, quills: '#d8ccb8' },
    fact: 'Carries around 30,000 barbed quills. It can’t throw them, but brush against one and they’ll come off in you.' },
  { id: 'bat', name: 'Big brown bat', sci: 'Eptesicus fuscus', cls: 'Mammal', r: { home: 1.2, basin: 0.8, redcanyon: 1, silver: 1, wasatch: 0.5 }, b: 'bat', hab: 'any', t: 'dusk', g: [1, 3], sense: 0, run: 6, meat: 0, prot: 1,
    m: { p: 'bird', L: 0.11, W: 0.05, span: 0.32, legH: 0, c: '#5a4030', c2: '#6a5040', c3: '#2a2018', beak: [0.01, 0.02], tail: 0, ear: 1 },
    fact: 'Hunts moths and beetles in the dusk by echolocation. A single bat can eat thousands of insects a night.' },
  // ---- birds
  { id: 'sagegrouse', name: 'Greater sage-grouse', sci: 'Centrocercus urophasianus', cls: 'Bird', r: { basin: 1.2, salt: 0.15 }, b: 'fowl', hab: 'flat', t: 'day', g: [2, 6], sense: 8, run: 2, meat: 0, prot: 1, v: 'pop',
    m: { p: 'bird', L: 0.55, W: 0.24, span: 0.85, legH: 0.08, c: '#8a7a66', c2: '#f0ece4', c3: '#7a6a56', hc: '#2a2420', beak: [0.03, 0.025], tail: 0.24, spikeTail: 1 },
    fact: 'Lives only where sagebrush does. In spring the males strut on traditional dancing grounds, popping air sacs on their chests.' },
  { id: 'duskygrouse', name: 'Dusky grouse', sci: 'Dendragapus obscurus', cls: 'Bird', r: { wasatch: 1, home: 0.5 }, b: 'fowl', hab: 'any', t: 'day', g: [1, 3], sense: 6, run: 2, meat: 1, game: 1, v: 'hoot',
    m: { p: 'bird', L: 0.45, W: 0.2, span: 0.7, legH: 0.08, c: '#5a5a62', c2: '#6a6a72', c3: '#4a4a52', hc: '#4a4a52', beak: [0.03, 0.025], tail: 0.18, comb: '#d8a040' },
    fact: 'So tame it earned the nickname "fool hen". It sits tight until you’re nearly on top of it, then bursts off on whirring wings.' },
  { id: 'ptarmigan', name: 'White-tailed ptarmigan', sci: 'Lagopus leucura', cls: 'Bird', r: { wasatch: 0.6 }, b: 'fowl', hab: 'snow', t: 'day', g: [1, 4], sense: 5, run: 1.5, meat: 0, prot: 1,
    m: { p: 'bird', L: 0.32, W: 0.17, span: 0.55, legH: 0.05, c: '#f4f0e8', c2: '#f4f0e8', c3: '#f0ece4', hc: '#f4f0e8', beak: [0.02, 0.02], tail: 0.1, comb: '#d0302a' },
    fact: 'Snow-white in winter, with feathered feet for snowshoes. It roosts by burrowing into a snowbank.' },
  { id: 'turkey', name: 'Wild turkey', sci: 'Meleagris gallopavo', cls: 'Bird', r: { home: 1.6, basin: 0.4, redcanyon: 0.15 }, b: 'fowl', hab: 'any', t: 'day', g: [3, 8], sense: 26, run: 7, meat: 2, game: 1, v: 'gobble',
    m: { p: 'bird', L: 0.75, W: 0.3, span: 1.3, legH: 0.38, c: '#4a3a2a', c2: '#3a2c1e', c3: '#6a5a4a', hc: '#7a9aba', beak: [0.03, 0.03], tail: 0.32, neck: 0.22, wattle: '#c0302a', fan: '#5a4430' },
    fact: 'Brought back to Utah from near-zero and now thriving. Their eyesight is superb: they see colour, and they see you move.' },
  { id: 'chukar', name: 'Chukar', sci: 'Alectoris chukar', cls: 'Bird', r: { redcanyon: 1.2, silver: 0.8, salt: 0.3 }, b: 'fowl', hab: 'rocky', t: 'day', g: [4, 9], sense: 18, run: 6, meat: 1, game: 1, v: 'chukar',
    m: { p: 'bird', L: 0.34, W: 0.16, span: 0.5, legH: 0.07, c: '#a89a8a', c2: '#d8ccb8', c3: '#9a8c7c', hc: '#b8aca0', beak: [0.02, 0.02], beakC: '#c0302a', tail: 0.1, necklace: '#1c1a18' },
    fact: 'An Asian partridge that took to the steepest rocky slopes. Hunters say the first time you chase chukar is for fun; after that it’s for revenge.' },
  { id: 'quail', name: 'Gambel’s quail', sci: 'Callipepla gambelii', cls: 'Bird', r: { silver: 1.6, redcanyon: 0.5 }, b: 'fowl', hab: 'any', t: 'day', g: [6, 12], sense: 14, run: 5, meat: 1, game: 1, v: 'quail',
    m: { p: 'bird', L: 0.25, W: 0.13, span: 0.38, legH: 0.06, c: '#7a7a7a', c2: '#e0d0a8', c3: '#6a6a6a', hc: '#9a4a2a', beak: [0.015, 0.015], tail: 0.08, plume: '#1c1a18' },
    fact: 'Coveys of a dozen or more run between desert shrubs, the bobbing black topknots giving them away.' },
  { id: 'roadrunner', name: 'Greater roadrunner', sci: 'Geococcyx californianus', cls: 'Bird', r: { silver: 1, redcanyon: 0.3 }, b: 'runner', hab: 'flat', t: 'day', g: [1, 1], sense: 20, run: 9, meat: 0, prot: 1, v: 'coo',
    m: { p: 'bird', L: 0.32, W: 0.11, span: 0.5, legH: 0.14, c: '#7a6a52', c2: '#d8ccb8', c3: '#5a4a3a', hc: '#5a4a3a', beak: [0.07, 0.02], tail: 0.3, crest: '#3a3028' },
    fact: 'A ground cuckoo that sprints at 30 km/h and eats rattlesnakes, smashing them on rocks.' },
  { id: 'burrowingowl', name: 'Burrowing owl', sci: 'Athene cunicularia', cls: 'Bird', r: { salt: 0.6, basin: 0.5 }, b: 'sentinel', hab: 'flat', t: 'any', g: [1, 2], sense: 22, run: 4, meat: 0, prot: 1, burrow: 1, v: 'cooo',
    m: { p: 'bird', L: 0.2, W: 0.13, span: 0.55, legH: 0.12, c: '#a08a6a', c2: '#e6dccb', c3: '#8a7458', hc: '#a08a6a', beak: [0.015, 0.02], tail: 0.05, upright: 1, owl: 1 },
    fact: 'Moves into old prairie dog and badger holes and bobs at you from the mound. Young ones hiss like a rattlesnake to scare off intruders.' },
  { id: 'hornedowl', name: 'Great horned owl', sci: 'Bubo virginianus', cls: 'Bird', r: { home: 0.7, basin: 0.4, redcanyon: 0.35, wasatch: 0.3, silver: 0.2 }, b: 'flyer', hab: 'any', t: 'night', g: [1, 1], sense: 15, run: 8, meat: 0, prot: 1, v: 'hoot2', alt: [6, 14],
    m: { p: 'bird', L: 0.5, W: 0.3, span: 1.3, legH: 0.06, c: '#7a6a52', c2: '#c8b898', c3: '#6a5a44', hc: '#7a6a52', beak: [0.02, 0.03], tail: 0.14, owl: 1, tufts: 1, upright: 1 },
    fact: 'Hunts by sound in total darkness on silent wings. Its deep "hoo, h’HOO, hoo, hoo" is the voice of the night here.' },
  { id: 'goldeneagle', name: 'Golden eagle', sci: 'Aquila chrysaetos', cls: 'Bird', r: { basin: 0.6, wasatch: 0.6, redcanyon: 0.5, salt: 0.4, silver: 0.4 }, b: 'soar', hab: 'air', t: 'day', g: [1, 1], sense: 30, run: 14, meat: 0, prot: 1, alt: [45, 90], v: 'eagle',
    m: { p: 'bird', L: 0.85, W: 0.3, span: 2.1, legH: 0.12, c: '#4a3626', c2: '#4a3626', c3: '#3a2a1e', hc: '#b08a4a', beak: [0.05, 0.035], beakC: '#3a3028', tail: 0.32 },
    fact: 'Hunts jackrabbits across open country and can dive at over 240 km/h. Pairs keep the same cliff nests for generations.' },
  { id: 'baldeagle', name: 'Bald eagle', sci: 'Haliaeetus leucocephalus', cls: 'Bird', r: { basin: 0.35, home: 0.2, wasatch: 0.15 }, b: 'soar', hab: 'air', t: 'day', g: [1, 1], sense: 30, run: 14, meat: 0, prot: 1, alt: [35, 70], water: 1,
    m: { p: 'bird', L: 0.85, W: 0.3, span: 2.0, legH: 0.12, c: '#3a2a1e', c2: '#3a2a1e', c3: '#2a1e16', hc: '#f4f0e8', beak: [0.05, 0.035], beakC: '#e0b030', tail: 0.3, tailC: '#f4f0e8' },
    fact: 'Hundreds winter along Utah’s reservoirs and rivers, fishing where the water stays open.' },
  { id: 'redtail', name: 'Red-tailed hawk', sci: 'Buteo jamaicensis', cls: 'Bird', r: { home: 1, basin: 1, silver: 0.6, redcanyon: 0.5, wasatch: 0.3 }, b: 'soar', hab: 'air', t: 'day', g: [1, 1], sense: 30, run: 12, meat: 0, prot: 1, alt: [30, 60], v: 'hawk',
    m: { p: 'bird', L: 0.55, W: 0.22, span: 1.25, legH: 0.1, c: '#6a4a32', c2: '#e6dccb', c3: '#5a3e2a', hc: '#6a4a32', beak: [0.03, 0.025], beakC: '#3a3028', tail: 0.22, tailC: '#b8562a' },
    fact: 'That piercing "kee-eeeer" in every film is this hawk, even when the bird on screen is an eagle.' },
  { id: 'raven', name: 'Common raven', sci: 'Corvus corax', cls: 'Bird', r: { home: 0.8, basin: 1, wasatch: 0.8, salt: 1.5, redcanyon: 1.2, silver: 1.2 }, b: 'transit', hab: 'air', t: 'day', g: [1, 2], sense: 25, run: 11, meat: 0, prot: 1, alt: [15, 40], v: 'croak',
    m: { p: 'bird', L: 0.6, W: 0.2, span: 1.2, legH: 0.08, c: '#16161a', c2: '#16161a', c3: '#101014', hc: '#16161a', beak: [0.06, 0.03], beakC: '#101014', tail: 0.22 },
    fact: 'Among the cleverest animals alive: ravens play, solve puzzles, and have been seen sliding down snowbanks for fun.' },
  { id: 'vulture', name: 'Turkey vulture', sci: 'Cathartes aura', cls: 'Bird', r: { redcanyon: 1.3, silver: 1.3, salt: 0.6, basin: 0.6 }, b: 'soar', hab: 'air', t: 'day', g: [2, 5], sense: 25, run: 10, meat: 0, prot: 1, alt: [35, 80], kettle: 1,
    m: { p: 'bird', L: 0.7, W: 0.22, span: 1.75, legH: 0.1, c: '#2a2220', c2: '#2a2220', c3: '#8a8278', hc: '#c03a2a', beak: [0.03, 0.025], beakC: '#f0e8dc', tail: 0.26, dihedral: 0.32 },
    fact: 'Finds carrion by smell, which most birds can’t. It rocks on wings held in a shallow V, hardly ever flapping.' },
  { id: 'peregrine', name: 'Peregrine falcon', sci: 'Falco peregrinus', cls: 'Bird', r: { redcanyon: 0.6, wasatch: 0.2, salt: 0.2 }, b: 'soar', hab: 'air', t: 'day', g: [1, 1], sense: 30, run: 20, meat: 0, prot: 1, alt: [50, 100], stoop: 1, v: 'kak',
    m: { p: 'bird', L: 0.42, W: 0.16, span: 1.0, legH: 0.08, c: '#4a5260', c2: '#e6dccb', c3: '#3a424e', hc: '#1c1e24', beak: [0.025, 0.02], beakC: '#e0b030', tail: 0.18 },
    fact: 'The fastest animal on Earth: in a hunting dive it tops 300 km/h. It nests on sheer canyon walls.' },
  { id: 'osprey', name: 'Osprey', sci: 'Pandion haliaetus', cls: 'Bird', r: { home: 0.35, wasatch: 0.3, basin: 0.45 }, b: 'soar', hab: 'air', t: 'day', g: [1, 1], sense: 30, run: 12, meat: 0, prot: 1, alt: [25, 45], water: 1, dive: 1, v: 'osprey',
    m: { p: 'bird', L: 0.55, W: 0.2, span: 1.6, legH: 0.1, c: '#3a3028', c2: '#f4f0e8', c3: '#2e2620', hc: '#f4f0e8', beak: [0.03, 0.025], beakC: '#1c1a18', tail: 0.2, mask: '#2a2420' },
    fact: 'The only hawk that eats almost nothing but fish. It hovers, folds, and hits the water feet first.' },
  { id: 'gull', name: 'California gull', sci: 'Larus californicus', cls: 'Bird', r: { salt: 2.2, basin: 0.7 }, b: 'soar', hab: 'air', t: 'day', g: [2, 6], sense: 20, run: 10, meat: 0, prot: 1, alt: [12, 35], v: 'gull',
    m: { p: 'bird', L: 0.5, W: 0.18, span: 1.3, legH: 0.08, c: '#a8b0b8', c2: '#f4f0e8', c3: '#9aa2aa', hc: '#f4f0e8', beak: [0.04, 0.015], beakC: '#e0c030', tail: 0.14, tailC: '#f4f0e8', tipC: '#1c1a18' },
    fact: 'The state bird. In 1848 flocks of gulls ate the crickets swarming the settlers’ first crops, and there’s a monument to them.' },
  { id: 'pelican', name: 'American white pelican', sci: 'Pelecanus erythrorhynchos', cls: 'Bird', r: { basin: 0.6, salt: 0.5 }, b: 'swimmer', hab: 'water', t: 'day', g: [3, 6], sense: 30, run: 9, meat: 0, prot: 1, fly: 1,
    m: { p: 'bird', L: 1.2, W: 0.36, span: 2.7, legH: 0.1, c: '#f4f0e8', c2: '#f4f0e8', c3: '#f0ece4', hc: '#f4f0e8', beak: [0.3, 0.05], beakC: '#e8a030', tail: 0.12, tipC: '#1c1a18', neck: 0.18 },
    fact: 'Nearly three-metre wings. Flocks fish together, herding minnows into the shallows, then scooping them up in unison.' },
  { id: 'mallard', name: 'Mallard', sci: 'Anas platyrhynchos', cls: 'Bird', r: { home: 1, basin: 1, wasatch: 0.6, redcanyon: 0.2 }, b: 'swimmer', hab: 'water', t: 'any', g: [2, 6], sense: 22, run: 9, meat: 1, game: 1, fly: 1, v: 'quack',
    m: { p: 'bird', L: 0.5, W: 0.22, span: 0.85, legH: 0.04, c: '#8a8278', c2: '#c8c0b4', c3: '#7a6a5a', hc: '#2a6a3a', beak: [0.05, 0.03], beakC: '#e0c030', tail: 0.1, flat: 1 },
    fact: 'The familiar green-headed drake. Only the hens give the loud "quack quack quack"; drakes make a quiet rasp.' },
  { id: 'goose', name: 'Canada goose', sci: 'Branta canadensis', cls: 'Bird', r: { basin: 1, home: 0.6, wasatch: 0.2 }, b: 'swimmer', hab: 'water', t: 'day', g: [2, 8], sense: 28, run: 10, meat: 2, game: 1, fly: 1, v: 'honk',
    m: { p: 'bird', L: 0.8, W: 0.3, span: 1.6, legH: 0.06, c: '#6a5e50', c2: '#d8d0c4', c3: '#5a4e42', hc: '#1c1a18', beak: [0.05, 0.03], beakC: '#1c1a18', tail: 0.1, neck: 0.28, chin: '#f4f0e8', flat: 1 },
    fact: 'Mates for life. Flocks fly in a V, taking turns at the tiring front position.' },
  { id: 'jay', name: 'Steller’s jay', sci: 'Cyanocitta stelleri', cls: 'Bird', r: { home: 1.5, wasatch: 0.8 }, b: 'hopper', hab: 'any', t: 'day', g: [1, 2], sense: 10, run: 7, meat: 0, prot: 1, v: 'jay',
    m: { p: 'bird', L: 0.3, W: 0.1, span: 0.45, legH: 0.05, c: '#2a4a8a', c2: '#3a5a9a', c3: '#2a4a8a', hc: '#1c1e24', beak: [0.025, 0.015], beakC: '#1c1a18', tail: 0.14, crest: '#1c1e24' },
    fact: 'Noisy, bold and a brilliant mimic. It can imitate a red-tailed hawk well enough to clear a bird feeder.' },
  { id: 'nutcracker', name: 'Clark’s nutcracker', sci: 'Nucifraga columbiana', cls: 'Bird', r: { wasatch: 1.1 }, b: 'hopper', hab: 'any', t: 'day', g: [1, 3], sense: 10, run: 7, meat: 0, prot: 1, v: 'kraa',
    m: { p: 'bird', L: 0.3, W: 0.11, span: 0.55, legH: 0.05, c: '#9a9a9a', c2: '#b8b8b8', c3: '#1c1c1c', hc: '#a8a8a8', beak: [0.04, 0.015], beakC: '#1c1a18', tail: 0.1, tailC: '#f4f0e8' },
    fact: 'Hides up to 98,000 pine seeds every autumn and remembers where most of them are. The ones it forgets grow into forests.' },
  { id: 'magpie', name: 'Black-billed magpie', sci: 'Pica hudsonia', cls: 'Bird', r: { basin: 1, home: 0.8 }, b: 'hopper', hab: 'any', t: 'day', g: [1, 3], sense: 12, run: 7, meat: 0, prot: 1, v: 'magpie',
    m: { p: 'bird', L: 0.25, W: 0.1, span: 0.6, legH: 0.05, c: '#16161a', c2: '#f4f0e8', c3: '#2a3a6a', hc: '#16161a', beak: [0.03, 0.015], beakC: '#101014', tail: 0.3 },
    fact: 'Flashy, clever and loud. One of the few birds that seems to recognise itself in a mirror.' },
  { id: 'bluebird', name: 'Mountain bluebird', sci: 'Sialia currucoides', cls: 'Bird', r: { basin: 0.6, wasatch: 0.6, home: 0.4 }, b: 'hopper', hab: 'flat', t: 'day', g: [1, 3], sense: 9, run: 7, meat: 0, prot: 1, v: 'warble',
    m: { p: 'bird', L: 0.17, W: 0.07, span: 0.32, legH: 0.03, c: '#5aa8e0', c2: '#a8d0f0', c3: '#4a98d0', hc: '#5aa8e0', beak: [0.012, 0.008], beakC: '#1c1a18', tail: 0.06 },
    fact: 'Hovers over open sage and meadows before dropping on insects. Sky-blue all over: the colour is in the feather structure, not a pigment.' },
  { id: 'meadowlark', name: 'Western meadowlark', sci: 'Sturnella neglecta', cls: 'Bird', r: { basin: 0.9, home: 0.3, salt: 0.2 }, b: 'hopper', hab: 'flat', t: 'day', g: [1, 2], sense: 9, run: 6, meat: 0, prot: 1, v: 'lark',
    m: { p: 'bird', L: 0.22, W: 0.09, span: 0.38, legH: 0.04, c: '#8a7458', c2: '#f0c830', c3: '#7a6448', hc: '#8a7458', beak: [0.03, 0.01], beakC: '#8a8278', tail: 0.06, necklace: '#1c1a18' },
    fact: 'Sings its bubbling, flute-like song from fence posts and sage tops across the basin.' },
  { id: 'swallowtail', name: 'Two-tailed swallowtail', sci: 'Papilio multicaudata', cls: 'Insect', r: { home: 1, wasatch: 0.5, basin: 0.4, redcanyon: 0.3 }, b: 'flutter', hab: 'any', t: 'day', g: [1, 2], sense: 2, run: 3, meat: 0,
    m: { p: 'bird', L: 0.04, W: 0.01, span: 0.12, legH: 0, c: '#1c1a18', c2: '#1c1a18', c3: '#f0d030', beak: [0.005, 0.005], tail: 0, bug: 1 },
    fact: 'Utah’s state insect. Big, yellow-and-black, and drawn to wet mud, where males gather to sip minerals.' },
  // ---- reptiles and others
  { id: 'gbrattler', name: 'Great Basin rattlesnake', sci: 'Crotalus lutosus', cls: 'Reptile', r: { basin: 1, salt: 0.35, home: 0.2, wasatch: 0.1 }, b: 'snake', hab: 'any', t: 'warm', g: [1, 1], sense: 4, run: 1, meat: 0, danger: 'strike', rattle: 1,
    m: { p: 'snake', L: 1.0, R: 0.05, c: '#a89878', c2: '#5a4a38', c3: '#d8ccb0' },
    fact: 'Rattles to warn you long before it would ever strike. Step back slowly and give it room: it wants nothing to do with you.' },
  { id: 'fadedrattler', name: 'Midget faded rattlesnake', sci: 'Crotalus concolor', cls: 'Reptile', r: { redcanyon: 0.8 }, b: 'snake', hab: 'any', t: 'warm', g: [1, 1], sense: 3.5, run: 1, meat: 0, danger: 'strike', rattle: 1,
    m: { p: 'snake', L: 0.6, R: 0.035, c: '#d8b898', c2: '#c8a888', c3: '#e8d8c0' },
    fact: 'A small pale rattlesnake that blends with sandstone. Its venom is unusually strong for its size.' },
  { id: 'mojaverattler', name: 'Mojave rattlesnake', sci: 'Crotalus scutulatus', cls: 'Reptile', r: { silver: 0.8 }, b: 'snake', hab: 'any', t: 'warm', g: [1, 1], sense: 4, run: 1, meat: 0, danger: 'strike', rattle: 1,
    m: { p: 'snake', L: 0.9, R: 0.045, c: '#9aa278', c2: '#5a5e3a', c3: '#e6dccb', bands: 1 },
    fact: 'Reaches into Utah only in the far south-western corner. Greenish, with a black-and-white banded tail above the rattle.' },
  { id: 'gophersnake', name: 'Gopher snake', sci: 'Pituophis catenifer', cls: 'Reptile', r: { basin: 0.6, redcanyon: 0.5, silver: 0.4, home: 0.3 }, b: 'snake', hab: 'any', t: 'warm', g: [1, 1], sense: 3, run: 1.2, meat: 0, v: 'hiss',
    m: { p: 'snake', L: 1.3, R: 0.045, c: '#d8c08a', c2: '#6a4a2a', c3: '#f0e8d0' },
    fact: 'Harmless, but a great bluffer: it flattens its head, hisses loudly and buzzes its tail in dry leaves to pass as a rattler.' },
  { id: 'collared', name: 'Great Basin collared lizard', sci: 'Crotaphytus bicinctores', cls: 'Reptile', r: { redcanyon: 1.2, silver: 0.7 }, b: 'lizard', hab: 'rocky', t: 'warm', g: [1, 1], sense: 6, run: 7, meat: 0, biped: 1,
    m: { p: 'lizard', L: 0.3, W: 0.06, c: '#3a8a8a', c2: '#e8d070', collar: '#1c1a18', head: '#e8c860' },
    fact: 'Sprints away on its hind legs like a tiny dinosaur, with its tail held up for balance.' },
  { id: 'hornedlizard', name: 'Greater short-horned lizard', sci: 'Phrynosoma hernandesi', cls: 'Reptile', r: { basin: 0.8, salt: 0.5 }, b: 'lizard', hab: 'flat', t: 'warm', g: [1, 1], sense: 2, run: 2, meat: 0, freeze: 1,
    m: { p: 'lizard', L: 0.12, W: 0.08, c: '#a8987a', c2: '#d8ccb0', horns: 1, flat: 1 },
    fact: 'Flat, spiky and perfectly camouflaged. Some horned lizards can squirt blood from their eyes to put off coyotes.' },
  { id: 'whiptail', name: 'Tiger whiptail', sci: 'Aspidoscelis tigris', cls: 'Reptile', r: { silver: 1, redcanyon: 0.6, salt: 0.3 }, b: 'lizard', hab: 'any', t: 'warm', g: [1, 1], sense: 5, run: 7, meat: 0,
    m: { p: 'lizard', L: 0.28, W: 0.04, c: '#8a7a5a', c2: '#3a3020', stripes: '#e8d8b0', tailK: 2 },
    fact: 'Never stops moving: it forages in quick, jerky dashes, poking its snout under every leaf.' },
  { id: 'sideblotched', name: 'Side-blotched lizard', sci: 'Uta stansburiana', cls: 'Reptile', r: { redcanyon: 1, silver: 1, basin: 0.4, salt: 0.3 }, b: 'lizard', hab: 'any', t: 'warm', g: [1, 2], sense: 4, run: 5, meat: 0, pushup: 1,
    m: { p: 'lizard', L: 0.12, W: 0.025, c: '#8a7a62', c2: '#2a3a5a', blotch: '#1c1a18' },
    fact: 'The small lizard doing push-ups on every rock. Males come in three throat colours, each with its own mating trick.' },
  { id: 'chuckwalla', name: 'Common chuckwalla', sci: 'Sauromalus ater', cls: 'Reptile', r: { silver: 0.9 }, b: 'lizard', hab: 'rocky', t: 'warm', g: [1, 1], sense: 6, run: 3, meat: 0, burrow: 1,
    m: { p: 'lizard', L: 0.38, W: 0.11, c: '#3a3028', c2: '#c8582a', tailC: '#e0c8a0', flat: 1 },
    fact: 'When threatened it squeezes into a rock crack and gulps air, puffing up so tight nothing can pull it out.' },
  { id: 'gila', name: 'Gila monster', sci: 'Heloderma suspectum', cls: 'Reptile', r: { silver: 0.3 }, b: 'lizard', hab: 'any', t: 'warm', g: [1, 1], sense: 2, run: 1, meat: 0, prot: 1,
    m: { p: 'lizard', L: 0.45, W: 0.1, c: '#1c1a18', c2: '#e88a5a', beaded: '#e88a5a', tailK: 0.6, fat: 1 },
    fact: 'One of the world’s few venomous lizards, reaching its northern edge here. Strictly protected, and slow: just let it be.' },
  { id: 'tortoise', name: 'Mojave desert tortoise', sci: 'Gopherus agassizii', cls: 'Reptile', r: { silver: 0.55 }, b: 'tortoise', hab: 'flat', t: 'day', g: [1, 1], sense: 3, run: 0.25, meat: 0, prot: 1,
    m: { p: 'tortoise', L: 0.35, c: '#6a5a3a', c2: '#8a7a5a', skin: '#8a8270' },
    fact: 'Threatened. Spends most of its long life in a burrow, and can go a year without drinking. Never pick one up: it may void its precious water store.' },
  { id: 'tarantula', name: 'Desert tarantula', sci: 'Aphonopelma chalcodes', cls: 'Insect', r: { silver: 0.6, redcanyon: 0.4 }, b: 'crawler', hab: 'flat', t: 'dusk', g: [1, 1], sense: 1.5, run: 0.3, meat: 0,
    m: { p: 'spider', L: 0.1, c: '#3a2a1e', c2: '#8a6a4a' },
    fact: 'Wanders roads on autumn evenings looking for a mate. Big and hairy, but gentle, with venom milder than a bee’s.' },
];
export const SP = Object.fromEntries(SPECIES.map(s => [s.id, s]));

// ---------------------------------------------------------------- voices
export const VOICES = {
  howl: A => { for (let i = 0; i < 4; i++) A.tone(rand(900, 1300), 0.08, 'triangle', 0.035, rand(700, 1600), i * 0.12); A.call([[0, 560], [0.25, 1150], [0.8, 1050], [1, 700]], 1.6, 0.05, 'sine', 18, 0.5); if (Math.random() < 0.6) A.call([[0, 650], [0.3, 1250], [1, 800]], 1.2, 0.03, 'sine', 25, 0.9); },
  bark: A => { A.tone(780, 0.13, 'sawtooth', 0.04, 480); A.tone(760, 0.14, 'sawtooth', 0.035, 460, 0.32); },
  wheeze: A => A.noiseHit(0.35, 900, 0.09, 'bandpass', 2),
  grunt: A => { A.call([[0, 95], [1, 70]], 0.7, 0.12, 'sawtooth'); A.noiseHit(0.5, 200, 0.08); },
  whinny: A => { A.call([[0, 900], [0.2, 1350], [0.6, 1100], [1, 600]], 1.1, 0.04, 'sawtooth', 40); A.noiseHit(0.25, 500, 0.08, 'lowpass', 1, 1.2); },
  moan: A => A.call([[0, 320], [0.6, 260], [1, 180]], 1.2, 0.06, 'sawtooth', 6),
  bleat: A => A.call([[0, 620], [1, 520]], 0.5, 0.04, 'sawtooth', 30),
  growl: A => { A.noiseHit(0.9, 180, 0.32, 'lowpass', 0.8); A.call([[0, 95], [0.5, 120], [1, 85]], 1.0, 0.06, 'sawtooth', 8); },
  wolfhowl: A => { A.call([[0, 420], [0.15, 760], [0.7, 720], [1, 480]], 2.6, 0.06, 'sine', 6); if (Math.random() < 0.7) A.call([[0, 500], [0.2, 880], [1, 600]], 2.2, 0.035, 'sine', 8, 1.1); if (Math.random() < 0.5) A.call([[0, 380], [0.3, 640], [1, 420]], 2.4, 0.03, 'sine', 5, 1.8); },
  bark: A => { for (let i = 0; i < 2; i++) { A.noiseHit(0.07, 900, 0.12, 'bandpass', 2, i * 0.22); A.call([[0, 420], [0.3, 640], [1, 380]], 0.12, 0.05, 'sawtooth', 0, i * 0.22); } },
  bay: A => { A.call([[0, 300], [0.2, 520], [0.8, 480], [1, 300]], 1.1, 0.06, 'sawtooth', 9); },
  whine: A => A.call([[0, 900], [0.5, 1300], [1, 1000]], 0.5, 0.025, 'sine', 12),
  twig: A => { A.noiseHit(0.03, 3200, 0.16, 'highpass', 1); A.noiseHit(0.02, 2400, 0.1, 'bandpass', 3, 0.04); },
  huff: A => { A.noiseHit(0.25, 400, 0.18); A.noiseHit(0.25, 400, 0.16, 'lowpass', 0.7, 0.35); A.tone(1800, 0.03, 'square', 0.04, 0, 0.7); A.tone(1800, 0.03, 'square', 0.04, 0, 0.82); },
  scream: A => A.call([[0, 1300], [0.3, 1700], [1, 700]], 1.4, 0.05, 'sawtooth', 50),
  hiss: A => A.noiseHit(0.9, 3500, 0.08, 'highpass'),
  yip: A => { for (let i = 0; i < 3; i++) A.call([[0, 1800], [1, 1300]], 0.07, 0.035, 'triangle', 0, i * 0.14); },
  whistle: A => A.call([[0, 2900], [1, 2700]], 0.45, 0.05),
  eep: A => A.call([[0, 3300], [1, 2600]], 0.14, 0.035, 'triangle'),
  chip: A => { A.tone(3600, 0.04, 'sine', 0.03, 3000); A.tone(3600, 0.04, 'sine', 0.03, 3000, 0.5); },
  chatter: A => { for (let i = 0; i < 14; i++) A.noiseHit(0.03, 3200, 0.04, 'bandpass', 3, i * 0.045); },
  chitter: A => { for (let i = 0; i < 6; i++) A.tone(rand(1800, 2400), 0.05, 'triangle', 0.025, 1500, i * 0.07); },
  slap: A => { A.noiseHit(0.35, 900, 0.35); A.noiseHit(0.8, 300, 0.12, 'lowpass', 0.7, 0.05); },
  pop: A => { A.noiseHit(0.08, 250, 0.12); A.noiseHit(0.08, 280, 0.12, 'lowpass', 1, 0.2); A.call([[0, 900], [1, 1300]], 0.2, 0.02, 'sine', 0, 0.3); },
  hoot: A => { for (let i = 0; i < 5; i++) A.call([[0, 140], [1, 120]], 0.3, 0.08, 'sine', 0, i * 0.55); },
  gobble: A => { for (let i = 0; i < 12; i++) A.tone(rand(500, 900), 0.06, 'sawtooth', 0.03, rand(400, 800), i * 0.05); },
  chukar: A => { for (let i = 0; i < 4; i++) A.tone(1100, 0.08, 'square', 0.025, 800, i * 0.22); A.call([[0, 900], [0.5, 1400], [1, 900]], 0.4, 0.03, 'square', 0, 0.95); },
  quail: A => { A.tone(1500, 0.08, 'triangle', 0.03, 1300); A.call([[0, 1700], [1, 2300]], 0.18, 0.035, 'triangle', 0, 0.14); A.tone(1500, 0.08, 'triangle', 0.03, 1300, 0.4); A.tone(1500, 0.08, 'triangle', 0.03, 1300, 0.55); },
  coo: A => { for (let i = 0; i < 5; i++) A.call([[0, 520 - i * 30], [1, 460 - i * 30]], 0.25, 0.035, 'sine', 0, i * 0.35); },
  cooo: A => { A.call([[0, 620], [1, 600]], 0.15, 0.03); A.call([[0, 700], [0.4, 760], [1, 560]], 0.55, 0.035, 'sine', 0, 0.25); },
  hoot2: A => { A.call([[0, 310], [1, 290]], 0.35, 0.07); A.call([[0, 300], [1, 320]], 0.2, 0.05, 'sine', 0, 0.55); A.call([[0, 330], [1, 300]], 0.45, 0.07, 'sine', 0, 0.8); A.call([[0, 300], [1, 280]], 0.35, 0.06, 'sine', 0, 1.4); A.call([[0, 300], [1, 280]], 0.35, 0.06, 'sine', 0, 1.9); },
  eagle: A => { for (let i = 0; i < 6; i++) A.tone(rand(2100, 2600), 0.07, 'triangle', 0.02, 1800, i * 0.09); },
  hawk: A => { A.noiseHit(1.1, 2800, 0.05, 'bandpass', 3); A.call([[0, 3200], [0.2, 3000], [1, 1700]], 1.1, 0.03, 'sawtooth', 20); },
  croak: A => { A.call([[0, 430], [1, 360]], 0.3, 0.045, 'square', 12); if (Math.random() < 0.5) A.call([[0, 420], [1, 350]], 0.3, 0.04, 'square', 12, 0.45); },
  kak: A => { for (let i = 0; i < 7; i++) A.tone(1600, 0.07, 'sawtooth', 0.025, 1300, i * 0.13); },
  osprey: A => { for (let i = 0; i < 6; i++) A.call([[0, 2400], [1, 2800]], 0.12, 0.025, 'sine', 0, i * 0.16); },
  gull: A => { for (let i = 0; i < 3; i++) A.call([[0, 1250], [0.3, 1450], [1, 950]], 0.3, 0.03, 'sawtooth', 0, i * 0.35); },
  quack: A => { for (let i = 0; i < 5; i++) A.call([[0, 520 - i * 25], [1, 360]], 0.17, 0.05 - i * 0.006, 'sawtooth', 0, i * 0.24); },
  honk: A => { for (let i = 0; i < 2; i++) A.call([[0, 440], [0.2, 480], [1, 380]], 0.28, 0.06, 'sawtooth', 0, i * 0.4); },
  jay: A => { for (let i = 0; i < 4; i++) A.noiseHit(0.14, 1800, 0.06, 'bandpass', 4, i * 0.17); },
  kraa: A => { A.noiseHit(0.5, 1300, 0.07, 'bandpass', 3); A.call([[0, 900], [1, 800]], 0.5, 0.02, 'sawtooth'); },
  magpie: A => { for (let i = 0; i < 6; i++) A.noiseHit(0.07, 2200, 0.05, 'bandpass', 5, i * 0.09); },
  warble: A => { for (let i = 0; i < 4; i++) A.call([[0, rand(2400, 3000)], [1, rand(2200, 3200)]], 0.12, 0.02, 'sine', 0, i * 0.14); },
  lark: A => { A.call([[0, 2400], [0.3, 2100], [0.55, 2900], [1, 1800]], 0.9, 0.03, 'sine', 40); A.call([[0, 3000], [1, 2600]], 0.25, 0.02, 'sine', 0, 1); },
  rattle: A => { for (let i = 0; i < 10; i++) A.noiseHit(0.025, 6500, 0.05, 'highpass', 1, i * 0.035); },
};

// ---------------------------------------------------------------- models
// Every model faces +z, stands on y = 0, metres. Bones are all children of the root, each placed at its pivot.
const BN = ['root', 'head', 'fl', 'fr', 'bl', 'br', 'tail', 'wl', 'wr', 's0', 's1', 's2', 's3', 's4', 's5', 's6', 's7'];
const BI = n => Math.max(0, BN.indexOf(n));
const C = new THREE.Color();
const shade = (h, k) => '#' + C.set(h).multiplyScalar(k).getHexString();
const blend = (a, b, t) => '#' + C.set(a).lerp(new THREE.Color(b), t).getHexString();

function quad(o, col) {
  const M = new Mesher(BI), piv = {}, c = col, c2 = o.c2 || shade(c, 0.9), lc = o.legC || shade(c, 0.85);
  const { L, H, W } = o, legL = H * (o.legK ?? 0.55), bh = H - legL, yc = legL + bh / 2, lt = o.lt ?? Math.max(0.025, W * 0.3);
  const B = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'root' }, oo));
  // a barrel with a deeper chest up front and rounded haunches behind
  B([0, yc, 0], [W * 0.94, bh * 0.92, L * 0.9], { c, r: Math.min(W, bh) * 0.4 });
  B([0, yc + bh * 0.03, L * 0.27], [W * 1.04, bh * 1.1, L * 0.4], { c, r: Math.min(W, bh) * 0.42 });
  B([0, yc + bh * 0.02, -L * 0.29], [W, bh * 1.02, L * 0.38], { c, r: Math.min(W, bh) * 0.42 });
  B([0, legL + bh * 0.14, 0], [W * 0.84, bh * 0.3, L * 0.7], { c: c2, r: bh * 0.12 });
  if (o.hump) B([0, H + o.hump * 0.25, L * 0.25], [W * 0.92, o.hump * 1.4, L * 0.42], { c: o.mane || c, r: o.hump * 0.5 });
  if (o.mane && o.p === 'quad' && !o.hump) B([0, H + 0.02, L * 0.25], [W * 0.18, 0.06, L * 0.4], { c: o.mane });
  if (o.mane && o.hump) B([0, legL + bh * 0.5, L * 0.32], [W * 1.12, bh * 1.05, L * 0.42], { c: o.mane, r: bh * 0.3 });
  if (o.rump) B([0, yc + bh * 0.05, -L / 2 + 0.004], [W * 0.75, bh * 0.62, 0.02], { c: o.rump, r: 0.01 });
  if (o.stripe) B([0, H + 0.002, 0], [W * 0.28, 0.02, L * 0.95], { c: o.stripe, r: 0.008 });
  if (o.spots) for (let i = 0; i < 10; i++) B([(i % 2 ? 1 : -1) * (W / 2 + 0.002), yc + rand(-bh * 0.3, bh * 0.3), rand(-L * 0.4, L * 0.4)], [0.006, 0.03, 0.03], { c: o.spots, r: 0.003 });
  if (o.mottle) for (let i = 0; i < 6; i++) B([rand(-W * 0.3, W * 0.3), H + 0.002, rand(-L * 0.4, L * 0.4)], [0.03, 0.01, 0.03], { c: o.mottle, r: 0.003 });
  if (o.quills) for (let i = 0; i < 18; i++) { const z = rand(-L * 0.45, L * 0.4), x = rand(-W * 0.45, W * 0.45); B([x, H + 0.03, z], [0.012, 0.09, 0.012], { c: o.quills, rot: [-0.7 + rand(-0.2, 0.2), 0, x * 2], r: 0.004 }); }
  // legs: pivot at the hip, the block runs down to the ground
  const hipY = legL + bh * 0.35;
  for (const [n, sx, sz] of [['fl', 1, 1], ['fr', -1, 1], ['bl', 1, -1], ['br', -1, -1]]) {
    const px = sx * (W / 2 - lt * 0.75), pz = sz * (L / 2 - Math.max(lt * 0.9, L * 0.15)) + (o.hind && sz < 0 ? 0.02 : 0);
    piv[n] = [px, hipY, pz];
    const thick = o.hind && sz < 0 ? lt * 1.5 : lt, knee = hipY * 0.48;
    // a muscled upper leg tapering into a slim lower leg
    M.box([px, (hipY + knee) / 2, pz - sz * thick * 0.1], [thick * 1.45, hipY - knee + thick * 0.4, thick * (sz < 0 ? 1.9 : 1.6)], { c: sz < 0 && o.legC ? c : (o.legC && H < 0.6 ? lc : c), bone: n, r: thick * 0.45 });
    M.box([px, knee / 2, pz], [thick * 0.85, knee + thick * 0.2, thick * 0.95], { c: lc, bone: n, r: thick * 0.3 });
    if (o.bigFeet && sz < 0) M.box([px, 0.012, pz + 0.04], [thick * 1.1, 0.024, 0.12], { c: lc, bone: n, r: 0.008 });
    else if (H > 0.6) M.box([px, 0.03, pz + 0.01], [thick * 1.05, 0.06, thick * 1.2], { c: o.foot || shade(lc, 0.45), bone: n, r: 0.01 });
  }
  // neck and head
  const [nl, na] = o.neck || [H * 0.08, 0.6];
  const nb = [0, H - bh * 0.2, L / 2 - Math.min(W, L) * 0.12]; piv.head = nb;
  const ne = [0, nb[1] + Math.sin(na) * nl, nb[2] + Math.cos(na) * nl];
  const hd = (o.head || [W * 0.5, bh * 0.5, W * 0.6]).map(v => v * 1.15), [hw, hh, hdp] = hd;
  if (nl > 0.03) M.seg(nb, ne, Math.min(W * 0.6, hw * 1.05), Math.min(bh * 0.7, hh * 1.2), { c: o.mane && !o.hump ? c : c, bone: 'head' });
  if (o.mane && !o.hump && nl > 0.03) M.seg([0, nb[1] + 0.05, nb[2] - 0.05], [0, ne[1] + hh * 0.35, ne[2] - 0.04], 0.05, 0.08, { c: o.mane, bone: 'head', off: [0, 0.03, -0.05] });
  if (o.neckBand) M.seg(nb, ne, hw * 1.08, hh * 0.9, { c: o.neckBand, bone: 'head', t0: 0.45, t1: 0.65 });
  const hc = [0, ne[1] + hh * 0.05, ne[2] + hdp * 0.25];
  const Hd = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'head' }, oo));
  Hd(hc, [hw, hh, hdp], { c: o.face || c, r: Math.min(hw, hh) * 0.3 });
  const sn = o.snout || [hw * 0.62, hh * 0.6, hdp * 0.5];
  const snz = hc[2] + hdp / 2 + sn[2] / 2 - sn[2] * 0.15;
  Hd([0, hc[1] - hh * 0.18, snz], sn, { c: o.muzzle || o.face || c, r: Math.min(sn[0], sn[1]) * 0.3 });
  Hd([0, hc[1] - hh * 0.18 + sn[1] * 0.25, snz + sn[2] / 2], [sn[0] * 0.5, sn[1] * 0.35, 0.012], { c: '#1c1a18', r: 0.004 });
  if (o.mask) Hd([0, hc[1] + hh * 0.08, hc[2] + hdp / 2 + 0.003], [hw * 1.02, hh * 0.28, 0.01], { c: o.mask, r: 0.004 });
  if (o.stripe) Hd([0, hc[1] + hh * 0.3, hc[2] + hdp * 0.2], [hw * 0.22, hh * 0.5, hdp * 0.9], { c: o.stripe, r: 0.006 });
  const ey = hc[1] + hh * 0.12, ez = hc[2] + hdp * 0.3, es = Math.max(0.01, hh * 0.13);
  for (const s of [1, -1]) {
    if (o.eyeRing) Hd([s * hw / 2, ey, ez], [0.004, es * 1.8, es * 1.8], { c: o.eyeRing, r: 0.002 });
    Hd([s * (hw / 2 + 0.002), ey, ez], [0.006, es, es], { c: '#0e0b09', r: 0.002 });
  }
  // ears
  const ear = o.ear || 'pt', eY = hc[1] + hh / 2, eZ = hc[2] - hdp * 0.2;
  for (const s of [1, -1]) {
    const ex = s * hw * 0.36;
    if (ear === 'pt') Hd([ex, eY + hh * 0.22, eZ], [hw * 0.24, hh * 0.45, 0.02], { c, rot: [0, 0, -s * 0.25], r: 0.008 });
    else if (ear === 'big') Hd([ex * 1.2, eY + hh * 0.5, eZ], [hw * 0.42, hh * 0.95, 0.015], { c, rot: [0, 0, -s * 0.3], r: 0.008 });
    else if (ear === 'tuft') { Hd([ex, eY + hh * 0.2, eZ], [hw * 0.24, hh * 0.38, 0.02], { c, rot: [0, 0, -s * 0.2], r: 0.008 }); Hd([ex * 1.05, eY + hh * 0.48, eZ], [0.008, hh * 0.22, 0.008], { c: '#1c1a18', r: 0.003 }); }
    else if (ear === 'flop') Hd([ex * 1.25, eY - hh * 0.12, eZ - 0.01], [0.022, hh * 0.75, hw * 0.4], { c: shade(c, 0.75), rot: [0, 0, s * 0.2], r: 0.012 });
    else if (ear === 'rd') Hd([ex * 1.15, eY + hh * 0.08, eZ], [hw * 0.24, hh * 0.24, 0.025], { c: shade(c, 0.8), r: 0.01 });
    else if (ear === 'long') { Hd([ex * 0.6, eY + hh * 0.75, eZ - 0.02], [hw * 0.26, hh * 1.5, 0.018], { c, rot: [-0.25, 0, -s * 0.12], r: 0.01 }); if (o.earTip) Hd([ex * 0.6 - s * 0.012, eY + hh * 1.45, eZ - 0.06], [hw * 0.24, hh * 0.25, 0.02], { c: o.earTip, rot: [-0.25, 0, -s * 0.12], r: 0.008 }); }
  }
  // horns and antlers
  const hn = o.horn, hy = hc[1] + hh / 2, hz = hc[2] - hdp * 0.05;
  if (hn) {
    const hcN = hn === 'dagger' ? '#1c1a18' : hn === 'prong' ? '#1c1a18' : hn === 'bison' ? '#2a2420' : '#d8c8a8';
    for (const s of [1, -1]) {
      if (hn === 'prong') { Hd([s * hw * 0.25, hy + 0.09, hz], [0.025, 0.18, 0.03], { c: hcN, r: 0.008 }); Hd([s * hw * 0.25, hy + 0.08, hz + 0.03], [0.015, 0.05, 0.03], { c: hcN, r: 0.005 }); Hd([s * hw * 0.25, hy + 0.17, hz - 0.03], [0.02, 0.05, 0.04], { c: hcN, rot: [0.6, 0, 0], r: 0.006 }); }
      else if (hn === 'dagger') Hd([s * hw * 0.22, hy + 0.1, hz - 0.04], [0.02, 0.2, 0.025], { c: hcN, rot: [-0.45, 0, 0], r: 0.008 });
      else if (hn === 'bison') { Hd([s * (hw / 2 + 0.06), hy - 0.04, hz], [0.14, 0.05, 0.05], { c: hcN, r: 0.02 }); Hd([s * (hw / 2 + 0.12), hy + 0.04, hz], [0.04, 0.12, 0.04], { c: hcN, rot: [0, 0, s * 0.2], r: 0.015 }); }
      else if (hn === 'palm') {
        Hd([s * (hw / 2 + 0.12), hy + 0.04, hz], [0.25, 0.05, 0.06], { c: hcN, r: 0.02 });
        Hd([s * (hw / 2 + 0.38), hy + 0.12, hz - 0.02], [0.4, 0.05, 0.3], { c: hcN, rot: [0, 0, s * 0.35], r: 0.02 });
        for (let k = 0; k < 4; k++) Hd([s * (hw / 2 + 0.45 + k * 0.07), hy + 0.22 + k * 0.03, hz - 0.12 + k * 0.08], [0.03, 0.12, 0.03], { c: hcN, rot: [0, 0, s * 0.35], r: 0.01 });
      }
    }
  }
  if (o.beard) Hd([0, hc[1] - hh * 0.65, hc[2] + hdp * 0.1], [hw * 0.4, hh * 0.6, hdp * 0.35], { c: o.beard, r: 0.02 });
  if (o.bell) Hd([0, nb[1] - bh * 0.15, nb[2] + 0.18], [0.07, 0.22, 0.09], { c: o.bell, r: 0.02 });
  // tail
  const tl = o.tail || 'short', tp = [0, H - bh * 0.22, -L / 2]; piv.tail = tp;
  const tc = o.tailC || c, T = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'tail' }, oo));
  if (tl === 'short') T([0, tp[1] - 0.03, tp[2] - 0.03], [W * 0.22, bh * 0.35, 0.06], { c: tc, rot: [0.4, 0, 0], r: 0.01 });
  else if (tl === 'stub') T([0, tp[1] - 0.01, tp[2] - 0.02], [W * 0.18, W * 0.18, 0.05], { c: tc, r: 0.012 });
  else if (tl === 'puff') T([0, tp[1] - bh * 0.15, tp[2] - 0.02], [W * 0.38, W * 0.38, 0.05], { c: tc, r: 0.02 });
  else if (tl === 'thin') { T([0, tp[1] - bh * 0.4, tp[2] - 0.03], [0.05, bh * 0.8, 0.05], { c: tc, r: 0.015 }); T([0, tp[1] - bh * 0.85, tp[2] - 0.03], [0.08, 0.12, 0.08], { c: shade(tc, 0.6), r: 0.02 }); }
  else if (tl === 'long') T([0, tp[1] - H * 0.28, tp[2] - 0.1], [0.12, H * 0.55, 0.12], { c: tc, rot: [0.25, 0, 0], r: 0.04 });
  else if (tl === 'bushy') { T([0, tp[1] - L * 0.15, tp[2] - L * 0.2], [W * 0.42, W * 0.42, L * 0.48], { c: tc, rot: [0.6, 0, 0], r: W * 0.15 }); if (o.tailTip) T([0, tp[1] - L * 0.32, tp[2] - L * 0.4], [W * 0.36, W * 0.36, L * 0.1], { c: o.tailTip, rot: [0.6, 0, 0], r: W * 0.12 }); }
  else if (tl === 'otter') T([0, tp[1] - L * 0.12, tp[2] - L * 0.2], [W * 0.26, W * 0.26, L * 0.42], { c: tc, rot: [0.75, 0, 0], r: W * 0.12 });
  else if (tl === 'dock') T([0, tp[1] + 0.01, tp[2] - L * 0.06], [W * 0.2, W * 0.2, L * 0.14], { c: tc, rot: [-0.3, 0, 0], r: W * 0.08 });
  else if (tl === 'curl') { T([0, tp[1] + L * 0.1, tp[2] - L * 0.04], [W * 0.34, W * 0.34, L * 0.24], { c: tc, rot: [-1.2, 0, 0], r: W * 0.14 }); T([0, tp[1] + L * 0.2, tp[2] + L * 0.04], [W * 0.3, W * 0.3, L * 0.14], { c: o.c2 || tc, rot: [-2.4, 0, 0], r: W * 0.12 }); }
  else if (tl === 'cat') { T([0, tp[1] - 0.12, tp[2] - L * 0.3], [0.06, 0.06, L * 0.6], { c: tc, rot: [0.5, 0, 0], r: 0.02 }); T([0, tp[1] - 0.25, tp[2] - L * 0.55], [0.065, 0.065, 0.1], { c: o.tailTip || shade(tc, 0.4), rot: [0.5, 0, 0], r: 0.02 }); }
  else if (tl === 'ringed') for (let k = 0; k < 7; k++) T([0, tp[1] - k * L * 0.03, tp[2] - L * 0.06 - k * L * 0.1], [W * 0.4, W * 0.4, L * 0.1], { c: k % 2 ? '#1c1a18' : (o.c2 || '#e6dccb'), rot: [0.3, 0, 0], r: W * 0.12 });
  else if (tl === 'paddle') T([0, 0.06, tp[2] - L * 0.25], [W * 0.6, 0.04, L * 0.45], { c: tc, r: 0.015 });
  else if (tl === 'flag') T([0, tp[1] + L * 0.2, tp[2] - 0.02], [W * 0.5, L * 0.5, 0.02], { c: '#f4f0e8', rot: [-0.3, 0, 0], r: 0.01 });
  return { geo: M.geometry(), piv, hitY: yc, hitR: Math.max(W, bh, L * 0.5) * 0.55, headUp: ne[1] + hh, eye: [hw / 2 + 0.004, ey, ez + es * 0.2], es };
}

function lizard(o, col) {
  const M = new Mesher(BI), piv = {}, c = col, { L, W } = o, hgt = W * (o.flat ? 0.45 : 0.7), y = hgt / 2 + W * 0.25, bl = L * 0.45;
  const B = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'root' }, oo));
  B([0, y, 0], [W * (o.fat ? 1.2 : 1), hgt, bl], { c, r: hgt * 0.4 });
  B([0, y - hgt * 0.35, 0], [W * 0.9, hgt * 0.3, bl * 0.9], { c: o.c2 || shade(c, 1.2), r: hgt * 0.1 });
  if (o.collar) for (const k of [0.32, 0.4]) B([0, y + 0.002, bl * k], [W * 1.05, hgt * 1.05, 0.012], { c: o.collar, r: 0.004 });
  if (o.stripes) for (const s of [-1, 0, 1]) B([s * W * 0.25, y + hgt / 2, 0], [0.006, 0.004, bl * 0.95], { c: o.stripes, r: 0.002 });
  if (o.beaded) for (let i = 0; i < 12; i++) B([rand(-W * 0.4, W * 0.4), y + hgt / 2, rand(-bl * 0.45, bl * 0.45)], [W * 0.22, 0.006, W * 0.22], { c: o.beaded, r: 0.004 });
  if (o.blotch) for (const s of [1, -1]) B([s * W / 2, y, bl * 0.3], [0.004, hgt * 0.4, W * 0.4], { c: o.blotch, r: 0.002 });
  if (o.horns) for (let i = 0; i < 10; i++) B([rand(-W * 0.45, W * 0.45), y + hgt / 2 + 0.004, rand(-bl * 0.45, bl * 0.4)], [0.006, 0.01, 0.006], { c: shade(c, 0.8), r: 0.002 });
  piv.head = [0, y, bl / 2];
  const hl = L * 0.15, hw = W * 0.85;
  M.box([0, y + 0.002, bl / 2 + hl / 2], [hw, hgt * 0.9, hl], { c: o.head || c, bone: 'head', r: hgt * 0.3 });
  for (const s of [1, -1]) M.box([s * hw / 2, y + hgt * 0.2, bl / 2 + hl * 0.55], [0.004, 0.008, 0.008], { c: '#0e0b09', bone: 'head', r: 0.002 });
  if (o.horns) for (const s of [1, -1]) M.box([s * hw * 0.4, y + hgt * 0.4, bl / 2 + hl * 0.2], [0.006, 0.006, 0.018], { c: shade(c, 0.75), bone: 'head', rot: [0.6, 0, s * 0.4], r: 0.002 });
  piv.tail = [0, y, -bl / 2];
  const tl = L * 0.4 * (o.tailK || 1);
  M.box([0, y - hgt * 0.15, -bl / 2 - tl / 2], [W * 0.45, hgt * 0.5, tl], { c: o.tailC || c, bone: 'tail', r: W * 0.15 });
  // sprawled legs: out sideways, down to the ground
  const lt = Math.max(0.008, W * 0.28);
  for (const [n, sx, sz] of [['fl', 1, 1], ['fr', -1, 1], ['bl', 1, -1], ['br', -1, -1]]) {
    const p = [sx * W * 0.45, y - hgt * 0.1, sz * bl * 0.36]; piv[n] = p;
    M.seg(p, [sx * (W * 0.45 + W * 0.7), 0.004, p[2] + sz * 0.01], lt, lt, { c: shade(c, 0.9), bone: n });
  }
  return { geo: M.geometry(), piv, hitY: y, hitR: Math.max(L * 0.35, 0.06), headUp: y + hgt };
}

function tortoise(o, col) {
  const M = new Mesher(BI), piv = {}, { L } = o, c = col, y = L * 0.24;
  M.box([0, y, 0], [L * 0.8, L * 0.38, L], { c, bone: 'root', r: L * 0.18, seg: 2 });
  M.box([0, y + L * 0.18, 0], [L * 0.55, L * 0.12, L * 0.7], { c: o.c2, bone: 'root', r: L * 0.06 });
  for (let i = 0; i < 6; i++) M.box([(i % 2 - 0.5) * L * 0.3, y + L * 0.26, (Math.floor(i / 2) - 1) * L * 0.25], [L * 0.2, 0.01, L * 0.2], { c: shade(c, 0.7), bone: 'root', r: 0.004 });
  piv.head = [0, y - L * 0.02, L * 0.45];
  M.seg([0, y - L * 0.02, L * 0.45], [0, y + L * 0.04, L * 0.66], L * 0.14, L * 0.14, { c: o.skin, bone: 'head' });
  M.box([0, y + L * 0.05, L * 0.68], [L * 0.18, L * 0.15, L * 0.18], { c: o.skin, bone: 'head', r: 0.02 });
  for (const s of [1, -1]) M.box([s * L * 0.09, y + L * 0.08, L * 0.72], [0.004, 0.012, 0.012], { c: '#0e0b09', bone: 'head', r: 0.003 });
  for (const [n, sx, sz] of [['fl', 1, 1], ['fr', -1, 1], ['bl', 1, -1], ['br', -1, -1]]) {
    const p = [sx * L * 0.32, y - L * 0.05, sz * L * 0.32]; piv[n] = p;
    M.box([p[0] + sx * 0.02, p[1] / 2, p[2]], [L * 0.16, p[1] + 0.02, L * 0.16], { c: o.skin, bone: n, r: 0.02 });
  }
  piv.tail = [0, y, -L / 2];
  return { geo: M.geometry(), piv, hitY: y, hitR: L * 0.5, headUp: y + L * 0.2 };
}

function spider(o) {
  const M = new Mesher(BI), piv = {}, L = o.L, y = L * 0.35;
  M.box([0, y, -L * 0.25], [L * 0.6, L * 0.5, L * 0.6], { c: o.c, bone: 'root', r: L * 0.2 });
  M.box([0, y, L * 0.2], [L * 0.5, L * 0.32, L * 0.45], { c: o.c2, bone: 'root', r: L * 0.12 });
  piv.head = [0, y, L * 0.4];
  for (const [n, sx, sz] of [['fl', 1, 1], ['fr', -1, 1], ['bl', 1, -1], ['br', -1, -1]]) {
    const p = [sx * L * 0.2, y, sz * L * 0.12 + L * 0.2]; piv[n] = p;
    for (const k of [0, 1]) { const zz = p[2] + (k ? -L * 0.18 : 0) * 1 + sz * L * 0.08 * k; const a = [p[0], y, zz], kn = [sx * L * 0.65, y + L * 0.3, zz + sz * L * 0.15], ft = [sx * L * 0.95, 0.003, zz + sz * L * 0.25]; M.seg(a, kn, L * 0.07, L * 0.07, { c: o.c2, bone: n }); M.seg(kn, ft, L * 0.06, L * 0.06, { c: o.c, bone: n }); }
  }
  piv.tail = [0, y, -L * 0.5];
  return { geo: M.geometry(), piv, hitY: y, hitR: L * 0.6, headUp: y + L * 0.3 };
}

function snake(o) {
  const M = new Mesher(BI), piv = {}, { L, R } = o, n = 8, sl = L / n, y = R * 0.55;
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + sl * (i + 0.5), taper = i < 2 ? 0.55 + i * 0.2 : 1, b = 's' + i; piv[b] = [0, y, z];
    const band = o.bands && i < 2 ? (i % 2 ? '#f0ece4' : '#1c1a18') : null;
    M.box([0, y, z], [R * 2 * taper, R * 1.3 * taper, sl * 1.08], { c: band || o.c, bone: b, r: R * 0.5 * taper });
    if (!band) M.box([0, y + R * 0.66 * taper, z], [R * 1.3 * taper, 0.004, sl * 0.5], { c: o.c2, bone: b, r: 0.002, rot: [0, 0.78, 0] });
  }
  if (o.rattle !== 0) M.box([0, y + R * 0.2, -L / 2 - R * 0.6], [R * 0.8, R * 0.9, R * 1.4], { c: '#c8b898', bone: 's0', r: R * 0.3 });
  piv.head = [0, y, L / 2];
  M.box([0, y + R * 0.05, L / 2 + R * 1.1], [R * 2.6, R * 1.2, R * 2.6], { c: o.c, bone: 'head', r: R * 0.5 });
  for (const s of [1, -1]) M.box([s * R * 1.3, y + R * 0.3, L / 2 + R * 1.6], [0.004, R * 0.35, R * 0.35], { c: '#0e0b09', bone: 'head', r: 0.002 });
  return { geo: M.geometry(), piv, hitY: y, hitR: Math.max(L * 0.3, 0.08), headUp: y + R };
}

function bird(o, col) {
  const M = new Mesher(BI), piv = {}, { L, W, span } = o, c = col, legH = o.legH, bh = o.bh ?? W * (o.owl ? 1.6 : 1.0), yb = legH + bh / 2 + (o.flat ? 0 : 0);
  const up = o.upright ? -0.9 : o.flat ? 0 : -0.15;
  const B = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'root' }, oo));
  if (o.bug) { B([0, 0.01, 0], [0.012, 0.012, L], { c, r: 0.004 }); }
  else {
    B([0, yb, 0], [W, bh, L * 0.62], { c, rot: [up, 0, 0], r: Math.min(W, bh) * 0.4 });
    B([0, yb - bh * 0.18, L * 0.08], [W * 0.88, bh * 0.66, L * 0.42], { c: o.c2, rot: [up, 0, 0], r: Math.min(W, bh) * 0.3 });
    if (o.necklace) B([0, yb + bh * 0.1, L * 0.3], [W * 0.75, bh * 0.12, 0.012], { c: o.necklace, rot: [up, 0, 0], r: 0.004 });
  }
  // legs
  if (legH > 0.01) for (const [n, sx] of [['fl', 1], ['fr', -1]]) {
    const p = [sx * W * 0.2, legH + 0.01, 0.02]; piv[n] = p;
    M.box([p[0], legH / 2, p[2]], [Math.max(0.008, W * 0.08), legH + 0.01, Math.max(0.008, W * 0.08)], { c: '#8a7a5a', bone: n, r: 0.003 });
    M.box([p[0], 0.004, p[2] + 0.02], [W * 0.18, 0.008, W * 0.3], { c: '#6a5a3a', bone: n, r: 0.002 });
  }
  // head
  const neck = o.neck || 0, hs = o.bug ? 0.008 : Math.max(0.03, (o.owl ? W * 0.75 : W * 0.6)), hy0 = o.upright ? yb + bh * 0.45 : yb + bh * 0.3;
  const hz0 = o.upright ? L * 0.05 : L * 0.3; piv.head = [0, hy0, hz0];
  if (neck) M.seg([0, hy0, hz0], [0, hy0 + neck, hz0 + neck * 0.3], hs * 0.55, hs * 0.55, { c: o.hc || c, bone: 'head' });
  const hc = [0, hy0 + neck + hs * 0.35, hz0 + neck * 0.3 + hs * 0.3];
  const Hd = (cc, s, oo) => M.box(cc, s, Object.assign({ bone: 'head' }, oo));
  if (!o.bug) {
    Hd(hc, [hs * (o.owl ? 1.1 : 0.9), hs, hs], { c: o.hc || c, r: hs * 0.3 });
    if (o.chin) Hd([0, hc[1] - hs * 0.15, hc[2] + hs * 0.1], [hs * 0.95, hs * 0.35, hs * 0.5], { c: o.chin, r: hs * 0.1 });
    if (o.mask) Hd([0, hc[1] + hs * 0.05, hc[2]], [hs * 0.95, hs * 0.18, hs * 0.8], { c: o.mask, r: 0.004 });
    const [bl, bw] = o.beak || [hs * 0.5, hs * 0.3];
    Hd([0, hc[1] - hs * (o.owl ? 0.1 : 0.05), hc[2] + hs / 2 + bl / 2 - 0.004], [bw, bw * 0.8, bl], { c: o.beakC || '#c8a040', r: bw * 0.25 });
    if (o.owl) for (const s of [1, -1]) { Hd([s * hs * 0.24, hc[1] + hs * 0.08, hc[2] + hs / 2], [hs * 0.3, hs * 0.3, 0.006], { c: '#e8c040', r: 0.003 }); Hd([s * hs * 0.24, hc[1] + hs * 0.08, hc[2] + hs / 2 + 0.004], [hs * 0.14, hs * 0.14, 0.006], { c: '#0e0b09', r: 0.002 }); }
    else for (const s of [1, -1]) Hd([s * (hs * 0.45 + 0.002), hc[1] + hs * 0.12, hc[2] + hs * 0.15], [0.004, Math.max(0.006, hs * 0.16), Math.max(0.006, hs * 0.16)], { c: '#0e0b09', r: 0.002 });
    if (o.tufts) for (const s of [1, -1]) Hd([s * hs * 0.35, hc[1] + hs * 0.6, hc[2] - hs * 0.1], [hs * 0.15, hs * 0.35, hs * 0.12], { c: o.hc || c, rot: [0, 0, -s * 0.3], r: 0.006 });
    if (o.crest) Hd([0, hc[1] + hs * 0.55, hc[2] - hs * 0.25], [hs * 0.25, hs * 0.6, hs * 0.5], { c: o.crest, rot: [-0.6, 0, 0], r: 0.006 });
    if (o.plume) Hd([0, hc[1] + hs * 0.75, hc[2] + hs * 0.15], [hs * 0.15, hs * 0.5, hs * 0.3], { c: o.plume, rot: [0.5, 0, 0], r: 0.006 });
    if (o.comb) Hd([0, hc[1] + hs * 0.25, hc[2] + hs * 0.05], [hs * 1.02, hs * 0.18, hs * 0.4], { c: o.comb, r: 0.004 });
    if (o.wattle) Hd([0, hc[1] - hs * 0.45, hc[2] + hs * 0.4], [hs * 0.25, hs * 0.5, hs * 0.2], { c: o.wattle, r: 0.006 });
    if (o.ear) for (const s of [1, -1]) Hd([s * hs * 0.3, hc[1] + hs * 0.6, hc[2]], [hs * 0.3, hs * 0.6, 0.004], { c: o.c3, r: 0.002 });
  }
  // tail
  piv.tail = [0, yb, -L * 0.3];
  if (o.tail) {
    if (o.fan) M.box([0, yb + o.tail * 0.15, -L * 0.33], [o.tail * 1.4, o.tail * 0.9, 0.02], { c: o.fan, bone: 'tail', rot: [-0.25, 0, 0], r: 0.01 });
    else M.box([0, yb - (o.upright ? bh * 0.4 : 0), -L * 0.3 - o.tail / 2], [W * (o.spikeTail ? 0.9 : 0.6), 0.016, o.tail], { c: o.tailC || o.c3 || c, bone: 'tail', rot: [o.upright ? 0.6 : 0.12, 0, 0], r: 0.006 });
  }
  // wings: built spread out sideways; the pose folds them back along the body
  const ch = o.bug ? span * 0.45 : Math.max(0.03, L * (o.owl ? 0.5 : 0.36)), wy = yb + bh * 0.25;
  for (const [n, sx] of [['wl', 1], ['wr', -1]]) {
    const p = [sx * W * 0.45, wy, L * 0.05]; piv[n] = p; const half = span / 2 - W * 0.45;
    M.box([p[0] + sx * half * 0.45, wy, L * 0.02], [half * 0.9, o.bug ? 0.002 : 0.014, ch], { c: o.c3 || c, bone: n, r: 0.005 });
    M.box([p[0] + sx * half * 0.85, wy, L * 0.0 - ch * 0.05], [half * 0.32, o.bug ? 0.002 : 0.012, ch * 0.8], { c: o.tipC || (o.bug ? o.c2 : shade(o.c3 || c, 0.75)), bone: n, r: 0.004 });
    if (o.bug) M.box([p[0] + sx * half * 0.5, wy + 0.001, -ch * 0.45], [half * 0.5, 0.002, ch * 0.5], { c: o.c3, bone: n, r: 0.002 });
  }
  return { geo: M.geometry(), piv, hitY: yb, hitR: Math.max(W, L * 0.4, 0.06), headUp: hc[1] + hs / 2, span };
}

const MODELS = new Map();
function model(sp, variant) {
  const key = sp.id + ':' + variant; let m = MODELS.get(key); if (m) return m;
  const o = sp.m, col = Array.isArray(o.c) ? o.c[variant % o.c.length] : o.c;
  m = o.p === 'bird' ? bird(o, col) : o.p === 'snake' ? snake(o) : o.p === 'lizard' ? lizard(o, col) : o.p === 'tortoise' ? tortoise(o, col) : o.p === 'spider' ? spider(o) : quad(o, col);
  m.geo.computeBoundingSphere(); m.geo.boundingSphere.radius += Math.max(0.5, (o.span || o.L || 1));
  MODELS.set(key, m); return m;
}

// ---------------------------------------------------------------- the ecosystem
const _v = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Sphere();
export class Fauna {
  constructor(E) {
    this.E = E; this.list = []; this.mat = blockyMaterial(); this.spawnT = 0; this.callT = 2; this.seenT = 0; this.sprayT = 0;
    this.groups = 0; this.carcasses = []; this.scavT = 20; this.howlT = 30; this.eyeMats = {}; this.watchedT = 0;
  }
  // --- helpers on the world
  depth(x, z) { return this.E.waterAt(x, z) - this.E.groundAt(x, z); }
  slope(x, z) { const g = this.E.groundAt; return Math.hypot(g(x + 1.5, z) - g(x - 1.5, z), g(x, z + 1.5) - g(x, z - 1.5)) / 3; }
  active(sp, hour) {
    const t = sp.t, night = hour < 5.5 || hour > 20.5, dusk = (hour > 18.5 && hour < 22) || (hour > 4.5 && hour < 7);
    if (t === 'day') return !night; if (t === 'night') return night; if (t === 'dusk') return dusk || (night && Math.random() < 0.4);
    if (t === 'crep') return dusk || night || Math.random() < 0.15; if (t === 'warm') return hour > 8 && hour < 19.5 && !this.E.cold();
    return true;
  }
  habitatOK(sp, x, z) {
    const E = this.E, d = this.depth(x, z), h = sp.hab;
    if (h === 'air') return true;
    if (h === 'water') return d > (sp.m.p === 'bird' ? 0.5 : 1.0);
    if (d > -0.1) return false;
    if (E.saltK(x, z) > 0.35 && !['gull', 'raven', 'horse', 'pronghorn', 'kitfox', 'coyote', 'hornedlizard'].includes(sp.id)) return false;
    if (E.saltK(x, z) > 0.75) return false;
    const sl = this.slope(x, z);
    if (h === 'steep') return sl > 0.55;
    if (h === 'rocky') return sl > 0.22;
    if (h === 'flat') return sl < 0.28;
    if (h === 'snow') return E.surfaceAt(x, z).snow > 0.05 || E.regionAt(x, z).id === 'wasatch';
    if (h === 'shore' || h === 'wet') { for (const [a, b] of [[8, 0], [-8, 0], [0, 8], [0, -8], [14, 14], [-14, -14]]) if (this.depth(x + a, z + b) > 0.2) return true; return h === 'wet' ? Math.random() < 0.35 : false; }
    return sl < 0.9;
  }
  // --- spawning
  spawn(P, quota) {
    const E = this.E, R = E.regionAt(P.x, P.z), hour = E.hour();
    const sw = E.seasonW || (() => 1);
    const pool = SPECIES.filter(s => s.r[R.id] && this.active(s, hour) && sw(s, R.id) > 0);
    if (!pool.length) return;
    // keep the mix balanced: soaring birds, things on the water, and things on the ground each have their own share
    const counts = { air: 0, water: 0, ground: 0 }; for (const a of this.list) if (a.state !== 'dead') counts[cat(a.sp)]++;
    const want = { air: quota.air, water: quota.water, ground: quota.ground };
    const open = pool.filter(s => counts[cat(s)] < want[cat(s)]);
    if (!open.length) return;
    const W = s => s.r[R.id] * (cat(s) === 'water' ? 1.5 : 1) * sw(s, R.id);
    let tot = 0; for (const s of open) tot += W(s);
    let r = Math.random() * tot, sp = open[0]; for (const s of open) { r -= W(s); if (r <= 0) { sp = s; break; } }
    const small = (sp.m.L || 1) < 0.6 && sp.m.p !== 'bird' || sp.b === 'flutter';
    const [d0, d1] = cat(sp) === 'air' ? [40, 160] : cat(sp) === 'water' ? [25, 150] : small ? [22, 65] : [55, 125];
    for (let k = 0; k < (cat(sp) === 'water' ? 18 : 8); k++) {
      const ang = Math.random() * 6.283, d = rand(d0, d1), x = P.x + Math.sin(ang) * d, z = P.z + Math.cos(ang) * d;
      if (E.regionAt(x, z).id !== R.id) continue;
      if (!this.habitatOK(sp, x, z)) continue;
      const n = sp.g[0] + (Math.random() * (sp.g[1] - sp.g[0] + 1) | 0), grp = ++this.groups, variant = Math.random() * 4 | 0;
      for (let i = 0; i < n; i++) {
        const ox = x + rand(-1, 1) * Math.sqrt(n) * (sp.m.L || 0.5) * 2, oz = z + rand(-1, 1) * Math.sqrt(n) * (sp.m.L || 0.5) * 2;
        if (cat(sp) !== 'air' && !this.habitatOK(sp, ox, oz) && i) continue;
        this.add(sp, i ? ox : x, i ? oz : z, grp, sp.id === 'horse' || sp.id === 'bear' ? (variant + i) % 4 : variant);
      }
      return;
    }
  }
  add(sp, x, z, grp, variant = 0) {
    const md = model(sp, variant), bones = BN.map(() => new THREE.Bone());
    bones.forEach((b, i) => { if (i) { const p = md.piv[BN[i]] || [0, 0, 0]; b.position.fromArray(p); bones[0].add(b); } });
    const inv = BN.map((n, i) => new THREE.Matrix4().makeTranslation(...(i ? (md.piv[n] || [0, 0, 0]).map(v => -v) : [0, 0, 0])));
    const mesh = new THREE.SkinnedMesh(md.geo, this.mat); mesh.add(bones[0]); mesh.bind(new THREE.Skeleton(bones, inv), new THREE.Matrix4());
    mesh.castShadow = (sp.m.L || 0) > 0.5 || (sp.m.span || 0) > 1; mesh.rotation.order = 'YXZ';
    const B = Object.fromEntries(BN.map((n, i) => [n, bones[i]]));
    const a = { sp, md, mesh, B, x, z, y: this.E.groundAt(x, z), h: rand(0, 6.283), spd: 0, state: 'idle', t: rand(1, 4), ph: rand(0, 6), grp, alt: 0, vy: 0, id: Math.random() };
    const c = cat(sp);
    if (c === 'air') { const [lo, hi] = sp.alt || [25, 60]; a.alt = rand(lo, hi); a.cx = x; a.cz = z; a.rad = rand(18, 55); a.ang = rand(0, 6.283); a.dir = Math.random() < 0.5 ? 1 : -1; a.state = sp.b === 'transit' ? 'transit' : 'soar'; if (sp.b === 'transit') a.h = rand(0, 6.283); }
    if (sp.b === 'bat' || sp.b === 'flutter') { a.cx = x; a.cz = z; a.alt = sp.b === 'bat' ? rand(3, 9) : rand(0.4, 1.6); a.state = 'flit'; }
    if (sp.b === 'flyer') { a.alt = rand(...(sp.alt || [5, 12])); a.cx = x; a.cz = z; a.rad = rand(15, 35); a.ang = rand(0, 6.283); a.dir = 1; a.state = 'soar'; }
    if (c === 'water') a.state = 'swim';
    mesh.position.set(x, a.y + a.alt, z); this.E.scene.add(mesh); this.list.push(a);
    return a;
  }
  remove(a) { this.E.scene.remove(a.mesh); const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); }
  clear() { for (const a of this.list.slice()) this.remove(a); }
  // --- reactions
  scare(x, z, r) { for (const a of this.list) if (a.state !== 'dead' && !a.sp.dog && Math.hypot(a.x - x, a.z - z) < r) this.startle(a, x, z, true); }
  startle(a, x, z, loud) {
    const sp = a.sp, b = sp.b;
    if (a.state === 'dead' || a.state === 'hidden' || a.state === 'charge') return;
    a.from = [x, z];
    if (b === 'swimmer') { if (sp.fly || sp.m.p === 'bird') { a.state = 'takeoff'; a.t = 6; a.h = Math.atan2(a.x - x, a.z - z) + rand(-0.5, 0.5); this.voice(a); } else { a.state = 'dive'; a.t = rand(15, 30); this.voice(a); this.E.splash(a.x, a.z, 1); } return; }
    if (cat(sp) === 'air') { if (a.state !== 'stoop') { a.rad *= 1.3; a.alt = Math.min(a.alt + 15, 110); } return; }
    if (b === 'fowl' || b === 'hopper' && sp.m.p === 'bird' || b === 'sentinel') { a.state = 'flush'; a.t = rand(2.5, 4); a.h = Math.atan2(a.x - x, a.z - z) + rand(-0.6, 0.6); a.vy = 0; if (b === 'fowl') this.E.whirr(a.x, a.z); else this.voice(a); this.flock(a, 'flush'); return; }
    if (sp.burrow && (b === 'colony' || b === 'hopper' || b === 'lizard')) { if (b === 'colony' && a.state !== 'flee') this.voice(a); a.state = 'burrow'; a.t = rand(1, 2.4); a.h = Math.atan2(a.x - x, a.z - z) + rand(-0.8, 0.8); this.flock(a, 'burrow'); return; }
    if (sp.freeze && a.state !== 'freeze' && a.state !== 'flee' && !loud) { a.state = 'freeze'; a.t = rand(1.2, 3); return; }
    if (b === 'snake' || b === 'tortoise' || b === 'crawler') { a.state = 'coil'; a.t = rand(4, 8); return; }
    a.state = 'flee'; a.t = rand(5, 9) * (b === 'herd' ? 1 : 0.7); a.h = Math.atan2(a.x - x, a.z - z) + rand(-0.5, 0.5); a.zig = sp.b === 'hopper' ? 1 : 0;
    if (sp.v && (b === 'herd' || b === 'hunter') && Math.random() < 0.5) this.voice(a);
    this.flock(a, 'flee');
  }
  flock(a, state) { for (const b of this.list) if (b !== a && b.grp === a.grp && b.state !== 'dead' && b.state !== state) { b.state = state; b.t = a.t + rand(-0.4, 0.6); b.h = a.h + rand(-0.4, 0.4); b.vy = 0; } }
  voice(a) { const v = VOICES[a.sp.v]; if (v) this.E.sound(a.x, a.z, v); }
  // --- a call brings something in: elk handled by the game, these are the rest
  attract(ids, P, q) {
    const R = this.E.regionAt(P.x, P.z), cands = ids.map(i => SP[i]).filter(s => s && s.r[R.id]);
    if (!cands.length) return null;
    const sp = pick(cands);
    for (let k = 0; k < 14; k++) {
      const ang = Math.random() * 6.283, d = rand(70, 110), x = P.x + Math.sin(ang) * d, z = P.z + Math.cos(ang) * d;
      if (!this.habitatOK(sp, x, z) && k < 10) continue;
      const n = sp.id === 'turkey' ? 2 + (Math.random() * 3 | 0) : 1, grp = ++this.groups; let lead = null;
      for (let i = 0; i < n; i++) { const a = this.add(sp, x + rand(-3, 3), z + rand(-3, 3), grp); a.state = 'come'; a.t = 40; a.goal = [P.x, P.z]; a.stopAt = rand(18, 28) * (1.3 - q * 0.5); lead = lead || a; }
      setTimeout(() => lead && lead.state !== 'dead' && this.voice(lead), 1500);
      return sp;
    }
    return null;
  }
  // --- predators and carcasses
  // a carcass left in the field draws scavengers: ravens and vultures by day, coyotes, bears, grizzlies and wolves
  addCarcass(c) { c.t = 0; this.carcasses.push(c); if (this.carcasses.length > 12) this.carcasses.shift(); return c; }
  scavenge(dt, P) {
    const E = this.E; for (const c of this.carcasses) c.t += dt;
    this.scavT -= dt; if (this.scavT > 0) return; this.scavT = rand(12, 22);
    const R = E.regionAt(P.x, P.z), h = E.hour(), night = h > 19 || h < 6;
    for (const c of this.carcasses) {
      if (c.gone || c.claimed || c.t < 70 || Math.hypot(c.x - P.x, c.z - P.z) > 230 || E.regionAt(c.x, c.z).id !== R.id) continue;
      if (Math.random() > 0.55) continue;
      const sw = E.seasonW || (() => 1), opt = [];
      const add = (id, w) => { const sp = SP[id]; if (sp && (sp.r[R.id] || 0) > 0 && sw(sp, R.id) > 0) opt.push([sp, w * sp.r[R.id]]); };
      if (c.big) { add('grizzly', 3); add('bear', 2.2); add('wolf', night ? 3 : 1); }
      add('coyote', night ? 1.6 : 0.8);
      if (!opt.length) continue;
      let tot = 0; for (const o of opt) tot += o[1]; let r = Math.random() * tot, sp = opt[0][0]; for (const o of opt) { r -= o[1]; if (r <= 0) { sp = o[0]; break; } }
      // birds circle overhead first by day: a sign worth reading
      if (!night) for (let k = 0; k < 3; k++) { const bird = SP[R.id === 'wasatch' ? 'raven' : 'vulture'] || SP.raven; if (!bird) break; const a = this.add(bird, c.x + rand(-20, 20), c.z + rand(-20, 20), ++this.groups); a.cx = c.x; a.cz = c.z; a.rad = rand(10, 22); a.alt = rand(22, 40); a.state = 'soar'; }
      for (let k = 0; k < 10; k++) {
        const ang = Math.random() * 6.283, d = rand(110, 170), x = c.x + Math.sin(ang) * d, z = c.z + Math.cos(ang) * d;
        if (!this.habitatOK(sp, x, z)) continue;
        const n = sp.b === 'pack' ? 3 + (Math.random() * 3 | 0) : sp.id === 'coyote' ? 1 + (Math.random() * 2 | 0) : 1, grp = ++this.groups;
        for (let i = 0; i < n; i++) { const a = this.add(sp, x + rand(-4, 4), z + rand(-4, 4), grp); a.feed = c; a.state = 'goto'; a.t = 999; }
        c.claimed = sp.id; c.by = sp.name;
        if (E.scavenger) E.scavenger(sp, c);
        break;
      }
    }
  }
  spawnAt(id, x, z, opts = {}) { const sp = SP[id]; if (!sp) return null; const a = this.add(sp, x, z, ++this.groups); Object.assign(a, opts); return a; }
  // eyes that catch a flashlight in the dark
  eyeshine(a, d, P, dark) {
    const on = dark > 0.45 && P.torch && d < 70 && d > 2 && P.torchHits && P.torchHits(a.x, a.z) && a.state !== 'hidden' && a.state !== 'dive';
    if (!on && !a.eyes) return;
    if (!a.eyes) {
      const col = a.sp.eyes || (a.sp.m.p === 'quad' ? '#e8f0a0' : null); if (!col) { a.md.eye = null; return; }
      const mat = this.eyeMats[col] || (this.eyeMats[col] = new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      const g = new THREE.SphereGeometry(Math.max(0.018, a.md.es * 0.9), 6, 4), grp = new THREE.Group(), hp = a.md.piv.head || [0, 0, 0];
      for (const s of [1, -1]) { const e = new THREE.Mesh(g, mat); e.position.set(s * a.md.eye[0] - hp[0], a.md.eye[1] - hp[1], a.md.eye[2] - hp[2]); grp.add(e); }
      a.B.head.add(grp); a.eyes = grp;
    }
    a.eyes.visible = !!on;
    if (on) { const k = 1 + Math.max(0, d - 10) * 0.05; a.eyes.scale.setScalar(k); }
  }
  // --- shooting
  rayHit(origin, dir, maxT, bal) {
    let best = null, bt = maxT;
    for (const a of this.list) {
      if (a.state === 'dead' || a.state === 'hidden' || a.state === 'dive' || a.sp.dog) continue;
      const md = a.md, r = md.hitR * (cat(a.sp) === 'air' ? 1.4 : 1.15) + 0.04;
      _c.set(a.x, a.mesh.position.y + md.hitY, a.z);
      const d0 = _c.distanceTo(origin); if (d0 > maxT + r) continue;
      if (bal) _c.sub(bal(d0));
      _s.set(_c, r);
      const t = rayS(origin, dir, _s); if (t !== null && t < bt) { bt = t; best = { a, t, p: origin.clone().addScaledVector(dir, t) }; }
    }
    return best;
  }
  kill(a) {
    a.state = 'dead'; a.spd = 0; a.t = 0; const air = a.alt > 0.5;
    if (air) { a.state = 'falling'; a.vy = 0; }
    else this.layDown(a);
  }
  layDown(a) {
    a.state = 'dead'; a.alt = 0; const md = a.md;
    a.mesh.rotation.z = a.sp.m.p === 'snake' || a.sp.m.p === 'lizard' ? Math.PI : Math.PI / 2; a.mesh.rotation.x = 0;
    a.y = this.E.groundAt(a.x, a.z); a.mesh.position.set(a.x, a.y + (a.sp.m.p === 'lizard' || a.sp.m.p === 'snake' ? md.hitY * 2 : (a.sp.m.W || 0.2) * 0.5), a.z);
    for (const n of ['fl', 'fr', 'bl', 'br']) { a.B[n].rotation.set(0, 0, 0); a.B[n].scale.set(1, 1, 1); } a.B.root.scale.set(1, 1, 1); a.B.head.rotation.set(0.3, 0, 0);
    if (a.sp.m.p === 'bird') { a.B.wl.rotation.set(0, 0, 0.4); a.B.wr.rotation.set(0, 0, -0.4); }
  }
  deadNear(x, z, r) { return this.list.filter(a => a.state === 'dead' && Math.hypot(a.x - x, a.z - z) < r); }
  nearest(x, z, r, f) { let b = null, bd = r; for (const a of this.list) { if (a.state === 'dead' || a.sp.dog || (f && !f(a))) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; b = a; } } return b; }

  // ------------------------------------------------------------ the frame
  update(dt, P) {
    const E = this.E;
    this.spawnT -= dt; this.callT -= dt; this.seenT -= dt; this.sprayT -= dt;
    const touch = E.touch, quota = { ground: touch ? 10 : 18, air: touch ? 3 : 5, water: touch ? 3 : 5 };
    this.lastP = P;
    if (this.spawnT <= 0) { // fill up fast when you arrive somewhere, then top up gently
      const live = this.list.filter(a => a.state !== 'dead').length, short = live < (quota.ground + quota.air + quota.water) * 0.5;
      this.spawnT = short ? 0.2 : 0.6; for (let k = 0; k < (short ? 4 : 1); k++) this.spawn(P, quota);
    }
    // an animal calls now and then: the world sounds as busy as it looks
    if (this.callT <= 0) {
      this.callT = rand(3, 9);
      const live = this.list.filter(a => a.sp.v && a.state !== 'dead' && a.state !== 'hidden' && Math.hypot(a.x - P.x, a.z - P.z) < 160);
      if (live.length) { const a = pick(live); if (!(a.sp.id === 'coyote' && E.hour() > 7 && E.hour() < 18 && Math.random() < 0.8)) this.voice(a); }
    }
    this.scavenge(dt, P);
    this.howlT -= dt; if (this.howlT <= 0) { this.howlT = rand(25, 60); const h = E.hour(), w = this.list.find(a => a.sp.id === 'wolf' && a.state !== 'dead'); if (w && (h > 18 || h < 6.5)) { this.voice(w); for (const b of this.list) if (b.grp === w.grp && b !== w && Math.random() < 0.6) setTimeout(() => b.state !== 'dead' && this.voice(b), rand(500, 2500)); } }
    const dark = E.dark ? E.dark() : 0;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const a = this.list[k], d = Math.hypot(a.x - P.x, a.z - P.z);
      if (a.mount) continue;
      if (a.sp.dog) { if (a.state !== 'dead') { this.move(a, dt, d); this.pose(a, dt); } continue; }
      if (d > (cat(a.sp) === 'air' ? 320 : a.feed ? 400 : 240) || (a.state === 'hidden' && d > 80) || (a.state === 'gone')) { this.remove(a); continue; }
      if (a.md.eye && a.state !== 'dead') this.eyeshine(a, d, P, dark);
      if (a.state === 'dead') continue;
      this.think(a, d, dt, P);
      this.move(a, dt, d);
      if (d < 140) this.pose(a, dt);
      // first sighting goes in the field guide
      if (!E.seen(a.sp.id) && this.seenT <= 0 && a.state !== 'hidden' && a.state !== 'dive' && (d < 28 + (a.md.hitR * 40) || (P.aim && d < 220 && E.inView(a.x, a.mesh.position.y, a.z)))) { this.seenT = 4; E.onSeen(a.sp, a); }
    }
  }
  think(a, d, dt, P) {
    const sp = a.sp, E = this.E, b = sp.b; a.t -= dt;
    // how far it notices you: the truck, running and the open let it see you sooner, glassing from cover later
    let sense = sp.sense;
    if (P.inTruck) sense *= P.speed > 3 ? 1.6 : 0.7; else if (P.sprint) sense *= 1.5; else if (P.aim) sense *= 0.6;
    if (P.onTower) sense = 0;
    if (P.stink > 0) sense *= 1.8;
    sense *= P.senseK || 1;
    if (b === 'companion') return;
    // yelling and waving your arms, or a blast of bear spray: predators that aren't already committed back off
    if ((P.yell || P.sprayNow) && d < (P.sprayNow ? 9 : 34) && (sp.danger || b === 'pack' || a.feed) && a.state !== 'flee') {
      const commit = a.state === 'charge' && !a.bluff;
      const odds = P.sprayNow ? (commit ? 0.92 : 1) : commit ? 0 : sp.id === 'grizzly' ? (a.feed ? 0.35 : 0.55) : sp.id === 'bear' ? 0.85 : sp.id === 'cougar' ? 0.95 : b === 'pack' ? 0.8 : 0.7;
      if (Math.random() < odds) {
        if (P.sprayNow && d < 9) { this.sprayT = 30; E.spray(a); }
        a.state = 'flee'; a.t = rand(10, 16); a.h = Math.atan2(a.x - P.x, a.z - P.z); a.calm = true; if (a.feed) { a.feed.claimed = null; a.feed = null; }
        if (b === 'pack') this.flock(a, 'flee');
        if (E.hazed) E.hazed(a, P.sprayNow ? 'spray' : 'yell'); return;
      } else if (P.yell && !a.yellMsg) { a.yellMsg = 1; E.toast(sp.id === 'grizzly' ? 'The grizzly isn’t impressed. Back away slowly, or get your spray ready.' : `The ${sp.name.toLowerCase()} holds its ground.`); }
    }
    // a scavenger on a carcass: walk in, feed, and defend it
    if (a.feed) {
      const c = a.feed, cd = Math.hypot(c.x - a.x, c.z - a.z);
      if (c.gone) { a.feed = null; a.state = 'walk'; a.t = 5; return; }
      if (a.state !== 'feed' && a.state !== 'charge' && a.state !== 'standoff' && a.state !== 'flee') { a.state = 'goto'; a.h = Math.atan2(c.x - a.x, c.z - a.z) + (sp.b === 'pack' ? Math.sin(a.id * 40) * 0.4 : 0); if (cd < (sp.b === 'pack' ? 2.6 + (a.id * 7 % 1) * 1.5 : 2.2)) { a.state = 'feed'; a.t = rand(180, 300); c.eaten = (c.eaten || 0) + 1; } return; }
      if (a.state === 'feed') {
        a.h = Math.atan2(c.x - a.x, c.z - a.z); a.feedT = (a.feedT || 0) + dt;
        const guardR = sp.id === 'grizzly' ? 48 : sp.id === 'bear' ? 32 : b === 'pack' ? 38 : 0;
        if (guardR && d < guardR && !P.inTruck && !P.onTower) {
          if (!a.warned) { a.warned = 1; E.sound(a.x, a.z, VOICES[sp.id === 'grizzly' ? 'growl' : sp.id === 'bear' ? 'huff' : 'growl']); E.guard(a); }
          if (d < guardR * 0.55 && sp.danger === 'charge') { a.state = 'charge'; a.t = 7; a.bluff = Math.random() < (sp.bluff || 0); this.voice(a); E.warn(a); return; }
          if (d < guardR * 0.5 && b === 'pack' && !a.packCharged) { a.packCharged = 1; a.state = 'charge'; a.t = 5; a.bluff = Math.random() < 0.6; this.voice(a); E.warn(a); return; }
        } else if (d > guardR + 10) a.warned = 0;
        if (a.t <= 0) { c.claimed = null; a.feed = null; a.state = 'walk'; a.t = 6; c.picked = (c.picked || 0) + 1; }
        return;
      }
    }
    // a pack shadows a lone person at night, and closes in on one that's hurt
    if (b === 'pack') {
      const h = E.hour(), night = h > 19.5 || h < 5.8;
      if (a.state !== 'circle' && a.state !== 'charge' && a.state !== 'flee' && night && P.alone && !P.inTruck && !P.onTower && d < 130 && Math.random() < dt * 0.01) {
        const t = rand(60, 120); for (const w of this.list) if (w.grp === a.grp && w.state !== 'dead') { w.state = 'circle'; w.t = t; w.orbit = rand(24, 34); w.ang = Math.atan2(w.x - P.x, w.z - P.z); w.circT = 0; }
        this.voice(a); E.toast('Wolves. Several of them, circling you in the dark. Keep your light on them, stay big, don’t run.');
      }
      if (a.state === 'circle') {
        a.circT += dt; const lit = P.torch && P.torchHits && P.torchHits(a.x, a.z);
        if (lit) a.orbit = Math.min(60, a.orbit + dt * 6); else a.orbit = Math.max(P.hurt ? 9 : 18, a.orbit - dt * (P.hurt ? 1.6 : 0.5));
        a.ang += dt * (0.25 + (a.id * 13 % 1) * 0.15) * (a.id > 0.5 ? 1 : -1);
        const tx = P.x + Math.sin(a.ang) * a.orbit, tz = P.z + Math.cos(a.ang) * a.orbit; a.h = Math.atan2(tx - a.x, tz - a.z); a.ctlSpd = Math.min(6, Math.hypot(tx - a.x, tz - a.z) * 0.8);
        if (P.hurt && a.circT > 22 && d < 14 && !this.list.some(w => w.grp === a.grp && w.state === 'charge') && Math.random() < dt * 0.25) { a.state = 'charge'; a.t = 4; a.bluff = Math.random() < 0.3; E.warn(a); return; }
        if (a.t <= 0 || !P.alone || P.inTruck || !night) { a.state = 'walk'; a.t = 8; a.h = Math.atan2(a.x - P.x, a.z - P.z); }
        return;
      }
      if (a.state === 'charge') { a.h = Math.atan2(P.x - a.x, P.z - a.z); if (a.bluff && d < 6) { a.state = 'flee'; a.t = 6; a.h += Math.PI; this.voice(a); return; } if (d < 1.3) { E.attack(a, 'bite'); a.state = 'flee'; a.t = 10; a.h += Math.PI; this.flock(a, 'flee'); return; } if (a.t <= 0) { a.state = 'circle'; a.t = 20; } return; }
    }
    // a cougar on your trail gives itself away: a snapped twig, a shape at the edge of the light
    if (sp.danger === 'pounce' && a.state === 'stalk' && d < 45) { a.twigT = (a.twigT || 0) - dt; if (a.twigT <= 0) { a.twigT = rand(5, 11); E.sound(a.x, a.z, VOICES.twig); if (!this.watchedT) { this.watchedT = 1; E.toast('A twig snaps somewhere behind you. You feel watched.'); } } }
    // danger: bears, moose, bison and cougars may stand their ground or come for you
    if (sp.danger === 'charge' && !P.inTruck && !P.onTower && a.state !== 'charge' && a.state !== 'flee' && d < sp.close && !a.calm) {
      a.calm = Math.random() > sp.aggro; if (!a.calm) { a.state = 'charge'; a.t = 7; a.bluff = Math.random() < (sp.bluff || 0); this.voice(a); E.warn(a); return; }
    }
    if (sp.danger === 'pounce' && !P.inTruck && !P.onTower) {
      if ((a.state === 'idle' || a.state === 'walk') && d < 80 && (E.hour() > 17 || E.hour() < 6.5) && Math.random() < dt * (P.alone ? 0.07 : 0.015)) { a.state = 'stalk'; a.t = 45; }
      if (a.state === 'stalk') {
        const facing = Math.abs(wrap(Math.atan2(a.x - P.x, a.z - P.z) - P.face)) < 0.55;
        a.watched = facing ? (a.watched || 0) + dt : 0;
        if (a.watched > 1.4 || d > 90) { a.state = 'flee'; a.t = 8; a.h = Math.atan2(a.x - P.x, a.z - P.z); E.toast(`The ${sp.name.toLowerCase()} slinks away: facing it did the trick.`); return; }
        if (d < 7 && !facing) { a.state = 'charge'; a.t = 3; this.voice(a); return; }
      }
    }
    if (a.state === 'charge') {
      a.h = Math.atan2(P.x - a.x, P.z - a.z);
      if (P.sprayNow && d < 9 && this.sprayT <= 0) { this.sprayT = 30; E.spray(a); a.state = 'flee'; a.t = 10; a.h += Math.PI; a.calm = true; return; }
      if (a.bluff && d < 5) { a.state = 'standoff'; a.t = rand(2, 4); E.sound(a.x, a.z, VOICES.huff); return; }
      if (d < Math.max(1.4, a.md.hitR * 1.6)) { E.attack(a, sp.danger); a.state = 'flee'; a.t = 8; a.h += Math.PI + rand(-0.5, 0.5); a.calm = true; return; }
      if (a.t <= 0 || d > sp.close * 3) { a.state = 'walk'; a.t = 4; a.calm = true; }
      return;
    }
    if (a.state === 'standoff') { a.h = Math.atan2(P.x - a.x, P.z - a.z); if (a.t <= 0) { a.state = 'flee'; a.t = 8; a.h += Math.PI; a.calm = true; E.toast(`The ${sp.name.toLowerCase()} bluffed, then backed off. You held your ground.`); } return; }
    // snakes rattle, then strike if you keep coming
    if (b === 'snake') {
      if (d < 4 && !P.inTruck) {
        if (sp.rattle) { a.rt = (a.rt || 0) - dt; if (a.rt <= 0) { a.rt = 0.38; E.sound(a.x, a.z, VOICES.rattle); } if (!a.warned) { a.warned = 1; E.toast(`A ${sp.name.toLowerCase()} is rattling at your feet! Back away slowly.`); } }
        else if (!a.warned) { a.warned = 1; this.voice(a); E.toast('A gopher snake hisses and buzzes its tail. Harmless, but it does a good rattlesnake act.'); }
        a.state = 'coil'; a.t = 3; a.h = Math.atan2(P.x - a.x, P.z - a.z);
        if (sp.danger === 'strike' && d < 1.15 && P.moving && (a.cool || 0) <= 0) { a.cool = 4; a.strikeT = 0.25; E.attack(a, 'strike'); }
      }
      a.cool = (a.cool || 0) - dt; a.strikeT = Math.max(0, (a.strikeT || 0) - dt);
    }
    if (sp.danger === 'spray' && d < 3.5 && !P.inTruck && a.state !== 'flee') { a.stamp = (a.stamp || 0) + dt; if (a.stamp > 1.2 && P.moving) { E.attack(a, 'spray'); a.state = 'flee'; a.t = 6; a.stamp = -20; } }
    if (sp.danger === 'quills' && d < 1.1 && !P.inTruck && (a.cool || 0) <= 0) { a.cool = 8; E.attack(a, 'quills'); }
    if (sp.danger === 'quills') a.cool = (a.cool || 0) - dt;
    if (d < sense && !['flee', 'flush', 'burrow', 'hidden', 'takeoff', 'dive', 'coil', 'freeze', 'gone', 'falling', 'stalk'].includes(a.state) && cat(sp) !== 'air') this.startle(a, P.x, P.z, P.sprint || (P.inTruck && P.speed > 3));
    if (a.state === 'freeze' && (d < sense * 0.5 || a.t <= 0)) { if (d < sense * 0.6) { a.state = 'flee'; a.t = rand(4, 7); a.h = Math.atan2(a.x - P.x, a.z - P.z); a.zig = 1; } else { a.state = 'idle'; a.t = rand(2, 5); } }
    // routine
    if (a.state === 'come') { a.h = Math.atan2(a.goal[0] - a.x, a.goal[1] - a.z); if (d < a.stopAt || a.t <= 0) { a.state = 'look'; a.t = rand(6, 12); if (sp.v) this.voice(a); } return; }
    if (a.t > 0) return;
    switch (a.state) {
      case 'idle': case 'look': a.state = sp.b === 'tortoise' || sp.b === 'crawler' ? 'walk' : Math.random() < 0.6 ? 'walk' : 'idle'; a.t = a.state === 'walk' ? rand(2, 6) : rand(2, 7); a.h += rand(-1.4, 1.4); if (b === 'colony' && Math.random() < 0.5) { a.state = 'sentry'; a.t = rand(3, 7); } if (b === 'lizard' && sp.pushup && Math.random() < 0.5) { a.state = 'pushup'; a.t = 1.6; } if (b === 'hunter' && Math.random() < 0.25) { a.state = 'pounce'; a.t = 0.9; a.vy = 3.4; } break;
      case 'walk': case 'sentry': case 'pushup': case 'pounce': a.state = 'idle'; a.t = rand(2, 6); break;
      case 'flee': case 'coil': case 'stalk': a.state = 'walk'; a.t = rand(2, 4); break;
      case 'flush': a.state = 'land'; a.t = 1; break;
      case 'land': a.state = 'idle'; a.t = rand(2, 4); break;
      case 'burrow': a.state = 'hidden'; a.t = rand(12, 30); a.mesh.visible = false; break;
      case 'hidden': if (d > 25) { a.state = 'sentry'; a.t = 3; a.mesh.visible = true; } else a.t = 4; break;
      case 'dive': a.state = 'swim'; a.mesh.visible = true; a.t = 4; break;
      case 'swim': a.t = rand(3, 7); a.h += rand(-1, 1); break;
      case 'takeoff': a.state = 'gone'; break;
      case 'transit': a.t = 99; break;
      case 'soar': a.t = rand(6, 14); if ((sp.stoop || sp.dive) && Math.random() < 0.35) { a.state = 'stoop'; a.t = 8; a.dx = a.x + rand(-20, 20); a.dz = a.z + rand(-20, 20); if (sp.dive) { for (let k = 0; k < 6; k++) { const x = a.x + rand(-60, 60), z = a.z + rand(-60, 60); if (this.depth(x, z) > 1) { a.dx = x; a.dz = z; break; } } } } break;
      case 'stoop': a.state = 'soar'; a.t = 10; break;
      case 'flit': a.t = rand(1, 3); a.cx += rand(-6, 6); a.cz += rand(-6, 6); break;
      default: a.state = 'idle'; a.t = 3;
    }
  }
  move(a, dt, d) {
    const E = this.E, sp = a.sp, s = a.state, m = sp.m, size = m.L || 0.5;
    // ---- the air
    if (s === 'soar' || s === 'stoop' || s === 'transit') {
      if (s === 'soar') { const w = (sp.run * 0.55) / a.rad * a.dir; a.ang += w * dt; a.cx += Math.sin(a.ang * 0.13) * dt * 0.8; const tx = a.cx + Math.cos(a.ang) * a.rad, tz = a.cz + Math.sin(a.ang) * a.rad; a.h = Math.atan2(tx - a.x, tz - a.z); a.x = lerp(a.x, tx, Math.min(1, dt * 1.5)); a.z = lerp(a.z, tz, Math.min(1, dt * 1.5)); a.spd = sp.run * 0.55; if (sp.kettle) a.alt += Math.sin(a.ang) * dt * 0.6; }
      else if (s === 'transit') { a.x += Math.sin(a.h) * sp.run * dt; a.z += Math.cos(a.h) * sp.run * dt; a.spd = sp.run; a.alt += Math.sin(performance.now() / 2000 + a.id * 9) * dt; }
      else { // a dive, then climb away
        const tx = a.dx, tz = a.dz, gd = Math.hypot(tx - a.x, tz - a.z); a.h = Math.atan2(tx - a.x, tz - a.z); a.spd = sp.run * 2.2;
        const g = Math.max(E.groundAt(tx, tz), E.waterAt(tx, tz));
        if (a.t > 4) { a.x += Math.sin(a.h) * Math.min(gd, a.spd * dt); a.z += Math.cos(a.h) * Math.min(gd, a.spd * dt); a.alt = Math.max(sp.dive ? 0.3 : 8, a.alt - dt * 45); if (a.alt <= 0.35 && sp.dive && !a.splashed) { a.splashed = 1; E.splash(a.x, a.z, 1.5); E.toast(`An ${sp.name.toLowerCase()} hits the water and comes up with a fish.`); } }
        else { a.splashed = 0; a.alt = Math.min(a.alt + dt * 10, 45); a.x += Math.sin(a.h) * dt * sp.run * 0.4; a.z += Math.cos(a.h) * dt * sp.run * 0.4; void g; }
      }
      a.y = Math.max(E.groundAt(a.x, a.z), E.waterAt(a.x, a.z));
      a.alt = clamp(a.alt, 0.3, 140);
      a.mesh.position.set(a.x, a.y + a.alt, a.z);
      a.mesh.rotation.y = a.h; a.mesh.rotation.z = s === 'soar' ? -a.dir * 0.3 : 0; a.mesh.rotation.x = s === 'stoop' && a.t > 4 ? 0.7 : 0;
      a.fly = 1; return;
    }
    if (s === 'flit') { // bats zig-zag after insects, butterflies wander
      a.ph += dt; const bat = sp.b === 'bat', r = bat ? 6 : 2;
      const tx = a.cx + Math.sin(a.ph * (bat ? 1.7 : 0.6) + a.id * 10) * r, tz = a.cz + Math.cos(a.ph * (bat ? 2.3 : 0.8)) * r;
      a.h = Math.atan2(tx - a.x, tz - a.z); a.x = lerp(a.x, tx, Math.min(1, dt * 3)); a.z = lerp(a.z, tz, Math.min(1, dt * 3)); a.spd = sp.run;
      a.y = Math.max(E.groundAt(a.x, a.z), E.waterAt(a.x, a.z)); const al = a.alt + Math.sin(a.ph * (bat ? 3 : 1.5)) * (bat ? 1.5 : 0.4);
      a.mesh.position.set(a.x, a.y + al, a.z); a.mesh.rotation.y = a.h; a.fly = 1; return;
    }
    if (s === 'falling') { a.vy -= 9.8 * dt; a.alt += a.vy * dt; a.mesh.position.y = a.y + a.alt; a.mesh.rotation.z += dt * 4; if (a.alt <= 0) this.layDown(a); return; }
    // ---- the water
    if (s === 'swim' || s === 'dive' || s === 'takeoff' && sp.b === 'swimmer') {
      if (s === 'takeoff') { a.spd = lerp(a.spd, sp.run, dt * 1.5); a.alt += dt * (a.t < 5.3 ? 5 : 0.5); }
      else a.spd = s === 'dive' ? 0 : 0.6;
      const nx = a.x + Math.sin(a.h) * a.spd * dt, nz = a.z + Math.cos(a.h) * a.spd * dt;
      if (s !== 'takeoff' && this.depth(nx, nz) < (m.p === 'bird' ? 0.35 : 0.7)) a.h += Math.PI * rand(0.6, 1.4); else { a.x = nx; a.z = nz; }
      const wl = E.waterAt(a.x, a.z); a.y = wl;
      const sink = m.p === 'bird' ? -(m.legH + (m.bh ?? m.W) * 0.35) : -(m.H * 0.7);
      a.mesh.visible = s !== 'dive';
      a.mesh.position.set(a.x, wl + (s === 'takeoff' ? a.alt + sink : sink) + Math.sin(performance.now() / 600 + a.id * 7) * 0.02, a.z);
      a.mesh.rotation.y += wrap(a.h - a.mesh.rotation.y) * Math.min(1, dt * 3);
      if (d < 80 && Math.random() < dt * (a.spd > 0.3 ? 2 : 0.3)) E.ripple(a.x, a.z, Math.max(0.4, size));
      a.fly = s === 'takeoff' ? 1 : 0; return;
    }
    // ---- flushing and landing (ground birds)
    if (s === 'flush') {
      a.spd = lerp(a.spd, sp.b === 'hopper' ? 8 : 13, dt * 4); a.vy = lerp(a.vy, 0, dt); a.alt = lerp(a.alt, sp.b === 'sentinel' ? 2 : sp.b === 'hopper' ? 5 : 3.5, dt * 2.5);
      a.x += Math.sin(a.h) * a.spd * dt; a.z += Math.cos(a.h) * a.spd * dt; a.y = Math.max(E.groundAt(a.x, a.z), E.waterAt(a.x, a.z));
      a.mesh.position.set(a.x, a.y + a.alt, a.z); a.mesh.rotation.y = a.h; a.fly = 1; return;
    }
    if (s === 'land') { a.alt = Math.max(0, a.alt - dt * 4); a.spd = lerp(a.spd, 1, dt * 3); a.x += Math.sin(a.h) * a.spd * dt; a.z += Math.cos(a.h) * a.spd * dt; a.y = E.groundAt(a.x, a.z); a.mesh.position.set(a.x, a.y + a.alt, a.z); a.fly = a.alt > 0.3 ? 1 : 0; if (a.alt <= 0 && this.depth(a.x, a.z) > 0) { a.state = 'flush'; a.t = 2; } return; }
    a.fly = 0;
    // ---- on the ground
    const run = sp.run, tgt = s === 'ctl' || s === 'circle' ? (a.ctlSpd || 0) : s === 'goto' ? Math.min(run * 0.35, 4) : s === 'flee' || s === 'charge' ? run * (s === 'charge' ? 0.85 : 1) : s === 'burrow' ? run * 0.8 : s === 'walk' ? Math.min(run, Math.max(0.3, size * 0.9)) * (sp.b === 'crawler' || sp.b === 'tortoise' ? 0.6 : 1) : s === 'come' ? Math.min(run * 0.4, 3) : s === 'stalk' ? Math.min(2.2, run) : s === 'pounce' ? 2.5 : 0;
    a.spd = lerp(a.spd, tgt * (a.wade ? 0.5 : 1), Math.min(1, dt * (s === 'flee' ? 4 : 3)));
    if (a.zig && s === 'flee') { a.zt = (a.zt || 0) - dt; if (a.zt <= 0) { a.zt = rand(0.3, 0.7); a.h += rand(0.5, 1.1) * (Math.random() < 0.5 ? 1 : -1); } }
    if (s === 'stalk') { const P = this.lastP; if (P) { const pd = Math.hypot(P.x - a.x, P.z - a.z); a.h = Math.atan2(P.x - a.x, P.z - a.z) + (pd < 28 ? Math.PI / 2 : 0); } }
    // the body turns at a finite rate (slower at speed: a running elk carves an arc) and moves where it faces
    if (a.hv === undefined) a.hv = a.h;
    const turnMax = (a.spd > run * 0.5 ? 1.6 : 3.2) / Math.max(0.6, Math.sqrt(size)) + (sp.zig ? 3 : 0), dh = wrap(a.h - a.hv), stepH = clamp(dh, -turnMax * dt, turnMax * dt);
    a.hv = wrap(a.hv + stepH); a.yawRate = lerp(a.yawRate || 0, stepH / Math.max(dt, 1e-3), Math.min(1, dt * 6));
    if (a.spd > 0.02) {
      const fwd = Math.abs(dh) > 2.2 && a.spd < run * 0.3 ? 0.2 : 1; // nearly reversing: slow down and pivot
      const nx = a.x + Math.sin(a.hv) * a.spd * fwd * dt, nz = a.z + Math.cos(a.hv) * a.spd * fwd * dt;
      const g0 = E.groundAt(a.x, a.z), g1 = E.groundAt(nx, nz), nd = E.waterAt(nx, nz) - g1, rise = (g1 - g0) / Math.max(0.02, a.spd * dt);
      const wadeMax = sp.id === 'moose' || sp.id === 'raccoon' ? 1.2 : sp.dog ? (a.swim ? 30 : 0.5) : (m.H || 0.3) * 0.6;
      if (rise > (sp.climb || 1.4) || nd > wadeMax || ((m.L || 0) > 0.6 && E.blocked(nx, nz, m.W * 0.5))) a.h += (Math.random() < 0.5 ? 1 : -1) * rand(0.8, 2);
      else { a.x = nx; a.z = nz; a.wade = nd > 0.1; }
      if (a.wade && d < 60 && Math.random() < dt * a.spd) E.ripple(a.x, a.z, size);
    }
    const sf = d < 90 ? E.surfaceAt(a.x, a.z) : null; let gy = sf ? sf.g + sf.snow * 0.6 : E.groundAt(a.x, a.z);
    if (sp.dog) { const wl = E.waterAt(a.x, a.z); a.swimming = wl - gy > m.H * 0.55; if (a.swimming) gy = wl - m.H * 0.62; }
    a.y = lerp(a.y, gy, Math.min(1, dt * 12));
    let lift = 0;
    if (s === 'pounce') { a.vy -= 9.8 * dt; a.alt = Math.max(0, a.alt + a.vy * dt); lift = a.alt; if (a.alt <= 0 && a.vy < 0) { a.vy = 0; if (d < 80) E.puff(a.x, a.z); } }
    if (sp.b === 'hopper' && sp.m.p === 'quad' && a.spd > 0.3) lift = Math.abs(Math.sin(a.ph * 0.5)) * Math.min(0.45, a.spd * 0.05);
    a.mesh.position.set(a.x, a.y + lift, a.z);
    a.mesh.rotation.order = 'YXZ'; a.mesh.rotation.y = a.hv;
    if (d < 120 && (m.p === 'quad' || m.p === 'tortoise' || m.p === 'lizard')) { // stand with the slope, lean into fast turns
      const hl = Math.max(0.2, size * 0.45), fx = Math.sin(a.hv) * hl, fz = Math.cos(a.hv) * hl;
      const pitch = Math.atan2(E.groundAt(a.x - fx, a.z - fz) - E.groundAt(a.x + fx, a.z + fz), hl * 2);
      a.mesh.rotation.x = lerp(a.mesh.rotation.x, clamp(pitch, -0.5, 0.5), Math.min(1, dt * 8));
      a.mesh.rotation.z = lerp(a.mesh.rotation.z, clamp(-(a.yawRate || 0) * a.spd * 0.03, -0.25, 0.25), Math.min(1, dt * 5));
    } else { a.mesh.rotation.x = 0; a.mesh.rotation.z = 0; }
  }
  pose(a, dt) {
    const B = a.B, sp = a.sp, m = sp.m, s = a.state, p = m.p;
    const size = m.L || 0.5;
    a.ph += dt * (a.fly ? (m.span > 1.4 ? 5 : m.span > 0.6 ? 12 : sp.b === 'flutter' ? 9 : 26) : a.spd / Math.max(0.08, size * 0.32) * 1.7);
    const sw = Math.sin(a.ph), sw2 = Math.cos(a.ph);
    B.root.rotation.set(0, 0, 0); B.root.position.set(0, 0, 0); B.root.scale.set(1, 1, 1);
    if (p === 'quad' || p === 'tortoise' || p === 'spider') {
      // Gaits by speed: a four-beat walk, a diagonal trot, a rotary gallop with a moment of flight.
      // Each leg plants and sweeps back while the body passes over it, then folds and swings forward fast.
      const legL = (m.H || 0.4) * (m.legK ?? 0.55), fr = a.spd / Math.max(0.05, legL), run = sp.run || 3;
      const gait = a.spd < run * 0.28 || p !== 'quad' ? 0 : a.spd < run * 0.6 ? 1 : 2;
      a.gk = lerp(a.gk ?? gait, gait, Math.min(1, dt * 3)); // blend between gaits instead of snapping
      const stride = [1.25, 1.7, 2.6][gait], cyc = fr / stride / (2 * Math.PI) * 6.2832;
      a.cy = ((a.cy || 0) + dt * a.spd / Math.max(0.05, legL * stride)) % 1;
      const PH = [[0.25, 0.75, 0, 0.5], [0, 0.5, 0.5, 0], [0, 0.12, 0.55, 0.67]][gait], duty = [0.68, 0.55, 0.38][gait];
      const A = Math.min(0.62, 0.18 + a.spd / Math.max(0.3, legL) * 0.07) * (a.spd > 0.05 ? 1 : 0);
      const leg = (bone, off, back) => {
        const u = (a.cy + off) % 1; let th, lift = 0;
        if (u < duty) th = -A + 2 * A * (u / duty); else { const v = (u - duty) / (1 - duty); th = A - 2 * A * (v * v * (3 - 2 * v)); lift = Math.sin(v * Math.PI); }
        bone.rotation.x = lerp(bone.rotation.x, th * (back && gait === 2 ? 1.15 : 1), Math.min(1, dt * 20));
        bone.scale.y = 1 - lift * (back ? 0.28 : 0.22) * Math.min(1, A * 3); // the knee folds as the foot comes through
      };
      if (sp.b === 'hopper' && a.spd > 0.3) { // rabbits bound: fronts reach, hind legs drive together
        const u = a.cy, v = Math.sin(u * Math.PI * 2);
        B.fl.rotation.x = -0.5 + v * 0.5; B.fr.rotation.x = B.fl.rotation.x; B.bl.rotation.x = 0.5 - v * 0.9; B.br.rotation.x = B.bl.rotation.x;
        B.root.rotation.x = v * 0.18;
      } else if (a.spd > 0.05) {
        leg(B.fl, PH[0], false); leg(B.fr, PH[1], false); leg(B.bl, PH[2], true); leg(B.br, PH[3], true);
        const bob = gait === 2 ? Math.abs(Math.sin(a.cy * Math.PI * 2)) * 0.07 : Math.sin(a.cy * Math.PI * 4) * 0.025 + 0.012;
        B.root.position.y = bob * (m.H || 0.4) * Math.min(1, A * 2.5);
        B.root.rotation.x = gait === 2 ? Math.sin(a.cy * Math.PI * 2 + 0.6) * 0.09 : 0;            // gallop: the back rocks
        B.root.rotation.z = gait === 0 ? Math.sin(a.cy * Math.PI * 2) * 0.03 : 0;                   // walk: weight shifts side to side
      } else {
        for (const b of [B.fl, B.fr, B.bl, B.br]) { b.rotation.x = lerp(b.rotation.x, 0, Math.min(1, dt * 6)); b.scale.y = lerp(b.scale.y, 1, Math.min(1, dt * 6)); }
        const br = Math.sin(performance.now() / (700 + size * 500) + a.id * 6); B.root.scale.set(1 + br * 0.012, 1 + br * 0.018, 1); // breathing
      }
      if (p === 'spider') { const amp = Math.min(0.75, a.spd * 0.25 / Math.max(0.3, size)); B.fl.rotation.y = sw * amp; B.fr.rotation.y = -sw * amp; B.bl.rotation.y = -sw * amp; B.br.rotation.y = sw * amp; }
      let hx = 0, hy = 0;
      if (s === 'idle' && sp.b !== 'hunter') hx = (Math.sin(a.ph * 0.05 + a.id * 9) > -0.2 ? 0.85 : 0.1) * (m.H > 0.5 ? 1 : 0.4);
      if (s === 'feed') { hx = 0.95 + Math.sin(performance.now() / 300 + a.id * 9) * 0.12; hy = Math.sin(performance.now() / 700 + a.id) * 0.2; }
      if (s === 'circle') { const P = this.lastP; if (P) hy = clamp(wrap(Math.atan2(P.x - a.x, P.z - a.z) - a.mesh.rotation.y), -0.9, 0.9); hx = 0.05; }
      if (sp.dog && a.sit) { B.root.rotation.x = -0.45; B.root.position.y = -(m.H || 0.5) * 0.1; B.bl.rotation.x = -1.2; B.br.rotation.x = -1.2; B.fl.rotation.x = 0.45; B.fr.rotation.x = 0.45; }
      if (sp.dog && a.point) { hx = -0.05; B.fl.rotation.x = -0.9; B.tail.rotation.x = -0.6; }
      if (s === 'look' || s === 'freeze' || s === 'standoff' || s === 'come') { hx = -0.2; hy = Math.sin(performance.now() / 900 + a.id * 5) * 0.5; }
      if (s === 'charge') hx = sp.id === 'bear' ? 0.1 : 0.35;
      if (s === 'stalk') { hx = 0.15; B.root.position.y = -m.H * 0.15; }
      if (s === 'sentry') { B.root.rotation.x = -1.15; B.root.position.set(0, size * 0.33, -size * 0.38); hx = 1.0; hy = Math.sin(performance.now() / 700 + a.id * 3) * 0.6; }
      if (s === 'pounce') { B.root.rotation.x = a.vy > 0 ? -0.5 : 0.7; }
      if (a.spd > 0.05) { hx += (a.gk < 1 ? Math.sin(a.cy * Math.PI * 4) * 0.07 : 0) - B.root.rotation.x * 0.8; hy -= (a.yawRate || 0) * 0.12; } // nod at a walk, look into the turn, hold the head level at a gallop
      B.head.rotation.x = lerp(B.head.rotation.x, hx, Math.min(1, dt * 2.5)); B.head.rotation.y = lerp(B.head.rotation.y, clamp(hy, -0.9, 0.9), Math.min(1, dt * 2.5));
      const tw = Math.sin(performance.now() / (sp.id === 'cougar' ? 500 : 180) + a.id) * (s === 'stalk' ? 0.5 : a.spd > 0.05 ? 0.06 : 0.15);
      B.tail.rotation.y = lerp(B.tail.rotation.y, tw + (a.yawRate || 0) * 0.25, Math.min(1, dt * 5)); B.tail.rotation.x = lerp(B.tail.rotation.x, s === 'flee' && m.tail === 'puff' ? -0.6 : a.spd > sp.run * 0.6 ? -0.25 : 0.1, Math.min(1, dt * 4));
      if (s === 'charge' || (s === 'standoff' && sp.id === 'bear')) B.root.rotation.x = sw * 0.06;
      return;
    }
    if (p === 'lizard') {
      const amp = Math.min(0.8, a.spd * 0.3);
      B.fl.rotation.y = sw * amp; B.br.rotation.y = sw * amp; B.fr.rotation.y = -sw * amp; B.bl.rotation.y = -sw * amp; B.tail.rotation.y = -sw * amp * 0.5;
      if (s === 'pushup') B.root.position.y = Math.abs(Math.sin(a.t * 10)) * m.W * 0.5;
      if (sp.biped && s === 'flee') { B.root.rotation.x = -0.45; B.root.position.y = m.W * 0.8; B.fl.rotation.x = -0.8; B.fr.rotation.x = -0.8; }
      if (s === 'freeze' || s === 'idle') B.head.rotation.x = -0.15;
      return;
    }
    if (p === 'snake') {
      const t = performance.now() / 1000, coil = s === 'coil', A = coil ? 0 : Math.min(0.12, 0.03 + a.spd * 0.05);
      for (let i = 0; i < 8; i++) { const b = B['s' + i]; b.position.x = coil ? Math.sin(i * 1.3) * m.L * 0.12 * (1 - i / 9) : Math.sin(i * 1.05 - t * 5 * (0.3 + a.spd)) * A * m.L; b.position.z = (m.L / 8) * (i + 0.5) - m.L / 2 - (coil ? (Math.cos(i * 1.3) * m.L * 0.12) + i * m.L * 0.06 : 0); }
      B.head.position.x = B.s7.position.x; B.head.position.y = (coil ? m.R * 3 : 0) + m.R * 0.55; B.head.position.z = m.L / 2 - (coil ? m.L * 0.42 : 0) + (a.strikeT ? m.L * 0.35 : 0);
      if (coil && sp.rattle) B.s0.position.y = m.R * 0.55 + m.R * 2 + Math.sin(t * 60) * 0.004;
      return;
    }
    if (p === 'bird') {
      const fly = a.fly, soar = s === 'soar' && sp.b !== 'flyer';
      if (fly) {
        const flap = soar ? (Math.sin(a.ph * 0.15) > 0.85 ? sw * 0.6 : 0.04) : sw * (sp.b === 'flutter' ? 1.1 : 0.8);
        const dh = m.dihedral || 0.05;
        B.wl.rotation.set(0, 0, dh + flap); B.wr.rotation.set(0, 0, -dh - flap); B.wl.scale.x = 1; B.wr.scale.x = 1;
        if (B.fl) { B.fl.rotation.x = 1.2; B.fr.rotation.x = 1.2; }
        B.head.rotation.x = 0; B.tail.rotation.x = 0;
        if (s === 'stoop' && a.t > 4) { B.wl.rotation.set(0, 0.9, 0.1); B.wr.rotation.set(0, -0.9, -0.1); B.wl.scale.x = 0.6; B.wr.scale.x = 0.6; }
      } else {
        B.wl.rotation.set(0, Math.PI / 2 - 0.08, -0.1); B.wr.rotation.set(0, -Math.PI / 2 + 0.08, 0.1); const fold = Math.min(1, (m.L * 0.62) / Math.max(0.05, m.span / 2));
        B.wl.scale.x = fold; B.wr.scale.x = fold;
        const amp = Math.min(0.7, a.spd * 0.6);
        B.fl.rotation.x = sw * amp; B.fr.rotation.x = -sw * amp;
        let hx = 0; if (s === 'idle') hx = Math.sin(performance.now() / 260 + a.id * 7) > 0.6 ? 0.9 : 0; if (s === 'sentry' || s === 'look' || s === 'come') hx = -0.2;
        if (sp.id === 'burrowingowl') B.root.position.y = Math.max(0, Math.sin(performance.now() / 300)) * 0.03;
        B.head.rotation.x = lerp(B.head.rotation.x, hx, Math.min(1, dt * 10));
        B.head.rotation.y = s === 'idle' ? Math.sin(performance.now() / 1300 + a.id * 4) * 0.7 : 0;
        if (sp.id === 'turkey' && s === 'look') { B.tail.rotation.x = -1.2; }
      }
    }
  }
}
function cat(sp) { return sp.hab === 'air' ? 'air' : sp.hab === 'water' ? 'water' : 'ground'; }
function rayS(o, d, s) { // distance along a unit ray to a sphere, or null
  const ox = o.x - s.center.x, oy = o.y - s.center.y, oz = o.z - s.center.z, b = ox * d.x + oy * d.y + oz * d.z, c = ox * ox + oy * oy + oz * oz - s.radius * s.radius, h = b * b - c;
  if (h < 0) return null; const t = -b - Math.sqrt(h); return t > 0.5 ? t : null;
}
export const REGION_FAUNA = id => SPECIES.filter(s => s.r[id]).sort((a, b) => b.r[id] - a.r[id]);
