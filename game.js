// Backcountry — open-world voxel overlanding, hunting, fishing and camping in Utah-style country.
// Models come from assets.json, built in Blender by blender/build_voxels.py.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Human, loadHuman, gltfJsonToGlb } from './human.js';
import { OPTIONS as WARDROBE, SUGGEST } from './blocky.js';
import { Post } from './post.js';
import { Minigames } from './minigames.js';
import { Fauna, SPECIES as FSPECIES, SP as FSP } from './fauna.js';
import { FLORA, buildFlora } from './flora.js';
import { GUNS, GUN_ORDER, AMMO, gunGeo } from './guns.js';
import { outfit as gearOutfit, itemStats, traits as gearTraits, BY_ID as GEAR_BY_ID, SLOTS as GEAR_SLOTS } from './gear.js';
import { Career, cal, seasonMix, GAME as HUNT_RULES, SKILLS } from './career.js';
import { Survival } from './survival.js';
import { Dogs, BREEDS } from './dogs.js';
import { Photo, CHALLENGES as PHOTO_CH } from './photo.js';
import { Phone } from './phone.js';
import { makeBuilding, buildingMaterials } from './buildings.js';
import { Coop } from './coop.js';
import { Dialog } from './dlg.js';
import { Town } from './town.js';
import { Hazards } from './hazards.js';
import { River } from './river.js';
import { Horses } from './horses.js';
import { Land } from './land.js';
import { PadNav } from './padnav.js';
import { encodeSave, decodeSave, shareFile, copyText } from './transfer.js';
import { HuntFX } from './huntfx.js';
import { Guide } from './guide.js';
import { Extras, ROCKS as XT_ROCKS } from './extras.js';
import { VOICES as FVOICES } from './fauna.js';
let MG = null, FA = null;

{
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const rand = (a, b) => a + Math.random() * (b - a);
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const isTouch = matchMedia('(pointer:coarse)').matches;

// ============================================================ settings & state
const SAVE_KEY = 'backcountry-save-v1', SET_KEY = 'backcountry-settings-v2';
const settings = { pixel: 0, gfx: isTouch ? 'medium' : 'high', view: isTouch ? 0 : 1, shadows: true, battery: false, autoRes: isTouch, replay: 'kills', text: 'normal', vol: 0.7, sens: 1, invertY: false, cam: 'iso' };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SET_KEY) || '{}')); } catch (e) {}
document.body.classList.toggle('bigtext', settings.text === 'large');
const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {} };

const DAY_SECONDS = 720;          // one in-game day = 12 real minutes
const WATER = 4;
let ROAD_OK = false;
const CH = 32;                    // chunk size in blocks (1 block = 1 m)

// ---------------------------------------------------------------- rigs: chassis & the parts catalogue
// Animals at life size: a mule deer stands ~1 m at the shoulder, a bull elk ~1.5 m, a bighorn ~0.95 m.
const ANIM_S = { deer: 0.78, elk: 1.15, bighorn: 0.74 };
// Vehicles at life size: the pickup is ~5.4 m long, the two-door ~4.2 m, the expedition truck ~7 m.
// Rigs are modelled at real size in Blender (blender/build_cars.py -> cars.json). Each one follows a real
// overland truck; the names are our own. stock: parts that roll out of the factory fitted (and owned).
const RIG_K = {};
const CHASSIS = {
  ridgeback: { name: "Ridgeback '92 half-ton", real: 'Early-90s full-size pickup', price: 0, mass: 1.0, power: 6.4, top: 18, tire: 0.8, clear: 0.3, fuel: 100, burn: 1 / 45, cam: 9.5, paint: '#c49a5a', desc: 'A dependable regular-cab long-bed 4x4. Room for every upgrade.' },
  trailrunner: { name: 'Trailrunner SR5 (2000)', real: 'Third-generation mid-size SUV', price: 3800, mass: 0.78, power: 5.9, top: 19, tire: 0.78, clear: 0.27, fuel: 70, burn: 1 / 58, cam: 8.5, paint: '#4d6152', desc: 'The legendary turn-of-the-century mid-size: independent front, coil rear, never dies. Fits down every trail.' },
  juniper: { name: "Juniper '69 two-door", real: 'Classic early compact 4x4', price: 4600, mass: 0.62, power: 5.0, top: 17, tire: 0.76, clear: 0.3, fuel: 60, burn: 1 / 60, cam: 8, paint: '#3f6a46', desc: 'Short, light and narrow. Floats over powder and squeezes between trees. White hardtop.' },
  quattro: { name: 'Ur-Rallye coupé (1983)', real: 'Early-80s turbo AWD rally coupé', price: 8200, mass: 0.62, power: 7.4, top: 27, tire: 0.64, clear: 0.17, fuel: 90, burn: 1 / 50, cam: 8, paint: '#a2262a', desc: 'Five-cylinder turbo, permanent AWD. Untouchable on gravel and snow; hopeless in deep mud. Lift it for a safari build.' },
  cruiser80: { name: 'Kanto Cruiser 80', real: '90s full-size solid-axle wagon', price: 9800, mass: 1.12, power: 6.7, top: 18, tire: 0.8, clear: 0.29, fuel: 95, burn: 1 / 40, cam: 9.5, paint: '#33473a', stock: { diff: 'rear' }, desc: 'Solid axles both ends, full-time 4WD and a factory rear locker. Heavy, comfortable, unstoppable.' },
  defender: { name: 'Highland 110', real: 'Long-wheelbase alloy utility wagon', price: 10500, mass: 1.0, power: 5.6, top: 16, tire: 0.8, clear: 0.3, fuel: 75, burn: 1 / 45, cam: 9.5, paint: '#5a6e7a', stock: { sway: 'disc' }, desc: 'Coil springs with enormous articulation, alloy panels, spare on the door and a white roof.' },
  cruiser70: { name: 'Kanto 70 tray-back', real: 'Single-cab solid-axle work ute', price: 12500, mass: 1.15, power: 6.9, top: 17, tire: 0.8, clear: 0.31, fuel: 130, burn: 1 / 36, cam: 10, paint: '#d6d1c2', stock: { tank: 'aux', rbump: 'steel' }, desc: 'The outback workhorse: V8 diesel, steel tray, steel bumper and a long-range tank. Goes 1,000 km between fuel stops.' },
  gwagen: { name: 'Geländer 300 GD', real: 'Square military-derived wagon', price: 14500, mass: 1.06, power: 6.2, top: 16, tire: 0.78, clear: 0.3, fuel: 95, burn: 1 / 42, cam: 9.5, paint: '#4a5340', stock: { diff: 'full' }, desc: 'Built like a safe, with three factory lockers. Flat glass, exposed hinges, a spare on the back.' },
  basin: { name: 'Basin expedition truck', real: 'Cab-forward 4x4 camper truck', price: 16500, mass: 1.8, power: 9, top: 14, tire: 1.06, clear: 0.46, fuel: 180, burn: 1 / 28, cam: 12.5, paint: '#b4532a', stock: { roof: 'tent' }, desc: 'A rolling base camp. Crushes rock, sleeps anywhere, but sinks fast in mud and powder.' },
};
// Every slot holds exactly one option. The first option of each slot is what a rig ships with.
const GARAGE_CATS = [
  ['wheels', 'Wheels & tyres'], ['susp', 'Suspension'], ['armor', 'Bumpers & armour'], ['recovery', 'Winch & recovery'],
  ['body', 'Body kit, roof & lights'], ['drive', 'Engine & drivetrain'], ['paint', 'Paint'], ['rigs', 'Your rigs'],
];
const SLOTS = [
  { id: 'tread', cat: 'wheels', name: 'Tyre tread', opts: [
    { id: 'at', name: 'All-terrain', price: 0, mud: 0.3, snow: 0.3, sand: 0.3, road: 1, desc: 'Good at everything, great at nothing.' },
    { id: 'rt', name: 'Rugged-terrain hybrid', price: 550, mud: 0.45, snow: 0.38, sand: 0.35, road: 1, desc: 'A little more bite, still quiet on the highway.' },
    { id: 'mt', name: 'Mud-terrain', price: 850, mud: 0.78, snow: 0.32, sand: 0.3, road: 0.95, desc: 'Big open lugs that clean themselves in mud.' },
    { id: 'snow', name: 'Studded winter', price: 700, mud: 0.2, snow: 0.85, sand: 0.25, road: 0.97, desc: 'Siped and studded for powder and ice.' },
    { id: 'sand', name: 'Sand paddles', price: 900, mud: 0.35, snow: 0.5, sand: 0.95, road: 0.85, rock: 0.7, desc: 'Scoops dunes and salt. Slips on bare rock.' }] },
  { id: 'size', cat: 'wheels', name: 'Tyre size', opts: [
    { id: 'stock', name: 'Stock size', price: 0, add: 0, need: 0 },
    { id: 't33', name: '33-inch', price: 700, add: 0.05, need: 0, desc: 'Fits without a lift.' },
    { id: 't35', name: '35-inch', price: 1200, add: 0.11, need: 1, desc: 'Needs at least a 2-inch level.' },
    { id: 't37', name: '37-inch', price: 1800, add: 0.16, need: 2, desc: 'Needs a 3.5-inch lift.' },
    { id: 't40', name: '40-inch', price: 2800, add: 0.24, need: 3, desc: 'Monster flotation. Needs the 6-inch long-arm.' }] },
  { id: 'rim', cat: 'wheels', name: 'Wheels', opts: [
    { id: 'steel', name: 'Steel wheels', price: 0, mass: 0.02 },
    { id: 'alloy', name: 'Forged alloys', price: 600, mass: -0.02, desc: 'Lighter: a touch quicker everywhere.' },
    { id: 'bead', name: 'Beadlocks', price: 1100, mass: 0, desc: 'Clamp the tyre bead so you can air down to 8 psi.' }] },
  { id: 'lift', cat: 'susp', name: 'Lift kit', opts: [
    { id: 'l0', name: 'Stock height', price: 0, h: 0, rank: 0 },
    { id: 'l2', name: '2-inch leveling kit', price: 600, h: 0.06, rank: 1, desc: 'Levels the rake. Clears 35s.' },
    { id: 'l35', name: '3.5-inch lift', price: 1600, h: 0.12, rank: 2, desc: 'New springs and arms. Clears 37s.' },
    { id: 'l6', name: '6-inch long-arm lift', price: 3400, h: 0.22, rank: 3, desc: 'Huge clearance and travel. Clears 40s.' }] },
  { id: 'shocks', cat: 'susp', name: 'Shocks', opts: [
    { id: 'stock', name: 'Stock shocks', price: 0, travel: 0.22, damp: 8, rough: 0 },
    { id: 'mono', name: 'Monotube shocks', price: 650, travel: 0.3, damp: 11, rough: 0.15, desc: 'Better control on washboard.' },
    { id: 'coil', name: 'Remote-reservoir coilovers', price: 1900, travel: 0.42, damp: 14, rough: 0.35, desc: 'Long travel. Keeps tyres on the ground at speed.' }] },
  { id: 'sway', cat: 'susp', name: 'Sway bars', opts: [
    { id: 'stock', name: 'Fixed sway bars', price: 0, art: 0 },
    { id: 'disc', name: 'Sway-bar disconnects', price: 450, art: 0.16, desc: 'More articulation when crawling slowly: wheels stay planted.' }] },
  { id: 'fbump', cat: 'armor', name: 'Front bumper', opts: [
    { id: 'stock', name: 'Stock bumper', price: 0, armor: 0, model: null },
    { id: 'steel', name: 'Steel winch bumper', price: 900, armor: 0.3, mass: 0.04, model: 'bumper_steel', desc: 'Plate steel with recovery points. Holds a winch.' },
    { id: 'bull', name: 'Bull-bar bumper', price: 1250, armor: 0.42, mass: 0.06, model: 'bullbar', desc: 'Grille guard for brush and wildlife. Holds a winch.' },
    { id: 'stinger', name: 'Stinger bumper', price: 1050, armor: 0.36, mass: 0.05, model: 'stinger', desc: 'The hoop stops you nosing into ledges. Holds a winch.' }] },
  { id: 'rbump', cat: 'armor', name: 'Rear bumper', opts: [
    { id: 'stock', name: 'Stock bumper', price: 0, armor: 0, model: null },
    { id: 'steel', name: 'Steel rear bumper', price: 700, armor: 0.15, mass: 0.03, model: 'rear_bumper' },
    { id: 'carrier', name: 'Swing-out tyre carrier', price: 1300, armor: 0.15, mass: 0.06, cans: 1, model: 'tire_carrier', desc: 'Spare tyre and a jerry can holder (+1 can).' }] },
  { id: 'sliders', cat: 'armor', name: 'Rock sliders', opts: [
    { id: 'none', name: 'None', price: 0, armor: 0 },
    { id: 'tube', name: 'Tube rock sliders', price: 800, armor: 0.2, mass: 0.03, desc: 'Protect the rockers when you drag over ledges.' }] },
  { id: 'skid', cat: 'armor', name: 'Skid plates', opts: [
    { id: 'none', name: 'None', price: 0, armor: 0 },
    { id: 'steel', name: 'Steel skid plates', price: 650, armor: 0.2, mass: 0.03, desc: 'Belly armour: scrape over rock without damage.' }] },
  { id: 'winch', cat: 'recovery', name: 'Winch', opts: [
    { id: 'none', name: 'No winch', price: 0 },
    { id: 'w95', name: '9,500 lb steel-cable winch', price: 950, pull: 3.4, line: 25, mass: 0.03, model: 'winch_steel', desc: '25 m line. Enough for light rigs.' },
    { id: 'w12', name: '12,000 lb synthetic winch', price: 1700, pull: 4.8, line: 35, mass: 0.025, model: 'winch_syn', desc: '35 m of light synthetic rope.' },
    { id: 'w16', name: '16,500 lb hydraulic winch', price: 3200, pull: 7, line: 45, mass: 0.05, model: 'winch_hyd', desc: '45 m line. Drags a buried expedition truck out.' }] },
  { id: 'boards', cat: 'recovery', name: 'Traction boards', opts: [
    { id: 'none', name: 'None', price: 0 },
    { id: 'boards', name: 'Traction boards', price: 250, desc: 'Lay them under your tyres when stuck. Rides on a roof rack.' }] },
  { id: 'comp', cat: 'recovery', name: 'Air compressor', opts: [
    { id: 'none', name: 'None', price: 0 },
    { id: 'comp', name: 'On-board compressor', price: 450, desc: 'Air back up anywhere after airing down.' }] },
  { id: 'kit', cat: 'body', name: 'Body kit', opts: [
    { id: 'stock', name: 'Stock body', price: 0 },
    { id: 'trail', name: 'Trail kit', price: 600, armor: 0.08, desc: 'Bolt-on fender flares cover bigger tyres.' },
    { id: 'pre', name: 'Desert prerunner kit', price: 2400, mass: -0.03, desc: 'Wide fibreglass fenders (and a bed cage on pickups). Stable at speed.' },
    { id: 'exp', name: 'Expedition kit', price: 2000, mass: 0.06, cans: 1, armor: 0.05, desc: 'Side storage boxes: +1 jerry can and spare parts.' }] },
  { id: 'roof', cat: 'body', name: 'Roof', opts: [
    { id: 'none', name: 'Bare roof', price: 0 },
    { id: 'rack', name: 'Flat roof rack', price: 500, mass: 0.02, desc: 'Carries traction boards.' },
    { id: 'basket', name: 'Roof basket', price: 800, mass: 0.04, cans: 2, desc: 'Two jerry cans (+2) and your gear.' },
    { id: 'tent', name: 'Rooftop tent', price: 1300, mass: 0.05, desc: 'Sleep anywhere your rig is parked.' }] },
  { id: 'lights', cat: 'body', name: 'Lights', opts: [
    { id: 'none', name: 'Stock headlights', price: 0 },
    { id: 'bar', name: 'LED light bar', price: 400, desc: 'Turns night into day.' },
    { id: 'full', name: 'Light bar + ditch lights', price: 650, desc: 'Lights up the trail edges too.' }] },
  { id: 'engine', cat: 'drive', name: 'Engine', opts: [
    { id: 'stock', name: 'Stock engine', price: 0, p: 1, burn: 1 },
    { id: 'tune', name: 'Performance tune', price: 2200, p: 1.2, burn: 1.05, desc: '+20% power.' },
    { id: 'sc', name: 'Supercharger', price: 5200, p: 1.45, burn: 1.25, desc: '+45% power. Thirsty.' }] },
  { id: 'gears', cat: 'drive', name: 'Axle gears', opts: [
    { id: 'stock', name: 'Stock gears', price: 0 },
    { id: 'regear', name: 'Re-geared axles', price: 1400, desc: 'Gets back the torque that big tyres steal.' }] },
  { id: 'diff', cat: 'drive', name: 'Differentials', opts: [
    { id: 'open', name: 'Open diffs', price: 0, lock: 0 },
    { id: 'rear', name: 'Rear locker', price: 900, lock: 1, desc: 'Both rear wheels drive together (K / D-pad left).' },
    { id: 'full', name: 'Front & rear lockers', price: 1800, lock: 2, desc: 'All four wheels pull together.' }] },
  { id: 'intake', cat: 'drive', name: 'Air intake', opts: [
    { id: 'stock', name: 'Stock intake', price: 0, ford: 0.8 },
    { id: 'snorkel', name: 'Snorkel', price: 500, ford: 1.5, desc: 'Ford almost twice as deep.' }] },
  { id: 'tank', cat: 'drive', name: 'Fuel tank', opts: [
    { id: 'stock', name: 'Stock tank', price: 0, k: 1 },
    { id: 'aux', name: 'Auxiliary tank', price: 700, k: 1.4, mass: 0.02, desc: '+40% fuel.' },
    { id: 'dual', name: 'Dual long-range tanks', price: 1500, k: 1.8, mass: 0.04, desc: '+80% fuel.' }] },
];
const SLOT = Object.fromEntries(SLOTS.map(s => [s.id, s]));
const PAINTS = [['Sandstone', '#c49a5a'], ['Forest', '#3f6a46'], ['Desert red', '#b4532a'], ['Glacier', '#d8e4ea'], ['Blaze', '#ff7a1a'], ['Slate', '#4a5560'], ['Sky', '#5a8fc0'], ['Bone', '#e6dccb'], ['Black', '#262626'], ['Sage', '#8e9876'], ['Mustard', '#d4a72c'], ['Teal', '#2f8a86'], ['Plum', '#6a3a5a'], ['Rust', '#8a4a2a']];
const ACCENTS = [['Black', '#262626'], ['Gunmetal', '#4a4f55'], ['Tan', '#b89a6a'], ['Bronze', '#8a6a3a'], ['Red', '#a02a20'], ['White', '#e8e8e8'], ['Olive', '#5a6040'], ['Body colour', 'body']];
const RIMS = [['Black', '#2a2a2a'], ['Bronze', '#9a7440'], ['Silver', '#b8b8b8'], ['Gunmetal', '#4a4f55'], ['Red', '#b03028'], ['White', '#e8e8e8'], ['Gold', '#d4a72c'], ['Body colour', 'body']];
const opt = (slot, c) => SLOT[slot].opts.find(o => o.id === c.parts[slot]) || SLOT[slot].opts[0];
const AIR = { road: { name: 'Road pressure (35 psi)', float: 1, soft: 0, top: 1, roll: 0 }, trail: { name: 'Aired down (18 psi)', float: 0.82, soft: 0.1, top: 0.75, roll: 0.05 }, low: { name: 'Aired way down (8 psi)', float: 0.66, soft: 0.2, top: 0.5, roll: 0.12 } };
function defaultCfg(id) {
  const parts = {}, bought = {}; for (const s of SLOTS) parts[s.id] = s.opts[0].id;
  for (const [k, v] of Object.entries(CHASSIS[id].stock || {})) { parts[k] = v; bought[k + '.' + v] = 1; }
  return { paint: CHASSIS[id].paint, accent: '#262626', rim: '#2a2a2a', parts, bought, fuel: CHASSIS[id].fuel, dirt: 0, cond: 100, air: 'road', low: false, lock: false };
}

function newState() {
  return {
    v: 4, day: 1, time: 7.5, cash: 800, guide: { i: 0, b: null, on: true }, earned: 0, gear: {}, closet: {}, orders: [],
    p: { x: 6.5, z: 12.5, y: 20, face: Math.PI },
    camYaw: Math.PI * 0.75, camPitch: -0.25,
    veh: { x: 14, z: 9, h: Math.PI * 0.5 },
    inTruck: false, onTower: false,
    hunger: 85, warmth: 100,
    tool: 0, guns: { own: ['r3006'], cur: 'r3006', mag: { r3006: 4 }, ammo: { '3006': 24 } },
    inv: { venison: 0, cookedVenison: 0, fish: [], cookedFish: 0, hides: 0, antlers: 0, jerry: 1, gold: 0, draws: 10 },
    log: { deer: 0, elk: 0, bighorn: 0, fish: {}, shots: 0, hits: 0, km: 0, recoveries: 0 },
    found: {}, opened: {}, regions: {}, camp: null, mineLooted: false, trophies: [],
    optics: { scope: 's4', binos: 'b8', own: { iron: 1, s4: 1, b8: 1 }, zi: {} },
    wx: { type: 'clear', t: 150 }, wet: 0, snowExtra: 0,
    garage: { active: 'ridgeback', owned: { ridgeback: defaultCfg('ridgeback') } },
    look: defaultLook(),
  };
}
let S = newState();
const cfg = () => S.garage.owned[S.garage.active];

// ============================================================ noise
function hash(x, z, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, z, s) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash(xi, zi, s), b = hash(xi + 1, zi, s), c = hash(xi, zi + 1, s), d = hash(xi + 1, zi + 1, s);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
function fbm(x, z, o, s) {
  let t = 0, a = 1, f = 1, n = 0;
  for (let i = 0; i < o; i++) { t += vnoise(x * f, z * f, s + i * 17) * a; n += a; a *= 0.5; f *= 2.03; }
  return t / n;
}

// ============================================================ world: biomes, regions, areas
// A fictional territory laid out like Utah (north is -z): salt flats out west-northwest, high mountains
// up north, Juniper Basin in the middle, red-rock canyon country to the south-east and the Silver Reef
// sandstone hills in the south-west. Each region owns its biome, so snow country and desert stay apart.
// Each region is its own map, kilometres from the others: you only get between them by hauling the rig
// (the world map). mx/mz/mr place it on the territory map; x/z/r are its real centre and playable radius.
const SALT = { x: -6000, z: -2500, r: 680 };
const saltK = (x, z) => smooth((1 - Math.hypot(x - SALT.x, z - SALT.z) / SALT.r) / 0.3);
const REGIONS = [
  { id: 'basin', name: 'Juniper Basin', x: 0, z: 0, r: 170, bio: 0, snow: 230, kind: 'Sagebrush & juniper', blurb: 'Rolling sagebrush plains, juniper hills and a big reservoir, ringed by distant ranges.', climate: 'Mild. Summer storms, rare snow.' },
  { id: 'wasatch', name: 'Elkhorn High Country', x: -70, z: -275, r: 210, bio: -0.95, snow: 0, kind: 'Alpine · snow country', blurb: 'Deep powder, granite peaks over 500 m, aspen groves and elk meadows.', climate: 'Cold. Heavy snow, alpine storms.' },
  { id: 'salt', name: 'Whitewater Salt Flats', x: -440, z: -240, r: 230, bio: 0.42, snow: 300, kind: 'Salt desert', blurb: 'Endless white to the horizon under bare desert ranges. Fast when dry, a bog when it rains.', climate: 'Dry heat. Rare downpours flood the flats.' },
  { id: 'redcanyon', name: 'Red Canyon Country', x: 255, z: 235, r: 210, bio: 0.95, snow: 330, kind: 'Red-rock desert', blurb: 'Towering mesas, slickrock, arches, hoodoos and deep canyons.', climate: 'Hot and dry. Flash-flood thunderstorms.' },
  { id: 'home', name: 'Cedar Hollow', x: 150, z: -120, r: 62, bio: -0.15, snow: 420, kind: 'Your homestead', blurb: 'Your cabin, workshop and trophy wall at the end of a gravel road, in a quiet hollow of pines and meadow.', climate: 'Mild mountain valley.' },
  { id: 'silver', name: 'Silver Reef Hills', x: -290, z: 260, r: 180, bio: 0.62, snow: 300, kind: 'Sandstone desert hills', blurb: 'Old silver claims and ghost towns among tilted sandstone reefs.', climate: 'Warm desert. Clear most days.' },
];
const RAMP = { home: 120, basin: 170, wasatch: 180, salt: 150, redcanyon: 70, silver: 90 };
const REGION_AT = { home: [6000, -4500, 560], basin: [0, 0, 950], wasatch: [0, -6000, 1050], salt: [-6000, -2500, 1100], redcanyon: [6000, 4000, 1000], silver: [-6000, 4500, 900] };
const SPREAD = 2.7; // landmarks spread out over the much bigger maps
const OLD_R = { wasatch: [-190, -175], salt: [-430, 330], redcanyon: [210, 200], silver: [255, -200] };
function regionAt(x, z) { let best = REGIONS[0], bd = 1e18; for (const R of REGIONS) { const d = (x - R.x) ** 2 + (z - R.z) ** 2; if (d < bd) { bd = d; best = R; } } return best; }
const biome = (x, z) => clamp(regionAt(x, z).bio + fbm(x * 0.006, z * 0.006, 2, 71) * 0.1, -1, 1);
const BIOME_NAME = b => b > 0.27 ? 'desert' : b < -0.25 ? 'alpine' : 'pinyon-juniper';
const LAKES = [{ x: 64, z: -58, r: 30 }, { x: 178, z: -138, r: 9 }, { x: -70, z: 92, r: 24 }, { x: 205, z: 105, r: 34 }, { x: 20, z: -195, r: 24 }];
// kinds: outpost (trade, sleep, fuel; garage: true adds a shed), dock, tower, mine, spring, meadow, arch, ruin, glyph, cairn, cache, sign
const AREAS = [
  { id: 'hq', region: 'basin', kind: 'outpost', garage: true, name: 'Juniper Basin ranger station', x: 0, z: 0, flat: 18, clear: 26, model: 'cabin', desc: 'Home base: garage, trading counter, fuel and bunks.' },
  { id: 'dock', region: 'basin', kind: 'dock', name: 'Juniper Reservoir dock', x: 64, z: -58, model: 'dock', cash: 120, desc: 'Deep water off the end of the dock. Tiger trout cruise here.' },
  { id: 'homestead', region: 'basin', kind: 'ruin', name: 'Ashby homestead', x: -45, z: 45, flat: 8, clear: 12, model: 'ruin', cash: 150, desc: 'A settler cabin, its roof long gone.' },
  { id: 'town', region: 'basin', kind: 'town', name: 'Juniper Flats', x: 55, z: 55, flat: 72, clear: 82, desc: 'A small town: diner, hardware, saloon, meat processor, taxidermist, land office, livery and rodeo grounds.' },
  { id: 'basin_cairn', region: 'basin', kind: 'cairn', name: 'Basin overlook', x: 100, z: 20, flat: 3, clear: 5, model: 'cairn', cash: 100, desc: 'A rock cairn marks the view over the basin.' },
  { id: 'basin_cache', region: 'basin', kind: 'cache', name: "Sheepherder's cache", x: 28, z: -112, flat: 3, clear: 5, model: 'crate', cash: 300, item: 'jerry', desc: 'A weathered crate wedged under the junipers.' },
  { id: 'lodge', region: 'wasatch', kind: 'outpost', name: 'Timberline lodge', x: -185, z: -110, flat: 14, clear: 22, model: 'cabin', desc: 'Warm bunks, fuel and a trading counter up in the snow.' },
  { id: 'tower', region: 'wasatch', kind: 'tower', name: 'Granite Peak lookout', x: -150, z: -165, flat: 7, clear: 12, model: 'tower', rot: 0.3, cash: 200, desc: 'Climb for the view: it charts every landmark and spots game.' },
  { id: 'spring', region: 'wasatch', kind: 'spring', name: 'Steam Hollow hot spring', x: -235, z: -55, flat: 11, clear: 14, pool: 4.5, cash: 150, desc: 'Warm water all year, even in snow. Soak to beat the cold.' },
  { id: 'meadow', region: 'wasatch', kind: 'meadow', name: 'Aspen elk meadow', x: -70, z: -235, flat: 38, clear: 46, model: 'sign', rot: -0.6, cash: 150, desc: 'High open grass where elk herds come to graze.' },
  { id: 'snowcabin', region: 'wasatch', kind: 'ruin', name: "Snowbound miner's cabin", x: -265, z: -205, flat: 8, clear: 12, model: 'ruin', cash: 200, desc: 'Half-buried in drifts. Someone wintered here once.' },
  { id: 'wasatch_cache', region: 'wasatch', kind: 'cache', name: 'Avalanche hut cache', x: -205, z: -265, flat: 3, clear: 5, model: 'crate', cash: 450, item: 'ammo', desc: 'Emergency supplies for snowbound travellers.' },
  { id: 'slickrock', region: 'redcanyon', kind: 'outpost', garage: true, name: 'Slickrock outpost', x: 140, z: 150, flat: 18, clear: 26, model: 'cabin', desc: 'Desert garage, fuel and trading post.' },
  { id: 'arch', region: 'redcanyon', kind: 'arch', name: 'Sandstone Arch', x: 200, z: 195, flat: 18, clear: 24, model: 'arch', rot: 0.5, cash: 250, desc: 'A great red-rock arch. Desert bighorn sheep roam the slickrock.' },
  { id: 'glyph', region: 'redcanyon', kind: 'glyph', name: 'Bighorn petroglyph panel', x: 245, z: 115, flat: 7, clear: 10, model: 'glyph', rot: 0.4, cash: 250, desc: 'Figures pecked into the desert varnish long ago.' },
  { id: 'hoodoo_cairn', region: 'redcanyon', kind: 'cairn', name: 'Hoodoo overlook', x: 265, z: 255, flat: 3, clear: 5, model: 'cairn', cash: 120, desc: 'A forest of stone goblins below.' },
  { id: 'canyon_cache', region: 'redcanyon', kind: 'cache', name: "River runner's cache", x: 120, z: 255, flat: 3, clear: 5, model: 'crate', cash: 400, item: 'ammo', desc: 'Stashed above the high-water line.' },
  { id: 'mine', region: 'silver', kind: 'mine', name: 'Old Silver King mine', x: 212, z: -168, flat: 10, clear: 14, model: 'mine', cash: 150, desc: 'An abandoned silver claim. Something still glints in the cart.' },
  { id: 'ghost1', region: 'silver', kind: 'ruin', name: 'Silver Reef ghost town', x: 285, z: -235, flat: 8, clear: 12, model: 'ruin', cash: 250, desc: 'A main street of empty foundations.' },
  { id: 'ghost2', region: 'silver', kind: 'ruin', name: 'Assay office ruin', x: 305, z: -190, flat: 8, clear: 12, model: 'ruin', rot: 1.2, cash: 150, desc: 'Where the ore was weighed and the dreams were priced.' },
  { id: 'silver_cache', region: 'silver', kind: 'cache', name: "Prospector's cache", x: 250, z: -110, flat: 3, clear: 5, model: 'crate', cash: 350, item: 'silver', desc: 'Pried open long ago. Or was it?' },
  { id: 'home', region: 'home', kind: 'home', garage: true, name: 'Cedar Hollow homestead', x: 150, z: -120, flat: 34, clear: 44, desc: 'Your cabin, workshop and trophy wall.' },
  { id: 'home_gate', region: 'home', kind: 'gate', name: 'Cedar Hollow gate', x: 150, z: -64, flat: 6, clear: 9, desc: 'The road out. Pick a region on the world map; the rig rides the trailer.' },
  { id: 'saltpost', region: 'salt', kind: 'outpost', name: 'Salt flats station', x: -360, z: 285, flat: 14, clear: 22, model: 'cabin', desc: 'Last fuel before the white.' },
  { id: 'speedmark', region: 'salt', kind: 'sign', name: 'Speed course marker', x: -450, z: 335, flat: 3, clear: 5, model: 'sign', cash: 200, desc: 'Measured mile for land-speed runs. Open her up.' },
  { id: 'salt_cache', region: 'salt', kind: 'cache', name: 'Land-speed crew cache', x: -505, z: 390, flat: 3, clear: 5, model: 'crate', cash: 500, item: 'jerry', desc: 'Left behind by a racing crew.' },
];
for (const A of AREAS) { const o = OLD_R[A.region], R = REGIONS.find(r => r.id === A.region); if (o) { A.x += R.x - o[0]; A.z += R.z - o[1]; } }
// move every region to its own spot and spread its landmarks out over the bigger land
for (const R of REGIONS) { R.mx = R.x; R.mz = R.z; R.mr = R.r; R.dr = R.r * 0.72; R.ramp = RAMP[R.id]; [R.x, R.z, R.r] = REGION_AT[R.id]; }
for (const A of AREAS) { const R = REGIONS.find(r => r.id === A.region); A.x = R.x + (A.x - R.mx) * SPREAD; A.z = R.z + (A.z - R.mz) * SPREAD; }
for (const L of LAKES) { let R = REGIONS[0], bd = 1e18; for (const Q of REGIONS) { const d = (L.x - Q.mx) ** 2 + (L.z - Q.mz) ** 2; if (d < bd) { bd = d; R = Q; } } L.x = R.x + (L.x - R.mx) * SPREAD; L.z = R.z + (L.z - R.mz) * SPREAD; L.r *= 2.2; }
// map <-> world for the territory map
const toMap = (x, z) => { const R = regionAt(x, z), k = R.dr / R.r; return [R.mx + (x - R.x) * k, R.mz + (z - R.z) * k]; };
const area = id => AREAS.find(a => a.id === id);

// ---- terrain: one generator per region
// ridged multifractal: sharp crests and soft valleys, each octave damped where the last was low
function ridged(x, z, o, s) {
  let t = 0, a = 0.5, f = 1, w = 1, n = 0;
  for (let i = 0; i < o; i++) { let v = 1 - Math.abs(vnoise(x * f, z * f, s + i * 31)); v *= v * w; w = clamp(v * 1.8, 0, 1); t += v * a; n += a; a *= 0.52; f *= 2.07; }
  return t / n;
}
// "open" ground: 0 along roads and around landmarks (they sit in valleys and on benches), rising to 1 in the wilds.
// A coarse 16 m distance field per region, filled in once the roads exist.
const OPEN_G = 16;
function openK(R, x, z) {
  const F = R.open; if (!F) return 1;
  const gx = (x - F.x0) / OPEN_G, gz = (z - F.z0) / OPEN_G;
  if (gx < 0 || gz < 0 || gx >= F.n - 1 || gz >= F.n - 1) return 1;
  const i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, d = F.d, n = F.n;
  const v = (d[j * n + i] * (1 - fx) + d[j * n + i + 1] * fx) * (1 - fz) + (d[(j + 1) * n + i] * (1 - fx) + d[(j + 1) * n + i + 1] * fx) * fz;
  return smooth((v - 26) / (R.ramp || 170));
}
const terrace = (t, sharp) => { const f = t - Math.floor(t); return Math.floor(t) + smooth((f - (1 - sharp)) / sharp); };
const GEN = {
  // a quiet hollow: soft meadow, a pond, pine-covered hills closing in, real mountains behind
  home(x, z, open, d) {
    let h = 10 + fbm(x * 0.005, z * 0.005, 3, 61) * 4 + fbm(x * 0.03, z * 0.03, 2, 63) * 0.8;
    const hills = smooth((d - 0.3) / 0.45) * (0.55 + fbm(x * 0.004, z * 0.004, 4, 62) * 0.6);
    return h + hills * 150 * (0.25 + 0.75 * open) + smooth((d - 0.6) / 0.3) * ridged(x * 0.004, z * 0.004, 4, 64) * 180 * open;
  },
  // broad sagebrush plain and juniper hills; the real mountains stand around the rim
  basin(x, z, open, d) {
    let h = 9 + fbm(x * 0.004, z * 0.004, 4, 11) * 6 + fbm(x * 0.02, z * 0.02, 3, 31) * 1.4;
    const hills = fbm(x * 0.0026 + 40, z * 0.0026 - 17, 4, 23);
    if (hills > 0.05) h += (hills - 0.05) * 140 * (0.3 + 0.7 * open);
    const rim = smooth((d - 0.5) / 0.32);
    if (rim > 0) h += rim * open * ridged(x * 0.0035 + 3, z * 0.0035, 5, 404) * 330;
    return h;
  },
  // big granite peaks between glacial valleys: valley floors at ~12 m, summits past 500 m
  wasatch(x, z, open, d) {
    const wx = x + fbm(x * 0.0015, z * 0.0015, 2, 501) * 260, wz = z + fbm(x * 0.0015 + 9, z * 0.0015, 2, 502) * 260;
    let h = 12 + fbm(x * 0.006, z * 0.006, 3, 503) * 5;
    const m = ridged(wx * 0.0021, wz * 0.0021, 6, 504), mass = 0.55 + 0.45 * smooth(fbm(x * 0.0009, z * 0.0009, 2, 505) + 0.5);
    h += Math.pow(m, 1.5) * 560 * mass * open;
    h += fbm(x * 0.03, z * 0.03, 2, 506) * 2.5 * (0.4 + open);
    return h;
  },
  // dead-flat salt pan out to the shimmering edge, bare desert ranges on every side
  salt(x, z, open, d) {
    let h = 9 + fbm(x * 0.005, z * 0.005, 3, 601) * 4;
    const isl = fbm(x * 0.004 + 3, z * 0.004, 3, 602);
    if (isl > 0.28) h += (isl - 0.28) * 160 * open;
    const rim = smooth((d - 0.62) / 0.25);
    if (rim > 0) h += rim * open * ridged(x * 0.003, z * 0.003 + 7, 5, 603) * 380;
    return h;
  },
  // stacked mesas with sheer cliff bands, buttes, and canyons cut down through them
  redcanyon(x, z, open, d) {
    const p = fbm(x * 0.0032, z * 0.0032, 4, 91) * 0.5 + 0.5, wob = fbm(x * 0.02, z * 0.02, 2, 92) * 0.06;
    const lv = terrace(clamp(p * 1.25 + wob - 0.12, 0, 2) * 3.2, 0.16);
    let h = 11 + lv * 34 * (0.25 + 0.75 * open) + fbm(x * 0.03, z * 0.03, 2, 93) * 1.2;
    const c = Math.abs(fbm(x * 0.0042 + 5, z * 0.0042, 3, 121));
    if (c < 0.07) h = lerp(h, 9, smooth((0.07 - c) / 0.035));
    const rim = smooth((d - 0.72) / 0.2);
    if (rim > 0) h += rim * open * (140 + ridged(x * 0.003, z * 0.003, 4, 124) * 260);
    return h;
  },
  // tilted sandstone reefs: long gentle backslopes, steep scarps
  silver(x, z, open, d) {
    const u = x * 0.82 + z * 0.57 + fbm(x * 0.002, z * 0.002, 2, 701) * 220, f = u / 150 - Math.floor(u / 150);
    const prof = f < 0.78 ? f / 0.78 : (1 - f) / 0.22, mask = smooth(fbm(x * 0.0018, z * 0.0018 + 11, 3, 702) + 0.35);
    let h = 10 + fbm(x * 0.005, z * 0.005, 3, 703) * 6 + Math.pow(prof, 1.6) * 60 * mask * open;
    const rim = smooth((d - 0.6) / 0.3);
    if (rim > 0) h += rim * open * ridged(x * 0.0032, z * 0.0032, 5, 704) * 300;
    return h;
  },
};
function baseH(x, z) {
  const R = regionAt(x, z), d = Math.hypot(x - R.x, z - R.z) / R.r;
  let open = openK(R, x, z);
  let rvK = 0, rv = 1;
  if (R.id === 'basin' || R.id === 'redcanyon' || R.id === 'wasatch') { // the river runs in a wide valley of its own
    rv = Math.abs(fbm(x * 0.0016 + 77, z * 0.0016 - 31, 3, 101));
    rvK = smooth((0.08 - rv) / 0.05); open *= 1 - rvK;
  }
  let h = GEN[R.id](x, z, open, d);
  // the edge of the map: a wall of high country you can climb toward but never cross
  const e = smooth((d - 0.86) / 0.16);
  if (e > 0) h += e * (200 + ridged(x * 0.004, z * 0.004, 4, 909) * 420);
  if (rv < 0.035) { const k = smooth((0.035 - rv) / 0.016); h = h * (1 - k) + (WATER - 2.2) * k; }
  for (const L of LAKES) { const dd = Math.hypot(x - L.x, z - L.z) / L.r; if (dd < 1.4) { const k = smooth((1.4 - dd) / 0.9); h = h * (1 - k) + (WATER - 3.5) * k; } }
  const sk = saltK(x, z); if (sk > 0) h = h * (1 - sk) + (WATER + 2.3) * sk;
  return h;
}
function heightF(x, z) {
  let h = baseH(x, z);
  for (const A of AREAS) {
    if (!A.flat) continue;
    const dx = x - A.x, dz = z - A.z; if (Math.abs(dx) > A.flat * 1.8 || Math.abs(dz) > A.flat * 1.8) continue;
    const d = Math.hypot(dx, dz);
    if (d < A.flat * 1.8) { const k = smooth((A.flat * 1.8 - d) / (A.flat * 0.8)); h = h * (1 - k) + A.h * k; }
    if (A.pool && d < A.pool) h = A.h - 1 + smooth((d - A.pool + 1.5) / 1.5);
  }
  if (h < WATER && ROAD_OK) { const rd = roadAt(Math.floor(x), Math.floor(z)); if (rd < 4) h = Math.max(h, lerp(WATER - 0.5, h, smooth((rd - 2) / 2))); } // shallow fords where tracks cross water
  return h;
}

// ============================================================ heights, chunks, scenery
const chunks = new Map();
const ck = (cx, cz) => cx * 100003 + cz;
const hCache = new Map();
// Smooth terrain: heights live on the corners of a 1 m grid and the ground between them is the
// same pair of triangles the chunk mesh draws, so feet, hooves and tyres sit exactly on it.
const CN = CH + 3; // a chunk keeps corner heights for -1..CH+1 (one extra ring for normals)
function vH(i, j) {
  const cx = Math.floor(i / CH), cz = Math.floor(j / CH), c = chunks.get(ck(cx, cz));
  if (c) return c.hv[(j - cz * CH + 1) * CN + (i - cx * CH + 1)];
  const k = i * 131071 + j;
  let v = hCache.get(k);
  if (v === undefined) { if (hCache.size > 200000) hCache.clear(); v = heightF(i, j); hCache.set(k, v); }
  return v;
}
function groundAt(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
  const cx = Math.floor(i / CH), cz = Math.floor(j / CH), c = chunks.get(ck(cx, cz));
  let h00, h10, h01, h11;
  if (c) { const o = (j - cz * CH + 1) * CN + (i - cx * CH + 1), a = c.hv; h00 = a[o]; h10 = a[o + 1]; h01 = a[o + CN]; h11 = a[o + CN + 1]; }
  else { h00 = vH(i, j); h10 = vH(i + 1, j); h01 = vH(i, j + 1); h11 = vH(i + 1, j + 1); }
  return fx > fz ? h00 + (h10 - h00) * fx + (h11 - h10) * fz : h00 + (h11 - h01) * fx + (h01 - h00) * fz;
}
// height at a cell's centre (what scenery and the minimap think of as "this square's height")
const colH = (i, j) => groundAt(i + 0.5, j + 0.5);
// rise over run of the ground between two points (used to stop walking/driving up cliffs)
const slopeTo = (x0, z0, x1, z1) => (groundAt(x1, z1) - groundAt(x0, z0)) / Math.max(0.05, Math.hypot(x1 - x0, z1 - z0));
let TOWN_AT = null; // set once the AREAS are placed
function areaNear(x, z) { for (const A of AREAS) if (A.clear && Math.abs(x - A.x) < A.clear && Math.abs(z - A.z) < A.clear && Math.hypot(x - A.x, z - A.z) < A.clear) return A; return null; }
let DOCK = null;
const dockNear = (x, z) => DOCK && Math.hypot(x - DOCK.x, z - DOCK.z) < 10;
const biomeCache = new Map();
function cellBiome(i, j) {
  const k = (i >> 3) * 70001 + (j >> 3); let b = biomeCache.get(k);
  if (b === undefined) { if (biomeCache.size > 60000) biomeCache.clear(); b = biome((i & ~7) + 4, (j & ~7) + 4); biomeCache.set(k, b); }
  return b;
}
const forest = (i, j) => fbm(i * 0.015, j * 0.015, 3, 41);
// Scenery that blocks movement: trunk radius (R), height (H) and what the winch calls it (NAME).
const TREE_R = {
  pine: 0.4, pine_b: 0.4, pine_snow: 0.4, pine_tall: 0.45, spruce_b: 0.45, spruce_snow: 0.45,
  aspen: 0.3, aspen_b: 0.3, aspen_gold: 0.3, aspen_gold_b: 0.3, juniper: 0.45, juniper_b: 0.45, pinyon: 0.45, snag: 0.3, stump: 0.35, log: 0,
  bush: 0, sage: 0, rabbitbrush: 0, manzanita: 0, cactus: 0,
  rock_a: 0.8, rock_s: 0.8, rock_b: 1.3, redrock_a: 0.8, redrock_b: 1.3, hoodoo: 1.3, hoodoo_tall: 1.3,
};
const TREE_H = {
  pine: 6, pine_b: 6, pine_snow: 6, pine_tall: 8, spruce_b: 7.8, spruce_snow: 8, aspen: 5.7, aspen_b: 4, aspen_gold: 5.7, aspen_gold_b: 4.5,
  juniper: 2.8, juniper_b: 3.2, pinyon: 3, snag: 4.5, stump: 0.6, log: 0.7, bush: 0.8, sage: 0.8, rabbitbrush: 1, manzanita: 0.8, cactus: 1.3,
  rock_a: 1, rock_s: 1.2, rock_b: 2, redrock_a: 1.2, redrock_b: 2, hoodoo: 5, hoodoo_tall: 7,
};
// Real-world sizes: the Blender models are scaled per kind so a ponderosa stands ~20 m, a spruce ~22 m, an aspen
// ~13 m, a Utah juniper ~4.5 m and a pinyon ~6 m next to a 1.75 m person (each tree then varies by ±25%).
// [horizontal, vertical] factors; collision radii and heights follow.
const TREE_K = {
  pine: [2.5, 3.2], pine_b: [2.5, 3.2], pine_snow: [2.5, 3.2], pine_tall: [1.9, 2.75], spruce_b: [1.9, 2.8], spruce_snow: [1.9, 2.75],
  aspen: [1.7, 2.35], aspen_b: [1.7, 2.6], aspen_gold: [1.7, 2.35], aspen_gold_b: [1.7, 2.45], juniper: [1.6, 1.6], juniper_b: [1.6, 1.45], pinyon: [1.8, 2.0],
  snag: [1.6, 2.6], log: [1.4, 1.2], bush: [1.3, 1.4], manzanita: [1.5, 1.6], hoodoo: [1.7, 2.1], hoodoo_tall: [1.7, 2.1],
};
for (const t in TREE_K) { TREE_H[t] *= TREE_K[t][1]; TREE_R[t] *= TREE_H[t] > 8 ? Math.sqrt(TREE_K[t][0]) : TREE_K[t][0]; }
const TREE_CR = {}; // crown radius (m) at scale 1, measured from the models at load
const TREE_NAME = { pine: 'ponderosa', pine_b: 'ponderosa', pine_snow: 'ponderosa', pine_tall: 'spruce', spruce_b: 'spruce', spruce_snow: 'spruce', aspen: 'aspen', aspen_b: 'aspen', aspen_gold: 'aspen', aspen_gold_b: 'aspen', juniper: 'juniper', juniper_b: 'juniper', pinyon: 'pinyon pine', snag: 'dead snag', stump: 'stump', rock_a: 'boulder', rock_s: 'boulder', rock_b: 'boulder', redrock_a: 'boulder', redrock_b: 'boulder', hoodoo: 'hoodoo', hoodoo_tall: 'hoodoo' };
const SWAY = new Set(['pine', 'pine_b', 'pine_snow', 'pine_tall', 'spruce_b', 'spruce_snow', 'aspen', 'aspen_b', 'aspen_gold', 'aspen_gold_b', 'juniper', 'juniper_b', 'pinyon', 'bush', 'sage', 'rabbitbrush', 'manzanita']);
for (const [k, f] of Object.entries(FLORA)) { TREE_R[k] = f.r; TREE_H[k] = f.h; TREE_NAME[k] = f.name; if (f.sway) SWAY.add(k); } // region plants (flora.js)

// ---- two-track dirt roads linking each region's landmarks (a minimum spanning tree that avoids lakes).
// Every region keeps its own road grid: distance from the nearest track, in 1/20 m steps.
const ROADS = [];
function roadAt(i, j) {
  const R = regionAt(i, j), G = R.roadG; if (!G) return 99;
  const x = i - G.x0, z = j - G.z0; if (x < 0 || z < 0 || x >= G.w || z >= G.w) return 99;
  return G.a[z * G.w + x] / 20;
}
(function buildRoads() {
  const lakeHit = (x, z) => LAKES.some(L => Math.hypot(x - L.x, z - L.z) < L.r * 1.1);
  for (const R of REGIONS) {
    const N = AREAS.filter(A => A.region === R.id && (A.kind !== 'cache' && A.kind !== 'sign' || A.id === 'speedmark'));
    const cost = (a, b) => { const d = Math.hypot(a.x - b.x, a.z - b.z); let wet = 0; for (let t = 0; t <= d; t += 6) if (lakeHit(lerp(a.x, b.x, t / d), lerp(a.z, b.z, t / d))) wet++; return d + wet * 80; };
    const inT = [N[0]], out = N.slice(1), pairs = [];
    while (out.length) {
      let best = null, bc = 1e9;
      for (const a of inT) for (const b of out) { if (Math.hypot(a.x - b.x, a.z - b.z) > bc) continue; const c = cost(a, b); if (c < bc) { bc = c; best = [a, b]; } }
      pairs.push(best); ROADS.push(best); inT.push(best[1]); out.splice(out.indexOf(best[1]), 1);
    }
    // the winding line each track follows
    const pts = [];
    for (const [a, b] of pairs) {
      const d = Math.hypot(a.x - b.x, a.z - b.z), nx = -(b.z - a.z) / d, nz = (b.x - a.x) / d, sd = hash(a.x | 0, b.z | 0, 5) * 50;
      for (let t = 0; t <= d; t += 0.5) {
        const k = t / d, w = fbm(t * 0.006 + sd, sd, 2, 17) * 60 * Math.sin(Math.PI * k) + Math.sin(t * 0.025 + sd) * 7 * Math.sin(Math.PI * k);
        pts.push(lerp(a.x, b.x, k) + nx * w, lerp(a.z, b.z, k) + nz * w);
      }
    }
    // road grid
    let mnx = 1e9, mnz = 1e9, mxx = -1e9, mxz = -1e9; for (let q = 0; q < pts.length; q += 2) { mnx = Math.min(mnx, pts[q]); mxx = Math.max(mxx, pts[q]); mnz = Math.min(mnz, pts[q + 1]); mxz = Math.max(mxz, pts[q + 1]); }
    if (!pts.length) { mnx = mxx = R.x; mnz = mxz = R.z; }
    const w = Math.ceil(Math.max(mxx - mnx, mxz - mnz)) + 16, G = { x0: Math.floor(mnx) - 8, z0: Math.floor(mnz) - 8, w, a: new Uint8Array(w * w).fill(255) };
    for (let q = 0; q < pts.length; q += 2) {
      const x = pts[q], z = pts[q + 1], x0 = Math.floor(x), z0 = Math.floor(z);
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
        const i = x0 + dx - G.x0, j = z0 + dz - G.z0; if (i < 0 || j < 0 || i >= w || j >= w) continue;
        const v = Math.min(255, Math.round(Math.hypot(x0 + dx + 0.5 - x, z0 + dz + 0.5 - z) * 20)), k = j * w + i;
        if (v < G.a[k]) G.a[k] = v;
      }
    }
    R.roadG = G;
    // open-ground field: distance to the nearest track or landmark pad, on a 16 m grid
    const n = Math.ceil(R.r * 2.2 / OPEN_G) + 1, F = { x0: R.x - (n - 1) * OPEN_G / 2, z0: R.z - (n - 1) * OPEN_G / 2, n, d: new Float32Array(n * n).fill(1e4) };
    const B = 32, bins = new Map(), put = (x, z, r) => { const k = Math.floor(x / B) * 7919 + Math.floor(z / B); let l = bins.get(k); if (!l) bins.set(k, l = []); l.push(x, z, r); };
    for (let q = 0; q < pts.length; q += 16) put(pts[q], pts[q + 1], 0);
    for (const A of AREAS) if (A.region === R.id) put(A.x, A.z, (A.flat || 4) * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = F.x0 + i * OPEN_G, z = F.z0 + j * OPEN_G, bx = Math.floor(x / B), bz = Math.floor(z / B);
      let best = 1e4;
      for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) { const l = bins.get((bx + dx) * 7919 + bz + dz); if (!l) continue; for (let q = 0; q < l.length; q += 3) { const dd = Math.hypot(l[q] - x, l[q + 1] - z) - l[q + 2]; if (dd < best) best = dd; } }
      F.d[j * n + i] = Math.max(0, best);
    }
    R.open = F;
  }
  ROAD_OK = true;
})();
for (const A of AREAS) if (A.flat) A.h = Math.max(WATER + 2, Math.floor(baseH(A.x, A.z)));
TOWN_AT = AREAS.find(A => A.id === 'town');

function sceneryAt(i, j, h) {
  if (h === undefined) h = colH(i, j);
  if (h <= WATER) return null;
  const r = hash(i, j, 77), b = cellBiome(i, j), desert = b > 0.27, alpine = b < -0.25;
  const sk = saltK(i, j);
  if (sk > 0.4) return null;
  if (roadAt(i, j) < 4.5) return null;
  const blocked = () => areaNear(i, j) || dockNear(i, j);
  const jx = (hash(i, j, 11) - 0.5) * 0.5, jz = (hash(i, j, 12) - 0.5) * 0.5, rot = hash(i, j, 7) * Math.PI * 2;
  const mk = (t, s) => blocked() ? null : { t, s, ox: jx, oz: jz, r: rot };
  const q = hash(i, j, 78), s = hash(i, j, 5), rid = regionAt(i, j).id;
  // the salt flats' fringe: only salt-tolerant greasewood and red pickleweed
  if (sk > 0.12) return r < 0.07 ? mk(q < 0.55 ? 'pickleweed' : 'greasewood', 0.8 + s * 0.5) : null;
  // the water's edge: cattails and willow, with cottonwoods a little way back (not up in the alpine)
  if (h <= WATER + 1.4) return r < 0.16 ? mk(q < 0.6 || alpine && q < 0.8 ? 'cattail' : (rid === 'wasatch' || rid === 'home' || rid === 'basin') ? 'willow' : 'cattail', 0.75 + s * 0.45) : null;
  if (h <= WATER + 5 && !alpine && rid !== 'salt' && r < 0.014) return mk('cottonwood', 0.75 + s * 0.4);
  if (rid === 'silver' && h > WATER + 1) { // the Mojave edge: Joshua trees over creosote flats
    const f2 = forest(i, j);
    if (r > 0.993) return mk(q < 0.5 ? 'redrock_a' : 'redrock_b', 0.6 + s * 0.9);
    if (r < 0.0045 + Math.max(0, -f2) * 0.006) return mk('joshua', 0.7 + s * 0.6);
    if (r < 0.0075 + Math.max(0, f2) * 0.02) return mk(q < 0.6 ? 'juniper' : 'pinyon', 0.7 + s * 0.4);
    if (r < 0.055) return mk(q < 0.6 ? 'creosote' : q < 0.82 ? 'blackbrush' : 'rabbitbrush', 0.7 + s * 0.6);
    if (r < 0.061) return mk('cholla', 0.8 + s * 0.5);
    if (r < 0.067) return mk('yucca', 0.8 + s * 0.5);
    if (r < 0.074) return mk('pricklypear', 0.8 + s * 0.6);
    return null;
  }
  if (desert) {
    const hz = fbm(i * 0.01, j * 0.01, 2, 444);
    if (r > 0.9965 && b > 0.8 && hz > 0.25) return mk(q < 0.5 ? 'hoodoo' : 'hoodoo_tall', 0.8 + s * 0.5);
    if (r > 0.993) return mk(q < 0.5 ? 'redrock_a' : 'redrock_b', 0.6 + s * 0.9);
    if (h <= WATER + 1) return null;
    const f = forest(i, j);
    if (r < 0.007 + Math.max(0, f) * 0.025) return mk(q < 0.7 ? (q < 0.35 ? 'juniper' : 'juniper_b') : 'pinyon', 0.75 + s * 0.45);
    if (rid === 'redcanyon') { // slickrock country: blackbrush, cliffrose, yucca and prickly pear
      if (r < 0.05) return mk(q < 0.55 ? 'blackbrush' : q < 0.8 ? 'sage' : 'rabbitbrush', 0.7 + s * 0.6);
      if (r < 0.058) return mk('cliffrose', 0.8 + s * 0.5);
      if (r < 0.065) return mk('yucca', 0.8 + s * 0.5);
      if (r < 0.072) return mk('pricklypear', 0.8 + s * 0.6);
      if (r < 0.078) return mk('cactus', 0.9 + s * 0.5);
      return null;
    }
    if (rid === 'salt') { if (r < 0.06) return mk(q < 0.45 ? 'greasewood' : q < 0.8 ? 'sage' : 'rabbitbrush', 0.7 + s * 0.6); return null; }
    if (r < 0.075) return mk(q < 0.75 ? 'sage' : 'rabbitbrush', 0.7 + s * 0.6);
    if (r < 0.085) return mk('cactus', 0.9 + s * 0.5);
    return null;
  }
  if (r > 0.992) return mk(q < 0.4 ? 'rock_a' : q < 0.7 ? 'rock_s' : 'rock_b', 0.6 + s * 0.9);
  if (h <= WATER + 1) return null;
  const f = forest(i, j);
  if (!alpine) { // pinyon-juniper woodland and sagebrush
    if (h >= 120 + forest(i, j) * 30) return r > 0.985 ? mk('rock_s', 0.5 + s * 0.6) : null;
    if (r < 0.009 + Math.max(0, f) * 0.06) return mk(q < 0.32 ? 'juniper' : q < 0.6 ? 'juniper_b' : q < 0.9 ? 'pinyon' : 'pine', q < 0.9 ? 0.8 + s * 0.5 : 0.65 + s * 0.25);
    if (rid === 'home' && r > 0.83 && r < 0.86) return mk('oak', 0.75 + s * 0.5); // Gambel oak thickets in the hollow
    if (r > 0.86 && r < 0.955) return mk(q < 0.72 ? 'sage' : q < 0.9 ? 'rabbitbrush' : 'bush', 0.75 + s * 0.6);
    if (r > 0.955 && r < 0.962 && h < 60) return mk('pricklypear', 0.7 + s * 0.5);
    if (r > 0.955 && r < 0.958 && f > 0.1) return mk('snag', 0.6 + s * 0.3);
    return null;
  }
  if (h >= 175 + f * 40) return r > 0.97 ? mk('rock_s', 0.5 + s * 0.6) : null; // above treeline: talus
  if (h >= 148 + f * 40 && r < 0.01) return mk('bristlecone', 0.75 + s * 0.5); // ancient bristlecones at timberline
  const snow = snowStatic(i + 0.5, j + 0.5, h) > 0.35, dens = f > 0 ? Math.min(0.06, 0.012 + f * 0.14) : 0.003;
  if (r < dens) {
    const grove = fbm(i * 0.012, j * 0.012, 2, 61), gold = fbm(i * 0.006, j * 0.006, 2, 62) > SEASON_GOLD;
    let t;
    if (q < 0.035) t = 'snag';
    else if (h < 70 && grove > 0.08) t = gold ? (q < 0.6 ? 'aspen_gold' : 'aspen_gold_b') : (q < 0.6 ? 'aspen' : 'aspen_b');
    else if (h > 85) t = q < 0.45 ? (snow ? 'spruce_snow' : 'spruce_b') : q < 0.75 ? 'pine_tall' : (snow ? 'pine_snow' : 'pine');
    else t = q < 0.3 ? 'pine_tall' : snow ? (q < 0.7 ? 'pine_snow' : 'spruce_snow') : (q < 0.65 ? 'pine' : 'pine_b');
    return mk(t, 0.8 + s * 0.45);
  }
  if (f > 0.05 && r > 0.95 && r < 0.958) return mk('log', 0.8 + s * 0.4);
  if (f > 0.05 && r > 0.958 && r < 0.963) return mk('stump', 0.8 + s * 0.5);
  if (r > 0.965 && r < 0.985 && !snow) return mk(q < 0.5 ? 'bush' : 'manzanita', 0.8 + s * 0.5);
  return null;
}
// Ground cover: purely visual, no collision. Returns a model name or null.
function clutterAt(i, j, h, top) {
  if (h <= WATER + 1 || saltK(i, j) > 0.4) return null;
  if (TOWN_AT && Math.abs(i - TOWN_AT.x + 4) < 56 && Math.abs(j - TOWN_AT.z) < 9) return hash(i, j, 131) < 0.03 ? 'pebbles' : null; // Main Street is packed dirt
  const r = hash(i, j, 131), q = hash(i, j, 132), b = cellBiome(i, j), rd = roadAt(i, j);
  if (rd < 1.8) return r < 0.04 ? (b > 0.27 ? 'pebbles_red' : 'pebbles') : null;
  if (rd < 5 && hash(i, j, 139) > smooth((rd - 1.8) / 3.2) * 0.85 + 0.1) return r < 0.06 ? (b > 0.27 ? 'pebbles_red' : 'pebbles') : null; // trampled near the track
  if (top === 'snow' || top === 'stone') return r < 0.05 ? 'pebbles' : null;
  if (b > 0.27) return r < 0.05 ? 'pebbles_red' : r < 0.09 ? 'grass_dry' : r < 0.095 ? 'fl_penstemon' : null;
  if (b >= -0.25) { // sage country
    if (r < 0.3) return 'grass_dry';
    if (r < 0.33) return 'pebbles';
    if (r < 0.355) return q < 0.5 ? 'fl_sunflower' : q < 0.8 ? 'fl_paintbrush' : 'fl_penstemon';
    return null;
  }
  const f = forest(i, j);
  if (f > 0.08) { // forest floor
    if (r < 0.13) return 'fern';
    if (r < 0.15) return 'mushroom';
    if (r < 0.24) return 'grass_alpine';
    if (r < 0.25) return 'pebbles';
    return null;
  }
  const mead = fbm(i * 0.03, j * 0.03, 2, 133);
  if (r < 0.42) return 'grass';
  if (r < 0.48 + Math.max(0, mead) * 0.25) return q < 0.35 ? 'fl_lupine' : q < 0.6 ? 'fl_aster' : q < 0.85 ? 'fl_paintbrush' : 'fl_sunflower';
  if (r < 0.58) return 'grass_alpine';
  if (r < 0.59) return 'pebbles';
  return null;
}
const DEF = new Map();
const dkey = (ix, iz) => ix * 1048576 + iz;
function snowStatic(x, z, g) {
  if (g < WATER) return 0;
  const b = cellBiome(Math.floor(x), Math.floor(z)), ak = smooth((-b - 0.1) / 0.3);
  const sl = regionAt(x, z).snow;
  return Math.max(ak * clamp((g - 9) / 10, 0, 1) * 1.15, sl ? smooth((g - sl + vnoise(x * 0.02, z * 0.02, 9) * 25) / 40) * 1.1 : 0);
}
function snowRaw(x, z, g) {
  if (g < WATER) return 0;
  const b = cellBiome(Math.floor(x), Math.floor(z)), dk = smooth((b - 0.12) / 0.3);
  const ak = smooth((-b - 0.15) / 0.3);
  let d = snowStatic(x, z, g) + (S.snowExtra * ak + SEASON_SNOW * (1 - smooth((b + 0.05) / 0.25))) * clamp((g - 5) / 8, 0, 1) * (1 - dk);
  if (d <= 0.03) return 0;
  return d * (0.82 + 0.36 * (vnoise(x * 0.11, z * 0.11, 5) * 0.5 + 0.5)); // wind drifts
}
function mudRaw(x, z, g) {
  if (g < WATER - 1) return 0;
  const b = cellBiome(Math.floor(x), Math.floor(z));
  let soil = b > 0.27 ? (g >= 16 ? 0 : 0.95) : b < -0.25 ? 0.55 : 0.75;
  if (saltK(x, z) > 0.5) soil = 1.1;
  const n = vnoise(x * 0.07, z * 0.07, 7);
  soil *= smooth((n + 0.35) / 0.6);
  let m = soil * S.wet;
  if (g <= WATER + 1) m = Math.max(m, 0.3 + 0.4 * soil); // shorelines are always boggy
  return clamp(m, 0, 1);
}
function surfaceAt(x, z) {
  const g = groundAt(x, z), raw = snowRaw(x, z, g);
  const d = DEF.get(dkey(Math.floor(x * 2), Math.floor(z * 2)));
  const c = d ? d[0] : 0;
  const snow = raw * (1 - c);
  const mud = raw > 0.06 ? 0 : mudRaw(x, z, g);
  return { g, raw, snow, c, mud, r: d && mud > 0.04 ? d[1] : 0 };
}
const surfDirty = new Set();
function deform(x, z, c, r) {
  const ix = Math.floor(x * 2), iz = Math.floor(z * 2), k = dkey(ix, iz);
  let d = DEF.get(k);
  if (!d) { if (DEF.size > 90000) { const first = DEF.keys().next().value; DEF.delete(first); } d = [0, 0]; DEF.set(k, d); }
  let ch = false;
  if (c != null && Math.abs(c - d[0]) > 0.02) { d[0] = clamp(c, 0, 1); ch = true; }
  if (r != null && Math.abs(r - d[1]) > 0.004) { d[1] = clamp(r, 0, 0.6); ch = true; }
  if (ch) surfDirty.add(ck(Math.floor(x / CH), Math.floor(z / CH)));
}

// ============================================================ renderer & scene
const canvas = $('cv');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap; // filtered by sun.shadow.radius: soft edges
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 6000);
scene.fog = new THREE.Fog(0x86c1e6, 40, 130);
const sky = new THREE.Color(0x86c1e6);
scene.background = sky;
// Graphics: smooth (default, crisp voxels at screen resolution) or a retro pixel filter.
let fpView = false;   // the View button: first person on foot, the driver's seat in a rig
const iso = () => settings.cam !== 'chase' && !fpView;
// ---- performance & battery (phones): adaptive resolution, a 30 fps battery saver, slow redraws behind menus
const PERF = { min: 0.75, scale: 1, ema: 16.7, slow: 0, fast: 0, lastDraw: 0, frames: 0, shadowSkip: 0 };
function frameCap() {
  if (MG && MG.on) return settings.battery ? 30 : 0; // minigames need every frame
  if (!playing || creator || panelOpen() || (PHN && PHN.on)) return settings.battery ? 15 : 30; // menus and the title barely move
  return settings.battery ? 30 : 0;
}
function perfTrack(ms, cap) {
  if (!settings.autoRes || !playing || ms > 250) return;
  PERF.ema += (ms - PERF.ema) * 0.05;
  const target = 1000 / (cap || 60);
  if (PERF.ema > target * 1.35) { PERF.slow += ms; PERF.fast = 0; } else if (PERF.ema < target * 1.08) { PERF.fast += ms; PERF.slow = 0; } else { PERF.slow = PERF.fast = 0; }
  if (PERF.slow > 2500 && PERF.scale > PERF.min) { PERF.scale = Math.max(PERF.min, PERF.scale - 0.08); PERF.slow = 0; PERF.ema = target; resize(); }
  else if (PERF.fast > 9000 && PERF.scale < 1) { PERF.scale = Math.min(1, PERF.scale + 0.08); PERF.fast = 0; resize(); }
}
function resize() {
  const px = settings.pixel ? settings.pixel + 1 : 0;
  canvas.classList.toggle('pix', !!px);
  const top = Math.min(devicePixelRatio || 1, 2, settings.battery ? 1.5 : 9);   // phones: 2x (sharp on a 3x screen once sharpened), never under 1.5x
  const dpr = px ? 1 / px : Math.max(Math.min(1, top), top * (settings.autoRes ? PERF.scale : 1));
  const w = Math.max(1, Math.round(innerWidth * dpr)), h = Math.max(1, Math.round(innerHeight * dpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

// post-processing (post.js): HDR buffer -> ambient occlusion, haze, bloom, light shafts, film grade, vignette, FXAA
const post = new Post(renderer);
const HUNTFX = new HuntFX({ scene, camera, $ });
const GP = { sunDir: new THREE.Vector3(0, 1, 0), haze: new THREE.Color(), hazeSun: new THREE.Color(), hazeK: 0.002, hazeH: 0, hazeStart: 60, expo: 1, sat: 1, contrast: 1, bloom: 0.4, bloomThresh: 1.1, vig: 0.35, shaft: 0,
  lift: new THREE.Vector3(), gain: new THREE.Vector3(1, 1, 1), shadowT: new THREE.Vector3(1, 1, 1), highT: new THREE.Vector3(1, 1, 1), aoRad: 1.4, aoK: 0.9 };
let menuOnWas = false;
function present(sc, cam) { const mo = !!S && panelOpen(); if (mo !== menuOnWas) { menuOnWas = mo; document.body.classList.toggle('menuon', mo); } post.quality = settings.battery && settings.gfx === 'high' ? 'medium' : settings.gfx; post.render(sc || scene, cam || camera, GP); }
const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x4a3a28, 0.9);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(isTouch ? 1024 : 2048, isTouch ? 1024 : 2048); sun.shadow.radius = isTouch ? 2.5 : 3.5; sun.shadow.blurSamples = 12;
Object.assign(sun.shadow.camera, { left: -40, right: 40, top: 40, bottom: -40, near: 1, far: 220 });
sun.shadow.bias = -0.0008;
scene.add(sun, sun.target);
const lantern = new THREE.PointLight(0xffc070, 0, 14, 1.6); scene.add(lantern);
const fireLight = new THREE.PointLight(0xff8a3a, 0, 18, 1.5); scene.add(fireLight);
const headlight = new THREE.SpotLight(0xfff0c8, 0, 70, 0.6, 0.5, 1.2);
scene.add(headlight, headlight.target);
// handheld flashlight (T / D-pad up / Light button): a tight warm beam with a wide soft spill
const torch = new THREE.SpotLight(0xfff1d8, 0, 48, 0.36, 0.6, 1.25), torchSpill = new THREE.SpotLight(0xffe8c8, 0, 16, 1.0, 1, 1.6);
scene.add(torch, torch.target, torchSpill, torchSpill.target);

const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
const M = {}; let RIGS = {};
// ---------------------------------------------------------------- ground detail texture & world shaders
// An atlas of 64×64 luminance tiles (4 m × 4 m each, 16 texels per block) painted at boot: grass, dirt,
// stone, snow, sand, sod-edged dirt, red-rock strata, packed road. Terrain picks a tile per face.
const TILE = { none: 0, grass: 1, dirt: 2, stone: 3, snow: 4, sand: 5, sod: 6, band: 7, road: 8, forest: 9, snowsod: 10 };
const NTILE = 10;
const detailTex = (() => {
  const T = 64, d = new Uint8Array(T * T * 4 * NTILE);
  let seed = 1234567; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const L = new Float32Array(T * T);
  const put = (t) => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const v = clamp(Math.round(128 + L[y * T + x] * 128), 0, 255), o = ((t - 1) * T * T + y * T + x) * 4; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; } };
  const at = (x, y) => ((y + T) % T) * T + ((x + T) % T);
  const grain = a => { for (let k = 0; k < T * T; k++) L[k] = (rnd() - 0.5) * a; };
  const blob = (cx, cy, r, v) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 0.5) L[at(cx + x, cy + y)] += v * (y > 0 ? 0.6 : 1); };
  const tileNoise = (sc, a) => { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) L[y * T + x] += (Math.sin(x * 6.283 / T * sc + Math.sin(y * 6.283 / T * 2) * 1.7) * Math.cos(y * 6.283 / T * sc + Math.cos(x * 6.283 / T * 3)) ) * a; };
  // 1 grass: blades and clumps
  grain(0.12); tileNoise(2, 0.08);
  for (let n = 0; n < 420; n++) { const x = rnd() * T | 0, y = rnd() * T | 0, v = rnd() < 0.5 ? 0.22 : -0.2, l = 1 + (rnd() * 3 | 0); for (let k = 0; k < l; k++) L[at(x, y - k)] += v * (1 - k * 0.2); }
  for (let n = 0; n < 18; n++) blob(rnd() * T | 0, rnd() * T | 0, 1 + (rnd() * 2 | 0), -0.14);
  put(1);
  // 2 dirt: crumbs, pebbles, a crack or two
  grain(0.18); tileNoise(3, 0.06);
  for (let n = 0; n < 40; n++) { const x = rnd() * T | 0, y = rnd() * T | 0; blob(x, y, rnd() < 0.7 ? 0 : 1, 0.25); L[at(x, y + 1)] -= 0.2; }
  for (let n = 0; n < 4; n++) { let x = rnd() * T, y = rnd() * T, a = rnd() * 6.28; for (let k = 0; k < 14; k++) { L[at(x | 0, y | 0)] -= 0.25; a += (rnd() - 0.5) * 0.9; x += Math.cos(a); y += Math.sin(a); } }
  put(2);
  // 3 stone: slabs split by cracks, speckled grain
  grain(0.14);
  for (let n = 0; n < 14; n++) { let x = rnd() * T, y = rnd() * T, a = rnd() * 6.28; for (let k = 0; k < 30; k++) { L[at(x | 0, y | 0)] -= 0.32; L[at((x | 0) + 1, (y | 0) + 1)] += 0.12; a += (rnd() - 0.5) * 0.5; x += Math.cos(a); y += Math.sin(a); } }
  for (let n = 0; n < 60; n++) L[at(rnd() * T | 0, rnd() * T | 0)] += 0.3;
  tileNoise(1, 0.1);
  put(3);
  // 4 snow: soft wind ripples and sparkle
  grain(0.035);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) L[y * T + x] += Math.sin((y + Math.sin(x * 6.283 / T * 2) * 4) * 6.283 / 16) * 0.035;
  for (let n = 0; n < 30; n++) L[at(rnd() * T | 0, rnd() * T | 0)] += 0.22;
  put(4);
  // 5 sand: ripples and grain
  grain(0.1);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) L[y * T + x] += Math.sin((y + Math.sin(x * 6.283 / T * 3) * 3) * 6.283 / 8) * 0.09;
  put(5);
  // 6 sod: dirt with roots (the grass lip is drawn by the shader)
  grain(0.16);
  for (let n = 0; n < 30; n++) { const x = rnd() * T | 0, y = rnd() * T | 0; blob(x, y, 0, rnd() < 0.5 ? 0.22 : -0.22); }
  for (let n = 0; n < 10; n++) { let x = rnd() * T, y = rnd() * T; for (let k = 0; k < 6; k++) { L[at(x | 0, y | 0)] -= 0.18; x += rnd() - 0.5; y += 1; } }
  put(6);
  // 7 red-rock strata: fine horizontal laminations with cross-bedding
  for (let y = 0; y < T; y++) { const row = (rnd() - 0.5) * 0.14; for (let x = 0; x < T; x++) L[y * T + x] = row + (rnd() - 0.5) * 0.08 + Math.sin((y - x * 0.25) * 6.283 / 9) * 0.04; }
  for (let n = 0; n < 8; n++) { const x = rnd() * T | 0, y = rnd() * T | 0; for (let k = 0; k < 10; k++) L[at(x + k, y)] -= 0.18; }
  put(7);
  // 8 road: packed dirt with gravel
  grain(0.1); tileNoise(2, 0.05);
  for (let n = 0; n < 160; n++) { const x = rnd() * T | 0, y = rnd() * T | 0; L[at(x, y)] += rnd() < 0.5 ? 0.3 : -0.22; }
  put(8);
  // 9 forest floor: needles and duff
  grain(0.14);
  for (let n = 0; n < 260; n++) { let x = rnd() * T, y = rnd() * T; const a = rnd() * 6.28, v = rnd() < 0.5 ? 0.24 : -0.2; for (let k = 0; k < 3; k++) { L[at(x | 0, y | 0)] += v; x += Math.cos(a); y += Math.sin(a); } }
  put(9);
  grain(0.16); for (let n = 0; n < 30; n++) blob(rnd() * T | 0, rnd() * T | 0, 0, rnd() < 0.5 ? 0.22 : -0.22);
  put(10);
  const tex = new THREE.DataArrayTexture(d, T, T, NTILE);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.needsUpdate = true;
  tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 4;
  tex.colorSpace = THREE.NoColorSpace;
  return tex;
})();
// The track map: a 64 m square of ground around the player, 8 px per metre, that remembers footprints and tyre ruts
// on dry ground (snow and mud keep theirs as real dents). It follows the player and old marks fade with time and rain.
const TRACK = (() => {
  const N = 512, size = 64, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), tmp = document.createElement('canvas'); tmp.width = tmp.height = N;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  const T = { N, size, cv, g, tex, ox: 0, oz: 0, dirty: false, upT: 0, fadeT: 0,
    px: (x, z) => [((x - T.ox) / size + 0.5) * N, ((z - T.oz) / size + 0.5) * N],
    recentre(x, z) {
      if (Math.abs(x - T.ox) < 14 && Math.abs(z - T.oz) < 14) return;
      const nx = Math.round(x), nz = Math.round(z), dx = (T.ox - nx) / size * N, dz = (T.oz - nz) / size * N;
      const t2 = tmp.getContext('2d'); t2.clearRect(0, 0, N, N); t2.drawImage(cv, 0, 0); g.clearRect(0, 0, N, N); g.drawImage(tmp, dx, dz);
      T.ox = nx; T.oz = nz; T.dirty = true;
    },
    foot(x, z, h, side, k = 1) { // a boot print: heel and sole, turned to the heading, a little off the centre line
      const sx = Math.cos(h) * 0.11 * side, sz = -Math.sin(h) * 0.11 * side, [u, v] = T.px(x + sx, z + sz);
      g.save(); g.translate(u, v); g.rotate(-h); g.fillStyle = `rgba(0,0,0,${0.75 * k})`;
      g.beginPath(); g.ellipse(0, 0.9, 0.85, 1.3, 0, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(0, -1.0, 0.7, 0.8, 0, 0, 6.283); g.fill(); g.restore(); T.dirty = true;
    },
    wheel(x0, z0, x1, z1, w, k) { // a tyre rolling from one place to the next: a pressed strip with lugs
      const [a, b] = T.px(x0, z0), [c, d] = T.px(x1, z1);
      g.strokeStyle = `rgba(0,0,0,${k})`; g.lineCap = 'round'; g.lineWidth = w / size * N; g.setLineDash([1.6, 1.1]);
      g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); g.setLineDash([]);
      g.lineWidth = w / size * N * 0.55; g.strokeStyle = `rgba(0,0,0,${k * 0.5})`; g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); T.dirty = true;
    },
    tick(dt, x, z, wet) {
      T.recentre(x, z);
      T.fadeT -= dt;
      if (T.fadeT <= 0) { T.fadeT = 2; g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${0.012 + wet * 0.05})`; g.fillRect(0, 0, N, N); g.globalCompositeOperation = 'source-over'; T.dirty = true; }
      T.upT -= dt;
      if (T.dirty && T.upT <= 0) { T.upT = 0.2; T.dirty = false; tex.needsUpdate = true; WORLD_U.uTrackO.value.set(T.ox, T.oz, size); }
    },
  };
  return T;
})();
const WORLD_U = { uTime: { value: 0 }, uWind: { value: 0.4 }, uDetail: { value: detailTex }, uTrack: { value: TRACK.tex }, uTrackO: { value: new THREE.Vector3(0, 0, 64) }, uWet: { value: 0 }, uSkyC: { value: new THREE.Color(0x86c1e6) }, uRain: { value: 0 }, uWindDir: { value: new THREE.Vector2(1, 0) } };
// surface relief: tilt the shading normal by a height field via screen-space derivatives (no tangents needed)
const BUMP_GLSL = `vec3 bumpN(vec3 nrm, float h, vec3 vp) {
  vec3 dpx = dFdx(-vp), dpy = dFdy(-vp); float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dpy, nrm), r2 = cross(nrm, dpx); float dt = dot(dpx, r1);
  return normalize(abs(dt) * nrm - sign(dt) * (hx * r1 + hy * r2));
}`;
// Terrain: per-face detail tile + world-space triplanar UVs + large-scale tint breakup + sod lips on grass edges.
const glc = hex => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
const DETAIL_GLSL = `uniform highp sampler2DArray uDetail;
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float det(vec2 uv, float t){ return texture(uDetail, vec3(uv, t - 1.0)).r; }`;
// Smooth terrain: textures blend by per-vertex weights; steep faces turn to rock (striped sandstone in
// red-rock country) with side-projected texture; dirt two-tracks are drawn per pixel from road distance.
function terrainShader(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = WORLD_U.uDetail; sh.uniforms.uTrack = WORLD_U.uTrack; sh.uniforms.uTrackO = WORLD_U.uTrackO; sh.uniforms.uWet = WORLD_U.uWet; sh.uniforms.uSkyC = WORLD_U.uSkyC;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 tw;\nattribute vec3 tx;\nvarying vec4 vTw;\nvarying vec3 vTx;\nvarying vec3 vWP;\nvarying vec3 vWN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTw = tw; vTx = tx;\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;\nvWN = normal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vTw;\nvarying vec3 vTx;\nvarying vec3 vWP;\nvarying vec3 vWN;\nuniform sampler2D uTrack;\nuniform vec3 uTrackO;\nuniform float uWet;\nuniform vec3 uSkyC;\n${DETAIL_GLSL}\n${BUMP_GLSL}\nfloat gH = 0.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, gH, vViewPosition);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vWN);
  vec2 uv = vWP.xz * 0.25;
  float wsum = 0.0, d = 0.0;
  if (vTw.x > 0.01) { d += det(uv, 1.0) * vTw.x; wsum += vTw.x; }
  if (vTw.y > 0.01) { d += det(uv, 2.0) * vTw.y; wsum += vTw.y; }
  if (vTw.z > 0.01) { d += det(uv, 5.0) * vTw.z; wsum += vTw.z; }
  if (vTw.w > 0.01) { d += det(uv, 4.0) * vTw.w; wsum += vTw.w; }
  if (vTx.x > 0.01) { d += det(uv, 3.0) * vTx.x; wsum += vTx.x; }
  d = wsum > 0.0 ? d / wsum : 0.5;
  // footprints and ruts from the track map: pressed, darker, smoother soil
  vec2 tuv = (vWP.xz - uTrackO.xy) / uTrackO.z + 0.5;
  float trk = (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) ? texture2D(uTrack, tuv).a : 0.0;
  d = mix(d, 0.42, trk * 0.6);
  diffuseColor.rgb *= 0.6 + d * 0.8;
  // relief: the detail texture read as height (grass and sand soft, stone and dirt crisp), ruts pressed in
  float relief = 0.012 * vTw.x + 0.02 * vTw.y + 0.014 * vTw.z + 0.008 * vTw.w + 0.03 * vTx.x;
  gH = (d - 0.5) * relief / max(0.2, wsum) - trk * 0.025;
  diffuseColor.rgb *= 1.0 - trk * 0.34;
  // large-scale colour drift so no field is one flat colour: sun-cured patches, greener hollows, darker damp ground
  float mh = vn(vWP.xz * 0.021 + 3.1), mh2 = vn(vWP.xz * 0.073 - 1.7);
  diffuseColor.rgb *= vec3(1.0) + (mh - 0.5) * vec3(0.16, 0.08, -0.06) * (vTw.x + vTw.y) + (mh2 - 0.5) * vec3(-0.06, 0.02, 0.02);
  // steep ground: bare rock, side-projected so it doesn't smear
  float cliff = smoothstep(0.8, 0.56, n.y);
  if (cliff > 0.01) {
    vec2 ax = abs(n.xz) + 0.001; ax /= ax.x + ax.y;
    float wob = vn(vWP.xz * 0.35) * 0.9 + vn(vec2(vWP.x + vWP.z, vWP.y) * 1.3) * 0.25;
    float rd = det(vec2(vWP.z, vWP.y) * 0.25, 3.0) * ax.x + det(vec2(vWP.x, vWP.y) * 0.25, 3.0) * ax.y;
    float band = floor((vWP.y + wob) * 0.55);
    float bh = h21(vec2(band, 3.7));
    vec3 red = bh < 0.3 ? ${glc(0xb4532a)} : bh < 0.55 ? ${glc(0xc0602f)} : bh < 0.75 ? ${glc(0xcc7038)} : bh < 0.92 ? ${glc(0xa84a26)} : ${glc(0xe2c08e)};
    vec3 grey = mix(${glc(0x7b7d80)}, ${glc(0x8a7458)}, smoothstep(0.5, 0.75, n.y) * (1.0 - vTx.x));
    vec3 rc = mix(grey, red, vTx.y) * (0.62 + rd * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, rc, cliff);
  }
  // two-track: worn tyre lanes, a grassy crown, ragged shoulders
  if (vTx.z < 2.8 && cliff < 0.6) {
    float rr = vTx.z + (vn(vWP.xz * 1.7) - 0.5) * 0.45;
    float lane = smoothstep(0.3, 0.5, rr) * (1.0 - smoothstep(1.35, 1.6, rr));
    float shoulder = (1.0 - smoothstep(1.5, 2.6, rr)) * step(0.6, vn(vWP.xz * 3.1) + (1.0 - smoothstep(1.4, 2.2, rr)) * 0.6);
    float crown = (1.0 - smoothstep(0.25, 0.45, rr)) * step(0.45, vn(vWP.xz * 4.0));
    float k = max(lane, max(shoulder * 0.8, crown)) * (1.0 - cliff);
    vec3 rc = mix(${glc(0x9a8262)}, ${glc(0xb87a4e)}, vTx.y) * (0.6 + det(uv, 8.0) * 0.8);
    diffuseColor.rgb = mix(diffuseColor.rgb, rc, k);
  }
  // damp, dark band along every shoreline
  diffuseColor.rgb *= 1.0 - 0.22 * (1.0 - smoothstep(${(WATER - 0.1).toFixed(2)}, ${(WATER + 0.45).toFixed(2)}, vWP.y)) * step(${(WATER - 0.6).toFixed(2)}, vWP.y);
  float m = vn(vWP.xz * 0.09) * 0.6 + vn(vWP.xz * 0.31) * 0.4;
  diffuseColor.rgb *= 0.9 + m * 0.2;
  // after rain: soaked ground darkens, and puddles collect in flat low spots, mirroring the sky
  if (uWet > 0.02) {
    float soil = 1.0 - vTw.w;
    diffuseColor.rgb *= 1.0 - 0.3 * uWet * soil;
    float pm = vn(vWP.xz * 0.11) * 0.65 + vn(vWP.xz * 0.47) * 0.35 + trk * 0.25;
    float pud = smoothstep(0.74 - uWet * 0.2, 0.77 - uWet * 0.2, pm) * smoothstep(0.985, 0.995, n.y) * soil * smoothstep(0.25, 0.6, uWet);
    if (pud > 0.0) {
      vec3 V = normalize(cameraPosition - vWP); float fr = 0.25 + 0.75 * pow(1.0 - max(V.y, 0.0), 4.0);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 0.35, uSkyC * 0.9, fr), pud);
      gH *= 1.0 - pud;
    }
  }
}`);
  };
  mat.customProgramCacheKey = () => 'terrainS';
  return mat;
}
// Snow and mud sheets: detail texture picked by brightness, projected from above.
function surfShader(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uDetail = WORLD_U.uDetail; sh.uniforms.uSkyC = WORLD_U.uSkyC; sh.uniforms.uTime = WORLD_U.uTime; sh.uniforms.uRain = WORLD_U.uRain;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nuniform vec3 uSkyC;\nuniform float uTime;\nuniform float uRain;\n${DETAIL_GLSL}\n${BUMP_GLSL}\nfloat gH = 0.0;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = bumpN(normal, gH, vViewPosition);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  if (diffuseColor.a < 0.25 + vn(vWP.xz * 2.3) * 0.5 + (vn(vWP.xz * 9.0) - 0.5) * 0.18) discard; // ragged natural edge
  diffuseColor.a = 1.0;
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
  bool snow = lum > 0.45;
  float d = det(vWP.xz * 0.25, snow ? 4.0 : 2.0);
  diffuseColor.rgb *= (snow ? 0.86 + d * 0.22 : 0.6 + d * 0.8) * (0.94 + vn(vWP.xz * 0.5) * 0.12);
  if (snow) {
    // wind-carved snow: long low drifts and fine ripples you can see under a low sun, and a sparkle of ice crystals
    float drift = vn(vec2(vWP.x * 0.12 + vWP.z * 0.05, vWP.z * 0.35 - vWP.x * 0.1)) * 0.6 + vn(vWP.xz * 0.6) * 0.4;
    float rip = sin((vWP.x * 0.8 + vWP.z * 2.6) * 3.0 + drift * 6.0) * 0.5 + 0.5;
    gH = drift * 0.06 + rip * 0.006 + (d - 0.5) * 0.008;
    diffuseColor.rgb *= vec3(0.97, 0.985, 1.0) + (drift - 0.5) * 0.06;
    vec2 cell = floor(vWP.xz * 18.0); float sp = h21(cell + floor(cameraPosition.xz * 2.0));
    diffuseColor.rgb += step(0.9965, sp) * 0.9;
  } else if (diffuseColor.b > diffuseColor.r + 0.04) {
    // standing water: a dark mirror of the sky, rain rings when it pours
    vec3 V = normalize(cameraPosition - vWP); float fr = 0.3 + 0.7 * pow(1.0 - max(V.y, 0.0), 3.0);
    diffuseColor.rgb = mix(vec3(0.05, 0.045, 0.04), uSkyC * 0.95, fr);
    vec2 c = floor(vWP.xz * 1.5); vec2 f = fract(vWP.xz * 1.5) - 0.5; float ph = fract(uTime * 0.9 + h21(c));
    float ring = (1.0 - smoothstep(0.0, 0.05, abs(length(f) - ph * 0.45))) * (1.0 - ph) * uRain;
    gH = ring * 0.004 + (vn(vWP.xz * 3.0 + uTime * 0.3) - 0.5) * 0.002;
  } else {
    gH = (d - 0.5) * 0.02;
    vec3 V = normalize(cameraPosition - vWP); // wet mud has a slick sheen
    diffuseColor.rgb = mix(diffuseColor.rgb, uSkyC * 0.5, pow(1.0 - max(V.y, 0.0), 4.0) * 0.5);
  }
}`);
  };
  mat.customProgramCacheKey = () => 'surfS';
  return mat;
}
// Vegetation: wind sway that grows with height above the instance's base; strength set per material.
// Gusts roll across a field as waves along the wind, every plant bends downwind and flutters on top of that;
// each instance gets its own shade (and grass browns or greens with the same large patches as the ground under it).
function swayShader(mat, k, key) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uTime = WORLD_U.uTime; sh.uniforms.uWind = WORLD_U.uWind; sh.uniforms.uWindDir = WORLD_U.uWindDir;
    const grass = k > 0.2;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uWind;\nuniform vec2 uWindDir;\nvarying vec3 vTint;
float sh21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float svn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(sh21(i), sh21(i+vec2(1,0)), f.x), mix(sh21(i+vec2(0,1)), sh21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vTint = vec3(1.0);
#ifdef USE_INSTANCING
{
  vec3 ip = instanceMatrix[3].xyz;
  float hy = max(0.0, position.y);
  vec2 side = vec2(-uWindDir.y, uWindDir.x);
  float gust = 0.55 + 0.45 * sin(dot(ip.xz, uWindDir) * 0.11 - uTime * 1.9) * (0.65 + 0.35 * sin(dot(ip.xz, side) * 0.045 + uTime * 0.27));
  float ph = uTime * 2.4 + ip.x * 0.37 + ip.z * 0.21;
  float flutter = sin(ph) + 0.4 * sin(ph * 2.7 + 1.3);
  float bend = uWind * ${k.toFixed(4)} * hy * hy * gust * (1.5 + flutter * 0.55);
  vec3 wl = transpose(mat3(instanceMatrix)) * vec3(uWindDir.x, 0.0, uWindDir.y);
  vec2 ld = normalize(wl.xz + 1e-5);
  transformed.xz += ld * bend + vec2(-ld.y, ld.x) * bend * 0.25 * sin(ph * 0.7);
  transformed.y -= bend * bend * 0.3 / max(0.3, hy); // bending shortens a little
  float hsh = sh21(ip.xz);
  vTint = vec3(1.0) + (hsh - 0.5) * vec3(0.16, 0.13, 0.08) + (sh21(ip.zx + 3.1) - 0.5) * vec3(0.06, -0.04, -0.06);
  ${grass ? `float mh = svn(ip.xz * 0.021 + 3.1); vTint *= vec3(1.0) + (mh - 0.5) * vec3(0.3, 0.1, -0.16); vTint *= mix(0.72, 1.0, smoothstep(0.0, 0.35, hy));` : `vTint *= mix(0.82, 1.0, smoothstep(0.0, 1.2, hy));`}
}
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTint;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vTint;');
  };
  mat.customProgramCacheKey = () => 'sway' + key;
  return mat;
}
const TERRAIN_MAT = terrainShader(new THREE.MeshLambertMaterial({ vertexColors: true }));
const TREE_MAT = swayShader(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), 0.0035, 'T');
const SHRUB_MAT = swayShader(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), 0.05, 'S');
// Cutaway: a tree or rock standing between the overhead camera and the player is cut down to a 1.6 m stump (and
// never higher than a little above the player's head), so you see the trunks around you instead of a wall of canopy.
const CUT_U = { value: 1e9 };
function cutShader(mat, key) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = sh => {
    if (prev) prev(sh);
    sh.uniforms.uCut = CUT_U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vWY;\nuniform float uCut;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\n{ float wy = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y; vWY = max(wy - uCut, wy - (modelMatrix * instanceMatrix[3]).y - 1.6); }\n#else\nvWY = (modelMatrix * vec4(transformed, 1.0)).y - uCut;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vWY;\nuniform float uCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vWY > 0.0) discard;');
  };
  mat.customProgramCacheKey = () => 'cut' + key;
  return mat;
}
const TREE_FADE_MAT = cutShader(swayShader(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), 0.0035, 'TF'), 'T');
const ROCK_FADE_MAT = cutShader(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), 'R');
const GRASS_MAT = swayShader(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), 0.45, 'G');
const SURF_MAT = surfShader(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));


const starGeo = new THREE.BufferGeometry();
{ const a = []; for (let i = 0; i < 500; i++) { const t = Math.random() * Math.PI * 2, p = Math.random() * 1.3 + 0.12; a.push(Math.cos(t) * Math.cos(p) * 400, Math.sin(p) * 400, Math.sin(t) * Math.cos(p) * 400); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0 });
const stars = new THREE.Points(starGeo, starMat); scene.add(stars);
const water = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), new THREE.MeshLambertMaterial({ color: 0x2f74a3, transparent: true, opacity: 0.78 }));
water.rotation.x = -Math.PI / 2; water.position.y = WATER - 0.15; scene.add(water);
const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.62, 2), new THREE.MeshLambertMaterial({ color: 0xffffff, fog: false }), 120);
const cloudData = [];
for (let i = 0; i < 30; i++) { const cx = rand(-1500, 1500), cz = rand(-1500, 1500), y = rand(560, 720), n = 2 + (Math.random() * 3 | 0); for (let k = 0; k < n && cloudData.length < 120; k++) cloudData.push({ x: cx + rand(-60, 60), z: cz + rand(-35, 35), y: y + rand(0, 15), sx: rand(60, 130), sy: rand(12, 24), sz: rand(40, 75) }); }
clouds.count = cloudData.length; scene.add(clouds);
const tmpC = new THREE.Color();
const dummy = new THREE.Object3D();

// ============================================================ terrain chunks
const COL = {
  grass: [0x5d8a3c, 0x66933f, 0x557f36], dry: [0x8f9a48, 0x99a24e], sand: [0xd8c48a, 0xcdb87e], dirt: 0x7a5a3a, grassSide: 0x4f7a33,
  stone: [0x85878a, 0x7b7d80], snow: [0xeef2f4, 0xe2e8ec], bed: 0x6b6040, travertine: [0xd8d0b0, 0xcfc4a0], deep: 0x5c5f62,
  desertSand: [0xd9a066, 0xcf9458, 0xd49a5c], slick: [0xc8743c, 0xbf6a34, 0xcc7a44], sage: [0x96a47a, 0x8a9a70], salt: [0xeeede6, 0xe6e4dc, 0xf2f1ec],
  bands: [0xb4532a, 0xb4532a, 0xc0602f, 0xcc7038, 0xd27a40, 0xa84a26, 0xa84a26, 0xe2c08e],
  duff: [0x55683a, 0x5c6a3c, 0x6a6440, 0x4e6236], road: [0x9a8262, 0x8f785a, 0xa08a6a], roadRed: [0xb87a4e, 0xae7046],
};
function buildChunk(cx, cz) {
  const ox = cx * CH, oz = cz * CH, hv = new Float32Array(CN * CN);
  for (let z = 0; z < CN; z++) for (let x = 0; x < CN; x++) {
    const i = ox + x - 1, j = oz + z - 1, c = hCache.get(i * 131071 + j);
    hv[z * CN + x] = c !== undefined ? c : heightF(i, j);
  }
  const V = (x, z) => hv[(z + 1) * CN + x + 1]; // x,z in local corner coords (-1..CH+1)
  const gl = (lx, lz) => { // the same triangle interpolation groundAt uses
    const x = Math.floor(lx), z = Math.floor(lz), fx = lx - x, fz = lz - z, h00 = V(x, z), h10 = V(x + 1, z), h01 = V(x, z + 1), h11 = V(x + 1, z + 1);
    return fx > fz ? h00 + (h10 - h00) * fx + (h11 - h10) * fz : h00 + (h11 - h01) * fx + (h01 - h00) * fz;
  };
  // scenery per cell first (with a one-cell margin) so ground under big trees can be shaded
  const SN = CH + 2, scn = new Array(SN * SN);
  for (let z = -1; z <= CH; z++) for (let x = -1; x <= CH; x++) scn[(z + 1) * SN + x + 1] = sceneryAt(ox + x, oz + z, gl(x + 0.5, z + 0.5));
  const scAt = (x, z) => scn[(z + 1) * SN + x + 1];
  const NV = CH + 1, nv = NV * NV;
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), tw = new Float32Array(nv * 4), tx = new Float32Array(nv * 3);
  for (let z = 0; z <= CH; z++) for (let x = 0; x <= CH; x++) {
    const v = z * NV + x, i = ox + x, j = oz + z, h = V(x, z);
    pos[v * 3] = i; pos[v * 3 + 1] = h; pos[v * 3 + 2] = j;
    let nx = V(x - 1, z) - V(x + 1, z), ny = 2, nz = V(x, z - 1) - V(x, z + 1); const nl = Math.hypot(nx, ny, nz);
    nor[v * 3] = nx / nl; nor[v * 3 + 1] = ny / nl; nor[v * 3 + 2] = nz / nl;
    const sp = areaNear(i, j), bio = cellBiome(i, j), redrock = bio > 0.27, alpine = bio < -0.25;
    const pv = clamp(vnoise(i * 0.11, j * 0.11, 2) * 0.6 + 0.5 + (hash(i, j, 2) - 0.5) * 0.16, 0, 0.999);
    const pick = a => a[(pv * a.length) | 0];
    const hn = h + vnoise(i * 0.13, j * 0.13, 4) * 1.6; // ragged, natural boundaries between ground types
    const snowy = snowStatic(i, j, h) > 0.15;
    let c, w0 = 0, w1 = 0, w2 = 0, w3 = 0, rock = 0, road = 3;
    if (sp && sp.kind === 'spring' && Math.hypot(i - sp.x, j - sp.z) < 9) { c = pick(COL.travertine); rock = 1; }
    else if (saltK(i, j) > 0.55 && h >= WATER - 0.3) { c = pick(COL.salt); w3 = 1; }
    else if (hn >= (alpine ? 185 : 1e9) || (snowy && h >= WATER + 1)) { c = pick(COL.snow); w3 = 1; }
    else if (hn >= (alpine ? 150 : 85 + forest(i, j) * 25) && !redrock) { c = pick(COL.stone); rock = 1; }
    else if (h < WATER - 0.4) { c = h < WATER - 2 ? (redrock ? 0x8a5a3a : COL.bed) : (redrock ? 0xc89060 : COL.sand[1]); w2 = 1; }
    else if (hn <= WATER + 1.2) { c = redrock ? pick(COL.desertSand) : pick(COL.sand); w2 = 1; }
    else if (redrock) { if (hn >= 16) { c = pick(COL.slick); rock = 1; } else { c = pick(COL.desertSand); w2 = 1; } }
    else if (!alpine) { c = vnoise(i * 0.07, j * 0.07, 8) + (hash(i, j, 8) - 0.5) * 0.2 > 0.15 ? pick(COL.sage) : pick(COL.dry); w0 = 0.7; w1 = 0.3; }
    else if (forest(i, j) > 0.12) { c = pick(COL.duff); w0 = 0.6; w1 = 0.4; }
    else { c = fbm(i * 0.02, j * 0.02, 2, 51) > 0.3 ? pick(COL.dry) : pick(COL.grass); w0 = 1; }
    if (!sp && w3 === 0 && h >= WATER - 0.2) road = Math.min(3, roadAt(i, j));
    // soft occlusion: hollows, creases at the foot of slopes, and the shade under big trees
    let avg = 0; for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1]]) avg += V(clamp(x + dx, -1, CH + 1), clamp(z + dz, -1, CH + 1));
    let ao = 1 - clamp((avg / 8 - h) * 0.18, 0, 0.32);
    for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) { const sc = scAt(x + dx, z + dz); if (sc && TREE_H[sc.t] > 2.5) { ao *= 0.86; break; } }
    const m = ao * (0.97 + hash(i, j, 9) * 0.06);
    tmpC.setHex(c); col[v * 3] = tmpC.r * m; col[v * 3 + 1] = tmpC.g * m; col[v * 3 + 2] = tmpC.b * m;
    const ws = w0 + w1 + w2 + w3 + rock || 1;
    tw[v * 4] = w0 / ws; tw[v * 4 + 1] = w1 / ws; tw[v * 4 + 2] = w2 / ws; tw[v * 4 + 3] = w3 / ws;
    tx[v * 3] = rock / ws; tx[v * 3 + 1] = redrock ? smooth((bio - 0.27) / 0.08 + 0.5) : 0; tx[v * 3 + 2] = road;
  }
  const idx = new Uint32Array(CH * CH * 6); let q = 0;
  for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
    const a = z * NV + x, b = a + 1, c = a + NV, d = c + 1; // a=00 b=10 c=01 d=11
    idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = a; idx[q++] = c; idx[q++] = d;
  }
  const trees = [], clutter = [];
  for (let z = 0; z < CH; z++) for (let x = 0; x < CH; x++) {
    const i = ox + x, j = oz + z, sc = scAt(x, z);
    if (sc) {
      const t = sc.t, lx = x + 0.5 + (sc.ox || 0), lz = z + 0.5 + (sc.oz || 0), px = ox + lx, pz = oz + lz;
      // sink the base on a slope so the downhill side never floats
      const y = Math.min(gl(lx - 0.35, lz), gl(lx + 0.35, lz), gl(lx, lz - 0.35), gl(lx, lz + 0.35)) - 0.05;
      const k = TREE_K[t] || [1, 1], live = SWAY.has(t), hv = live ? 0.86 + hash(i, j, 201) * 0.28 : 1, wv = live ? 0.88 + hash(i, j, 202) * 0.26 : 1;
      const lean = live ? (hash(i, j, 203) - 0.5) * 0.09 : 0, leanD = hash(i, j, 204) * 6.283;
      const mtx = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.cos(leanD) * lean, sc.r || 0, Math.sin(leanD) * lean)).scale(new THREE.Vector3(sc.s * k[0] * wv, sc.s * k[1] * hv, sc.s * k[0] * wv * (0.92 + hash(i, j, 205) * 0.16))).setPosition(px, y, pz);
      trees.push({ t, x: px, y, z: pz, s: sc.s, m: mtx.elements, hh: (TREE_H[t] || 2) * sc.s });
    } else {
      const h = gl(x + 0.5, z + 0.5), b = cellBiome(i, j);
      if (snowStatic(i + 0.5, j + 0.5, h) > 0.15 && h >= WATER + 1) continue;
      const kind = saltK(i, j) > 0.55 ? 'stone' : h >= (b < -0.25 ? 185 : 1e9) ? 'snow' : h >= (b < -0.25 ? 150 : 85) && b <= 0.27 ? 'stone' : 'grass';
      const ct = clutterAt(i, j, h, kind);
      if (ct) {
        const s = 0.75 + hash(i, j, 134) * 0.6, lx = x + 0.2 + hash(i, j, 135) * 0.6, lz = z + 0.2 + hash(i, j, 136) * 0.6, y = gl(lx, lz) - 0.04;
        const mtx = new THREE.Matrix4().makeRotationY(hash(i, j, 137) * 6.283).scale(new THREE.Vector3(s, s * (0.8 + hash(i, j, 138) * 0.5), s)).setPosition(ox + lx, y, oz + lz);
        clutter.push({ t: ct, x: ox + lx, y, z: oz + lz, m: mtx.elements, hh: 0.6 });
        if (ct.startsWith('grass')) for (let e = 0; e < 1 + (hash(i, j, 140) * 2.2 | 0); e++) { // grass grows in clumps, not lone tufts
          const ex = x + 0.1 + hash(i, j, 141 + e) * 0.8, ez = z + 0.1 + hash(i, j, 151 + e) * 0.8, es = s * (0.6 + hash(i, j, 161 + e) * 0.5), ey = gl(ex, ez) - 0.04;
          const m2 = new THREE.Matrix4().makeRotationY(hash(i, j, 171 + e) * 6.283).scale(new THREE.Vector3(es, es * (0.75 + hash(i, j, 181 + e) * 0.6), es)).setPosition(ox + ex, ey, oz + ez);
          clutter.push({ t: ct, x: ox + ex, y: ey, z: oz + ez, m: m2.elements, hh: 0.6 });
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('tw', new THREE.BufferAttribute(tw, 4));
  g.setAttribute('tx', new THREE.BufferAttribute(tx, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, TERRAIN_MAT);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return { cx, cz, hv, mesh, trees, clutter };
}
let instDirty = true, instT = 0;
const INST = {};
const CLUTTER_TYPES = ['grass', 'grass_dry', 'grass_alpine', 'fern', 'fl_paintbrush', 'fl_lupine', 'fl_aster', 'fl_sunflower', 'fl_penstemon', 'mushroom', 'pebbles', 'pebbles_red'];
const GRASSY = new Set(['grass', 'grass_dry', 'grass_alpine', 'fern', 'fl_paintbrush', 'fl_lupine', 'fl_aster', 'fl_sunflower', 'fl_penstemon']);
function makeInstances() {
  buildFlora(M);
  for (const t of Object.keys(TREE_R)) {
    if (!M[t]) { console.warn('missing model', t); continue; }
    const big = TREE_H[t] > 2.5, mat = SWAY.has(t) ? (big ? TREE_MAT : SHRUB_MAT) : MAT;
    const im = new THREE.InstancedMesh(M[t], mat, big ? 4000 : 3000), bb = M[t].boundingBox;
    TREE_CR[t] = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) / 2 * (TREE_K[t] ? TREE_K[t][0] : 1);
    im.castShadow = TREE_H[t] > 0.9; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    scene.add(im); INST[t] = im;
    if (big) { // see-through copy for trees standing between the overhead camera and the player
      const fm = SWAY.has(t) ? TREE_FADE_MAT : ROCK_FADE_MAT, f = new THREE.InstancedMesh(M[t], fm, 40);
      f.castShadow = true; f.frustumCulled = false; f.count = 0; scene.add(f); INST[t + '~'] = f;
    }
  }
  for (const t of CLUTTER_TYPES) {
    if (!M[t]) { console.warn('missing model', t); continue; }
    const im = new THREE.InstancedMesh(M[t], GRASSY.has(t) ? GRASS_MAT : MAT, t.startsWith('grass') ? (isTouch ? 4500 : 11000) : isTouch ? 1800 : 4000);
    im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false; im.count = 0;
    scene.add(im); INST[t] = im;
  }
}
// Instances are refilled a few times a second from the chunks' precomputed matrices, keeping only
// what the camera (plus a shadow margin) can see; ground cover is limited to a radius around the player.
const frustum = new THREE.Frustum(), projM = new THREE.Matrix4(), cullS = new THREE.Sphere(), cullV = new THREE.Vector3();
let lastCull = { x: 1e9, y: 0, z: 0, q: 0 };
function rebuildInstances(force) {
  camera.updateMatrixWorld();
  projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(projM);
  const n = {}; for (const t in INST) n[t] = 0;
  const px = S.p.x, pz = S.p.z, CR = isTouch ? 34 : 48, CR2 = CR * CR;
  // segment from the player's head to the camera, in the ground plane, for the see-through test
  const cx0 = S.inTruck && rig ? rig.root.position.x : px, cz0 = S.inTruck && rig ? rig.root.position.z : pz, cy0 = (S.inTruck && rig ? rig.root.position.y : S.p.y) + 1.2;
  const sx = camera.position.x - cx0, sz = camera.position.z - cz0, sl = sx * sx + sz * sz || 1, sy = camera.position.y - cy0, seeThru = iso() && !S.onTower && playing;
  const low = seeThru && camera.position.y - cy0 < 2.5;   // tilted down to eye level: anything in the line of sight is left out
  const add = (o, margin) => {
    let k = o.t;
    if (low && o.hh > 0.6) {
      const tt = ((o.x - cx0) * sx + (o.z - cz0) * sz) / sl, ex = cx0 + sx * clamp(tt, 0, 1) - o.x, ez = cz0 + sz * clamp(tt, 0, 1) - o.z;
      if (tt > 0.08 && tt < 1.15 && ex * ex + ez * ez < ((TREE_CR[o.t] || 1) * o.s + 0.7) ** 2) return;
    }
    // a crown the camera sits in or under fills the screen with dark leaves: leave that tree out
    if (seeThru && o.hh > 2.5 && camera.position.y < o.y + o.hh + 1 && (o.x - camera.position.x) ** 2 + (o.z - camera.position.z) ** 2 < ((TREE_CR[o.t] || 2.6) * o.s + 0.8) ** 2) return;
    if (seeThru && !low && o.hh > 2.5) {
      const tt = clamp(((o.x - cx0) * sx + (o.z - cz0) * sz) / sl, -0.04, 1), ex = cx0 + sx * tt - o.x, ez = cz0 + sz * tt - o.z;
      if (tt > -0.04 && ex * ex + ez * ez < ((TREE_CR[o.t] || 2.6) * o.s * 1.05 + 1.2 + (S.inTruck ? 1.5 : 0)) ** 2 && o.y + o.hh > cy0 + sy * tt - 0.5) k = o.t + '~';
    }
    const im = INST[k]; if (!im || n[k] >= im.instanceMatrix.count) return;
    cullS.center.set(o.x, o.y + o.hh * 0.5, o.z); cullS.radius = o.hh * 0.7 + margin;
    if (!frustum.intersectsSphere(cullS)) return;
    im.instanceMatrix.array.set(o.m, n[k]++ * 16);
  };
  for (const c of chunks.values()) {
    const ccx = c.cx * CH + CH / 2, ccz = c.cz * CH + CH / 2;
    cullS.center.set(ccx, 20, ccz); cullS.radius = CH * 0.75 + 30;
    if (!frustum.intersectsSphere(cullS)) continue;
    for (const tr of c.trees) add(tr, 6);
    if ((ccx - px) ** 2 + (ccz - pz) ** 2 < (CR + CH) ** 2) for (const o of c.clutter) { const dx = o.x - px, dz = o.z - pz; if (dx * dx + dz * dz < CR2) add(o, 0.5); }
  }
  for (const t in INST) { INST[t].count = n[t]; INST[t].instanceMatrix.needsUpdate = true; }
  instDirty = false; instT = 0.2;
  lastCull = { x: camera.position.x, y: camera.position.y, z: camera.position.z, q: camera.quaternion.w + camera.quaternion.y * 3 };
}
function maybeCull(dt) {
  instT -= dt;
  const moved = Math.abs(camera.position.x - lastCull.x) + Math.abs(camera.position.z - lastCull.z) + Math.abs(camera.position.y - lastCull.y) > (iso() ? 0.6 : 2.5) || Math.abs(camera.quaternion.w + camera.quaternion.y * 3 - lastCull.q) > 0.03;
  if (instDirty || (instT <= 0 && moved)) rebuildInstances();
}
const viewRadius = () => settings.view ? 3 : 2;
const FAR_FOG = 2600;
let baseFog = FAR_FOG;
function streamChunks(fx, fz, all) {
  const R = viewRadius(), ccx = Math.floor(fx / CH), ccz = Math.floor(fz / CH);
  let built = 0; const need = [];
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (!chunks.has(ck(ccx + dx, ccz + dz))) need.push([dx * dx + dz * dz, ccx + dx, ccz + dz]);
  need.sort((a, b) => a[0] - b[0]);
  for (const [, x, z] of need) { if (!all && built >= 1) break; chunks.set(ck(x, z), buildChunk(x, z)); built++; instDirty = true; }
  for (const [k, c] of chunks) {
    if (Math.abs(c.cx - ccx) > R + 1 || Math.abs(c.cz - ccz) > R + 1) { scene.remove(c.mesh); c.mesh.geometry.dispose(); chunks.delete(k); instDirty = true; }
  }
  if (all) rebuildInstances();
  // once the whole square around you is built, the far terrain ducks under it
  if (need.length <= built) FAR_U.uBox.value.set((ccx - R) * CH, (ccz - R) * CH, (ccx + R + 1) * CH, (ccz + R + 1) * CH);
  const Rg = regionAt(fx, fz); if (farRegion !== Rg) buildFar(Rg);
}
// ---- far terrain: the whole region as one coarse mesh, so peaks and mesas stand on the horizon kilometres away.
// Inside the square of detailed chunks it sinks out of sight.
const FAR_U = { uBox: { value: new THREE.Vector4(1e9, 1e9, -1e9, -1e9) }, uStep: { value: 10 } };
const FAR_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
FAR_MAT.onBeforeCompile = sh => {
  sh.uniforms.uBox = FAR_U.uBox; sh.uniforms.uStep = FAR_U.uStep;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBox;\nuniform float uStep;\nvarying vec3 vFP;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{ float dIn = min(min(position.x - uBox.x, uBox.z - position.x), min(position.z - uBox.y, uBox.w - position.z));
  if (dIn > 0.0) transformed.y -= 0.8 + 40.0 * smoothstep(uStep * 0.9, uStep * 2.2, dIn); }
vFP = position;`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFP;\nfloat fh(vec2 p){ return fract(sin(dot(floor(p), vec2(127.1, 311.7))) * 43758.5453); }')
    .replace('#include <color_fragment>', `#include <color_fragment>
{ float n1 = fh(vFP.xz * 0.5), n2 = fh(vFP.xz * 0.06), n3 = fh(vFP.xz * 0.013);
  diffuseColor.rgb *= 0.84 + 0.12 * n1 + 0.1 * n2 + 0.08 * n3;
  float strata = fh(vec2(floor(vFP.y * 0.25 + n3 * 1.5), 7.0));
  vec3 nn = normalize(cross(dFdx(vFP), dFdy(vFP)));
  float steep = 1.0 - smoothstep(0.55, 0.8, abs(nn.y));
  diffuseColor.rgb *= 1.0 - steep * (0.12 + 0.18 * strata); }`);
};
FAR_MAT.customProgramCacheKey = () => 'far';
let farMesh = null, farRegion = null, farTrees = null;
const FAR_TREE_MAT = new THREE.MeshLambertMaterial({ vertexColors: false });
FAR_TREE_MAT.onBeforeCompile = sh => {
  sh.uniforms.uBox = FAR_U.uBox;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uBox;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{ vec3 ip = instanceMatrix[3].xyz; float dOut = max(max(uBox.x - ip.x, ip.x - uBox.z), max(uBox.y - ip.z, ip.z - uBox.w)); transformed *= smoothstep(4.0, 70.0, dOut); }`);
};
FAR_TREE_MAT.customProgramCacheKey = () => 'fartree';
function farRGB(x, z, h, slope, R) {
  const b = R.bio, alpine = b < -0.25, desert = b > 0.27;
  if (h < WATER - 0.3) return 0x2a6a92;
  if (saltK(x, z) > 0.55) return 0xeeede6;
  if (snowStatic(x, z, h) > 0.2) return slope > 1.3 ? 0x9aa2aa : 0xeef2f5;
  if (slope > 1.1) return desert ? (Math.floor(h / 9) % 3 ? 0xb4532a : 0xc8703c) : 0x76787b;
  if (desert) return h >= 16 ? (Math.floor(h / 30) % 2 ? 0xb85a2e : 0xc66a36) : 0xd49a5c;
  if (h > (alpine ? 175 : 120)) return 0x8a8c8e;
  const f = forest(Math.floor(x), Math.floor(z));
  if (alpine) return f > 0 ? 0x2c4e30 : 0x6f8c48;
  return f > 0.1 ? 0x4e6a3c : 0x97a070;
}
function buildFar(R) {
  farRegion = R;
  if (farMesh) { scene.remove(farMesh); farMesh.geometry.dispose(); }
  const N = isTouch ? 150 : 210, span = R.r * 2.3, st = span / N, x0 = R.x - span / 2, z0 = R.z - span / 2, W = N + 1;
  const pos = new Float32Array(W * W * 3), col = new Float32Array(W * W * 3), hs = new Float32Array(W * W);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) hs[j * W + i] = baseH(x0 + i * st, z0 + j * st);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = x0 + i * st, z = z0 + j * st, h = hs[k];
    const sx = (hs[j * W + Math.min(N, i + 1)] - hs[j * W + Math.max(0, i - 1)]) / (2 * st), sz = (hs[Math.min(N, j + 1) * W + i] - hs[Math.max(0, j - 1) * W + i]) / (2 * st);
    pos[k * 3] = x; pos[k * 3 + 1] = Math.max(h, WATER - 3); pos[k * 3 + 2] = z;
    tmpC.setHex(farRGB(x, z, h, Math.hypot(sx, sz), R)); col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
  }
  const idx = new Uint32Array(N * N * 6); let q = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i, b = a + 1, c = a + W, d = c + 1; idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = a; idx[q++] = c; idx[q++] = d; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals(); g.computeBoundingSphere();
  FAR_U.uStep.value = st;
  // forests out to the horizon: one cheap crown per forested spot
  if (farTrees) { scene.remove(farTrees); farTrees.dispose(); }
  const MAXT = isTouch ? 6000 : 14000, cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), mats = [];
  const alpine = R.bio < -0.25, desert = R.bio > 0.27, tc = new THREE.Color(), cols = [];
  for (let k = 0; k < 4 && mats.length < MAXT; k++) for (let j = 0; j < W && mats.length < MAXT; j++) for (let i = 0; i < W && mats.length < MAXT; i++) {
    const x = x0 + (i + hash(i, j, 300 + k)) * st, z = z0 + (j + hash(i, j, 310 + k)) * st;
    if (Math.hypot(x - R.x, z - R.z) > R.r * 1.1) continue;
    const f = forest(Math.floor(x), Math.floor(z)), h = hs[j * W + i];
    const dens = alpine ? (f > 0 ? 0.9 : 0.12) : desert ? (f > 0.05 ? 0.25 : 0.03) : (f > 0.1 ? 0.6 : 0.08);
    if (hash(i, j, 320 + k) > dens || h < WATER + 1 || h > (alpine ? 175 : 120) || saltK(x, z) > 0.3 || snowStatic(x, z, h) > 0.6 && !alpine) continue;
    const y = baseH(x, z), sz = alpine ? rand(14, 24) : desert ? rand(3, 6) : rand(4, 9), wd = alpine ? sz * 0.28 : sz * 0.55;
    mats.push(new THREE.Matrix4().makeScale(wd, sz, wd).setPosition(x, y - 0.5, z));
    cols.push(tc.setHex(alpine ? (hash(i, j, 330) < 0.15 ? 0x9a8a3a : 0x23402a) : desert ? 0x4a5e3e : 0x4c6238).clone().multiplyScalar(0.85 + hash(i, j, 331) * 0.3));
  }
  farTrees = new THREE.InstancedMesh(cone, FAR_TREE_MAT, Math.max(1, mats.length));
  mats.forEach((m, n) => { farTrees.setMatrixAt(n, m); farTrees.setColorAt(n, cols[n]); });
  farTrees.count = mats.length; farTrees.frustumCulled = false; scene.add(farTrees);
  farMesh = new THREE.Mesh(g, FAR_MAT); farMesh.receiveShadow = false; farMesh.frustumCulled = false; scene.add(farMesh);
  FAR_U.uBox.value.set(1e9, 1e9, -1e9, -1e9);
}

// ---------------------------------------------------------------- surface layer meshes (snow, mud, tracks)
const surfs = new Map(); let surfGen = 1, surfKey = '';
const SNOW_C = [0xf0f4f7, 0xe8eef3, 0xf6f8fa], PACK_C = 0xc6d3e2, DEEP_C = 0xadbccf, MUD_C = [0x5e4532, 0x56402e], RUT_C = 0x3a291c, WETMUD_C = 0x4a382a, PUDDLE_C = 0x6b8296;
function buildSurface(cx, cz) {
  // a 0.5 m vertex grid draped over the ground: powder has real depth, every track, rut and footprint is
  // a smooth dent in it, and its edge fades out along a ragged line instead of a stair-step
  const N = CH * 2, W = N + 1, ox = cx * CH, oz = cz * CH, nv = W * W;
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), al = new Float32Array(nv);
  let any = false;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const x = ox + i * 0.5, z = oz + j * 0.5, s = surfaceAt(x, z), k = j * W + i;
    const raw = snowRaw(x, z, s.g), snowA = smooth((raw - 0.01) / 0.05), mudA = raw > 0.06 ? 0 : smooth((s.mud - 0.08) / 0.12);
    let y = s.g + 0.04;
    if (snowA >= mudA && snowA > 0) {
      y = s.g + Math.max(0.03, s.snow);
      tmpC.setHex(SNOW_C[(hash(i + ox * 2, j + oz * 2, 3) * 3) | 0]).lerp(_sc2.setHex(PACK_C), smooth(s.c / 0.5)).lerp(_sc2.setHex(DEEP_C), smooth((s.c - 0.5) / 0.4));
      al[k] = snowA;
    } else if (mudA > 0) {
      y = s.g + 0.05 - Math.min(0.035, s.r * 0.25);
      const hex = s.r > 0.04 && S.wet > 0.4 ? PUDDLE_C : s.r > 0.05 ? RUT_C : s.mud > 0.6 ? WETMUD_C : MUD_C[(hash(i + ox * 2, j + oz * 2, 3) * 2) | 0];
      if (hex === PUDDLE_C) y = s.g + 0.06;
      tmpC.setHex(hex);
      al[k] = mudA;
    } else tmpC.setRGB(0.5, 0.5, 0.5);
    if (al[k] > 0) any = true;
    col[k * 4] = tmpC.r; col[k * 4 + 1] = tmpC.g; col[k * 4 + 2] = tmpC.b; col[k * 4 + 3] = al[k];
    pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
  }
  if (!any) return null;
  // bare rim vertices borrow a neighbour's colour so the fade doesn't go grey
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i; if (al[k] > 0) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const a = i + dx, b = j + dz; if (a < 0 || b < 0 || a >= W || b >= W) continue;
      const nk = b * W + a; if (!(al[nk] > 0)) continue;
      col[k * 4] = col[nk * 4]; col[k * 4 + 1] = col[nk * 4 + 1]; col[k * 4 + 2] = col[nk * 4 + 2]; pos[k * 3 + 1] = Math.max(pos[k * 3 + 1], groundAt(pos[k * 3], pos[k * 3 + 2]) + 0.04); break;
    }
  }
  const idx = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (al[a] + al[b] + al[c] + al[d] <= 0) continue;
    idx.push(a, d, b, a, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, SURF_MAT); mesh.receiveShadow = true;
  return mesh;
}
const _sc2 = new THREE.Color();
let surfT = 0;
function updateSurfaces(dt, fx, fz) {
  const key = Math.round(S.snowExtra * 10) + '|' + Math.round(S.wet * 10) + '|' + Math.round(SEASON_SNOW * 10);
  if (key !== surfKey) { surfKey = key; surfGen++; }
  const ccx = Math.floor(fx / CH), ccz = Math.floor(fz / CH), R = 2;
  for (const [k, s] of surfs) { const dx = s.cx - ccx, dz = s.cz - ccz; if (dx * dx + dz * dz > (R + 1) * (R + 1)) { if (s.mesh) { scene.remove(s.mesh); s.mesh.geometry.dispose(); } surfs.delete(k); } }
  surfT -= dt;
  const rebuild = (cx, cz) => {
    const k = ck(cx, cz), old = surfs.get(k);
    if (old && old.mesh) { scene.remove(old.mesh); old.mesh.geometry.dispose(); }
    const mesh = buildSurface(cx, cz); if (mesh) scene.add(mesh);
    surfs.set(k, { cx, cz, mesh, gen: surfGen }); surfDirty.delete(k);
  };
  let budget = 2;
  if (surfT <= 0) { // tracks being laid right now: rebuild the dirty chunks near the action
    surfT = 0.1;
    for (const k of surfDirty) { const s = surfs.get(k); if (!s) { surfDirty.delete(k); continue; } rebuild(s.cx, s.cz); if (--budget <= 0) break; }
  }
  if (budget <= 0) return;
  let best = null, bd = 1e9;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (dx * dx + dz * dz > R * R + 1) continue;
    const s = surfs.get(ck(ccx + dx, ccz + dz));
    if (!s || s.gen !== surfGen) { const d = dx * dx + dz * dz; if (d < bd) { bd = d; best = [ccx + dx, ccz + dz]; } }
  }
  if (best) rebuild(best[0], best[1]);
}

// ============================================================ pixel icons (2D sprites)
const PAL = { k: '#1a1a1a', b: '#7a4a2a', B: '#5a3420', g: '#8a8a8a', G: '#c8c8c8', o: '#ff7a1a', O: '#c4520a', y: '#ffd34d', r: '#c0302a', R: '#8a2020', w: '#f3e6c4', t: '#c49a5a', T: '#a07a44', f: '#5f7a4a', p: '#e88a8a', s: '#e0b48a', n: '#3f5a3a', c: '#2f74a3', d: '#d8c8a0', m: '#9aa0a8' };
const ICONS = {
  hand: ['............', '....ss.s....', '...sssss.s..', '...sssssss..', '..ssssssss..', '..sssssssss.', '..ssssssss..', '...sssssss..', '...ssssss...', '....bbbb....', '....bbbb....', '............'],
  rifle: ['............', '............', '.....kkk....', '....kkkkk...', 'kkkkkkkkkkbb', '.......bbbbb', '......kbbbbb', '......k..bbb', '..........bb', '............', '............', '............'],
  rod: ['...........k', '..........k.', '.........k..', '........k...', '.......k...w', '......k....w', '.....k.....w', '...gGk.....w', '...gb......r', '..bb.......w', '.bb.........', '............'],
  camp: ['............', '.....oO.....', '....ooOO....', '...oooOOO...', '..oooOOOOO..', '.oookkOOOOO.', 'ooookkOOOOOO', '............', '.....y......', '....yoy.....', '...BbBbB....', '............'],
  shovel: ['..........bb', '.........b.b', '........bb..', '.......b....', '......b.....', '.....b......', '..mmb.......', '.mmmm.......', 'mmmmm.......', 'mmmm........', '.mm.........', '............'],
  meat: ['............', '....rrrr....', '...rrRrrr...', '..rrrrrRrr..', '..rRrrrrrr..', '..rrrrrrRr..', '...rrRrrr...', '....rrrrww..', '.........ww.', '..........w.', '............', '............'],
  fish: ['............', '............', '..ffff......', '.ffffff...ff', 'kfffffff.ff.', 'fpppppppfff.', 'wwwwwwww.ff.', '.wwwwww...ff', '............', '............', '............', '............'],
  fire: ['.....o......', '....oo......', '....ooo.o...', '...oyoo.oo..', '..ooyyooooo.', '..oyyyyooo..', '..oyyyyyoo..', '...oyyyoo...', '..BbBbBbB...', '.BbB...BbB..', '............', '............'],
  can: ['............', '..kk..ggg...', '..rrrrrrr...', '..rRRRRRr...', '..rRrrrRr...', '..rRrrrRr...', '..rrRrRrr...', '..rrrRrrr...', '..rrRrRrr...', '..rrrrrrr...', '..RRRRRRR...', '............'],
  hide: ['............', '..t......t..', '..tttttttt..', '...tTttTt...', '...tttttt...', '...ttTttt...', '...tttttt...', '..tttttttt..', '..t......t..', '............', '............', '............'],
  antler: ['............', '.d.d...d.d..', '.d.d...d.d..', '.ddd.d.ddd..', '..d..d..d...', '..dd.d.dd...', '...ddddd....', '.....d......', '.....d......', '............', '............', '............'],
  gold: ['............', '............', '............', '....GG......', '...GGGG.....', '..GGgGGG....', '..GGGGgG....', '...GgGGG....', '....GGG.....', '............', '............', '............'],
  cooked: ['............', '....BBBB....', '...BbBBbB...', '..BbbbbbBB..', '..BbBbbbbB..', '..BbbbbBbB..', '...BBbbbB...', '....BBBBww..', '.........ww.', '..........w.', '............', '............'],
  truck: ['............', '............', '...tttt.....', '..tccttt....', '..tccttttt..', '.ttttttttttt', '.tttttttttt.', '.kkttttttkk.', 'kgkk....kgkk', '.kk......kk.', '............', '............'],
  coin: ['............', '....yyyy....', '...yOOOOy...', '..yOyyyyOy..', '..yOyOOyOy..', '..yOyyyyOy..', '..yOyOOyOy..', '..yOyyyyOy..', '...yOOOOy...', '....yyyy....', '............', '............'],
};
function drawIcon(cv, name) {
  const g = cv.getContext('2d'), rows = ICONS[name]; if (!rows) return;
  cv.width = 12; cv.height = 12; g.clearRect(0, 0, 12, 12);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (PAL[ch]) { g.fillStyle = PAL[ch]; g.fillRect(x, y, 1, 1); } }));
}
// Line icons (SVG, 24-unit grid, drawn in currentColor) replace the old pixel sprites everywhere in the UI.
const SVG_ICONS = {
  drop: '<path d="M12 3.2c3.2 4.2 5.6 7.4 5.6 10.6a5.6 5.6 0 0 1-11.2 0c0-3.2 2.4-6.4 5.6-10.6z"/><path d="M9.4 14.6a2.7 2.7 0 0 0 2 2.3"/>',
  hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V11M11 10.5V5a1.5 1.5 0 0 1 3 0v5.5M14 10.5V6a1.5 1.5 0 0 1 3 0v6M17 11a1.5 1.5 0 0 1 3 0v4a7 7 0 0 1-7 7h-1a6 6 0 0 1-4.9-2.6L4.4 16a1.6 1.6 0 0 1 2.6-1.8L8 15.5"/>',
  rifle: '<path d="M1.5 11.5h13l1.8-1.4h6.2v2.6l-5.8 1-2.2 3.6h-3l1.2-3.3H5.2L2.4 16z"/><path d="M7.5 8.2h7v2.2"/><path d="M6.6 9.3h1.4M14.5 9.3h1"/>',
  rod: '<path d="M3.5 20.5 19.5 3.5"/><path d="M19.5 3.5v13"/><path d="M19.5 16.5c0 1.6 1.2 2.6 2 2.6"/><circle cx="7.5" cy="16.5" r="2"/>',
  camp: '<path d="M2.5 20.5 12 4l9.5 16.5z"/><path d="M9 20.5l3-6 3 6"/><path d="M12 4 10 1.5M12 4l2-2.5"/>',
  shovel: '<path d="M14.5 9.5 20 4"/><path d="M18 2l4 4"/><path d="M14.8 9.2 12 6.5 5.8 12.7a3.6 3.6 0 0 0 5.1 5.1L17.1 11.6z"/>',
  meat: '<path d="M15.5 3.5a5 5 0 0 1 5 5c0 4.3-5 7.4-9.2 7.4l-3 3a2 2 0 1 1-2.8-2.8l3-3c0-4.2 3.6-9.6 7-9.6z"/><path d="M14 8.5c1 .2 1.6.8 1.8 1.8"/>',
  cooked: '<path d="M15.5 6.5a4.5 4.5 0 0 1 4.5 4.5c0 3.8-4.4 6.6-8.2 6.6l-2.6 2.6a1.8 1.8 0 1 1-2.5-2.5l2.6-2.6c0-3.7 3.2-8.6 6.2-8.6z"/><path d="M9 2.5c-1 1.2 1 2 0 3.3M12.5 1.5c-1 1.2 1 2 0 3.3"/>',
  fish: '<path d="M2.5 12c3.2-5 10.3-6 14.3 0-4 6-11.1 5-14.3 0z"/><path d="M16.8 12l4.7-3.6v7.2z"/><circle cx="7" cy="11" r=".9" fill="currentColor"/>',
  fire: '<path d="M12 2.5c3.4 4 6.2 6.3 6.2 10.6a6.2 6.2 0 0 1-12.4 0c0-3 1.8-4.6 3-6.4 0 2.2 1 3.4 2.2 3.4-.3-3 .1-5.4 1-7.6z"/><path d="M12 21.4c-1.7 0-3-1.3-3-3 0-1.6 1.6-2.7 3-4.4 1.4 1.7 3 2.8 3 4.4 0 1.7-1.3 3-3 3z"/>',
  can: '<path d="M5.5 6.5h9.5l3.5 3.5v11.5h-13z"/><path d="M7.5 6.5V3.5h4v3"/><path d="M8.5 10.5l7 7.5M15.5 10.5l-7 7.5"/>',
  hide: '<path d="M5 3.5l3 2.2h8l3-2.2-.8 5.2 2.3 4-3.3 1v4.2l-3 2.6h-4.4l-3-2.6v-4.2l-3.3-1 2.3-4z"/>',
  antler: '<path d="M12 21.5v-7"/><path d="M12 14.5c-4.2 0-6.3-3.2-6.3-7.4L3.6 3.8M5.7 7.1l3.2-3.4M7.9 11.2 4.5 10.3"/><path d="M12 14.5c4.2 0 6.3-3.2 6.3-7.4l2.1-3.3M18.3 7.1l-3.2-3.4M16.1 11.2l3.4-.9"/>',
  gold: '<path d="M5.5 16.5 7.6 10l5.1-3.2L18 10l1 6.5-5.4 3.2z"/><path d="M7.6 10l5.4 2.3 5-2.3M13 12.3v7.4"/>',
  truck: '<path d="M2 16.5V9h11.2l3.3 3.3h5.5v4.2"/><circle cx="6.3" cy="17.5" r="2"/><circle cx="17.3" cy="17.5" r="2"/><path d="M8.3 17.5h7M13.2 9v3.3h3.3"/>',
  star: '<path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17.1l-5.7 3.1 1.2-6.3-4.7-4.4 6.4-.8z"/>',
  paw: '<ellipse cx="12" cy="15.5" rx="4.2" ry="3.6"/><circle cx="6" cy="10" r="1.8"/><circle cx="9.6" cy="6.2" r="1.8"/><circle cx="14.4" cy="6.2" r="1.8"/><circle cx="18" cy="10" r="1.8"/>',
  hoof: '<path d="M6 20.5c0-6 1.5-12 5-17 .6 6 .4 11 1 17zM18 20.5c0-6-1.5-12-5-17-.6 6-.4 11-1 17z"/>',
  binos: '<circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M5 11l2-6h3l1 6M19 11l-2-6h-3l-1 6M11 13h2"/>',
  wrench: '<path d="M14.5 3.5a5 5 0 0 0-4.6 6.9L3.5 16.8a1.9 1.9 0 0 0 2.7 2.7l6.4-6.4a5 5 0 0 0 6.9-4.6l-3 3-2.8-.6-.6-2.8z"/>',
  rope: '<circle cx="12" cy="8" r="5"/><circle cx="12" cy="8" r="2"/><path d="M12 13v8.5M9 18l3 3.5 3-3.5"/>',
  camera: '<path d="M2.5 7.5h4l2-3h7l2 3h4v12h-19z"/><circle cx="12" cy="13" r="4"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M14.6 9.3c-.5-1-1.5-1.5-2.6-1.5-1.5 0-2.6.8-2.6 2s1 1.7 2.6 2 2.6.9 2.6 2.2-1.1 2.2-2.6 2.2c-1.1 0-2.1-.5-2.6-1.5M12 6.3v11.4"/>',
};
const svgIcon = name => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG_ICONS[name] || SVG_ICONS.coin}</svg>`;
const iconHTML = name => svgIcon(name);
const paintIcons = root => root.querySelectorAll('canvas[data-icon]').forEach(c => { const t = document.createElement('template'); t.innerHTML = svgIcon(c.dataset.icon); const el = t.content.firstChild; el.dataset.icon = c.dataset.icon; c.replaceWith(el); });
paintIcons(document);

// ============================================================ audio (synthesised)
let tyreNode = null, crickets = null, cicadas = null;
let AC = null, master = null, out = null, noiseBuf = null, eng = null, wind = null, rainNode = null, winchNode = null, waterNode = null, verb = null;
let ambBus = null, roofNode = null, leafNode = null, alpNode = null, echoC = 0.4, echoCT = 0; // soundscape (audio depth pass)
function audioInit() {
  if (AC) { if (AC.state === 'suspended') AC.resume().catch(() => {}); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = settings.vol;
    // gentle bus compression keeps rifle shots and thunder from clipping on phone speakers
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25;
    master.connect(comp); comp.connect(AC.destination); out = master;
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // a short synthetic room/canyon reverb shared by distant calls and echoes
    const ir = AC.createBuffer(2, AC.sampleRate * 2.4 | 0, AC.sampleRate);
    for (let c = 0; c < 2; c++) { const ch = ir.getChannelData(c); for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / ch.length, 3.2); }
    const conv = AC.createConvolver(); conv.buffer = ir; const vg = AC.createGain(); vg.gain.value = 0.5; conv.connect(vg); vg.connect(master); verb = conv;
    // the outdoors goes through one lowpass: wide open on foot, closed down in the cab or the tent
    ambBus = AC.createBiquadFilter(); ambBus.type = 'lowpass'; ambBus.frequency.value = 18000; ambBus.Q.value = 0.5; ambBus.connect(master);
    const loopNoise = (type, f, gain, q = 0.7, dest = ambBus) => { const n = AC.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const fl = AC.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = AC.createGain(); g.gain.value = gain; n.connect(fl); fl.connect(g); g.connect(dest); n.start(0, Math.random() * 1.5); return { f: fl, g }; };
    roofNode = loopNoise('bandpass', 380, 0, 0.8, master); // rain drumming on the cab roof or the tent fly
    leafNode = loopNoise('bandpass', 2600, 0, 0.5);      // leaves and needles hissing in the wind under trees
    alpNode = loopNoise('lowpass', 140, 0, 0.9);         // the deep roar of high mountain wind
    // engine: a looped buffer holding one full engine cycle (two crank turns) of exhaust pulses, one per cylinder,
    // pitched by revs. Soft saturation, a low exhaust 'body' resonance and a throttle-opened lowpass give it weight.
    const sat = AC.createWaveShaper(); { const n = 1024, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.tanh(x * 2.2) / Math.tanh(2.2); } sat.curve = c; }
    const body = AC.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 85; body.Q.value = 0.9; body.gain.value = 7;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; f.Q.value = 0.6;
    const hp = AC.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 28;
    const g = AC.createGain(); g.gain.value = 0; sat.connect(body); body.connect(f); f.connect(hp); hp.connect(g); g.connect(master);
    eng = { g, f, body, sat, src: null, key: '' };
    wind = loopNoise('lowpass', 420, 0.035);
    rainNode = loopNoise('highpass', 1400, 0);
    waterNode = loopNoise('bandpass', 650, 0, 0.6);
    const wo = AC.createOscillator(); wo.type = 'square'; wo.frequency.value = 95; const wg = AC.createGain(); wg.gain.value = 0;
    const wf = AC.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 700; wo.connect(wf); wf.connect(wg); wg.connect(master); wo.start();
    winchNode = { o: wo, g: wg };
    // a second, detuned engine voice and an idle 'lope' give the motor body; the intake hiss rises with throttle
    eng.intake = loopNoise('bandpass', 900, 0, 1.4, master); eng.rpm = 800; eng.gear = 1;
    // tyres on the ground: one noise voice re-tuned per surface (gravel crunch, sand hiss, snow squeak, mud slop, tarmac-like rock hum)
    tyreNode = loopNoise('bandpass', 1200, 0, 1, master);
    // insects: a pulsing bed (crickets at night, cicadas on hot afternoons) amplitude-modulated by a slow square
    const mkBed = (fc, q, rate) => {
      const n = AC.createBufferSource(); n.buffer = noiseBuf; n.loop = true; const fl = AC.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = fc; fl.Q.value = q;
      const am = AC.createGain(); am.gain.value = 0.5; const lfo = AC.createOscillator(); lfo.type = 'square'; lfo.frequency.value = rate; const lfoG = AC.createGain(); lfoG.gain.value = 0.5; lfo.connect(lfoG); lfoG.connect(am.gain);
      const g = AC.createGain(); g.gain.value = 0; n.connect(fl); fl.connect(am); am.connect(g); g.connect(ambBus); n.start(0, Math.random()); lfo.start(); return { g, lfo, f: fl };
    };
    crickets = mkBed(4400, 12, 2.6); cicadas = mkBed(5600, 4, 38);
  } catch (e) { AC = null; }
}
// play fn's sounds from a world position: stereo pan by bearing, distance falloff, more reverb when far
const fin = (v, d = 0) => Number.isFinite(v) ? v : d;
function atPos(x, z, fn, wet = 0) {
  if (!AC || !Number.isFinite(x) || !Number.isFinite(z)) return;
  const dx = x - S.p.x, dz = z - S.p.z, dist = Math.hypot(dx, dz), ang = Math.atan2(dx, dz) - Math.atan2(-Math.sin(S.camYaw), -Math.cos(S.camYaw));
  const g = AC.createGain(); g.gain.value = 1 / (1 + dist / 40);
  let node = g;
  if (AC.createStereoPanner) { const pn = AC.createStereoPanner(); pn.pan.value = clamp(-Math.sin(ang), -1, 1) * 0.8; g.connect(pn); node = pn; }
  const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000 / (1 + dist / 60); node.connect(lp); lp.connect(ambBus || master);
  if (verb) { const s = AC.createGain(); s.gain.value = Math.min(0.95, wet + dist / 250 + echoC * 0.35); lp.connect(s); s.connect(verb); }
  out = g; try { fn(); } finally { out = master; }
}
function noiseHit(dur, freq, gain, type = 'lowpass', q = 0.7, delay = 0) {
  if (!AC) return;
  const s = AC.createBufferSource(); s.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(); const t = AC.currentTime + delay;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(out || master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(freq, dur, type = 'square', gain = 0.08, slide = 0, delay = 0, attack = 0.004) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(out || master); o.start(t); o.stop(t + dur + 0.05);
}
// a pitch contour [[t, hz], ...] with vibrato: bugles, howls, hoots and songbird phrases
function call(pts, dur, gain, type = 'sine', vib = 0, delay = 0) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(pts[0][1], t);
  for (const [k, hz] of pts.slice(1)) o.frequency.exponentialRampToValueAtTime(hz, t + k * dur);
  if (vib) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = 6; lg.gain.value = vib; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + 0.05); }
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(0.06, dur * 0.2)); g.gain.setValueAtTime(gain, t + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(out || master); o.start(t); o.stop(t + dur + 0.05);
}
// rifle echoes off real terrain: walk out along 16 bearings; the first rise well above you is a reflector.
// delay = there and back at 343 m/s; level by distance and wall height; panned to the side it came from
function shotEchoes(boom) {
  if (!AC) return;
  const hits = [], h0 = S.p.y + 1.5;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * 6.283, cx = Math.cos(a), cz = Math.sin(a);
    for (let d = 40; d <= 900; d += d < 200 ? 20 : 45) {
      const rise = groundAt(S.p.x + cx * d, S.p.z + cz * d) - h0;
      if (rise > 10 + d * 0.025) { hits.push({ x: S.p.x + cx * d, z: S.p.z + cz * d, d, w: Math.min(1, rise / 60) }); break; }
    }
  }
  hits.sort((a, b) => b.w / (1 + b.d / 180) - a.w / (1 + a.d / 180));
  for (const e of hits.slice(0, 5)) {
    const delay = 2 * e.d / 343, g = 0.5 * boom * e.w / (1 + e.d / 160);
    atPos(e.x, e.z, () => { noiseHit(0.9 + e.d / 600, 900 / (1 + e.d / 300) + 150, g, 'lowpass', 0.7, delay); noiseHit(0.5, 320, g * 0.6, 'lowpass', 0.7, delay + 0.06); }, 0.6);
  }
}
// regional voices for the ambience scheduler
const VOICE = {
  raven() { call([[0, 520], [0.4, 470], [1, 430]], 0.32, 0.05, 'sawtooth', 8); call([[0, 500], [1, 420]], 0.28, 0.04, 'sawtooth', 8, 0.45); },
  wren() { for (let i = 0; i < 9; i++) tone(3600 - i * 210, 0.07, 'sine', 0.022, 3500 - i * 210, i * 0.085); }, // the canyon wren's falling laugh
  pika() { tone(2900, 0.09, 'sine', 0.03, 2500); tone(2950, 0.08, 'sine', 0.025, 2550, 0.22); },
  creak() { tone(rand(140, 220), rand(0.6, 1.2), 'sawtooth', 0.012, rand(110, 180), 0, 0.2); },
  woodpecker() { const n = 12 + (Math.random() * 10 | 0); for (let i = 0; i < n; i++) noiseHit(0.018, 1800, 0.06, 'bandpass', 4, i * 0.045); },
  lap() { noiseHit(0.5, 500, 0.05, 'lowpass', 0.8); noiseHit(0.35, 900, 0.025, 'bandpass', 1, 0.25); },
  rockfall() { for (let i = 0; i < 7; i++) noiseHit(0.12, 600 + rand(0, 900), 0.05 / (1 + i * 0.3), 'bandpass', 2, i * rand(0.08, 0.2)); },
};
// how enclosed the player is: canyon walls and ridges throw the rifle report back
function echoK() {
  let rise = 0;
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283; rise += Math.max(0, groundAt(S.p.x + Math.cos(a) * 70, S.p.z + Math.sin(a) * 70) - S.p.y); }
  return clamp(rise / 8 / 18, 0.15, 1);
}
const BIRDS = [
  () => call([[0, 2600], [0.3, 2300], [0.55, 3100], [1, 1900]], 0.9, 0.025, 'sine', 40), // meadowlark-ish flute run
  () => { call([[0, 3900], [1, 3850]], 0.28, 0.02); call([[0, 3400], [1, 3350]], 0.3, 0.02, 'sine', 0, 0.36); }, // "fee-bee"
  () => { for (let i = 0; i < 5; i++) tone(rand(3000, 4200), 0.05, 'sine', 0.018, rand(2500, 4500), i * 0.08); }, // finch trill
  () => { noiseHit(0.18, 1500, 0.05, 'bandpass', 4); noiseHit(0.18, 1500, 0.05, 'bandpass', 4, 0.22); }, // jay scold
  () => call([[0, 420], [1, 360]], 0.32, 0.04, 'square', 12), // raven croak
  () => { for (let i = 0; i < 9; i++) call([[0, 3400 - i * 180], [1, 3000 - i * 190]], 0.09, 0.022, 'sine', 0, i * 0.1); }, // canyon-wren cascade
  () => { tone(2900, 0.07, 'sine', 0.018); for (let i = 0; i < 4; i++) noiseHit(0.05, 3300, 0.018, 'bandpass', 5, 0.12 + i * 0.07); }, // chickadee "chick-a-dee-dee"
];
// One engine cycle at 1200 rpm (0.1 s): a pulse per cylinder. Each pulse is a sharp pressure kick that rings at the
// exhaust's resonance and dies away; cylinders differ a little in strength and timing (a cross-plane V8 lopes).
const ENG_RPM0 = 1200;
function engineBuffer(cyl, miss) {
  const sr = AC.sampleRate, N = Math.round(sr * 120 / ENG_RPM0), buf = AC.createBuffer(1, N, sr), d = buf.getChannelData(0);
  let seed = cyl * 977 + 13; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lopey = cyl === 8 ? 0.06 : cyl === 5 ? 0.03 : 0.015, ring = cyl >= 8 ? 150 : cyl === 6 ? 175 : 200;
  for (let c = 0; c < cyl; c++) {
    if (miss && c === 2) continue; // the dead cylinder: a gap in the beat
    const at = (c / cyl + (rnd() - 0.5) * lopey) * N, amp = 0.75 + rnd() * 0.35, r2 = ring * (0.9 + rnd() * 0.2);
    for (let k = 0; k < N; k++) {
      const t = ((k - at + N) % N) / sr; if (t > 0.05) continue;
      d[k] += amp * (Math.exp(-t * 90) * Math.sin(2 * Math.PI * r2 * t) * 0.7 + Math.exp(-t * 35) * Math.sin(2 * Math.PI * 38 * t) * 0.9 + (rnd() - 0.5) * Math.exp(-t * 220) * 0.35);
    }
  }
  let mean = 0; for (let k = 0; k < N; k++) mean += d[k] / N; let mx = 0; for (let k = 0; k < N; k++) { d[k] -= mean; mx = Math.max(mx, Math.abs(d[k])); } for (let k = 0; k < N; k++) d[k] /= mx || 1;
  return buf;
}
const engBufs = {};
function engineVoice(cyl, miss) {
  const key = cyl + (miss ? 'm' : ''); if (!eng || eng.key === key) return;
  const b = engBufs[key] || (engBufs[key] = engineBuffer(cyl, miss));
  const src = AC.createBufferSource(); src.buffer = b; src.loop = true; src.playbackRate.value = eng.rpm / ENG_RPM0 || 0.6; src.connect(eng.sat); src.start();
  if (eng.src) { const o = eng.src; try { o.stop(AC.currentTime + 0.05); } catch (e) {} setTimeout(() => o.disconnect(), 200); }
  eng.src = src; eng.key = key; eng.cyl = cyl;
}
const rigCyl = id => id === 'ridgeback' || id === 'cruiser70' || id === 'basin' ? 8 : id === 'quattro' ? 5 : id === 'juniper' || id === 'defender' ? 4 : 6;
const sfx = {
  tick() { tone(1400, 0.03, 'sine', 0.06); }, // menu highlight moved
  shot(G) { // each gun its own report: [body Hz, crack length, boom, echo]
    const [hz, len, boom, ech] = (G && G.snd) || [95, 0.55, 1, 1];
    noiseHit(len, 1800 + hz * 9, boom, 'lowpass', 0.6); noiseHit(len * 2, 300 + hz * 2.2, 0.8 * boom); tone(hz * 0.75, len * 0.65, 'sine', 0.6 * boom, hz * 0.36);
    if (G && G.pellets) noiseHit(len * 0.6, 900, 0.5 * boom, 'bandpass', 0.8); // the shotgun's flat whump
    const e = echoK() * ech;
    for (let i = 1; i <= 4; i++) noiseHit(0.7 + i * 0.25, 700 / i + 180, 0.25 * e * boom / i, 'lowpass', 0.7, 0.3 + i * 0.55 * (1.2 - e * 0.5) + rand(0, 0.12));
    shotEchoes(boom * ech); if (XT && S) XT.onShot(S.p.x, S.p.z); // and a slap back from every cliff and ridge that faces you, at the right delay and side
    if (G && G.look && G.look.lever) { tone(900, 0.03, 'square', 0.05, 0, 0.35); noiseHit(0.05, 2600, 0.12, 'bandpass', 3, 0.42); }
    if (G && G.look && G.look.pump) { noiseHit(0.06, 1800, 0.18, 'bandpass', 2, 0.4); noiseHit(0.06, 2200, 0.18, 'bandpass', 2, 0.55); }
  },
  splash() { noiseHit(0.5, 900, 0.35, 'bandpass', 1.2); },
  plop() { tone(380, 0.15, 'sine', 0.25, 120); },
  click() { tone(900, 0.03, 'square', 0.05); },
  reload() { noiseHit(0.05, 3000, 0.12, 'bandpass', 3); tone(500, 0.05, 'square', 0.06); noiseHit(0.06, 2200, 0.15, 'bandpass', 3, 0.25); tone(600, 0.05, 'square', 0.06, 0, 0.9); noiseHit(0.05, 3500, 0.12, 'bandpass', 3, 0.92); },
  jingle(notes) { notes.forEach((n, i) => { tone(n, 0.22, 'triangle', 0.07, 0, i * 0.1); tone(n * 2, 0.12, 'sine', 0.02, 0, i * 0.1); }); },
  chirp() { const set = fxBiome > 0.27 ? [0, 2, 4, 5, 5] : fxBiome < -0.25 ? [1, 1, 3, 2, 6] : [0, 0, 2, 3, 4, 6]; BIRDS[set[Math.random() * set.length | 0]](); },
  cricket() { for (let i = 0; i < 3; i++) tone(4200, 0.03, 'square', 0.012, 0, i * 0.06); },
  owl() { call([[0, 390], [1, 360]], 0.35, 0.05, 'sine', 3); call([[0, 380], [1, 350]], 0.5, 0.05, 'sine', 3, 0.5); call([[0, 370], [1, 330]], 0.4, 0.04, 'sine', 3, 1.15); },
  coyote() { call([[0, 500], [0.25, 1100], [0.7, 980], [1, 600]], 1.6, 0.05, 'sine', 25); for (let i = 0; i < 4; i++) call([[0, 900], [1, 1300]], 0.18, 0.025, 'sine', 30, 1.7 + i * 0.2); },
  bugle() { call([[0, 380], [0.2, 1500], [0.65, 1650], [1, 900]], 2.2, 0.06, 'sine', 18); call([[0, 190], [1, 120]], 0.35, 0.05, 'sawtooth', 0, 2.25); call([[0, 180], [1, 110]], 0.3, 0.04, 'sawtooth', 0, 2.75); },
  snort() { noiseHit(0.35, 900, 0.3, 'bandpass', 1.5); },
  hooves() { for (let i = 0; i < 6; i++) noiseHit(0.06, 300, 0.12, 'lowpass', 1, i * 0.11 + rand(0, 0.04)); },
  door() { tone(140, 0.12, 'square', 0.08, 90); noiseHit(0.12, 600, 0.12); },
  thunder(close = 0.5) { if (close > 0.6) { noiseHit(0.25, 4200, 0.5 * close, 'highpass', 0.6); noiseHit(0.6, 1600, 0.5 * close); } noiseHit(2.8, 180, 0.6 + close * 0.5); noiseHit(1.4, 400, 0.25 + close * 0.3); noiseHit(3.5 + (1 - close) * 2, 90, 0.5, 'lowpass', 0.7, 0.6 - close * 0.4); },
  dig() { noiseHit(0.25, 1800, 0.25, 'bandpass', 2); },
  clunk() { tone(90, 0.2, 'square', 0.15, 50); noiseHit(0.2, 600, 0.3); },
  cash() { tone(1318, 0.08, 'triangle', 0.06); tone(1760, 0.14, 'triangle', 0.06, 0, 0.08); },
  // workshop: an air impact gun, a hand ratchet, parts seating, the lift's hydraulics and a paint gun
  thud(k = 1) { noiseHit(0.16, 220, 0.3 * k, 'lowpass', 1); tone(62, 0.18, 'sine', 0.28 * k); noiseHit(0.05, 900, 0.08 * k, 'bandpass', 2, 0.02); },
  impact() { for (let i = 0; i < 14; i++) { noiseHit(0.03, 2400 + Math.random() * 600, 0.05, 'bandpass', 3, i * 0.028); tone(170 + Math.random() * 20, 0.03, 'sawtooth', 0.02, 0, i * 0.028); } },
  ratchet() { for (let i = 0; i < 6; i++) noiseHit(0.02, 4200, 0.04, 'bandpass', 6, i * 0.07); },
  clunk() { tone(95, 0.16, 'sine', 0.12, 60); noiseHit(0.08, 600, 0.06, 'lowpass', 1); },
  liftHum() { tone(58, 0.4, 'sawtooth', 0.025, 62, 0, 0.05); tone(116, 0.4, 'sine', 0.015, 0, 0, 0.05); },
  spray() { noiseHit(1.1, 5200, 0.05, 'highpass', 0.5); },
  step(kind, hard) {
    // quiet and soft: a muffled footfall plus a faint layer for the ground underfoot, varied every step
    const g = (hard ? 1.25 : 1) * rand(0.75, 1.1) * 0.35, f = rand(0.85, 1.15);
    noiseHit(0.09, 380 * f, 0.05 * g, 'lowpass', 0.6);
    if (kind === 'snow') noiseHit(0.13, 1500 * f, 0.022 * g, 'lowpass', 0.7, 0.02);
    else if (kind === 'mud') tone(110 * f, 0.1, 'sine', 0.018 * g, 70);
    else if (kind === 'water') noiseHit(0.18, 800 * f, 0.03 * g, 'lowpass', 0.8);
    else if (kind === 'rock') noiseHit(0.04, 1600 * f, 0.014 * g, 'bandpass', 1.2);
    else if (kind === 'grass') noiseHit(0.12, 3200 * f, 0.01 * g, 'highpass', 0.5, 0.01);
    else if (kind === 'sand') noiseHit(0.1, 2200 * f, 0.012 * g, 'lowpass', 0.5, 0.01);
    else noiseHit(0.06, 900 * f, 0.016 * g, 'lowpass', 0.7);
  },
};

// ============================================================ input
const keys = new Set(), hit = new Set();
const I = { mx: 0, my: 0, lx: 0, ly: 0, use: false, aim: false, sprint: false, mode: isTouch ? 'touch' : 'kb', P: {} };
let mouseDX = 0, mouseDY = 0, mouseUse = false, mouseAim = false, dragging = false, pauseGuard = false, isTouchEvent = false, playing = false;
const touchHeld = new Set(); let touchLX = 0, touchLY = 0, stickV = { x: 0, y: 0 };
const driveT = { steer: 0, gas: false, brake: false }; // the phone's driving controls
const padPrev = [];
addEventListener('keydown', e => {
  if (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT') return;
  if (!keys.has(e.code)) hit.add(e.code);
  keys.add(e.code); I.mode = 'kb'; document.body.classList.remove('pad');
  if (playing && ['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouseUse = mouseAim = false; touchHeld.clear(); });
canvas.addEventListener('mousedown', e => {
  if (!playing || isTouchEvent) return;
  audioInit(); I.mode = 'kb'; document.body.classList.remove('pad');
  if (document.pointerLockElement !== canvas) { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (err) {} dragging = true; }
  if (e.button === 0) { mouseUse = true; hit.add('Mouse0'); }
  if (e.button === 2) mouseAim = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseUse = false; if (e.button === 2) mouseAim = false; dragging = false; });
let lockSkip = 0;   // Chrome can report one huge jump right after the pointer locks; drop it
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas || dragging) { if (lockSkip > 0 || Math.abs(e.movementX) > 280 || Math.abs(e.movementY) > 280) { lockSkip--; return; } mouseDX += e.movementX; mouseDY += e.movementY; } });
document.addEventListener('pointerlockchange', () => { lockSkip = 2; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (playing && !panelOpen()) hit.add(e.deltaY > 0 ? 'WheelDown' : 'WheelUp'); }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && playing && !panelOpen() && I.mode === 'kb' && !pauseGuard) openPanel('pack'); });
addEventListener('touchstart', () => { isTouchEvent = true; if (I.mode !== 'touch') { I.mode = 'touch'; document.body.classList.add('touch'); document.body.classList.remove('pad'); } }, { passive: true, capture: true });
if (isTouch) document.body.classList.add('touch');
// touch buttons swap meaning in a vehicle
const TRUCK_ALT = { aim: 'winch', sprint: 'low', eat: 'lock' };
{
  const zone = $('stickzone'), stick = $('stick'), knob = stick.firstElementChild;
  let sid = null, sx = 0, sy = 0;
  zone.addEventListener('pointerdown', e => {
    audioInit(); sid = e.pointerId; sx = e.clientX; sy = e.clientY; zone.setPointerCapture(sid);
    stick.style.display = 'block'; stick.style.left = (sx - 60) + 'px'; stick.style.top = (sy - 60 - zone.getBoundingClientRect().top) + 'px';
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== sid) return;
    let dx = (e.clientX - sx) / 50, dy = (e.clientY - sy) / 50; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    stickV = { x: dx, y: -dy }; knob.style.transform = `translate(${dx * 38}px,${dy * 38}px)`;
  });
  const end = e => { if (e.pointerId !== sid) return; sid = null; stickV = { x: 0, y: 0 }; stick.style.display = 'none'; knob.style.transform = ''; };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  const look = $('lookzone'); const lp = new Map();
  look.addEventListener('pointerdown', e => { audioInit(); lp.set(e.pointerId, [e.clientX, e.clientY]); look.setPointerCapture(e.pointerId); });
  look.addEventListener('pointermove', e => { const p = lp.get(e.pointerId); if (!p) return; touchLX += e.clientX - p[0]; touchLY += e.clientY - p[1]; lp.set(e.pointerId, [e.clientX, e.clientY]); });
  const lend = e => lp.delete(e.pointerId);
  look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
  document.querySelectorAll('#zoomui button').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); opticZoom(+b.dataset.z); }));
  // driving: a steering wheel you drag left and right, gas and brake pedals, and toggles for the drivetrain
  const steer = $('steer'), wheel = $('wheel'); let wid = null, wx0 = 0;
  steer.addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); wid = e.pointerId; wx0 = e.clientX; steer.setPointerCapture(wid); steer.classList.add('on', 'used'); });
  steer.addEventListener('pointermove', e => {
    if (e.pointerId !== wid) return;
    let v = (e.clientX - wx0) / 72; if (Math.abs(v) > 1) { wx0 += (e.clientX - wx0) - Math.sign(v) * 72; v = Math.sign(v); }
    driveT.steer = v; wheel.style.transform = `rotate(${v * 110}deg)`;
  });
  const wend = e => { if (e.pointerId !== wid) return; wid = null; driveT.steer = 0; wheel.style.transform = ''; steer.classList.remove('on'); };
  steer.addEventListener('pointerup', wend); steer.addEventListener('pointercancel', wend);
  document.querySelectorAll('#pedals button').forEach(b => {
    const p = b.dataset.p, ids = new Set();
    const on = e => { e.preventDefault(); audioInit(); ids.add(e.pointerId); try { b.setPointerCapture(e.pointerId); } catch (er) {} driveT[p] = true; b.classList.add('on'); if (navigator.vibrate) navigator.vibrate(8); };
    const off = e => { ids.delete(e.pointerId); if (!ids.size) { driveT[p] = false; b.classList.remove('on'); } };
    b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off);
  });
  document.querySelectorAll('#dtog button').forEach(b => b.addEventListener('pointerdown', e => {
    e.preventDefault(); audioInit(); const d = b.dataset.d;
    hit.add(d === 'exit' ? 'T_interact' : 'T_' + d); if (navigator.vibrate) navigator.vibrate(10);
  }));
  // the touch "More" button opens the less-used actions beside it; any of them, or a second tap, folds them away
  { let foldT = 0; const fold = () => { document.body.classList.remove('tmore'); $('tmore').setAttribute('aria-expanded', 'false'); clearTimeout(foldT); };
    $('tmore').addEventListener('pointerdown', e => { e.preventDefault(); audioInit(); sfx.click(); const on = document.body.classList.toggle('tmore'); $('tmore').setAttribute('aria-expanded', on); clearTimeout(foldT); if (on) foldT = setTimeout(fold, 6000); });
    document.querySelectorAll('#tmenu .tsub button').forEach(b => b.addEventListener('pointerup', () => setTimeout(fold, 120))); }
  $('prompt').addEventListener('pointerdown', e => { if (I.mode !== 'touch') return; e.preventDefault(); audioInit(); hit.add('T_interact'); }); // tap the prompt itself to do it
  document.querySelectorAll('#tbtns button, #tmenu button').forEach(b => {
    const t = b.dataset.t;
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); audioInit();
      if (S.inTruck && TRUCK_ALT[t]) { hit.add('T_' + TRUCK_ALT[t]); return; }
      if (t === 'aim' || t === 'sprint') { if (touchHeld.has(t)) { touchHeld.delete(t); b.classList.remove('on'); } else { touchHeld.add(t); b.classList.add('on'); } return; }
      touchHeld.add(t); hit.add('T_' + t);
    });
    const up = () => { if (t !== 'aim' && t !== 'sprint') touchHeld.delete(t); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
}
function pollInput(dt) {
  const k = c => keys.has(c), tap = n => hit.has(n);
  let mx = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  let my = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  const sens = settings.sens, inv = settings.invertY ? -1 : 1;
  let lx = mouseDX * 0.0026 * sens + touchLX * 0.006 * sens, ly = (mouseDY * 0.0026 * sens + touchLY * 0.006 * sens) * inv;
  mouseDX = mouseDY = touchLX = touchLY = 0;
  let use = mouseUse || touchHeld.has('use') || (k('Space') && !S.inTruck);
  if (touchHeld.has('aim') && (S.inTruck || swimming || (S.tool !== 0 && S.tool !== 1 && !S.onTower) || panelOpen())) { touchHeld.delete('aim'); const ab = document.querySelector('[data-t="aim"]'); if (ab) ab.classList.remove('on'); }
  let aim = mouseAim || (touchHeld.has('aim') && !S.inTruck) || window.__dbgAim === true;
  let sprint = k('ShiftLeft') || k('ShiftRight') || (touchHeld.has('sprint') && !S.inTruck);
  const P = {
    interact: tap('KeyE') || tap('T_interact'), use: tap('Mouse0') || tap('T_use') || (tap('Space') && !S.inTruck),
    eat: tap('KeyF') || tap('T_eat'), reload: tap('KeyR'), journal: tap('Tab') || tap('KeyI') || tap('KeyJ') || tap('T_journal'),
    map: tap('KeyM') || tap('T_map'), esc: tap('Escape'), toolNext: tap('WheelDown') || tap('KeyQ'), toolPrev: tap('WheelUp'),
    tool: tap('Digit1') ? 0 : tap('Digit2') ? 1 : tap('Digit3') ? 2 : tap('Digit4') ? 3 : tap('Digit5') ? 4 : -1,
    winch: tap('KeyG') || tap('T_winch'), low: tap('KeyL') || tap('T_low'), lock: tap('KeyK') || tap('T_lock'),
    brake: k('Space') && S.inTruck,
    view: tap('KeyV') || tap('T_view'), torch: tap('KeyT') || tap('T_torch'), camp: tap('KeyC') || tap('T_camp'),
    yell: tap('KeyY') || tap('T_yell'), photo: tap('KeyP') || tap('T_photo'), phone: tap('KeyN') || tap('T_phone'), dog: tap('KeyH') || tap('T_dog'), ping: tap('KeyZ') || tap('Mouse1') || tap('T_ping'), radio: tap('KeyB') || tap('T_radio'),
  };
  if (stickV.x || stickV.y) { mx = stickV.x; my = stickV.y; if (Math.hypot(mx, my) > 0.97 && !S.inTruck) sprint = true; }
  if (S.inTruck && (driveT.steer || driveT.gas || driveT.brake)) { // brake slows you, then reverses once stopped
    mx = driveT.steer;
    my = driveT.gas && !driveT.brake ? 1 : driveT.brake && !driveT.gas ? (Math.abs(VR.vf) > 0.6 && VR.vf > 0 ? 0 : -1) : 0;
    if (driveT.brake && VR.vf > 0.6) P.brake = true;
  }
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const gp of pads) {
    if (!gp) continue;
    const dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
    const bv = i => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
    const b = i => gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4);
    const prev = padPrev[gp.index] || [];
    const tp = i => b(i) && !prev[i];
    const ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0), rx = dz(gp.axes[2] || 0), ry = dz(gp.axes[3] || 0);
    if ((ax || ay || rx || ry || gp.buttons.some(x => x.pressed)) && I.mode !== 'pad') { I.mode = 'pad'; document.body.classList.remove('touch'); document.body.classList.add('pad'); }
    if (ax || ay) { mx = ax; my = -ay; }
    lx += rx * 2.6 * dt * sens; ly += ry * 2.0 * dt * sens * inv; // the right stick still turns the garage camera
    if (NAV && NAV.active) { // a menu has the pad: only Start and Select still toggle the journal and map
      if (ax || ay) { mx = 0; my = 0; }
      if (tp(9)) P.journal = true; if (tp(8)) P.map = true;
      padPrev[gp.index] = gp.buttons.map(x => x.pressed || x.value > 0.4); continue;
    }
    if (S.inTruck) {
      const t = bv(7) - bv(6); if (Math.abs(t) > 0.05) my = t;
      if (b(1)) P.brake = true;
      if (tp(2)) P.winch = true;
      if (tp(13)) P.low = true;
      if (tp(14)) P.lock = true;
      if (tp(15)) P.radio = true;
    } else {
      if (b(7)) use = true; if (tp(7)) P.use = true;
      if (b(6)) aim = true;
      if (tp(1)) P.eat = true;
      if (tp(2)) P.reload = true;
      if (tp(14)) P.toolPrev = true;
      if (tp(15)) P.toolNext = true;
      if (tp(12)) P.torch = true;
      if (tp(3)) P.camp = true;
      if (tp(13)) P.yell = true;
    }
    if (b(10)) sprint = true;
    if (tp(0)) P.interact = true;
    if (tp(9) || (S.inTruck && tp(3))) P.journal = true;
    if (tp(8)) P.map = true;
    if (tp(11)) P.view = true;
    if (tp(5)) P.toolNext = true;
    if (tp(4)) P.toolPrev = true;
    if ((panelOpen() || shop.on) && tp(1)) P.esc = true;
    padPrev[gp.index] = gp.buttons.map(x => x.pressed || x.value > 0.4);
  }
  hit.clear();
  Object.assign(I, { mx: clamp(mx, -1, 1), my: clamp(my, -1, 1), lx, ly, use, aim, sprint, P });
}
const KEYS = {
  kb: { sprint: 'Shift', view: 'V', interact: 'E', use: 'Click', eat: 'F', aim: 'Right-click', winch: 'G', low: 'L', lock: 'K', torch: 'T', camp: 'C', yell: 'Y', photo: 'P', dog: 'H', ping: 'Z', phone: 'N', radio: 'B' },
  pad: { sprint: 'L3', view: 'R3', interact: 'A', use: 'RT', eat: 'B', aim: 'LT', winch: 'X', low: 'D-pad ↓', lock: 'D-pad ←', torch: 'D-pad ↑', camp: 'Y', yell: 'D-pad ↓', photo: 'the Album tab', dog: 'the Dog tab', ping: 'the Friends tab', radio: 'D-pad →' },
  touch: { sprint: 'Run', view: 'View', interact: 'Act', use: 'Use', eat: 'Eat', aim: 'Aim', winch: 'Winch', low: 'Low', lock: 'Lock', torch: 'the Light button', camp: 'the Fire button', yell: 'the Shout button', photo: 'the Camera button', dog: 'the Dog tab', ping: 'the Ping button', radio: 'the Radio button' },
};
const keyName = a => KEYS[I.mode][a];

// ============================================================ HUD helpers
function toast(msg) {
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg;
  const box = $('toasts'), ob = $('obj'); if (ob && ob.parentNode === box) ob.after(t); else box.prepend(t); placeToasts(); // the pinned objective stays on top
  const live = [...box.children].filter(e => !e.classList.contains('gone') && e.id !== 'obj');
  for (const e of live.slice(3)) fadeAway(e);
  setTimeout(() => fadeAway(t), 5500);
}
function fadeAway(e) { if (e.classList.contains('gone')) return; e.classList.add('gone'); setTimeout(() => e.remove(), 260); }
// ---- UI motion: overlays ease in and out instead of popping. The 'hidden' property of each is wrapped so the
// game keeps setting el.hidden as before; reading it answers the intended state at once, the element leaves
// the page only after its exit animation. Elements with their own entrance animation keep it.
(() => {
  const D = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidden');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const OWN_IN = new Set(['card', 'banner']);
  for (const id of ['panel', 'bigmap', 'world', 'shop', 'creator', 'shopConfirm', 'prompt', 'vhud', 'vstatus', 'fishui', 'ammo', 'climbui', 'zoomui', 'rangeui', 'card', 'banner', 'opticw', 'hud', 'tbtnrow', 'drive']) {
    const el = document.getElementById(id); if (!el) continue;
    Object.defineProperty(el, 'hidden', {
      configurable: true,
      get() { return el._wh ?? D.get.call(el); },
      set(v) {
        v = !!v; if (v === (el._wh ?? D.get.call(el))) return;
        el._wh = v; clearTimeout(el._ht);
        if (!v) {
          el.classList.remove('ui-out'); D.set.call(el, false);
          if (!OWN_IN.has(id) && !reduce) { el.classList.remove('ui-in'); void el.offsetWidth; el.classList.add('ui-in'); }
        } else if (reduce || D.get.call(el)) D.set.call(el, true);
        else {
          el.classList.remove('ui-in'); el.classList.add('ui-out');
          el._ht = setTimeout(() => { if (el._wh) { D.set.call(el, true); el.classList.remove('ui-out'); } }, 180);
        }
      },
    });
  }
})();
// Centre-screen announcements (region banners and achievement cards) share one slot and queue up,
// so two never sit on top of each other. A banner jumps the queue and cuts a card short.
const CQ = []; let cqCur = null, cqT = 0;
let showCard = function (title, line, icon, svg) {
  if (CQ.some(q => q.k === 'card' && q.title === title && q.line === line)) return;
  if (svg) { CQ.unshift({ k: 'card', title, line, icon, svg }); if (cqCur && cqCur.k === 'card') cqT = Math.min(cqT, 0.1); else if (!cqCur) cqNext(); return; } // a shot result jumps the queue
  CQ.push({ k: 'card', title, line, icon, svg }); while (CQ.length > 5) CQ.splice(CQ.findIndex(q => q.k === 'card'), 1);
  if (!cqCur) cqNext();
}
function showBanner(R) {
  for (let i = CQ.length - 1; i >= 0; i--) if (CQ[i].k === 'banner') CQ.splice(i, 1);
  CQ.unshift({ k: 'banner', R });
  if (!cqCur) cqNext(); else if (cqCur.k === 'card') cqT = Math.min(cqT, 0.15); else cqNext();
}
function cqNext() {
  $('card').hidden = true; $('banner').hidden = true; cqCur = CQ.shift() || null; document.body.classList.toggle('cardup', !!cqCur && cqCur.k !== 'banner'); if (!cqCur) return;
  if (cqCur.k === 'banner') {
    const b = $('banner'), R = cqCur.R; b.innerHTML = ''; const h = document.createElement('h2'); h.textContent = R.name; const p = document.createElement('p'); p.textContent = R.blurb;
    b.append(h, p); b.hidden = false; cqT = 4.2;
  } else {
    const c = $('card'); c.innerHTML = '';
    c.classList.toggle('shot', !!cqCur.svg);
    if (cqCur.svg || cqCur.icon) { const t = document.createElement('template'); t.innerHTML = cqCur.svg || svgIcon(cqCur.icon); c.append(t.content.firstElementChild); }
    const h = document.createElement('h2'); h.textContent = cqCur.title; const p = document.createElement('p'); p.textContent = cqCur.line;
    c.append(h, p); c.hidden = false; cqT = cqCur.svg ? 4.6 : CQ.length ? 2.4 : 3.2;
  }
}
function cqTick(dt) { if (cqCur) { cqT -= dt; if (cqT <= 0) cqNext(); } }
// messages sit just under the stats block, whatever its height
function placeToasts() {
  const st = $('stats'), t = $('toasts'); if (!st || !t) return;
  const r = st.getBoundingClientRect(); if (!r.height) return;
  const o = t.offsetParent ? t.offsetParent.getBoundingClientRect().top : 0, z = parseFloat(getComputedStyle(t).zoom) || 1;
  const tr = t.getBoundingClientRect(); let below = r.bottom;
  // anything else in the toasts' column (the touch action row on a narrow screen) pushes them further down
  for (const id of ['tmenu', 'vhud']) { const e = $(id); if (!e || !e.offsetParent) continue; const q = e.getBoundingClientRect(); if (q.height && q.left < tr.right && q.right > tr.left && q.top < below + 140 && q.bottom > below) below = q.bottom; }
  t.style.setProperty('top', Math.round((below - o + 8) / z) + 'px', 'important');
  // the room ends at the first thing underneath in the same column (prompt, hotbar, ammo), or near the bottom edge
  let limit = innerHeight - 12; for (const id of ['prompt', 'hotbar', 'ammo', 'vhud']) { const e = $(id); if (!e || e.hidden || !e.offsetParent || getComputedStyle(e).visibility === 'hidden') continue; const q = e.getBoundingClientRect(); if (q.height && q.left < tr.right + 6 && q.right > tr.left - 6 && q.top > below) limit = Math.min(limit, q.top); }
  let room = limit - (below + 8) - 8;
  if (innerHeight > innerWidth) room = Math.min(room, innerHeight * 0.42 - below - 14); // portrait: stop above the announcement slot
  room = Math.max(48, Math.round(room / z)); t.style.maxHeight = room + 'px';
  // newest first: keep whole toasts that fit, fold the older ones away rather than cut one in half
  const ob = $('obj'); let used = ob && !ob.hidden && ob.parentNode === t ? ob.offsetHeight + 6 : 0;
  for (const k of [...t.children].reverse()) { if (k.id === 'obj') continue; k.classList.remove('fold'); const h = k.offsetHeight + 6; if (used + h > room && used > 0) k.classList.add('fold'); else used += h; }
}
if (window.ResizeObserver && $('stats')) new ResizeObserver(() => placeToasts()).observe($('stats')); // stats grow (riding, driving): toasts follow at once
function earn(n, why) { S.cash += n; toast(`+${money(n)} · ${why}`); sfx.cash(); }
const TOOLS = [{ id: 'hands', name: 'Hands', icon: 'hand' }, { id: 'rifle', name: 'Rifle', icon: 'rifle' }, { id: 'rod', name: 'Rod', icon: 'rod' }, { id: 'camp', name: 'Camp kit', icon: 'camp' }, { id: 'shovel', name: 'Shovel', icon: 'shovel' }];
// the gun in your hands, its loaded rounds, and your spare ammunition for it
const gun = () => GUNS[S.guns.cur] || GUNS.r3006;
const magN = () => S.guns.mag[S.guns.cur] ?? 0;
const setMag = n => { S.guns.mag[S.guns.cur] = n; };
const ammoN = (cal = gun().cal) => S.guns.ammo[cal] || 0;
const addAmmo = (cal, n) => { S.guns.ammo[cal] = Math.max(0, ammoN(cal) + n); };
function equipGun(id, quiet) {
  if (!S.guns.own.includes(id)) return;
  S.guns.cur = id; reloadT = 0; cycleT = 0; refreshGunModel();
  if (!quiet) { sfx.reload(); toast(`${GUNS[id].name} · ${GUNS[id].type}`); }
  renderHotbar();
}
function cycleGun(dir = 1) { const o = S.guns.own; if (o.length < 2) { toast(`${gun().name}. Buy more guns at a trading counter.`); return; } equipGun(o[(o.indexOf(S.guns.cur) + dir + o.length) % o.length]); }
function refreshGunModel() {
  if (!rifleM) return;
  const G = gun(), scoped = G.scope && S.optics.scope !== 'iron';
  rifleM.geometry = gunGeo(S.guns.cur, scoped); rifleM.scale.setScalar(1);
  rifleM.position.set(0, G.pistol ? -0.08 : -0.2, G.pistol ? -0.02 : -0.08);
}
function renderHotbar() {
  $('hotbar').innerHTML = TOOLS.map((t, i) => `<div class="slot${S.tool === i ? ' on' : ''}" data-i="${i}" title="${t.name}"><b>${i + 1}</b>${iconHTML(t.icon)}</div>`).join('');
  paintIcons($('hotbar'));
  $('hotbar').querySelectorAll('.slot').forEach(s => s.addEventListener('pointerdown', e => { e.stopPropagation(); setTool(+s.dataset.i); }));
}
function setTool(i) {
  if (S.inTruck || S.onTower) return;
  i = (i + TOOLS.length) % TOOLS.length;
  if (i === S.tool) { if (i === 1) cycleGun(); return; } // tap the rifle slot again to swap guns
  if (fish.state !== 'idle') endFishing();
  S.tool = i; sfx.click(); renderHotbar(); toast(i === 1 ? `${gun().name}${S.guns.own.length > 1 ? ' · tap again to swap' : ''}` : TOOLS[S.tool].name);
}

// ============================================================ world objects
// which studio building stands at each site
const BSTYLE = {
  hq: { type: 'ranger' }, lodge: { type: 'aframe', snow: true }, slickrock: { type: 'adobe' }, saltpost: { type: 'service' },
  homestead: { type: 'ruin', style: 'logs' }, snowcabin: { type: 'ruin', style: 'logs', snow: true }, ghost1: { type: 'ruin', style: 'front' }, ghost2: { type: 'ruin', style: 'stone' },
  mine: { type: 'mine' }, tower: { type: 'lookout' }, dock: { type: 'dock' },
};
let BMAT = null; const BLDS = [];
// fill a building's rectangular footprint (local x0..x1, z0..z1) with collider discs
function footColliders(x, z, [x0, x1, z0, z1], rot = 0) {
  const c = Math.cos(rot), sn = Math.sin(rot), r = 0.9;
  for (let a = x0 + r * 0.8; a <= x1 - r * 0.8 + 0.01; a += r * 1.3) for (let b = z0 + r * 0.8; b <= z1 - r * 0.8 + 0.01; b += r * 1.3) colliders.push({ x: x + a * c + b * sn, z: z - a * sn + b * c, r });
}
// ruins are walkable inside: only their walls block
function ruinColliders(A) {
  const [[x0, x1, z0, z1]] = A.bmeta.foot, rot = A.rot || 0, c = Math.cos(rot), sn = Math.sin(rot), put = (a, b) => colliders.push({ x: A.x + a * c + b * sn, z: A.z - a * sn + b * c, r: 0.3 });
  for (let a = x0; a <= x1 + 0.01; a += 0.5) { put(a, z0); if (Math.abs(a) > 0.8) put(a, z1); }
  for (let b = z0; b <= z1 + 0.01; b += 0.5) { put(x0, b); put(x1, b); }
}
let player, rifleM, rodM, shovelM, campGroup = null, flames, bobber, line, springWater, steam, steamP, flameP, muzzle, cable, parts;
const colliders = [];
function buildWorldObjects() {
  makeInstances();
  player = new THREE.Group();
  buildCharacter(S.look || defaultLook()); player.add(CR.root);
  // tools ride in the right hand; the hand's -Y axis points along the forearm
  rifleM = new THREE.Mesh(M.rifle, MAT); rifleM.scale.setScalar(0.85); rifleM.rotation.x = Math.PI / 2; rifleM.position.set(0, -0.2, -0.08); rifleM.castShadow = true; CR.hand.add(rifleM); refreshGunModel();
  rodM = new THREE.Mesh(M.rod, MAT); rodM.rotation.x = 0.85; rodM.position.set(0, -0.78 * 0.75, 0.78 * 0.66); rodM.castShadow = true; CR.hand.add(rodM);
  shovelM = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8a6a44 })); shaft.position.z = 0.2;
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.3), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 })); blade.position.z = 0.9;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x2a2a2a })); grip.position.z = -0.38;
  shovelM.add(shaft, blade, grip); shovelM.rotation.x = Math.PI / 2; shovelM.traverse(o => o.castShadow = true); CR.hand.add(shovelM);
  scene.add(player);
  // dock: find the reservoir shore facing the station
  const L = LAKES[0]; let dx = -L.x, dz = -L.z; const dl = Math.hypot(dx, dz); dx /= dl; dz /= dl;
  for (let t = 0; t < L.r * 1.6; t += 0.5) { const x = L.x + dx * t, z = L.z + dz * t; if (Math.floor(heightF(x, z)) >= WATER + 1) { DOCK = { x: x - dx * 3.5, z: z - dz * 3.5, yaw: Math.atan2(-dx, -dz) }; break; } }
  if (DOCK) { const A = area('dock'); A.x = DOCK.x; A.z = DOCK.z; }
  BMAT = BMAT || buildingMaterials(WORLD_U.uSkyC);
  for (const A of AREAS) {
    const bs = BSTYLE[A.id];
    if (bs) {
      // studio-built structure at real scale; sink its footprint to the lowest ground under it
      const g = makeBuilding(bs.type, { ...bs, name: A.name, seed: A.x * 7 + A.z * 13 + 101 }, BMAT), meta = g.userData.meta;
      let rot = A.rot || 0; if (A.kind === 'dock') rot = DOCK ? DOCK.yaw : rot;
      const c = Math.cos(rot), sn = Math.sin(rot); let lo = groundAt(A.x, A.z);
      for (const [x0, x1, z0, z1] of meta.foot || []) for (const [px, pz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [(x0 + x1) / 2, z1], [(x0 + x1) / 2, z0]]) lo = Math.min(lo, groundAt(A.x + px * c + pz * sn, A.z - px * sn + pz * c));
      let y = lo - 0.02; if (A.kind === 'dock') y = WATER - 0.7;
      g.position.set(A.x, y, A.z); g.rotation.y = rot; scene.add(g); A.mesh = g; A.bmeta = meta; A.by = y; BLDS.push(g);
    } else if (A.model) {
      const m = new THREE.Mesh(M[A.model], MAT); m.castShadow = true; m.receiveShadow = true;
      let rot = A.rot || 0, y = A.h;
      { const g = M[A.model]; g.computeBoundingBox(); const bb = g.boundingBox, c = Math.cos(rot), sn = Math.sin(rot); let lo = groundAt(A.x, A.z);
        for (const [px, pz] of [[bb.min.x, bb.min.z], [bb.max.x, bb.min.z], [bb.min.x, bb.max.z], [bb.max.x, bb.max.z], [0, bb.min.z], [0, bb.max.z]]) lo = Math.min(lo, groundAt(A.x + px * c + pz * sn, A.z - px * sn + pz * c));
        y = lo - bb.min.y - 0.06; }
      if (A.kind === 'dock') { y = WATER - 1.3; rot = DOCK.yaw; }
      m.position.set(A.x, y, A.z); m.rotation.y = rot; scene.add(m); A.mesh = m;
    }
    const x = A.x, z = A.z, y = groundAt(A.x, A.z);
    if (A.kind === 'outpost') {
      const mt = A.bmeta || { door: { x: 0, z: 4.4 }, foot: [[-4, 4, -3, 3]], can: { x: 4.5, z: 4.6 } };
      for (const f of mt.foot) footColliders(x, z, f);
      A.door = { x: x + mt.door.x, z: z + mt.door.z };
      const cn = mt.can || { x: 4.5, z: 4.6 }, can = new THREE.Mesh(M.jerrycan, MAT); can.scale.setScalar(0.66); can.position.set(x + cn.x, groundAt(x + cn.x, z + cn.z), z + cn.z); scene.add(can);
      const ptx = x - 8.5, ptz = z + 9.5, pt = new THREE.Mesh(M.picnic, MAT); pt.position.set(ptx, groundAt(ptx, ptz), ptz); scene.add(pt);
      if (A.garage) {
        // a steel workshop big enough to drive the expedition truck into
        const gx = x + 17, gz = z - 1.5, sh = makeBuilding('workshop', { label: 'GARAGE', panel: A.region === 'redcanyon' ? '#a8683a' : '#7a2a24', seed: 5 }, BMAT), gm = sh.userData.meta;
        let lo = groundAt(gx, gz); for (const [px, pz] of [[-5, -5.5], [5, -5.5], [-5, 5.5], [5, 5.5]]) lo = Math.min(lo, groundAt(gx + px, gz + pz));
        sh.position.set(gx, lo - 0.02, gz); scene.add(sh); BLDS.push(sh);
        // walls only: the bay door stays open so a rig can pull in
        for (let t = -5; t <= 5.01; t += 0.6) { colliders.push({ x: gx + t, z: gz - 5.5, r: 0.35 }); if (Math.abs(t) > 2.5) colliders.push({ x: gx + t, z: gz + 5.5, r: 0.35 }); }
        for (let t = -5.5; t <= 5.51; t += 0.6) { colliders.push({ x: gx - 5, z: gz + t, r: 0.35 }); colliders.push({ x: gx + 5, z: gz + t, r: 0.35 }); }
        A.pad = { x: gx, z: gz + 11 }; A.gdoor = { x: gx, z: gz + 6.3 };
      } else A.pad = { x: x + 12, z: z + 12 };
    } else if (A.kind === 'home') buildHome(A, y);
    else if (A.kind === 'gate') {
      const m = homeMesh('home_gate_t', x, A.h + 1, z, 0); m.position.y = groundAt(x, z) - 0.2;
      for (const sx of [-3.2, 3.2]) colliders.push({ x: x + sx, z, r: 0.45 });
      const mb = homeMesh('home_mailbox_t', x + 4.6, 0, z + 1.2, 0); mb.position.y = groundAt(x + 4.6, z + 1.2);
    } else if (A.kind === 'tower') {
      const r = A.rot || 0, c = Math.cos(r), sn = Math.sin(r);
      for (const [a, b] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) colliders.push({ x: x + a * c + b * sn, z: z - a * sn + b * c, r: 0.4 });
      A.top = A.bmeta ? A.by + A.bmeta.top : new THREE.Box3().setFromObject(A.mesh).max.y - 2.6;
    } else if (A.kind === 'mine') { if (A.bmeta) for (const f of A.bmeta.foot) footColliders(x, z, f, A.rot || 0); else for (let a = -5; a <= 5; a += 2) colliders.push({ x: x + a, z: z - 0.8, r: 1.3 }); }
    else if (A.kind === 'arch') { const rot = A.rot || 0; for (const s of [-1, 1]) for (let a = 5; a <= 7; a++) colliders.push({ x: x + Math.cos(rot) * a * s, z: z - Math.sin(rot) * a * s, r: 1.3 }); }
    else if (A.kind === 'ruin') { if (A.bmeta) ruinColliders(A); else colliders.push({ x, z, r: 2.6 }); }
    else if (A.kind === 'glyph') { const rot = A.rot || 0; for (let a = -3; a <= 3; a++) colliders.push({ x: x + Math.cos(rot) * a, z: z - Math.sin(rot) * a, r: 1.2 }); }
  }
  const SP = area('spring');
  springWater = new THREE.Mesh(new THREE.CircleGeometry(SP.pool + 0.6, 8), new THREE.MeshLambertMaterial({ color: 0x5fc8c0, transparent: true, opacity: 0.85, emissive: 0x0a3030 }));
  springWater.rotation.x = -Math.PI / 2; springWater.position.set(SP.x, SP.h + 0.35, SP.z); scene.add(springWater);
  steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 1), new THREE.MeshBasicMaterial({ color: 0xe8f0f0, transparent: true, opacity: 0.45 }), 14);
  steam.frustumCulled = false; scene.add(steam);
  steamP = Array.from({ length: 14 }, () => ({ x: SP.x + rand(-3, 3), z: SP.z + rand(-3, 3), y: rand(0, 4) }));
  flames = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 64);
  flames.frustumCulled = false; flames.count = 0; scene.add(flames);
  flameP = Array.from({ length: 16 }, () => ({ x: 0, y: rand(0, 1), z: 0, l: rand(0, 1) }));
  bobber = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshLambertMaterial({ color: 0xd03030 }));
  const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 6), new THREE.MeshLambertMaterial({ color: 0xffffff })); b2.position.y = 0.1;
  bobber.add(b1, b2); bobber.visible = false; scene.add(bobber);
  line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xe8e8e8 }));
  line.frustumCulled = false; line.visible = false; scene.add(line);
  cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x222222 }));
  cable.frustumCulled = false; cable.visible = false; scene.add(cable);
  muzzle = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ color: 0xffe08a })); muzzle.visible = false; scene.add(muzzle);
  // mud & snow spray
  parts = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), 260);
  parts.frustumCulled = false; parts.count = 0; scene.add(parts);
}

// ============================================================ home: Cedar Hollow homestead
// A log cabin you can walk into (its roof lifts off and the walls drop to waist height so the overhead
// camera sees inside), a steel workshop building whose door opens the 3D workshop, a trophy wall that
// mounts your best heads, a wardrobe, a fireplace to relax by, and the rest of your rigs parked outside.
const HOME = { A: null, cabin: null, roof: null, walls: null, inside: false, cut: 0, fire: null, fireL: null, lampL: null, mounts: [], parked: [], at: { x: 0, z: 0 } };
function homeMesh(name, x, y, z, ry, parent) {
  const g = M[name]; if (!g) return new THREE.Group();
  const m = new THREE.Mesh(g, g.userData.car ? CAR_MAT : MAT); m.position.set(x, y, z); m.rotation.y = ry || 0; m.castShadow = m.receiveShadow = true;
  (parent || scene).add(m); return m;
}
function buildHome(A, y) {
  HOME.A = A; const x = A.x, z = A.z, base = groundAt(A.x, A.z - 4);
  const C = HOME_META.cabin, F = HOME_META.furniture, cx = x, cz = z - 4;
  HOME.at = { x: cx, z: cz };
  const cab = new THREE.Group(); cab.position.set(cx, base - 0.05, cz); scene.add(cab); HOME.cabin = cab;
  HOME.walls = homeMesh('home_cabin_walls', 0, 0, 0, 0, cab); HOME.roof = homeMesh('home_cabin_roof', 0, 0, 0, 0, cab);
  homeMesh('home_cabin_inside', 0, 0, 0, 0, cab); homeMesh('home_furniture_f', 0, 0, 0, 0, cab);
  // colliders: the log walls with a gap at the door, and the big furniture
  const hw = C.w / 2, hd = C.d / 2;
  for (let t = -hw; t <= hw + 0.01; t += 0.55) { colliders.push({ x: cx + t, z: cz - hd, r: 0.32 }); if (Math.abs(t) > 0.75) colliders.push({ x: cx + t, z: cz + hd, r: 0.32 }); }
  for (let t = -hd; t <= hd + 0.01; t += 0.55) { colliders.push({ x: cx - hw, z: cz + t, r: 0.32 }); colliders.push({ x: cx + hw, z: cz + t, r: 0.32 }); }
  for (const [fx, fz, r] of [[F.bed[0], F.bed[1] - 0.3, 0.9], [F.bed[0], F.bed[1] + 0.5, 0.8], [-hw + 0.6, 0.9, 0.55], [0, 0.6, 0.6], [-0.7, 0.6, 0.5], [0.7, 0.6, 0.5], [F.table[0], F.table[1], 0.7], [hw - 0.45, -hd + 1.3, 0.5], [hw - 0.45, -hd + 2.1, 0.5], [0, -hd + 0.4, 0.9]])
    colliders.push({ x: cx + fx, z: cz + fz, r });
  // fireplace flame and warm lights
  HOME.fire = new THREE.Group();
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.12 + i * 0.02, 0.45, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffb040 : 0xff6a1a })); f.position.set(-0.25 + i * 0.17, 0.62, 0); HOME.fire.add(f); }
  HOME.fire.position.set(0, 0, -hd + 0.62); cab.add(HOME.fire);
  HOME.fireL = new THREE.PointLight(0xff9a40, 0, 9, 1.6); HOME.fireL.position.set(0, 1.0, -hd + 1.3); cab.add(HOME.fireL);
  HOME.lampL = new THREE.PointLight(0xffd8a0, 0, 7, 1.6); HOME.lampL.position.set(-1.6, 1.9, 0.8); cab.add(HOME.lampL);
  // the workshop building, its pad, and the yard
  const gx = x + 14, gz = z - 3;
  homeMesh('home_garage_walls', gx, groundAt(gx, gz) - 0.04, gz, 0);
  const G = HOME_META.garage, ghw = G.w / 2, ghd = G.d / 2;
  for (let t = -ghw; t <= ghw + 0.01; t += 0.6) { colliders.push({ x: gx + t, z: gz - ghd, r: 0.35 }); if (Math.abs(t) > 2.3) colliders.push({ x: gx + t, z: gz + ghd, r: 0.35 }); }
  for (let t = -ghd; t <= ghd + 0.01; t += 0.6) { colliders.push({ x: gx - ghw, z: gz + t, r: 0.35 }); colliders.push({ x: gx + ghw, z: gz + t, r: 0.35 }); }
  A.gdoor = { x: gx, z: gz + ghd + 1.2 }; A.pad = { x: gx, z: gz + ghd + 6.5 }; A.door = { x: cx, z: cz + hd + 1.4 };
  homeMesh('home_firepit_t', x - 9, base - 1, z + 7, 0).position.y = groundAt(x - 9, z + 7);
  colliders.push({ x: x - 9, z: z + 7, r: 0.9 });
  const wp = homeMesh('home_woodpile_t', cx - hw - 1.4, base - 1, cz - 1, Math.PI / 2); wp.position.y = groundAt(cx - hw - 1.4, cz - 1); colliders.push({ x: cx - hw - 1.4, z: cz - 1, r: 1.2 });
  homeMesh('home_flag_t', x + 5, 0, z + 9, 0).position.y = groundAt(x + 5, z + 9);
  for (let i = 0; i < 9; i++) { const fx = x - 22 + i * 4.1, fz = z + 18; const f = homeMesh('home_fence_t', fx, 0, fz, 0); f.position.y = groundAt(fx, fz); }
  homeTrophies(); homeParked();
}
// mounts: the head and neck of each animal model, carved out at load and hung on a walnut shield
const HEADS = {};
function headGeo(kind) {
  if (HEADS[kind]) return HEADS[kind];
  const src = M[kind === 'deer' ? 'deer' : kind]; if (!src) return null;
  src.computeBoundingBox(); const bb = src.boundingBox, L = bb.max.z - bb.min.z, H = bb.max.y - bb.min.y;
  const zc = bb.max.z - L * 0.3, yc = bb.min.y + H * 0.5;
  const p = src.attributes.position, idx = src.index ? src.index.array : null, tris = idx ? idx.length / 3 : p.count / 3, keep = [];
  for (let t = 0; t < tris; t++) {
    const v = [0, 1, 2].map(k => idx ? idx[t * 3 + k] : t * 3 + k);
    if (v.every(i => p.getZ(i) > zc && p.getY(i) > yc)) keep.push(...v);
  }
  const g = src.clone(); g.setIndex(keep); g.translate(0, -yc, -zc); g.computeBoundingBox();
  return (HEADS[kind] = g);
}
function homeTrophies() {
  if (!HOME.cabin) return;
  for (const m of HOME.mounts) HOME.cabin.remove(m); HOME.mounts = [];
  const T = [...(S.trophies || [])].sort((a, b) => b.score - a.score).slice(0, 6), slots = HOME_META.furniture.trophy, hd = HOME_META.cabin.d / 2, hw = HOME_META.cabin.w / 2;
  T.forEach((t, i) => {
    const [sx, sy, sz] = slots[i], g = headGeo(t.kind); if (!g) return;
    const grp = new THREE.Group(); grp.position.set(sx, sy, sz); grp.userData.y = sy;
    grp.rotation.y = Math.abs(sz + hd) < 0.6 ? 0 : sx < 0 ? Math.PI / 2 : -Math.PI / 2;
    const plaque = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.06, 7).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x4a2a16 })); plaque.position.z = 0.02; grp.add(plaque);
    const head = new THREE.Mesh(g, MAT); const k = ({ deer: 0.78, elk: 1.0, bighorn: 0.74 }[t.kind] || 0.8) * (0.9 + t.q * 0.25);
    head.scale.setScalar(k); head.position.set(0, -0.2, 0.08); head.castShadow = true; grp.add(head);
    HOME.cabin.add(grp); HOME.mounts.push(grp);
  });
}
// the rest of your rigs, parked in a row by the workshop
function parkedRigMesh(id) {
  const meta = RIGS[id], c = S.garage.owned[id], C = CHASSIS[id], g = new THREE.Group();
  const pm = new THREE.MeshLambertMaterial({ vertexColors: true, color: new THREE.Color(c.paint) }), rm = new THREE.MeshLambertMaterial({ vertexColors: true, color: colorOf(c.rim, c) });
  for (const [n, mat] of [['_paint', pm], ['_trim', CAR_MAT]]) if (M[id + n]) { const m = new THREE.Mesh(M[id + n], mat); m.castShadow = true; g.add(m); }
  if (M[id + '_hood']) { const h = new THREE.Mesh(M[id + '_hood'], pm); h.position.fromArray(meta.hood); g.add(h); }
  for (const w of meta.wheels) { const wm = partMesh('wheel_std', rm); wm.scale.set(C.tire * 0.95, C.tire, C.tire); wm.position.set(w[0], C.tire / 2, w[2]); g.add(wm); }
  return g;
}
function homeParked() {
  for (const m of HOME.parked) scene.remove(m); HOME.parked = [];
  const A = HOME.A; if (!A) return;
  Object.keys(S.garage.owned).filter(k => k !== S.garage.active && RIGS[k]).forEach((k, i) => {
    const x = A.x + 22 + i * 3.6, z = A.z - 1 + (i % 2) * 0.6, g = parkedRigMesh(k);
    g.position.set(x, groundAt(x, z), z); g.rotation.y = Math.PI + (i % 2 ? 0.05 : -0.04); scene.add(g); HOME.parked.push(g);
    colliders.push({ x, z: z - 1, r: 1.1 }, { x, z: z + 1, r: 1.1 });
  });
}
function homeTick(dt) {
  if (!HOME.cabin) return;
  const hd = HOME_META.cabin.d / 2, hw = HOME_META.cabin.w / 2, lx = S.p.x - HOME.at.x, lz = S.p.z - HOME.at.z;
  const near = Math.hypot(lx, lz) < 60; HOME.cabin.visible = near || Math.hypot(S.p.x - HOME.at.x, S.p.z - HOME.at.z) < 900;
  HOME.inside = !S.inTruck && Math.abs(lx) < hw + 0.1 && lz > -hd - 0.1 && lz < hd + 2.6;
  HOME.cut += clamp((HOME.inside ? 1 : 0) - HOME.cut, -dt * 3, dt * 3);
  HOME.roof.visible = HOME.cut < 0.5; HOME.walls.scale.y = 1 - 0.55 * smooth(HOME.cut);
  for (const m of HOME.mounts) m.position.y = m.userData.y * (1 - 0.6 * smooth(HOME.cut)) + 0.1 * smooth(HOME.cut);
  const night = 1 - smooth((Math.sin((S.time - 6) / 24 * Math.PI * 2) + 0.15) / 0.4);
  if (BMAT) { BMAT.glass.userData.u.uGlow.value = night; for (const b of BLDS) for (const sg of b.userData.signs || []) if (sg.userData.glow) sg.material.emissiveIntensity = night * 0.9; }
  const fl = 0.75 + Math.sin(performance.now() * 0.013) * 0.15 + Math.sin(performance.now() * 0.031) * 0.1;
  HOME.fireL.intensity = near ? (4 + 10 * night) * fl * (0.4 + 0.6 * HOME.cut) : 0; HOME.lampL.intensity = near ? 6 * night * (0.3 + 0.7 * HOME.cut) : 0;
  HOME.fire.children.forEach((f, i) => { f.scale.set(1, 0.7 + 0.5 * Math.abs(Math.sin(performance.now() * 0.009 + i * 1.7)), 1); });
  if (HOME.inside && Math.random() < dt * 2) noiseHit(0.05, 2400, 0.006, 'bandpass', 2);   // the fire crackles
}
function homeInteractions(out, d) {
  if (!HOME.cabin || S.inTruck) return;
  const F = HOME_META.furniture, at = (p, r) => d(HOME.at.x + p[0], HOME.at.z + p[1]) < r;
  if (HOME.inside) {
    if (at(F.bed, 1.9)) out.push({ d: 0.3, label: 'Sleep in your own bed', fn: () => sleep() });
    if (at(F.wardrobe, 1.6)) out.push({ d: 0.3, label: 'Change clothes at the wardrobe', fn: () => openCreator('pause') });
    if (at(F.couch, 1.8) || at(F.fire, 1.8)) out.push({ d: 0.35, label: 'Relax by the fire', fn: relax });
    if (at([0, -HOME_META.cabin.d / 2 + 1.2], 2.6) || at([-HOME_META.cabin.w / 2 + 1, -1.6], 1.6)) out.push({ d: 0.4, label: 'Look over the trophy wall', fn: () => openPanel('trophies') });
    if (at(F.rack, 1.6)) out.push({ d: 0.3, label: 'Gun rack: swap guns & restock', fn: () => { const G = gun(); if (ammoN() < 24) addAmmo(G.cal, 24 - ammoN()); setMag(G.mag); sfx.reload(); openPanel('guns'); } });
    if (at(F.table, 1.8)) out.push({ d: 0.35, label: 'Plan a trip on the map table', fn: () => openWorld() });
  }
}
function relax() {
  const f = $('fade'); f.textContent = 'You put another log on the fire and put your feet up…'; f.classList.add('on'); pauseGuard = true;
  setTimeout(() => {
    S.time += 2; if (S.time >= 24) { S.time -= 24; S.day++; } S.warmth = 100; S.hunger = Math.max(5, S.hunger - 3); S.rested = S.day;
    save(); toast('Rested and warm. Two quiet hours went by.');
    setTimeout(() => { f.classList.remove('on'); pauseGuard = false; }, 700);
  }, 1300);
}
// Dust: soft, slowly growing billboards that drift with the wind and fade; lit by the sky so they glow at sunset.
const DUST_N = isTouch ? 70 : 160, dust = [];
const dustMesh = (() => {
  const g = new THREE.InstancedBufferGeometry(); const pl = new THREE.PlaneGeometry(1, 1);
  g.index = pl.index; g.setAttribute('position', pl.getAttribute('position')); g.setAttribute('uv', pl.getAttribute('uv'));
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(DUST_N * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(DUST_N * 4), 4).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    uniforms: { uLit: { value: new THREE.Color(1, 1, 1) } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 iP; attribute vec4 iC; varying vec2 vUv; varying vec4 vC;
      void main(){ vUv = uv; vC = iC; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); mv.xy += position.xy * iP.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uLit; varying vec2 vUv; varying vec4 vC;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ vec2 d = vUv - 0.5; float r = length(d) * 2.0; float a = (1.0 - smoothstep(0.2, 1.0, r)) * (0.65 + 0.35 * n(vUv * 5.0 + vC.a * 3.0));
        if (a * vC.a < 0.004) discard; gl_FragColor = vec4(vC.rgb * uLit, a * vC.a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2; scene.add(mesh); return mesh;
})();
function dustPuff(x, y, z, vx, vz, hex, size) {
  if (dust.length >= DUST_N) dust.shift();
  tmpC.setHex(hex);
  dust.push({ x, y, z, vx: vx + rand(-0.5, 0.5), vy: rand(0.3, 0.9), vz: vz + rand(-0.5, 0.5), l: 0, life: rand(1.6, 2.6), s: size, r: tmpC.r, g: tmpC.g, b: tmpC.b });
}
function updateDust(dt) {
  const W = S.wind || { dir: 0, spd: 0 }, wxv = Math.sin(W.dir) * W.spd * 0.5, wzv = Math.cos(W.dir) * W.spd * 0.5;
  const P = dustMesh.geometry.attributes.iP, C = dustMesh.geometry.attributes.iC; let n = 0;
  for (let i = dust.length - 1; i >= 0; i--) { const d = dust[i]; d.l += dt; if (d.l > d.life) dust.splice(i, 1); }
  for (const d of dust) {
    const k = Math.exp(-dt * 1.6); d.vx = d.vx * k + wxv * (1 - k); d.vz = d.vz * k + wzv * (1 - k); d.vy *= Math.exp(-dt * 0.8);
    d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
    const t = d.l / d.life;
    P.setXYZW(n, d.x, d.y, d.z, d.s * (0.6 + t * 2.4)); C.setXYZW(n, d.r, d.g, d.b, Math.min(1, d.l * 6) * (1 - t) * (1 - t) * 0.7); n++;
  }
  dustMesh.geometry.instanceCount = n; P.needsUpdate = true; C.needsUpdate = true;
  dustMesh.material.uniforms.uLit.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32).add(tmpC.copy(hemi.color).multiplyScalar(hemi.intensity * 0.55));
}
const spray = [];
function emit(x, y, z, vx, vy, vz, hex) { if (spray.length >= 260) spray.shift(); spray.push({ x, y, z, vx, vy, vz, l: 0, hex }); }
function updateSpray(dt) {
  let n = 0;
  for (let i = spray.length - 1; i >= 0; i--) {
    const p = spray[i]; p.l += dt; if (p.l > 0.9) { spray.splice(i, 1); continue; }
    p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  for (const p of spray) { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1 - p.l * 0.8); dummy.updateMatrix(); parts.setMatrixAt(n, dummy.matrix); parts.setColorAt(n, tmpC.setHex(p.hex)); n++; }
  parts.count = n; parts.instanceMatrix.needsUpdate = true; if (parts.instanceColor) parts.instanceColor.needsUpdate = true;
}
// Campfires you build anywhere (C / D-pad → / the Fire button). They burn down; add wood or relight them.
let fireGroup = null;
const FIRE_BURN = 420; // seconds of real time on one load of wood
function placeFireMeshes() {
  if (fireGroup) { scene.remove(fireGroup); fireGroup = null; }
  S.fires = S.fires || []; if (!S.fires.length || !M.campfire) return;
  fireGroup = new THREE.Group();
  for (const f of S.fires) { f.y = groundAt(f.x, f.z); const m = new THREE.Mesh(M.campfire, MAT); m.position.set(f.x, f.y, f.z); m.rotation.y = f.r || 0; fireGroup.add(m); }
  scene.add(fireGroup);
}
// every lit fire near enough to matter: the camp's own and any you built
function litFires(range = 120) {
  const out = [];
  if (S.camp && S.camp.fire && !S.camp.unlit) out.push(S.camp.fire);
  for (const f of S.fires || []) if (f.lit && Math.hypot(f.x - S.p.x, f.z - S.p.z) < range) out.push(f);
  return out.sort((a, b) => Math.hypot(a.x - S.p.x, a.z - S.p.z) - Math.hypot(b.x - S.p.x, b.z - S.p.z));
}
function buildFire() {
  if (S.inTruck || swimming || CL.on || S.onTower) return;
  if (fireBan()) { toast(`Stage 2 fire restrictions are in effect (${CAR.dateStr()}): no open fires in the desert until the monsoon. A ranger would fine you.`); return; }
  const [fx, fz] = aimDir(), x = S.p.x + fx * 1.6, z = S.p.z + fz * 1.6, y = groundAt(x, z);
  if (y <= waterAt(x, z) + 0.05) { toast("Can't build a fire in the water."); return; }
  let lo = 1e9, hi = -1e9; for (const [a, b] of [[-0.8, 0], [0.8, 0], [0, -0.8], [0, 0.8]]) { const g = groundAt(x + a, z + b); lo = Math.min(lo, g); hi = Math.max(hi, g); }
  if (hi - lo > 0.9) { toast('Too steep for a fire ring. Find a flatter spot.'); return; }
  if (blockedByScenery(x, z, 0.6)) { toast('Clear of the trees and brush, or you start a wildfire.'); return; }
  if (litFires(9999).concat((S.fires || []).filter(f => !f.lit)).some(f => Math.hypot(f.x - x, f.z - z) < 3)) { toast('There is already a fire ring here.'); return; }
  const ar = areaNear(x, z); if (ar && ar.kind !== 'meadow' && ar.kind !== 'trailhead') { toast('Build your fire away from buildings.'); return; }
  S.fires = S.fires || []; if (S.fires.length >= 8) S.fires.shift();
  const f = { x, z, y, r: Math.random() * 6.28, lit: false, fuel: 0 }; S.fires.push(f); placeFireMeshes();
  sfx.click(); toast('You stack a ring of stones and gather dry wood...');
  setTimeout(() => lightFireAt(f), 500);
}
function lightFireAt(f) {
  MG.run('fire', { wet: Math.max(0, ((wx.k > 0.3 && !wx.snowy) ? wx.k : Math.min(1, S.soaked || 0)) - CAR.mods.fireEase) }).then(r => {
    if (r.ok) { CAR.xp('survival', 8); if (XT) S.xt.fires++; f.lit = true; f.fuel = FIRE_BURN; f.unlit = false; toast('The fire is crackling. Warm up, dry off and cook here.'); save(); }
    else if (!r.quit) toast('It smoked and died. Try again: shield it from the wind and blow gently.');
  });
}
function placeCampMeshes() {
  if (campGroup) { scene.remove(campGroup); campGroup = null; }
  if (!S.camp) { if (flames) flames.count = 0; return; }
  const c = S.camp, g = new THREE.Group(), y = groundAt(c.x, c.z);
  const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  const tent = new THREE.Mesh(M.tent, MAT); tent.castShadow = true;
  tent.position.set(c.x - fx * 2.6 + fz * 0.6, groundAt(c.x - fx * 2.6, c.z - fz * 2.6), c.z - fz * 2.6 - fx * 0.6); tent.rotation.y = c.yaw;
  const fire = new THREE.Mesh(M.campfire, MAT); fire.position.set(c.x + fx * 0.8, y, c.z + fz * 0.8);
  g.add(tent, fire); scene.add(g); campGroup = g;
  c.fire = { x: fire.position.x, y, z: fire.position.z }; c.tent = { x: tent.position.x, z: tent.position.z };
  // clear snow around the camp
  for (let a = -4; a <= 4; a += 0.5) for (let b = -4; b <= 4; b += 0.5) deform(c.x + a, c.z + b, 1, 0);
}

// ============================================================ the rig: building it
let rig = null;
function rigSpec(id) {
  const C = CHASSIS[id], c = S.garage.owned[id], o = s => opt(s, c);
  const tread = o('tread'), size = o('size'), lift = o('lift'), shocks = o('shocks'), en = o('engine'), air = AIR[c.air] || AIR.road;
  const dia = C.tire * (1 + size.add * 1.2), r = dia / 2, width = (tread.id === 'mt' ? 1.1 : 1) * (1 + size.add * 0.9);
  let mass = C.mass + size.add * 0.25, armor = 1, cans = 2;
  for (const s of SLOTS) { const x = o(s.id); mass += (x.mass || 0) * C.mass; armor *= 1 - (x.armor || 0); cans += x.cans || 0; }
  const growth = dia / C.tire, regear = c.parts.gears === 'regear';
  const torque = regear ? 1.12 : 1 / Math.pow(growth, 1.6);
  const cond = clamp(c.cond ?? 100, 0, 100) / 100;
  const w = opt('winch', c);
  return {
    mass, r, dia, width, lift: lift.h, liftRank: lift.rank,
    power: C.power * en.p * torque * (0.55 + 0.45 * cond) * (c.misfire ? 0.72 : 1),
    top: C.top * tread.road * (regear ? 1.05 : 1 + (growth - 1) * 0.4) * air.top * (c.parts.kit === 'pre' ? 1.12 : 1) * (0.7 + 0.3 * cond),
    mudT: tread.mud, snowT: tread.snow, sandT: tread.sand, rockT: tread.rock || 1, soft: air.soft, airRoll: air.roll,
    clear: C.clear + lift.h + size.add * 0.5,
    travel: shocks.travel + lift.h * 0.4, damp: shocks.damp, rough: shocks.rough + (c.parts.kit === 'pre' ? 0.15 : 0), art: opt('sway', c).art,
    lockers: opt('diff', c).lock, ford: opt('intake', c).ford,
    tank: C.fuel * opt('tank', c).k, burn: C.burn * en.burn * (1 + (growth - 1) * 0.6),
    armor: Math.min(0.8, 1 - armor), cans,
    winch: w.pull ? { pull: w.pull, line: w.line, name: w.name } : null,
    boards: c.parts.boards === 'boards', comp: c.parts.comp === 'comp', tent: c.parts.roof === 'tent',
    float: clamp(mass * 0.55 / (r * width * 1.25), 0.22, 0.95) * air.float, // how far tyres sink into powder
  };
}
const jerryCap = () => rig ? rig.spec.cans : 2;
function partMesh(name, tint) {
  const g = new THREE.Group();
  if (M[name + '_a']) { const m = new THREE.Mesh(M[name + '_a'], tint); m.castShadow = true; g.add(m); }
  if (M[name + '_t']) { const m = new THREE.Mesh(M[name + '_t'], MAT); m.castShadow = true; g.add(m); }
  if (M[name] && !g.children.length) { const m = new THREE.Mesh(M[name], MAT); m.castShadow = true; g.add(m); }
  return g;
}
const colorOf = (hex, c) => new THREE.Color(hex === 'body' ? c.paint : hex);
// Car paint: a glossy Phong coat with a sky reflection at grazing angles, under mud that climbs from the
// sills up the body as the rig works (splattered, matte), and snow that sits on the upward faces.
function paintShader(mat) {
  mat.userData.u = { uDirt: { value: 0 }, uSnowC: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, mat.userData.u); sh.uniforms.uSkyC = WORLD_U.uSkyC;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLP;\nvarying vec3 vLN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position; vLN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLP;\nvarying vec3 vLN;\nuniform float uDirt;\nuniform float uSnowC;\nuniform vec3 uSkyC;\nfloat mudM = 0.0, snowM = 0.0;
float ph21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(ph21(i), ph21(i+vec2(1,0)), f.x), mix(ph21(i+vec2(0,1)), ph21(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec2 q = vec2(vLP.z + vLP.x * 0.7, vLP.y);
  float n = pvn(q * 3.0) * 0.6 + pvn(q * 11.0) * 0.3 + pvn(q * 37.0) * 0.1;
  float line = uDirt * 1.9 - 0.15 + (n - 0.5) * 0.7;
  mudM = smoothstep(line + 0.08, line - 0.08, vLP.y) * smoothstep(0.0, 0.08, uDirt);
  mudM = max(mudM, step(0.93 - uDirt * 0.25, pvn(vLP.zy * 7.0 + vLP.x * 3.0)) * smoothstep(0.1, 0.4, uDirt)); // flung spatter
  vec3 mud = mix(vec3(0.24, 0.17, 0.11), vec3(0.42, 0.33, 0.24), smoothstep(line - 0.5, line, vLP.y)); // dried and lighter near the top edge
  diffuseColor.rgb = mix(diffuseColor.rgb, mud, mudM);
  snowM = smoothstep(0.55, 0.85, vLN.y) * smoothstep(0.0, 0.3, uSnowC - (n - 0.5) * 0.3);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.98), snowM);
}`)
      .replace('#include <specularmap_fragment>', '#include <specularmap_fragment>\nspecularStrength *= (1.0 - mudM) * (1.0 - snowM * 0.7);')
      .replace('#include <opaque_fragment>', `{ float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 3.0);
  outgoingLight += uSkyC * (0.015 + fr * 0.2) * (1.0 - mudM) * (1.0 - snowM); }
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'paintS';
  return mat;
}
// The rig's trim: its head and tail lamp lenses glow when they are on (bright enough to bloom), brighter red when braking.
function lampShader(mat) {
  mat.userData.u = { uHead: { value: 0 }, uTail: { value: 0 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, mat.userData.u); sh.uniforms.uSkyC = WORLD_U.uSkyC;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uHead;\nuniform float uTail;\nuniform vec3 uSkyC;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 c = vColor.rgb;
  float head = step(0.82, c.r) * step(0.75, c.g) * step(0.12, c.r - c.b);
  float tail = step(0.25, c.r) * step(c.g, 0.03) * step(c.b, 0.03);
  totalEmissiveRadiance += vec3(1.0, 0.94, 0.8) * head * uHead * 6.0 + vec3(1.0, 0.08, 0.05) * tail * uTail * 5.0;
}`)
      // glass and chrome: a sky reflection with a fresnel edge and a hard sun glint, so the cab reads as glass
      .replace('#include <opaque_fragment>', `{
  vec3 c = vColor.rgb;
  float glass = step(c.r * 1.6, c.b) * step(c.b, 0.07) * step(c.r * 1.3, c.g);
  float chrome = step(0.45, c.r) * step(c.r, c.b) * step(c.b - c.r, 0.12) * step(c.r, 0.8);
  float m = max(glass, chrome);
  if (m > 0.0) {
    vec3 V = normalize(vViewPosition), N = normalize(normal);
    vec3 Rw = inverseTransformDirection(reflect(-V, N), viewMatrix);
    float fr = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
    vec3 env = mix(vec3(0.16, 0.13, 0.1), uSkyC * 1.15, smoothstep(-0.15, 0.25, Rw.y)) + uSkyC * 0.5 * pow(max(Rw.y, 0.0), 2.0);
    float sun = 0.0;
    #if NUM_DIR_LIGHTS > 0
      sun = pow(max(dot(reflect(-V, N), directionalLights[0].direction), 0.0), 120.0) * 3.0;
    #endif
    outgoingLight = mix(outgoingLight, outgoingLight * 0.4 + env * (glass > 0.0 ? 0.55 * fr + 0.08 : 0.75) + sun, m * (glass > 0.0 ? 0.9 : 0.75));
  }
}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'lampS2';
  return mat;
}
function buildRig() {
  if (rig) { scene.remove(rig.root); }
  const id = S.garage.active, meta = RIGS[id], c = cfg(), sp = rigSpec(id), P = c.parts, mt = meta.mounts;
  const root = new THREE.Group(); root.rotation.order = 'YXZ';
  const body = new THREE.Group(); root.add(body);
  const paintMat = paintShader(new THREE.MeshPhongMaterial({ vertexColors: true, color: new THREE.Color(c.paint), shininess: 70, specular: 0x4a4a4a }));
  const trimMat = lampShader(new THREE.MeshLambertMaterial({ vertexColors: true }));
  const accentMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false, color: colorOf(c.accent, c) });
  const rimMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false, color: colorOf(c.rim, c) });
  const paint = new THREE.Mesh(M[id + '_paint'], paintMat), trim = new THREE.Mesh(M[id + '_trim'], trimMat);
  paint.castShadow = trim.castShadow = true; body.add(paint, trim);
  // the bonnet hangs on its hinge so the workshop can lift it; the engine sits in a real bay under it
  const hood = new THREE.Group(); hood.position.fromArray(meta.hood || [0, 0, 0]); body.add(hood);
  if (M[id + '_hood']) { const hm = new THREE.Mesh(M[id + '_hood'], paintMat); hm.castShadow = true; hood.add(hm); }
  let engine = null;
  if (M.engine_trim && meta.bay) {
    const [fy, bz, bl, bw, hy] = meta.bay; engine = new THREE.Mesh(M.engine_trim, CAR_MAT);
    const k = Math.min(1, (hy - fy - 0.05) / 0.56), kw = Math.min(1, bw / 0.95);
    engine.scale.set(kw, k, Math.min(1, bl / 0.95)); engine.position.set(0, fy + 0.02, bz); engine.visible = false; body.add(engine);
  }
  const wS = meta.width / 1.6, W = meta.wheels;
  const put = (name, tint, pos, o = {}) => {
    const g = partMesh(name, tint); g.position.fromArray(pos);
    if (o.dx) g.position.x += o.dx; if (o.dy) g.position.y += o.dy; if (o.dz) g.position.z += o.dz;
    if (o.ry) g.rotation.y = o.ry; g.scale.set(o.sx ?? wS, o.sy ?? 1, o.sz ?? 1); g.userData.part = name;
    body.add(g); return g;
  };
  const fb = opt('fbump', c);
  if (fb.model) put(fb.model, accentMat, mt.front, { dz: -0.05 });
  const wi = opt('winch', c);
  if (wi.model) put(wi.model, accentMat, mt.front, { dy: fb.model ? 0.5 : 0.25, dz: fb.model ? 0.15 : 0.1, sx: 1 });
  const rb = opt('rbump', c);
  if (rb.model) put(rb.model, accentMat, mt.rear, { dz: 0.05 });
  const fz = Math.max(W[0][2], W[2][2]), rz = Math.min(W[0][2], W[2][2]), gap = fz - rz - CHASSIS[id].tire - 0.15, mid = (fz + rz) / 2;
  const sideX = Math.abs(mt.side[0]);
  if (P.sliders === 'tube') for (const s of [-1, 1]) put('slider', accentMat, [s * (sideX + 0.05), mt.side[1] - 0.3, mid], { sx: 1, sz: gap });
  if (P.skid === 'steel') put('skid', accentMat, [0, mt.side[1] - 0.45, fz], { sz: 1.3 });
  const wy0 = W[0][1];
  if (P.kit === 'trail' || P.kit === 'pre') {
    const wide = P.kit === 'pre', sc = Math.max(CHASSIS[id].tire, sp.dia * 0.92);
    W.forEach(w => { const left = w[0] < 0; put(wide ? 'flare_wide' : 'flare', wide ? paintMat : accentMat, [w[0] + (left ? -0.12 : 0.12) * (wide ? 1.6 : 1), wy0 + 0.02, w[2]], { sx: sc, sy: sc, sz: sc, ry: left ? 0 : Math.PI }); });
    if (wide && mt.bed) put('bed_cage', accentMat, mt.bed);
  }
  if (P.kit === 'exp') for (const s of [-1, 1]) put('side_box', accentMat, [s * (sideX + 0.12), mt.side[1] + 0.05, mid], { sx: 1, sz: Math.min(1.4, gap) / 1.2 });
  const roofAt = mt.roof || mt.tent;
  if (P.roof === 'rack' || P.roof === 'basket') {
    put(P.roof === 'rack' ? 'roof_rack' : 'roof_basket', accentMat, roofAt);
    if (sp.boards) for (const s of [-1, 1]) put('tboard', MAT, roofAt, { dx: s * 0.35 * wS, dy: P.roof === 'rack' ? 0.1 : 0.42, sx: 1 });
  } else if (sp.boards && rb.id === 'carrier') put('tboard', MAT, mt.rear, { dy: 0.4, dz: -0.6, sx: 1, ry: 0 });
  if (P.roof === 'tent') put('rooftent', MAT, mt.tent, { sx: 1 });
  if (P.lights !== 'none') put('lightbar', MAT, mt.lightbar, { sx: wS });
  if (P.lights === 'full') for (const s of [-1, 1]) put('ditch_light', MAT, [s * Math.abs(mt.ditch[0]), mt.ditch[1], mt.ditch[2]], { sx: 1 });
  if (P.intake === 'snorkel') put('snorkel', MAT, mt.snorkel, { sx: 1 });
  const trackMul = 1 + (sp.width - 1) * 0.25 + (sp.dia - CHASSIS[id].tire) * 0.2;
  const wname = P.rim === 'bead' ? 'wheel_bead' : 'wheel_std';
  const wheels = W.map(() => {
    const m = partMesh(wname, rimMat); m.rotation.order = 'YXZ';
    m.scale.set(sp.dia * 0.95 * sp.width, sp.dia, sp.dia);
    root.add(m); return m;
  });
  body.position.y = sp.r + sp.lift - wy0;
  headlight.position.set(0, 1.2, mt.front[2]); body.add(headlight); headlight.target.position.set(0, -1, mt.front[2] + 16); body.add(headlight.target);
  const zs = W.map(w => w[2]);
  scene.add(root);
  rig = { id, root, body, paint, paintMat, trimMat, bodyY: body.position.y, shell: [paint, trim], wheels, meta, hood, engine, spec: sp, trackMul, wb: Math.max(...zs) - Math.min(...zs), half: Math.max(...zs.map(Math.abs)) + 0.6, base: new THREE.Color(c.paint) };
  VR.yC = [null, null, null, null];
  VR.winch = null; cable.visible = false;
  c.fuel = Math.min(c.fuel, sp.tank);
  S.inv.jerry = Math.min(S.inv.jerry, sp.cans);
  if (boardMeshes) { for (const b of boardMeshes) scene.remove(b); boardMeshes = null; VR.boards = null; }
}
// Rig condition: hard knocks dent the rig and sap its power. Armour soaks most of it.
function damage(n, what) {
  const c = cfg(); if (!rig || n <= 0) return;
  const d = n * (1 - rig.spec.armor);
  const before = c.cond; c.cond = Math.max(5, c.cond - d);
  if (d > 1.5) toast(`${what}: rig condition ${Math.round(c.cond)}%${rig.spec.armor > 0.3 ? ' (armour took the worst of it)' : ''}.`);
  if (d > 4 && !c.misfire && Math.random() < 0.3) { c.misfire = true; rig.spec = rigSpec(rig.id); toast('The engine is stumbling: a misfire. Stop, get out and pop the hood to find the dead cylinder.'); }
  if (before >= 40 && c.cond < 40) toast('The rig is limping: less power and speed. Repair it at a garage.');
  if (Math.floor(before / 10) !== Math.floor(c.cond / 10)) rig.spec = rigSpec(rig.id);
}

// Tyres: sharp rock and hard hits can puncture one. A flat drags, pulls and caps speed until you fit the spare.
function spareMax() { return 1 + (cfg().parts && Object.values(cfg().parts).includes('carrier') ? 1 : 0); }
function puncture(chance) {
  const c = cfg(); if (!rig || (c.flat ?? -1) >= 0 || Math.random() > chance) return;
  c.flat = Math.random() * 4 | 0; if (c.spares == null) c.spares = spareMax(); S.log.flats = (S.log.flats || 0) + 1;
  noiseHit(1.4, 4200, 0.25, 'highpass', 0.8); sfx.clunk(); shake = Math.max(shake, 0.2);
  toast(`Flat tyre (${['front left', 'front right', 'rear left', 'rear right'][c.flat]})! ${c.spares > 0 ? 'Get out and swap on the spare.' : 'No spare left: limp to a garage.'}`);
}
function changeTyre() {
  const c = cfg(); if (c.spares == null) c.spares = spareMax();
  if (c.spares <= 0) { toast('No spare left. Limp to a garage on the flat.'); return; }
  c.spares--; c.flat = -1; S.time += 0.3; fadeFlash(); sfx.reload(); CAR.xp('mech', 40);
  toast(`Jacked it up and fitted the spare. ${c.spares ? c.spares + ' spare left.' : 'That was your last spare: drive gentler.'}`);
}

// ============================================================ the rig: physics
// Each wheel samples the ground: dirt, slickrock, sand, salt, mud (with ruts), powder
// (with packed tracks) or water. Grip, rolling resistance and belly drag come from
// what is under each tyre. Open diffs send power to the wheel with least grip, so a
// single wheel in the slop (or lifted off the ground) can stop you. Spinning tyres dig
// ruts; powder deeper than your clearance high-centres the truck. Lift, shocks and
// sway-bar disconnects keep tyres planted; lockers, low range, aired-down tyres,
// traction boards, the winch and the shovel get you out.
const VR = { vf: 0, vl: 0, steer: 0, slip: 0, wheelAng: 0, yC: [null, null, null, null], pitch: 0, roll: 0, grip: 1, res: 0, status: '', stuckT: 0, winch: null, stall: false, surf: '', squat: 0, stuckNoted: false, boards: null, air: [0, 0, 0, 0], scrapeT: 0 };
let boardMeshes = null;
function updateRig(dt) {
  if (!rig) return;
  const V = S.veh, sp = rig.spec, c = cfg(), driving = S.inTruck;
  let thr = driving ? I.my : 0;
  const steerIn = driving ? I.mx : 0;
  if (c.fuel <= 0 && thr) thr = 0;
  const fx = Math.sin(V.h), fz = Math.cos(V.h), sx = Math.cos(V.h), sz = -Math.sin(V.h);
  const W = rig.meta.wheels;
  const spinning = VR.slip > 0.6 && Math.abs(thr) > 0.15;
  const grips = [], res4 = [];
  let res = 0, waterMax = 0, mudAvg = 0, belly = 0, rockBelly = 0;
  const contact = [], surfTypes = {};
  const travel = sp.travel + (Math.abs(VR.vf) < 5 ? sp.art : 0);
  for (let i = 0; i < 4; i++) {
    const lx = W[i][0] * rig.trackMul, lz = W[i][2];
    const wx = V.x + sx * lx + fx * lz, wz = V.z + sz * lx + fz * lz;
    const s = surfaceAt(wx, wz);
    const b = cellBiome(Math.floor(wx), Math.floor(wz));
    { // tyre marks on the track map: drawn every half metre of travel while the wheel is on dry ground
      const lw = VR.lastW || (VR.lastW = []), q = lw[i];
      if (!q || Math.hypot(wx - q[0], wz - q[1]) > 3) lw[i] = [wx, wz];
      else if (Math.hypot(wx - q[0], wz - q[1]) > 0.5) { if (s.snow < 0.05 && s.g > WATER) TRACK.wheel(q[0], q[1], wx, wz, 0.3 * (rig.spec.tireW || 1), 0.38 + Math.min(0.3, VR.slip * 0.4)); lw[i] = [wx, wz]; }
    }
    let grip = 1, r = 0, cy = s.g, type = 'dirt';
    if (b > 0.27 && s.g >= 16) { grip = 1.15 * sp.rockT * (1 - S.wet * 0.42); type = S.wet > 0.3 ? 'wet slickrock' : 'slickrock'; } // rain turns sandstone to glass
    else if (b > 0.27 || s.g <= WATER + 1) { grip = 0.62 + 0.45 * sp.sandT + sp.soft + S.wet * 0.18; r += 0.35 * (1 - sp.sandT) * (1 - sp.soft * 2) * (1 - S.wet * 0.5); type = S.wet > 0.4 ? 'wet sand' : 'sand'; } // damp sand packs firm
    else if (s.g >= 24) { grip = 1.05 * sp.rockT; type = 'rock'; }
    if (saltK(wx, wz) > 0.55) { grip = 0.95; type = 'salt'; }
    let board = false;
    if (VR.boards) for (const bd of VR.boards) if (Math.hypot(bd.x - wx, bd.z - wz) < 0.9) { board = true; bd.used = true; }
    if (s.raw > 0.03) {
      const packed = s.c > 0.45;
      type = packed ? 'packed snow' : 'powder';
      grip = (packed ? 0.5 + 0.4 * sp.snowT : 0.34 + 0.5 * sp.snowT) + sp.soft;
      // a tyre packs fresh powder down once (less with big, wide, aired-down tyres: flotation);
      // a spinning tyre keeps digging toward the dirt
      const cT = sp.float * 0.8, packedTo = s.raw * (1 - Math.max(s.c, cT)), fresh = Math.max(0, s.snow - s.raw * (1 - cT));
      r += fresh * s.snow * 13 / (1 + sp.snowT) + 0.08;
      cy = s.g + packedTo;
      if (Math.abs(VR.vf) > 0.05 || spinning) {
        const nc = Math.min(1, Math.max(s.c, cT) + (spinning ? dt * 0.35 * (1.2 - sp.snowT * 0.6) : 0));
        for (const o of [-0.22 * sp.width, 0.22 * sp.width]) deform(wx + sx * o, wz + sz * o, nc, null);
      }
      // belly: snow between the tracks taller than your clearance drags on the frame (and gets packed down by it)
      const mx = V.x + fx * lz, mz = V.z + fz * lz, mid = surfaceAt(mx, mz);
      if (mid.raw > 0.03) {
        const bl = Math.max(0, mid.g + mid.snow - (cy + sp.clear));
        r += bl * 16; belly = Math.max(belly, bl);
        if (bl > 0.02 && Math.abs(VR.vf) > 0.25) { const tc = 1 - Math.max(0, cy + sp.clear - mid.g) / mid.raw; deform(mx, mz, mid.c + (tc - mid.c) * Math.min(1, Math.abs(VR.vf) * dt * 1.2), null); }
      }
    } else if (s.mud > 0.08) {
      type = s.mud > 0.55 ? 'deep mud' : 'mud';
      grip *= 1 - s.mud * (0.74 - sp.mudT * 0.5 - sp.soft * 0.6);
      let nr = s.r;
      if (!VR.winch && !board) nr += spinning ? dt * s.mud * 0.11 * sp.mass * (1.2 - sp.mudT * 0.5) : dt * s.mud * Math.abs(VR.vf) * 0.003 * sp.mass;
      nr = Math.min(0.6, nr);
      if (nr - s.r > 0.002) for (const o of [-0.2 * sp.width, 0.2 * sp.width]) deform(wx + sx * o, wz + sz * o, null, nr);
      r += s.mud * (0.5 + nr * 9) * Math.sqrt(sp.mass) * (1 - sp.soft);
      const bl = Math.max(0, nr - sp.clear * 0.9); r += bl * 22; belly = Math.max(belly, bl);
      cy = s.g + 0.08 - nr;
      mudAvg += s.mud / 4;
    } else r += sp.airRoll;
    if (board) { grip = Math.max(grip, 1.1); r *= 0.25; cy = Math.max(cy, s.g + Math.min(s.snow, 0.15)); type = 'traction boards'; }
    const depth = waterAt(wx, wz) - s.g;
    if (depth > 0) {
      // water drag grows with depth and speed; past ~1 m the body floats and the tyres lose their bite
      r += depth * (1.1 + Math.abs(VR.vf) * 0.35); grip *= 0.85 * clamp(1 - (depth - 0.85 - sp.clear * 0.3) / 0.7, 0.08, 1);
      waterMax = Math.max(waterMax, depth); type = depth > 0.9 ? 'deep water' : 'water';
      if (Math.abs(VR.vf) > 0.8 && Math.random() < dt * 14) { splash(wx, waterAt(wx, wz), wz, 2, 0.6 + Math.min(1.4, Math.abs(VR.vf) * 0.2)); ripple(wx, wz, 0.8 + depth, 1.1); }
    }
    surfTypes[type] = (surfTypes[type] || 0) + 1;
    if ((type === 'rock' || type === 'slickrock') && Math.abs(VR.vf) > 9) puncture(dt * 0.004 * (Math.abs(VR.vf) - 8) / (1 + sp.rockT));
    if (cfg().flat === i) { grip *= 0.55; r += 0.25; cy -= sp.r * 0.22; }
    grips[i] = grip; res4[i] = r; contact[i] = cy; (VR.ws || (VR.ws = []))[i] = { x: wx, y: cy, z: wz, s, type };
    if (spinning && (s.snow > 0.03 || s.mud > 0.08 || type === 'sand') && Math.random() < 0.6 && i >= 2) {
      emit(wx, cy + 0.2, wz, -fx * thr * rand(2, 5) + rand(-1, 1), rand(2, 5), -fz * thr * rand(2, 5) + rand(-1, 1), s.snow > 0.03 ? 0xf4f8fb : type === 'sand' ? 0xd9a066 : 0x4a3424);
    }
  }
  // suspension: a wheel that can't reach the ground (more droop than your travel) carries no weight
  const Y = VR.yC;
  for (let i = 0; i < 4; i++) if (Y[i] == null) Y[i] = contact[i];
  const front0 = (contact[0] + contact[1]) / 2, rear0 = (contact[2] + contact[3]) / 2, m0 = (contact[0] + contact[2]) / 2, p0 = (contact[1] + contact[3]) / 2;
  for (let i = 0; i < 4; i++) {
    const zsn = W[i][2] > 0 ? 1 : -1, xsn = W[i][0] > 0 ? 1 : -1;
    const plane = (front0 + rear0) / 2 + zsn * (front0 - rear0) / 2 + xsn * (p0 - m0) / 2;
    const diag = (contact[i] - plane) * 2; // twist: + this wheel up, - this wheel hanging
    VR.air[i] = diag < -travel * 2 ? clamp((-diag - travel * 2) / 0.4, 0, 1) : 0;
    grips[i] *= 1 - VR.air[i] * 0.85; res += res4[i] / 4;
  }
  VR.surf = Object.entries(surfTypes).sort((a, b) => b[1] - a[1])[0][0];
  const gripAvg = grips.reduce((a, b) => a + b) / 4, gripMin = Math.min(...grips);
  const rearAvg = (grips[2] + grips[3]) / 2, frontMin = Math.min(grips[0], grips[1]);
  const openGrip = Math.min(gripAvg, gripMin * 1.5 + 0.06);
  const lk = c.lock ? sp.lockers : 0;
  const driveGrip = lk === 2 ? gripAvg : lk === 1 ? Math.min(gripAvg, (rearAvg + Math.min(rearAvg, frontMin * 1.5 + 0.06)) / 2 + 0.04) : openGrip;
  // a rig in moving flood water gets shoved downstream
  if (waterMax > 0.5 && flood > 0.15) { VR.vl += Math.sin(WORLD_U.uTime.value * 0.3) * flood * waterMax * dt * 1.6; }
  if (waterMax > 0.25 && Math.abs(VR.vf) > 1.2 && Math.random() < dt * 8) { const fm2 = V.x + fx * rig.half, fz2 = V.z + fz * rig.half; ripple(fm2, fz2, 2.2 + waterMax, 1.6); } // bow wave
  // engine & drowning
  if (waterMax > sp.ford && !VR.stall) { VR.stall = true; toast(sp.ford > 1 ? 'Water over the snorkel! The engine drowned.' : 'Water in the intake: the engine stalled. A snorkel lets you ford deeper.'); damage(6, 'Hydrolocked'); }
  if (VR.stall && waterMax < sp.ford * 0.7 && driving && thr) { VR.stall = false; toast('Engine coughs back to life.'); }
  const low = c.low;
  const aEng = (VR.stall ? 0 : thr) * sp.power * (low ? 1.75 : 1) / Math.sqrt(sp.mass);
  const aTrac = driveGrip * 7;
  const aDrive = Math.sign(aEng) * Math.min(Math.abs(aEng), aTrac);
  VR.slip = lerp(VR.slip, Math.max(0, Math.abs(aEng) - aTrac) + (Math.abs(thr) > 0.2 && Math.abs(VR.vf) < 0.3 && res > 0.6 ? 1 : 0), Math.min(1, dt * 6));
  const aSlope = 9.8 * Math.sin(VR.pitch) * 0.75;
  // winch
  let aW = 0;
  if (VR.winch) {
    const fm = mountWorld('front'), dxw = VR.winch.x - fm.x, dzw = VR.winch.z - fm.z, d = Math.hypot(dxw, dzw);
    if (d < 4.5 || !driving && d < 6) { endWinch(true); }
    else { const ux = dxw / d, uz = dzw / d; aW = sp.winch.pull * 1.7 * Math.max(0.3, ux * fx + uz * fz) / Math.sqrt(sp.mass); VR.vl += (ux * sx + uz * sz) * 1.5 * dt; V.h += angDiff(V.h, Math.atan2(ux, uz)) * dt * 0.35; res *= 0.3; cable.geometry.setFromPoints([new THREE.Vector3(fm.x, fm.y, fm.z), new THREE.Vector3(VR.winch.x, VR.winch.y, VR.winch.z)]); }
  }
  VR.grip = gripAvg; VR.res = res;
  const parked = !driving && !VR.winch; // handbrake on when nobody's driving
  const total = parked ? 0 : aDrive + aSlope + aW, rolling = parked ? 9 : 0.3 + res;
  if (Math.abs(VR.vf) < 0.3 && Math.abs(total) <= rolling) {
    VR.vf = lerp(VR.vf, 0, Math.min(1, dt * 8));
    if (Math.abs(thr) > 0.3 && driving) VR.stuckT += dt;
  } else {
    const sgn = Math.sign(VR.vf) || Math.sign(total);
    const nv = VR.vf + (total - sgn * rolling) * dt;
    VR.vf = (Math.sign(nv) !== sgn && Math.abs(total) <= rolling) ? 0 : nv;
    VR.stuckT = Math.max(0, VR.stuckT - dt * 2);
  }
  if (!thr) VR.vf -= Math.sign(VR.vf) * Math.min(Math.abs(VR.vf), 1.2 * dt);
  if (I.P.brake && driving) VR.vf -= Math.sign(VR.vf) * Math.min(Math.abs(VR.vf), (2 + 9 * gripAvg) * dt);
  // rough ground costs speed unless the shocks soak it up
  const bump = Math.abs(contact[0] - Y[0]) + Math.abs(contact[1] - Y[1]) + Math.abs(contact[2] - Y[2]) + Math.abs(contact[3] - Y[3]);
  const flatW = cfg().flat ?? -1;
  const lim = (low ? 7 : sp.top) * (1 - clamp(bump * 0.25 * (1 - sp.rough), 0, 0.4)) * (flatW >= 0 ? 0.6 : 1);
  VR.vf = clamp(VR.vf, -6, Math.max(lim, Math.min(VR.vf, lim + 0.5)));
  if (VR.vf > lim) VR.vf -= (VR.vf - lim) * Math.min(1, dt * 2);
  if (VR.winch && Math.abs(thr) < 0.1) VR.vf = clamp(VR.vf, -1.6, 1.6);
  // steering & sliding
  VR.steer = lerp(VR.steer, steerIn * 0.6 * (1 - Math.min(0.55, Math.abs(VR.vf) / sp.top * 0.6)), Math.min(1, dt * 6));
  const frontGrip = (grips[0] + grips[1]) / 2;
  const yawRate = VR.vf * Math.tan(VR.steer) / rig.wb * (0.3 + 0.7 * Math.min(1, frontGrip));
  V.h -= yawRate * dt;
  if (flatW >= 0) V.h += (flatW % 2 ? -1 : 1) * Math.min(1, Math.abs(VR.vf) / 10) * 0.06 * dt * Math.sign(VR.vf);
  VR.vl += yawRate * VR.vf * (1 - Math.min(1, gripAvg)) * 0.35 * dt;
  VR.vl *= Math.exp(-dt * (1.5 + 9 * Math.min(1.2, gripAvg)));
  const vx = fx * VR.vf + sx * VR.vl, vz = fz * VR.vf + sz * VR.vl;
  if (Math.abs(vx) + Math.abs(vz) > 0.001) {
    const nx = V.x + vx * dt, nz = V.z + vz * dt;
    let blocked = false;
    const dir = Math.sign(VR.vf) || 1;
    for (const o of [-rig.half * 0.8, 0, rig.half * 0.8]) { if (blockedByScenery(nx + Math.sin(V.h) * o, nz + Math.cos(V.h) * o, 1.0)) { blocked = true; break; } }
    for (const i of dir > 0 ? [0, 1] : [2, 3]) { // the leading wheels can't climb a cliff; big tyres climb steeper
      const lx = W[i][0] * rig.trackMul, lz = W[i][2], wx0 = nx + sx * lx + Math.sin(V.h) * lz, wz0 = nz + sz * lx + Math.cos(V.h) * lz;
      const ahead = sp.r + 0.4, slope = slopeTo(wx0, wz0, wx0 + Math.sin(V.h) * dir * ahead, wz0 + Math.cos(V.h) * dir * ahead);
      if (slope > 1.25 + sp.r * 0.35 + (dir > 0 && c.parts.fbump === 'stinger' ? 0.12 : 0)) blocked = true;
      else if (slope > 0.6) {
        VR.vf *= 1 - Math.min(0.5, dt * (slope - 0.6) * 5 / sp.dia); // a steep pitch slows you
        if (slope > 0.95 + sp.clear * 0.4 && Math.abs(VR.vf) > 2 && VR.scrapeT <= 0) { VR.scrapeT = 0.8; sfx.clunk(); damage(1.5 + Math.abs(VR.vf) * 0.4, 'Scraped the underside'); puncture(0.12); }
      }
    }
    if (blocked) { if (Math.abs(VR.vf) > 5) { shake = 0.35; sfx.clunk(); damage((Math.abs(VR.vf) - 4) * 3, 'Crunch'); puncture(Math.abs(VR.vf) > 9 ? 0.35 : 0.15); } VR.vf *= -0.2; VR.vl *= 0.5; }
    else { const dist = Math.hypot(vx, vz) * dt; V.x = nx; V.z = nz; if (driving) { c.fuel = Math.max(0, c.fuel - dist * sp.burn * (1 + res * 0.15) * (low ? 1.2 : 1) * CAR.mods.fuel); S.log.km += dist / 1000; offroadXP(dist); } }
  }
  VR.scrapeT -= dt;
  if (driving && spinning) c.fuel = Math.max(0, c.fuel - dt * 0.04);
  VR.wheelAng += (spinning ? Math.sign(thr || 1) * 14 : VR.vf / sp.r) * dt;
  // traction boards: once you've driven off them, stow them again
  if (VR.boards) {
    const far = VR.boards.every(bd => Math.hypot(bd.x - V.x, bd.z - V.z) > rig.half + 3);
    if (far && VR.boards.some(bd => bd.used)) { for (const m of boardMeshes) scene.remove(m); boardMeshes = null; VR.boards = null; toast('Traction boards picked up and stowed.'); }
  }
  // pose from four contact points; each wheel eases toward its own ground (shocks)
  const k = sp.damp;
  for (let i = 0; i < 4; i++) Y[i] = lerp(Y[i], contact[i], Math.min(1, dt * (contact[i] > Y[i] ? k * 1.6 : k)));
  const front = (Y[0] + Y[1]) / 2, rear = (Y[2] + Y[3]) / 2, minus = (Y[0] + Y[2]) / 2, plus = (Y[1] + Y[3]) / 2;
  const rootY = (front + rear) / 2;
  const tw = (W[1][0] - W[0][0]) * rig.trackMul;
  VR.pitch = lerp(VR.pitch, Math.atan2(rear - front, rig.wb), Math.min(1, dt * 8));
  VR.roll = lerp(VR.roll, Math.atan2(plus - minus, tw), Math.min(1, dt * 8));
  if (edgeClamp(V)) VR.vf *= -0.3;
  rig.root.position.set(V.x, rootY, V.z);
  rig.root.rotation.set(VR.pitch, V.h, VR.roll);
  for (let i = 0; i < 4; i++) {
    const zsn = W[i][2] > 0 ? 1 : -1, xsn = W[i][0] > 0 ? 1 : -1;
    const fit = rootY + zsn * (front - rear) / 2 + xsn * (plus - minus) / 2;
    const w = rig.wheels[i];
    w.position.set(W[i][0] * rig.trackMul, sp.r + clamp(Y[i] - fit, -travel, travel), W[i][2]);
    w.rotation.set(VR.wheelAng, i < 2 ? VR.steer : 0, 0);
    if (c.flat === i) w.position.y -= sp.r * 0.22;
  }
  VR.squat = lerp(VR.squat, -aDrive * 0.008, Math.min(1, dt * 5));
  // dirt on the paint
  c.dirt = clamp(c.dirt + dt * (mudAvg * (Math.abs(VR.vf) * 0.015 + VR.slip * 0.03)) - dt * (waterMax > 0.3 ? 0.15 : 0) - dt * wx.k * (wx.snowy ? 0 : 0.004), 0, 1);
  // snow settles on a parked rig in a storm and packs onto it in powder; it blows off at speed
  c.snow = clamp((c.snow || 0) + dt * ((wx.snowy && wx.k > 0.3 ? 0.012 * wx.k * (Math.abs(VR.vf) < 2 ? 1 : 0.2) : 0) + belly * 0.4 * Math.abs(VR.vf) * 0.05)
    - dt * (Math.abs(VR.vf) > 8 ? 0.02 : 0) - dt * (wx.snowy ? 0 : 0.004 + dayK * 0.004) - dt * (waterMax > 0.3 ? 0.2 : 0), 0, 1);
  rig.paintMat.userData.u.uDirt.value = c.dirt; rig.paintMat.userData.u.uSnowC.value = c.snow;
  // the body rides on its springs: it heaves over bumps, leans out of turns and dips under braking
  {
    const vy = (rootY - (VR.pY ?? rootY)) / Math.max(dt, 1e-3), ay = clamp((vy - (VR.pVy ?? vy)) / Math.max(dt, 1e-3), -60, 60); VR.pY = rootY; VR.pVy = vy;
    const yaw = angDiff(VR.pH ?? V.h, V.h) / Math.max(dt, 1e-3); VR.pH = V.h;
    const soft = 1.25 - Math.min(0.5, (sp.lift || 0) * 0.6) - ({ mono: 0.2, coil: 0.35 }[c.parts.shocks] || 0);
    if (driving && Math.abs(ay) > 38 && VR.hy < -0.05) shake = Math.max(shake, Math.min(0.35, (Math.abs(ay) - 38) * 0.01 + 0.08));
    if (!Number.isFinite(VR.hv)) VR.hv = 0; if (!Number.isFinite(VR.hy)) VR.hy = 0;
    VR.hv += (-70 * VR.hy - 8 * VR.hv - ay * 0.6 * soft) * dt; VR.hy = clamp(VR.hy + VR.hv * dt, -0.09, 0.07);
    VR.bRoll = lerp(VR.bRoll || 0, clamp(-yaw * VR.vf * 0.0075 * soft, -0.08, 0.08), Math.min(1, dt * 6));
    const brk = driving && thr * VR.vf < -0.1; VR.braking = brk;
    VR.bPitch = lerp(VR.bPitch || 0, (brk ? 0.03 : 0) * Math.min(1, Math.abs(VR.vf) / 6) * soft, Math.min(1, dt * 7));
    rig.body.position.y = rig.bodyY + VR.hy; rig.body.rotation.z = VR.bRoll; rig.body.rotation.x = VR.squat + VR.bPitch;
  }
  // dust off the tyres on dry ground, powder off them in snow
  if (Math.abs(VR.vf) > 3) for (let i = 0; i < 4; i++) {
    const q = VR.ws && VR.ws[i]; if (!q || VR.air[i] > 0.5) continue;
    const dry = q.s.snow < 0.05 && q.s.mud < 0.3 && q.s.g > WATER + 0.05 && (S.wet || 0) < 0.5, snowy = q.s.snow > 0.08;
    if (!dry && !snowy) continue;
    const rate = 1.6 * (Math.abs(VR.vf) - 3) * (q.type === 'sand' ? 1.6 : snowy ? 1.2 : q.type === 'slickrock' ? 0.2 : 0.9) * (isTouch ? 0.5 : 1);
    for (let e = Math.floor(rate * dt + Math.random()); e > 0; e--) dustPuff(q.x - fx * 0.3, q.y + 0.2, q.z - fz * 0.3, -fx * VR.vf * 0.15, -fz * VR.vf * 0.15, snowy ? 0xeef2f6 : q.type === 'sand' || cellBiome(Math.floor(q.x), Math.floor(q.z)) > 0.27 ? 0xc99a68 : 0xa8916f, 1.1 + Math.abs(VR.vf) * 0.08);
  }
  // status
  const stuck = VR.stuckT > 1.2;
  if (stuck && !VR.stuckNoted && driving) { VR.stuckNoted = true; S.log.recoveries++; toast(belly > 0.02 ? 'High-centred! Winch out, lay traction boards, or dig with the shovel.' : VR.air.some(a => a > 0.5) ? 'A wheel is hanging in the air. Lockers or sway-bar disconnects would keep you moving.' : 'Stuck. Try low range, lockers, airing down, rocking back and forth, the winch or the shovel.'); }
  if (!stuck && VR.stuckT === 0) VR.stuckNoted = false;
  VR.belly = belly;
  VR.status = VR.stall ? 'ENGINE DROWNED' : VR.winch ? 'WINCHING' : stuck ? (belly > 0.02 ? 'HIGH-CENTRED' : 'STUCK') : VR.slip > 0.6 && thr ? 'WHEELSPIN' : VR.air.some(a => a > 0.6) ? 'WHEEL IN THE AIR' : '';
  if (driving) { S.p.x = V.x; S.p.z = V.z; S.p.y = rootY; }
}
function mountWorld(name) {
  const v = new THREE.Vector3().fromArray(rig.meta.mounts[name]);
  rig.body.updateWorldMatrix(true, false); return v.applyMatrix4(rig.body.matrixWorld);
}
function toggleWinch() {
  const W = rig.spec.winch;
  if (!W) { toast(opt('fbump', cfg()).model ? 'No winch fitted. Buy one at a garage.' : 'No winch: fit a steel bumper and a winch at a garage.'); return; }
  if (VR.winch) { endWinch(false); return; }
  const fm = mountWorld('front'), fx = Math.sin(S.veh.h), fz = Math.cos(S.veh.h), R = W.line;
  let best = null, bs = 1e9;
  const i0 = Math.floor(fm.x), j0 = Math.floor(fm.z);
  for (let j = j0 - R; j <= j0 + R; j++) for (let i = i0 - R; i <= i0 + R; i++) {
    const dx = i + 0.5 - fm.x, dz = j + 0.5 - fm.z, d = Math.hypot(dx, dz);
    if (d > R || d < 4) continue;
    const sc = sceneryAt(i, j); if (!sc || !TREE_R[sc.t]) continue;
    const score = d - 10 * (dx * fx + dz * fz) / d;
    if (score < bs) { bs = score; best = { x: i + 0.5 + sc.ox, z: j + 0.5 + sc.oz, y: colH(i, j) + 0.9, name: TREE_NAME[sc.t] || 'anchor', d }; }
  }
  for (const cl of colliders) { const dx = cl.x - fm.x, dz = cl.z - fm.z, d = Math.hypot(dx, dz); if (d > R || d < 4) continue; const score = d - 10 * (dx * fx + dz * fz) / d; if (score < bs) { bs = score; best = { x: cl.x, z: cl.z, y: groundAt(cl.x, cl.z) + 1, name: 'structure', d }; } }
  if (!best) { toast(`Nothing to anchor to within your ${R} m of line. You need a tree, boulder or building.`); return; }
  VR.winch = best; cable.visible = true;
  toast(`Winch hooked to a ${best.name} ${Math.round(best.d)} m away. Feather the throttle and let it pull.`);
}
function layBoards() {
  const V = S.veh, dir = VR.vf < -0.1 || I.my < 0 ? -1 : 1, fx = Math.sin(V.h), fz = Math.cos(V.h), sx = Math.cos(V.h), sz = -Math.sin(V.h);
  VR.boards = []; boardMeshes = [];
  for (const i of [0, 1, 2, 3]) {
    const w = rig.meta.wheels[i], lx = w[0] * rig.trackMul, lz = w[2] + dir * (rig.spec.r + 0.45);
    const x = V.x + sx * lx + fx * lz, z = V.z + sz * lx + fz * lz, s = surfaceAt(x, z);
    deform(x, z, 1, Math.max(0, s.r - 0.3));
    VR.boards.push({ x, z, used: false });
    const m = partMesh('tboard', MAT); m.position.set(x, s.g + Math.min(s.snow, 0.15) + 0.02, z); m.rotation.y = V.h; scene.add(m); boardMeshes.push(m);
  }
  VR.stuckT = 0; sfx.dig();
  toast(`Traction boards under all four tyres. Ease ${dir > 0 ? 'forward' : 'back'} onto them.`);
}
function endWinch(free) { if (!VR.winch) return; VR.winch = null; cable.visible = false; toast(free ? 'Winched free! Spooling in the line.' : 'Winch line released.'); }

// ============================================================ water, weather & ground interplay
// Water level: lakes and rivers sit at WATER; desert thunderstorms raise flash floods in the low washes.
let flood = 0, floodWarned = false;
const waterAt = (x, z) => WATER + (flood > 0.01 && cellBiome(Math.floor(x), Math.floor(z)) > 0.27 ? flood : 0);
// expanding rings on the water: wakes, wading, hooves, raindrops
const RIP_N = 90, ripples = [];
const ripMesh = new THREE.InstancedMesh(new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true }), RIP_N);
ripMesh.frustumCulled = false; ripMesh.count = 0; ripMesh.setColorAt(0, tmpC.setHex(0xffffff)); scene.add(ripMesh);
function ripple(x, z, size, life) { if (ripples.length >= RIP_N) ripples.shift(); ripples.push({ x, z, s: size || 1, l: 0, L: life || 1.3 }); }
function splash(x, y, z, n, power, hex) {
  for (let k = 0; k < n; k++) emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-1, 1) * power, rand(1.5, 3.5) * power, rand(-1, 1) * power, hex || 0xcfe6f5);
}
function snowPuff(x, y, z, n) { for (let k = 0; k < n; k++) emit(x + rand(-0.2, 0.2), y + 0.1, z + rand(-0.2, 0.2), rand(-0.8, 0.8), rand(0.6, 1.8), rand(-0.8, 0.8), 0xf6f9fc); }
let rainRipT = 0;
function updateWater(dt) {
  // flash floods: a desert thunderstorm fills the washes over a few minutes, then they drain
  const R = regionAt(S.p.x, S.p.z), desert = R.bio > 0.3;
  if (desert && S.wx && S.wx.type === 'storm' && wx.k > 0.6) flood = Math.min(0.95, flood + dt * 0.0045);
  else flood = Math.max(0, flood - dt * (desert ? 0.0025 : 0.02));
  if (flood > 0.2 && !floodWarned) { floodWarned = true; toast('Flash flood! The washes are running. Keep the rig out of low ground.'); }
  if (flood < 0.05) floodWarned = false;
  water.position.y = WATER - 0.15 + (desert ? flood : 0);
  // raindrops dimpling lakes and puddles near you
  if (wx.k > 0.2 && !wx.snowy) {
    rainRipT += dt * wx.k * 26;
    while (rainRipT > 1) { rainRipT--; const x = S.p.x + rand(-16, 16), z = S.p.z + rand(-16, 16); if (groundAt(x, z) < waterAt(x, z)) ripple(x, z, rand(0.25, 0.5), 0.7); }
  }
  let n = 0;
  for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; r.l += dt; if (r.l > r.L) ripples.splice(i, 1); }
  for (const r of ripples) {
    const k = r.l / r.L; dummy.position.set(r.x, waterAt(r.x, r.z) - 0.1, r.z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(0.15 + r.s * k * 1.6); dummy.updateMatrix();
    ripMesh.setMatrixAt(n, dummy.matrix); ripMesh.setColorAt(n, tmpC.setScalar((1 - k) * 0.55 * (0.4 + dayK * 0.6))); n++;
  }
  ripMesh.count = n; ripMesh.instanceMatrix.needsUpdate = true; if (ripMesh.instanceColor) ripMesh.instanceColor.needsUpdate = true;
}
// ============================================================ animals
const animals = [];
// Elk, deer and bighorn are single meshes; their legs are swung in the vertex shader. The hips and shoulders are
// found from the geometry (the leg columns are the only vertices low down), each leg plants and sweeps back,
// then folds at the knee and swings through. Gaits: a four-beat walk, a trot, and a rotary gallop.
const legInfo = g => {
  if (g.userData.legs) return g.userData.legs;
  if (!g.boundingBox) g.computeBoundingBox();
  const p = g.attributes.position, H = g.boundingBox.max.y; let zf = -9, zb = 9;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < H * 0.08) { zf = Math.max(zf, p.getZ(i)); zb = Math.min(zb, p.getZ(i)); }
  let top = H;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if ((z > zf + 0.04 || z < zb - 0.04) && y < top) top = y; }
  return (g.userData.legs = [top + 0.02, zf - 0.06, zb + 0.06]);
};
const HERD_GLSL = `
uniform float uPh, uA, uDuty; uniform vec4 uOff, uLeg;
vec3 herdLeg(vec3 q, bool nrm, vec3 P) {
  float lt = uLeg.x; if (P.y >= lt || uA <= 0.0) return q;
  bool front = P.z > (uLeg.y + uLeg.z) * 0.5, left = P.x > 0.0;
  float u = fract(uPh + (front ? (left ? uOff.x : uOff.y) : (left ? uOff.z : uOff.w)));
  float th, lift = 0.0;
  if (u < uDuty) th = -uA + 2.0 * uA * (u / uDuty); else { float v = (u - uDuty) / (1.0 - uDuty); th = uA - 2.0 * uA * v * v * (3.0 - 2.0 * v); lift = sin(v * 3.14159); }
  float w = smoothstep(lt, lt - 0.14, P.y), pz = front ? uLeg.y : uLeg.z, kn = lt * 0.48;
  vec3 o = nrm ? vec3(0.0) : vec3(0.0, lt, pz), r = q - o;
  if (P.y < kn) {
    float k = lift * uA * (front ? 1.9 : 1.2) * smoothstep(kn, kn - 0.08, P.y); vec3 ko = nrm ? vec3(0.0) : vec3(0.0, kn - lt, 0.0);
    vec3 rr = r - ko; float c = cos(k), s = sin(k); r = ko + vec3(rr.x, rr.y * c - rr.z * s, rr.y * s + rr.z * c);
  }
  float a = th * w, c = cos(a), s = sin(a);
  return o + vec3(r.x, r.y * c - r.z * s, r.y * s + r.z * c);
}
`;
const herdMat = geo => {
  const m = MAT.clone(), L = legInfo(geo);
  m.userData.u = { uPh: { value: 0 }, uA: { value: 0 }, uDuty: { value: 0.65 }, uOff: { value: new THREE.Vector4(0.25, 0.75, 0, 0.5) }, uLeg: { value: new THREE.Vector4(L[0], L[1], L[2], 0) } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + HERD_GLSL)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(herdLeg(objectNormal, true, position));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = herdLeg(transformed, false, position);');
  };
  m.customProgramCacheKey = () => 'herdlegs';
  return m;
};
const GAITS = [[0.65, [0.25, 0.75, 0, 0.5], 1.3], [0.52, [0, 0.5, 0.5, 0], 1.8], [0.4, [0, 0.12, 0.6, 0.72], 2.7]]; // duty, leg phase offsets (FL, FR, HL, HR), stride in leg lengths
function animateHerd(a, dt) {
  const u = a.mesh.material.userData.u; if (!u) return 0;
  const L = u.uLeg.value.x * ANIM_S[a.kind], gi = a.spd < 2.6 ? 0 : a.spd < 5 ? 1 : 2, G = GAITS[gi];
  a.cyc = ((a.cyc || 0) + dt * a.spd / (L * G[2])) % 1; u.uPh.value = a.cyc; u.uDuty.value = G[0]; u.uOff.value.set(...G[1]);
  u.uA.value = lerp(u.uA.value, a.spd > 0.08 ? Math.min(0.55, 0.2 + a.spd * 0.045) : 0, Math.min(1, dt * 6));
  return gi;
}
function spawnHerd(near) {
  const meadow = area('meadow');
  for (let tries = 0; tries < 12; tries++) {
    const a = Math.random() * Math.PI * 2, d = rand(70, 120);
    const x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d;
    const h = groundAt(x, z); if (h <= WATER + 1 || h > 140 || saltK(x, z) > 0.4) continue;
    const ar = areaNear(x, z); if (ar && ar.kind !== 'meadow') continue;
    const inMeadow = Math.hypot(x - meadow.x, z - meadow.z) < 90, b = biome(x, z);
    const kind = seasonHerd(b > 0.27 ? (Math.random() < 0.75 ? 'bighorn' : 'deer') : Math.random() < (inMeadow ? 0.75 : b < -0.25 ? 0.35 : 0.1) ? 'elk' : 'deer', b);
    if (!kind) return;
    const n = 2 + (Math.random() * 3 | 0), herd = Math.random();
    for (let i = 0; i < n; i++) {
      const ax = x + rand(-5, 5), az = z + rand(-5, 5), buck = i === 0;
      const geo = kind === 'elk' ? (buck ? M.elk : M.elk_cow) : kind === 'bighorn' ? (buck ? M.bighorn : M.bighorn_ewe) : (buck ? M.deer : M.doe);
      const mesh = new THREE.Mesh(geo, herdMat(geo)); mesh.castShadow = true; mesh.rotation.order = 'YXZ';
      mesh.scale.setScalar(ANIM_S[kind]);
      const an = { kind, buck, mesh, x: ax, z: az, y: groundAt(ax, az), h: rand(0, 6.28), state: 'graze', t: rand(1, 5), spd: 0, bob: 0, herd };
      mesh.position.set(ax, an.y, az); scene.add(mesh); animals.push(an);
    }
    return;
  }
}
function scareAll(x, z, r) { for (const a of animals) if (a.state !== 'dead' && Math.hypot(a.x - x, a.z - z) < r) flee(a, x, z); if (FA) FA.scare(x, z, r); }
function flee(a, x, z) {
  if (a.state === 'dead') return;
  a.state = 'flee'; a.t = rand(5, 8); a.h = Math.atan2(a.x - x, a.z - z) + rand(-0.5, 0.5);
  for (const b of animals) if (b !== a && b.herd === a.herd && b.state !== 'dead' && b.state !== 'flee') { b.state = 'flee'; b.t = rand(5, 8); b.h = a.h + rand(-0.4, 0.4); }
}
let herdTimer = 0, scentToldT = 0;
// what made the herd bolt: shown once per herd in the awareness pill so the player learns what to change
function spookedBy(a, why) {
  if (a.state === 'flee' || a.state === 'dead') return;
  const now = performance.now(); if (HUNTFX.spook && HUNTFX.spook.herd === a.herd && now - HUNTFX.spook.at < 6000) return;
  HUNTFX.spook = { herd: a.herd, at: now, why, kind: a.kind };
  if (Math.hypot(a.x - S.p.x, a.z - S.p.z) < 160) { atPos(a.x, a.z, sfx.snort, 0.15); atPos(a.x, a.z, sfx.hooves, 0.25); } // you hear them go
}
function updateAnimals(dt) {
  const fx = S.p.x, fz = S.p.z;
  herdTimer -= dt;
  if (herdTimer <= 0) { herdTimer = 3; if (!herdShared && animals.filter(a => a.state !== 'dead').length < 14) spawnHerd({ x: fx, z: fz }); }
  const tSpeed = S.inTruck ? Math.abs(VR.vf) : 0;
  for (let k = animals.length - 1; k >= 0; k--) {
    const a = animals[k], d = Math.hypot(a.x - fx, a.z - fz);
    if (a.mirror) continue;
    if (d > (a.wound || a.job ? 600 : 230)) { if (a.wound) { S.log.lost = (S.log.lost || 0) + 1; toast('A wounded animal was lost. Follow blood trails right away.'); } scene.remove(a.mesh); animals.splice(k, 1); continue; }
    if (a.state === 'dead') continue;
    if (a.wound) {
      const w = a.wound; w.t -= dt;
      if (w.t <= 0) { killAnimal(a); continue; } // expired where it lay or fell mid-stride
      // a wounded animal runs, then beds down; it stays put unless you crash in close
      if (a.state === 'walk' || a.state === 'graze') { a.state = 'bed'; a.t = 1e9; }
      if (a.state === 'bed') { a.spd = lerp(a.spd, 0, Math.min(1, dt * 3)); a.mesh.position.y = a.y - 0.35 * ANIM_S[a.kind]; if (d < (I.sprint ? 30 : 14) && !S.onTower && Math.random() < dt * 2) { flee(a, fx, fz); a.t = rand(6, 10); sfx.hooves(); } if (Math.random() < dt * 0.15) addSign(a.x + rand(-0.4, 0.4), a.z + rand(-0.4, 0.4), 'blood', 1.4); continue; }
    }
    let sense = 22;
    if (S.inTruck) sense = tSpeed > 3 ? 45 : 18;
    else if (I.sprint && (I.mx || I.my)) sense = 38;
    else if (I.aim) sense = 13;
    // wind carries scent: an animal straight downwind smells you from far off; walking into the wind keeps you quiet
    const WD = S.wind, down = WD && d > 0.5 ? ((a.x - fx) * Math.sin(WD.dir) + (a.z - fz) * Math.cos(WD.dir)) / d : 0;
    if (down < -0.5) sense *= 0.75;
    sense *= S.inTruck ? 1 : GEARO.sense; // camo and quiet fabric let you closer
    if (XT) sense *= XT.senseK(S.inTruck); // a ground blind hides you; hunting pressure makes them jumpy
    if (S.onTower) sense = 0;
    // awareness: inside ~2.4× their flight distance they start to notice you. Movement builds it, freezing lets it fade.
    // past 0.4 they stop and stare (alert), at 1 (or if you come inside the flight distance) they bolt.
    const notice = sense * 2.4, moving = S.inTruck ? tSpeed > 0.5 : !!(I.mx || I.my);
    const why = S.inTruck ? 'heard the engine' : I.sprint && moving ? 'heard you running' : 'saw you move';
    if (a.state !== 'flee' && a.state !== 'bed' && sense > 0) {
      if (d < sense) { a.aware = 1; spookedBy(a, why); flee(a, fx, fz); }
      else if (d < notice && moving) a.aware = Math.min(1, (a.aware || 0) + dt * (1 - (d - sense) / (notice - sense)) * (I.sprint || (S.inTruck && tSpeed > 3) ? 1.1 : 0.42));
      else a.aware = Math.max(0, (a.aware || 0) - dt * (d < notice ? 0.12 : 0.3));
      if (a.aware >= 1 && a.state !== 'flee') { spookedBy(a, why); flee(a, fx, fz); }
      else if (a.aware > 0.4 && (a.state === 'graze' || a.state === 'walk')) { a.state = 'alert'; a.t = 1e9; if (Math.random() < 0.5) atPos(a.x, a.z, sfx.snort, 0.12); }
      else if (a.state === 'alert' && a.aware < 0.15) { a.state = 'graze'; a.t = rand(2, 5); }
      if (a.state === 'alert') a.h = Math.atan2(fx - a.x, fz - a.z); // head up, staring right at you
    }
    if (a.state === 'flee') a.aware = Math.max(0.3, (a.aware || 0) - dt * 0.05);
    if (WD && !S.onTower && !S.inTruck && a.state !== 'flee' && a.state !== 'bed' && down > 0.8 && d < (35 + WD.spd * 10) * (XT ? XT.scentK() : 1)) { a.smell = (a.smell || 0) + dt; if (a.smell > 1.2) { a.smell = 0; a.aware = 1; spookedBy(a, 'caught your scent'); flee(a, fx, fz); atPos(a.x, a.z, sfx.snort, 0.2); if (!scentToldT) { scentToldT = 1; toast('Winded! They caught your scent. Keep the wind in your face when you stalk.'); } } }
    a.t -= dt;
    if (a.called && a.state === 'walk') { a.h = Math.atan2(fx - a.x, fz - a.z); a.t = Math.max(a.t, 1); if (d < 32) { a.called = 0; a.state = 'graze'; a.t = rand(5, 9); } }
    if (a.state === 'graze' && a.t <= 0) { a.state = 'walk'; a.t = rand(2, 5); a.h += rand(-1.5, 1.5); }
    else if (a.state === 'walk' && a.t <= 0) { a.state = 'graze'; a.t = rand(3, 8); }
    else if (a.state === 'flee' && a.t <= 0) { a.state = 'walk'; a.t = rand(2, 4); }
    // ground drags at hooves: deep powder (elk cope best), sucking mud, water up to the belly
    const s = surfaceAt(a.x, a.z), wd = waterAt(a.x, a.z) - s.g, legs = a.kind === 'elk' ? 1.3 : a.kind === 'bighorn' ? 0.8 : 1;
    const drag = (1 - Math.min(0.65, Math.max(0, s.snow - 0.2 * legs) * 0.9 / legs)) * (1 - s.mud * 0.35) * (wd > 0.05 ? clamp(1 - wd * 0.55 / legs, 0.3, 1) : 1);
    const target = (a.state === 'flee' ? (a.kind === 'elk' ? 9 : 10) * (a.wound ? (a.wound.type === 'leg' ? 0.55 : 0.75) : 1) : a.state === 'walk' ? 1.3 : 0) * drag;
    a.spd = lerp(a.spd, target, Math.min(1, dt * 3));
    if (a.spd > 0.05) {
      const nx = a.x + Math.sin(a.h) * a.spd * dt, nz = a.z + Math.cos(a.h) * a.spd * dt;
      const nh = groundAt(nx, nz), ch = groundAt(a.x, a.z), nd = waterAt(nx, nz) - nh;
      // they wade the shallows but only swim when something is chasing them
      if ((nh - ch) / Math.max(0.02, a.spd * dt) > (a.kind === 'bighorn' ? 2.4 : 1.3) || nd > (a.state === 'flee' ? 3 : 0.8 * legs) || blockedByScenery(nx, nz, 0.5)) a.h += (Math.random() < 0.5 ? 1 : -1) * rand(0.8, 2);
      else {
        a.x = nx; a.z = nz; a.step = (a.step || 0) + a.spd * dt;
        if (a.wound) { // blood every few metres, hoof prints on bare ground so the line can be read
          const w = a.wound; w.dist += a.spd * dt;
          if (w.dist > 2.2 / w.bleed) { w.dist = 0; addSign(a.x + rand(-0.5, 0.5), a.z + rand(-0.5, 0.5), 'blood', w.type === 'liver' ? 1.2 : 0.9); if (Math.random() < 0.6) addSign(a.x, a.z, 'hoof', ANIM_S[a.kind], a.h); }
        }
      }
      if (a.step > 0.9 && d < 70) { // hoof prints, splashes and kicked-up powder near the player
        a.step = 0;
        if (wd > 0.05) { ripple(a.x, a.z, 1 + wd, 1.2); if (a.spd > 3) splash(a.x, waterAt(a.x, a.z), a.z, 3, 0.8); }
        else if (s.snow > 0.08) { deform(a.x, a.z, Math.max(s.c, 0.55), null); if (a.spd > 3) snowPuff(a.x, s.g + s.snow, a.z, 3); }
        else if (s.mud > 0.3) deform(a.x, a.z, null, Math.max(s.r, 0.025));
      }
    }
    a.y = lerp(a.y, wd > 1.1 * legs ? waterAt(a.x, a.z) - 1.0 * legs : s.g + s.snow * 0.6, Math.min(1, dt * 12));
    const gi = d < 160 ? animateHerd(a, dt) : 0, cy = (a.cyc || 0) * Math.PI * 2, s0 = ANIM_S[a.kind];
    // body: a small double bob at a walk, a rocking lift at the gallop; pitch with the slope; bank into turns
    const bob = gi === 2 ? Math.abs(Math.sin(cy)) * 0.12 : Math.sin(cy * 2) * 0.025 * Math.min(1, a.spd);
    a.mesh.position.set(a.x, a.y + bob * s0, a.z);
    const turn = angDiff(a.mesh.rotation.y, a.h), tr = Math.min(1, dt * (a.spd > 5 ? 2.5 : 4.5));
    a.mesh.rotation.y += turn * tr; a.yr = lerp(a.yr || 0, turn * tr / Math.max(dt, 1e-3), Math.min(1, dt * 5));
    const hl = 0.8 * s0, hx = Math.sin(a.mesh.rotation.y) * hl, hz = Math.cos(a.mesh.rotation.y) * hl;
    const slope = d < 160 ? Math.atan2(groundAt(a.x - hx, a.z - hz) - groundAt(a.x + hx, a.z + hz), hl * 2) : 0;
    a.mesh.rotation.x = lerp(a.mesh.rotation.x, clamp(slope, -0.45, 0.45) + (a.state === 'graze' ? 0.1 : a.state === 'alert' ? -0.09 : 0) + (gi === 2 ? Math.sin(cy + 0.6) * 0.07 : 0), Math.min(1, dt * 7));
    a.mesh.rotation.z = lerp(a.mesh.rotation.z, clamp(-a.yr * a.spd * 0.025, -0.22, 0.22), Math.min(1, dt * 5));
  }
  HUNTFX.update(dt, animals, S.p, a => 2.35 * ANIM_S[a.kind]);
}

// ============================================================ sign: blood drops and hoof prints
const DEC_N = 600, decGeo = new THREE.CircleGeometry(0.5, 9).rotateX(-Math.PI / 2);
const decMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
const decals = new THREE.InstancedMesh(decGeo, decMat, DEC_N); decals.count = 0; decals.frustumCulled = false; decals.renderOrder = 1;
decals.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(decals);
const decInfo = []; let decHead = 0;
const UPV = new THREE.Vector3(0, 1, 0), decN = new THREE.Vector3(), decC = new THREE.Color();
function addSign(x, z, kind, size = 1, h = 0) {
  const s = surfaceAt(x, z), e = 0.4;
  decN.set(groundAt(x - e, z) - groundAt(x + e, z), 2 * e, groundAt(x, z - e) - groundAt(x, z + e)).normalize();
  dummy.position.set(x, s.g + s.snow * 0.9 + 0.03, z); dummy.quaternion.setFromUnitVectors(UPV, decN);
  if (kind === 'hoof') { dummy.rotateY(h); dummy.scale.set(0.16 * size, 1, 0.24 * size); }
  else { const r = rand(0.16, 0.34) * size; dummy.rotateY(Math.random() * 6.28); dummy.scale.set(r * rand(0.6, 1), 1, r); }
  dummy.updateMatrix();
  const i = decHead; decHead = (decHead + 1) % DEC_N; decals.count = Math.max(decals.count, decHead === 0 ? DEC_N : decHead);
  decals.setMatrixAt(i, dummy.matrix);
  decals.setColorAt(i, decC.setHex(kind === 'hoof' ? (s.snow > 0.08 ? 0x9fb0c4 : 0x3a2a1e) : s.snow > 0.08 ? 0xc0141c : 0x8a1010));
  decals.instanceMatrix.needsUpdate = true; if (decals.instanceColor) decals.instanceColor.needsUpdate = true;
  decInfo[i] = { x, z, kind };
}
// what a hit does, by where the bullet landed (local animal coords, metres / scale)
const WOUNDS = {
  heart: { die: 0, title: 'Heart shot', note: 'Clean, ethical kill.', clean: true },
  lungs: { die: 0, title: 'Double-lung shot', note: 'Clean, ethical kill.', clean: true },
  neck: { die: 0, title: 'Neck shot', note: 'Dropped on the spot.', clean: true },
  head: { die: 0, title: 'Head shot', note: 'Dropped it, but a small target: aim for the lungs.', clean: false },
  liver: { die: [25, 45], bleed: 1.4, title: 'Liver hit', note: 'Dark blood. It ran: wait a little, then follow the trail.' },
  gut: { die: [80, 140], bleed: 0.7, title: 'Gut shot', note: 'Sparse blood. It ran far: follow the trail and finish it.' },
  leg: { die: [110, 170], bleed: 0.9, title: 'Leg hit', note: 'Wounded and limping. Track it down and finish it.' },
};
function classifyHit(a, p) {
  const s = ANIM_S[a.kind], hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
  const dx = (p.x - a.x) / s, dz = (p.z - a.z) / s, f = dx * hx + dz * hz, u = (p.y - a.mesh.position.y) / s;
  if (f > 0.65 && u > 1.6) return 'head';
  if (f > 0.5 && u > 1.25) return 'neck';
  if (u < 0.62) return 'leg';
  if (f > 0.2) return u < 0.95 ? 'heart' : 'lungs';
  if (f > -0.1) return 'liver';
  return 'gut';
}
function killAnimal(a) {
  if (a.mesh.material.userData.u) a.mesh.material.userData.u.uA.value = 0;
  a.state = 'dead'; a.mesh.rotation.z = Math.PI / 2; a.mesh.rotation.x = 0; a.mesh.position.y = a.y + 0.25 * ANIM_S[a.kind];
  for (let k = 0; k < 6; k++) addSign(a.x + rand(-0.8, 0.8), a.z + rand(-0.8, 0.8), 'blood', 1.6);
}
let signNoteT = 0;
function updateSign(dt) {
  signNoteT -= dt;
  if (signNoteT > 0 || S.inTruck) return;
  signNoteT = 0.5;
  for (let i = 0; i < decals.count; i++) {
    const d = decInfo[i]; if (!d || d.kind !== 'blood' || d.seen) continue;
    if (Math.hypot(d.x - S.p.x, d.z - S.p.z) < 2.2) {
      d.seen = true;
      const w = animals.find(a => a.wound && !a.wound.found);
      if (w && !w.wound.told) { w.wound.told = true; toast(w.wound.type === 'gut' ? 'Blood sign: sparse, with stomach matter. Gut hit: go slow, it beds down.' : w.wound.type === 'liver' ? 'Blood sign: dark red, steady drops. Liver hit: it will not go far.' : 'Blood sign: bright drops beside the tracks. Follow it.'); }
      return;
    }
  }
}

// ============================================================ collisions
function blockedByScenery(x, z, r) {
  const i0 = Math.floor(x), j0 = Math.floor(z);
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const sc = sceneryAt(i, j); if (!sc) continue;
    const rr = TREE_R[sc.t] * sc.s; if (!rr) continue;
    if (Math.hypot(x - (i + 0.5 + sc.ox), z - (j + 0.5 + sc.oz)) < rr + r) return true;
  }
  for (const c of colliders) if (Math.abs(x - c.x) < c.r + r && Math.abs(z - c.z) < c.r + r && Math.hypot(x - c.x, z - c.z) < c.r + r) return true;
  return false;
}
function hitsRig(x, z, r) {
  if (S.inTruck || !rig) return false;
  const V = S.veh, fx = Math.sin(V.h), fz = Math.cos(V.h);
  for (const o of [-rig.half * 0.65, 0, rig.half * 0.65]) if (Math.hypot(x - (V.x + fx * o), z - (V.z + fz * o)) < 1.05 + r) return true;
  return false;
}

// ============================================================ player
let walkBob = 0, pvy = 0, stepAcc = 0, digT = 0, swimming = false, wasSwimming = false;
// regions are separate maps: their rim of mountains ends at an edge you can't cross
let edgeToldT = 0;
function edgeClamp(o) {
  const R = regionAt(o.x, o.z), dx = o.x - R.x, dz = o.z - R.z, d = Math.hypot(dx, dz), m = R.r * 0.95;
  if (d <= m) return false;
  o.x = R.x + dx / d * m; o.z = R.z + dz / d * m;
  if (performance.now() > edgeToldT) { edgeToldT = performance.now() + 9000; toast(`You've reached the edge of ${R.name}. Open the map and pick World map to travel to another region.`); }
  return true;
}

// ============================================================ climbing: rock faces, rope, quickdraws, rappelling, bungee
// Any face steeper than ~53° is climbable. You move over the real terrain surface: up along the fall line, across
// along the contour, with the body held off the rock by the face's steepness. Grip drains with steepness and
// effort and comes back on ledges. Clip quickdraws as you go; let go (or pump out) and you fall as a ragdoll
// whose harness is tied to the rope through your last quickdraw: a stretchy dynamic rope that catches you,
// bounces and leaves you swinging. A bungee cord is the same, tied at the ankles and far stretchier.
const CL = { on: false, x: 0, z: 0, ux: 0, uz: 1, g: 2, stam: 1, phase: 0, rappel: false, top: null, anchors: [], base: null, hang: false, L: 0, lower: false, bungee: null, maxHit: 0, moving: false, baseY: 0 };
const ROPE_MAT = new THREE.MeshLambertMaterial({ color: 0x2f7fd8 }), CORD_MAT = new THREE.MeshLambertMaterial({ color: 0xffc21a });
let ropeMesh = null, ropeHook = null;
function gradAt(x, z) { const e = 0.3; return [(groundAt(x + e, z) - groundAt(x - e, z)) / (2 * e), (groundAt(x, z + e) - groundAt(x, z - e)) / (2 * e)]; }
// the wall point at a given height, marching from (x, z) along a direction until the ground reaches that height
function wallAt(x, z, dx, dz, y, max = 4) {
  for (let t = 0; t < max; t += 0.08) { const X = x + dx * t, Z = z + dz * t; if (groundAt(X, Z) >= y) return { x: X, z: Z }; }
  return null;
}
function cliffAhead() {
  const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face);
  const w = wallAt(S.p.x, S.p.z, fx, fz, S.p.y + 1.0, 1.6); if (!w) return null;
  const [gx, gz] = gradAt(w.x, w.z), g = Math.hypot(gx, gz);
  return g > 1.3 && (gx * fx + gz * fz) / g > 0.45 ? w : null;
}
function dropAhead() {
  const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face); let drop = 0;
  for (const d of [1.6, 2.4, 3.4, 5]) drop = Math.max(drop, S.p.y - groundAt(S.p.x + fx * d, S.p.z + fz * d));
  return drop;
}
function clink() { tone(2600, 0.04, 'triangle', 0.05); tone(3400, 0.05, 'triangle', 0.04, 0, 0.05); }
function anchorMesh(x, y, z, face) {
  const g = new THREE.Group(), steel = new THREE.MeshLambertMaterial({ color: 0x9aa3ab });
  const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.02), steel); g.add(hanger);
  const sling = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.13, 0.008), new THREE.MeshLambertMaterial({ color: 0xd8342a })); sling.position.set(0, -0.1, -0.02); g.add(sling);
  for (const yy of [-0.03, -0.17]) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 5, 12), new THREE.MeshLambertMaterial({ color: yy < -0.1 ? 0xff8a1a : 0xc7cdd2 })); c.position.set(0, yy, -0.03); g.add(c); }
  g.position.set(x, y, z); g.rotation.y = face; scene.add(g); return g;
}
function startClimb(w) {
  CL.on = true; CL.x = w.x; CL.z = w.z; CL.rappel = false; CL.hang = false; CL.lower = false; CL.stam = Math.max(CL.stam, 0.6); CL.maxHit = 0;
  if (!CL.base) { CL.base = new THREE.Vector3(S.p.x, groundAt(S.p.x, S.p.z) + 0.9, S.p.z); CL.baseY = groundAt(S.p.x, S.p.z); CL.crux = null; }
  if (fish.state !== 'idle') endFishing(); placeClimber(0); sfx.click();
  toast(`On the rock. ${keyName('use')}: clip a quickdraw (${S.inv.draws ?? 10} left) · ${keyName('interact')}: let go · ${keyName('sprint')}: move faster, tire faster.`);
}
function placeClimber(dt) {
  const [gx, gz] = gradAt(CL.x, CL.z), g = Math.max(0.05, Math.hypot(gx, gz)); CL.ux = gx / g; CL.uz = gz / g; CL.g = g;
  const h = groundAt(CL.x, CL.z), off = CL.rappel ? 0.62 : clamp(0.95 / g, 0.36, 0.75);
  const tf = Math.atan2(CL.ux, CL.uz); S.p.face += angDiff(S.p.face, tf) * (dt ? Math.min(1, dt * 8) : 1);
  S.p.x = CL.x - CL.ux * off; S.p.z = CL.z - CL.uz * off; S.p.y = h - 0.95;
}
function endClimb(msg) {
  if (CL.on && CL.base) CAR.xp('climb', Math.max(0, Math.min(150, (S.p.y - CL.base.y) * 2.5)));
  CL.on = false; CL.rappel = false; CL.hang = false; CL.lower = false; CL.bungee = null; ropeHook = null; ragHold = false;
  const n = CL.anchors.length; for (const a of CL.anchors) scene.remove(a.m); CL.anchors = []; if (CL.top) { scene.remove(CL.top.m); CL.top = null; }
  CL.base = null; if (ropeMesh) { scene.remove(ropeMesh); ropeMesh.geometry.dispose(); ropeMesh = null; }
  $('climbui').hidden = true;
  if (msg) toast(msg + (n ? ` You clean your ${n} quickdraw${n > 1 ? 's' : ''} on the way.` : ''));
}
function climbTick(dt) {
  const sp = CL.rappel ? (I.my < 0 ? 2.4 : 0.5) : I.sprint ? 0.95 : 0.6;
  let mv = Math.abs(I.my) > 0.15 ? I.my : 0, ml = Math.abs(I.mx) > 0.15 ? I.mx : 0;
  if (CL.rappel) ml *= 0.7;
  const ox = CL.x, oz = CL.z;
  if (mv) { const k = 1 / Math.sqrt(1 + CL.g * CL.g), ds = mv * sp * dt; CL.x += CL.ux * ds * k; CL.z += CL.uz * ds * k; }
  if (ml) { CL.x += CL.uz * ml * sp * dt; CL.z += -CL.ux * ml * sp * dt; }
  const [gx, gz] = gradAt(CL.x, CL.z), g = Math.hypot(gx, gz);
  if (g < 0.9) {
    if (mv > 0 && groundAt(CL.x, CL.z) > groundAt(ox, oz)) {   // over the top
      CL.on = false; S.p.x = CL.x + CL.ux * 0.7; S.p.z = CL.z + CL.uz * 0.7; S.p.y = groundAt(S.p.x, S.p.z); pvy = 0;
      endClimb(`You top out, ${Math.round(S.p.y - CL.baseY)} m up.`); return;
    }
    if (mv < 0 || groundAt(CL.x, CL.z) - groundAt(S.p.x, S.p.z) < 1.4) { S.p.x = CL.x - CL.ux * 0.6; S.p.z = CL.z - CL.uz * 0.6; S.p.y = groundAt(S.p.x, S.p.z); endClimb('Back on the ground.'); return; }
    CL.x = ox; CL.z = oz;   // no traversing onto a slope you'd have to walk
  }
  if (CL.rappel && CL.top && groundAt(CL.x, CL.z) > CL.top.p.y - 0.6) { CL.x = ox; CL.z = oz; }   // the rope runs out above you
  const moved = Math.hypot(CL.x - ox, CL.z - oz) * Math.sqrt(1 + CL.g * CL.g);
  CL.moving = moved > 1e-4; CL.phase = (CL.phase + moved * (CL.rappel ? 0.6 : 0.9)) % 1;
  if (!CL.rappel) {
    const steep = clamp(CL.g / 2.2, 0.55, 2.2), ledge = CL.g < 1.25;
    CL.stam = clamp(CL.stam + (ledge && !CL.moving ? dt * 0.12 : -dt * (0.018 + (CL.moving ? 0.05 : 0) * (I.sprint ? 1.8 : 1)) * steep * (S.warmth < 20 ? 1.4 : 1) * (CAR ? CAR.mods.stamina : 1)), 0, 1);
    if (CL.stam <= 0) { climbFall('Your forearms are pumped. You come off the rock!'); return; }
    if (CL.moving && mv > 0 && CL.g > 1.8) { // somewhere up every long route there's a hard move
      const up = groundAt(CL.x, CL.z) - CL.baseY; if (CL.crux == null) CL.crux = rand(7, 13);
      if (up > CL.crux) {
        CL.crux = up + rand(12, 20);
        MG.run('crux', { hard: clamp((CL.g - 1.5) / 1.5, 0, 2), title: `The crux, ${Math.round(up)} m up` }).then(r => { if (!CL.on) return; if (r.ok) { CL.stam = Math.min(1, CL.stam + 0.25); toast('Through the crux. The rest looks easier.'); } else climbFall(r.title === 'Pumped out' ? 'Pumped out on the crux!' : 'You barn-doored off the crux!'); });
        return;
      }
    }
    if (CL.moving && Math.random() < dt * 0.6) emit(CL.x, groundAt(CL.x, CL.z) - 0.4, CL.z, rand(-0.3, 0.3), -0.5, rand(-0.3, 0.3), 0x8a7a68);
  }
  if (CL.moving && Math.random() < dt * 2.2) noiseHit(0.03, 1800 + Math.random() * 800, 0.02, 'bandpass', 2);   // chalky scuffs
  placeClimber(dt);
  if (I.P.use && !CL.rappel) clipDraw();
}
function clipDraw() {
  if ((S.inv.draws ?? 10) <= 0) { toast('No quickdraws left. Top out or climb down to clean them.'); return; }
  const h = groundAt(CL.x, CL.z) + 0.3, last = CL.anchors.at(-1);
  if (last && last.p.distanceTo(new THREE.Vector3(CL.x, h, CL.z)) < 1.2) { toast('Climb higher before the next quickdraw.'); return; }
  const p = new THREE.Vector3(CL.x - CL.ux * 0.06, h, CL.z - CL.uz * 0.06);
  CL.anchors.push({ p, m: anchorMesh(p.x, p.y, p.z, S.p.face) }); S.inv.draws = (S.inv.draws ?? 10) - 1; clink();
  toast(`Clipped. ${S.inv.draws} quickdraw${S.inv.draws === 1 ? '' : 's'} left · ${Math.round(h - CL.baseY)} m up.`);
}
// off the rock: a ragdoll, caught by the rope through the last quickdraw if there is one
function climbFall(why) {
  const hips = new THREE.Vector3(); placeClimber(0); player.position.set(S.p.x, S.p.y, S.p.z); player.rotation.y = S.p.face; player.updateMatrixWorld(true);
  CL.on = false; CL.maxHit = 0;
  ragdoll(new THREE.Vector3(-CL.ux * 0.8, -0.5, -CL.uz * 0.8), new THREE.Vector3(rand(-1, 1), 0, rand(-1, 1)));
  const A = CL.anchors.at(-1) || CL.top;
  if (A && HUMAN.rag) {
    HUMAN.ragCenter(hips); CL.L = A.p.distanceTo(hips) + 0.7; CL.hang = true; ragHold = true;
    const ia = HUMAN.rag.idx.hips;
    ropeHook = R => { const q = R.P[ia].p, dx = q.x - A.p.x, dy = q.y - A.p.y, dz = q.z - A.p.z, d = Math.hypot(dx, dy, dz); if (d > CL.L) { const f = (d - CL.L) / d * 0.16; q.x -= dx * f; q.y -= dy * f; q.z -= dz * f; } };
    toast(why + ` The rope catches you on your quickdraw. ${keyName('interact')}: grab the rock · ${keyName('use')}: lower to the ground.`);
  } else { toast(why); CL.hang = false; ropeHook = null; CL.free = true; }
}
function grabRock() {
  const c = HUMAN.ragCenter(new THREE.Vector3());
  const [gx, gz] = gradAt(c.x, c.z), g = Math.hypot(gx, gz) || 1;
  const w = wallAt(c.x, c.z, gx / g, gz / g, c.y, 3);
  if (!w) { toast('The rock is out of reach. Lower down instead.'); return; }
  const [ax, az] = gradAt(w.x, w.z); if (Math.hypot(ax, az) < 1.2) { toast('Nothing to hold on to here. Lower down instead.'); return; }
  HUMAN.endRagdoll(); ropeHook = null; ragHold = false; CL.hang = false; CL.on = true; CL.x = w.x; CL.z = w.z; CL.stam = Math.max(CL.stam, 0.35); placeClimber(0);
  toast('Back on the rock.');
}
function startRappel(fromEdge) {
  if (fromEdge) {
    const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face);
    const top = new THREE.Vector3(S.p.x + fx * 0.3, S.p.y + 0.25, S.p.z + fz * 0.3);
    let w = null; for (let t = 0.3; t < 4; t += 0.08) { const X = S.p.x + fx * t, Z = S.p.z + fz * t; if (groundAt(X, Z) < S.p.y - 1.6) { w = { x: X, z: Z }; break; } }
    if (!w) { toast('No clean drop to rappel here.'); return; }
    CL.top = { p: top, m: anchorMesh(top.x, top.y, top.z, S.p.face + Math.PI) }; clink();
    CL.base = top.clone(); CL.baseY = groundAt(S.p.x + fx * 6, S.p.z + fz * 6);
    CL.on = true; CL.x = w.x; CL.z = w.z; CL.stam = 1;
  } else { const A = CL.anchors.at(-1); CL.top = { p: A.p.clone(), m: anchorMesh(A.p.x, A.p.y + 0.05, A.p.z, S.p.face) }; }
  CL.rappel = true; placeClimber(0); sfx.click();
  toast(`Rappelling. Hold ${I.mode === 'pad' ? 'the stick down' : I.mode === 'touch' ? 'the stick down' : 'S'} to feed rope and walk down the wall.`);
}
function bungee(drop) {
  if (CL.on || CL.hang) endClimb();
  const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face);
  const top = new THREE.Vector3(S.p.x + fx * 0.4, S.p.y + 0.4, S.p.z + fz * 0.4);
  CL.bungee = { p: top, t: 0, L: clamp(drop * 0.42, 8, 45), m: anchorMesh(top.x, top.y, top.z, S.p.face) };
  CL.top = { p: top, m: CL.bungee.m };
  S.p.x += fx * 0.6; S.p.z += fz * 0.6; player.position.set(S.p.x, S.p.y, S.p.z); player.updateMatrixWorld(true);
  ragdoll(new THREE.Vector3(fx * 2.6, 3.2, fz * 2.6), new THREE.Vector3(fz * 1.5, 0, -fx * 1.5));
  if (!HUMAN.rag) return;
  ragHold = true; const I1 = HUMAN.rag.idx.footL, I2 = HUMAN.rag.idx.footR, B = CL.bungee;
  ropeHook = R => { for (const i of [I1, I2]) { const q = R.P[i].p, dx = q.x - B.p.x, dy = q.y - B.p.y, dz = q.z - B.p.z, d = Math.hypot(dx, dy, dz); if (d > B.L) { const f = (d - B.L) / d * 0.022; q.x -= dx * f; q.y -= dy * f; q.z -= dz * f; } } };
  toast(`${Math.round(drop)} m to the bottom. Jump!`); sfx.thud(0.4);
}
// hanging, lowering and bungee: called while the ragdoll is held by a rope
function ropeTick(dt) {
  if (CL.lower) {
    CL.L += dt * 1.6;
    const c = HUMAN.ragCenter(new THREE.Vector3());
    if (c.y - groundAt(c.x, c.z) < 1.0) { ragHold = false; ropeHook = null; CL.hang = false; CL.lower = false; setTimeout(() => endClimb('Lowered to the ground.'), 900); }
  }
  if (CL.bungee) {
    CL.bungee.t += dt;
    if (CL.bungee.t > 9 && HUMAN.rag && HUMAN.rag.still > 0.2 || CL.bungee.t > 16) {
      CL.bungee.L += dt * 5;   // the crew lowers you
      const c = HUMAN.ragCenter(new THREE.Vector3());
      if (c.y - groundAt(c.x, c.z) < 1.0) { ragHold = false; ropeHook = null; const B = CL.bungee; CL.bungee = null; setTimeout(() => endClimb('What a ride. They unclip you at the bottom.'), 900); void B; }
    }
  }
}
// the rope: from the belay at the base through each quickdraw to your harness, sagging on its slack end
function drawRope() {
  let pts = null, mat = ROPE_MAT, r = 0.014;
  const harness = new THREE.Vector3();
  if (HUMAN && HUMAN.rag) HUMAN.ragCenter(harness); else if (HUMAN && HUMAN.B) HUMAN.B.hips.getWorldPosition(harness);
  if (CL.bungee) { pts = [CL.bungee.p]; mat = CORD_MAT; r = 0.03; if (HUMAN.rag) { const R = HUMAN.rag; harness.copy(R.P[R.idx.footL].p).add(R.P[R.idx.footR].p).multiplyScalar(0.5); } }
  else if (CL.rappel && CL.top) pts = [CL.top.p];
  else if ((CL.on || CL.hang) && (CL.base || CL.top)) pts = [...(CL.base ? [CL.base] : []), ...(CL.top && !CL.base ? [CL.top.p] : []), ...CL.anchors.map(a => a.p)];
  if (!pts || !HUMAN) { if (ropeMesh) { scene.remove(ropeMesh); ropeMesh.geometry.dispose(); ropeMesh = null; } return; }
  const all = [...pts.map(p => p.clone())], last = all.at(-1), d = last.distanceTo(harness);
  const taut = CL.hang || CL.bungee || CL.rappel, sag = taut ? 0.01 : 0.06;
  for (let i = 1; i <= 10; i++) { const t = i / 10, v = last.clone().lerp(harness, t); v.y -= Math.sin(Math.PI * t) * d * sag; all.push(v); }
  const path = new THREE.CurvePath(); for (let i = 1; i < all.length; i++) if (all[i].distanceToSquared(all[i - 1]) > 1e-6) path.add(new THREE.LineCurve3(all[i - 1], all[i]));
  if (!path.curves.length) return;
  const geo = new THREE.TubeGeometry(path, Math.min(160, path.curves.length * 2), r, 5, false);
  if (!ropeMesh) { ropeMesh = new THREE.Mesh(geo, mat); ropeMesh.castShadow = true; ropeMesh.frustumCulled = false; scene.add(ropeMesh); }
  else { ropeMesh.geometry.dispose(); ropeMesh.geometry = geo; ropeMesh.material = mat; }
}
function climbHUD() {
  const on = CL.on || CL.hang || !!CL.bungee; $('climbui').hidden = !on; if (!on) return;
  $('gripv').style.width = Math.round(CL.stam * 100) + '%'; $('gripv').classList.toggle('low', CL.stam < 0.25);
  const up = Math.max(0, Math.round((CL.on ? groundAt(CL.x, CL.z) : S.p.y) - CL.baseY));
  $('climbt').textContent = CL.bungee ? 'Bungee' : CL.hang ? `Hanging on the rope · ${up} m` : CL.rappel ? `Rappelling · ${up} m` : `Grip · ${up} m up · ${S.inv.draws ?? 10} quickdraws`;
}
// find a climbable face near a point (for tests and the map): a base you can stand at, facing a wall at least `min` m tall
function findCliff(cx, cz, rad = 300, min = 8) {
  for (let k = 0; k < 4000; k++) {
    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * rad, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    const [gx, gz] = gradAt(x, z), g = Math.hypot(gx, gz); if (g < 1.6) continue;
    const ux = gx / g, uz = gz / g; let bx = x, bz = z;
    for (let t = 0; t < 40; t++) { bx -= ux * 0.5; bz -= uz * 0.5; const [hx, hz] = gradAt(bx, bz); if (Math.hypot(hx, hz) < 0.6) break; }
    let tx = x, tz = z; for (let t = 0; t < 80; t++) { tx += ux * 0.4; tz += uz * 0.4; const [hx, hz] = gradAt(tx, tz); if (Math.hypot(hx, hz) < 0.8) break; }
    const hb = groundAt(bx, bz), ht = groundAt(tx, tz);
    if (ht - hb >= min && hb > WATER + 0.5) return { x: bx + ux * 0.3, z: bz + uz * 0.3, face: Math.atan2(ux, uz), height: ht - hb, top: { x: tx, z: tz } };
  }
  return null;
}

// ============================================================ ragdoll: hard falls, bailing out, collapsing
const ragOn = () => !!(HUMAN && HUMAN.rag);
const _rc = new THREE.Vector3();
let ragHold = false, ragWhy = '';
function ragdoll(vel, spin, why) {
  if (!HUMAN || !HUMAN.body || HUMAN.rag) return;
  player.updateMatrixWorld(true);
  HUMAN.startRagdoll(vel, spin || new THREE.Vector3(rand(-2, 2), rand(-1, 1), rand(-2, 2)));
  ragWhy = why || ''; if (fish.state !== 'idle') endFishing();
  shake = Math.max(shake, 0.25);
}
function ragTick(dt) {
  const c = HUMAN.ragCenter(_rc);
  S.p.x = c.x; S.p.z = c.z; S.p.y = groundAt(c.x, c.z);
  player.position.set(S.p.x, S.p.y, S.p.z); player.updateMatrixWorld(true);
  // the body also hits what stands on the ground: buildings, fences, trees, boulders and the rig (vertical cylinders)
  const near = [];
  for (const k of colliders) if (Math.abs(k.x - c.x) < k.r + 3 && Math.abs(k.z - c.z) < k.r + 3) near.push(k);
  const i0 = Math.floor(c.x), j0 = Math.floor(c.z);
  for (let j = j0 - 3; j <= j0 + 3; j++) for (let i = i0 - 3; i <= i0 + 3; i++) { const sc = sceneryAt(i, j); if (!sc) continue; const rr = TREE_R[sc.t] * sc.s; if (rr) near.push({ x: i + 0.5 + sc.ox, z: j + 0.5 + sc.oz, r: rr }); }
  if (rig && !S.inTruck) { const fx = Math.sin(S.veh.h), fz = Math.cos(S.veh.h); for (const t of [-0.3, 0, 0.3]) near.push({ x: S.veh.x + fx * t * rig.wb, z: S.veh.z + fz * t * rig.wb, r: 1.05, top: rig.root.position.y + 1.9 }); }
  HUMAN.rag.hook = R => {
    for (const q of R.P) for (const k of near) {
      if (k.top && q.p.y > k.top) continue;
      const dx = q.p.x - k.x, dz = q.p.z - k.z, d = Math.hypot(dx, dz), m = k.r + q.r;
      if (d < m && d > 1e-4) { const f = (m - d) / d; q.p.x += dx * f; q.p.z += dz * f; q.o.x = lerp(q.o.x, q.p.x, 0.3); q.o.z = lerp(q.o.z, q.p.z, 0.3); }
    }
    if (ropeHook) ropeHook(R);
  };
  HUMAN.ragStep(dt);
  const R = HUMAN.rag; if (R.hit > 2.2 && (R.thudT || 0) < R.t - 0.25) { R.thudT = R.t; sfx.thud(clamp(R.hit / 7, 0.3, 1.2)); }
  CL.maxHit = Math.max(CL.maxHit, R.hit); ropeTick(dt);
  if (HUMAN.ragSettled() && !ragHold && !collapsing) {
    const lie = HUMAN.ragCenter(_rc); S.p.x = lie.x; S.p.z = lie.z;
    HUMAN.endRagdoll(); pvy = 0; walkBob = 0;
    if (ragWhy) { toast(ragWhy); ragWhy = ''; }
    if (CL.free) { CL.free = false; const hit = CL.maxHit; endClimb(); if (SV) SV.fall(hit * 0.9); if (hit > 15 && !(CAR && CAR.mods.noBreak)) { collapse('You fell from the rock with no protection.'); return; } toast(hit > 9 ? 'A long fall onto the rocks. Clip quickdraws as you climb.' : 'You come off and land in a heap.'); S.warmth = Math.max(0, S.warmth - hit); }
  }
}
// a landing: soak it up in the legs and spine, or go down hard
function landed(v, vx, vz) {
  if (SV) SV.fall(-v * 0.75);
  if (v < -14) { S.warmth = Math.max(0, S.warmth - 4); ragdoll(new THREE.Vector3(vx * 0.8, v * 0.45, vz * 0.8), null, 'That was a hard fall. You pick yourself up slowly.'); }
  else if (v < -5 && HUMAN) HUMAN.land(Math.min(4.5, -v * 0.32));
}
let cashSeen = null, exert = 0, opticK = 0, GEARO = gearOutfit({}, null);
function updatePlayer(dt) {
  const p = S.p; GEARO = gearOutfit(S.look, S.gear);
  if (S.onTower) { player.visible = false; return; }
  player.visible = true;
  if (ragOn()) { ragTick(dt); return; }
  if (HOR && HOR.tick(dt)) { swimming = false; return; }
  if (RIV && RIV.tick(dt)) { swimming = false; return; }
  if (CL.on) { climbTick(dt); player.position.set(S.p.x, S.p.y, S.p.z); player.rotation.y = S.p.face; animCharacter(dt, { exert, moving: false, tool: 0, climb: { phase: CL.phase, moving: CL.moving, rappel: CL.rappel, look: I.my < -0.2 ? 'down' : 'up' } }); rifleM.visible = rodM.visible = shovelM.visible = false; return; }
  const fy = S.camYaw, fwdX = -Math.sin(fy), fwdZ = -Math.cos(fy), rX = Math.cos(fy), rZ = -Math.sin(fy);
  let mx = I.mx, my = I.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const here = surfaceAt(p.x, p.z), wl = waterAt(p.x, p.z), depth = wl - here.g;
  const iced = iceAt(p.x, p.z);
  swimming = !iced && depth > 1.15;
  const aiming = !!aimState() && !swimming;
  const bodyFx = SV ? SV.fx : { speed: 1, sprint: true };
  const runOk = I.sprint && bodyFx.sprint;
  let sp = (runOk ? 5.6 : 2.3) * bodyFx.speed * (S.warmth < 15 || S.hunger < 10 ? 0.7 : 1) * (aiming ? 0.35 : 1);
  if (swimming) sp = I.sprint ? 2.3 : 1.6; // swimming: slow, and the cold water saps warmth fast
  else if (depth > 0.1 && !iced) sp *= clamp(1 - depth * 0.6, 0.38, 1); // wading: knee- and waist-deep water drags at you
  sp *= 1 - Math.min(0.6, Math.max(0, here.snow - 0.15) * 0.7); // post-holing through powder
  if (here.mud > 0.3) sp *= 1 - here.mud * 0.45; // boots sucking in the mud
  if (!swimming) { // what's on your feet (and your back): each ground favours different gear
    const Go = GEARO, k = here.snow > 0.15 ? Go.snow : here.mud > 0.3 ? Go.mud : here.g > 85 || biome(p.x, p.z) > 0.27 && here.g >= 16 ? Go.rock : 1;
    sp *= k * Go.dry;
  }
  if (HOR) sp *= HOR.footK(); // packing meat quarters out on your back
  if (fish.state !== 'idle' || digT > 0) sp = 0;
  if (!swimming && (mx || my)) { const up = slopeTo(p.x, p.z, p.x + (fwdX * my + rX * mx) * 0.5, p.z + (fwdZ * my + rZ * mx) * 0.5); if (up > 0.25) sp *= 1 - Math.min(0.45, (up - 0.25) * 0.5); } // uphill is slower going
  // momentum: the body takes a few steps to get up to speed and a step or two to stop, and can't reverse on the spot
  const tvx = (fwdX * my + rX * mx) * sp, tvz = (fwdZ * my + rZ * mx) * sp;
  if (p.vx === undefined || !isFinite(p.vx)) { p.vx = 0; p.vz = 0; }
  const speeding = tvx * tvx + tvz * tvz > p.vx * p.vx + p.vz * p.vz, kA = swimming ? 2.2 : here.snow > 0.3 || here.mud > 0.3 ? 3 : speeding ? 3.6 : 5.2;
  p.vx = lerp(p.vx, tvx, 1 - Math.exp(-dt * kA)); p.vz = lerp(p.vz, tvz, 1 - Math.exp(-dt * kA));
  if (Math.abs(p.vx) + Math.abs(p.vz) < 0.03 && !tvx && !tvz) { p.vx = 0; p.vz = 0; }
  const vx = p.vx, vz = p.vz;
  const tryMove = (nx, nz) => {
    if (slopeTo(p.x, p.z, nx, nz) > 1.6 && slopeTo(nx, nz, nx + (nx - p.x) * 4, nz + (nz - p.z) * 4) > 1.0) return false; // a cliff, not a hillside
    return !blockedByScenery(nx, nz, 0.35) && !hitsRig(nx, nz, 0.35);
  };
  if (vx || vz) {
    if (tryMove(p.x + vx * dt, p.z + vz * dt)) { p.x += vx * dt; p.z += vz * dt; }
    else if (tryMove(p.x + vx * dt, p.z)) { p.x += vx * dt; p.vz *= 0.5; }
    else if (tryMove(p.x, p.z + vz * dt)) { p.z += vz * dt; p.vx *= 0.5; }
    else { p.vx *= 0.3; p.vz *= 0.3; }
    // turn toward where you're heading (toward the stick when nearly stopped), quick at a walk, a wider arc at a sprint
    const vv = Math.hypot(vx, vz), hx = vv > 0.4 || !(tvx || tvz) ? vx : tvx, hz = vv > 0.4 || !(tvx || tvz) ? vz : tvz;
    if (!aiming && fish.state === 'idle' && (hx || hz)) {
      const err = angDiff(p.face, Math.atan2(hx, hz)), kT = lerp(60, 22, clamp((vv - 2) / 4, 0, 1)), cT = 2 * 0.9 * Math.sqrt(kT); // stiffer at a walk, wider arcs at a run
      p.faceV = (p.faceV || 0) + (err * kT - (p.faceV || 0) * cT) * Math.min(dt, 0.05);
      p.faceV = clamp(p.faceV, -9, 9); p.face += p.faceV * dt;
    } else p.faceV = 0;
    const vNow = Math.hypot(vx, vz); walkBob += dt * vNow * 2.2;
    stepAcc += vNow * dt;
    if (stepAcc > 0.55) {
      stepAcc = 0;
      sfx.step(depth > 0.05 ? 'water' : here.snow > 0.08 ? 'snow' : here.mud > 0.3 ? 'mud' : here.g > 85 ? 'rock' : biome(p.x, p.z) > 0.27 ? (here.g < 16 ? 'sand' : 'rock') : roadAt(Math.floor(p.x), Math.floor(p.z)) < 2 ? 'dirt' : 'grass', I.sprint);
      if (depth > 0.05 && iced) { }
      else if (depth > 0.05) { ripple(p.x, p.z, swimming ? 1.6 : 0.9 + depth, swimming ? 1.6 : 1.1); if (!swimming) splash(p.x, wl, p.z, I.sprint ? 4 : 2, 0.5 + depth * 0.3); }
      else if (here.snow > 0.08) { deform(p.x, p.z, Math.max(here.c, 0.5 + here.snow * 0.2), null); if (I.sprint || here.snow > 0.4) snowPuff(p.x, here.g + here.snow, p.z, I.sprint ? 4 : 2); }
      else if (here.g < 85 || biome(p.x, p.z) <= 0.27) { stepSide = -stepSide; TRACK.foot(p.x, p.z, p.face, stepSide, biome(p.x, p.z) > 0.27 ? 1 : 0.7); }
      if (here.mud > 0.3 && !(here.snow > 0.08)) { deform(p.x, p.z, null, Math.max(here.r, 0.03 + here.mud * 0.02)); if (here.mud > 0.55) emit(p.x, here.g + 0.1, p.z, rand(-0.5, 0.5), rand(0.8, 1.6), rand(-0.5, 0.5), 0x4a3424); }
    }
  } else walkBob = 0;
  if (aiming || fpView || (!iso() && (fish.state !== 'idle' || (I.use && (S.tool === 1 || S.tool === 4))))) p.face = Math.atan2(fwdX, fwdZ);
  if (swimming && !wasSwimming) { sfx.splash(); splash(p.x, wl, p.z, 10, 1.2); ripple(p.x, p.z, 2.5, 1.8); toast('Swimming. Cold water drains your warmth fast, so get out and dry off by a fire.'); }
  wasSwimming = swimming;
  if (depth > 0.6 && !iced) S.soaked = Math.min(1, (S.soaked || 0) + dt * 0.5 * (swimming ? 1 : 1 - GEARO.wade * (depth < 1.1 ? 1 : 0.5)));
  let g = swimming ? wl - 0.62 + Math.sin(WORLD_U.uTime.value * 2.4) * 0.04 : here.g + here.snow * 0.55; // sink partway into powder
  if (iced && depth > 0) g = Math.max(g, wl + 0.02); // walking on the frozen lake
  if (HOME.cabin && HOME_META) { const C = HOME_META.cabin, lx = p.x - HOME.at.x, lz = p.z - HOME.at.z; if (Math.abs(lx) < C.w / 2 + 0.1 && lz > -C.d / 2 - 0.1 && lz < C.d / 2 + 2.3) g = Math.max(g, HOME.cabin.position.y + 0.33); } // the plank floor and porch deck
  if (p.y < g) { p.y = lerp(p.y, g, Math.min(1, dt * 14)); if (g - p.y < 0.02) p.y = g; pvy = 0; }
  else if (p.y > g) { pvy -= 22 * dt; p.y += pvy * dt; if (p.y < g) { p.y = g; landed(pvy, vx, vz); pvy = 0; } }
  exert = clamp(exert + (I.sprint && (vx || vz) ? dt * 0.12 : -dt * 0.05) + (swimming ? dt * 0.05 : 0), 0, 1);
  // shovel: hold Use to dig out snow and mud (around a wheel if you're beside your rig)
  if (S.tool === 4 && I.use) {
    digT += dt; walkBob += dt * 12;
    if (Math.random() < dt * 8) { const tx = p.x + fwdX * 1.2, tz = p.z + fwdZ * 1.2, s = surfaceAt(tx, tz); emit(tx, s.g + s.snow + 0.2, tz, rand(-1, 1), rand(2, 4), rand(-1, 1), s.snow > 0.05 ? 0xf4f8fb : 0x5a4232); }
    if (digT > 1.3) { digT = 0; digOut(); }
  } else digT = 0;
  player.position.set(p.x, p.y, p.z);
  player.rotation.y = p.face;
  rifleM.visible = S.tool === 1; rodM.visible = S.tool === 2; shovelM.visible = S.tool === 4;
  if (swimming) rifleM.visible = rodM.visible = shovelM.visible = false;
  animCharacter(dt, { exert, walk: walkBob, moving: Math.hypot(vx, vz) > 0.12, sprint: I.sprint, aiming: aiming && S.tool === 1, tool: swimming ? 0 : S.tool, dig: digT, fishing: fish.state !== 'idle', swim: swimming, wade: depth });
}
function digOut() {
  const p = S.p, [fwdX, fwdZ] = aimDir();
  let tx = p.x + fwdX * 1.3, tz = p.z + fwdZ * 1.3, label = 'Dug out a patch of ground.';
  if (rig && !S.inTruck) { // beside the rig? dig out the nearest wheel and under the axles
    const V = S.veh, fx = Math.sin(V.h), fz = Math.cos(V.h), sx = Math.cos(V.h), sz = -Math.sin(V.h);
    let bd = 3.6;
    rig.meta.wheels.forEach((w, i) => {
      const wx = V.x + sx * w[0] * rig.trackMul + fx * w[2], wz = V.z + sz * w[0] * rig.trackMul + fz * w[2], d = Math.hypot(wx - p.x, wz - p.z);
      if (d < bd) { bd = d; tx = wx; tz = wz; label = `Dug out the ${['front-right', 'front-left', 'rear-right', 'rear-left'][i]} wheel.`; }
    });
    if (bd < 3.6) for (let t = -rig.half; t <= rig.half; t += 0.5) deform(V.x + fx * t, V.z + fz * t, 1, 0);
  }
  for (let a = -1.5; a <= 1.5; a += 0.5) for (let b = -1.5; b <= 1.5; b += 0.5) {
    if (a * a + b * b > 2.4) continue;
    const s = surfaceAt(tx + a, tz + b);
    deform(tx + a, tz + b, 1, Math.max(0, s.r - 0.4));
  }
  VR.stuckT = 0; sfx.dig(); toast(label);
}

// ============================================================ fishing
// what bites depends on where you are: cold trout water up high, warm-water fish in the canyon reservoirs, nothing in the brine
const FISH = [
  { id: 'cutthroat', name: 'Bonneville cutthroat', w: 35, kg: [0.3, 2.4], pull: 0.85, style: 'jumper', r: ['wasatch', 'home', 'basin'] },
  { id: 'trout', name: 'Rainbow trout', w: 30, kg: [0.3, 2.6], pull: 0.8, style: 'jumper', r: ['basin', 'home', 'wasatch', 'redcanyon'] },
  { id: 'brook', name: 'Brook trout', w: 26, kg: [0.2, 1.4], pull: 0.75, style: 'shaker', r: ['wasatch', 'home'] },
  { id: 'grayling', name: 'Arctic grayling', w: 10, kg: [0.2, 1.1], pull: 0.7, style: 'shaker', r: ['wasatch'] },
  { id: 'bass', name: 'Smallmouth bass', w: 22, kg: [0.4, 3.0], pull: 1.0, style: 'jumper', r: ['basin', 'redcanyon', 'silver'] },
  { id: 'walleye', name: 'Walleye', w: 16, kg: [0.6, 5], pull: 0.9, style: 'bulldog', r: ['basin'] },
  { id: 'pike', name: 'Lake trout', w: 12, kg: [1.5, 11], pull: 1.4, style: 'diver', r: ['basin', 'wasatch'] },
  { id: 'golden', name: 'Tiger trout', w: 6, kg: [0.4, 3.5], pull: 1.1, style: 'runner', r: ['basin', 'home'] },
  { id: 'striper', name: 'Striped bass', w: 18, kg: [1, 9], pull: 1.3, style: 'runner', r: ['redcanyon'] },
  { id: 'catfish', name: 'Channel catfish', w: 20, kg: [0.8, 8], pull: 1.1, style: 'bulldog', r: ['redcanyon', 'silver'] },
  { id: 'carp', name: 'Common carp', w: 14, kg: [1, 10], pull: 1.0, style: 'bulldog', r: ['silver', 'basin'] },
];
const fish = { state: 'idle', t: 0, x: 0, z: 0, tension: 0, prog: 0, sp: null, kg: 0, phase: 0 };
// Which way an action points: the camera's facing, or in the overhead view (unless aiming) the way you face.
function aimDir() { if (iso() && !I.aim) return [Math.sin(S.p.face), Math.cos(S.p.face)]; return [-Math.sin(S.camYaw), -Math.cos(S.camYaw)]; }
function startCast() {
  const [fwdX, fwdZ] = aimDir();
  let best = null;
  for (let d = 14; d >= 5; d -= 1) { const x = S.p.x + fwdX * d, z = S.p.z + fwdZ * d; if (WATER - groundAt(x, z) >= 1) { best = { x, z }; break; } }
  if (!best) { toast('Face open water to cast: it needs to be at least a block deep.'); return; }
  const rid = regionAt(S.p.x, S.p.z).id;
  if (rid === 'salt') { toast('Brine: too salty for fish. Only brine shrimp live in this water.'); return; }
  if (rid === 'wasatch' || rid === 'home') { // cold mountain water: fly fishing
    S.p.face = Math.atan2(fwdX, fwdZ); sfx.click();
    MG.run('flycast', { where: rid === 'home' ? 'Fly fishing the hollow' : 'Fly fishing the high country' }).then(r => { if (r.ok) fishFight(); });
    return;
  }
  fish.state = 'cast'; fish.t = 0.5; fish.x = best.x; fish.z = best.z; S.p.face = Math.atan2(fwdX, fwdZ);
  sfx.click(); bobber.visible = true; line.visible = true;
}
function endFishing(msg) { fish.state = 'idle'; bobber.visible = false; line.visible = false; $('fishui').hidden = true; if (msg) toast(msg); }
function pickFish() {
  const atDock = DOCK && Math.hypot(S.p.x - DOCK.x, S.p.z - DOCK.z) < 9, deep = WATER - groundAt(fish.x, fish.z);
  const rid = regionAt(S.p.x, S.p.z).id, here = FISH.filter(f => f.r.includes(rid));
  const pool = (here.length ? here : FISH).map(f => ({ f, w: f.w * (f.id === 'golden' ? (atDock ? 3 : 0.3) : 1) * (f.id === 'pike' ? (deep > 2 ? 1.5 : 0.6) : 1) }));
  let r = Math.random() * pool.reduce((s, p) => s + p.w, 0);
  for (const p of pool) { r -= p.w; if (r <= 0) return p.f; }
  return FISH[0];
}
// fish on: a fight played out in the fight minigame, each species fighting its own way
function fishFight() {
  const sp = pickFish(), kg = Math.round(rand(...sp.kg) * (CAR ? CAR.mods.fishKg : 1) * (TOWN ? TOWN.fishK(S.p.x, S.p.z) : 1) * 100) / 100;
  fish.state = 'busy'; $('fishui').hidden = true;
  MG.run('fight', { sp, kg }).then(r => {
    endFishing();
    if (!r.ok) { toast(r.title ? `${r.title} ${r.line || ''}` : 'It got away.'); return; }
    landFish(sp, kg);
  });
}
function updateFishing(dt) {
  if (fish.state === 'idle' || fish.state === 'busy') return;
  const tip = new THREE.Vector3(); rodM.updateWorldMatrix(true, false);
  tip.set(0, 0.05, M.rod.boundingBox.max.z).applyMatrix4(rodM.matrixWorld);
  const by = WATER - 0.1, msg = $('fishmsg');
  $('fishui').hidden = false; $('fishbars').hidden = fish.state !== 'fight';
  if (I.P.interact || (I.aim && fish.state !== 'fight')) { endFishing('Reeled in.'); return; }
  if (fish.state === 'cast') {
    fish.t -= dt; const k = 1 - fish.t / 0.5;
    bobber.position.set(lerp(tip.x, fish.x, k), lerp(tip.y, by, k) + Math.sin(k * Math.PI) * 3, lerp(tip.z, fish.z, k));
    msg.textContent = 'Casting…';
    if (fish.t <= 0) { fish.state = 'wait'; fish.t = rand(3, 9) * (wx.k > 0.5 && !wx.snowy ? 0.6 : 1) * (CAR ? CAR.mods.bite : 1) * (iceAt(fish.x, fish.z) ? 1.3 : 1); sfx.splash(); if (iceAt(fish.x, fish.z) && !S.iceHint) { S.iceHint = 1; toast('Ice fishing: you auger a hole and drop a jig through the ice.'); } }
  } else if (fish.state === 'wait') {
    fish.t -= dt; msg.textContent = 'Waiting for a bite…';
    bobber.position.set(fish.x, by + Math.sin(performance.now() / 400) * 0.03, fish.z);
    if (I.P.use) { endFishing(); startCast(); return; }
    if (fish.t <= 0) { fish.state = 'bite'; fish.t = 1.1; sfx.plop(); }
  } else if (fish.state === 'bite') {
    fish.t -= dt; msg.textContent = `Bite! Press ${keyName('use')}!`;
    bobber.position.set(fish.x, by - 0.18 + Math.sin(performance.now() / 50) * 0.05, fish.z);
    if (I.P.use) { fish.state = 'fight'; sfx.splash(); fishFight(); return; }
    else if (fish.t <= 0) { fish.state = 'wait'; fish.t = rand(3, 8); toast('It stole the bait. Wait for the next bite.'); }
  } else if (fish.state === 'fight') {
    fish.phase += dt;
    const strength = fish.sp.pull * (0.6 + fish.kg / 8) * (0.55 + 0.45 * Math.max(0, Math.sin(fish.phase * 1.7) + Math.sin(fish.phase * 3.1) * 0.5));
    if (I.use) { fish.prog += dt * 0.22 / (0.6 + fish.kg / 10); fish.tension += dt * strength * 0.55 * (CAR ? CAR.mods.tension : 1); if (Math.random() < dt * 8) sfx.click(); }
    else { fish.tension -= dt * 0.5; fish.prog -= dt * 0.035 * strength; }
    fish.tension = clamp(fish.tension, 0, 1.01); fish.prog = clamp(fish.prog, 0, 1);
    msg.textContent = I.use ? 'Reeling…' : `Hold ${keyName('use')} to reel. Ease off before the line snaps.`;
    $('tension').firstElementChild.style.width = (fish.tension * 100) + '%';
    $('reel').firstElementChild.style.width = (fish.prog * 100) + '%';
    const k = fish.prog;
    bobber.position.set(lerp(fish.x, S.p.x, k * 0.85) + Math.sin(fish.phase * 7) * 0.25, by - 0.1, lerp(fish.z, S.p.z, k * 0.85) + Math.cos(fish.phase * 5) * 0.25);
    if (fish.tension >= 1) { endFishing('Snap! The line broke and the fish got away.'); sfx.click(); return; }
    if (fish.prog >= 1) {
      const sp = fish.sp, kg = Math.round(fish.kg * 100) / 100;
      endFishing(); landFish(sp, kg);
      return;
    }
  }
  line.geometry.setFromPoints([tip, bobber.position]);
}

// ============================================================ shooting
let reloadT = 0, shake = 0, kick = 0, muzzleT = 0;
const ray = new THREE.Ray();
// where the bullet actually is when it has flown t metres along the aim line: it drops (zeroed at 150 m) and drifts downwind
const BO = new THREE.Vector3();
let cycleT = 0;
function ballistic(origin, dir, t, on) {
  BO.set(0, 0, 0); if (!on || t < 1) return BO;
  const G = gun(), MV = G.mv * (1 - Math.min(0.5, t / (G.mv * 1.6))), ZERO = G.zero; // slower bullets shed speed and drop more
  const tof = t / MV, drop = 4.9 * tof * tof - 4.9 * (ZERO / G.mv) ** 2 * (t / ZERO);
  const W = S.wind || { dir: 0, spd: 0 }, wxv = Math.sin(W.dir) * W.spd, wzv = Math.cos(W.dir) * W.spd;
  const along = wxv * dir.x + wzv * dir.z, cx = wxv - along * dir.x, cz = wzv - along * dir.z;
  return BO.set(cx * tof * 0.15, -drop, cz * tof * 0.15);
}
function shoot() {
  if (HAZ) HAZ.shot(S.p.x, S.p.z);
  const G = gun();
  if (cycleT > 0) return;
  if (reloadT > 0) { if (G.single && magN() > 0) reloadT = 0; else return; } // a tube gun can stop loading and fire
  if (magN() <= 0) { startReload(); return; }
  setMag(magN() - 1); S.log.shots++; cycleT = G.cycle; sfx.shot(G); if (CO && CO.active) { const d0 = new THREE.Vector3(); camera.getWorldDirection(d0); if (iso() && !I.aim) d0.set(Math.sin(S.p.face), 0, Math.cos(S.p.face)); CO.send('shot', { x: +S.p.x.toFixed(1), y: +(S.p.y + 1.45).toFixed(1), z: +S.p.z.toFixed(1), dx: +d0.x.toFixed(3), dy: +d0.y.toFixed(3), dz: +d0.z.toFixed(3), g: G.id || '' }); } kick = 0.03 + 0.035 * G.kick; shake = 0.06 + 0.09 * G.kick; muzzleT = G.smoke ? 0.12 : 0.06;
  if (G.smoke) for (let k = 0; k < 14; k++) { const d = new THREE.Vector3(Math.sin(S.p.face), 0, Math.cos(S.p.face)); emit(S.p.x + d.x * (1.2 + k * 0.1), S.p.y + 1.4, S.p.z + d.z * (1.2 + k * 0.1), d.x * rand(1, 3) + rand(-0.4, 0.4), rand(0.2, 0.9), d.z * rand(1, 3) + rand(-0.4, 0.4), 0xd8d4cc); }
  const ki = G.kick; if (HUMAN) { HUMAN.impulse('chest', -3.2 * ki, rand(-0.6, 0.6), 0); HUMAN.impulse('spine', -1.5 * ki, 0, 0); HUMAN.impulse('neck', 1.6 * ki, 0, 0); HUMAN.impulse('uarmR', -4 * ki, 0, 0); HUMAN.impulse('clavR', 0, 1.8 * ki, 0); }
  const dir = new THREE.Vector3(); let origin; const scoped = !(iso() && !I.aim);
  if (iso() && !I.aim) {
    origin = new THREE.Vector3(S.p.x, S.p.y + 1.45, S.p.z);
    dir.set(Math.sin(S.p.face), 0, Math.cos(S.p.face));
    let best = null, bd = 1e9; // snap to the animal closest to where you're pointing
    for (const a of animals) { if (a.state === 'dead') continue; const dx = a.x - S.p.x, dz = a.z - S.p.z, d = Math.hypot(dx, dz); if (d > 160 || d < 1) continue; const ang = Math.abs(angDiff(S.p.face, Math.atan2(dx, dz))); if (ang < 0.22 && ang * 40 + d * 0.05 < bd) { bd = ang * 40 + d * 0.05; best = a; } }
    let fb = null; if (FA) for (const a of FA.list) { if (a.state === 'dead' || a.state === 'hidden' || a.state === 'dive') continue; const dx = a.x - S.p.x, dz = a.z - S.p.z, d = Math.hypot(dx, dz); if (d > 160 || d < 1) continue; const ang = Math.abs(angDiff(S.p.face, Math.atan2(dx, dz))); if (ang < 0.22 && ang * 40 + d * 0.05 < bd) { bd = ang * 40 + d * 0.05; fb = a; } }
    if (fb) dir.set(fb.x - origin.x, fb.mesh.position.y + fb.md.hitY - origin.y, fb.z - origin.z).normalize();
    else if (best) dir.set(best.x - origin.x, best.mesh.position.y + 1.1 * ANIM_S[best.kind] - origin.y, best.z - origin.z).normalize();
    dir.x += rand(-0.015, 0.015); dir.z += rand(-0.015, 0.015); dir.normalize();
  } else {
    camera.getWorldDirection(dir); origin = camera.position.clone();
    if (I.aim && (S.optics.scope === 'iron' || !G.scope)) { const w = G.pistol ? 0.012 : 0.004; dir.x += rand(-w, w); dir.y += rand(-w, w); dir.normalize(); }
    if (!I.aim) { dir.x += rand(-0.05, 0.05); dir.y += rand(-0.05, 0.05); dir.z += rand(-0.05, 0.05); dir.normalize(); }
  }
  const shots = G.pellets || 1, dir0 = dir.clone();
  for (let k = 0; k < shots; k++) {
    if (G.pellets) { dir.copy(dir0); dir.x += rand(-1, 1) * G.spread; dir.y += rand(-1, 1) * G.spread * 0.7; dir.z += rand(-1, 1) * G.spread; dir.normalize(); }
    shotRay(G, origin, dir, scoped, k === 0);
  }
  if (!G.quiet) scareAll(S.p.x, S.p.z, G.pistol ? 110 : 160); else scareAll(S.p.x, S.p.z, 35);
  if (magN() === 0 && ammoN() > 0) setTimeout(startReload, 400);
}
function shotRay(G, origin, dir, scoped, first) {
  ray.set(origin, dir);
  let block = G.range || 320;
  for (let t = 1; t < block; t += 0.5) {
    const x = ray.origin.x + dir.x * t, y = ray.origin.y + dir.y * t, z = ray.origin.z + dir.z * t;
    if (y < groundAt(x, z)) { block = t; break; }
    const i = Math.floor(x), j = Math.floor(z);
    if (t > 2) { const sc = sceneryAt(i, j); if (sc && TREE_R[sc.t] && y < groundAt(x, z) + TREE_H[sc.t] * sc.s && Math.hypot(x - i - 0.5 - sc.ox, z - j - 0.5 - sc.oz) < TREE_R[sc.t] * sc.s + 0.2) { block = t; break; } }
  }
  let best = null, bestT = block;
  const c = new THREE.Vector3(), sph = new THREE.Sphere();
  for (const a of animals) {
    if (a.state === 'dead') continue;
    const s = ANIM_S[a.kind], hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
    for (const [off, up, r] of [[0, 1.05, 0.55], [0.85, 1.7, 0.3], [-0.5, 1.0, 0.45], [0.35, 0.4, 0.22], [-0.5, 0.4, 0.22]]) {
      c.set(a.x + hx * off * s, a.mesh.position.y + up * s, a.z + hz * off * s);
      const bo = ballistic(origin, dir, c.distanceTo(origin), scoped); c.sub(bo); sph.set(c, r * s);
      const p = ray.intersectSphere(sph, new THREE.Vector3());
      if (p) { const t = p.distanceTo(ray.origin); if (t < bestT) { bestT = t; best = { a, p: p.add(bo) }; } }
    }
  }
  const tg = XT ? XT.rayTarget(origin, dir, bestT, t => ballistic(origin, dir, t, scoped)) : null; // range steel
  if (tg) { XT.hitTarget(tg, G.mv); if (first) HUNTFX.hitMarker(tg.p, 'small'); return; }
  const fh = FA ? FA.rayHit(origin, dir, bestT, scoped ? t => ballistic(origin, dir, t, true) : null) : null;
  if (fh) { hitFauna(fh.a, fh.t, G); if (first) HUNTFX.hitMarker(origin.clone().addScaledVector(dir, fh.t), 'small'); }
  else if (best) hitAnimal(best.a, best.p, bestT, G, origin);
  else if (first && block < (G.range || 320) - 1) { // a miss: the bullet kicks up dirt (or snow) where it lands, so you can correct
    const x = origin.x + dir.x * block, z = origin.z + dir.z * block, sf = surfaceAt(x, z), y = sf.g + sf.snow * 0.9;
    const hex = sf.snow > 0.08 ? 0xf2f5fa : saltK(x, z) > 0.4 ? 0xe8e2d4 : 0xb89a72;
    setTimeout(() => { for (let k = 0; k < 7; k++) dustPuff(x + rand(-0.3, 0.3), y + 0.1, z + rand(-0.3, 0.3), rand(-0.6, 0.6), rand(-0.6, 0.6), hex, rand(0.5, 0.9)); }, Math.min(600, block / (G.mv || 800) * 1000));
  }
}
function hitAnimal(a, hp, bestT, G = gun(), origin = null) {
    if (a.state === 'dead') return;
    const pre = { p: a.mesh.position.clone(), r: a.mesh.rotation.clone() }, loc = hitLocal(a, hp);
    let part = classifyHit(a, hp);
    const need = a.kind === 'elk' ? 0.8 : 0.55, eff = G.power * (G.pellets ? 1 : clamp(1.15 - bestT / (G.mv * 0.9), 0.55, 1)); // bullets lose punch with range
    if (eff < need && !a.wound) part = eff < need * 0.4 ? 'leg' : 'gut'; // not enough gun: it runs off wounded
    const W = WOUNDS[part];
    const name = { elk: a.buck ? 'Bull elk' : 'Cow elk', deer: a.buck ? 'Mule deer buck' : 'Mule deer doe', bighorn: a.buck ? 'Bighorn ram' : 'Bighorn ewe' }[a.kind];
    S.log.hits++;
    for (let k = 0; k < 4; k++) addSign(hp.x + rand(-0.6, 0.6), hp.z + rand(-0.6, 0.6), 'blood', 1.3);
    if (a.mirror) { coopHit(a, hp, bestT, G); return; }
    CAR && CAR.xp('marks', 8 + Math.min(40, bestT / 6));
    const svg = HUNTFX.shotSVG(loc.f, loc.u, part), wasWounded = !!a.wound;
    const card = showCard;
    showCard = (t, l, i) => card(t, l, i, svg); // this shot's card carries the placement diagram
    try { hitResult(); } finally { showCard = card; }
    const killed = a.state === 'dead';
    HUNTFX.hitMarker(hp, killed ? 'kill' : 'wound');
    { const hx = hp.x, hz = hp.z; setTimeout(() => atPos(hx, hz, () => sfx.thud(0.7), 0.25), (bestT / (G.mv || 800) + bestT / 343) * 1000); } // the 'whop' of a hit comes back across the distance
    const want = settings.replay === 'all' || (settings.replay === 'kills' && killed);
    if (want && origin && bestT > 35 && !(CO && CO.active) && !S.inTruck) {
      const post = { p: a.mesh.position.clone(), r: a.mesh.rotation.clone() };
      HUNTFX.startReplay({ from: origin.clone(), to: hp.clone(), mesh: a.mesh, pre, post, onImpact: () => { sfx.thud(0.8); } });
    }
    return;
    function hitResult() {
    if (a.wound) { killAnimal(a); herdKilled(a); a.wound.found = false; showCard('Follow-up shot', `${name} down · ${Math.round(bestT)} m`, a.buck ? 'antler' : 'hide'); sfx.jingle([392, 523, 659]); }
    else if (!W.die) {
      killAnimal(a); herdKilled(a); if (W.clean) { S.log.clean = (S.log.clean || 0) + 1; CAR && CAR.xp('marks', 15); }
      showCard(W.title, `${name} · ${Math.round(bestT)} m · ${W.note}`, a.buck ? 'antler' : 'hide');
      sfx.jingle([392, 523, 659]);
    } else {
      a.wound = { type: part, t: rand(...W.die), bleed: W.bleed, dist: 0 };
      S.log.wounded = (S.log.wounded || 0) + 1;
      flee(a, S.p.x, S.p.z); a.t = rand(10, 16);
      showCard(W.title, `${name} · ${Math.round(bestT)} m · ${W.note}`, 'hide');
      sfx.jingle([392, 330]);
    }
    }
  }
// where on the animal the bullet landed, in body units (f: along the body, + is the head end; u: height)
function hitLocal(a, p) {
  const s = ANIM_S[a.kind], hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
  return { f: ((p.x - a.x) * hx + (p.z - a.z) * hz) / s, u: (p.y - a.mesh.position.y) / s };
}
function startReload() {
  const G = gun();
  if (reloadT > 0 || magN() >= G.mag) return;
  if (ammoN() <= 0) { toast(`No ${AMMO[G.cal][2]} left. Buy a box at a trading counter.`); return; }
  reloadT = G.reload * (CAR ? CAR.mods.reload : 1); sfx.reload();
}

// ============================================================ interactions
function interactions() {
  const p = S.p, out = [], d = (x, z) => Math.hypot(p.x - x, p.z - z);
  if (S.onTower) return [{ label: 'Climb down', fn: climbDown }];
  if (CL.hang && ragOn()) return [{ label: 'Grab the rock', fn: grabRock }];
  if (CL.bungee) return [];
  if (CL.on) {
    if (CL.rappel) return [{ label: 'Let go of the rope', fn: () => climbFall('You let the rope run.') }];
    const A = CL.anchors.at(-1), hy = groundAt(CL.x, CL.z);
    if (A && A.p.y > hy - 0.6 && A.p.y < hy + 3) out.push({ label: 'Rappel down from your quickdraw', fn: () => startRappel(false) });
    out.push({ label: A ? 'Let go (fall on the rope)' : 'Let go', fn: () => climbFall('You let go.') });
    return out;
  }
  if (S.inTruck) {
    out.push({ d: 0, label: 'Get out', fn: exitTruck });
    if (TOWN) TOWN.truckInteractions(out);
    out.sort((a, b) => (a.d ?? 0) - (b.d ?? 0));
    return out;
  }
  if ((HOR && HOR.riding) || (RIV && RIV.on)) { // in the saddle or afloat: only what you can do from there
    HOR.interactions(out, d); RIV.interactions(out, d); TOWN.interactions(out, d);
    out.sort((a, b) => a.d - b.d); return out;
  }
  if (CO && CO.ride) return [{ label: 'Hop out', fn: () => CO.stopRide() }];
  newInteractions(out, d);
  if (!swimming && fish.state === 'idle') {
    const w = cliffAhead(); if (w) out.push({ d: 0.6, label: 'Climb the rock face', fn: () => startClimb(w) });
    const drop = dropAhead();
    if (drop > 18) out.push({ d: 0.7, label: `Bungee jump (${Math.round(drop)} m drop)`, fn: () => bungee(drop) });
    if (drop > 5) out.push({ d: 0.65, label: `Rappel down the cliff (${Math.round(drop)} m)`, fn: () => startRappel(true) });
  }
  if (rig) {
    const vd = d(S.veh.x, S.veh.z);
    if (vd < rig.half + 2.2) out.push({ d: vd, label: `Drive the ${CHASSIS[rig.id].name}`, fn: enterTruck });
    if (vd < rig.half + 2.2 && rig.spec.tent) out.push({ d: vd + 0.1, label: 'Sleep in the rooftop tent', fn: () => sleep() });
    if (vd < rig.half + 2.5 && (cfg().flat ?? -1) >= 0) out.push({ d: -2, label: `Change the flat tyre (${cfg().spares ?? spareMax()} spare)`, fn: tyreGame });
    if (vd < rig.half + 2.5 && cfg().misfire) out.push({ d: -1.5, label: 'Pop the hood: find the misfire', fn: misfireGame });
    if (vd < rig.half + 2.5 && rig.spec.boards && !VR.boards && (VR.stuckT > 0.5 || VR.stuckNoted || VR.belly > 0.02)) out.push({ d: -1, label: 'Lay traction boards under the tyres', fn: layBoards });
  }
  homeInteractions(out, d);
  for (const a of animals) if (a.state === 'dead') { const ad = d(a.x, a.z); if (ad < 3) out.push({ d: ad, label: `Field dress the ${a.kind === 'deer' ? 'mule deer' : a.kind}`, fn: () => harvest(a) }); }
  if (FA) for (const a of FA.deadNear(p.x, p.z, 3)) { const sp = a.sp, n = sp.name.toLowerCase(); out.push({ d: d(a.x, a.z), label: sp.prot ? `Report the ${n} to the rangers` : (sp.meat >= 2 || sp.trophy) ? `Field dress the ${n}` : sp.meat ? `Pick up the ${n}` : sp.pelt ? `Skin the ${n}` : `Leave the ${n} for the scavengers`, fn: () => harvestFauna(a) }); }
  for (const A of AREAS) {
    const ad = d(A.x, A.z); if (ad > 30) continue;
    if (A.kind === 'outpost' && d(A.door.x, A.door.z) < 3.5) {
      out.push({ d: 0.5, label: 'Trade at the counter', fn: () => openPanel('trade') }, { d: 0.52, label: 'Check the ranger board', fn: () => openPanel('ranger') }, { d: 0.6, label: 'Sleep in a bunk', fn: () => sleep() });
      if (S.body && (S.body.hp < 90 || S.body.inj.length)) out.push({ d: 0.45, label: 'See the station medic', fn: () => SV.clinic() });
      if (S.body && (S.inv.water || 0) < (S.inv.bigCanteen ? 4 : 2) - 0.2) out.push({ d: 0.58, label: 'Fill your canteen at the tap', fn: () => { S.inv.water = S.inv.bigCanteen ? 4 : 2; S.inv.dirty = false; toast('Canteen filled with clean water.'); } });
      const c = cfg(), need = Math.ceil(rig.spec.tank - c.fuel);
      if (need > 1 && Math.hypot(S.veh.x - A.x, S.veh.z - A.z) < 35) out.push({ d: 0.55, label: `Fill the tank (${money(need * 0.6)})`, fn: () => refuel(A) });
    }
    if (A.garage && d(A.gdoor.x, A.gdoor.z) < 4) out.push({ d: 0.4, label: 'Work on your rig in the shop', fn: () => openShop() });
    if (A.kind === 'tower' && ad < 4) out.push({ d: 1, label: 'Climb the lookout', fn: climbUp });
    if (A.kind === 'gate' && ad < 5) out.push({ d: 0.5, label: 'Head out: pick a region on the world map', fn: () => openWorld() });
    if (A.kind === 'mine' && ad < 12 && S.panDay !== S.day) out.push({ d: 2, label: 'Pan the old tailings for silver', fn: () => panFor('silver', true) });
    if (A.kind === 'mine' && !S.mineLooted && d(A.x + 1.25, A.z + 2) < 3.5) out.push({ d: 1, label: 'Search the ore cart', fn: () => { S.mineLooted = true; S.inv.gold++; showCard('Silver nugget', 'Left behind by the old claim', 'gold'); sfx.jingle([659, 784, 988, 1318]); } });
    if (A.kind === 'cache' && !S.opened[A.id] && ad < 2.8) out.push({ d: ad, label: 'Open the cache', fn: () => openCache(A) });
  }
  for (const f of S.fires || []) {
    const fd = d(f.x, f.z); if (fd > 2.8) continue;
    if (f.lit && fd < 3 && XT && !S.inTruck) out.push({ d: fd + 0.6, label: 'Play the harmonica', fn: () => XT.playTune() });
    if (!f.lit) { out.push({ d: fd, label: 'Light the fire', fn: () => lightFireAt(f) }); out.push({ d: fd + 0.3, label: 'Scatter the fire ring', fn: () => { S.fires.splice(S.fires.indexOf(f), 1); placeFireMeshes(); save(); } }); continue; }
    const raw = S.inv.venison + S.inv.fish.length;
    out.push({ d: fd, label: raw ? `Cook ${raw} raw item${raw > 1 ? 's' : ''}` : 'Warm up by the fire', fn: cook });
    if (f.fuel < FIRE_BURN * 0.6) out.push({ d: fd + 0.2, label: 'Add wood to the fire', fn: () => { f.fuel = FIRE_BURN; sfx.click(); toast('You pile on more wood.'); } });
    out.push({ d: fd + 0.4, label: 'Put the fire out', fn: () => { f.lit = false; f.fuel = 0; sfx.splash && sfx.splash(); toast('You drown the coals and stir them cold.'); save(); } });
  }
  if (S.camp && S.camp.fire) {
    const fd = d(S.camp.fire.x, S.camp.fire.z);
    if (fd < 3 && !S.camp.unlit && XT && !S.inTruck) out.push({ d: fd + 0.6, label: 'Play the harmonica', fn: () => XT.playTune() });
    if (fd < 2.8 && S.camp.unlit) out.push({ d: fd, label: 'Light the campfire', fn: lightFire });
    else if (fd < 2.8) { const raw = S.inv.venison + S.inv.fish.length; out.push({ d: fd, label: raw ? `Cook ${raw} raw item${raw > 1 ? 's' : ''}` : 'Warm up by the fire', fn: cook }); }
    const tdd = d(S.camp.tent.x, S.camp.tent.z);
    if (tdd < 3) out.push({ d: tdd, label: 'Sleep in the tent', fn: () => sleep() });
  }
  if (!S.inTruck && !swimming && fish.state === 'idle') { // shallow creeks in mineral country: pan them
    const rid = regionAt(p.x, p.z).id, wd = waterAt(p.x, p.z) - groundAt(p.x, p.z);
    if (wd > 0.05 && wd < 0.9 && S.panDay !== S.day && (rid === 'silver' || rid === 'wasatch' || rid === 'redcanyon')) out.push({ d: 5, label: `Pan the shallows for ${rid === 'wasatch' ? 'gold' : 'silver'}`, fn: () => panFor(rid === 'wasatch' ? 'gold' : 'silver', rid === 'silver') });
  }
  if (S.tool === 0 && !out.length && !S.inTruck && !swimming && !S.onTower && fish.state === 'idle') { const c = callFor(); out.push({ d: 99, label: `Blow a ${c.label}`, fn: () => gameCall(c) }); }
  out.sort((a, b) => a.d - b.d);
  return out;
}
function enterTruck() {
  if (fish.state !== 'idle') endFishing();
  S.inTruck = true; sfx.door(); VR.stuckT = 0;
  toast(I.mode === 'pad' ? 'RT gas, LT reverse, B brake · X winch · D-pad ↓ low range · ← lockers' : I.mode === 'touch' ? 'Stick to drive · Winch, Low and Lock buttons on the right' : 'W/S drive · A/D steer · Space brake · G winch · L low range · K lockers');
}
function exitTruck() {
  if (Math.abs(VR.vf) > 6) {   // bail out: you leave at the rig's speed and tumble
    const V = S.veh, sx = Math.cos(V.h), sz = -Math.sin(V.h), fx = Math.sin(V.h), fz = Math.cos(V.h), side = 1.6;
    S.p.x = V.x + sx * side; S.p.z = V.z + sz * side; S.p.y = Math.max(groundAt(S.p.x, S.p.z), rig.root.position.y + 0.6); S.p.face = V.h; S.p.vx = S.p.vz = 0;
    S.inTruck = false; sfx.door(); player.position.set(S.p.x, S.p.y, S.p.z); player.rotation.y = S.p.face; player.visible = true;
    if (HUMAN) HUMAN.update(0.016, { moving: false, tool: S.tool });
    ragdoll(new THREE.Vector3(fx * VR.vf * 0.85 + sx * 2.5, 2, fz * VR.vf * 0.85 + sz * 2.5), new THREE.Vector3(fz * VR.vf * 0.3, 0, -fx * VR.vf * 0.3), 'You bailed out at speed. Bruised, but nothing broken.');
    S.warmth = Math.max(0, S.warmth - Math.min(15, Math.abs(VR.vf))); VR.vf *= 0.6;
    return;
  }
  const V = S.veh, sx = Math.cos(V.h), sz = -Math.sin(V.h);
  for (const side of [2.4, -2.4, 3.5, -3.5]) {
    const x = V.x + sx * side, z = V.z + sz * side, g = groundAt(x, z);
    if (Math.abs(g - rig.root.position.y) < 2 && WATER - g < 1 && !blockedByScenery(x, z, 0.3)) { S.p.x = x; S.p.z = z; S.p.y = g + surfaceAt(x, z).snow; S.inTruck = false; VR.vf = 0; sfx.door(); return; }
  }
  toast('No room to get out here.');
}
// Trophy scoring: a buck's or ram's size class sets a Boone-and-Crockett-style score; the best go on the cabin wall.
function scoreTrophy(a) {
  const q = a.q ?? (a.q = Math.random() ** 0.8), R = regionAt(a.x, a.z);
  const t = { kind: a.kind, day: S.day, region: R.name, q };
  if (a.kind === 'deer') { const p = 3 + Math.round(q * 2); t.score = Math.round(128 + q * 72); t.title = `${p}×${p} mule deer buck`; }
  else if (a.kind === 'elk') { const p = 5 + Math.round(q * 2); t.score = Math.round(255 + q * 125); t.title = `${p}×${p} bull elk`; }
  else { t.score = Math.round(148 + q * 38); t.title = `${Math.round(30 + q * 10)}-inch bighorn ram`; }
  t.grade = t.score >= { deer: 180, elk: 360, bighorn: 180 }[a.kind] ? 'Record book' : t.score >= { deer: 160, elk: 320, bighorn: 170 }[a.kind] ? 'Trophy class' : 'Management';
  return t;
}
function harvest(a) {
  const name = { elk: a.buck ? 'bull elk' : 'cow elk', deer: a.buck ? 'mule deer buck' : 'mule deer doe', bighorn: a.buck ? 'bighorn ram' : 'bighorn ewe' }[a.kind];
  MG.run('dress', { name, size: a.kind === 'elk' ? 1.6 : a.kind === 'bighorn' ? 1.1 : 1, hide: a.kind === 'elk' ? '#8a6a48' : a.kind === 'bighorn' ? '#8a7a62' : '#8a7a66' }).then(r => { if (!r.quit && animals.includes(a)) finishHarvest(a, r.q ?? 0.6); });
}
function finishHarvest(a, q) {
  if (a.buck) { const t = scoreTrophy(a); S.trophies.push(t); if (TOWN) TOWN.onTrophy(t); showCard(`${t.score} points`, `${t.title} · ${t.grade}`, a.kind === 'bighorn' ? 'antler' : 'antler'); if (CO) CO.send('kill', { t: `took a ${t.title} (${t.score} pts)` }); }
  if (!a.legal) herdKilled(a);
  if (a.confiscated) { scene.remove(a.mesh); animals.splice(animals.indexOf(a), 1); return; }
  if (a.job) CAR.jobEvent('kill', { kind: a.kind, region: regionAt(a.x, a.z).id, salvage: a.job });
  if (a.mirror && CO) CO.send('took', { a: a.net });
  const meat = Math.max(1, Math.round((a.kind === 'elk' ? 4 : a.kind === 'bighorn' ? 3 : 2) * (0.35 + 0.65 * q) * CAR.mods.meat * (a.wound ? CAR.mods.recoverMeat : 1)));
  CAR.xp('survival', 15); if (a.wound) CAR.xp('tracking', 50 + Math.min(80, (a.wound.dist || 0) * 0.4));
  if (SV && S.body) S.body.water = Math.max(0, S.body.water - 4);
  if (FA) FA.addCarcass({ x: a.x, z: a.z, big: true, gut: true });
  const packed = HOR && HOR.zoneAt(a.x, a.z) ? HOR.onHarvest({ sp: { id: a.kind } }) : 0; // deep in the wilderness the meat comes off in quarters to pack out
  if (!packed) S.inv.venison += meat; S.inv.hides++; if (a.buck) S.inv.antlers++;
  S.log[a.kind] = (S.log[a.kind] || 0) + 1;
  if (a.wound) { S.log.tracked = (S.log.tracked || 0) + 1; a.wound = null; }
  scene.remove(a.mesh); animals.splice(animals.indexOf(a), 1);
  toast(`+${meat} raw meat, +1 hide${a.buck ? (a.kind === 'bighorn' ? ', +1 horns' : ', +1 antlers') : ''}. Cook meat at a fire; sell hides at a counter.${a.buck ? ' The mount goes on your cabin wall.' : ''}`); if (a.buck) homeTrophies();
  sfx.jingle([330, 440]);
}
function openCache(A) {
  S.opened[A.id] = true;
  let extra = '';
  if (A.item === 'jerry') { S.inv.jerry++; extra = ' and a jerry can'; }
  if (A.item === 'ammo') { addAmmo(gun().cal, 12); extra = ` and 12 ${AMMO[gun().cal][2]}`; }
  if (A.item === 'silver') { S.inv.gold++; extra = ' and a silver nugget'; }
  earn(A.cash, `${A.name}${extra}`); showCard('Cache found', `${money(A.cash)}${extra}`, 'coin');
}
function refuel(A) {
  const c = cfg(), need = rig.spec.tank - c.fuel, cost = need * 0.6;
  if (CAR.mods.freeFuel) { c.fuel = rig.spec.tank; toast('Filled up on the agency card: rangers fuel free.'); sfx.cash(); return; }
  if (S.cash <= 0) { toast('No cash for fuel. Sell hides, trophies or fish at the counter.'); return; }
  const buy = Math.min(need, S.cash / 0.6);
  c.fuel += buy; S.cash -= buy * 0.6; toast(`Filled up: ${Math.round(buy)}% for ${money(buy * 0.6)}.`); sfx.cash(); void cost; void A;
}
function cook() {
  const v = S.inv.venison, f = S.inv.fish.length;
  if (!v && !f) { S.warmth = Math.min(100, S.warmth + 10); toast('You warm your hands by the fire.'); return; }
  const nv = Math.min(v, 3), items = [...Array(nv).fill('steak'), ...Array(Math.min(f, 5 - nv)).fill('fish')];
  MG.run('cook', { items }).then(r => {
    if (r.quit) return;
    let burnt = r.burnt || 0, lv = v, lf = f; const bv = Math.min(burnt, nv); lv -= bv; lf -= Math.min(burnt - bv, f);
    S.inv.cookedVenison += lv; S.inv.cookedFish += lf; S.inv.venison = 0; S.inv.fish = []; if (SV) SV.boil(); CAR.xp('survival', 4 + (lv + lf) * 2);
    if (r.q > 0.8) S.hunger = Math.min(100, S.hunger + 6);
    toast(`Cooked ${lv ? lv + ' meat' : ''}${lv && lf ? ' and ' : ''}${lf ? lf + ' fish' : ''}${burnt ? ` (${burnt} burnt to a crisp)` : ''}.${r.q > 0.8 ? ' Perfect: you snack as you cook. +6 food.' : ''} Eat with ${keyName('eat')}.`);
    sfx.jingle([392, 494]);
  });
}
function eat() {
  if (SV && S.body && S.body.water < 55 && (S.inv.water || 0) > 0.05 && (S.body.water < S.hunger || (!S.inv.cookedVenison && !S.inv.cookedFish))) { if (S.inv.dirty) { S.inv.dirty = false; if (Math.random() < 0.25 * CAR.mods.gut) setTimeout(() => SV.hurt('sick', 1, 'that unboiled water made you sick.'), 8000); } SV.drinkCanteen(); return; }
  if (S.inv.cookedVenison > 0) { S.inv.cookedVenison--; S.hunger = Math.min(100, S.hunger + 35); toast('Ate a wild game steak. +35 food'); }
  else if (S.inv.cookedFish > 0) { S.inv.cookedFish--; S.hunger = Math.min(100, S.hunger + 22); toast('Ate grilled fish. +22 food'); }
  else { toast('No cooked food. Hunt or fish, then cook at a campfire, or buy a meal at a counter.'); return; }
  sfx.plop();
}
function useJerry() {
  if (S.inv.jerry <= 0) { toast('No jerry cans.'); return; }
  if (Math.hypot(S.p.x - S.veh.x, S.p.z - S.veh.z) > 6 && !S.inTruck) { toast('Stand next to your rig to refuel it.'); return; }
  const c = cfg(); S.inv.jerry--; c.fuel = Math.min(rig.spec.tank, c.fuel + 25); toast('Poured a jerry can into the tank. +25 fuel'); sfx.click();
}
function placeCamp() {
  const [fx, fz] = aimDir(), x = S.p.x + fx * 3.5, z = S.p.z + fz * 3.5;
  let lo = 1e9, hi = -1e9;
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const g = groundAt(x + a, z + b); lo = Math.min(lo, g); hi = Math.max(hi, g); }
  if (hi - lo > 2 || lo <= WATER) { toast('Find flatter, dry ground to pitch camp.'); return; }
  for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (blockedByScenery(x + a, z + b, 0.2)) { toast('Too many trees here. Find a clearing.'); return; }
  const ar = areaNear(x, z); if (ar && ar.kind !== 'meadow') { toast('Pitch camp away from buildings.'); return; }
  S.camp = { x, z, yaw: Math.atan2(-fx, -fz), unlit: true };
  placeCampMeshes(); toast('Camp pitched. Light the fire, then cook and sleep in the tent.'); sfx.jingle([330, 392, 523]); save();
}
let spotUntil = 0;
function climbUp() {
  const T = area('tower');
  S.onTower = true; S.p.x = T.x; S.p.z = T.z; S.p.y = T.top; fadeFlash();
  if (!S.found.towerView) { S.found.towerView = true; for (const A of AREAS) if (A.region === 'wasatch' || A.kind === 'outpost') discover(A, true); toast('From up here you chart the high country and every outpost.'); mapDirty = true; }
  spotUntil = performance.now() + 90000;
  toast(`Game spotted on your minimap for 90 seconds. ${keyName('aim')} for binoculars.`);
}
function climbDown() { const T = area('tower'); S.onTower = false; S.p.x = T.x; S.p.z = T.z + 3.5; S.p.y = groundAt(S.p.x, S.p.z); fadeFlash(); }
function fadeFlash() { const f = $('fade'); f.textContent = ''; f.classList.add('on'); setTimeout(() => f.classList.remove('on'), 350); }
let collapsing = false;
function sleep() {
  const night = S.time >= 19 || S.time < 5;
  const f = $('fade'); f.textContent = night ? 'You sleep until dawn…' : 'You rest for a few hours…'; f.classList.add('on');
  pauseGuard = true;
  setTimeout(() => {
    if (night) { if (S.time >= 19) S.day++; S.time = 6.2; } else S.time += 3;
    S.warmth = 100; S.hunger = Math.max(5, S.hunger - (night ? 15 : 6));
    afterSleep(night);
    for (const a of animals) scene.remove(a.mesh); animals.length = 0; if (FA) FA.clear();
    save(); toast(`Day ${S.day}. Progress saved.`);
    setTimeout(() => { f.classList.remove('on'); pauseGuard = false; }, 700);
  }, 900);
}
function collapse(reason) {
  dismountAll();
  if (!S.inTruck) ragdoll(new THREE.Vector3(Math.sin(S.p.face) * 0.8, 0, Math.cos(S.p.face) * 0.8), new THREE.Vector3(0, 0, 0));
  const f = $('fade'); f.textContent = reason + ' A ranger finds you and brings you back to the station.'; setTimeout(() => f.classList.add('on'), 900);
  pauseGuard = true; collapsing = true;
  setTimeout(() => {
    S.inTruck = false; S.onTower = false; if (ragOn()) HUMAN.endRagdoll();
    const R = area('hq'); S.p.x = R.door.x + 2; S.p.z = R.door.z + 3; S.p.y = groundAt(S.p.x, S.p.z);
    if (S.time >= 7) S.day++; S.time = 7; S.hunger = 50; S.warmth = 90; S.inv.venison = 0; S.inv.fish = [];
    if (S.body) { const bill = Math.min(S.cash, 150 + S.body.inj.length * 100); S.cash -= bill; S.body.hp = 70; S.body.water = 80; S.body.heat = 0; for (const i of S.body.inj) i.treated = true; if (bill) setTimeout(() => toast(`Search and rescue and the clinic bill: ${money(bill)}.`), 1600); }
    if (SV) SV.down = false; if (CO) CO.stopRide();
    save();
    setTimeout(() => { f.classList.remove('on'); pauseGuard = false; collapsing = false; }, 1500);
  }, 2200);
}
function discover(A, quiet) {
  if (S.found[A.id]) return;
  S.found[A.id] = true; mapDirty = true;
  if (!quiet) { showCard('Discovered', A.name, null); sfx.jingle([523, 659, 784]); toast(A.desc); if (A.cash && A.kind !== 'cache') earn(Math.round(A.cash * 0.5), 'new place'); }
}


// ============================================================ minigames and wildlife: the glue
function mgOpen() { $('fishui').hidden = true; if (document.pointerLockElement) { pauseGuard = true; document.exitPointerLock(); setTimeout(() => pauseGuard = false, 150); } }
function mgClose() { keys.clear(); hit.clear(); mouseUse = mouseAim = false; touchHeld.clear(); }
const AUD = { call, tone, noiseHit };
const _fv = new THREE.Vector3();
function inSpringNow() { const SP = area('spring'); return !!SP && Math.hypot(S.p.x - SP.x, S.p.z - SP.z) < SP.pool + 1; }
function initWildlife() {
  MG = new Minigames({ audio: () => AC ? { AC, out: master } : null, get touch() { return I.mode === 'touch'; },
    sfx: { win: () => sfx.jingle([523, 659, 784]), lose: () => tone(196, 0.35, 'sawtooth', 0.05, 130) }, onOpen: mgOpen, onClose: mgClose });
  FA = new Fauna({ scene, groundAt, waterAt, surfaceAt, regionAt, saltK, get touch() { return I.mode === 'touch'; },
    hour: () => S.time, cold: () => regionAt(S.p.x, S.p.z).id === 'wasatch' || !!(wx.snowy && wx.k > 0.2),
    blocked: (x, z, r) => blockedByScenery(x, z, r), seen: id => !!(S.log.seen && S.log.seen[id]), onSeen: faunaSeen,
    inView: (x, y, z) => { _fv.set(x, y, z).project(camera); return Math.abs(_fv.x) < 0.4 && Math.abs(_fv.y) < 0.4 && _fv.z < 1; },
    sound: (x, z, fn) => atPos(x, z, () => fn(AUD), 0.15),
    whirr: (x, z) => atPos(x, z, () => { for (let i = 0; i < 9; i++) noiseHit(0.07, 650, 0.14, 'bandpass', 1.4, i * 0.045); }),
    ripple: (x, z, sz) => ripple(x, z, sz, 1.2), splash: (x, z, pw) => splash(x, waterAt(x, z), z, 6, pw),
    puff: (x, z) => { const sf = surfaceAt(x, z); if (sf.snow > 0.08) snowPuff(x, sf.g + sf.snow, z, 4); },
    toast, warn: faunaWarn, attack: faunaAttack, spray: faunaSpray,
    seasonW, dark: () => Math.max(1 - dayK, wx.k * 0.6), hazed: faunaHazed, guard: a => toast(a.sp.id === 'grizzly' ? 'A deep growl. A grizzly is on a carcass close by and it has seen you. Back away, slowly.' : a.sp.b === 'pack' ? 'Wolves on a kill, and they’re watching you. Give them room.' : `A ${a.sp.name.toLowerCase()} is guarding a carcass. Back off.`),
    scavenger: (sp, c) => { if (Math.hypot(c.x - S.p.x, c.z - S.p.z) < 260 && !c.told) { c.told = 1; setTimeout(() => toast(sp.id === 'grizzly' ? 'Ravens are going quiet over your kill. Something big is coming in on the scent.' : sp.b === 'pack' ? 'A howl answers from the ridge. Wolves have the scent of the kill.' : `Something is moving in on the gut pile: a ${sp.name.toLowerCase()}.`), 4000); } } });
  initNew();
}
function faunaSeen(sp) {
  const L = S.log.seen || (S.log.seen = {}); if (L[sp.id]) return; L[sp.id] = S.day;
  showCard('New species', sp.name, null); toast(sp.fact); sfx.jingle([659, 880]); if (CAR) CAR.xp('field', 15);
}
function faunaWarn(a) {
  const id = a.sp.id;
  a.wasCharging = true;
  if (id === 'grizzly') { toast(a.feed ? 'The grizzly comes off the carcass at you! Spray it, or stand your ground!' : 'A GRIZZLY is charging! Bear spray NOW, or stand your ground and play dead if it hits!'); shake = Math.max(shake, 0.18); deterHint(); return; }
  if (id === 'wolf') { toast('A wolf rushes in! Face it, yell, and make yourself big.'); shake = Math.max(shake, 0.12); deterHint(); return; }
  deterHint();
  toast(id === 'bear' ? 'A black bear is charging! Stand your ground and look big. Bear spray if you carry it.' : id === 'moose' ? 'The moose is charging! Get behind something, or run!' : id === 'bison' ? 'The bison lowers its head and charges!' : `The ${a.sp.name.toLowerCase()} charges!`);
  shake = Math.max(shake, 0.12);
}
function faunaAttack(a, kind) {
  const n = a.sp.name.toLowerCase(), fx = Math.sin(a.h), fz = Math.cos(a.h);
  if (kind === 'pounce' && DOGS && DOGS.a && S.dog && BREEDS[S.dog.breed].guard >= 1 && Math.hypot(DOGS.a.x - S.p.x, DOGS.a.z - S.p.z) < 12) { FA.startle(a, DOGS.a.x, DOGS.a.z, true); toast(`${S.dog.name} launches at the cougar and drives it off! Good dog.`); S.dog.bond = Math.min(100, S.dog.bond + 8); return; }
  if (kind === 'bite') { shake = Math.max(shake, 0.25); noiseHit(0.3, 900, 0.3); SV.damage(18, 'The wolves pulled you down.'); SV.hurt('cut', 1, 'a wolf bit your leg. Bandage it.'); toast('Bitten! The wolf backs off. Stay big, keep your light on them.'); return; }
  if (kind === 'charge' || kind === 'pounce') {
    shake = Math.max(shake, 0.35); noiseHit(0.4, 300, 0.4);
    const big = a.sp.id === 'grizzly' ? 2 : a.sp.id === 'bear' || a.sp.id === 'moose' || a.sp.id === 'bison' ? 1.2 : 1;
    SV.damage((kind === 'pounce' ? 30 : 22) * big, kind === 'pounce' ? 'The cougar took you down.' : `The ${n} mauled you.`);
    if (kind === 'pounce' || a.sp.id === 'grizzly' || a.sp.id === 'bear') SV.hurt('cut', big, 'deep claw wounds. Bandage them with a first-aid kit.');
    else if (Math.random() < 0.5) SV.hurt('sprain', 1, 'you landed hard and twisted your ankle.');
    if (!ragOn() && !CL.on) ragdoll(new THREE.Vector3(fx * 7, 3.5, fz * 7), new THREE.Vector3(fz * 4, 0, -fx * 4));
    S.warmth = Math.max(5, S.warmth - (kind === 'pounce' ? 25 : 15)); S.hunger = Math.max(5, S.hunger - 8);
    toast(kind === 'pounce' ? 'The cougar hit you from behind! You fight it off and it bolts. Facing a cougar keeps it from attacking.' : `The ${n} bowled you over! Bruised, but it moved off.`);
  } else if (kind === 'strike') {
    S.warmth = Math.max(5, S.warmth - 20); S.hunger = Math.max(5, S.hunger - 25); noiseHit(0.15, 3000, 0.2, 'highpass');
    SV.hurt('bite', 1, `a ${n} struck your leg. Treat it with a first-aid kit and get to a station medic.`);
  } else if (kind === 'spray') { S.stink = 240; toast('Skunked! Every animal will smell you coming. A swim or a hot-spring soak washes it off.'); }
  else if (kind === 'quills') { S.warmth = Math.max(5, S.warmth - 6); SV.hurt('cut', 0.4); toast('Ouch! You brushed a porcupine and picked up a leg full of quills.'); }
}
function faunaSpray(a) { noiseHit(1.2, 2500, 0.25, 'highpass'); sprayCloud(); toast(`You blast the bear spray. The ${a.sp.name.toLowerCase()} veers off and runs!`); }
function hitFauna(a, t, G = gun()) {
  const sp = a.sp, big = (sp.m.L || 0.5) > 1.3 || sp.meat >= 4, huge = (sp.m.L || 0) > 2.2 || sp.id === 'bear' || sp.id === 'moose' || sp.id === 'bison';
  const eff = G.power * (G.pellets ? clamp(1.4 - t / G.range, 0.3, 1.2) : clamp(1.15 - t / (G.mv * 0.9), 0.55, 1));
  if ((huge && eff < 0.75) || (big && eff < 0.42)) { // too light for this animal: it is hit but keeps going
    S.log.hits++; S.log.wounded = (S.log.wounded || 0) + 1; for (let k = 0; k < 2; k++) addSign(a.x + rand(-0.5, 0.5), a.z + rand(-0.5, 0.5), 'blood', 0.8);
    if (FA.startle) FA.startle(a, S.p.x, S.p.z); else FA.scare(S.p.x, S.p.z, 200);
    showCard('Wounded', `${sp.name} · ${Math.round(t)} m · not enough gun for this animal`, 'hide'); sfx.jingle([392, 330]); return;
  }
  S.log.hits++; FA.kill(a); a.byPlayer = true;
  for (let k = 0; k < 3; k++) addSign(a.x + rand(-0.5, 0.5), a.z + rand(-0.5, 0.5), 'blood', Math.min(1.4, 0.4 + (sp.m.L || 0.5)));
  CAR.xp('marks', 5 + Math.min(30, t / 6));
  if ((sp.m.L || 0) > 1 || sp.meat >= 2) FA.addCarcass({ x: a.x, z: a.z, big: (sp.m.L || 0) > 1.3 || sp.meat >= 3 });
  if (sp.dog) return;
  const defense = a.state === 'dead' && a.wasCharging && Math.hypot(a.x - S.p.x, a.z - S.p.z) < 30;
  const verdict = (!HUNT_RULES[sp.id] && !sp.prot) ? { legal: true } : defense ? { legal: true, defense: true } : CAR.onKill(sp.id, a.male ? 'm' : null, regionAt(a.x, a.z).id, { nongame: !!sp.prot });
  if (a.problem) CAR.jobEvent('kill', { kind: sp.id, region: regionAt(a.x, a.z).id, legal: verdict.legal });
  if (verdict.defense) { showCard('Self-defence', `${sp.name} · report it to a ranger`, null); toast('You shot it in self-defence. Report the carcass: no fine for defending your life.'); a.defense = true; return; }
  if (!verdict.legal) {
    showCard('Unlawful take', `${sp.name} · ${money(verdict.fine)} fine`, null); toast(verdict.msg); sfx.jingle([330, 262]); a.confiscated = true; setTimeout(() => FA.list.includes(a) && FA.remove(a), 2500); return;
  }
  if (CO && sp.game) CO.send('kill', { t: `took a ${sp.name.toLowerCase()}` });
  showCard(sp.game ? 'Clean shot' : 'Down', `${sp.name} · ${Math.round(t)} m`, sp.trophy ? 'antler' : 'hide'); sfx.jingle([392, 523, 659]);
}
const FTROPHY = { bear: [17, 22, 20], cougar: [13, 16, 15], moose: [140, 205, 185], goat: [44, 55, 50], pronghorn: [72, 92, 82], bison: [110, 132, 124] };
function harvestFauna(a) {
  const sp = a.sp, n = sp.name.toLowerCase();
  const done = (meat, hide, msg) => { S.inv.venison += meat; if (hide) S.inv.hides++; const L = S.log.fauna || (S.log.fauna = {}); L[sp.id] = (L[sp.id] || 0) + 1; FA.remove(a); toast(msg); sfx.jingle([330, 440]); };
  if (sp.prot || a.defense) { FA.remove(a); toast(`You report the ${n}. The rangers will collect it.`); return; }
  if (a.confiscated) { FA.remove(a); return; }
  CAR.xp('survival', 6);
  if (sp.meat >= 2 || sp.trophy) {
    MG.run('dress', { name: n, size: clamp((sp.m.L || 1) / 1.6, 0.5, 1.6), hide: Array.isArray(sp.m.c) ? sp.m.c[0] : sp.m.c }).then(r => {
      if (r.quit || !FA.list.includes(a)) return;
      const q = r.q ?? 0.6, meat = Math.max(1, Math.round(sp.meat * (0.35 + 0.65 * q) * CAR.mods.meat));
      let extra = '';
      if (sp.trophy && FTROPHY[sp.id]) { const [lo, hi, rec] = FTROPHY[sp.id], tq = Math.random() ** 0.8, score = Math.round(lo + (hi - lo) * tq); S.trophies.push({ kind: sp.id, day: S.day, region: regionAt(a.x, a.z).name, q: tq, score, title: sp.name, grade: score >= rec ? 'Record book' : tq > 0.55 ? 'Trophy class' : 'Management' }); extra = ` Trophy: ${score} points.`; }
      done(meat, true, `+${meat} raw meat, +1 hide.${extra} Cook meat at a fire; sell hides at a counter.`);
    });
    return;
  }
  if (sp.meat) return done(sp.meat, false, `+${sp.meat} raw meat. Cook it at a campfire.`);
  if (sp.pelt) return done(0, true, `+1 ${n} pelt. Sell it at a trading counter.`);
  FA.remove(a); toast(`You leave the ${n}. Ravens and vultures will clean it up.`);
}
function callFor() {
  const rid = regionAt(S.p.x, S.p.z).id, late = S.time > 17 || S.time < 7;
  if (rid === 'wasatch') return late ? { type: 'cow', label: 'cow elk call' } : { type: 'bugle', label: 'bull elk bugle' };
  if (rid === 'home') return late ? { type: 'howl', label: 'predator call' } : { type: 'yelp', label: 'turkey call' };
  if (rid === 'basin') return late ? { type: 'howl', label: 'predator call' } : { type: 'grunt', label: 'deer grunt call' };
  return { type: 'howl', label: 'predator call' };
}
function gameCall(c) {
  if (S.lastCall && performance.now() - S.lastCall < 20000) { toast('Give it a minute: call too often and they get wise.'); return; }
  MG.run('call', { type: c.type }).then(r => {
    S.lastCall = performance.now();
    if (!r.ok) return;
    if (c.type === 'bugle' || c.type === 'cow') callIn('elk', r.q);
    else if (c.type === 'grunt') callIn('deer', r.q);
    else { const sp = FA.attract(c.type === 'yelp' ? ['turkey'] : ['coyote', 'redfox', 'kitfox', 'bobcat', 'cougar'], { x: S.p.x, z: S.p.z }, r.q ?? 0.6); toast(sp ? `A ${sp.name.toLowerCase()} is coming in to the call. Hold still.` : 'Nothing seems to be listening here.'); }
  });
}
function callIn(kind, q) {
  for (let tries = 0; tries < 16; tries++) {
    const ang = Math.random() * 6.283, dd = rand(80, 110), x = S.p.x + Math.sin(ang) * dd, z = S.p.z + Math.cos(ang) * dd, h = groundAt(x, z);
    if (h <= WATER + 1 || blockedByScenery(x, z, 1) || regionAt(x, z) !== regionAt(S.p.x, S.p.z)) continue;
    const n = kind === 'elk' ? 2 + (Math.random() * 3 | 0) : 1 + (Math.random() * 2 | 0), herd = Math.random();
    for (let i = 0; i < n; i++) {
      const buck = i === 0, ax = x + rand(-4, 4), az = z + rand(-4, 4), geo = kind === 'elk' ? (buck ? M.elk : M.elk_cow) : (buck ? M.deer : M.doe);
      const mesh = new THREE.Mesh(geo, herdMat(geo)); mesh.castShadow = true; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(ANIM_S[kind]);
      const an = { kind, buck, mesh, x: ax, z: az, y: groundAt(ax, az), h: Math.atan2(S.p.x - ax, S.p.z - az), state: 'walk', t: 30, spd: 0, bob: 0, herd, called: 1, q: Math.min(1, (Math.random() ** 0.8) * (0.7 + q * 0.4)) };
      mesh.position.set(ax, an.y, az); scene.add(mesh); animals.push(an);
    }
    if (kind === 'elk') atPos(x, z, () => call([[0, 600], [0.3, 1400], [0.8, 1450], [1, 500]], 1.8, 0.07, 'sawtooth', 15), 0.4);
    toast(kind === 'elk' ? 'A bull bugles back! Elk are coming in. Keep the wind in your face and hold still.' : 'A buck grunts back. Something is coming in.');
    return;
  }
  toast('No answer. Try somewhere more open.');
}
function panFor(metal, rich) {
  S.panDay = S.day;
  MG.run('pan', { metal, rich }).then(r => {
    if (r.quit) { S.panDay = -1; return; }
    const f = r.flakes || 0; if (!f) { toast('Nothing but sand this time. Try again tomorrow.'); return; }
    earn(f * (metal === 'gold' ? 35 : 22), `${f} flake${f > 1 ? 's' : ''} of ${metal}`);
    if (f >= 7) { S.inv.gold++; showCard('A nugget!', `A ${metal} nugget among the flakes`, 'gold'); }
  });
}
function lightFire() {
  MG.run('fire', { wet: (wx.k > 0.3 && !wx.snowy) ? wx.k : Math.min(1, S.soaked || 0) }).then(r => { if (r.ok && S.camp) { S.camp.unlit = false; if (XT) S.xt.fires++; toast('The fire is crackling. Cook here, warm up, and sleep in the tent.'); save(); } });
}
function tyreGame() {
  const c = cfg(); if ((c.spares ?? spareMax()) <= 0) { changeTyre(); return; }
  MG.run('lugs', { nuts: rig.id === 'quattro' || rig.id === 'juniper' ? 5 : rig.id === 'basin' ? 8 : 6 }).then(r => { if (r.quit) return; changeTyre(); if ((r.q ?? 1) < 0.5) toast('Some nuts are off-torque or out of order: get that wheel checked at a garage.'); });
}
function misfireGame() {
  MG.run('misfire', { ease: CAR.mods.mgEase, cyl: rig.id === 'ridgeback' || rig.id === 'cruiser70' ? 8 : rig.id === 'quattro' || rig.id === 'juniper' || rig.id === 'defender' ? 4 : 6 }).then(r => { if (r.ok) { CAR.xp('mech', 60); cfg().misfire = false; rig.spec = rigSpec(rig.id); toast('New plug in. She idles smooth again: full power back.'); save(); } });
}

// ============================================================ day / night & weather
const C_DAY = new THREE.Color(0x86c1e6), C_DUSK = new THREE.Color(0xe8956a), C_NIGHT = new THREE.Color(0x0e1830), C_SUN = new THREE.Color(0xfff1d6), C_MOON = new THREE.Color(0x9fb4e0), C_WARM = new THREE.Color(0xffb070), C_WHITE = new THREE.Color(0xffffff);
let dayK = 1;
function updateSky(focus) {
  const t = (S.time - 6) / 24 * Math.PI * 2, s = Math.sin(t);
  dayK = smooth((s + 0.12) / 0.37);
  const dusk = Math.exp(-((s / 0.2) ** 2)) * 0.75;
  sky.copy(C_NIGHT).lerp(C_DAY, dayK).lerp(C_DUSK, dusk * (0.3 + 0.7 * dayK));
  scene.fog.color.copy(sky);
  const dir = new THREE.Vector3(Math.cos(t), Math.max(0.15, Math.abs(s)), 0.45).normalize();
  if (s < 0) dir.x = -dir.x;
  skyU.uSun.value.copy(dir);
  sun.position.set(focus.x + dir.x * 80, focus.y + dir.y * 80, focus.z + dir.z * 80);
  sun.target.position.copy(focus);
  sun.intensity = 2.3 * dayK + 0.45 * (1 - dayK);
  sun.color.copy(C_MOON).lerp(C_SUN, dayK).lerp(C_WARM, dusk * dayK);
  hemi.intensity = 0.35 + 0.8 * dayK;
  hemi.color.copy(sky).lerp(C_WHITE, 0.4);
  starMat.opacity = clamp(1 - dayK * 1.4, 0, 1);
  stars.position.copy(camera.position);
  sun.castShadow = settings.shadows; renderer.shadowMap.enabled = settings.shadows;
  // night is properly dark: moonlight and a little skylight
  sun.intensity = 2.3 * dayK + 0.3 * (1 - dayK); hemi.intensity = 0.16 + 0.97 * dayK;
  // ------- the film grade for this time of day
  const gold = Math.exp(-(((s - 0.2) / 0.2) ** 2)) * smooth((s + 0.04) / 0.08), night = 1 - dayK, noon = smooth((s - 0.45) / 0.4);
  sun.color.lerp(C_WARM, gold * 0.7 * dayK); hemi.color.lerp(C_WARM, gold * 0.25); // low sun: warm key light, warmer bounce
  const mix3 = (out, pairs) => { out.set(0, 0, 0); let w = 0; for (const [k, x, y, z] of pairs) { out.x += x * k; out.y += y * k; out.z += z * k; w += k; } return out.multiplyScalar(1 / Math.max(1e-4, w)); };
  const wDay = Math.max(0, dayK - gold - dusk * 0.5), wG = gold * dayK, wD = dusk * (1 - gold) * 1.2, wN = night;
  GP.sunDir.copy(dir);
  GP.expo = 1.0 * wDay + 1.15 * wG + 1.35 * wD + 1.0 * wN; GP.expo /= Math.max(1e-4, wDay + wG + wD + wN);
  GP.sat = (0.97 * wDay + 1.12 * wG + 1.08 * wD + 0.5 * wN) / (wDay + wG + wD + wN + 1e-4);
  GP.contrast = (1.05 * wDay + 1.1 * wG + 1.06 * wD + 0.97 * wN) / (wDay + wG + wD + wN + 1e-4);
  mix3(GP.lift, [[wDay, 0.006, 0.008, 0.014], [wG, 0.016, 0.009, 0.006], [wD, 0.012, 0.006, 0.02], [wN, 0.008, 0.014, 0.034]]);
  mix3(GP.gain, [[wDay, 1.0, 1.0, 0.99], [wG, 1.12, 0.97, 0.8], [wD, 1.03, 0.92, 0.98], [wN, 0.78, 0.9, 1.12]]);
  mix3(GP.shadowT, [[wDay, 0.95, 0.99, 1.06], [wG, 0.9, 0.95, 1.08], [wD, 0.92, 0.9, 1.1], [wN, 0.86, 0.94, 1.18]]);
  mix3(GP.highT, [[wDay, 1.02, 1.0, 0.97], [wG, 1.1, 1.0, 0.84], [wD, 1.06, 0.94, 0.9], [wN, 0.94, 1.0, 1.08]]);
  GP.bloom = 0.14 * wDay + 0.4 * wG + 0.4 * wD + 0.8 * wN; GP.bloom /= Math.max(1e-4, wDay + wG + wD + wN);
  GP.bloomThresh = post.hdr ? 1.2 + noon * 0.3 : 0.95;
  GP.vig = 0.3 + 0.12 * wG + 0.25 * night;
  GP.shaft = 0.22 * dayK + 0.5 * wG;
  GP.haze.copy(sky); GP.hazeSun.copy(C_WARM).multiplyScalar(0.9 * dayK + 0.1).lerp(sky, 1 - gold * 0.7 - dusk * 0.3);
  GP.hazeK = 0.0016 + 0.0012 * gold; GP.hazeH = focus.y;
}
const WX_NAME = { clear: 'Clear', cloudy: 'Overcast', rain: 'Rain', storm: 'Thunderstorm', snow: 'Snow' };
const wx = { k: 0, c: 0, flash: 0, snowy: false, thunder: 0, decayT: 0 };
const RAIN_N = 700, SNOW_N = 900;
const rainPos = new Float32Array(RAIN_N * 6), snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < RAIN_N; i++) { const x = rand(-25, 25), y = rand(-12, 18), z = rand(-25, 25); rainPos.set([x, y, z, x, y + 0.8, z], i * 6); }
for (let i = 0; i < SNOW_N; i++) snowPos.set([rand(-25, 25), rand(-12, 18), rand(-25, 25)], i * 3);
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const rainFx = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xa8c0d8, transparent: true, opacity: 0.55, fog: false }));
const snowFx = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, fog: false }));
rainFx.frustumCulled = snowFx.frustumCulled = false; rainFx.visible = snowFx.visible = false;
scene.add(rainFx, snowFx);
function pickWeather() {
  const R = regionAt(S.p.x, S.p.z).id;
  const table = R === 'wasatch' ? [['clear', 28], ['cloudy', 22], ['rain', 10], ['snow', 40]]
    : R === 'basin' ? [['clear', 42], ['cloudy', 26], ['rain', 22], ['storm', 10]]
    : R === 'salt' ? [['clear', 62], ['cloudy', 20], ['storm', 18]]
    : [['clear', 55], ['cloudy', 22], ['storm', 23]];
  const sm = seasonNow, adj = table.map(([t, w]) => [t, w * (t === 'snow' ? (sm.winter * 1.6 + sm.spring * 0.6 + sm.fall * 0.5 + sm.summer * 0.05) : t === 'storm' ? (sm.summer * 1.8 + sm.spring * 0.6 + sm.fall * 0.6 + sm.winter * 0.2) : t === 'rain' ? (sm.spring * 1.6 + sm.fall * 1.1 + sm.summer * 0.6 + sm.winter * 0.4) : 1)]);
  if (sm.winter > 0.5 && (R === 'basin' || R === 'home')) adj.push(['snow', 30 * sm.winter]);
  const tot = adj.reduce((a, b) => a + b[1], 0);
  let r = Math.random() * tot; for (const [t, w] of adj) { r -= w; if (r <= 0) return (t === 'rain' && sm.winter > 0.6 && R !== 'redcanyon' && R !== 'silver') ? 'snow' : t; } return 'clear';
}
function updateWeather(dt) {
  const W = S.wx || (S.wx = { type: 'clear', t: 120 });
  W.t -= dt;
  if (W.t <= 0) { const prev = W.type; W.type = pickWeather(); W.t = rand(100, 220); if (W.type !== prev && W.type !== 'clear') toast(`Weather: ${WX_NAME[W.type].toLowerCase()} rolling in.`); }
  const precip = W.type === 'rain' || W.type === 'storm' || W.type === 'snow';
  // wind: drifts and veers slowly; storms blow hard. dir is where it blows TOWARD (radians, like headings)
  const WD = S.wind || (S.wind = { dir: rand(0, 6.28), spd: 2, to: 2, t: 0 });
  WD.t -= dt; if (WD.t <= 0) { WD.t = rand(8, 20); WD.to = (W.type === 'storm' ? rand(6, 11) : precip ? rand(3, 7) : rand(0.5, 5)); WD.turn = rand(-0.25, 0.25); }
  WD.spd = lerp(WD.spd, WD.to, Math.min(1, dt * 0.2)); WD.dir += (WD.turn || 0) * dt * 0.05;
  wx.k = lerp(wx.k, precip ? 1 : 0, Math.min(1, dt * 0.25));
  wx.c = lerp(wx.c, precip ? 1 : W.type === 'cloudy' ? 0.6 : 0, Math.min(1, dt * 0.25));
  const b = biome(S.p.x, S.p.z);
  if (W.type === 'snow' && b > (seasonNow.winter > 0.5 ? 0.27 : -0.15)) W.type = 'rain'; // walked or drove out of snow country
  wx.snowy = W.type === 'snow' || (precip && (b < -0.55 || (seasonNow.winter > 0.6 && b < 0.27)));
  // ground conditions: rain soaks the ground into mud, snowfall piles up fresh powder
  if (wx.k > 0.3 && !wx.snowy) S.wet = Math.min(1, S.wet + dt * wx.k * (W.type === 'storm' ? 0.02 : 0.012));
  else S.wet = Math.max(0, S.wet - dt * 0.0022 * (0.4 + dayK) * (b > 0.27 ? 2 : 1));
  if (wx.k > 0.3 && wx.snowy) S.snowExtra = Math.min(0.9, S.snowExtra + dt * wx.k * 0.0035);
  else S.snowExtra = Math.max(0, S.snowExtra - dt * 0.0011 * (0.3 + dayK));
  wx.decayT -= dt;
  if (wx.decayT <= 0) { // fresh snow slowly fills old tracks; rain softens old ruts
    wx.decayT = 3;
    if (wx.snowy && wx.k > 0.4) { for (const d of DEF.values()) d[0] = Math.max(0, d[0] - 0.04 * wx.k); surfGen++; }
  }
  const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  const wrap = (v, c, lo, hi) => { const span = hi - lo; let d = v - c; d = ((d - lo) % span + span) % span + lo; return c + d; };
  rainFx.visible = wx.k > 0.05 && !wx.snowy; snowFx.visible = wx.k > 0.05 && wx.snowy;
  if (rainFx.visible) {
    const n = Math.floor(RAIN_N * wx.k); rainGeo.setDrawRange(0, n * 2);
    const windX = W.type === 'storm' ? 0.35 : 0.1;
    for (let i = 0; i < n; i++) {
      const o = i * 6; let x = rainPos[o] + windX * 30 * dt, y = rainPos[o + 1] - 30 * dt, z = rainPos[o + 2];
      x = wrap(x, cx, -25, 25); y = wrap(y, cy, -12, 18); z = wrap(z, cz, -25, 25);
      rainPos[o] = x; rainPos[o + 1] = y; rainPos[o + 2] = z; rainPos[o + 3] = x - windX; rainPos[o + 4] = y + 0.9; rainPos[o + 5] = z;
    }
    rainGeo.attributes.position.needsUpdate = true;
  }
  if (snowFx.visible) {
    const n = Math.floor(SNOW_N * wx.k); snowGeo.setDrawRange(0, n);
    const tt = performance.now() / 1000;
    for (let i = 0; i < n; i++) {
      const o = i * 3;
      snowPos[o] = wrap(snowPos[o] + Math.sin(tt + i) * 0.8 * dt + 0.6 * dt, cx, -25, 25);
      snowPos[o + 1] = wrap(snowPos[o + 1] - 2.2 * dt, cy, -12, 18);
      snowPos[o + 2] = wrap(snowPos[o + 2] + Math.cos(tt * 0.7 + i) * 0.8 * dt, cz, -25, 25);
    }
    snowGeo.attributes.position.needsUpdate = true;
  }
  wx.flash = Math.max(0, wx.flash - dt * 3);
  if (W.type === 'storm' && wx.k > 0.6 && Math.random() < dt * 0.09) { wx.flash = 1; wx.thunder = rand(0.3, 6); wx.thunder0 = wx.thunder; if (HAZ) HAZ.lightning(); } // sound arrives ~3 s per km
  if (wx.thunder > 0) { wx.thunder -= dt; if (wx.thunder <= 0) sfx.thunder(clamp(1 - (wx.thunder0 - 0.3) / 4, 0, 1)); }
  sky.lerp(tmpC.setHex(dayK > 0.5 ? 0x6a7480 : 0x1a2028), wx.c * 0.65); scene.fog.color.copy(sky);
  // weather in the grade: overcast flattens and greys, storms close the distance in
  GP.haze.copy(sky); GP.hazeK += 0.006 * wx.k + 0.002 * wx.c; GP.sat *= 1 - 0.28 * wx.c; GP.contrast *= 1 - 0.06 * wx.c; GP.shaft *= 1 - wx.c; GP.bloom *= 1 - 0.3 * wx.c;
  if (wx.flash > 0) sky.lerp(tmpC.setHex(0xdde6ff), wx.flash * 0.6);
  scene.fog.far *= 1 - 0.82 * wx.k - 0.3 * wx.c; scene.fog.near *= 1 - 0.7 * wx.k;
  if (HAZ) HAZ.fog(scene, GP);
  sun.intensity *= 1 - 0.7 * wx.c;
  hemi.intensity += wx.flash * 3;
  clouds.material.color.setScalar(1 - wx.c * 0.55);
  if (AC && rainNode) rainNode.g.gain.value = lerp(rainNode.g.gain.value, wx.k * (wx.snowy ? 0.015 : 0.07), Math.min(1, dt * 2));
}

// ============================================================ camera
let headFollowT = 0, stepSide = 1;
function updateCamera(dt) {
  GP.speedK = 0;
  const look = I.lx || I.ly, mode = aimState();
  const slow = mode ? clamp(Math.pow(camera.fov / 70, 0.65), 0.12, 1) * 1.15 : 1;   // finer aim the further you zoom
  S.camYaw -= I.lx * slow; S.camPitch = clamp(S.camPitch - I.ly * slow, -1.35, 1.2);
  opticK = 0;
  if (mode || (fpView && !S.inTruck && !ragOn()) || S.onTower) return eyeCamera(dt, mode);
  if (fpView && S.inTruck && rig) return cabCamera(dt);
  if (rig && rig.cockpit && rig.cockpit.visible) { rig.cockpit.visible = false; for (const m of rig.shell) m.visible = true; }
  const aiming = false;
  let target, dist;
  if (S.inTruck && rig) {
    target = new THREE.Vector3(S.veh.x, rig.root.position.y + 2.2, S.veh.z); dist = CHASSIS[rig.id].cam;
    if (look) headFollowT = 1.5; else headFollowT -= dt;
    if (headFollowT <= 0 && Math.abs(VR.vf) > 1 && !iso()) S.camYaw += angDiff(S.camYaw, S.veh.h + Math.PI + (VR.vf < 0 ? Math.PI : 0)) * Math.min(1, dt * 2);
  } else if (S.onTower) { target = new THREE.Vector3(S.p.x, S.p.y + 1.7, S.p.z); dist = 0; }
  if (iso() && !S.onTower && !aiming) return isoCamera(dt);
  if (!target) {
    target = new THREE.Vector3(S.p.x, S.p.y + 2.1, S.p.z); dist = aiming ? 1.6 : 7;
    if (aiming) { target.x += Math.cos(S.camYaw) * 0.55; target.z += -Math.sin(S.camYaw) * 0.55; }
  }
  const cp = Math.cos(S.camPitch + kick), d = new THREE.Vector3(-Math.sin(S.camYaw) * cp, Math.sin(S.camPitch + kick), -Math.cos(S.camYaw) * cp);
  const pos = target.clone().addScaledVector(d, -dist);
  for (let k = 0; k < 6; k++) { const g = groundAt(pos.x, pos.z) + 0.5; if (pos.y >= g) break; pos.lerp(target, 0.3); }
  pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + 0.5);
  if (shake > 0) { pos.x += rand(-1, 1) * shake * 0.3; pos.y += rand(-1, 1) * shake * 0.3; shake = Math.max(0, shake - dt); }
  kick = Math.max(0, kick - dt * 0.4);
  camera.position.copy(pos);
  camera.lookAt(pos.clone().add(d));
  setFov(70, dt);
  player.visible = !S.inTruck;
  $('xhair').hidden = !(S.tool === 1 && !S.inTruck); $('xhair').className = ''; $('opticw').hidden = true; $('zoomui').hidden = true; $('rangeui').hidden = true;
}
function setFov(f, dt) { if (Math.abs(camera.fov - f) > 0.02) { camera.fov = Math.abs(camera.fov - f) < 0.3 ? f : lerp(camera.fov, f, Math.min(1, dt * 14)); camera.updateProjectionMatrix(); } }

// ============================================================ optics: first person, binoculars, rifle scopes
const OPTICS = {
  iron: { kind: 'scope', name: 'Iron sights', z: [1.35], price: 0, ret: 'iron', desc: 'Open sights: a wide, fast view for close shots in timber.' },
  s4: { kind: 'scope', name: 'Fixed 4× hunting scope', z: [4], price: 0, ret: 'duplex', desc: 'A plain duplex reticle. Good to about 200 m.' },
  s39: { kind: 'scope', name: '3–9×40 variable scope', z: [3, 5, 7, 9], price: 380, ret: 'duplex', desc: 'Zoom out to find the animal, in to place the shot.' },
  s416: { kind: 'scope', name: '4–16×50 long-range scope', z: [4, 8, 12, 16], price: 950, ret: 'mil', range: true, desc: 'Lit mil-dot reticle with a laser rangefinder and holdover readout for drop and wind.' },
  b8: { kind: 'binos', name: '8×42 binoculars', z: [8], price: 0, desc: 'Name what you are looking at: species, buck or doe.' },
  b12: { kind: 'binos', name: '12×50 binoculars', z: [12], price: 320, desc: 'More reach for glassing open country.' },
  brf: { kind: 'binos', name: '10×42 rangefinding binoculars', z: [6, 10], price: 680, range: true, judge: true, desc: 'Laser range and a field-judged trophy score before you commit to a stalk.' },
};
const scopeId = () => gun().scope ? S.optics.scope : 'iron'; // lever guns, shotguns, the muzzleloader and the revolver use open sights
const cur = kind => OPTICS[kind === 'scope' ? scopeId() : S.optics.binos];
const curZoom = kind => { const O = cur(kind), id = kind === 'scope' ? scopeId() : S.optics.binos; return (kind === 'scope' && gun().pistol ? 0.9 : 1) * O.z[clamp(S.optics.zi[id] ?? 0, 0, O.z.length - 1)]; };
// What you are looking through right now: '' (nothing), 'scope' (the rifle) or 'binos' (hands, or on a lookout).
function aimState() {
  if (!playing || S.inTruck || !I.aim || swimming) return '';
  if (S.onTower) return 'binos';
  return S.tool === 1 ? 'scope' : S.tool === 0 ? 'binos' : '';
}
function opticZoom(dir) {
  const kind = aimState(); if (!kind) return;
  const id = kind === 'scope' ? scopeId() : S.optics.binos, O = OPTICS[id], i = clamp((S.optics.zi[id] ?? 0) + dir, 0, O.z.length - 1);
  if (i !== (S.optics.zi[id] ?? 0)) { S.optics.zi[id] = i; sfx.click(); }
}
function toggleView() {
  fpView = !fpView; sfx.click();
  toast(fpView ? (S.inTruck ? "Driver's seat view. Press View again to go back." : 'First person. Press View again to go back.') : settings.cam === 'chase' ? 'Over-the-shoulder view.' : 'Overhead view.');
  if (fpView && iso() === false) S.camPitch = clamp(S.camPitch, -0.5, 0.4);
}
// Breathing and heartbeat move the glass. Running makes it worse; Shift (L3, Run) holds your breath for a few seconds.
const steady = { hr: 0, breath: 1, hold: false, t: 0, sx: 0, sy: 0 };
let fpBob = 0;
function eyeCamera(dt, mode) {
  const p = S.p, moving = Math.hypot(I.mx, I.my) > 0.1 && !mode;
  steady.hr = clamp(steady.hr + ((I.sprint && !mode && moving) ? dt * 0.25 : -dt * 0.06), 0, 1);
  steady.hold = !!mode && I.sprint && steady.breath > 0;
  steady.breath = clamp(steady.breath + (steady.hold ? -dt / 5 : dt / 7 * (CAR ? CAR.mods.swaySettle : 1)), 0, 1);
  steady.t += dt * (1 + steady.hr * 1.5);
  const zoom = mode ? curZoom(mode) : 1, amp = !mode ? 0 : (steady.hold ? 0.06 : steady.breath < 0.05 ? 1.6 : 0.45 + steady.hr) * (mode === 'binos' ? 0.0016 : 0.0022) * (0.35 + 0.65 * Math.min(1, zoom / 6)) * (CAR ? CAR.mods.sway : 1) * (SV ? SV.fx.sway : 1);
  steady.sx = (Math.sin(steady.t * 0.9) + Math.sin(steady.t * 2.3 + 1) * 0.4) * amp;
  steady.sy = (Math.sin(steady.t * 1.3 + 2) * 0.8 + Math.sin(steady.t * 0.5) * 0.6 + (mode ? Math.sin(steady.t * 7) * steady.hr * 0.3 : 0)) * amp;
  if (moving && !S.onTower) fpBob += dt * (I.sprint ? 11 : 7.5); else fpBob *= 0.9;
  const eyeH = S.onTower ? 1.7 : swimming ? 0.25 : 1.62 * ((S.look && S.look.height) || 1);
  const pos = new THREE.Vector3(p.x, p.y + eyeH + Math.abs(Math.sin(fpBob)) * 0.045, p.z);
  if (!S.onTower) { pos.x += -Math.sin(S.camYaw) * 0.12; pos.z += -Math.cos(S.camYaw) * 0.12; }   // eyes sit ahead of the neck
  if (shake > 0) { pos.x += rand(-1, 1) * shake * 0.15; pos.y += rand(-1, 1) * shake * 0.15; shake = Math.max(0, shake - dt); }
  kick = Math.max(0, kick - dt * 0.4);
  const yaw = S.camYaw + steady.sx + Math.sin(fpBob * 0.5) * 0.004, pitch = S.camPitch + kick * (mode === 'scope' ? 3 : 1) + steady.sy;
  const cp = Math.cos(pitch), d = new THREE.Vector3(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
  camera.position.copy(pos); camera.lookAt(pos.clone().add(d));
  setFov(mode ? 70 / zoom : 75, dt); opticK = mode ? zoom : 0;
  player.visible = false;
  // overlays
  const O = mode ? cur(mode) : null;
  $('xhair').hidden = !!mode || S.onTower; $('xhair').className = 'dot';
  $('opticw').hidden = !mode; const op = $('optic');
  if (mode) op.setAttribute('class', mode === 'binos' ? 'binos' + (O.range ? ' rf' : '') : O.ret === 'iron' ? 'iron' : 'scope ' + O.ret);
  const zu = $('zoomui'); zu.hidden = !mode || O.z.length < 2;
  if (!zu.hidden) $('zoomv').textContent = `${zoom}×`;
}
function cabCamera(dt) {
  const meta = RIGS[rig.id], r = rig.root;
  if (!rig.cockpit) rig.cockpit = buildCockpit(meta);
  rig.cockpit.visible = true; for (const m of rig.shell) m.visible = false;   // the solid body shell would wall in the camera
  rig.cockpit.userData.wheel.rotation.z = -VR.steer * 2.4;
  const eye = new THREE.Vector3(meta.width * 0.2, meta.hood[1] + 0.78, meta.hood[2] - 0.75);
  r.updateMatrixWorld(); eye.applyMatrix4(r.matrixWorld);
  const f = new THREE.Vector3(0, 0, 1).applyQuaternion(r.quaternion);
  if (I.lx || I.ly) headFollowT = 1.5; else headFollowT -= dt;
  if (headFollowT <= 0) { S.camYaw += angDiff(S.camYaw, S.veh.h + Math.PI) * Math.min(1, dt * 3); S.camPitch = lerp(S.camPitch, -0.08, Math.min(1, dt * 3)); }
  const cp = Math.cos(S.camPitch), d = new THREE.Vector3(-Math.sin(S.camYaw) * cp, Math.sin(S.camPitch) + f.y, -Math.cos(S.camYaw) * cp);
  if (shake > 0) { eye.x += rand(-1, 1) * shake * 0.08; eye.y += rand(-1, 1) * shake * 0.08; shake = Math.max(0, shake - dt); }
  camera.position.copy(eye); camera.up.set(0, 1, 0).applyQuaternion(r.quaternion); camera.lookAt(eye.clone().add(d)); camera.up.set(0, 1, 0);
  setFov(72, dt);
  player.visible = false; $('xhair').hidden = true; $('opticw').hidden = true; $('zoomui').hidden = true;
}
// A dash, A-pillars and a steering wheel so the driver's seat reads as a cab
function buildCockpit(meta) {
  const g = new THREE.Group(), dark = new THREE.MeshLambertMaterial({ color: 0x1d1f1e }), pm = rig.paintMat || dark;
  const w = meta.width * 0.86, hz = meta.hood[2], hy = meta.hood[1];
  const dash = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, 0.45), dark); dash.position.set(0, hy + 0.2, hz - 0.12); g.add(dash);
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.04, 0.5), new THREE.MeshLambertMaterial({ color: 0x2b2a27 })); top.position.set(0, hy + 0.32, hz - 0.1); g.add(top);
  for (const sx of [-1, 1]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.95, 0.09), pm); pil.position.set(sx * w * 0.5, hy + 0.78, hz + 0.1); pil.rotation.x = -0.42; g.add(pil);
  }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.12), pm); rail.position.set(0, hy + 1.22, hz - 0.12); g.add(rail);
  const liner = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 1.8), new THREE.MeshLambertMaterial({ color: 0x4a463e })); liner.position.set(0, hy + 1.28, hz - 1.0); g.add(liner);
  for (const sx of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 1.95), pm); door.position.set(sx * w * 0.5, hy + 0.02, hz - 1.05); g.add(door);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 1.95), dark); cap.position.set(sx * (w * 0.5 - 0.04), hy + 0.34, hz - 1.05); g.add(cap);
    const bp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.14), pm); bp.position.set(sx * w * 0.5, hy + 0.8, hz - 2.0); g.add(bp);
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.24), dark); mir.position.set(sx * (w * 0.5 + 0.16), hy + 0.48, hz - 0.05); g.add(mir);
  }
  const rv = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.03), dark); rv.position.set(0, hy + 1.16, hz - 0.22); g.add(rv);
  const wheel = new THREE.Group(); wheel.position.set(meta.width * 0.2, hy + 0.42, hz - 0.42); wheel.rotation.x = -0.45;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 6, 22), dark); wheel.add(rim);
  for (const a of [0, 2.1, 4.2]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.02), dark); sp.position.set(Math.sin(a) * 0.09, Math.cos(a) * 0.09, 0); sp.rotation.z = -a; wheel.add(sp); }
  g.add(wheel); g.userData.wheel = wheel;
  const gauges = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.1), new THREE.MeshBasicMaterial({ color: 0xffb057 })); gauges.position.set(meta.width * 0.2, hy + 0.315, hz - 0.33); gauges.rotation.x = -Math.PI / 2 + 0.5; g.add(gauges);
  rig.root.add(g); return g;
}
// Overhead chase view: a high, fixed-angle camera that trails the action and looks ahead of a moving rig.
// Mouse / right stick / dragging spins it around; it never dips behind hills.
const isoCam = { t: null, lead: new THREE.Vector3(), dist: 24 };
const isoRay = new THREE.Raycaster(), isoTmp = new THREE.Vector3();
let camDbg = 0;
function isoCamera(dt) {
  const driving = S.inTruck && rig;
  const fx = Math.sin(S.veh.h), fz = Math.cos(S.veh.h);
  const goal = driving ? new THREE.Vector3(S.veh.x, rig.root.position.y + 0.8, S.veh.z) : new THREE.Vector3(S.p.x, S.p.y + 0.9, S.p.z);
  const leadGoal = driving ? new THREE.Vector3(fx * VR.vf * 0.7, 0, fz * VR.vf * 0.7) : new THREE.Vector3();
  isoCam.lead.lerp(leadGoal, 1 - Math.exp(-dt * 1.5));
  goal.add(isoCam.lead);
  // arriving somewhere new: start high and wide and settle in over a couple of seconds
  if (!isoCam.t || isoCam.t.distanceTo(goal) > 40) { isoCam.t = goal.clone(); isoCam.v = new THREE.Vector3(); isoCam.intro = 1; isoCam.dist = 0; isoCam.occ = undefined; }
  // critically damped spring: no lag-then-snap, no overshoot, the same at any frame rate
  const wN = driving ? 4.2 : 6, ex = isoCam.t.clone().sub(goal), dv = isoCam.v || (isoCam.v = new THREE.Vector3());
  const acc = ex.multiplyScalar(-wN * wN).addScaledVector(dv, -2 * wN); dv.addScaledVector(acc, Math.min(dt, 0.05)); isoCam.t.addScaledVector(dv, Math.min(dt, 0.05));
  isoCam.intro = Math.max(0, (isoCam.intro || 0) - dt * 0.55); const ease = isoCam.intro * isoCam.intro * (3 - 2 * isoCam.intro);
  const spd = driving ? Math.abs(VR.vf) : 0;
  const want = (camDbg || (driving ? 24 + CHASSIS[rig.id].cam * 0.6 + Math.min(10, spd * 0.5) : 18)) * (1 + ease * 0.9);
  // drag up/down (or the right stick) to tip the camera from straight overhead down to the horizon and on up to the sky.
  // Past about 30° the camera swings in low behind you (lowK), widens its lens, and finally looks up over your head.
  S.isoPitch = clamp((S.isoPitch ?? -0.86) + I.ly * 0.8, -1.15, 0.45);
  const lowK = smooth(clamp((S.isoPitch + 0.55) / 0.5, 0, 1));
  const wantD = want * lerp(1, driving ? 0.5 : 0.36, lowK);
  isoCam.dist = isoCam.dist ? lerp(isoCam.dist, wantD, 1 - Math.exp(-dt * (lowK > 0 ? 4 : 1.5))) : wantD;
  const pitch = S.isoPitch + kick - ease * 0.25, orbit = Math.min(pitch, 0.2); // the camera sinks to just below head height; past that only the view tilts, keeping you in the bottom of the frame
  const dir = p => { const c = Math.cos(p); return new THREE.Vector3(-Math.sin(S.camYaw) * c, Math.sin(p), -Math.cos(S.camYaw) * c); };
  const d = dir(orbit), aimAt = isoCam.t.clone(); aimAt.y += lowK * (driving ? 1.4 : 0.9);
  let camD = isoCam.dist;
  // low and close, a parked truck or a wall can come between you and the camera: pull in in front of it
  if (lowK > 0.05) {
    const hits = [];
    if (rig && !driving) hits.push(rig.root);
    for (const g of BLDS) if (Math.hypot(g.position.x - aimAt.x, g.position.z - aimAt.z) < camD + 25) hits.push(g);
    if (hits.length) {
      // two rays, from head height and from the waist, so a low tailgate counts as well as a roof
      isoRay.set(aimAt, isoTmp.copy(d).negate()); isoRay.far = camD;
      let h = isoRay.intersectObjects(hits, true).find(o => o.object.visible !== false && o.distance > 0.4);
      if (h) camD = Math.max(1.4, h.distance - 0.5);
      const waist = isoCam.t, cpos = aimAt.clone().addScaledVector(d, -camD), wd = cpos.sub(waist), wl = wd.length();
      isoRay.set(waist, wd.normalize()); isoRay.far = wl;
      h = isoRay.intersectObjects(hits, true).find(o => o.object.visible !== false && o.distance > 0.4);
      if (h) camD = Math.max(1.4, camD * (h.distance - 0.5) / wl);
    }
  }
  isoCam.occ = camD < (isoCam.occ ?? camD) ? camD : lerp(isoCam.occ ?? camD, camD, 1 - Math.exp(-dt * 2.5));   // snap in, ease back out
  const pos = aimAt.clone().addScaledVector(d, -isoCam.occ);
  pos.y = Math.max(pos.y, groundAt(pos.x, pos.z) + lerp(3, 1.2, lowK));
  // shake is 'trauma': squared, smooth noise in position and roll, decaying fast
  const tr = Math.min(1, shake * 2.2) ** 2, st = WORLD_U.uTime.value * 22;
  if (tr > 0) { pos.x += Math.sin(st * 1.13) * Math.sin(st * 0.37 + 1) * tr * 0.7; pos.y += Math.sin(st * 0.91 + 2) * tr * 0.5; pos.z += Math.sin(st * 1.31 + 4) * Math.sin(st * 0.23) * tr * 0.7; shake = Math.max(0, shake - dt * 0.9); }
  kick = Math.max(0, kick - dt * 0.4);
  camera.position.copy(pos);
  // never look up so far that you leave the frame: keep the player in the lower part of the picture
  const toP = Math.atan2(isoCam.t.y - pos.y, Math.hypot(isoCam.t.x - pos.x, isoCam.t.z - pos.z));
  const viewP = lowK > 0 ? Math.min(pitch, toP + THREE.MathUtils.degToRad(camera.fov / 2) * 0.62) : pitch;
  camera.lookAt(lowK > 0 ? pos.clone().add(dir(viewP)) : isoCam.t);
  // lean into turns and widen at speed, so pace and cornering read from above
  const yr = driving ? angDiff(isoCam.ph ?? S.veh.h, S.veh.h) / Math.max(dt, 1e-3) : 0; isoCam.ph = S.veh.h;
  isoCam.roll = lerp(isoCam.roll || 0, clamp(yr * spd * 0.0035, -0.05, 0.05), 1 - Math.exp(-dt * 3));
  camera.rotateZ(isoCam.roll + (tr > 0 ? Math.sin(st * 0.77 + 3) * tr * 0.025 : 0));
  GP.speedK = clamp((spd - 12) / 18, 0, 1);
  CUT_U.value = driving ? rig.root.position.y + 3.4 : S.p.y + 2.4;
  const fovW = lerp(36, 58, lowK) + GP.speedK * 6;
  if (Math.abs(camera.fov - fovW) > 0.05) { camera.fov = lerp(camera.fov, fovW, 1 - Math.exp(-dt * (fovW > camera.fov ? 2 : 4))); camera.updateProjectionMatrix(); }
  player.visible = !S.inTruck;
  $('xhair').hidden = true; $('opticw').hidden = true; $('zoomui').hidden = true; $('rangeui').hidden = true;
}

// ============================================================ HUD
const mini = $('mini'), mg = mini.getContext('2d'), miniBase = document.createElement('canvas');
miniBase.width = miniBase.height = 96; const mbg = miniBase.getContext('2d');
let miniAt = { x: 1e9, z: 1e9 }, miniT = 0;
function tileRGB(i, j) {
  const h = colH(i, j);
  if (h < WATER) return h < WATER - 2 ? 0x1f5a85 : 0x2f74a3;
  const b = cellBiome(i, j);
  if (saltK(i, j) > 0.55) return 0xe8e6dc;
  if (h <= WATER + 1) return b > 0.27 ? 0xd49a5c : 0xcdb87e;
  if (snowStatic(i + 0.5, j + 0.5, h) > 0.15) return 0xe6ecee;
  const sc = sceneryAt(i, j, h);
  const tr = sc && TREE_H[sc.t] > 2.5 ? sc.t : '';
  if (roadAt(i, j) < 1.5) return b > 0.27 ? 0xb87a4e : 0x9a8262;
  if (b > 0.27) { if (tr) return 0x4a6a50; return h >= 16 ? (Math.floor(h / 30) % 2 ? 0xa84a26 : 0xc0602f) : 0xd9a066; }
  if (h >= (b < -0.25 ? 150 : 85) && b <= 0.27) return 0x7d7f82;
  if (b > -0.25) return tr ? 0x4a6a50 : ((150 + (Math.floor(h) % 3) * 6) << 16) | ((150 + (Math.floor(h) % 3) * 4) << 8) | 100;
  if (tr.startsWith('aspen')) return tr.startsWith('aspen_gold') ? 0xc8a03a : 0x7a9e3c;
  if (tr) return 0x264b2d;
  const shade = Math.min(1, (h - 4) / 150);
  return ((80 + shade * 40) << 16) | ((125 + shade * 20) << 8) | (56 + shade * 20);
}
function drawMini(dt) {
  const fx = S.p.x, fz = S.p.z;
  miniT -= dt;
  if (Math.hypot(fx - miniAt.x, fz - miniAt.z) > 6 && miniT <= 0) {
    miniAt = { x: Math.round(fx / 2) * 2, z: Math.round(fz / 2) * 2 }; miniT = 0.4;
    const img = mbg.createImageData(96, 96);
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
      const c = tileRGB(Math.floor(miniAt.x + (x - 48) * 2), Math.floor(miniAt.z + (y - 48) * 2)), o = (y * 96 + x) * 4;
      img.data[o] = c >> 16; img.data[o + 1] = (c >> 8) & 255; img.data[o + 2] = c & 255; img.data[o + 3] = 255;
    }
    mbg.putImageData(img, 0, 0);
  }
  mg.drawImage(miniBase, 0, 0);
  const toM = (x, z) => [48 + (x - miniAt.x) / 2, 48 + (z - miniAt.z) / 2];
  const dot = (x, z, c, s = 3) => { const [a, b] = toM(x, z); if (a < -2 || b < -2 || a > 98 || b > 98) return; mg.fillStyle = '#000'; mg.fillRect(a - s / 2 - 1, b - s / 2 - 1, s + 2, s + 2); mg.fillStyle = c; mg.fillRect(a - s / 2, b - s / 2, s, s); };
  for (const A of AREAS) if (S.found[A.id]) dot(A.x, A.z, A.kind === 'cache' && S.opened[A.id] ? '#8a8a8a' : '#ff7a1a', 4);
  if (S.camp) dot(S.camp.x, S.camp.z, '#ffd34d', 3);
  if (performance.now() < spotUntil) for (const a of animals) if (a.state !== 'dead') dot(a.x, a.z, '#f3e6c4', 2);
  for (const a of animals) if (a.state === 'dead') dot(a.x, a.z, '#c0302a', 2);
  if (!S.inTruck) dot(S.veh.x, S.veh.z, '#c49a5a', 4);
  for (const m of allMarkers()) { if (m.r) { const [a, b] = toM(m.x, m.z); mg.strokeStyle = m.c; mg.lineWidth = 1; mg.beginPath(); mg.arc(a, b, m.r / 2, 0, 6.283); mg.stroke(); } dot(m.x, m.z, m.c, 4); }
  if (DOGS && DOGS.a && !S.inTruck) dot(DOGS.a.x, DOGS.a.z, '#d8b070', 3);
  if (CAR && CAR.mods.bloodMap) for (const a of animals) if (a.wound && a.state !== 'dead') dot(a.x, a.z, '#ff4040', 2);
  const [px, py] = toM(fx, fz);
  mg.save(); mg.translate(px, py); mg.rotate(-S.camYaw); mg.fillStyle = '#ff3030';
  mg.beginPath(); mg.moveTo(0, -5); mg.lineTo(3.5, 3); mg.lineTo(-3.5, 3); mg.closePath(); mg.fill(); mg.restore();
}
function drawCompass() {
  const strip = $('cstrip'), W = strip.clientWidth || 300;
  const bearing = ((Math.atan2(-Math.sin(S.camYaw), Math.cos(S.camYaw) * 1) * 180 / Math.PI) + 360) % 360;
  const items = [];
  const put = (deg, label, cls) => { const dd = ((deg - bearing + 540) % 360) - 180; if (Math.abs(dd) > 95) return; items.push(`<span class="${cls}" style="left:${W / 2 + dd / 190 * W}px">${label}</span>`); };
  [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]].forEach(([l, d]) => put(d, l, l.length === 1 ? '' : 'tick'));
  const brg = (x, z) => (Math.atan2(x - S.p.x, -(z - S.p.z)) * 180 / Math.PI + 360) % 360;
  for (const A of AREAS) if (S.found[A.id] && !(A.kind === 'cache' && S.opened[A.id]) && Math.hypot(A.x - S.p.x, A.z - S.p.z) < 400) put(brg(A.x, A.z), '◆', 'poi');
  if (!S.inTruck && Math.hypot(S.veh.x - S.p.x, S.veh.z - S.p.z) > 12) put(brg(S.veh.x, S.veh.z), '▣', 'poi');
  if (S.camp) put(brg(S.camp.x, S.camp.z), '▲', 'poi');
  for (const m of allMarkers()) { const dd = Math.hypot(m.x - S.p.x, m.z - S.p.z); if (dd > 6) put(brg(m.x, m.z), `<i style="color:${m.c}">●</i><small>${Math.round(dd)} m</small>`, 'mk'); }
  strip.innerHTML = items.join('');
}
let hudT = 0, lastRegion = null;
function updateHUD(dt) {
  hudT -= dt;
  drawMini(dt);
  if (hudT > 0) return;
  hudT = 0.12;
  const h = Math.floor(S.time), m = Math.floor((S.time - h) * 60);
  $('day').textContent = CAR ? CAR.dateStr() : 'Day ' + S.day;
  $('time').textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  const R = regionAt(S.p.x, S.p.z);
  $('wx').textContent = `${SV ? Math.round(SV.amb) + '°C · ' : ''}${WX_NAME[(S.wx || {}).type || 'clear']}${wx.snowy && wx.k > 0.3 && S.wx.type !== 'snow' ? ' → snow' : ''}${flood > 0.15 && R.bio > 0.3 ? ' · Flash flood' : ''}${S.soaked > 0.3 ? ' · Soaked' : ''} · ${R.name}`;
  $('cash').textContent = money(S.cash);
  $('hunger').firstElementChild.style.width = S.hunger + '%';
  $('warm').firstElementChild.style.width = S.warmth + '%';
  $('hunger').classList.toggle('low', S.hunger < 20); $('warm').classList.toggle('low', S.warmth < 20);
  hudBody();
  const c = cfg();
  $('fuel').firstElementChild.style.width = (rig ? c.fuel / rig.spec.tank * 100 : 0) + '%';
  $('fuelrow').style.opacity = S.inTruck || Math.hypot(S.veh.x - S.p.x, S.veh.z - S.p.z) < 8 ? 1 : 0.45;
  const am = $('ammo'); am.hidden = S.tool !== 1 || S.inTruck;
  am.textContent = reloadT > 0 ? `Loading… ${magN()}/${gun().mag}` : `${magN()}/${gun().mag} · ${ammoN()}`;
  drawCompass();
  // vehicle panel
  const vh = $('vhud'); vh.hidden = !S.inTruck;
  if (S.inTruck && rig) {
    const sp = rig.spec;
    $('vspeed').textContent = Math.round(Math.abs(VR.vf) * 3.6) + ' km/h';
    $('vgear').textContent = c.low ? '4LO' : '4HI';
    $('vgear').className = c.low ? 'on' : '';
    $('vlock').textContent = sp.lockers ? (c.lock ? (sp.lockers === 2 ? 'F+R LOCKED' : 'REAR LOCKED') : 'OPEN DIFFS') : 'OPEN DIFFS';
    $('vlock').className = sp.lockers && c.lock ? 'on' : '';
    $('vgrip').firstElementChild.style.width = clamp(VR.grip / 1.15 * 100, 0, 100) + '%';
    $('vsurf').textContent = VR.surf;
    const st = $('vstatus'); st.textContent = VR.status; st.hidden = !VR.status;
    $('vhint').textContent = `${keyName('winch')} winch · ${keyName('low')} low range · ${keyName('lock')} lockers`;
  }
  document.body.classList.toggle('driving', !!S.inTruck);
  const aimingNow = !!aimState(); if (document.body.classList.contains('aiming') !== aimingNow) document.body.classList.toggle('aiming', aimingNow); // no glass blur over the glass
  if (S.inTruck) {
    const dl = $('dtog'), cc = cfg(), sp2 = rig && rig.spec;
    dl.querySelector('[data-d=low]').classList.toggle('on', !!cc.low);
    const lk = dl.querySelector('[data-d=lock]'); lk.hidden = !(sp2 && sp2.lockers); lk.classList.toggle('on', !!cc.lock);
    const wn = dl.querySelector('[data-d=winch]'); wn.hidden = !(sp2 && sp2.winch);
    const o0 = interactions()[0]; $('dexit').textContent = o0 && o0.label !== 'Get out' ? o0.label.split(' ').slice(0, 2).join(' ') : 'Exit';
  }
  // touch labels in a vehicle
  document.querySelectorAll('#tbtns button').forEach(b => { const t = b.dataset.t, alt = S.inTruck && TRUCK_ALT[t]; b.textContent = alt ? alt[0].toUpperCase() + alt.slice(1) : b.dataset.label || (b.dataset.label = b.textContent); });
  const opts = interactions(), pr = $('prompt');
  if (opts.length && fish.state === 'idle') { pr.hidden = false; pr.innerHTML = `<kbd>${keyName('interact')}</kbd>`; pr.append(opts[0].label); }
  else pr.hidden = true;
  $('hotbar').style.visibility = S.inTruck || S.onTower ? 'hidden' : ''; // '' leaves menus free to hide it in CSS
  if (R !== lastRegion) { if (lastRegion) showBanner(R); lastRegion = R; if (!S.regions[R.id]) { S.regions[R.id] = true; mapDirty = true; } }
}

// ============================================================ panels
let panelTab = 'pack';
const panelOpen = () => !!(PHN && PHN.on) || !!(DLG && DLG.on) || !$('panel').hidden || !$('bigmap').hidden || !$('world').hidden || !!(MG && MG.on);
function openPanel(tab) {
  panelTab = tab || panelTab; $('panel').hidden = false; renderPanel();
  $('pclose').textContent = playing ? 'Back to the trail' : 'Back'; $('pchar').hidden = $('pquit').hidden = !playing;
  $('pnote').textContent = playing ? `${S.look.name} · Day ${S.day}` : 'Settings';
  if (document.pointerLockElement) { pauseGuard = true; document.exitPointerLock(); setTimeout(() => pauseGuard = false, 100); }
}
function closePanels() { $('panel').hidden = true; $('bigmap').hidden = true; if (worldMode !== 'start') closeWorld(); save(); }
$('pclose').addEventListener('click', closePanels);
$('bigmap').addEventListener('pointerdown', closePanels);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nearOutpost = () => AREAS.find(A => A.kind === 'outpost' && Math.hypot(S.p.x - A.x, S.p.z - A.z) < 14);
const nearGarage = () => AREAS.find(A => A.garage && Math.hypot(S.p.x - A.x - 15, S.p.z - A.z) < 18);
function tabsFor() {
  const t = [['pack', 'Pack'], ['log', 'Log'], ['guide', 'Field guide'], ['places', 'Places']];
  if (rig && (S.inTruck || Math.hypot(S.p.x - S.veh.x, S.p.z - S.veh.z) < rig.half + 6)) t.push(['rig', 'Rig']);
  if (nearOutpost()) t.push(['trade', 'Trade']);
  t.push(['ranger', 'Ranger'], ['skills', 'Skills'], ['records', 'Records']);
  if (S.dog || nearKennel()) t.push(['dog', 'Dog']);
  t.push(['guns', 'Guns'], ['optics', 'Optics'], ['trophies', 'Trophies'], ['album', 'Album'], ['friends', 'Friends']);
  t.push(['controls', 'Controls'], ['settings', 'Settings']);
  return t;
}
const PRICES = { hide: 60, antler: 160, meat: 22, fishKg: 14, silver: 650 };
function renderPanel() {
  const tabs = tabsFor();
  if (!tabs.some(t => t[0] === panelTab)) panelTab = 'pack';
  $('ptabs').innerHTML = tabs.map(([id, n]) => `<button class="${panelTab === id ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('') + `<span class="cashtag">${money(S.cash)}</span>`;
  $('ptabs').querySelectorAll('button').forEach(b => b.addEventListener('click', () => { panelTab = b.dataset.tab; renderPanel(); }));
  const inv = S.inv, body = $('pbody');
  const it = (icon, name, n, sub) => `<div class="item">${iconHTML(icon)}<div><b>${esc(name)} × ${n}</b><small>${esc(sub)}</small></div></div>`;
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = () => { fn(); renderPanel(); }; };
  if (renderNewTab(panelTab, body)) return;
  if (panelTab === 'pack') {
    const fishList = inv.fish.map(f => `${FISH.find(x => x.id === f.sp).name} ${f.kg.toFixed(2)} kg`).join(', ');
    body.innerHTML = `<h3>Food</h3><div class="grid">
      ${it('meat', 'Raw meat', inv.venison, 'Cook at a campfire')}${it('cooked', 'Game steak', inv.cookedVenison, '+35 food')}
      ${it('fish', 'Raw fish', inv.fish.length, fishList || 'Catch some at a lake')}${it('fish', 'Grilled fish', inv.cookedFish, '+22 food')}</div>
      <div class="row"><button class="btn hot" id="aEat">Eat best meal</button></div>${packBodyHTML()}
      <h3>Gear</h3><div class="grid">${it('rifle', gun().name, magN() + ammoN(), `${magN()} loaded, ${ammoN()} spare`)}${it('can', 'Jerry cans', inv.jerry, `Fuel ${Math.round(cfg().fuel)} of ${Math.round(rig.spec.tank)}`)}</div>
      <div class="row"><button class="btn" id="aJerry">Refuel rig from a jerry can</button></div>
      <h3>Trophies (sell at any counter)</h3><div class="grid">${it('hide', 'Hides', inv.hides, money(PRICES.hide) + ' each')}${it('antler', 'Antlers & horns', inv.antlers, money(PRICES.antler) + ' each')}${it('gold', 'Silver nuggets', inv.gold, money(PRICES.silver) + ' each')}</div>`;
    paintIcons(body); on('aEat', eat); on('aJerry', useJerry);
  } else if (panelTab === 'log') {
    const rows = FISH.map(f => { const L = S.log.fish[f.id]; return `<tr><td>${f.name}</td><td>${L ? L.n : 0}</td><td>${L ? L.best.toFixed(2) + ' kg' : '—'}</td></tr>`; }).join('');
    const acc = S.log.shots ? Math.round(S.log.hits / S.log.shots * 100) + '%' : '—';
    body.innerHTML = `<h3>Hunting</h3><table><tr><th>Mule deer</th><th>Elk</th><th>Bighorn</th><th>Shots</th><th>Accuracy</th></tr><tr><td>${S.log.deer}</td><td>${S.log.elk}</td><td>${S.log.bighorn || 0}</td><td>${S.log.shots}</td><td>${acc}</td></tr></table><table><tr><th>Clean kills</th><th>Wounded</th><th>Tracked &amp; recovered</th><th>Lost</th></tr><tr><td>${S.log.clean || 0}</td><td>${S.log.wounded || 0}</td><td>${S.log.tracked || 0}</td><td>${S.log.lost || 0}</td></tr></table>
      <h3>Fishing</h3><table><tr><th>Species</th><th>Caught</th><th>Biggest</th></tr>${rows}</table>
      <h3>Overland</h3><p>${S.log.km.toFixed(2)} km driven · ${S.log.recoveries} times stuck · Day ${S.day}</p>`;
  } else if (panelTab === 'guide') {
    const seen = S.log.seen || {}, rid = regionAt(S.p.x, S.p.z).id, R = REGIONS.find(r => r.id === rid);
    const list = FSPECIES.slice().sort((a, b) => (b.r[rid] || 0) - (a.r[rid] || 0) || (seen[b.id] ? 1 : 0) - (seen[a.id] ? 1 : 0));
    const WHEN = { day: 'Daytime', night: 'Night', dusk: 'Dusk', crep: 'Dawn, dusk & night', warm: 'Warm days', any: 'Any time' };
    const here = list.filter(s => s.r[rid]), seenHere = here.filter(s => seen[s.id]).length;
    body.innerHTML = `<h3>Field guide · ${Object.keys(seen).length} of ${FSPECIES.length} species</h3><p class="note">${esc(R.name)}: ${seenHere} of ${here.length} species found here. Get close, or glass them with ${esc(keyName('aim'))}, to add them.</p>
      <div class="guide">${list.map(sp => { const s = seen[sp.id], h = sp.r[rid]; return `<div class="gcard${s ? '' : ' unseen'}${h ? ' here' : ''}"><b>${s ? esc(sp.name) : '? ? ?'}</b><small>${s ? `<i>${esc(sp.sci)}</i> · ` : ''}${sp.cls}${h ? ' · lives here' : ''}</small>${s ? `<p>${esc(sp.fact)}</p><div class="gtags"><span>${sp.prot ? 'Protected' : sp.game ? 'Game' : 'Wildlife'}</span><span>${WHEN[sp.t]}</span>${sp.danger ? '<span class="warn">Keep your distance</span>' : ''}</div>` : ''}</div>`; }).join('')}</div>`;
  } else if (panelTab === 'optics') {
    const shopOk = nearOutpost() || (HOME.A && regionAt(S.p.x, S.p.z).id === 'home');
    const card = id => { const O = OPTICS[id], own = S.optics.own[id], on = S.optics[O.kind] === id;
      return `<div class="optic${on ? ' on' : ''}"><div><b>${esc(O.name)}</b><small>${esc(O.desc)}</small><small class="zl">${O.z.map(z => z + '×').join(' / ')}${O.range ? ' · rangefinder' : ''}${O.judge ? ' · trophy judging' : ''}</small></div>
        ${on ? '<span class="tag">In use</span>' : own ? `<button class="btn" data-eq="${id}">Use</button>` : `<button class="btn hot" data-buy="${id}" ${shopOk && S.cash >= O.price ? '' : 'disabled'}>${money(O.price)}</button>`}</div>`; };
    body.innerHTML = `<h3>Rifle scope</h3><p class="note">Hold ${esc(keyName('aim'))} with the rifle to look through it, and ${esc(keyName('sprint'))} to hold your breath. Scroll, the bumpers or the +/− buttons zoom a variable scope.</p>${Object.keys(OPTICS).filter(k => OPTICS[k].kind === 'scope').map(card).join('')}
      <h3>Binoculars</h3><p class="note">Hold ${esc(keyName('aim'))} with empty hands to glass.</p>${Object.keys(OPTICS).filter(k => OPTICS[k].kind === 'binos').map(card).join('')}
      ${shopOk ? '' : '<p class="warn">Buy optics at a trading post or order them at your homestead.</p>'}`;
    body.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { const O = OPTICS[b.dataset.eq]; S.optics[O.kind] = b.dataset.eq; sfx.click(); refreshGunModel(); renderPanel(); });
    body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => { const id = b.dataset.buy, O = OPTICS[id]; if (S.cash < O.price) return; S.cash -= O.price; S.optics.own[id] = 1; S.optics[O.kind] = id; sfx.cash(); toast(`${O.name} fitted.`); refreshGunModel(); save(); renderPanel(); });
  } else if (panelTab === 'guns') {
    const shopOk = nearOutpost() || (HOME.A && regionAt(S.p.x, S.p.z).id === 'home');
    const bar = (v, mx) => `<i class="gbar"><i style="width:${Math.round(clamp(v / mx, 0, 1) * 100)}%"></i></i>`;
    const card = id => { const G = GUNS[id], own = S.guns.own.includes(id), on = S.guns.cur === id, A = AMMO[G.cal];
      return `<div class="optic gun${on ? ' on' : ''}"><div><b>${esc(G.name)}</b><small>${esc(G.type)} · ${G.mag} round${G.mag > 1 ? 's' : ''}${G.scope ? ' · takes a scope' : ' · open sights'}</small><small>${esc(G.desc)}</small>
        <small class="gstats"><span>Power ${bar(G.pellets ? G.power * G.pellets * 0.55 : G.power, 1.6)}</span><span>Reach ${bar(G.range || G.mv * 0.4, 400)}</span><span>Speed ${bar(1 / (G.cycle + (G.mag === 1 ? G.reload : 0) + 0.15), 1 / 0.33)}</span></small>
        ${own ? `<small class="zl">${ammoN(G.cal)} spare ${esc(A[2])}</small>` : ''}</div>
        <div class="gbtns">${on ? '<span class="tag">In hand</span>' : own ? `<button class="btn" data-geq="${id}">Carry</button>` : `<button class="btn hot" data-gbuy="${id}" ${shopOk && S.cash >= G.price ? '' : 'disabled'}>${money(G.price)}</button>`}
        ${own ? `<button class="btn" data-ammo="${G.cal}" ${shopOk && S.cash >= A[1] ? '' : 'disabled'}>+${A[0]} rounds · ${money(A[1])}</button>` : ''}</div></div>`; };
    body.innerHTML = `<h3>Your guns</h3><p class="note">Select the rifle slot on the hotbar again (press 2 twice, or tap the slot twice) to swap between the guns you own. Match the gun to the game: light rifles for antelope and deer, magnums and big-bores for elk, moose and bear, shotguns for birds, the .22 for small game.</p>
      ${S.guns.own.map(card).join('')}<h3>Gun counter</h3>${GUN_ORDER.filter(id => !S.guns.own.includes(id)).map(card).join('') || '<p class="note">You own every gun on the counter.</p>'}
      ${shopOk ? '' : '<p class="warn">Buy guns and ammunition at a trading post or your homestead.</p>'}`;
    body.querySelectorAll('[data-geq]').forEach(b => b.onclick = () => { equipGun(b.dataset.geq); renderPanel(); });
    body.querySelectorAll('[data-gbuy]').forEach(b => b.onclick = () => { const id = b.dataset.gbuy, G = GUNS[id]; if (S.cash < G.price) return; S.cash -= G.price; S.guns.own.push(id); S.guns.mag[id] = G.mag; addAmmo(G.cal, AMMO[G.cal][0]); sfx.cash(); equipGun(id, true); toast(`${G.name} bought, loaded, with a box of ${AMMO[G.cal][2]}.`); save(); renderPanel(); });
    body.querySelectorAll('[data-ammo]').forEach(b => b.onclick = () => { const A = AMMO[b.dataset.ammo]; if (S.cash < A[1]) return; S.cash -= A[1]; addAmmo(b.dataset.ammo, A[0]); sfx.cash(); save(); renderPanel(); });
  } else if (panelTab === 'trophies') {
    const T = [...(S.trophies || [])].sort((a, b) => b.score - a.score);
    const nm = { deer: 'Mule deer', elk: 'Elk', bighorn: 'Bighorn' };
    body.innerHTML = `<h3>The trophy wall</h3><p style="margin:0 0 10px;color:#b9c8b8">Every buck, bull and ram you take is scored and mounted. The six best hang in your cabin at Cedar Hollow.</p>` + (T.length ? `<div class="trophies">${T.map((t, i) => `<div class="trophy${i < 6 ? ' wall' : ''}">${iconHTML('antler')}<div><b>${esc(t.title)}</b><small>${esc(nm[t.kind] || (FSP[t.kind] ? FSP[t.kind].name : t.kind))} · ${esc(t.region)} · day ${t.day}${i < 6 ? ' · on the wall' : ''}</small></div><em class="g-${t.grade[0]}">${t.score}<small>${esc(t.grade)}</small></em></div>`).join('')}</div>` : '<p class="warn">No trophies yet. Bucks, bulls and rams are scored when you field dress them.</p>');
    paintIcons(body);
  } else if (panelTab === 'places') {
    body.innerHTML = REGIONS.map(R => {
      const list = AREAS.filter(A => A.region === R.id), n = list.filter(A => S.found[A.id]).length;
      return `<h3>${esc(R.name)} · ${n}/${list.length}</h3><p style="margin:0 0 8px;color:#b9c8b8">${S.regions[R.id] ? esc(R.blurb) : 'Not yet visited.'}</p>` + list.map(A => S.found[A.id]
        ? `<div class="item" style="margin-bottom:6px">${iconHTML(A.kind === 'cache' ? 'coin' : 'camp')}<div><b>${esc(A.name)}${A.kind === 'cache' && S.opened[A.id] ? ' (emptied)' : ''}</b><small>${esc(A.desc)}</small></div></div>`
        : `<div class="item" style="margin-bottom:6px;opacity:.55">${iconHTML('camp')}<div><b>Undiscovered</b><small>Somewhere in ${esc(R.name)}.</small></div></div>`).join('');
    }).join('');
    paintIcons(body);
  } else if (panelTab === 'trade') {
    // sell one item, one kind, or everything: each fish is listed on its own by weight
    const fishV = f => Math.round(f.kg * PRICES.fishKg);
    const kinds = [['hides', 'Hides & pelts', PRICES.hide], ['antlers', 'Antlers & horns', PRICES.antler], ['venison', 'Raw meat', PRICES.meat], ['cookedVenison', 'Game steaks', 30], ['cookedFish', 'Cooked fish', 18], ['gold', 'Silver nuggets', PRICES.silver], ['sheds', 'Shed antlers', 55]];
    const rockV = XT ? XT.rocksValue() : 0, rockN = XT ? XT.rocksN() : 0;
    const total = kinds.reduce((a, [k, , p]) => a + (inv[k] || 0) * p, 0) + inv.fish.reduce((a, f) => a + fishV(f), 0) + rockV;
    const row = (k, name, p) => inv[k] ? `<tr class="sellrow"><td>${name}</td><td>${inv[k]}</td><td>${money(p)}</td><td><button class="btn" data-s1="${k}">Sell 1</button>${inv[k] > 1 ? `<button class="btn" data-sa="${k}">All · ${money(p * inv[k])}</button>` : ''}</td></tr>` : '';
    const fishRows = inv.fish.map((f, i) => `<tr class="sellrow"><td>${esc((FISH.find(x => x.id === f.sp) || { name: 'Fish' }).name)}</td><td>${f.kg.toFixed(1)} kg</td><td>${money(fishV(f))}</td><td><button class="btn" data-sf="${i}">Sell</button></td></tr>`).join('');
    const rows = kinds.map(([k, n, p]) => row(k, n, p)).join('') + fishRows + (rockN ? `<tr class="sellrow"><td>Rocks & fossils</td><td>${rockN}</td><td>mixed</td><td><button class="btn" id="tRocks">All · ${money(rockV)}</button></td></tr>` : '');
    body.innerHTML = `<h3>Sell</h3>${rows ? `<table><tr><th>Item</th><th>Have</th><th>Each</th><th></th></tr>${rows}</table>
      <div class="row">${inv.fish.length > 1 ? `<button class="btn" id="tFish">Sell all fish · ${money(inv.fish.reduce((a, f) => a + fishV(f), 0))}</button>` : ''}<button class="btn hot" id="tSell">Sell everything · ${money(total)}</button></div>` : '<p class="note">Nothing to sell. Hides, antlers, meat, fish and silver all fetch a price here.</p>'}
      <h3>Buy</h3><div class="row"><button class="btn" id="tAmmo">${esc(AMMO[gun().cal][2])} ×${AMMO[gun().cal][0]} · ${money(AMMO[gun().cal][1])}</button><button class="btn" id="tJerry">Jerry can · $60</button><button class="btn" id="tMeal">Hot meal · $25</button><button class="btn" id="tGuns">Gun counter…</button></div>
      <h3>Outfitter</h3><div class="row">${OUTFIT.map(o => `<button class="btn" data-out="${o.id}">${esc(o.name)} · ${money(o.price)}${o.n ? ` <small>(${o.n()})</small>` : ''}</button>`).join('')}</div>`;
    const sold = (v, what) => { S.cash += v; S.log.sold = (S.log.sold || 0) + 1; sfx.cash(); toast(`Sold ${what} for ${money(v)}.`); save(); renderPanel(); };
    const P = Object.fromEntries(kinds.map(([k, n, p]) => [k, [n, p]]));
    body.querySelectorAll('[data-s1]').forEach(b => b.onclick = () => { const k = b.dataset.s1; if (!inv[k]) return; inv[k]--; sold(P[k][1], P[k][0].toLowerCase().replace(/s( &.*)?$/, '')); });
    body.querySelectorAll('[data-sa]').forEach(b => b.onclick = () => { const k = b.dataset.sa, n = inv[k]; if (!n) return; inv[k] = 0; sold(P[k][1] * n, `${n} ${P[k][0].toLowerCase()}`); });
    body.querySelectorAll('[data-sf]').forEach(b => b.onclick = () => { const f = inv.fish.splice(+b.dataset.sf, 1)[0]; if (f) sold(fishV(f), `a ${f.kg.toFixed(1)} kg ${(FISH.find(x => x.id === f.sp) || { name: 'fish' }).name.toLowerCase()}`); });
    on('tFish', () => { const v = inv.fish.reduce((a, f) => a + fishV(f), 0); inv.fish = []; sold(v, 'your fish'); });
    on('tRocks', () => { const v = XT.sellRocks(); sold(v, 'your rocks and fossils (the Logbook keeps the record)'); });
    on('tSell', () => { if (!total) return; for (const [k] of kinds) inv[k] = 0; inv.fish = []; if (XT) XT.sellRocks(); sold(total, 'everything'); });
    const buy = (cost, fn) => { if (S.cash < cost) { toast('Not enough cash.'); return; } S.cash -= cost; fn(); sfx.cash(); renderPanel(); };
    on('tAmmo', () => { const A = AMMO[gun().cal]; buy(A[1], () => addAmmo(gun().cal, A[0])); });
    on('tJerry', () => { if (inv.jerry >= jerryCap()) { toast(`Your rig carries ${jerryCap()} cans. Tyre carriers, roof baskets and expedition kits hold more.`); return; } buy(60, () => inv.jerry++); });
    on('tMeal', () => buy(25, () => { S.hunger = Math.min(100, S.hunger + 40); S.warmth = 100; toast('Hot stew. +40 food'); }));
    on('tGuns', () => { panelTab = 'guns'; renderPanel(); });
    body.querySelectorAll('[data-out]').forEach(b => b.onclick = () => { const o = OUTFIT.find(x => x.id === b.dataset.out); if (o.max && o.max()) { toast(o.full || 'You have as many as you can carry.'); return; } buy(o.price, () => o.fn()); renderPanel(); });
  } else if (panelTab === 'garage') renderGarage(body);
  else if (panelTab === 'rig') renderRigTab(body);
  else if (panelTab === 'controls') {
    const rows = [
      ['Move / drive', 'WASD', 'Left stick · RT/LT', 'Left thumb'], ['Look', 'Mouse', 'Right stick', 'Drag right side'], ['Use tool · fire · reel · dig', 'Left click', 'RT', 'Use'],
      ['Aim the scope (rifle) / binoculars (hands)', 'Right click', 'LT', 'Aim'], ['First person / driver\'s seat view', 'V', 'R3', 'View'], ['Zoom while aiming', 'Wheel', 'LB / RB', '+ / −'], ['Hold breath while aiming', 'Shift', 'L3', 'Run'], ['Interact, drive, trade, sleep', 'E', 'A', 'Act'], ['Run', 'Shift', 'L3', 'Run, or push stick fully'],
      ['Switch tool', '1–5, Q, wheel', 'LB / RB', 'Tap hotbar'], ['Eat', 'F', 'B', 'Eat'], ['Reload', 'R', 'X', 'Automatic'],
      ['Brake', 'Space', 'B', 'Pull stick back'], ['Winch', 'G', 'X (driving)', 'Winch'], ['Low range 4LO', 'L', 'D-pad ↓', 'Low'], ['Lock diffs', 'K', 'D-pad ←', 'Lock'],
      ['Map', 'M', 'View', 'Map'], ['Pack & pause', 'Tab / Esc', 'Y / Menu', 'Pack']];
    body.innerHTML = `<table class="keys"><tr><th>Action</th><th>Keyboard</th><th>Gamepad / Steam Deck</th><th>Touch</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</table>
      <h3>Off-road</h3><p>Every tyre reads the ground under it. Powder deeper than your clearance high-centres you; mud gets deeper every time your wheels spin. Low range doubles torque, lockers stop one slipping wheel from stealing all the power, and bigger, wider tyres float on snow. Stuck? Rock back and forth, winch to a tree or boulder, or get out with the shovel and dig around the wheels.</p>
      <h3>Hunting & fishing</h3><p>Aim, then fire; field-dress what you take, cook the meat and sell hides and trophies. Cast at water, set the hook when the bobber dips, and hold to reel without maxing the tension.</p>`;
  } else if (panelTab === 'settings') {
    body.innerHTML = `
      <div class="row"><label for="sCam">Camera</label><select id="sCam"><option value="iso"${iso() ? ' selected' : ''}>Overhead chase (default)</option><option value="chase"${!iso() ? ' selected' : ''}>Behind the shoulder</option></select></div>
      <div class="row"><label for="sPix">Graphics</label><select id="sPix">${[['0', 'Smooth voxels'], ['1', 'Retro pixels: fine'], ['2', 'Retro pixels: medium'], ['3', 'Retro pixels: chunky']].map(([v, n]) => `<option value="${v}"${+v === settings.pixel ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><label for="sView">View distance</label><select id="sView"><option value="0"${!settings.view ? ' selected' : ''}>Near (phones)</option><option value="1"${settings.view ? ' selected' : ''}>Far</option></select></div>
      <div class="row"><label for="sGfx">Quality</label><select id="sGfx">${[['high', 'High: ambient occlusion, full effects'], ['medium', 'Medium: film look, lighter'], ['low', 'Low: no effects (fastest)']].map(([v, n]) => `<option value="${v}"${v === settings.gfx ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><label for="sText">Text size</label><select id="sText"><option value="normal"${settings.text !== 'large' ? ' selected' : ''}>Normal</option><option value="large"${settings.text === 'large' ? ' selected' : ''}>Large: easier to read messages and prompts</option></select></div>
      <div class="row"><label for="sBat">Battery saver</label><select id="sBat"><option value="0"${!settings.battery ? ' selected' : ''}>Off: smoothest (60 fps)</option><option value="1"${settings.battery ? ' selected' : ''}>On: 30 fps, cooler phone, longer play</option></select></div>
      <div class="row"><label for="sRes">Resolution</label><select id="sRes"><option value="1"${settings.autoRes ? ' selected' : ''}>Auto: drops a little when busy to stay smooth</option><option value="0"${!settings.autoRes ? ' selected' : ''}>Always sharp</option></select></div>
      <div class="row"><label for="sReplay">Shot replay</label><select id="sReplay">${[['kills', 'Clean kills (slow-motion bullet cam)'], ['all', 'Every hit on big game'], ['off', 'Off']].map(([v, n]) => `<option value="${v}"${v === settings.replay ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
      <div class="row"><label for="sShadow">Shadows</label><select id="sShadow"><option value="1"${settings.shadows ? ' selected' : ''}>On</option><option value="0"${!settings.shadows ? ' selected' : ''}>Off (faster)</option></select></div>
      <div class="row"><label for="sVol">Volume</label><input id="sVol" type="range" min="0" max="1" step="0.05" value="${settings.vol}"></div>
      <div class="row"><label for="sSens">Look speed</label><input id="sSens" type="range" min="0.3" max="2.5" step="0.1" value="${settings.sens}"></div>
      <div class="row"><label for="sInv">Invert look Y</label><select id="sInv"><option value="0"${!settings.invertY ? ' selected' : ''}>Off</option><option value="1"${settings.invertY ? ' selected' : ''}>On</option></select></div>
      <h3>Save</h3><p>Progress saves on this device when you sleep, trade, pitch camp, close this menu, and every 30 seconds.</p>
      <h3>First season guide</h3><p>${S.guide && S.guide.on ? 'The step-by-step guide is running: its current step is pinned under your stats.' : 'The step-by-step guide for your first hour is off.'}</p>
      <div class="row"><button class="btn" id="sGuide">${S.guide && S.guide.on ? 'Skip the guide' : 'Start the guide again'}</button></div>
      <h3>Move your save</h3><p>Take this expedition to another phone, a PC, or the other copy of the game (the claude.ai page or the Home Screen app). Photos in your album stay on this device.</p>
      <div class="row xfer"><button class="btn" id="sExpFile">Save to a file</button><button class="btn" id="sExpCode">Copy save code</button></div>
      <div class="row xfer"><button class="btn" id="sImpFile">Load a save file</button><button class="btn" id="sImpCode">Paste a save code</button><input id="sImpInput" type="file" accept=".json,application/json,text/plain" hidden></div>
      <div id="sXfer" hidden><textarea id="sCode" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Save code"></textarea><div class="row xfer"><button class="btn hot" id="sCodeGo">Load this save</button><button class="btn ghost" id="sCodeX">Cancel</button></div></div>
      <p id="sXferMsg" class="note" aria-live="polite"></p>
      <div class="row"><button class="btn" id="sReset">Start a new expedition…</button><span id="sConfirm" hidden><button class="btn hot" id="sYes">Yes, erase my progress</button></span></div>`;
    const inp = (id, fn) => $(id).addEventListener('input', e => { fn(e.target.value); saveSettings(); });
    inp('sPix', v => { settings.pixel = +v; resize(); });
    inp('sCam', v => { settings.cam = v; isoCam.t = null; S.camPitch = -0.25; });
    inp('sView', v => { settings.view = +v; });
    inp('sGfx', v => { settings.gfx = v; });
    inp('sReplay', v => { settings.replay = v; });
    inp('sBat', v => { settings.battery = v === '1'; resize(); });
    inp('sText', v => { settings.text = v; applyText(); });
    inp('sRes', v => { settings.autoRes = v === '1'; PERF.scale = 1; resize(); });
    inp('sShadow', v => { settings.shadows = v === '1'; MAT.needsUpdate = true; });
    inp('sVol', v => { settings.vol = +v; if (master) master.gain.value = settings.vol; });
    inp('sSens', v => { settings.sens = +v; });
    inp('sInv', v => { settings.invertY = v === '1'; });
    $('sReset').onclick = () => { $('sConfirm').hidden = false; };
    wireTransfer();
    $('sGuide').onclick = () => { if (S.guide && S.guide.on) GUIDE.skip(); else { GUIDE.restart(); toast('Guide started: see the pinned step under your stats.'); } renderPanel(); };
    $('sYes').onclick = () => { resetGame(); closePanels(); };
  }
}
let garageCat = 'wheels';
const ownKey = (slot, id) => slot + '.' + id;
function owns(c, slot, o) { return !o.price || c.bought[ownKey(slot, o.id)]; }
function slotLock(c, slot, o) {
  if (slot === 'size' && o.need > opt('lift', c).rank) return `Needs the ${SLOT.lift.opts[o.need].name.toLowerCase()} or taller`;
  if (slot === 'winch' && o.pull && !opt('fbump', c).model) return 'Needs a steel, bull-bar or stinger bumper';
  return '';
}
function rigStats(sp, id) {
  const C = CHASSIS[id];
  const rows = [
    ['Power', sp.power / Math.sqrt(sp.mass), 12, (sp.power / Math.sqrt(sp.mass)).toFixed(1)],
    ['Top speed', sp.top, 24, Math.round(sp.top * 3.6) + ' km/h'],
    ['Clearance', sp.clear, 0.9, Math.round(sp.clear * 100) + ' cm'],
    ['Flotation', 1 - sp.float, 0.85, Math.round((1 - sp.float) * 100) + '%'],
    ['Articulation', sp.travel + sp.art, 0.75, Math.round((sp.travel + sp.art) * 100) + ' cm'],
    ['Mud grip', sp.mudT + sp.soft, 1.1, Math.round((sp.mudT + sp.soft) * 100)],
    ['Snow grip', sp.snowT + sp.soft, 1.1, Math.round((sp.snowT + sp.soft) * 100)],
    ['Sand grip', sp.sandT + sp.soft, 1.1, Math.round((sp.sandT + sp.soft) * 100)],
    ['Armour', sp.armor, 0.85, Math.round(sp.armor * 100) + '%'],
    ['Winch', sp.winch ? sp.winch.pull : 0, 7, sp.winch ? sp.winch.line + ' m' : 'none'],
    ['Fuel range', sp.tank / sp.burn / 1000, 9, (sp.tank / sp.burn / 1000).toFixed(1) + ' km'],
    ['Jerry cans', sp.cans, 6, sp.cans],
  ];
  void C;
  return `<div class="rigstats">${rows.map(([l, v, max, t]) => `<div class="stat2"><span>${l}</span><div class="bar"><i style="width:${clamp(v / max * 100, 3, 100)}%"></i></div><em>${t}</em></div>`).join('')}</div>`;
}
function renderGarage(body) {
  const G = nearGarage(), id = S.garage.active, c = cfg(), sp = rig.spec;
  const rigNear = Math.hypot(S.veh.x - G.pad.x, S.veh.z - G.pad.z) < 40;
  const owned = S.garage.owned;
  const repairCost = Math.round((100 - c.cond) * 14) + ((c.flat ?? -1) >= 0 ? 60 : 0) + Math.max(0, spareMax() - (c.spares ?? spareMax())) * 120;
  let html = `<div class="ghead"><div><h3>${esc(CHASSIS[id].name)}</h3>
      <small>Condition ${Math.round(c.cond)}% · ${Math.round(c.dirt * 100)}% dirty · ${AIR[c.air].name}</small></div>
      <div class="row" style="margin:0"><button class="btn" id="gRepair" ${repairCost ? '' : 'disabled'}>Repair${repairCost ? ' · ' + money(repairCost) : 'ed'}</button><button class="btn" id="gWash" ${c.dirt > 0.02 ? '' : 'disabled'}>Wash · $20</button></div></div>
    ${rigNear ? '' : '<p class="warn">Drive your rig onto the garage pad to work on it.</p>'}
    ${rigStats(sp, id)}
    <div class="gcats">${GARAGE_CATS.map(([k, n]) => `<button class="${garageCat === k ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('')}</div>`;
  if (garageCat === 'paint') {
    const sw = (list, cur, kind) => list.map(([n, h]) => `<button class="sw${cur === h ? ' on' : ''}" data-kind="${kind}" data-col="${h}" title="${n}" aria-label="${n}" style="background:${h === 'body' ? c.paint : h}">${h === 'body' ? '=' : ''}</button>`).join('');
    html += `<h3>Body paint · $150</h3><div class="swatches">${sw(PAINTS, c.paint, 'paint')}<label class="custom">Custom <input type="color" id="gCustom" value="${c.paint}"></label></div>
      <h3>Armour & bumper colour · $80</h3><div class="swatches">${sw(ACCENTS, c.accent, 'accent')}</div>
      <h3>Wheel colour · $60</h3><div class="swatches">${sw(RIMS, c.rim, 'rim')}</div>
      <p style="color:#b9c8b8">Mud builds up on the paint as you drive. Rinse it in a river, let the rain do it, or wash it here.</p>`;
  } else if (garageCat === 'rigs') {
    html += `<div class="parts">${Object.keys(CHASSIS).map(k => {
      const C = CHASSIS[k], mine = owned[k];
      return `<button class="part${k === id ? ' on' : ''}" data-rig="${k}"><b>${esc(C.name)}</b><small>${k === id ? 'Driving this one' : mine ? 'Owned · swap rigs here' : money(C.price)}</small><small>${esc(C.desc)}</small></button>`;
    }).join('')}</div><p style="color:#b9c8b8">Every rig keeps its own parts, paint and fuel. Your other rigs wait at the garage.</p>`;
  } else {
    for (const slot of SLOTS.filter(s => s.cat === garageCat)) {
      html += `<h3>${esc(slot.name)}</h3><div class="parts">` + slot.opts.map(o => {
        const on = c.parts[slot.id] === o.id, have = owns(c, slot.id, o), lock = slotLock(c, slot.id, o);
        const st = on ? 'Fitted' : lock ? lock : have ? (o.price ? 'Owned · fit free' : 'Fit') : money(o.price);
        return `<button class="part${on ? ' on' : ''}${lock && !on ? ' locked' : ''}" data-slot="${slot.id}" data-id="${o.id}"><b>${esc(o.name)}</b><small class="st">${esc(st)}</small>${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`;
      }).join('') + '</div>';
    }
  }
  body.innerHTML = html;
  body.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { garageCat = b.dataset.cat; renderPanel(); });
  const apply = () => { const pos = { ...S.veh }; buildRig(); Object.assign(S.veh, pos); save(); renderPanel(); };
  const pay = cost => { if (S.cash < cost) { toast(`Not enough cash: ${money(cost)} needed.`); return false; } S.cash -= cost; sfx.cash(); return true; };
  const need = () => { if (!rigNear) { toast('Drive your rig onto the garage pad first.'); return false; } return true; };
  $('gRepair').onclick = () => { if (!need() || !repairCost || !pay(repairCost)) return; c.cond = 100; c.flat = -1; c.spares = spareMax(); toast('Dents knocked out, tyres fixed, spares restocked.'); apply(); };
  $('gWash').onclick = () => { if (!need() || !pay(20)) return; c.dirt = 0; toast('Fresh out of the wash.'); apply(); };
  body.querySelectorAll('.part[data-slot]').forEach(b => b.onclick = () => {
    if (!need()) return;
    const slotId = b.dataset.slot, o = SLOT[slotId].opts.find(x => x.id === b.dataset.id);
    if (c.parts[slotId] === o.id) return;
    const lock = slotLock(c, slotId, o); if (lock) { toast(lock + '.'); return; }
    if (!owns(c, slotId, o)) { if (!pay(o.price)) return; c.bought[ownKey(slotId, o.id)] = 1; }
    c.parts[slotId] = o.id;
    let note = `${o.name} fitted.`;
    if (slotId === 'lift') { // tyres too big for the new height come off; fit the biggest you own that clears
      const sz = opt('size', c);
      if (sz.need > o.rank) { const fit = SLOT.size.opts.filter(x => x.need <= o.rank && owns(c, 'size', x)).pop(); c.parts.size = fit.id; note += ` ${sz.name} tyres no longer clear: fitted ${fit.name.toLowerCase()}.`; }
    }
    if (slotId === 'fbump' && !o.model && c.parts.winch !== 'none') { c.parts.winch = 'none'; note += ' The winch comes off with it (you keep it).'; }
    if (slotId === 'diff' && !o.lock) c.lock = false;
    if (slotId === 'rim' && o.id !== 'bead' && c.air === 'low') c.air = 'trail';
    toast(note); apply();
  });
  body.querySelectorAll('.sw').forEach(b => b.onclick = () => {
    if (!need()) return;
    const kind = b.dataset.kind, col = b.dataset.col, price = { paint: 150, accent: 80, rim: 60 }[kind];
    if (c[kind] === col || !pay(price)) return;
    c[kind] = col; if (kind === 'paint') c.dirt = 0; apply();
  });
  const cu = $('gCustom'); if (cu) cu.onchange = () => { if (!need() || !pay(150)) { renderPanel(); return; } c.paint = cu.value; c.dirt = 0; apply(); };
  body.querySelectorAll('.part[data-rig]').forEach(b => b.onclick = () => {
    const k = b.dataset.rig; if (k === id) return;
    if (!need()) return;
    if (!owned[k]) { if (!pay(CHASSIS[k].price)) return; owned[k] = defaultCfg(k); toast(`Bought the ${CHASSIS[k].name}!`); }
    S.garage.active = k; S.inTruck = false;
    buildRig(); Object.assign(S.veh, { x: G.pad.x, z: G.pad.z, h: Math.PI }); VR.vf = VR.vl = 0; save(); renderPanel();
  });
}
function renderRigTab(body) {
  const c = cfg(), sp = rig.spec, id = rig.id, stopped = Math.abs(VR.vf) < 0.5;
  const atStation = AREAS.some(A => A.kind === 'outpost' && Math.hypot(S.veh.x - A.x, S.veh.z - A.z) < 35);
  const canUp = sp.comp || atStation;
  const airBtn = (k, label) => `<button class="btn${c.air === k ? ' hot' : ''}" data-air="${k}" ${c.air === k ? 'disabled' : ''}>${label}</button>`;
  body.innerHTML = `<h3>${esc(CHASSIS[id].name)}</h3>
    <p>Condition ${Math.round(c.cond)}% · Fuel ${Math.round(c.fuel)} / ${Math.round(sp.tank)} · Jerry cans ${S.inv.jerry} / ${sp.cans} · ${c.low ? '4LO' : '4HI'} · ${sp.lockers ? (c.lock ? 'lockers engaged' : 'lockers open') : 'open diffs'}</p>
    <h3>Tyre pressure</h3>
    <p style="color:#b9c8b8">Airing down spreads the tyre for flotation and grip in snow, sand and mud, but limits your speed. You need a compressor (or a station) to air back up.${opt('rim', c).id === 'bead' ? '' : ' Beadlocks let you go all the way down to 8 psi.'}</p>
    <div class="row">${airBtn('road', 'Road · 35 psi')}${airBtn('trail', 'Trail · 18 psi')}${opt('rim', c).id === 'bead' ? airBtn('low', 'Crawl · 8 psi') : ''}</div>
    <h3>Recovery</h3>
    <div class="row"><button class="btn" id="rJerry" ${S.inv.jerry ? '' : 'disabled'}>Pour in a jerry can (+25)</button>
    ${sp.boards ? `<button class="btn" id="rBoards" ${VR.boards || S.inTruck ? 'disabled' : ''}>Lay traction boards</button>` : ''}</div>
    <p style="color:#b9c8b8">${sp.winch ? `Winch: ${esc(sp.winch.name)}, ${sp.winch.line} m of line. ` : 'No winch fitted. '}Shovel: tool 5, hold Use beside a wheel to dig it out.</p>
    ${rigStats(sp, id)}`;
  body.querySelectorAll('[data-air]').forEach(b => b.onclick = () => {
    const k = b.dataset.air, order = ['road', 'trail', 'low'];
    if (!stopped) { toast('Stop the rig first.'); return; }
    if (order.indexOf(k) > order.indexOf(c.air) || canUp) {
      const up = order.indexOf(k) < order.indexOf(c.air);
      c.air = k; toast(up ? `Aired back up to ${AIR[k].name.toLowerCase()}${sp.comp ? ' with the compressor' : ' at the station'}.` : `Hiss… ${AIR[k].name.toLowerCase()}. Better flotation, slower top speed.`);
      sfx.dig(); rig.spec = rigSpec(id); renderPanel();
    } else toast('No compressor to air back up. Fit one at a garage, or air up at any station.');
  });
  const j = $('rJerry'); if (j) j.onclick = () => { useJerry(); renderPanel(); };
  const bb = $('rBoards'); if (bb) bb.onclick = () => { closePanels(); layBoards(); };
}

let mapDirty = true;
const MAPV = { cx: 0, cz: 0, sc: 5, W: 250, H: 250 };
function openMap() {
  $('bigmap').hidden = false;
  if (document.pointerLockElement) { pauseGuard = true; document.exitPointerLock(); setTimeout(() => pauseGuard = false, 100); }
  const RG = regionAt(S.p.x, S.p.z); MAPV.cx = RG.x; MAPV.cz = RG.z; MAPV.sc = RG.r * 2.05 / MAPV.W;
  const cv = $('bigcv'), g = cv.getContext('2d'), { cx, cz, sc, W, H } = MAPV;
  cv.width = W; cv.height = H;
  if (mapDirty || !cv._base || cv._reg !== RG.id) {
    cv._reg = RG.id;
    mapDirty = false;
    const img = g.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const wxp = cx + (x - W / 2) * sc, wzp = cz + (y - H / 2) * sc, o = (y * W + x) * 4;
      const hh = baseH(wxp, wzp), sl = Math.hypot(baseH(wxp + sc, wzp) - hh, baseH(wxp, wzp + sc) - hh) / sc;
      let c = ROAD_OK && roadAt(Math.floor(wxp), Math.floor(wzp)) < 4 ? 0x8a6a48 : farRGB(wxp, wzp, hh, sl, RG);
      const shade = clamp(1 + (hh - baseH(wxp - sc, wzp - sc)) * 0.02, 0.6, 1.35); c = (clamp((c >> 16) * shade, 0, 255) << 16) | (clamp(((c >> 8) & 255) * shade, 0, 255) << 8) | clamp((c & 255) * shade, 0, 255);
      const seen = true;
      let r = c >> 16, gg = (c >> 8) & 255, b = c & 255;
      if (!seen) { const l = (r + gg + b) / 3 * 0.35; r = gg = b = l | 0; }
      img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0); cv._base = g.getImageData(0, 0, W, H);
  } else g.putImageData(cv._base, 0, 0);
  const to = (x, z) => [W / 2 + (x - cx) / sc, H / 2 + (z - cz) / sc];
  const mark = (x, z, col, s) => { const [a, b] = to(x, z); g.fillStyle = '#000'; g.fillRect(a - s / 2 - 1, b - s / 2 - 1, s + 2, s + 2); g.fillStyle = col; g.fillRect(a - s / 2, b - s / 2, s, s); };
  g.font = '8px Silkscreen, monospace'; g.textAlign = 'center';
  { g.fillStyle = '#000'; g.fillText(RG.name, W / 2 + 1, 15); g.fillStyle = '#f3e6c4'; g.fillText(RG.name, W / 2, 14); }
  for (const A of AREAS) if (S.found[A.id]) mark(A.x, A.z, A.kind === 'outpost' ? '#5fc8f0' : A.kind === 'cache' && S.opened[A.id] ? '#8a8a8a' : '#ff7a1a', A.kind === 'outpost' ? 5 : 4);
  if (S.camp) mark(S.camp.x, S.camp.z, '#ffd34d', 4);
  mark(S.veh.x, S.veh.z, '#c49a5a', 4);
  mark(S.p.x, S.p.z, '#ff3030', 5);
}

// ============================================================ save / load
function snapshot() { return JSON.parse(JSON.stringify(S, (k, v) => (k === 'fire' || k === 'tent' && typeof v === 'object' && v && 'x' in v) ? undefined : v)); }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot())); } catch (e) {} }
function loadSave() { try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (s && s.v >= 1 && s.v <= 4) return s; } catch (e) {} return null; }
function applyState(s) {
  const base = newState();
  if (s.v === 1) { // first version: keep the pack, log and day, start the open world fresh
    s = { day: s.day, time: s.time, inv: s.inv, log: s.log, hunger: s.hunger, warmth: s.warmth, ammo: s.ammo, mag: s.mag };
  }
  if (s.v === 2 || s.v === 3) { s = Object.assign({}, s); delete s.p; delete s.veh; s.camp = null; s.onTower = false; } // the regions became separate, much bigger maps // the map was redrawn to real Utah geography
  S = Object.assign(base, s, { inv: Object.assign(base.inv, s.inv || {}), log: Object.assign(base.log, s.log || {}), p: Object.assign(base.p, s.p || {}), veh: Object.assign(base.veh, s.veh || {}), garage: s.garage || base.garage });
  for (const k in S.garage.owned) { const d = defaultCfg(k), o = S.garage.owned[k]; S.garage.owned[k] = Object.assign(d, o, { parts: Object.assign(d.parts, o.parts || {}), bought: o.bought || {} }); }
  S.look = Object.assign(defaultLook(), s.look || {});
  if (s.look && s.look.bandana && !s.look.neck) { S.look.neck = 'bandana'; S.look.neckC = s.look.bandanaC || S.look.neckC; }
  S.optics = Object.assign(newState().optics, s.optics || {}); S.trophies = S.trophies || [];
  if (!s.guns) S.guns = { own: ['r3006'], cur: 'r3006', mag: { r3006: s.mag ?? 4 }, ammo: { '3006': s.ammo ?? 24 } }; // one rifle before the gun cabinet
  delete S.mag; delete S.ammo; S.fires = S.fires || [];
  if (!s.guide) S.guide = (s.day > 1 || (s.log && ((s.log.km || 0) > 1 || (s.log.shots || 0) > 0))) ? { i: 99, on: false, done: true } : { i: 0, b: null, on: true }; // played before the guide existed: no tutorial
  if (GUIDE) GUIDE.render(true);
  if (XT) XT.init();
  S.gear = S.gear || {}; S.closet = S.closet || {}; S.orders = S.orders || []; if (S.earned == null) S.earned = Math.max(0, S.cash - 800); // a save from before the market: count what's in the bank
  cashSeen = S.cash;
  if (CR.root) buildCharacter(S.look);
  S.v = 4; S.onTower = false;
  for (const a of animals) scene.remove(a.mesh); animals.length = 0; if (FA) FA.clear();
  DEF.clear(); surfGen++;
  streamChunks(S.p.x, S.p.z, true);
  buildRig();
  S.p.y = groundAt(S.p.x, S.p.z);
  placeCampMeshes(); placeFireMeshes(); renderHotbar(); lastRegion = null; mapDirty = true;
}
// ---- moving a save between devices / the two copies of the game
const xferName = () => `backcountry-day${S.day}-${new Date().toISOString().slice(0, 10)}.json`;
function wireTransfer() {
  const msg = (t, bad) => { const m = $('sXferMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); };
  const box = $('sXfer'), code = $('sCode');
  $('sExpFile').onclick = async () => {
    save(); const r = await shareFile(xferName(), JSON.stringify(snapshot()));
    msg(r === 'shared' ? 'Save sent. Open it on the other device with "Load a save file".' : r === 'downloaded' ? 'Save file downloaded. Open it on the other device with "Load a save file".' : r === 'cancelled' ? '' : "This browser couldn't save a file. Use \"Copy save code\" instead.", r === 'failed');
  };
  $('sExpCode').onclick = async () => {
    save(); const c = await encodeSave(snapshot());
    if (await copyText(c)) { box.hidden = true; msg(`Save code copied (${(c.length / 1024).toFixed(0)} KB of text). Send it to yourself, then paste it on the other device.`); return; }
    // the clipboard is blocked here: show the code so it can be selected by hand
    box.hidden = false; code.value = c; code.readOnly = true; $('sCodeGo').hidden = true; code.focus(); code.select();
    msg("Couldn't reach the clipboard. The code is selected above: copy it yourself.");
  };
  $('sImpCode').onclick = () => { box.hidden = false; code.readOnly = false; code.value = ''; $('sCodeGo').hidden = false; code.focus(); msg('Paste the code, then press "Load this save".'); };
  $('sCodeX').onclick = () => { box.hidden = true; msg(''); };
  $('sImpFile').onclick = () => $('sImpInput').click();
  $('sImpInput').onchange = async e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) importSave(await f.text(), msg); };
  $('sCodeGo').onclick = () => importSave(code.value, msg);
}
async function importSave(text, msg) {
  let obj; try { obj = await decodeSave(text); } catch (e) { msg(e.message, true); return; }
  const cur = loadSave(), what = `Day ${obj.day} · ${money(obj.cash ?? 0)}`;
  if (cur && !confirmImport.armed) { confirmImport.armed = true; msg(`This replaces your save here (Day ${S.day} · ${money(S.cash)}) with ${what}. Press load again to confirm.`, true); setTimeout(() => { confirmImport.armed = false; }, 20000); return; }
  confirmImport.armed = false;
  applyState(obj); save();
  $('sXfer').hidden = true; msg(`Loaded ${what}.`);
  $('bContinue').hidden = false; $('bContSub').textContent = what;
  toast(`Save loaded: ${what}.`);
}
const confirmImport = { armed: false };
function resetGame() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} applyState(newState()); toast('A fresh expedition begins at the Juniper Basin ranger station.'); }

// ============================================================ main loop
let last = performance.now(), saveT = 30, ambT = 3, titleT = 0;
// ============================================================ the workshop: your rig up on a lift, every part visibly bolted on
// Opened from a garage door. The world pauses; the rig moves into a lit shop scene with a two-post lift,
// tool bench and tyre rack. Each category swings the camera to the part of the truck it touches, the lift
// raises for suspension and armour, the bonnet opens for the engine. Picking a part previews it on the rig
// (stats show the change) before you buy; fitting plays the install with an impact gun and a bounce.
const shop = {
  on: false, scene: null, cam: new THREE.PerspectiveCamera(48, 1, 0.05, 300), cat: 'wheels',
  v: { yaw: 0.75, pitch: -0.2, dist: 8, tgt: new THREE.Vector3(0, 1, 0) }, want: { yaw: 0.75, pitch: -0.2, dist: 8, tgt: new THREE.Vector3(0, 1, 0) },
  user: false, liftK: 0, liftWant: 0, hood: 0, hoodWant: 0, anims: [], preview: null, arms: null, t: 0, saved: null, gun: null, sparks: null,
};
const SHOP_CATS = [['wheels', 'Wheels & tyres'], ['susp', 'Suspension'], ['armor', 'Armour'], ['recovery', 'Recovery'], ['body', 'Body, roof & lights'], ['drive', 'Engine & drivetrain'], ['paint', 'Paint'], ['rigs', 'Your rigs']];
function shopTex(draw, w = 256, h = 256, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function buildShop() {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x15191c); shop.scene = sc;
  sc.add(new THREE.HemisphereLight(0xdfe8f0, 0x3a3530, 1.1));
  const key = new THREE.DirectionalLight(0xfff2dd, 1.6); key.position.set(4, 9, 5); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 }); key.shadow.bias = -0.0008; sc.add(key);
  const fill = new THREE.PointLight(0xffc890, 14, 16, 1.6); fill.position.set(-5, 3.2, 4); sc.add(fill);
  const rim = new THREE.PointLight(0x9fc4ff, 10, 16, 1.6); rim.position.set(5, 3.5, -5); sc.add(rim);
  // polished concrete with bay lines
  const floorT = shopTex((g, w, h) => {
    g.fillStyle = '#7d7f80'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 100 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},0.25)`; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 3, 2 + Math.random() * 3); }
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(40,35,30,0.12)'; g.lineWidth = 6 + Math.random() * 12; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 10 + Math.random() * 40, 0, 6.3); g.stroke(); }
    g.strokeStyle = 'rgba(30,30,30,0.5)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h);
  }, 256, 256, [6, 6]);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), new THREE.MeshLambertMaterial({ map: floorT })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; sc.add(floor);
  const yel = new THREE.MeshLambertMaterial({ color: 0xe0b23a });
  for (const x of [-3.1, 3.1]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.005, 9), yel); l.position.set(x, 0.003, 0); sc.add(l); }
  // corrugated walls, a roll-up door, windows, ceiling strip lights
  const wallT = shopTex((g, w, h) => { const gr = g.createLinearGradient(0, 0, w, 0); for (let i = 0; i <= 16; i++) gr.addColorStop(i / 16, i % 2 ? '#a9adb0' : '#8a8f93'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(60,40,20,0.15)'; g.fillRect(0, h * 0.9, w, h * 0.1); }, 256, 64, [8, 1]);
  const wallM = new THREE.MeshLambertMaterial({ map: wallT }), H = 5.6, R = 11;
  for (const [x, z, ry, w] of [[0, -R, 0, 2 * R], [-R, 0, Math.PI / 2, 2 * R], [R, 0, -Math.PI / 2, 2 * R], [0, R, Math.PI, 2 * R]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallM); m.position.set(x, H / 2, z); m.rotation.y = ry; sc.add(m);
  }
  const doorT = shopTex((g, w, h) => { g.fillStyle = '#c9ccce'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 16) { g.fillStyle = '#9da1a4'; g.fillRect(0, y, w, 3); } g.fillStyle = '#8fb3d0'; g.fillRect(20, h * 0.45, w - 40, 18); }, 256, 256);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4), new THREE.MeshLambertMaterial({ map: doorT })); door.position.set(0, 2, R - 0.02); door.rotation.y = Math.PI; sc.add(door);
  const winM = new THREE.MeshBasicMaterial({ color: 0xbfd9ee });
  for (const z of [-5, 0, 5]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1), winM); w.position.set(-R + 0.02, 3.6, z); w.rotation.y = Math.PI / 2; sc.add(w); }
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), new THREE.MeshLambertMaterial({ color: 0x2a2d30 })); ceil.position.y = H; ceil.rotation.x = Math.PI / 2; sc.add(ceil);
  const tubeM = new THREE.MeshBasicMaterial({ color: 0xfafaf2 });
  for (const x of [-3, 0, 3]) for (const z of [-4, 0, 4]) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.8), tubeM); t.position.set(x, H - 0.05, z); sc.add(t); }
  // the shop sign
  const signT = shopTex((g, w, h) => { g.fillStyle = '#1a2a22'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff7a1a'; g.lineWidth = 8; g.strokeRect(8, 8, w - 16, h - 16); g.fillStyle = '#fff4dc'; g.font = '64px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillText('BACKCOUNTRY', w / 2, h / 2 + 4); g.fillStyle = '#ffb057'; g.font = '34px "Lilita One", sans-serif'; g.fillText('4x4 WORKS · EST. 1987', w / 2, h / 2 + 50); }, 512, 160);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.25), new THREE.MeshBasicMaterial({ map: signT })); sign.position.set(0, 4.3, -R + 0.03); sc.add(sign);
  // props from Blender: the lift, tool bench, tyre rack, floor jack, crates and cans
  const prop = (n, x, z, ry = 0, s = 1) => { if (!M[n]) return null; const m = new THREE.Mesh(M[n], M[n].userData.car ? CAR_MAT : MAT); m.position.set(x, 0, z); m.rotation.y = ry; m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; sc.add(m); return m; };
  prop('shop_lift_trim', 0, 0);
  shop.arms = prop('shop_arms_trim', 0, 0);
  prop('shop_bench_trim', -6.5, -9.9); prop('shop_bench_trim', -3.6, -9.9);
  prop('shop_tyres_trim', 7.5, -8.5); prop('shop_tyres_trim', 8.6, -8.4, 0.4); prop('shop_tyres_trim', 9.4, -6.2, 0.2);
  prop('shop_jack_trim', 3.4, 3.2, -0.5);
  prop('crate', 9.6, 6, 0.3); prop('crate', 9.4, 7.3, -0.2); prop('jerrycan', 8.7, 7.4, 0.5); prop('jerrycan', 8.4, 6.9, 0.9);
  shop.gun = prop('shop_wrench_trim', 0, 0); if (shop.gun) { shop.gun.visible = false; shop.gun.scale.setScalar(1.6); }
  // sparks / dust from the impact gun
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
  shop.sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffd080, size: 0.05, transparent: true, opacity: 0.9 })); shop.sparks.frustumCulled = false; shop.sparks.visible = false; sc.add(shop.sparks);
  shop.sparkV = Array.from({ length: 60 }, () => new THREE.Vector3()); shop.sparkT = 0;
}
function shopFrame(cat) {
  if (!rig) return;
  const m = rig.meta, W = m.wheels, len = m.len || 5, ht = m.height || 1.9, y0 = shop.carY || 0, fz = m.mounts.front[2], tm = rig.trackMul;
  const F = {
    wheels: { yaw: -0.95, pitch: -0.12, dist: 3.4, tgt: [W[0][0] * tm, y0 + rig.spec.r, W[0][2]], lift: 0 },
    susp: { yaw: -1.25, pitch: 0.18, dist: 4.6, tgt: [0, 0.9, W[2][2] * 0.4], lift: 1 },
    armor: { yaw: 0.5, pitch: -0.05, dist: 4.2, tgt: [0, 0.7, fz - 0.2], lift: 0.55 },
    recovery: { yaw: -0.3, pitch: -0.14, dist: 3.4, tgt: [0, y0 + 0.8, fz], lift: 0 },
    body: { yaw: 0.85, pitch: -0.42, dist: len + 2.6, tgt: [0, y0 + ht * 0.75, -0.2], lift: 0 },
    drive: { yaw: 0.12, pitch: -0.72, dist: 3.1, tgt: [0, y0 + (m.bay ? m.bay[0] + 0.55 : 1), m.bay ? m.bay[1] : fz - 0.8], lift: 0, hood: 1 },
    paint: { yaw: 1.05, pitch: -0.2, dist: len + 2.4, tgt: [0, y0 + ht * 0.45, 0], lift: 0 },
    rigs: { yaw: 0.75, pitch: -0.2, dist: len + 3.2, tgt: [0, ht * 0.45, 0], lift: 0 },
  }[cat] || {};
  Object.assign(shop.want, { yaw: F.yaw, pitch: F.pitch, dist: F.dist }); shop.want.tgt.fromArray(F.tgt);
  shop.liftWant = F.lift || 0; shop.hoodWant = F.hood || 0; shop.user = false;
}
function shopPlaceRig(dt) {
  if (!rig) return;
  if (rig.root.parent !== shop.scene) shop.scene.add(rig.root);
  const sp = rig.spec, W = rig.meta.wheels, bodyY = rig.body.position.y, sill = rig.meta.mounts.side[1] - 0.3;
  shop.liftK += clamp(shop.liftWant - shop.liftK, -dt * 0.45, dt * 0.45);
  if (Math.abs(shop.liftWant - shop.liftK) > 0.01) shop.liftHum = (shop.liftHum || 0) - dt; if (shop.liftHum < 0) { shop.liftHum = 0.35; sfx.liftHum(); }
  const pad = bodyY + sill - 0.06, armY = 0.06 + shop.liftK * 1.55, carY = Math.max(0, armY - pad);
  shop.carY = carY;
  if (shop.arms) shop.arms.position.y = armY - 0.06;
  rig.root.position.set(0, carY, 0); rig.root.rotation.set(0, 0, 0); rig.body.rotation.x = 0;
  const droop = Math.min(sp.travel * 0.7, carY * 0.6);
  W.forEach((w, i) => { const m = rig.wheels[i]; m.position.set(w[0] * rig.trackMul, sp.r - droop, w[2]); m.rotation.set(m.rotation.x, 0, 0); if (cfg().flat === i) m.position.y -= sp.r * 0.22; });
  shop.hood += clamp(shop.hoodWant - shop.hood, -dt * 1.6, dt * 1.6);
  if (rig.hood) rig.hood.rotation.x = -1.05 * smooth(shop.hood);
  if (rig.engine) rig.engine.visible = shop.hood > 0.02;
  rig.paintMat.color.copy(shop.paintTo ? shop.paintFrom.clone().lerp(shop.paintTo, smooth(Math.min(1, shop.paintK))) : rig.base);
  if (shop.paintTo) { shop.paintK += dt * 1.2; if (shop.paintK >= 1) { rig.base.copy(shop.paintTo); shop.paintTo = null; } }
}
function openShop() {
  if (!rig) return;
  if (!shop.scene) buildShop();
  shop.on = true; shop.preview = null; shop.saved = { x: S.veh.x, z: S.veh.z, h: S.veh.h };
  S.inTruck = false; VR.vf = VR.vl = 0; VR.winch = null; cable.visible = false;
  scene.remove(rig.root); shopPlaceRig(0.016);
  $('shop').hidden = false; document.body.classList.add('inshop'); $('banner').hidden = true; $('card').hidden = true;
  if (document.pointerLockElement) document.exitPointerLock();
  shop.cat = shop.cat || 'wheels'; shopFrame('rigs'); Object.assign(shop.v, { yaw: 2.4, pitch: -0.3, dist: shop.want.dist + 4 }); shop.v.tgt.copy(shop.want.tgt);
  setTimeout(() => { if (shop.on) shopFrame(shop.cat); }, 700);
  sfx.liftHum(); renderShop();
}
function closeShop() {
  if (!shop.on) return;
  if (shop.preview) shopCancelPreview();
  shop.on = false; $('shop').hidden = true; document.body.classList.remove('inshop');
  shop.scene.remove(rig.root); scene.add(rig.root);
  if (rig.hood) rig.hood.rotation.x = 0; if (rig.engine) rig.engine.visible = false;
  const G = nearGarage();
  if (G && G.pad) { const far = Math.hypot(S.veh.x - G.pad.x, S.veh.z - G.pad.z) > 40; Object.assign(S.veh, { x: G.pad.x, z: G.pad.z, h: Math.PI }); if (far) toast('Your rig was trailered back to the shop and is parked on the pad.'); }
  VR.yC = [null, null, null, null];
  homeParked();
  save();
}
function shopTick(dt) {
  pollInput(dt); const P = I.P;
  if (P.esc || P.journal) { if (shop.preview) { shopCancelPreview(); renderShop(); } else closeShop(); return; }
  if (P.toolNext || P.toolPrev) { const i = SHOP_CATS.findIndex(c => c[0] === shop.cat); shopSetCat(SHOP_CATS[(i + (P.toolNext ? 1 : SHOP_CATS.length - 1)) % SHOP_CATS.length][0]); }
  if (I.lx || I.ly) { shop.user = true; shop.want.yaw -= I.lx * 1.6; shop.want.pitch = clamp(shop.want.pitch - I.ly * 1.2, -1.3, 0.35); }
  shop.t += dt;
  if (shop.cat === 'rigs' && !shop.user) shop.want.yaw += dt * 0.18;
  const v = shop.v, w = shop.want, k = Math.min(1, dt * 3.2);
  let dy = w.yaw - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw += dy * k;
  v.pitch += (w.pitch - v.pitch) * k; v.dist += (w.dist - v.dist) * k; v.tgt.lerp(w.tgt, k);
  shopPlaceRig(dt);
  // camera, kept inside the walls and above the floor
  const c = Math.cos(v.pitch), pos = new THREE.Vector3(v.tgt.x + Math.sin(v.yaw) * c * v.dist, v.tgt.y - Math.sin(v.pitch) * v.dist, v.tgt.z + Math.cos(v.yaw) * c * v.dist);
  pos.x = clamp(pos.x, -10.4, 10.4); pos.z = clamp(pos.z, -10.4, 10.4); pos.y = clamp(pos.y, 0.25, 5.2);
  shop.cam.position.copy(pos); shop.cam.lookAt(v.tgt); shop.cam.aspect = camera.aspect;
  { const side = $('shopSide').getBoundingClientRect(), cats = $('shopCats').getBoundingClientRect(), w = innerWidth, h = innerHeight, narrow = side.top > h * 0.4;
    const fx = narrow ? 0 : ((side.left - w) + (cats.right > 0 ? cats.right : 0)) / 2, fy = narrow ? (h - side.top) / 2 : 0;
    const k = renderer.domElement.width / w; shop.cam.setViewOffset(w * k, h * k, -fx * k, fy * k, w * k, h * k); }
  shop.cam.updateProjectionMatrix();
  // install animations: parts drop on and bounce, the impact gun chatters
  for (let i = shop.anims.length - 1; i >= 0; i--) {
    const a = shop.anims[i]; a.t += dt; const u = Math.min(1, a.t / a.d), e = 1 - Math.pow(1 - u, 3), bounce = Math.sin(u * Math.PI * 2.5) * (1 - u) * 0.08;
    if (a.o) { a.o.position.copy(a.p0).addScaledVector(a.from, 1 - e); a.o.position.y += bounce; a.o.scale.copy(a.s0).multiplyScalar(0.85 + 0.15 * e); }
    if (a.gunAt && shop.gun) { shop.gun.visible = u < 0.9; shop.gun.position.copy(a.gunAt).add(new THREE.Vector3(0.25, 0.1, 0.25)); shop.gun.rotation.set(0.4, shop.t * 3, Math.sin(shop.t * 40) * 0.15); }
    if (u >= 1) { if (a.o) { a.o.position.copy(a.p0); a.o.scale.copy(a.s0); } if (shop.gun) shop.gun.visible = false; shop.anims.splice(i, 1); }
  }
  if (shop.sparkT > 0) {
    shop.sparkT -= dt; const p = shop.sparks.geometry.attributes.position;
    for (let i = 0; i < 60; i++) { const sv = shop.sparkV[i]; sv.y -= 9.8 * dt; p.setXYZ(i, p.getX(i) + sv.x * dt, Math.max(0.01, p.getY(i) + sv.y * dt), p.getZ(i) + sv.z * dt); }
    p.needsUpdate = true; shop.sparks.material.opacity = Math.min(0.9, shop.sparkT * 2); shop.sparks.visible = shop.sparkT > 0;
  }
  present(shop.scene, shop.cam);
}
function shopBurst(at) {
  const p = shop.sparks.geometry.attributes.position;
  for (let i = 0; i < 60; i++) { p.setXYZ(i, at.x, at.y, at.z); shop.sparkV[i].set(rand(-1.5, 1.5), rand(0.5, 3), rand(-1.5, 1.5)); }
  p.needsUpdate = true; shop.sparkT = 0.8; shop.sparks.visible = true;
}
// Rebuild the rig in the shop and animate whatever is new on it.
function shopRebuild(animate, focus) {
  const before = new Set(); rig.body.traverse(o => { if (o.userData.part) before.add(o.userData.part + '|' + o.position.x.toFixed(2)); });
  const oldDia = rig.spec.dia, oldLift = rig.spec.lift;
  const pos = { ...S.veh }; buildRig(); Object.assign(S.veh, pos);
  shop.scene.add(rig.root); scene.remove(rig.root); shopPlaceRig(0.001);
  if (!animate) return;
  let hit = null;
  rig.body.children.forEach(o => {
    if (!o.userData.part || before.has(o.userData.part + '|' + o.position.x.toFixed(2))) return;
    const wp = o.getWorldPosition(new THREE.Vector3()); hit = hit || wp;
    shop.anims.push({ o, t: 0, d: 0.7, p0: o.position.clone(), s0: o.scale.clone(), from: new THREE.Vector3(0, 0.7, 0), gunAt: wp });
  });
  if (focus === 'wheels' && Math.abs(rig.spec.dia - oldDia) > 0.001 || focus === 'tyres') rig.wheels.forEach((o, i) => { const wp = o.getWorldPosition(new THREE.Vector3()); hit = hit || wp; shop.anims.push({ o, t: -i * 0.18, d: 0.6, p0: o.position.clone(), s0: o.scale.clone(), from: new THREE.Vector3(Math.sign(o.position.x) * 0.6, 0.15, 0), gunAt: wp }); });
  if (focus === 'lift' && rig.spec.lift !== oldLift) { shop.anims.push({ o: rig.body, t: 0, d: 0.9, p0: rig.body.position.clone(), s0: rig.body.scale.clone(), from: new THREE.Vector3(0, oldLift - rig.spec.lift, 0) }); hit = rig.wheels[0].getWorldPosition(new THREE.Vector3()); }
  if (hit) { shopBurst(hit); sfx.impact(); setTimeout(() => sfx.ratchet(), 450); setTimeout(() => sfx.clunk(), 700); }
  else { sfx.ratchet(); setTimeout(() => sfx.clunk(), 300); }
}
function shopSetCat(cat) { shop.cat = cat; if (shop.preview) shopCancelPreview(); shopFrame(cat); renderShop(); sfx.click && sfx.click(); }
function shopCancelPreview() {
  const pv = shop.preview; if (!pv) return; shop.preview = null;
  const c = cfg();
  if (pv.kind === 'part') { c.parts = pv.parts; shopRebuild(false); }
  else if (pv.kind === 'color') { c[pv.key] = pv.old; shopRebuild(false); }
}
const SLOT_FOCUS = { size: 'tyres', tread: 'tyres', rim: 'tyres', lift: 'lift' };
function shopPick(slotId, oid) {
  const c = cfg(), slot = SLOT[slotId], o = slot.opts.find(x => x.id === oid);
  const base = shop.preview && shop.preview.kind === 'part' ? shop.preview.parts : c.parts;
  if (base[slotId] === o.id && !shop.preview) return;
  const lock = slotLock({ ...c, parts: { ...base } }, slotId, o); if (lock) { toast(lock + '.'); sfx.error && sfx.error(); return; }
  if (shop.preview) shopCancelPreview();
  const parts = { ...c.parts }, note = [];
  c.parts = { ...c.parts, [slotId]: o.id };
  if (slotId === 'lift') { const sz = opt('size', c); if (sz.need > o.rank) { const fit = SLOT.size.opts.filter(x => x.need <= o.rank && owns(c, 'size', x)).pop(); c.parts.size = fit.id; note.push(`${sz.name} tyres won't clear: ${fit.name.toLowerCase()} go back on.`); } }
  if (slotId === 'fbump' && !o.model && c.parts.winch !== 'none') { c.parts.winch = 'none'; note.push('The winch comes off with it (you keep it).'); }
  if (slotId === 'diff' && !o.lock) c.lock = false;
  if (slotId === 'rim' && o.id !== 'bead' && c.air === 'low') c.air = 'trail';
  if (owns(c, slotId, o)) { shopRebuild(true, SLOT_FOCUS[slotId] || slotId); toast(`${o.name} fitted.${note.length ? ' ' + note.join(' ') : ''}`); save(); }
  else { shop.preview = { kind: 'part', slot: slotId, opt: o, parts, note }; shopRebuild(false); }
  renderShop();
}
function shopBuy() {
  const pv = shop.preview; if (!pv) return; const c = cfg();
  if (pv.kind === 'part') {
    if (S.cash < pv.opt.price) { toast(`Not enough cash: ${money(pv.opt.price)} needed.`); return; }
    S.cash -= pv.opt.price; sfx.cash(); c.bought[ownKey(pv.slot, pv.opt.id)] = 1; shop.preview = null;
    const keep = { ...c.parts }; c.parts = pv.parts; shopRebuild(false); c.parts = keep; shopRebuild(true, SLOT_FOCUS[pv.slot] || pv.slot);
    toast(`${pv.opt.name} bought and fitted.${pv.note.length ? ' ' + pv.note.join(' ') : ''}`);
  } else if (pv.kind === 'color') {
    if (S.cash < pv.price) { toast(`Not enough cash: ${money(pv.price)} needed.`); return; }
    S.cash -= pv.price; sfx.cash(); sfx.spray(); shop.preview = null;
    if (pv.key === 'paint') { c.dirt = 0; shop.paintFrom = new THREE.Color(pv.old); shop.paintTo = new THREE.Color(c.paint); shop.paintK = 0; }
    toast(pv.key === 'paint' ? 'Fresh paint, laid down in the booth.' : 'Colour changed.');
  }
  save(); renderShop();
}
function shopStats(sp, base) {
  const rows = [['Power', s => s.power / Math.sqrt(s.mass), 12, s => (s.power / Math.sqrt(s.mass)).toFixed(1)], ['Top speed', s => s.top, 27, s => Math.round(s.top * 3.6) + ' km/h'],
    ['Clearance', s => s.clear, 0.9, s => Math.round(s.clear * 100) + ' cm'], ['Flotation', s => 1 - s.float, 0.85, s => Math.round((1 - s.float) * 100) + '%'],
    ['Articulation', s => s.travel + s.art, 0.75, s => Math.round((s.travel + s.art) * 100) + ' cm'], ['Mud grip', s => s.mudT + s.soft, 1.1, s => Math.round((s.mudT + s.soft) * 100)],
    ['Snow grip', s => s.snowT + s.soft, 1.1, s => Math.round((s.snowT + s.soft) * 100)], ['Sand grip', s => s.sandT + s.soft, 1.1, s => Math.round((s.sandT + s.soft) * 100)],
    ['Armour', s => s.armor, 0.85, s => Math.round(s.armor * 100) + '%'], ['Winch', s => s.winch ? s.winch.pull : 0, 7, s => s.winch ? s.winch.line + ' m' : 'none'],
    ['Range', s => s.tank / s.burn / 1000, 9, s => (s.tank / s.burn / 1000).toFixed(1) + ' km'], ['Jerry cans', s => s.cans, 6, s => s.cans]];
  return `<div class="rigstats shopstats">${rows.map(([l, f, max, t]) => {
    const v = f(sp), b = base ? f(base) : v, d = v - b, pct = x => clamp(x / max * 100, 3, 100);
    const delta = Math.abs(d) > 1e-4 ? `<b class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}</b>` : '';
    return `<div class="stat2"><span>${l}</span><div class="bar">${base ? `<s style="width:${pct(b)}%"></s>` : ''}<i style="width:${pct(v)}%" class="${d > 1e-4 ? 'up' : d < -1e-4 ? 'dn' : ''}"></i></div><em>${t(sp)} ${delta}</em></div>`;
  }).join('')}</div>`;
}
function renderShop() {
  if (!shop.on) return;
  const id = rig.id, C = CHASSIS[id], c = cfg(), pv = shop.preview;
  const repairCost = Math.round((100 - c.cond) * 14) + ((c.flat ?? -1) >= 0 ? 60 : 0) + Math.max(0, spareMax() - (c.spares ?? spareMax())) * 120;
  $('shopName').textContent = C.name; $('shopReal').textContent = `${C.real} · condition ${Math.round(c.cond)}% · ${Math.round(c.dirt * 100)}% dirty`;
  $('shopCash').textContent = money(S.cash);
  $('shopRepair').textContent = repairCost ? `Repair · ${money(repairCost)}` : 'No repairs needed'; $('shopRepair').disabled = !repairCost;
  $('shopWash').disabled = c.dirt < 0.02;
  $('shopCats').innerHTML = SHOP_CATS.map(([k, n]) => `<button class="${shop.cat === k ? 'on' : ''}" data-cat="${k}">${n}</button>`).join('');
  let html = '';
  if (shop.cat === 'paint') {
    const sw = (list, cur, kind) => list.map(([n, h]) => `<button class="sw${cur === h ? ' on' : ''}" data-kind="${kind}" data-col="${h}" title="${n}" aria-label="${n}" style="background:${h === 'body' ? c.paint : h}">${h === 'body' ? '=' : ''}</button>`).join('');
    html += `<h3>Body paint · $150</h3><div class="swatches">${sw(PAINTS, c.paint, 'paint')}<label class="custom">Custom <input type="color" id="gCustom" value="${c.paint}"></label></div>
      <h3>Armour & bumpers · $80</h3><div class="swatches">${sw(ACCENTS, c.accent, 'accent')}</div><h3>Wheels · $60</h3><div class="swatches">${sw(RIMS, c.rim, 'rim')}</div>
      <p class="hint">Tap a colour to see it on the rig before you pay.</p>`;
  } else if (shop.cat === 'rigs') {
    html += `<div class="parts">${Object.keys(CHASSIS).map(k => { const K = CHASSIS[k], mine = S.garage.owned[k];
      return `<button class="part rigcard${k === id ? ' on' : ''}" data-rig="${k}"><b>${esc(K.name)}</b><small class="st">${k === id ? 'On the lift' : mine ? 'In your garage · swap' : money(K.price)}</small><small><i>${esc(K.real)}</i></small><small>${esc(K.desc)}</small></button>`; }).join('')}</div>
      <p class="hint">Every rig keeps its own parts, paint and fuel.</p>`;
  } else {
    const parts = pv && pv.kind === 'part' ? pv.parts : c.parts;
    for (const slot of SLOTS.filter(s => s.cat === shop.cat)) {
      html += `<h3>${esc(slot.name)}</h3><div class="parts">` + slot.opts.map(o => {
        const on = parts[slot.id] === o.id, trying = pv && pv.slot === slot.id && pv.opt.id === o.id, have = owns(c, slot.id, o), lock = slotLock({ ...c, parts }, slot.id, o);
        const st = trying ? 'Previewing' : on ? 'Fitted' : lock ? lock : have ? (o.price ? 'Owned · fit free' : 'Fit') : money(o.price);
        return `<button class="part${on ? ' on' : ''}${trying ? ' try' : ''}${lock && !on ? ' locked' : ''}" data-slot="${slot.id}" data-id="${o.id}"><b>${esc(o.name)}</b><small class="st">${esc(st)}</small>${o.desc ? `<small>${esc(o.desc)}</small>` : ''}</button>`;
      }).join('') + '</div>';
    }
  }
  const base = pv ? (() => { const keep = c.parts, kc = { paint: c.paint, accent: c.accent, rim: c.rim }; if (pv.kind === 'part') c.parts = pv.parts; else c[pv.key] = pv.old; const b = rigSpec(id); c.parts = keep; Object.assign(c, kc); return b; })() : null;
  html += `<h3>${pv ? 'With this part' : 'This rig'}</h3>` + shopStats(rigSpec(id), base);
  $('shopList').innerHTML = html;
  $('shopConfirm').hidden = !pv;
  if (pv) {
    const price = pv.kind === 'part' ? pv.opt.price : pv.price;
    $('shopTry').innerHTML = `<b>${esc(pv.kind === 'part' ? pv.opt.name : pv.name)}</b><small>${pv.note && pv.note.length ? esc(pv.note.join(' ')) : 'Previewing on your rig'}</small>`;
    $('shopBuy').textContent = `Buy & fit · ${money(price)}`; $('shopBuy').disabled = S.cash < price;
  }
  const L = $('shopList');
  $('shopCats').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => shopSetCat(b.dataset.cat));
  L.querySelectorAll('.part[data-slot]').forEach(b => b.onclick = () => shopPick(b.dataset.slot, b.dataset.id));
  L.querySelectorAll('.sw').forEach(b => b.onclick = () => shopColor(b.dataset.kind, b.dataset.col));
  const cu = $('gCustom'); if (cu) cu.oninput = () => shopColor('paint', cu.value);
  L.querySelectorAll('.part[data-rig]').forEach(b => b.onclick = () => shopRig(b.dataset.rig));
}
function shopColor(kind, col) {
  const c = cfg(); const cur = shop.preview && shop.preview.kind === 'color' && shop.preview.key === kind ? shop.preview.old : c[kind];
  if (shop.preview) shopCancelPreview();
  if (cur === col) { renderShop(); return; }
  shop.preview = { kind: 'color', key: kind, old: cur, price: { paint: 150, accent: 80, rim: 60 }[kind], name: kind === 'paint' ? 'New body paint' : kind === 'accent' ? 'Armour colour' : 'Wheel colour' };
  c[kind] = col; shopRebuild(false); renderShop();
}
function shopRig(k) {
  const owned = S.garage.owned; if (k === rig.id) return;
  if (shop.preview) shopCancelPreview();
  if (!owned[k]) { if (S.cash < CHASSIS[k].price) { toast(`Not enough cash: ${money(CHASSIS[k].price)} needed.`); return; } S.cash -= CHASSIS[k].price; sfx.cash(); owned[k] = defaultCfg(k); toast(`Bought the ${CHASSIS[k].name}! It rolls onto the lift.`); }
  shop.scene.remove(rig.root); S.garage.active = k; buildRig(); scene.remove(rig.root); shopPlaceRig(0.001);
  shop.anims.push({ o: rig.root, t: 0, d: 1.1, p0: rig.root.position.clone(), s0: rig.root.scale.clone(), from: new THREE.Vector3(0, 0, 9) }); sfx.clunk();
  save(); shopFrame('rigs'); renderShop();
}
$('shopClose').onclick = () => closeShop();
$('shopCancel').onclick = () => { shopCancelPreview(); renderShop(); };
$('shopBuy').onclick = () => shopBuy();
$('shopRepair').onclick = () => { const c = cfg(); const cost = Math.round((100 - c.cond) * 14) + ((c.flat ?? -1) >= 0 ? 60 : 0) + Math.max(0, spareMax() - (c.spares ?? spareMax())) * 120; if (!cost) return; if (S.cash < cost) { toast(`Not enough cash: ${money(cost)} needed.`); return; } const fin = q => { S.cash -= cost; sfx.cash(); c.cond = q >= 0.8 ? 100 : Math.round(c.cond + (100 - c.cond) * (0.5 + 0.5 * q)); c.flat = -1; c.spares = spareMax(); c.misfire = false; rig.spec = rigSpec(rig.id); shopRebuild(true, 'tyres'); toast(c.cond >= 100 ? 'Frame welded, dents knocked out, tyres fixed, spares restocked.' : `Patched up to ${c.cond}%: a neater weld would have saved more.`); save(); renderShop(); };
  if (c.cond < 95) MG.run('weld', { title: 'Weld the cracked frame rail' }).then(r => { if (!r.quit) fin(r.q ?? 0.5); }); else fin(1); };
$('shopWash').onclick = () => { const c = cfg(); if (S.cash < 20) return; S.cash -= 20; c.dirt = 0; sfx.splash && sfx.splash(); toast('Pressure-washed. Fresh out of the bay.'); save(); renderShop(); };
{ // orbit the rig: drag to turn, wheel or pinch to zoom
  const dz = $('shopDrag'), pts = new Map(); let pinch = 0;
  dz.addEventListener('pointerdown', e => { dz.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); audioInit(); });
  dz.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) { shop.user = true; shop.want.yaw -= (e.clientX - p.x) * 0.008; shop.want.pitch = clamp(shop.want.pitch - (e.clientY - p.y) * 0.006, -1.3, 0.35); }
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) shop.want.dist = clamp(shop.want.dist * pinch / d, 1.6, 12); pinch = d; }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  dz.addEventListener('pointerup', up); dz.addEventListener('pointercancel', up);
  dz.addEventListener('wheel', e => { e.preventDefault(); shop.want.dist = clamp(shop.want.dist * (1 + Math.sign(e.deltaY) * 0.1), 1.6, 12); }, { passive: false });
}

// gamepad menu navigation: one shared highlight for every menu, on any screen
let NAV = null;
function navTick(dt) {
  if (!NAV) NAV = new PadNav({
    minigame: () => !!(MG && MG.on), padMode: () => I.mode === 'pad',
    closeDlg: () => DLG && DLG.close(), phoneBack: () => { if (!PHN) return; if (PHN.app && PHN.app !== 'home') PHN.go('home'); else PHN.close(); },
    closeShop: () => { if (shop.preview) { shopCancelPreview(); renderShop(); } else closeShop(); }, closePanels, tick: () => sfx.tick ? sfx.tick() : null,
  });
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null;
  if (gp && I.mode !== 'pad' && (gp.buttons.some(b => b.pressed) || gp.axes.some(a => Math.abs(a) > 0.4))) { I.mode = 'pad'; document.body.classList.remove('touch'); document.body.classList.add('pad'); }
  NAV.tick(dt, gp);
}
function tick(now) {
  requestAnimationFrame(tick);
  const cap = frameCap();
  if (cap && now - PERF.lastDraw < 1000 / cap - 4) return; // skip this vsync: saves battery and heat
  perfTrack(now - PERF.lastDraw, cap); PERF.lastDraw = now;
  if (settings.battery && playing) { renderer.shadowMap.autoUpdate = false; if (++PERF.shadowSkip % 2 === 0) renderer.shadowMap.needsUpdate = true; } else renderer.shadowMap.autoUpdate = true;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  navTick(dt);
  if (!CR.root) return;
  if (creator) { creatorTick(dt); return; }
  if (MG && MG.on) { MG.tick(dt); if (shop.on) shopTick(0); else present(); return; }
  if (shop.on) { shopTick(dt); return; }
  if (!playing) {
    titleT += dt * 0.05;
    const R = area('hq');
    camera.position.set(R.x + Math.cos(titleT) * 38, R.h + 16, R.z + Math.sin(titleT) * 38);
    camera.lookAt(R.x, R.h + 3, R.z);
    updateSky(new THREE.Vector3(R.x, R.h, R.z));
    scene.fog.far = baseFog; scene.fog.near = 160;
    worldFx(dt, true);
    present();
    return;
  }
  if (HUNTFX.replay) { // slow-motion bullet cam owns the frame (real time, so it is never longer than ~3 s)
    if (HUNTFX.replayTick(now, navigator.getGamepads ? navigator.getGamepads() : null)) { updateSky(camera.position); present(); return; }
  }
  pollInput(dt);
  const P = I.P;
  if (PH && PH.on) { PH.update(dt, Object.assign({ k: c => keys.has(c) }, I)); updateSky(new THREE.Vector3(S.p.x, S.p.y, S.p.z)); updateWater(0); present(); return; }
  if (PHN && PHN.on) { if (P.esc || P.phone) PHN.close(); else PHN.status(); if (GUIDE) GUIDE.update(dt); if (XT) XT.update(dt, false); present(); return; }
  if (panelOpen()) {
    if (P.esc || (P.journal && !$('panel').hidden) || (P.map && !$('bigmap').hidden)) closePanels();
    else if (P.map) { $('panel').hidden = true; openMap(); }
    present();
    return;
  }
  if (P.phone) { PHN.open(); return; }
  if (P.journal || P.esc) { openPanel(); return; }
  if (P.map) { openMap(); return; }
  if (pauseGuard && collapsing) { present(); return; }

  // time & needs
  S.time += dt * 24 / DAY_SECONDS;
  if (S.time >= 24) { S.time -= 24; S.day++; }
  const night = S.time < 6 || S.time > 20;
  const nearFire = litFires(6).length > 0;
  for (const f of S.fires || []) if (f.lit && (f.fuel -= dt * (wx.k > 0.5 && !wx.snowy ? 1.6 : 1)) <= 0) { f.lit = false; toast(Math.hypot(f.x - S.p.x, f.z - S.p.z) < 30 ? 'Your fire has burned down to cold ashes.' : ''); }
  const SP = area('spring'), inSpring = Math.hypot(S.p.x - SP.x, S.p.z - SP.z) < SP.pool + 1;
  const nearCabin = AREAS.some(A => A.kind === 'outpost' && Math.hypot(S.p.x - A.x, S.p.z - A.z) < 9);
  const warmSrc = S.inTruck || nearFire || inSpring || nearCabin;
  S.hunger = Math.max(0, S.hunger - dt * 100 / (DAY_SECONDS * 1.4) * (CAR ? CAR.mods.drain : 1) * (SV && SV.has('sick') ? 1.5 : 1));
  const wDepth = waterAt(S.p.x, S.p.z) - groundAt(S.p.x, S.p.z);
  void night; void warmSrc;
  // wet clothes: soaked by swimming or by standing out in the rain; they dry by the fire, in the rig, or in the sun
  if (!S.inTruck && !nearCabin && wx.k > 0.4 && !wx.snowy) S.soaked = Math.min(1, (S.soaked || 0) + dt * wx.k * 0.006 * (1 - GEARO.rain));
  if (S.soaked > 0) { S.soaked = Math.max(0, S.soaked - dt * (nearFire || S.inTruck || nearCabin ? 0.05 : inSpring ? 0 : 0.004 * (0.3 + dayK))); if (!warmSrc) S.warmth = Math.max(0, S.warmth - dt * S.soaked * 0.5); }
  if (SV && !collapsing) SV.update(dt, { season: seasonNow, region: regionAt(S.p.x, S.p.z).id, hour: S.time, alt: S.p.y, wx, wind: S.wind ? S.wind.spd : 0, swimming, wDepth: iceAt(S.p.x, S.p.z) ? 0 : wDepth, inSpring, indoors: nearCabin || inLodge(), inTruck: S.inTruck || !!(CO && CO.ride), nearFire, inTent: !!(S.camp && S.camp.tent && Math.hypot(S.camp.tent.x - S.p.x, S.camp.tent.z - S.p.z) < 3), moving: Math.hypot(S.p.vx || 0, S.p.vz || 0) > 0.3 && !S.inTruck, sprint: I.sprint && Math.hypot(S.p.vx || 0, S.p.vz || 0) > 4, climbing: CL.on, dayK, look: S.look, mods: CAR.mods, resting: false });

  // actions
  if (P.tool >= 0) setTool(P.tool);
  if (P.view) toggleView();
  if (P.camp) buildFire();
  if (aimState() && (P.toolNext || P.toolPrev)) opticZoom(P.toolPrev ? 1 : -1);
  else { if (P.toolNext) setTool(S.tool + 1); if (P.toolPrev) setTool(S.tool - 1); }
  if (P.eat && !S.inTruck) eat();
  if (P.reload && S.tool === 1) startReload();
  cycleT = Math.max(0, cycleT - dt);
  if (reloadT > 0) { reloadT -= dt; if (reloadT <= 0) { const G = gun(), n = Math.min(G.single ? 1 : G.mag - magN(), ammoN()); setMag(magN() + n); addAmmo(G.cal, -n); if (G.single && magN() < G.mag && ammoN() > 0) { reloadT = G.reload * (CAR ? CAR.mods.reload : 1); sfx.click(); } } }
  if (S.inTruck) {
    const c = cfg();
    if (P.winch) toggleWinch();
    if (P.low) { c.low = !c.low; sfx.clunk(); toast(c.low ? '4LO: low range engaged. Slow, strong, steady.' : '4HI: high range.'); }
    if (P.lock) { if (!rig.spec.lockers) toast('No lockers fitted. Buy them at a garage.'); else { c.lock = !c.lock; sfx.clunk(); toast(c.lock ? 'Diffs locked: all four wheels pull together.' : 'Diffs unlocked.'); } }
  }
  if (ragOn()) { if (CL.hang && P.use && !CL.lower) { CL.lower = true; toast('Lowering you down…'); } else if (CL.hang && P.interact) grabRock(); }
  else if (P.interact && fish.state === 'idle') { const o = interactions(); if (o.length) o[0].fn(); }
  else if (!S.inTruck && !S.onTower && P.use && !swimming && !CL.on && !(HOR && HOR.riding && S.tool !== 0) && !(RIV && RIV.on && S.tool !== 2 && S.tool !== 0)) {
    if (S.tool === 1) shoot();
    else if (S.tool === 2 && fish.state === 'idle') startCast();
    else if (S.tool === 3) placeCamp();
    else if (S.tool === 0) { const o = interactions(); if (o.length) o[0].fn(); }
  }

  updateRig(dt);
  if (!S.inTruck) updatePlayer(dt); else player.visible = false;
  updateCamera(dt);
  updateFishing(dt);
  updateAnimals(dt); updateSign(dt); if (GUIDE) GUIDE.update(dt); if (XT) XT.update(dt, true);
  if (P.radio && XT) { if (S.inTruck) XT.radioToggle(); else toast('The radio is in the rig.'); }
  if (S.stink > 0) S.stink = Math.max(0, S.stink - dt * (swimming || inSpringNow() ? 30 : 1));
  if (FA) FA.update(dt, { x: S.p.x, z: S.p.z, inTruck: S.inTruck, speed: S.inTruck ? Math.abs(VR.vf) : 0, sprint: I.sprint && !!(I.mx || I.my), aim: I.aim, onTower: S.onTower, moving: !!(I.mx || I.my) && !S.inTruck, face: S.p.face, spray: (S.look.extra === 'spray') || (S.inv.spray > 0), stink: S.stink || 0, senseK: (S.inTruck ? 1 : GEARO.sense) * (CAR ? CAR.mods.sense * (I.sprint && CAR.mods.quietRun ? 0.67 : 1) * (DOGS && DOGS.a && S.dog && S.dog.cmd !== 'stay' ? 1.1 : 1) : 1), yell: yellT > 0, sprayNow: sprayNowT > 0, alone: !(CO && CO.peers.size) && !(DOGS && DOGS.a), hurt: !!(S.body && (S.body.hp < 45 || S.body.inj.some(i => i.type === 'cut' && !i.treated))), torch: !!S.torch && !S.inTruck, torchHits });
  newTick(dt);
  for (const A of AREAS) if (!S.found[A.id] && Math.abs(S.p.x - A.x) < 45 && Math.hypot(S.p.x - A.x, S.p.z - A.z) < (A.kind === 'meadow' ? 40 : 20)) discover(A);

  if (cashSeen == null) cashSeen = S.cash; if (S.cash > cashSeen) S.earned = (S.earned || 0) + S.cash - cashSeen; cashSeen = S.cash; // career earnings unlock market tiers
  const focus = new THREE.Vector3(S.p.x, S.p.y, S.p.z);
  updateSky(focus);
  if (iso() && !S.onTower && !(I.aim && S.tool === 1)) { const cd = camera.position.distanceTo(isoCam.t || camera.position); scene.fog.near = cd + 70; scene.fog.far = baseFog; GP.hazeStart = cd + 25; }
  else { scene.fog.far = baseFog; scene.fog.near = 150; GP.hazeStart = 30; }
  updateWeather(dt);
  document.body.classList.toggle('scoped', !!opticK);
  if (opticK) { // glass optics: magnification cuts through the haze (the target is effectively N times closer), and good glass gathers light
    const m = 1 + (opticK - 1) * 0.7; scene.fog.near *= m; scene.fog.far *= m; GP.hazeStart *= m; GP.hazeK /= m;
    const low = 1 - dayK; GP.expo *= 1 + 0.06 * dayK + (1.1 + 0.05 * opticK) * low; GP.vig *= 0.35; GP.contrast *= 1 + 0.05 * dayK; // daylight: crisper, not brighter (snow would blow out); dusk: much brighter
  }
  updateWater(dt);
  updateSurfaces(dt, S.p.x, S.p.z);
  updateSpray(dt); updateDust(dt);
  const dark = Math.max(1 - dayK, wx.k * 0.75 + wx.c * 0.25);
  if (I.P.torch && !S.inTruck) { S.torch = !S.torch; sfx.click(); toast(S.torch ? 'Flashlight on.' : 'Flashlight off.'); }
  if (dark > 0.55 && !S.torch && !S.inTruck && !S.torchHint && playing) { S.torchHint = 1; toast(`It's getting dark. Flashlight: ${keyName('torch')}.`); }
  const tOn = S.torch && !S.inTruck && !ragOn();
  torch.intensity = tOn ? 70 : 0; torchSpill.intensity = tOn ? 6 + dark * 6 : 0;
  if (tOn) {
    const eye = fpView || aimState() || CL.on, f = new THREE.Vector3();
    if (eye) { camera.getWorldDirection(f); torch.position.copy(camera.position).addScaledVector(f, 0.3); torch.position.y -= 0.15; }
    else { f.set(Math.sin(S.p.face), -0.28, Math.cos(S.p.face)).normalize(); torch.position.set(S.p.x + f.x * 0.35, S.p.y + 1.35, S.p.z + f.z * 0.35); }
    torch.target.position.copy(torch.position).addScaledVector(f, 10); torchSpill.position.copy(torch.position); torchSpill.target.position.copy(torch.target.position);
  }
  lantern.intensity = !S.inTruck && !tOn && dark > 0.4 ? dark * 2.2 : 0; lantern.position.set(S.p.x, S.p.y + 2.2, S.p.z);
  const lb = cfg().parts.lights !== 'none';
  headlight.intensity = S.inTruck && dark > 0.3 ? (lb ? 140 : 60) * dark : 0; headlight.angle = lb ? 0.85 : 0.6;
  if (rig) { const lu = rig.trimMat.userData.u, on = S.inTruck && dark > 0.3 ? 1 : 0; lu.uHead.value = on; lu.uTail.value = (on ? 0.35 : 0) + (S.inTruck && VR.braking ? 0.65 : 0); }
  const LF = flames ? litFires(90).slice(0, 4) : [];
  if (LF.length) {
    const f0 = LF[0]; fireLight.position.set(f0.x, f0.y + 1.2, f0.z); fireLight.intensity = (1.5 + dark * 5) * (0.85 + Math.random() * 0.3) * (f0.fuel !== undefined ? clamp(f0.fuel / 60, 0.35, 1) : 1);
    flameP.forEach(q => { q.l += dt * rand(0.8, 1.4); if (q.l > 1) { q.l = 0; q.x = rand(-0.3, 0.3); q.z = rand(-0.3, 0.3); } });
    let n = 0;
    for (const f of LF) {
      const k = f.fuel !== undefined ? clamp(f.fuel / 60, 0.3, 1) : 1; // a dying fire sinks to embers
      flameP.forEach((q, i) => {
        dummy.position.set(f.x + q.x * (1 - q.l), f.y + 0.2 + q.l * 1.2 * k, f.z + q.z * (1 - q.l)); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar((1.4 - q.l) * (0.5 + 0.5 * k)); dummy.updateMatrix();
        flames.setMatrixAt(n, dummy.matrix); flames.setColorAt(n++, tmpC.setHex(q.l < 0.3 ? 0xffe070 : q.l < 0.6 ? 0xff8a2a : 0xc03a1a));
      });
    }
    flames.count = n; flames.instanceMatrix.needsUpdate = true; if (flames.instanceColor) flames.instanceColor.needsUpdate = true;
  } else { fireLight.intensity = 0; if (flames) flames.count = 0; }
  steamP.forEach((q, i) => { q.y += dt * 0.8; if (q.y > 5) { q.y = 0; q.x = SP.x + rand(-3, 3); q.z = SP.z + rand(-3, 3); } dummy.position.set(q.x, SP.h + 0.5 + q.y, q.z); dummy.scale.setScalar(1 + q.y * 0.4); dummy.updateMatrix(); steam.setMatrixAt(i, dummy.matrix); });
  steam.instanceMatrix.needsUpdate = true;
  muzzleT -= dt; muzzle.visible = muzzleT > 0;
  if (muzzle.visible) { const d = new THREE.Vector3(); camera.getWorldDirection(d); muzzle.position.copy(camera.position).addScaledVector(d, 2.2); muzzle.position.y -= 0.25; }
  water.position.x = Math.round(S.p.x / 10) * 10; water.position.z = Math.round(S.p.z / 10) * 10;
  for (let i = 0; i < cloudData.length; i++) {
    const c = cloudData[i]; c.x += dt * 4; if (c.x - S.p.x > 1500) c.x -= 3000; if (S.p.x - c.x > 1500) c.x += 3000; if (c.z - S.p.z > 1500) c.z -= 3000; if (S.p.z - c.z > 1500) c.z += 3000;
    dummy.position.set(c.x, c.y, c.z); dummy.scale.set(c.sx, c.sy, c.sz); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); clouds.setMatrixAt(i, dummy.matrix);
  }
  clouds.instanceMatrix.needsUpdate = true;
  cqTick(dt);
  if ((placeToasts.t = (placeToasts.t || 0) - dt) <= 0) { placeToasts.t = 0.25; placeToasts(); }
  if (AC) {
    const thr = S.inTruck ? Math.abs(I.my) : 0, on = S.inTruck && !VR.stall;
    // revs: a five-speed box with real shift points, so the note climbs through each gear and drops on the change;
    // blipping in neutral or wheelspin flares it, and it settles back to a loping idle
    const v = Math.abs(VR.vf) * (cfg().low ? 2.6 : 1), TOP = [0, 5, 9.5, 15, 22, 40];
    if (v > TOP[eng.gear] * 0.97 && eng.gear < 5) eng.gear++; else if (eng.gear > 1 && v < TOP[eng.gear - 1] * 0.72) eng.gear--;
    const lo = eng.gear > 1 ? TOP[eng.gear - 1] * 0.55 : 0, gearK = clamp((v - lo) / (TOP[eng.gear] - lo), 0, 1);
    const big = rig ? rigCyl(rig.id) : 6, redline = big === 8 ? 4200 : big === 4 ? 5200 : 4800, idle = big === 8 ? 700 : 780;
    if (rig) engineVoice(big, !!cfg().misfire);
    const rpmT = on ? idle + gearK * (redline - idle - 600) * (0.75 + thr * 0.25) + VR.slip * 1400 * thr + (v < 0.5 ? thr * 1600 : 0) : 0;
    eng.rpm = lerp(eng.rpm, rpmT, 1 - Math.exp(-dt * (rpmT > eng.rpm ? 4.5 : 3)));
    if (eng.src) eng.src.playbackRate.setTargetAtTime(Math.max(0.3, eng.rpm / ENG_RPM0) * (1 + (Math.random() - 0.5) * 0.004), AC.currentTime, 0.03);
    const load = clamp(thr * (0.6 + 0.4 * gearK), 0, 1), inCab = fpView && S.inTruck;
    eng.g.gain.value = lerp(eng.g.gain.value, on ? (0.07 + load * 0.07 + (eng.rpm / redline) * 0.03) * (inCab ? 0.8 : 1) : 0, 1 - Math.exp(-dt * 6));
    eng.f.frequency.value = lerp(eng.f.frequency.value, (inCab ? 0.7 : 1) * (160 + load * 900 + eng.rpm * 0.12), 1 - Math.exp(-dt * 8)); // open throttle opens the exhaust note
    eng.body.frequency.value = 60 + eng.rpm * 0.012;
    eng.intake.g.gain.value = lerp(eng.intake.g.gain.value, on ? load * 0.006 * (eng.rpm / redline) : 0, 1 - Math.exp(-dt * 6)); eng.intake.f.frequency.value = 400 + eng.rpm * 0.15;
    // tyres: the surface under the most wheels sets the voice, speed sets the level
    const surf = VR.surf || 'dirt', sp = S.inTruck ? Math.abs(VR.vf) : 0, TY = { dirt: [1400, 0.9, 1], sand: [900, 0.6, 0.8], snow: [2600, 2.5, 0.9], powder: [1800, 1.2, 0.8], mud: [300, 1.5, 1.2], rock: [600, 0.9, 0.6], slickrock: [420, 1.2, 0.55], salt: [2000, 0.8, 0.7], water: [700, 0.6, 1.1] }[surf] || [1200, 1, 0.8];
    tyreNode.f.frequency.value = lerp(tyreNode.f.frequency.value, TY[0] * (0.8 + Math.min(0.6, sp * 0.02)), 1 - Math.exp(-dt * 4)); tyreNode.f.Q.value = TY[1];
    tyreNode.g.gain.value = lerp(tyreNode.g.gain.value, Math.min(0.045, sp * 0.0022 * TY[2] + VR.slip * 0.02 * (sp > 0.5 ? 1 : 0.4)), 1 - Math.exp(-dt * 6));
    if (S.inTruck && sp > 2 && (surf === 'dirt' || surf === 'rock') && Math.random() < dt * sp * 0.6) noiseHit(0.03, rand(2500, 4200), 0.012, 'bandpass', 4); // gravel pinging the arches
    // insects: crickets at night outside the alpine snow, cicadas on hot afternoons in the desert and sage
    const night = 1 - dayK, hot = dayK * clamp(1 - Math.abs(S.time - 14.5) / 4, 0, 1);
    crickets.g.gain.value = lerp(crickets.g.gain.value, fxBiome > -0.25 || !(S.snowExtra > 0.2) ? night * 0.007 * (1 - wx.k) : 0, 1 - Math.exp(-dt));
    cicadas.g.gain.value = lerp(cicadas.g.gain.value, fxBiome > -0.25 ? hot * 0.004 * (1 - wx.k) * (fxBiome > 0.27 ? 1.3 : 0.8) : 0, 1 - Math.exp(-dt));
    winchNode.g.gain.value = lerp(winchNode.g.gain.value, VR.winch ? 0.05 : 0, Math.min(1, dt * 6));
    winchNode.o.frequency.value = 90 + Math.sin(now / 60) * 6;
    // gusting wind: stronger up high, on the lookout and in storms
    gustT -= dt; if (gustT <= 0) { gustT = rand(1.5, 4); gustTo = Math.random(); }
    gust = lerp(gust, gustTo, Math.min(1, dt * 0.8));
    const windK = (0.015 + (S.onTower ? 0.05 : 0) + Math.min(0.05, Math.max(0, S.p.y) / 700) + wx.k * 0.04) * (fxBiome < -0.25 ? 1.25 : 1) * (S.inTruck ? 0.6 : 1);
    wind.g.gain.value = windK * (0.5 + gust);
    wind.f.frequency.value = 260 + gust * 500 + wx.k * 300;
    waterNode.g.gain.value = lerp(waterNode.g.gain.value, nearWater ? 0.03 : 0, Math.min(1, dt));
    // cab and tent muffle the outdoors; rain drums on the roof instead
    const indoor = S.inTruck ? 1 : (S.sleeping || (HOME && HOME.inside)) ? 0.8 : 0;
    ambBus.frequency.value = fin(lerp(ambBus.frequency.value, indoor ? 700 : 18000, 1 - Math.exp(-dt * 5)), 18000);
    roofNode.g.gain.value = fin(lerp(roofNode.g.gain.value, indoor && !wx.snowy ? wx.k * 0.06 : 0, Math.min(1, dt * 2)));
    roofNode.f.frequency.value = S.inTruck ? 380 : 620;
    // trees hiss in the wind; the high country roars
    leafNode.g.gain.value = fin(lerp(leafNode.g.gain.value, treeNear * (0.004 + gust * 0.01) * (0.5 + ((S.wind && S.wind.spd) || 2) * 0.1), Math.min(1, dt)));
    alpNode.g.gain.value = fin(lerp(alpNode.g.gain.value, (fxBiome < -0.25 ? 0.025 : 0) * (0.4 + gust) + Math.min(0.03, Math.max(0, S.p.y - 120) / 3000), Math.min(1, dt)));
    echoCT -= dt; if (echoCT <= 0) { echoCT = 2; echoC = fin(echoK(), 0.4); }
    ambT -= dt;
    if (ambT <= 0) {
      const dawn = Math.exp(-(((S.time - 6.8) / 1.2) ** 2)), dusk = Math.exp(-(((S.time - 18.6) / 0.9) ** 2));
      ambT = rand(1.5, 5) / (1 + dawn * 2.5 + dusk * 1.2) * (S.time > 11 && S.time < 16 ? 1.6 : 1);
      const a = Math.random() * 6.283, d = rand(25, 120), x = S.p.x + Math.cos(a) * d, z = S.p.z + Math.sin(a) * d;
      if (dayK > 0.6 && !S.inTruck && wx.k < 0.6) atPos(x, z, sfx.chirp, 0.1);
      else if (dayK < 0.3) { if (Math.random() < 0.08) atPos(x, z, sfx.owl, 0.4); else if (Math.random() < 0.05) atPos(S.p.x + Math.cos(a) * 300, S.p.z + Math.sin(a) * 300, sfx.coyote, 0.7); else sfx.cricket(); }
      // the region's own voices
      const r2 = Math.random();
      if (fxBiome > 0.27) { if (dayK > 0.5 && r2 < 0.25) atPos(x, z, VOICE.raven, 0.3); else if ((dawn > 0.3 || dusk > 0.3) && r2 < 0.5) atPos(x, z, VOICE.wren, 0.5 + echoC * 0.3); else if (echoC > 0.6 && r2 < 0.04) atPos(x, z, VOICE.rockfall, 0.6); }
      else if (fxBiome < -0.25) { if (dayK > 0.4 && r2 < 0.2 && surfaceAt(S.p.x, S.p.z).snow < 0.3) atPos(x, z, VOICE.pika, 0.2); else if (treeNear > 0.3 && gust > 0.6 && r2 < 0.35) atPos(x, z, VOICE.creak, 0.1); }
      else if (treeNear > 0.3 && dayK > 0.5 && r2 < 0.18) atPos(x, z, VOICE.woodpecker, 0.25);
      if (nearWater && r2 > 0.6) atPos(S.p.x + Math.cos(a) * 8, S.p.z + Math.sin(a) * 8, VOICE.lap, 0.05);
      // bulls bugle from across the meadow
      if (Math.random() < 0.12) { const bull = animals.find(b => b.kind === 'elk' && b.buck && b.state !== 'dead' && !b.wound); if (bull && Math.hypot(bull.x - S.p.x, bull.z - S.p.z) > 25) atPos(bull.x, bull.z, sfx.bugle, 0.5); }
    }
  }
  streamChunks(S.p.x, S.p.z, false);
  homeTick(dt); drawRope(); climbHUD();
  updateHUD(dt); updateWindHUD(dt);
  saveT -= dt; if (saveT <= 0) { saveT = 30; save(); }
  worldFx(dt, false);
  present();
}

// ============================================================ living world: sky dome, water, bugs, birds, leaves
const skyU = { uTop: { value: new THREE.Color(0x3a7cc8) }, uHor: { value: new THREE.Color(0x86c1e6) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(0xfff1d6) }, uSunK: { value: 1 } };
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
  fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uSunC; uniform float uSunK; varying vec3 vD;
  void main(){ float y = max(vD.y, 0.0); vec3 c = mix(uHor, uTop, pow(y, 0.55));
    float s = max(dot(normalize(vD), normalize(uSun)), 0.0);
    c += uSunC * (pow(s, 8.0) * 0.25 + pow(s, 60.0) * 0.5) * uSunK;
    c = mix(c, uSunC, smoothstep(0.9985, 0.9992, s) * uSunK);
    if (vD.y < 0.0) c = uHor;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`,
}));
skyDome.renderOrder = -1; skyDome.frustumCulled = false; scene.add(skyDome);
{ // water: a tiled wave normal map scrolled two ways, glossy highlights
  const T = 128, cv = document.createElement('canvas'); cv.width = cv.height = T;
  const g = cv.getContext('2d'), img = g.createImageData(T, T), hgt = new Float32Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { let v = 0; for (let k = 1; k <= 4; k++) v += Math.sin((x * (k + 1) + y * k * 0.7) * 6.283 / T * 2 + k * 1.7) / k + Math.cos((y * (k + 2) - x * k) * 6.283 / T + k) / (k * 1.5); hgt[y * T + x] = v; }
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const dx = hgt[y * T + (x + 1) % T] - hgt[y * T + (x + T - 1) % T], dy = hgt[((y + 1) % T) * T + x] - hgt[((y + T - 1) % T) * T + x];
    const o = (y * T + x) * 4; img.data[o] = 128 + dx * 40; img.data[o + 1] = 128 + dy * 40; img.data[o + 2] = 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const nm = new THREE.CanvasTexture(cv); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(320, 320); nm.colorSpace = THREE.NoColorSpace;
  water.material = new THREE.MeshPhongMaterial({ color: 0x2a6f9c, specular: 0xbfd8ff, shininess: 90, normalMap: nm, normalScale: new THREE.Vector2(0.5, 0.5), transparent: true, opacity: 0.8 });
  water.receiveShadow = true;
}
// wing mesh shared by butterflies, dragonflies and birds; flapping happens in the vertex shader
function wingGeo(span, chord, body) {
  const g = new THREE.BufferGeometry(), w = span / 2, c = chord / 2;
  const p = [-w, 0, -c, 0, 0, -c * 0.4, 0, 0, c * 0.6, -w, 0, -c, 0, 0, c * 0.6, -w * 0.8, 0, c, w, 0, -c, w * 0.8, 0, c, 0, 0, c * 0.6, w, 0, -c, 0, 0, c * 0.6, 0, 0, -c * 0.4];
  if (body) p.push(-body, 0.01, -c * 1.2, body, 0.01, -c * 1.2, body, 0.01, c * 1.4, -body, 0.01, -c * 1.2, body, 0.01, c * 1.4, -body, 0.01, c * 1.4);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return g;
}
function flapMat(speed, amp, lit) {
  const m = lit ? new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }) : new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = WORLD_U.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = instanceMatrix[3].xyz; float ph = uTime * ${speed.toFixed(1)} + ip.x * 3.1 + ip.z * 1.7;
        float ax = abs(position.x); transformed.y += ax * sin(ph) * ${amp.toFixed(2)}; transformed.x *= 0.55 + 0.45 * abs(cos(ph * 0.5)); }`);
  };
  m.customProgramCacheKey = () => 'flap' + speed + amp + lit;
  return m;
}
const BUGS = { fly: [], birds: [], leaves: [], glow: null };
const flyMesh = new THREE.InstancedMesh(wingGeo(0.34, 0.22, 0.025), flapMat(22, 1.1, false), 48);
flyMesh.frustumCulled = false; flyMesh.count = 0; scene.add(flyMesh);
const birdMesh = new THREE.InstancedMesh(wingGeo(1.3, 0.38, 0.09), flapMat(9, 0.55, true), 40);
birdMesh.frustumCulled = false; birdMesh.count = 0; birdMesh.castShadow = true; scene.add(birdMesh);
const leafMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 60);
leafMesh.frustumCulled = false; leafMesh.count = 0; scene.add(leafMesh);
for (const m of [flyMesh, birdMesh, leafMesh]) { m.setColorAt(0, tmpC.setHex(0xffffff)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
const GLOW_N = 70, glowPos = new Float32Array(GLOW_N * 3), glowGeo = new THREE.BufferGeometry();
glowGeo.setAttribute('position', new THREE.BufferAttribute(glowPos, 3));
const glowMat = new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const glowPts = new THREE.Points(glowGeo, glowMat); glowPts.frustumCulled = false; scene.add(glowPts);
const GNAT_N = 90, gnatPos = new Float32Array(GNAT_N * 3), gnatGeo = new THREE.BufferGeometry();
gnatGeo.setAttribute('position', new THREE.BufferAttribute(gnatPos, 3));
const gnatPts = new THREE.Points(gnatGeo, new THREE.PointsMaterial({ color: 0x222018, size: 0.06, transparent: true, opacity: 0.8 })); gnatPts.frustumCulled = false; scene.add(gnatPts);
const gnatSw = [];
const FLY_C = { butterfly: [0xf0a020, 0xf6f0e0, 0x6aa8e8, 0xe8d040, 0xd0602a, 0xa070d0], dragon: [0x2a9ad8, 0x30c0a0, 0xc03a2a], bee: [0xe8c020] };
let gust = 0.5, gustTo = 0.5, gustT = 0;
let windHudT = 0;
function updateWindHUD(dt) {
  windHudT -= dt; if (windHudT > 0) return; windHudT = 0.2;
  const W = S.wind; if (!W) return;
  // arrow points the way the wind blows, relative to where the camera faces (up = away from you)
  const camH = Math.atan2(-Math.sin(S.camYaw), -Math.cos(S.camYaw)), rel = W.dir - camH;
  $('warrow').style.transform = `rotate(${(-rel * 180 / Math.PI - 90).toFixed(0)}deg)`;
  const spd = Math.round(W.spd), word = spd < 1 ? 'Calm' : spd < 4 ? 'Light' : spd < 8 ? 'Breezy' : 'Strong';
  let winded = false;
  for (const a of animals) { if (a.state === 'dead') continue; const d = Math.hypot(a.x - S.p.x, a.z - S.p.z); if (d < 35 + W.spd * 10 && d > 0.5 && ((a.x - S.p.x) * Math.sin(W.dir) + (a.z - S.p.z) * Math.cos(W.dir)) / d > 0.6) { winded = true; break; } }
  $('wtext').textContent = `${word} ${spd} m/s${winded ? ' · game can smell you' : ''}`;
  $('windui').classList.toggle('scent', winded);
  $('windui').hidden = S.inTruck;
  // scope rangefinder: distance to what's under the reticle and where to hold
  const ru = $('rangeui'), mode = aimState(), O = mode && cur(mode);
  ru.hidden = !mode; if (!mode) return;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir); const o = camera.position;
  let hitT = 0;
  for (let t = 2, pt = 2; t < 400; pt = t, t += Math.max(1, t * 0.04)) { const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t; if (y < groundAt(x, z)) { let a = pt, b2 = t; for (let k = 0; k < 6; k++) { const m = (a + b2) / 2; if (o.y + dir.y * m < groundAt(o.x + dir.x * m, o.z + dir.z * m)) b2 = m; else a = m; } hitT = b2; break; } }
  let seen = null;
  for (const a of animals) { if (a.state === 'dead') continue; const vx = a.x - o.x, vy = a.mesh.position.y + ANIM_S[a.kind] - o.y, vz = a.z - o.z, t = vx * dir.x + vy * dir.y + vz * dir.z; if (t > 0 && Math.hypot(vx - dir.x * t, vy - dir.y * t, vz - dir.z * t) < 1.4 * ANIM_S[a.kind] && (!hitT || t < hitT)) { hitT = t; seen = a; } }
  const out = [];
  if (seen && mode === 'binos') {
    const nm = { deer: ['Mule deer buck', 'Mule deer doe'], elk: ['Bull elk', 'Cow elk'], bighorn: ['Bighorn ram', 'Bighorn ewe'] }[seen.kind] || [seen.kind, seen.kind];
    let txt = nm[seen.buck ? 0 : 1];
    if (seen.buck && O.judge) { const t = scoreTrophy(seen); txt += ` · about ${Math.round(t.score / 5) * 5} pts`; }
    if (seen.state === 'flee') txt += ' · spooked'; else if (seen.state === 'alert') txt += ' · alert';
    out.push(txt);
  }
  if (O.range) {
    if (!hitT) out.push('Range —');
    else if (mode === 'binos') out.push(`${Math.round(hitT)} m`);
    else { const b = ballistic(o, dir, hitT, true), dropCm = Math.round(-b.y * 100), drift = Math.round(Math.hypot(b.x, b.z) * 100);
      out.push(`${Math.round(hitT)} m`, dropCm > 4 ? 'hold ' + dropCm + ' cm high' : dropCm < -4 ? 'hold ' + (-dropCm) + ' cm low' : 'dead on'); if (drift > 4) out.push(drift + ' cm into the wind'); }
  }
  if (steady.hold) out.push('holding breath'); else if (steady.breath < 0.05) out.push('out of breath');
  else if (!out.length) out.push(`${curZoom(mode)}× · ${keyName('sprint')} to steady`);
  ru.textContent = out.join(' · ');
}
let fxScan = 0, nearAspen = false, nearWater = false, nearFlowers = 0, fxBiome = 0, treeNear = 0;
function spawnFly(f, px, pz, far) {
  const a = Math.random() * 6.283, d = far ? rand(18, 30) : rand(3, 26);
  let x = px + Math.cos(a) * d, z = pz + Math.sin(a) * d;
  const kind = nearWater && Math.random() < 0.45 ? 'dragon' : nearFlowers > 4 && Math.random() < 0.3 ? 'bee' : 'butterfly';
  Object.assign(f, { x, z, y: groundAt(x, z) + rand(0.6, 1.8), h: Math.random() * 6.283, kind, t: 0, c: FLY_C[kind][(Math.random() * FLY_C[kind].length) | 0], v: kind === 'dragon' ? 5 : kind === 'bee' ? 2.2 : 1.4, rest: 0 });
  if (kind === 'dragon') { // over the water's edge
    for (let k = 0; k < 8; k++) { const xx = px + rand(-22, 22), zz = pz + rand(-22, 22); if (Math.abs(groundAt(xx, zz) - WATER) < 1.5) { f.x = xx; f.z = zz; f.y = WATER + rand(0.5, 1.4); break; } }
  }
}
function worldFx(dt, title) {
  WORLD_U.uTime.value += dt;
  if (S.wind) WORLD_U.uWindDir.value.set(Math.sin(S.wind.dir), Math.cos(S.wind.dir));
  WORLD_U.uWet.value = S.wet || 0; WORLD_U.uSkyC.value.copy(sky); WORLD_U.uRain.value = wx.snowy ? 0 : wx.k;
  TRACK.tick(dt, S.p.x, S.p.z, (wx.k || 0) * (wx.snowy ? 0 : 1));
  WORLD_U.uWind.value = lerp(WORLD_U.uWind.value, 0.25 + (S.wind ? S.wind.spd : 2) * 0.09 + wx.k * 0.5 + (wx.thunder > 0 ? 0.3 : 0), Math.min(1, dt * 0.5));
  water.material.normalMap.offset.set(WORLD_U.uTime.value * 0.004, WORLD_U.uTime.value * 0.0025);
  water.material.color.setHex(0x2a6f9c).lerp(sky, 0.25).multiplyScalar(0.55 + dayK * 0.45);
  skyDome.position.copy(camera.position);
  skyU.uHor.value.copy(sky);
  skyU.uTop.value.setHex(0x050b1c).lerp(tmpC.setHex(0x2c68b4), dayK).lerp(sky, 0.15 + wx.c * 0.75);
  skyU.uSunC.value.copy(dayK > 0.3 ? sun.color : C_MOON); skyU.uSunK.value = (dayK > 0.3 ? dayK : 0.5 * (1 - dayK)) * (1 - wx.c * 0.9);
  maybeCull(dt);
  if (title) return;
  const px = S.p.x, pz = S.p.z, day = dayK > 0.55, warm = !wx.snowy && wx.k < 0.5;
  // what's around us (sampled once a second)
  fxScan -= dt;
  if (fxScan <= 0) {
    fxScan = 1; nearAspen = false; nearWater = false; nearFlowers = 0;
    fxBiome = cellBiome(Math.floor(px), Math.floor(pz));
    const c = chunks.get(ck(Math.floor(px / CH), Math.floor(pz / CH)));
    if (c) {
      for (const t of c.trees) if (t.t.startsWith('aspen_gold') && Math.abs(t.x - px) < 16 && Math.abs(t.z - pz) < 16) { nearAspen = true; break; }
      let tn = 0; for (const t of c.trees) if (Math.abs(t.x - px) < 20 && Math.abs(t.z - pz) < 20) tn++; treeNear = Math.min(1, tn / 12);
      for (const o of c.clutter) if (o.t.startsWith('fl_') && Math.abs(o.x - px) < 14 && Math.abs(o.z - pz) < 14) nearFlowers++;
    }
    for (let k = 0; k < 12 && !nearWater; k++) { const a = k / 12 * 6.283; if (groundAt(px + Math.cos(a) * 14, pz + Math.sin(a) * 14) < WATER) nearWater = true; }
  }
  const snowGround = surfaceAt(px, pz).snow > 0.1;
  // butterflies, bees and dragonflies by day
  const want = day && warm && !snowGround && !S.onTower ? (fxBiome > 0.27 ? 6 : fxBiome < -0.25 ? 26 : 14) + (nearWater ? 8 : 0) + nearFlowers : 0;
  while (BUGS.fly.length < want) { const f = {}; spawnFly(f, px, pz, BUGS.fly.length > 4); BUGS.fly.push(f); }
  if (BUGS.fly.length > want) BUGS.fly.length = want;
  let n = 0;
  for (const f of BUGS.fly) {
    f.t += dt;
    if (Math.hypot(f.x - px, f.z - pz) > 34) spawnFly(f, px, pz, true);
    const g = Math.max(groundAt(f.x, f.z), WATER);
    if (f.rest > 0) { f.rest -= dt; } else {
      f.h += (Math.sin(f.t * (f.kind === 'dragon' ? 3 : 1.3) + f.x) * 2.2 + (Math.random() - 0.5) * 3) * dt;
      const sp = f.v * (f.kind === 'dragon' && Math.random() < 0.02 ? 6 : 1);
      f.x += Math.sin(f.h) * sp * dt; f.z += Math.cos(f.h) * sp * dt;
      f.y = lerp(f.y, g + (f.kind === 'dragon' ? 0.9 : 0.5 + Math.abs(Math.sin(f.t * 0.7)) * 1.6) + Math.sin(f.t * 5) * 0.12, Math.min(1, dt * 2));
      if (f.kind === 'butterfly' && Math.random() < dt * 0.06) f.rest = rand(1.5, 4);
    }
    if (S.inTruck && Math.hypot(f.x - px, f.z - pz) < 5) f.h = Math.atan2(f.x - px, f.z - pz); // scatter from the rig
    const sc = f.kind === 'butterfly' ? 1 : f.kind === 'bee' ? 0.45 : 1.25;
    dummy.position.set(f.x, f.rest > 0 ? g + 0.35 : f.y, f.z); dummy.rotation.set(f.rest > 0 ? 0 : 0.25, f.h, 0); dummy.scale.set(sc, sc, f.kind === 'dragon' ? sc * 0.6 : sc); dummy.updateMatrix();
    flyMesh.setMatrixAt(n, dummy.matrix); flyMesh.setColorAt(n, tmpC.setHex(f.c)); n++;
  }
  flyMesh.count = n; flyMesh.instanceMatrix.needsUpdate = true; if (flyMesh.instanceColor) flyMesh.instanceColor.needsUpdate = true;
  // fireflies on warm nights below the snowline; gnats hang over water and in the woods at dusk
  const nightK = clamp((0.45 - dayK) / 0.3, 0, 1) * (warm && !snowGround && fxBiome < 0.27 ? 1 : 0);
  glowMat.opacity = lerp(glowMat.opacity, nightK, Math.min(1, dt));
  if (glowMat.opacity > 0.02) {
    for (let k = 0; k < GLOW_N; k++) {
      let x = glowPos[k * 3], z = glowPos[k * 3 + 2];
      if (!x || Math.hypot(x - px, z - pz) > 26) { x = px + rand(-24, 24); z = pz + rand(-24, 24); }
      x += Math.sin(WORLD_U.uTime.value * 0.7 + k) * dt * 0.6; z += Math.cos(WORLD_U.uTime.value * 0.5 + k * 2) * dt * 0.6;
      const blink = Math.sin(WORLD_U.uTime.value * (1 + (k % 5) * 0.3) + k * 7) > 0.2;
      glowPos[k * 3] = x; glowPos[k * 3 + 2] = z; glowPos[k * 3 + 1] = blink ? Math.max(groundAt(x, z), WATER) + 0.6 + Math.sin(WORLD_U.uTime.value * 0.4 + k) * 0.5 : -100;
    }
    glowGeo.attributes.position.needsUpdate = true;
  }
  const gnatK = warm && !snowGround && (nearWater || fxBiome < -0.25) && dayK > 0.2;
  gnatPts.visible = gnatK;
  if (gnatK) {
    if (!gnatSw.length) for (let s = 0; s < 3; s++) gnatSw.push({ x: px + rand(-10, 10), z: pz + rand(-10, 10) });
    gnatSw.forEach(s => { if (Math.hypot(s.x - px, s.z - pz) > 22) { s.x = px + rand(-14, 14); s.z = pz + rand(-14, 14); } });
    const T = WORLD_U.uTime.value;
    for (let k = 0; k < GNAT_N; k++) {
      const s = gnatSw[k % 3], a = T * (2 + (k % 7)) + k;
      gnatPos[k * 3] = s.x + Math.sin(a) * 0.5 + Math.sin(a * 1.7) * 0.2; gnatPos[k * 3 + 2] = s.z + Math.cos(a * 1.3) * 0.5;
      gnatPos[k * 3 + 1] = Math.max(groundAt(s.x, s.z), WATER) + 1.4 + Math.sin(a * 2.3) * 0.35;
    }
    gnatGeo.attributes.position.needsUpdate = true;
  }
  // bird flocks drift across the sky; ravens circle over the desert
  if (BUGS.birds.length === 0 || (Math.random() < dt * 0.03 && BUGS.birds.length < 2)) {
    const a = Math.random() * 6.283, flock = { x: px - Math.cos(a) * 110, z: pz - Math.sin(a) * 110, h: a, y: groundAt(px, pz) + rand(18, 30), n: 3 + (Math.random() * 7 | 0), circle: fxBiome > 0.27 && Math.random() < 0.6, t: 0, c: fxBiome > 0.27 ? 0x1c1c22 : Math.random() < 0.5 ? 0x3a3530 : 0x2a2a30 };
    if (flock.circle) { flock.x = px + rand(-20, 20); flock.z = pz + rand(-20, 20); flock.n = 1 + (Math.random() * 2 | 0); }
    BUGS.birds.push(flock);
  }
  n = 0;
  for (let b = BUGS.birds.length - 1; b >= 0; b--) {
    const F = BUGS.birds[b]; F.t += dt;
    if (F.circle) { F.h += dt * 0.35; F.x += Math.cos(F.h) * 7 * dt; F.z -= Math.sin(F.h) * 7 * dt; if (F.t > 60) { BUGS.birds.splice(b, 1); continue; } }
    else { F.x += Math.cos(F.h) * 11 * dt; F.z += Math.sin(F.h) * 11 * dt; if (Math.hypot(F.x - px, F.z - pz) > 160) { BUGS.birds.splice(b, 1); continue; } }
    for (let k = 0; k < F.n && n < 40; k++) {
      const row = Math.ceil(k / 2), side = k % 2 ? 1 : -1, back = row * 1.8, lat = row * 1.6 * side;
      const yaw = F.circle ? -F.h : Math.PI / 2 - F.h, ca = Math.cos(F.circle ? F.h : F.h), sa = Math.sin(F.h);
      const x = F.circle ? F.x + Math.cos(F.h + k * 2.1) * 6 * k : F.x - ca * back - sa * lat, z = F.circle ? F.z + Math.sin(F.h + k * 2.1) * 6 * k : F.z - sa * back + ca * lat;
      dummy.position.set(x, F.y + Math.sin(F.t * 0.8 + k) * 0.6, z); dummy.rotation.set(0, F.circle ? Math.atan2(Math.cos(F.h), -Math.sin(F.h)) : Math.atan2(Math.cos(F.h), Math.sin(F.h)), F.circle ? 0.25 : 0); dummy.scale.setScalar(F.circle ? 1.5 : 1); dummy.updateMatrix();
      birdMesh.setMatrixAt(n, dummy.matrix); birdMesh.setColorAt(n, tmpC.setHex(F.c)); n++;
    }
  }
  birdMesh.count = n; birdMesh.instanceMatrix.needsUpdate = true; if (birdMesh.instanceColor) birdMesh.instanceColor.needsUpdate = true;
  // golden aspen leaves tumbling down
  const wantL = nearAspen && !S.inTruck ? 40 : 0;
  while (BUGS.leaves.length < wantL) BUGS.leaves.push({ x: px + rand(-14, 14), z: pz + rand(-14, 14), y: groundAt(px, pz) + rand(2, 6), s: Math.random() * 6, c: [0xf2c23a, 0xe8a82a, 0xf6d860][(Math.random() * 3) | 0] });
  if (BUGS.leaves.length > wantL) BUGS.leaves.length = wantL;
  n = 0;
  for (const L of BUGS.leaves) {
    L.s += dt; L.y -= dt * 0.7; L.x += (Math.sin(L.s * 2) * 0.8 + WORLD_U.uWind.value) * dt; L.z += Math.cos(L.s * 1.5) * 0.5 * dt;
    if (L.y < groundAt(L.x, L.z) || Math.hypot(L.x - px, L.z - pz) > 18) { L.x = px + rand(-14, 14); L.z = pz + rand(-14, 14); L.y = groundAt(L.x, L.z) + rand(3, 6); }
    dummy.position.set(L.x, L.y, L.z); dummy.rotation.set(L.s * 3, L.s * 2, L.s); dummy.scale.setScalar(1); dummy.updateMatrix();
    leafMesh.setMatrixAt(n, dummy.matrix); leafMesh.setColorAt(n, tmpC.setHex(L.c)); n++;
  }
  leafMesh.count = n; leafMesh.instanceMatrix.needsUpdate = true; if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
}
// ============================================================ character: modular voxel outdoorsman
let CHARJ = null; // joint positions exported from Blender (extras.char)
const LOOK = Object.assign({ build: [[0, 'Lean'], [1, 'Average'], [2, 'Stocky']], frame: [['m', 'Masculine'], ['f', 'Feminine']] }, WARDROBE);
const SKINS = ['#f5d9c4', '#ecc4a4', '#dfab84', '#c99064', '#a8714a', '#865636', '#633d26', '#4a2c1c'];
const HAIRC = ['#1e1612', '#3e2a1c', '#5e3c22', '#8a5a30', '#b8864a', '#dcc08a', '#e9e2cf', '#8d8d8d', '#a8432a', '#d06a2a'];
const EYEC = ['#3a2616', '#6a4a2a', '#4f7fa8', '#5a8a5a', '#7a8a8a', '#202020'];
const CLOTH = ['#b03028', '#7a2422', '#ff7a1a', '#d4a72c', '#e6dccb', '#b89a6a', '#8a6a44', '#5a3e28', '#3f6a46', '#5a6040', '#2f5a6a', '#3a5a8a', '#24304a', '#6a3a5a', '#4a4f55', '#262626'];
function defaultLook() {
  return { name: 'Ranger', frame: 'm', build: 1, height: 1, skin: 2, eyes: 0, eyeS: 'dot', brows: 'soft', nose: 'button', mouth: 'smile', hair: 'short', hairC: '#3e2a1c', beard: 'stubble',
    hat: 'cowboy', hatC: '#8a6a44', hatC2: '#3a2a1e', glasses: 'none', neck: 'none', neckC: '#b03028', top: 'flannel', topC: '#b03028', topC2: '#262626', legs: 'jeans', legC: '#3a5a8a', legC2: '#5a3e28',
    boots: 'hiking', bootC: '#8a6a44', bootC2: '#262626', gloves: 'none', gloveC: '#8a6a44', pack: 'daypack', packC: '#3f6a46', packC2: '#262626', extra: 'none' };
}
// quick looks: whole outfits for a kind of trip (they keep your body, face and hair)
const PRESETS = [
  ['Hunter', { top: 'huntvest', topC: '#ff7a1a', topC2: '#5a6040', legs: 'camo', legC: '#5a6040', legC2: '#3a3a28', boots: 'hiking', bootC: '#5a3e28', bootC2: '#262626', hat: 'blaze', hatC: '#ff7a1a', hatC2: '#262626', glasses: 'none', neck: 'none', gloves: 'work', gloveC: '#5a6040', pack: 'hunting', packC: '#5a6040', packC2: '#3a3a28', extra: 'binos' }],
  ['Angler', { top: 'rolled', topC: '#2f5a6a', topC2: '#e6dccb', legs: 'waders', legC: '#4a5040', legC2: '#262626', hat: 'boonie', hatC: '#b89a6a', hatC2: '#3a2a1e', glasses: 'sport', neck: 'gaiter', neckC: '#3a5a8a', gloves: 'fingerless', gloveC: '#262626', pack: 'sling', packC: '#8a6a44', packC2: '#262626', extra: 'knife' }],
  ['Rancher', { top: 'buffalo', topC: '#b03028', topC2: '#1c1c1c', legs: 'jeans', legC: '#3a5a8a', legC2: '#5a3e28', boots: 'cowboy', bootC: '#7a4a2a', bootC2: '#3a2a1e', hat: 'cowboy', hatC: '#8a6a44', hatC2: '#3a2a1e', glasses: 'none', neck: 'bandana', neckC: '#b03028', gloves: 'work', gloveC: '#b89a6a', pack: 'none', extra: 'none' }],
  ['Climber', { top: 'tank', topC: '#d4a72c', topC2: '#262626', legs: 'joggers', legC: '#4a4f55', legC2: '#262626', boots: 'runners', bootC: '#2f5a6a', bootC2: '#e6dccb', hat: 'helmet', hatC: '#ff7a1a', hatC2: '#262626', glasses: 'none', neck: 'none', gloves: 'fingerless', gloveC: '#262626', pack: 'hydration', packC: '#2f5a6a', packC2: '#262626', extra: 'none' }],
  ['Snow', { top: 'parka', topC: '#b03028', topC2: '#e6dccb', legs: 'bibs', legC: '#24304a', legC2: '#262626', boots: 'mountain', bootC: '#3a3a3a', bootC2: '#d4a72c', hat: 'pom', hatC: '#3f6a46', hatC2: '#e6dccb', glasses: 'goggles', neck: 'scarf', neckC: '#d4a72c', gloves: 'mitts', gloveC: '#24304a', pack: 'frame', packC: '#3a5a8a', packC2: '#b03028', extra: 'radio' }],
  ['Desert', { top: 'tee', topC: '#e6dccb', topC2: '#262626', legs: 'shorts', legC: '#b89a6a', legC2: '#5a3e28', boots: 'sandals', bootC: '#5a3e28', bootC2: '#262626', hat: 'sunhat', hatC: '#d9c38a', hatC2: '#b03028', glasses: 'shades', neck: 'gaiter', neckC: '#d4a72c', gloves: 'none', pack: 'hydration', packC: '#b03028', packC2: '#262626', extra: 'spray' }],
  ['Camp', { top: 'hoodie', topC: '#4a4f55', topC2: '#e6dccb', legs: 'cargo', legC: '#8a6a44', legC2: '#5a3e28', boots: 'moccasins', bootC: '#b89a6a', bootC2: '#e6dccb', hat: 'beanie', hatC: '#b03028', hatC2: '#b03028', glasses: 'round', neck: 'none', gloves: 'none', pack: 'none', extra: 'camera' }],
];
function randomLook() {
  const r = a => a[(Math.random() * a.length) | 0], o = k => r(LOOK[k])[0];
  const L = defaultLook();
  Object.assign(L, { frame: Math.random() < 0.5 ? 'm' : 'f', build: (Math.random() * 3) | 0, height: +(0.93 + Math.random() * 0.14).toFixed(2), skin: (Math.random() * SKINS.length) | 0, eyes: (Math.random() * EYEC.length) | 0,
    eyeS: o('eyeS'), brows: o('brows'), nose: o('nose'), mouth: o('mouth'), hair: o('hair'), hairC: r(HAIRC), beard: Math.random() < 0.5 ? 'none' : o('beard') });
  Object.assign(L, r(PRESETS)[1]);
  // then shuffle a few pieces so it's not just a preset
  for (const k of ['top', 'legs', 'hat', 'glasses', 'neck', 'pack']) if (Math.random() < 0.4) { L[k] = o(k); const sg = SUGGEST[k] && SUGGEST[k][L[k]]; const ck = { top: 'topC', legs: 'legC', hat: 'hatC', pack: 'packC', neck: 'neckC', glasses: null }[k]; if (ck) { L[ck] = sg ? sg[0] : r(CLOTH); if (sg && ck + '2' in L) L[ck + '2'] = sg[1]; } }
  return L;
}
// The ranger is a sculpted, skinned human (human.js): a 21-bone skeleton with IK legs that plant on the
// terrain, built from anatomical forms and dressed by pushing the surface out where clothes cover it.
let HUMAN = null;
const CR = {};
function buildCharacter(L) {
  if (!HUMAN) {
    HUMAN = new Human((x, z) => groundAt(x, z));
    CR.root = HUMAN.root; CR.hand = HUMAN.hand;
  }
  if (!L.frame) L.frame = 'm';
  HUMAN.setLook(L);
}
function animCharacter(dt, st) { if (HUMAN) HUMAN.update(dt, st); }
function lookSwatch(hex, on, attrs) { return `<button class="sw${on ? ' on' : ''}" style="background:${hex}" ${attrs} aria-label="${hex}" aria-pressed="${on}"></button>`; }
// ============================================================ character creator
let creator = null, crTab = 'body';
const crLight = new THREE.DirectionalLight(0xfff2dc, 0); scene.add(crLight, crLight.target);
const CR_TABS = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['clothes', 'Clothes'], ['gear', 'Gear']];
// each row: [look key, label, main colour key, accent colour key]
const CR_ROWS = {
  body: [['frame', 'Body'], ['build', 'Build'], ['height', 'Height'], ['skin', 'Skin tone']],
  face: [['eyeS', 'Eyes'], ['eyes', 'Eye colour'], ['brows', 'Brows'], ['nose', 'Nose'], ['mouth', 'Mouth']],
  hair: [['hair', 'Hairstyle', 'hairC'], ['beard', 'Facial hair']],
  clothes: [['top', 'Top', 'topC', 'topC2'], ['legs', 'Bottoms', 'legC', 'legC2'], ['boots', 'Footwear', 'bootC', 'bootC2'], ['gloves', 'Gloves', 'gloveC']],
  gear: [['hat', 'Headwear', 'hatC', 'hatC2'], ['glasses', 'Eyewear'], ['neck', 'Neck', 'neckC'], ['pack', 'Pack', 'packC', 'packC2'], ['extra', 'On your belt & chest']],
};
const crAccent = {};
// a new save starts with a choice of starter truck and rifle (step two of the creator)
const STARTER_RIGS = [
  ['ridgeback', 'All-rounder', ['Bed hauls meat and gear', 'Room for every upgrade', 'Full-size tank'], ['Heavy in mud and snow', 'Wide on tight trails']],
  ['trailrunner', 'Comfort', ['Quick and smooth on roads', 'Best fuel economy', 'Fits down every trail'], ['Lower clearance', 'Less cargo room']],
  ['juniper', 'Lightweight', ['Floats over powder', 'Nimble between trees', 'Easy to recover'], ['Small fuel tank', 'Slowest top speed']],
];
const STARTER_GUNS = [
  ['r3006', 'Big game', ['Enough for elk and bear', 'Scoped, good to 300 m'], ['Slow bolt cycle', 'Sharp recoil']],
  ['l3030', 'Timber', ['Fast follow-up shots', '6 rounds, quick reload'], ['Open sights only', 'Best inside 150 m']],
  ['r243', 'Open country', ['Flat-shooting and accurate', 'Light recoil'], ['Too light for elk or bear']],
];
const STARTER_AMMO = { '3006': 24, '3030': 30, '243': 30 };
function openCreator(from) {
  creator = { from, yaw: S.camYaw + 0.45, spin: 0, kit: false, rig: 'ridgeback', gun: 'r3006' }; crYaw.v = creator.yaw;
  if (document.pointerLockElement) document.exitPointerLock();
  $('title').hidden = true; $('panel').hidden = true; $('hud').hidden = true; $('creator').hidden = false;
  document.body.classList.add('creating');
  $('crDone').textContent = from === 'new' ? 'Next: starter kit' : 'Done';
  $('crRand').textContent = 'Randomize';
  $('crName').value = S.look.name;
  renderCreator();
  setTimeout(() => $('crDone').focus({ preventScroll: true }), 50);
}
function closeCreator() {
  if (creator.from === 'new' && !creator.kit) { creator.kit = true; $('crDone').textContent = 'Start expedition'; $('crRand').textContent = 'Back'; renderCreator(); $('crBody').scrollTop = 0; sfx.click(); setTimeout(() => $('crBody').querySelector('.kit.on')?.focus({ preventScroll: true }), 30); return; }
  const from = creator.from, kit = creator;  creator = null;
  if (from === 'new') { // the starter truck and rifle
    const r = kit.rig, g = kit.gun, cal = GUNS[g].cal;
    S.garage = { active: r, owned: { [r]: defaultCfg(r) } }; buildRig();
    S.guns = { own: [g], cur: g, mag: { [g]: GUNS[g].mag }, ammo: { [cal]: STARTER_AMMO[cal] || 24 } };
  }
  $('creator').hidden = true; document.body.classList.remove('creating');
  camera.clearViewOffset(); crLight.intensity = 0;
  save();
  if (from === 'new') { worldMode = 'start'; travelTo(REGIONS.find(r => r.id === 'home')); }
  else if (from === 'pause') { $('hud').hidden = false; }
  else showTitle();
}
function renderKit() {
  $('crTraits').hidden = true;
  const card = (kind, id, name, sub, role, up, down, on) => `<button class="kit${on ? ' on' : ''}" data-kit="${kind}" data-id="${id}" aria-pressed="${on}">
    <span class="kitHd"><b>${name}</b><em>${role}</em></span><span class="kitSub">${sub}</span>
    <span class="kitPros">${up.map(t => `<i class="up">${t}</i>`).join('')}${down.map(t => `<i class="dn">${t}</i>`).join('')}</span></button>`;
  $('crTabs').innerHTML = '<div class="kitTitle">Pick your starter kit</div>';
  $('crBody').innerHTML = `<h4>Truck</h4><div class="kits">${STARTER_RIGS.map(([id, role, up, dn]) => card('rig', id, CHASSIS[id].name, CHASSIS[id].real, role, up, dn, creator.rig === id)).join('')}</div>
    <h4>Rifle</h4><div class="kits">${STARTER_GUNS.map(([id, role, up, dn]) => card('gun', id, GUNS[id].name, `${GUNS[id].type} · ${STARTER_AMMO[GUNS[id].cal]} rounds`, role, up, dn, creator.gun === id)).join('')}</div>
    <p class="kitNote">You can buy the others later at the garage and the gun counter.</p>`;
}
function renderCreator() {
  if (creator && creator.kit) { renderKit(); return; }
  const L = S.look;
  $('crTabs').innerHTML = CR_TABS.map(([id, n]) => `<button class="tab${crTab === id ? ' on' : ''}" data-crtab="${id}">${n}</button>`).join('');
  const chips = (k, opts) => `<div class="strip">${opts.map(([v, n]) => `<button class="chip${L[k] === v ? ' on' : ''}" data-k="${k}" data-v="${v}">${n}</button>`).join('')}</div>`;
  const sw = (k, pal, idx) => `<div class="strip swatches">${pal.map((c, i) => lookSwatch(c, idx ? L[k] === i : L[k] === c, `data-k="${k}" data-v="${idx ? i : c}" data-n="${idx ? 1 : 0}"`)).join('')}</div>`;
  let h = crTab === 'clothes' ? `<div class="crRow"><h4>Quick looks</h4><div class="strip">${PRESETS.map(([n], i) => `<button class="chip preset" data-preset="${i}">${n}</button>`).join('')}</div></div>` : '';
  for (const [k, label, c1, c2] of CR_ROWS[crTab]) {
    h += `<div class="crRow"><h4>${label}</h4>`;

    if (k === 'height') h += `<input type="range" id="crH" min="0.9" max="1.1" step="0.01" value="${L.height}" aria-label="Height" style="width:100%">`;
    else if (k === 'skin') h += sw('skin', SKINS, 1);
    else if (k === 'eyes') h += sw('eyes', EYEC, 1);
    else h += chips(k, LOOK[k]);
    if (c1 && L[k] !== 'none' && L[k] !== 'bald') {
      const acc = c2 && crAccent[k], ck = acc ? c2 : c1;
      h += `<div class="tint">${c2 ? `<div class="seg"><button class="${acc ? '' : 'on'}" data-acc="${k}" data-a="0">Main</button><button class="${acc ? 'on' : ''}" data-acc="${k}" data-a="1">Accent</button></div>` : ''}${sw(ck, k === 'hair' ? HAIRC : CLOTH)}</div>`;
    }
    h += '</div>';
  }
  let tr = '';
  { // what the piece you last picked does, in its own strip above the buttons so it's always in view
    const rows = CR_ROWS[crTab].map(r => r[0]).filter(k => GEAR_SLOTS.includes(k));
    if (rows.length) {
      const k = rows.includes(creator && creator.last) ? creator.last : rows[0], m = S.gear[k] && GEAR_BY_ID[S.gear[k]], own = m && m.look === L[k];
      const t = gearTraits(itemStats(L, S.gear, k)), nm = own ? m.name : ((LOOK[k].find(o => o[0] === L[k]) || [0, L[k]])[1]);
      tr = `<b class="tm">${esc(nm)}</b>${t.up.map(x => `<i class="up">${x}</i>`).join('')}${t.dn.map(x => `<i class="dn">${x}</i>`).join('')}${t.up.length + t.dn.length ? '' : '<i>No real effect: wear it for the look</i>'}`;
    }
  }
  $('crBody').innerHTML = h;
  const ct = $('crTraits'); ct.innerHTML = tr; ct.hidden = !tr;
  for (const st of $('crBody').querySelectorAll('.strip')) { const on = st.querySelector('.on'); if (on) st.scrollLeft = on.offsetLeft - st.clientWidth / 2 + on.offsetWidth / 2; }
  const hr = $('crH'); if (hr) hr.oninput = () => { L.height = +hr.value; buildCharacter(L); };
}
$('crTabs').addEventListener('click', e => { const b = e.target.closest('[data-crtab]'); if (!b) return; crTab = b.dataset.crtab; renderCreator(); sfx.click(); $('crBody').scrollTop = 0; });
$('crBody').addEventListener('click', e => {
  const kb = e.target.closest('[data-kit]');
  if (kb && creator) { creator[kb.dataset.kit] = kb.dataset.id; renderKit(); sfx.click(); $('crBody').querySelector(`[data-kit="${kb.dataset.kit}"][data-id="${kb.dataset.id}"]`)?.focus({ preventScroll: true }); return; }
  const pr = e.target.closest('[data-preset]'), ac = e.target.closest('[data-acc]');
  if (pr) { Object.assign(S.look, PRESETS[+pr.dataset.preset][1]); buildCharacter(S.look); renderCreator(); sfx.click(); creator.spin = 0.6; return; }
  if (ac) { crAccent[ac.dataset.acc] = ac.dataset.a === '1'; renderCreator(); sfx.click(); return; }
  const b = e.target.closest('[data-k]'); if (!b) return;
  const k = b.dataset.k, v = b.dataset.v, L = S.look; if (creator) creator.last = k;
  L[k] = b.dataset.n === '1' || k === 'build' ? +v : v === 'true' ? true : v === 'false' ? false : v;
  const sg = SUGGEST[k] && SUGGEST[k][v], row = Object.values(CR_ROWS).flat().find(r => r[0] === k);
  if (sg && row && row[2]) { L[row[2]] = sg[0]; if (row[3]) L[row[3]] = sg[1]; }
  buildCharacter(L); renderCreator(); sfx.click();
  const again = $('crBody').querySelector(`[data-k="${k}"][data-v="${v}"]`); if (again) again.focus({ preventScroll: true });
});
$('crName').addEventListener('input', e => { S.look.name = e.target.value.trim().slice(0, 18) || 'Ranger'; });
$('crRand').addEventListener('click', e => {
  if (creator && creator.kit) { e.stopImmediatePropagation(); creator.kit = false; $('crDone').textContent = 'Next: starter kit'; $('crRand').textContent = 'Randomize'; renderCreator(); sfx.click(); return; } const n = S.look.name; S.look = randomLook(); S.look.name = n; buildCharacter(S.look); renderCreator(); sfx.click(); creator.spin = 1; });
$('crDone').addEventListener('click', closeCreator);
$('crRot').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b && creator) creator.yaw += +b.dataset.r * Math.PI / 4; });
{ let dragX = null;
  $('crStage').addEventListener('pointerdown', e => { if (e.target.closest('button')) return; dragX = e.clientX; $('crStage').setPointerCapture(e.pointerId); });
  $('crStage').addEventListener('pointermove', e => { if (dragX === null || !creator) return; creator.yaw += (e.clientX - dragX) * 0.012; dragX = e.clientX; });
  $('crStage').addEventListener('pointerup', () => { dragX = null; });
}
const crYaw = { v: 0 }; let crZoom = 0;
function creatorTick(dt) {
  const p = S.p, L = S.look;
  if (creator.spin > 0) { creator.spin -= dt * 1.4; creator.yaw += dt * 9 * Math.max(0, creator.spin); }
  crYaw.v += angDiff(crYaw.v, creator.yaw) * Math.min(1, dt * 10);
  player.visible = true; player.position.set(p.x, p.y, p.z); player.rotation.y = crYaw.v;
  rifleM.visible = rodM.visible = shovelM.visible = false;
  if (rig) rig.root.visible = true;
  animCharacter(dt, { walk: 0, moving: false, tool: 0, creator: true });
  // camera: a three-quarter portrait; on wide screens the subject sits left of the outfitter panel
  const narrow = innerWidth <= 760, h = L.height || 1, a = S.camYaw;
  // the hair and headwear tabs push in to a head-and-shoulders portrait
  const face = crTab === 'hair' || crTab === 'face' ? 1 : 0;
  crZoom += (face - crZoom) * Math.min(1, dt * 5);
  const z = smooth(crZoom), dist = lerp(narrow ? 9.5 : 5.4, narrow ? 3.4 : 1.9, z), cy = lerp(narrow ? 1.55 : 1.45, 1.6, z);
  camera.position.set(p.x + Math.sin(a) * dist, p.y + cy * h + 0.2 * (1 - z) + 0.04 * z, p.z + Math.cos(a) * dist);
  camera.lookAt(p.x, p.y + lerp(narrow ? 1.15 : 1.0, narrow ? 1.5 : 1.6, z) * h, p.z);
  if (camera.fov !== 30) { camera.fov = 30; camera.updateProjectionMatrix(); }
  const W = innerWidth, H = innerHeight, side = W > 760 ? Math.min(476, W * 0.45) / 2 : 0, low = W <= 760 && H > W ? H * 0.22 : 0;
  if (side) camera.setViewOffset(W, H, side, 0, W, H); else if (low) camera.setViewOffset(W, H, 0, low, W, H); else camera.clearViewOffset();
  const focus = new THREE.Vector3(p.x, p.y, p.z);
  updateSky(focus);
  crLight.intensity = 1.2 + (1 - dayK) * 1.6; crLight.position.copy(camera.position).add(new THREE.Vector3(0, 2, 0)); crLight.target.position.set(p.x, p.y + 1, p.z);
  hemi.intensity = Math.max(hemi.intensity, 0.7);
  scene.fog.near = 60; scene.fog.far = baseFog;
  worldFx(dt, true);
  present();
}
function showTitle() {
  playing = false;
  $('hud').hidden = true; $('panel').hidden = true; $('bigmap').hidden = true; $('title').hidden = false;
  if (AC && eng) eng.g.gain.value = 0;
  $('bContinue').hidden = !loadSave();
  $('bContSub').textContent = `Day ${S.day} · ${money(S.cash)}`;
  setTimeout(() => ($('bContinue').hidden ? $('bNew') : $('bContinue')).focus({ preventScroll: true }), 30);
}
// ============================================================ world map: pick a region of Utah to explore
// Deseret Territory: a fictional land modelled on Utah. The map is a shaded relief painted from the terrain itself (north is up, -z).
const UT = { x0: -640, z0: -640, x1: 640, z1: 640 };
const UTAH = [[-600, -600], [-420, -618], [-180, -596], [40, -612], [150, -590], [168, -470], [190, -404], [360, -420], [520, -396], [612, -330], [596, -120], [618, 120], [590, 360], [608, 600], [380, 616], [120, 596], [-140, 618], [-380, 598], [-606, 610], [-590, 330], [-612, 40], [-594, -260]];
let worldMode = null, worldSel = 'basin', worldBase = null;
const REGION_ICON = { home: 'camp', basin: 'camp', wasatch: 'fire', salt: 'coin', redcanyon: 'hide', silver: 'gold' };
function inUtah(x, z) { // point-in-polygon
  let c = false; for (let i = 0, j = UTAH.length - 1; i < UTAH.length; j = i++) { const [xi, zi] = UTAH[i], [xj, zj] = UTAH[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c;
}
function paintWorld() {
  // each region is painted from its own terrain inside its circle; the land between is unexplored country
  const N = 240, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), sx = (UT.x1 - UT.x0) / N, hs = new Float32Array(N * N), rg = new Int8Array(N * N).fill(-1);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const mx = UT.x0 + (x + 0.5) * sx, mz = UT.z0 + (y + 0.5) * sx, k = y * N + x;
    REGIONS.forEach((R, i) => { if (Math.hypot(mx - R.mx, mz - R.mz) < R.dr) rg[k] = i; });
    if (rg[k] >= 0) { const R = REGIONS[rg[k]], f = R.r / R.dr; hs[k] = baseH(R.x + (mx - R.mx) * f, R.z + (mz - R.mz) * f); }
    else hs[k] = 20 + fbm(mx * 0.02, mz * 0.02, 4, 808) * 30;
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, o = k * 4, mx = UT.x0 + (x + 0.5) * sx, mz = UT.z0 + (y + 0.5) * sx, h = hs[k];
    let c, inside = inUtah(mx, mz);
    if (rg[k] >= 0) {
      const R = REGIONS[rg[k]], f = R.r / R.dr, wx_ = R.x + (mx - R.mx) * f, wz = R.z + (mz - R.mz) * f;
      const sl = Math.hypot(h - hs[k - 1 >= 0 ? k - 1 : k], h - hs[k - N >= 0 ? k - N : k]) / (sx * f);
      c = farRGB(wx_, wz, h, sl, R); c = [c >> 16, (c >> 8) & 255, c & 255];
      if (ROAD_OK && roadAt(Math.floor(wx_), Math.floor(wz)) < 5) c = [130, 98, 66];
    } else c = [150, 138, 108];
    const hl = hs[Math.max(0, y - 1) * N + Math.max(0, x - 1)], shade = clamp(1 + (h - hl) * (rg[k] >= 0 ? 0.012 : 0.05), 0.55, 1.4);
    const kk = rg[k] >= 0 ? shade : inside ? shade * 0.55 : shade * 0.35;
    img.data[o] = clamp(c[0] * kk + (inside ? 0 : 16), 0, 255); img.data[o + 1] = clamp(c[1] * kk + (inside ? 0 : 20), 0, 255); img.data[o + 2] = clamp(c[2] * kk + (inside ? 0 : 18), 0, 255); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}
function drawWorld() {
  const cv = $('wcv'), g = cv.getContext('2d'), N = 880; cv.width = cv.height = N;
  if (!worldBase) worldBase = paintWorld();
  g.imageSmoothingEnabled = true; g.drawImage(worldBase, 0, 0, N, N);
  const to = (x, z) => [(x - UT.x0) / (UT.x1 - UT.x0) * N, (z - UT.z0) / (UT.z1 - UT.z0) * N];
  // state line
  g.lineWidth = 5; g.strokeStyle = 'rgba(11,19,16,.9)'; g.lineJoin = 'round'; g.beginPath(); UTAH.forEach(([x, z], i) => { const [a, b] = to(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.stroke();
  g.lineWidth = 2; g.strokeStyle = '#fff4dc'; g.setLineDash([10, 7]); g.stroke(); g.setLineDash([]);
  // every region is its own map: frame each one
  for (const Q of REGIONS) { const [a, b] = to(Q.mx, Q.mz), rr = Q.dr / (UT.x1 - UT.x0) * N; g.lineWidth = 5; g.strokeStyle = 'rgba(11,19,16,.85)'; g.beginPath(); g.arc(a, b, rr, 0, 7); g.stroke(); }
  // selected region ring
  const R = REGIONS.find(r => r.id === worldSel), [rx, rz] = to(R.mx, R.mz), rr = R.dr / (UT.x1 - UT.x0) * N;
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,122,26,.95)'; g.setLineDash([14, 8]); g.beginPath(); g.arc(rx, rz, rr + 4, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  // you are here
  const [px, pz] = to(...toMap(S.p.x, S.p.z));
  if (worldMode !== 'start') { g.fillStyle = '#0b1310'; g.beginPath(); g.arc(px, pz, 11, 0, 7); g.fill(); g.fillStyle = '#ff3a2a'; g.beginPath(); g.arc(px, pz, 7, 0, 7); g.fill(); }
  // compass rose
  g.font = '28px "Lilita One", sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff4dc'; g.strokeStyle = '#0b1310'; g.lineWidth = 6;
  g.strokeText('N', N - 46, 60); g.fillText('N', N - 46, 60);
  g.beginPath(); g.moveTo(N - 46, 68); g.lineTo(N - 56, 96); g.lineTo(N - 46, 90); g.lineTo(N - 36, 96); g.closePath(); g.fillStyle = '#ff7a1a'; g.fill();
  // pins
  $('wPins').innerHTML = REGIONS.map(R => { const [a, b] = to(R.mx, R.mz); const here = regionAt(S.p.x, S.p.z) === R && worldMode !== 'start';
    return `<button class="wpin${R.id === worldSel ? ' on' : ''}${S.regions[R.id] ? ' seen' : ''}" data-reg="${R.id}" style="left:${a / N * 100}%;top:${b / N * 100}%"><i>${iconHTML(REGION_ICON[R.id])}</i><span>${esc(R.name)}${here ? ' · you' : ''}</span></button>`; }).join('');
  paintIcons($('wPins'));
}
function travelInfo(R) {
  const dest = trailhead(R), cur = regionAt(S.p.x, S.p.z), d = cur === R ? 0 : Math.hypot(R.mx - cur.mx, R.mz - cur.mz) + 60;
  return { dest, hours: Math.max(1, Math.round(d / 110)), cost: Math.round(d * 0.12 / 5) * 5 };
}
function trailhead(R) {
  const A = AREAS.find(a => a.region === R.id && a.kind === 'outpost') || AREAS.find(a => a.region === R.id && a.flat >= 8) || AREAS.find(a => a.region === R.id);
  const pad = A.pad || { x: A.x + 9, z: A.z + 9 };
  return { A, x: pad.x, z: pad.z };
}
function renderWorldInfo() {
  const R = REGIONS.find(r => r.id === worldSel), list = AREAS.filter(A => A.region === R.id), found = list.filter(A => S.found[A.id]).length;
  const here = regionAt(S.p.x, S.p.z) === R, t = travelInfo(R), start = worldMode === 'start';
  const tags = { home: ['Cabin', 'Workshop', 'Trophy wall', 'Pond'], basin: ['Garage', 'Fuel', 'Trading', 'Fishing'], wasatch: ['Elk', 'Deep powder', 'Hot spring', 'Lookout'], salt: ['Speed runs', 'Fuel', 'Mud when wet'], redcanyon: ['Garage', 'Bighorn', 'Arches', 'Slickrock'], silver: ['Mine', 'Ghost towns', 'Clay roads'] }[R.id];
  let btn;
  if (start) btn = `<button class="btn hot" id="wGo">Start here</button>`;
  else if (here) btn = `<button class="btn" id="wGo" disabled>You are here</button>`;
  else btn = `<button class="btn hot" id="wGo" ${S.cash < t.cost ? 'disabled' : ''}>Haul the rig here · ${money(t.cost)}</button>`;
  $('wInfo').innerHTML = `<div class="wkind">${esc(R.kind)}</div><h3>${esc(R.name)}</h3><p>${esc(R.blurb)}</p>
    <div class="wtags">${tags.map(x => `<span>${x}</span>`).join('')}</div>
    <dl><dt>Climate</dt><dd>${esc(R.climate)}</dd><dt>Trailhead</dt><dd>${esc(t.dest.A.name)}</dd><dt>Discovered</dt><dd>${found} of ${list.length} places</dd>${start || here ? '' : `<dt>Trip</dt><dd>About ${t.hours} h on the road, ${money(t.cost)} in gas</dd>`}</dl>
    ${R.id === 'basin' && start ? '<p class="wrec">Recommended first stop: the ranger station has the only garage outside red-rock country.</p>' : ''}
    <div class="wbtns">${btn}</div>`;
  $('wGo').onclick = () => travelTo(R);
}
function openWorld(mode) {
  worldMode = mode || 'travel';
  worldSel = mode === 'start' ? 'basin' : regionAt(S.p.x, S.p.z).id;
  if (document.pointerLockElement) { pauseGuard = true; document.exitPointerLock(); setTimeout(() => pauseGuard = false, 100); }
  $('panel').hidden = true; $('bigmap').hidden = true; $('world').hidden = false;
  $('wSub').textContent = mode === 'start' ? 'Where does the expedition begin?' : 'Pick a region. Your rig comes along on the trailer.';
  $('wClose').hidden = mode === 'start';
  drawWorld(); renderWorldInfo();
}
function closeWorld() { $('world').hidden = true; worldMode = null; }
function applyText() { document.body.classList.toggle('bigtext', settings.text === 'large'); placeToasts(); }
// roadside assistance: the tow truck drops your rig outside the nearest outpost
function towTo(A) {
  const f = $('fade'); f.textContent = 'Waiting for the tow truck…'; f.classList.add('on'); pauseGuard = true;
  setTimeout(() => {
    S.inTruck = false; dismountAll(); if (VR.winch) endWinch(false);
    S.time += 1.5; if (S.time >= 24) { S.time -= 24; S.day++; }
    const x = A.x + 6, z = A.z + 6; S.p.x = x - 3; S.p.z = z + 2; streamChunks(S.p.x, S.p.z, true); S.p.y = groundAt(S.p.x, S.p.z);
    buildRig(); Object.assign(S.veh, { x, z, h: 0 }); VR.vf = VR.vl = 0; isoCam.t = null; save();
    setTimeout(() => { f.classList.remove('on'); pauseGuard = false; }, 400);
  }, 1200);
}
function travelTo(R, at) {
  const t = travelInfo(R), start = worldMode === 'start'; if (at) t.dest = at;
  if (!start) { S.cash -= t.cost; S.time += t.hours; while (S.time >= 24) { S.time -= 24; S.day++; } S.hunger = Math.max(5, S.hunger - t.hours * 3); }
  closeWorld();
  const f = $('fade'); f.textContent = start ? '' : `${t.hours} hours on the road…`; f.classList.add('on');
  setTimeout(() => {
    const { x, z } = t.dest;
    S.inTruck = false; S.onTower = false; if (fish.state !== 'idle') endFishing(); dismountAll();
    if (VR.winch) endWinch(false);
    Object.assign(S.veh, { x: x + 4, z: z - 2, h: Math.PI * 0.5 });
    S.p.x = x - 2; S.p.z = z + 3; S.camYaw = Math.PI * 0.75;
    for (const a of animals) scene.remove(a.mesh); animals.length = 0; if (FA) FA.clear();
    streamChunks(S.p.x, S.p.z, true);
    S.p.y = groundAt(S.p.x, S.p.z);
    buildRig(); Object.assign(S.veh, { x: x + 4, z: z - 2, h: Math.PI * 0.5 }); VR.vf = VR.vl = 0;
    if (S.wx) S.wx.t = 0; S.snowExtra = R.id === 'wasatch' ? Math.max(S.snowExtra, 0.25) : 0; S.wet = R.bio > 0.3 ? 0 : S.wet; surfGen++;
    isoCam.t = null; save();
    if (start) startPlaying();
    setTimeout(() => f.classList.remove('on'), 350);
  }, start ? 60 : 900);
}
$('wPins').addEventListener('click', e => { const b = e.target.closest('[data-reg]'); if (!b) return; worldSel = b.dataset.reg; drawWorld(); renderWorldInfo(); sfx.click(); });
$('wClose').addEventListener('click', closeWorld);

// ============================================================ Increment 16: career, survival, predators, dogs, seasons,
// trophy lodge, photo mode and trail cameras, co-op. The systems live in their own modules; this is the glue.
let CAR = null, SV = null, DOGS = null, PH = null, CO = null, PHN = null, GUIDE = null, XT = null;
const dirName = (x, z) => { const deg = (Math.atan2(x - S.p.x, -(z - S.p.z)) * 180 / Math.PI + 360) % 360; return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]; };
let seasonNow = seasonMix(1), SEASON_GOLD = 0.05, SEASON_SNOW = 0, ICE = 0, seasonKey = '';
let yellT = 0, sprayNowT = 0, deterHintT = 0;
const ICE_REGIONS = new Set(['wasatch', 'home', 'basin']);
function iceAt(x, z) { if (ICE < 0.5) return false; const R = regionAt(x, z); return ICE_REGIONS.has(R.id) && (R.id !== 'basin' || ICE > 0.8) && waterAt(x, z) > groundAt(x, z); }
function fireBan() { const c = cal(S.day), R = regionAt(S.p.x, S.p.z); return (c.m === 10 || c.m === 11) && R.bio > 0.3 && !(S.wx && (S.wx.type === 'storm' || S.wx.type === 'rain')); }
// season-weighted spawning for fauna.js: hibernating bears, cold-blooded animals in winter, migrating waterfowl
function seasonW(sp, rid) {
  const m = seasonNow, w = m.winter, c = cal(S.day);
  if (sp.dog) return 0;
  if ((sp.id === 'bear' || sp.id === 'grizzly') && c.doy >= 14 && c.doy <= 27) return 0; // the den: mid-December to March
  if ((sp.cls === 'Reptile' || sp.cls === 'Amphibian' || sp.cls === 'Insect' || sp.cls === 'Arachnid') && w > 0.45) return rid === 'redcanyon' || rid === 'silver' ? 0.15 : 0;
  let k = 1;
  if (sp.cls === 'Reptile' || sp.cls === 'Insect') k *= 0.4 + m.summer * 1.2 + m.spring * 0.5;
  if (sp.id === 'mallard' || sp.id === 'goose') k *= 1 + m.fall * 1.5 + m.winter * 0.6;
  if (sp.id === 'wolf') k *= 1 + w * 1.5; // easier to find on winter range
  if (sp.id === 'cougar') k *= 1 + w * 0.8; // following the deer down
  if ((sp.id === 'moose' || sp.id === 'goat') && w > 0.5 && rid === 'wasatch') k *= 0.5;
  if (sp.id === 'turkey') k *= 1 + m.spring * 1.2;
  if (sp.id === 'bat' || sp.id === 'hummingbird') k *= w > 0.4 ? 0 : 1;
  return k;
}
// herd animals follow the snow: elk come down out of the high country in winter
function seasonHerd(kind, b) {
  const w = seasonNow.winter;
  if (kind === 'elk' && b < -0.25 && w > 0.5 && Math.random() < 0.55) return null;
  if (kind === 'deer' && b > -0.25 && b < 0.27 && w > 0.5 && Math.random() < 0.3) return 'elk';
  return kind;
}
function updateSeason(dt) {
  seasonNow = seasonMix(S.day, S.time);
  const m = seasonNow, c = cal(S.day);
  SEASON_GOLD = m.fall > 0.5 ? -0.7 : m.summer > 0.5 ? 0.6 : m.winter > 0.5 ? 0.3 : 0.4;
  SEASON_SNOW = clamp((m.winter - 0.35) * 0.9, 0, 0.45);
  ICE = clamp((m.winter - 0.45) * 3, 0, 1);
  const key = c.si + '|' + (m.fall > 0.5) + '|' + Math.round(SEASON_SNOW * 10);
  if (key !== seasonKey) { const first = !seasonKey; seasonKey = key; if (!first && playing) { streamChunks(S.p.x, S.p.z, true); surfGen++; } }
  // the grade: warm golden falls, flat cold winters, green springs, bleached summers
  GP.sat *= 1 + m.fall * 0.08 - m.winter * 0.12 + m.spring * 0.05;
  GP.contrast *= 1 + m.summer * 0.04 - m.winter * 0.03;
  if (ICE > 0 && ICE_REGIONS.has(regionAt(S.p.x, S.p.z).id)) { water.material.color.lerp(tmpC.setHex(0xdde8f0), ICE * 0.85); water.material.opacity = lerp(0.8, 0.97, ICE); water.material.shininess = lerp(90, 25, ICE); }
  else { water.material.opacity = 0.8; water.material.shininess = 90; }
  // the rut: bulls bugle on their own through September and early October, mostly at dawn and dusk
  if (CAR && CAR.rut() && (S.time < 9 || S.time > 17)) { rutT -= dt; if (rutT <= 0) { rutT = rand(14, 40); const bull = animals.find(a => a.kind === 'elk' && a.buck && a.state !== 'dead' && Math.hypot(a.x - S.p.x, a.z - S.p.z) < 260); if (bull) atPos(bull.x, bull.z, () => call([[0, 600], [0.3, 1400], [0.8, 1450], [1, 500]], 1.8, 0.06, 'sawtooth', 15), 0.4); } }
}
let rutT = 10;
// is a point lit by your flashlight? (within the beam's cone)
function torchHits(x, z) {
  if (!S.torch || S.inTruck) return false; const dx = x - S.p.x, dz = z - S.p.z, d = Math.hypot(dx, dz); if (d > 50) return false; if (d < 3) return true;
  const dir = (fpView || aimState()) ? Math.atan2(-Math.sin(S.camYaw), -Math.cos(S.camYaw)) : S.p.face;
  return Math.abs(angDiff(dir, Math.atan2(dx, dz))) < 0.42;
}
function inLodge() { return !!(LODGE.g && Math.abs(S.p.x - LODGE.x) < LODGE.w / 2 && Math.abs(S.p.z - LODGE.z) < LODGE.d / 2); }
const nearKennel = () => !!(KENNEL.x !== undefined && regionAt(S.p.x, S.p.z).id === 'home' && Math.hypot(S.p.x - KENNEL.x, S.p.z - KENNEL.z) < 5);
const atStation = () => !!nearOutpost() || (regionAt(S.p.x, S.p.z).id === 'home' && HOME.A && Math.hypot(S.p.x - HOME.at.x, S.p.z - HOME.at.z) < 14);
// ---- items for sale at the counters
const OUTFIT = [
  { id: 'aid', name: 'First-aid kit', price: 40, fn: () => S.inv.firstaid = (S.inv.firstaid || 0) + 1, n: () => S.inv.firstaid || 0 },
  { id: 'filter', name: 'Water filter', price: 60, fn: () => { S.inv.filter = 1; toast('Water filter: refill from any creek or lake without getting sick.'); }, max: () => S.inv.filter, full: 'You already carry a filter.' },
  { id: 'canteen', name: '4 L canteen', price: 35, fn: () => { S.inv.bigCanteen = 1; S.inv.water = 4; }, max: () => S.inv.bigCanteen, full: 'You already have the big canteen.' },
  { id: 'spray', name: 'Bear spray', price: 50, fn: () => { S.inv.spray = (S.inv.spray || 0) + 1; toast(`Bear spray. ${keyName('yell')} sprays it at anything within 9 m, or yells at what's further away.`); }, n: () => S.inv.spray || 0 },
  { id: 'tcam', name: 'Trail camera', price: 90, fn: () => { S.inv.tcam = (S.inv.tcam || 0) + 1; toast('Trail camera: strap it up from the Album tab where game moves through.'); }, n: () => S.inv.tcam || 0, max: () => (S.inv.tcam || 0) + (S.tcams || []).length >= 4, full: 'Four trail cameras is plenty.' },
  { id: 'pbank', name: 'Phone power bank', price: 45, fn: () => S.inv.powerbank = (S.inv.powerbank || 0) + 1, n: () => S.inv.powerbank || 0 },
  { id: 'blind', name: 'Ground blind', price: 140, fn: () => { S.inv.blind = 1; toast('Ground blind: set it up from the phone\'s Logbook, Kit tab.'); }, max: () => S.inv.blind || (S.xt && S.xt.blind), full: 'You already own a blind.' },
  { id: 'scent', name: 'Scent killer ×3', price: 30, fn: () => { S.inv.scent = (S.inv.scent || 0) + 3; toast('Scent killer: spray down from the Logbook\'s Kit tab.'); }, n: () => S.inv.scent || 0 },
  { id: 'kibble', name: 'Dog kibble ×5', price: 15, fn: () => S.inv.kibble = (S.inv.kibble || 0) + 5, n: () => S.inv.kibble || 0 },
];
// ---- legality of a herd kill (elk, deer, bighorn)
let lastKillName = '';
function herdKilled(a) {
  if (a.legal !== undefined || a.mirror) return;
  if (a.job) { a.legal = true; return; }
  const v = CAR.onKill(a.kind, a.buck ? 'm' : 'f', regionAt(a.x, a.z).id);
  lastKillName = { elk: a.buck ? 'bull elk' : 'cow elk', deer: a.buck ? 'mule deer buck' : 'mule deer doe', bighorn: a.buck ? 'bighorn ram' : 'bighorn ewe' }[a.kind];
  a.legal = v.legal;
  if (FA) FA.addCarcass({ x: a.x, z: a.z, big: true });
  if (!v.legal) { showCard('Unlawful take', `${money(v.fine)} fine`, null); toast(v.msg); sfx.jingle([330, 262]); a.confiscated = true; setTimeout(() => { if (animals.includes(a)) { scene.remove(a.mesh); animals.splice(animals.indexOf(a), 1); } }, 2500); }
}
let lastFishAt = -1e9;
function landFish(sp, kg) {
  const ok = CAR.onFish(sp.id, kg, regionAt(S.p.x, S.p.z).id);
  const L = S.log.fish[sp.id] || (S.log.fish[sp.id] = { n: 0, best: 0 });
  L.n++; const rec = kg > L.best; L.best = Math.max(L.best, kg);
  if (ok) S.inv.fish.push({ sp: sp.id, kg });
  if (ok && TOWN) TOWN.onFish(kg);
  showCard(sp.name, `${kg.toFixed(2)} kg${rec ? ' · new personal best!' : ''}${ok ? '' : ' · confiscated'}`, 'fish');
  sfx.jingle([523, 659, 784, 1046]); lastFishAt = performance.now();
  if (XT && ok) { XT.onCatch(sp.id, kg); setTimeout(() => toast(`Keep it, or ${keyName('interact')} to release it.`), 1600); }
  CAR.xp('angling', 12 + kg * 8);
  if (rec && (!S.fishMounts || !S.fishMounts[sp.id] || S.fishMounts[sp.id] < kg)) { (S.fishMounts || (S.fishMounts = {}))[sp.id] = kg; LODGE.dirty = true; }
  if (CO) CO.send('fish', { t: sp.name, kg });
}
let kmAcc = 0;
function offroadXP(dist) { kmAcc += dist; if (kmAcc > 500) { kmAcc = 0; CAR.xp('mech', roadAt(Math.floor(S.veh.x), Math.floor(S.veh.z)) > 3 ? 10 : 3); } }
// ---- deterring predators: yell, or spray if one is close and you have a can
function deterHint() { if (performance.now() < deterHintT) return; deterHintT = performance.now() + 20000; setTimeout(() => toast(`${(S.inv.spray || 0) > 0 ? 'Spray it' : 'Yell'}: ${keyName('yell')}!`), 600); }
function deter() {
  if (S.inTruck) return;
  const threat = FA && FA.nearest(S.p.x, S.p.z, 10, a => !!(a.sp.danger || a.sp.b === 'pack' || a.feed));
  if (threat && (S.inv.spray || 0) > 0) { S.inv.spray--; sprayNowT = 0.5; sfx.spray && sfx.spray(); sprayCloud(); toast(`Psssht! A cloud of bear spray. ${S.inv.spray} can${S.inv.spray === 1 ? '' : 's'} left.`); return; }
  yellT = 0.6; shake = Math.max(shake, 0.05);
  if (AC) { call([[0, 220], [0.2, 330], [0.7, 300], [1, 200]], 0.7, 0.12, 'sawtooth', 6); noiseHit(0.5, 700, 0.12, 'bandpass', 1.2); }
  if (HUMAN) { HUMAN.impulse('uarmR', -3, 0, 2); HUMAN.impulse('uarmL', -3, 0, -2); }
  toast(threat ? `HEY BEAR! You stand tall, wave your arms and shout.` : 'You shout. It echoes back off the hills.');
  if (S.dog && DOGS && DOGS.a) DOGS.bark();
}
function sprayCloud() { const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face); for (let k = 0; k < 26; k++) emit(S.p.x + fx * (0.8 + k * 0.25), S.p.y + 1.3, S.p.z + fz * (0.8 + k * 0.25), fx * rand(2, 6) + rand(-1, 1), rand(-0.3, 0.8), fz * rand(2, 6) + rand(-1, 1), 0xe8a040); }
function faunaHazed(a, how) {
  if (a.problem) CAR.jobEvent('haze', { problem: a.problem });
  if (how !== 'dog') CAR.xp('field', 15);
}
// ---- after a night's sleep
function afterSleep(night) {
  if (night) { CAR.jobEvent('slept'); const out = !nearOutpost() && regionAt(S.p.x, S.p.z).id !== 'home'; if (out) CAR.xp('survival', 30); }
  if (S.body) { S.body.hp = Math.min(100, S.body.hp + (night ? 45 : 15)); S.body.water = Math.max(10, S.body.water - (night ? 18 : 6)); for (const i of S.body.inj) i.t -= night ? 0.5 : 0.15; S.body.inj = S.body.inj.filter(i => i.t > 0); }
  if (S.dog) { S.dog.days++; S.dog.food = Math.max(0, S.dog.food - 20); }
  for (const c of S.tcams || []) PH.simulate(c);
}
// ============================================================ jobs in the world: wounded animals, problem bears, lost hikers, litter
const JOBX = {};
function jobSpot(rid, minD = 0, high = false) {
  const R = REGIONS.find(r => r.id === rid); let best = null, bh = -1e9;
  for (let k = 0; k < 60; k++) {
    const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * R.r * 0.62, x = R.x + Math.sin(a) * d, z = R.z + Math.cos(a) * d, g = groundAt(x, z);
    if (g <= WATER + 0.5 || areaNear(x, z) || blockedByScenery(x, z, 1)) continue;
    if (regionAt(S.p.x, S.p.z).id === rid && Math.hypot(x - S.p.x, z - S.p.z) < minD) continue;
    if (!high) return { x, z };
    if (g > bh) { bh = g; best = { x, z }; }
  }
  return best || { x: R.x + 20, z: R.z + 20 };
}
function spawnJob(j) {
  const X = JOBX[j.id] = { meshes: [] };
  if (j.type === 'wounded') {
    const kind = j.kind, geo = kind === 'elk' ? M.elk : kind === 'bighorn' ? M.bighorn : M.deer, mesh = new THREE.Mesh(geo, herdMat(geo));
    mesh.castShadow = true; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(ANIM_S[kind]);
    const ang = Math.random() * 6.283, x = j.x + Math.sin(ang) * rand(60, 110), z = j.z + Math.cos(ang) * rand(60, 110);
    const an = { kind, buck: true, mesh, x, z, y: groundAt(x, z), h: ang, state: 'bed', t: 999, spd: 0, bob: 0, herd: Math.random(), job: j.id, q: 0.5 + Math.random() * 0.4, wound: { type: 'liver', t: rand(260, 420), bleed: 1, dist: 0, told: true } };
    mesh.position.set(x, an.y, z); scene.add(mesh); animals.push(an); X.animal = an;
    for (let k = 0; k <= 24; k++) { const t = k / 24, bx = lerp(j.x, x, t) + Math.sin(t * 9) * 3, bz = lerp(j.z, z, t) + Math.cos(t * 7) * 3; addSign(bx + rand(-0.5, 0.5), bz + rand(-0.5, 0.5), 'blood', 1.2); }
  } else if (j.type === 'bear') {
    const a = FA.spawnAt('bear', j.x, j.z, { problem: j.id }); X.fauna = a;
    const trash = new THREE.Group(); for (let k = 0; k < 6; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(rand(0.2, 0.5), 0.15, rand(0.2, 0.4)), new THREE.MeshLambertMaterial({ color: [0x2a2a2a, 0x3a6a8a, 0xc8c0b0][k % 3] })); b.position.set(j.x + rand(-6, 6), 0, j.z + rand(-6, 6)); b.position.y = groundAt(b.position.x, b.position.z) + 0.07; b.rotation.y = rand(0, 6); trash.add(b); }
    scene.add(trash); X.meshes.push(trash);
  } else if (j.type === 'rescue') {
    const h = new Human((x, z) => groundAt(x, z)), g = new THREE.Group(); g.add(h.root);
    const L = Object.assign({}, S.look, { name: 'Hiker', top: ['shell', 'hoodie', 'puffer', 'tee'][Math.random() * 4 | 0], topC: ['#c03030', '#3a6ab0', '#e0a020', '#2a8a5a'][Math.random() * 4 | 0], hat: 'cap', hatC: '#d0d0c0', pack: 'daypack', packC: '#3a3a3a', legs: 'hiking', extra: 'none' });
    h.setLook(L); g.position.set(j.x, groundAt(j.x, j.z), j.z); g.rotation.y = Math.random() * 6; scene.add(g);
    const flare = new THREE.PointLight(0xff3020, 0, 30, 1.6); flare.position.set(0.5, 0.4, 0.3); g.add(flare);
    X.hiker = h; X.hg = g; X.flare = flare; X.meshes.push(g);
  } else if (j.type === 'litter') {
    X.litter = [];
    for (let k = 0; k < j.need; k++) { const x = j.x + rand(-9, 9), z = j.z + rand(-9, 9), m = new THREE.Mesh(k % 2 ? new THREE.CylinderGeometry(0.05, 0.05, 0.14, 8) : new THREE.BoxGeometry(0.3, 0.06, 0.24), new THREE.MeshLambertMaterial({ color: [0xb83020, 0xd8d8d0, 0x3a7ac0, 0x2a2a2a, 0xe0b020][k % 5] })); m.position.set(x, groundAt(x, z) + 0.05, z); m.rotation.set(k % 2 ? Math.PI / 2 : 0, rand(0, 6), 0); scene.add(m); X.meshes.push(m); X.litter.push(m); }
  }
}
function despawnJob(j) {
  const X = JOBX[j.id]; if (!X) return;
  for (const m of X.meshes) scene.remove(m);
  if (X.fauna && FA && FA.list.includes(X.fauna) && X.fauna.state !== 'dead') { X.fauna.problem = null; }
  if (X.animal && animals.includes(X.animal) && X.animal.state !== 'dead') { scene.remove(X.animal.mesh); animals.splice(animals.indexOf(X.animal), 1); }
  delete JOBX[j.id]; delete CAR.spawned[j.id];
}
function jobsTick(dt) {
  for (const j of CAR.C.jobs) {
    const X = JOBX[j.id]; if (!X) continue;
    if (X.hiker) {
      const night = dayK < 0.35; X.flare.intensity = !j.found && night ? 18 + Math.sin(performance.now() / 70) * 6 : 0;
      if (X.hg.visible) X.hiker.update(dt, { moving: false, tool: -1, sit: true });
      if (!j.found && night && Math.random() < dt * 0.4 && Math.hypot(j.x - S.p.x, j.z - S.p.z) < 200) atPos(j.x, j.z, () => tone(2600, 0.25, 'square', 0.03, 0, 0), 0.4); // a whistle in the dark
      if (j.found) X.hg.visible = false;
    }
    if (X.fauna && j.type === 'bear' && X.fauna.state !== 'dead') { j.x = X.fauna.x; j.z = X.fauna.z; }
  }
}
function lostTargets() {
  const out = [];
  for (const a of animals) if (a.wound && !a.wound.found && (a.state !== 'dead' || true) && !a.mirror) { a.label = a.state === 'dead' ? `downed ${a.kind === 'deer' ? 'buck' : a.kind}` : `wounded ${a.kind === 'deer' ? 'deer' : a.kind}`; out.push(a); }
  for (const j of CAR.C.jobs) if (j.type === 'rescue' && !j.found && JOBX[j.id]) { j.label = 'lost hiker'; out.push(j); }
  return out;
}
// ============================================================ interactions added this round
function newInteractions(out, d) {
  const p = S.p;
  if (XT) XT.interactions(out, d);
  if (TOWN) { TOWN.interactions(out, d); HAZ.interactions(out, d); RIV.interactions(out, d); HOR.interactions(out, d); LAND.interactions(out, d);
    const of = TOWN.lots && TOWN.lots.office; if (of && d(of.door.x, of.door.z) < 3.2) out.push({ d: 0.5, label: 'Go into the land office', fn: () => TOWN.isOpen('office') ? LAND.office() : DLG.open({ title: 'Land office', icon: '🔒', html: `<p>Closed. ${TOWN.hoursText('office')}</p>`, actions: [{ label: 'OK' }] }) }); }
  // the hiker
  for (const j of CAR.C.jobs) {
    const X = JOBX[j.id]; if (!X) continue;
    if (j.type === 'rescue' && !j.found && d(j.x, j.z) < 2.6) out.push({ d: 0.3, label: 'Help the hiker', fn: () => {
      j.found = true; X.hg.visible = false; CAR.xp('survival', 25);
      if ((S.inv.firstaid || 0) > 0) { S.inv.firstaid--; toast('You splint the hiker’s ankle and get some food and water into them. They can ride with you: drive them to a station.'); }
      else toast('No first-aid kit, but you get them up and moving. They can ride with you: get them to a station.');
      showCard('Hiker found', 'Get them to the nearest station', 'star'); sfx.jingle([523, 659, 784]);
    } });
    if (j.type === 'litter' && X.litter) for (const m of X.litter) if (m.visible && d(m.position.x, m.position.z) < 2) { out.push({ d: 0.4, label: 'Pick up the litter', fn: () => { m.visible = false; CAR.jobEvent('litter', { job: j.id }); sfx.click(); } }); break; }
  }
  // water
  if (!swimming && fish.state === 'idle') {
    const ahead = [p.x + Math.sin(p.face) * 1.4, p.z + Math.cos(p.face) * 1.4], wd = waterAt(ahead[0], ahead[1]) - groundAt(ahead[0], ahead[1]);
    if (wd > 0.05 && !iceAt(ahead[0], ahead[1])) {
      const salty = regionAt(p.x, p.z).id === 'salt';
      out.push({ d: 3, label: salty ? 'Taste the water' : 'Drink from the water', fn: () => SV.drinkWild(salty) });
      if (!salty && (S.inv.water || 0) < (S.inv.bigCanteen ? 4 : 2) - 0.2) out.push({ d: 3.1, label: 'Fill your canteen', fn: () => SV.fillCanteen(salty) });
    }
  }
  // trail cameras
  for (const c of S.tcams || []) if (d(c.x, c.z) < 2.5) { out.push({ d: 0.5, label: 'Check the trail camera', fn: () => PH.check(c) }, { d: 0.9, label: 'Take down the trail camera', fn: () => { S.tcams.splice(S.tcams.indexOf(c), 1); S.inv.tcam = (S.inv.tcam || 0) + 1; placeCamMesh(); toast('Trail camera back in your pack.'); } }); break; }
  // home: lodge, kennel
  if (regionAt(p.x, p.z).id === 'home' && HOME.A) {
    if (!S.lodge && d(LODGE.x, LODGE.z) < 7) out.push({ d: 1, label: `Build the trophy lodge here (${money(LODGE_PRICE)})`, fn: buyLodge });
    if (LODGE.g && inLodge()) out.push({ d: 2, label: 'Read the record book', fn: () => openPanel('records') });
    if (d(KENNEL.x, KENNEL.z) < 4) out.push({ d: 0.8, label: S.dog ? `Visit the kennel` : 'Visit the kennel: adopt a dog', fn: () => openPanel('dog') });
  }
  // a friend's rig
  if (CO && CO.active) for (const q of CO.peers.values()) if (q.s && q.s.inTruck && d(q.s.vx, q.s.vz) < 4) out.push({ d: 0.7, label: `Ride with ${q.name}`, fn: () => CO.startRide(q) });
  // the dog
  if (DOGS && DOGS.a && d(DOGS.a.x, DOGS.a.z) < 1.8) out.push({ d: 5, label: `Pet ${S.dog.name}`, fn: () => DOGS.pet() });
}
// ============================================================ the trophy lodge: full-body mounts, fish plaques, the record board
const LODGE = { g: null, x: 0, z: 0, w: 13, d: 9, dirty: true, n: -1, roof: null };
const LODGE_PRICE = 1800;
const KENNEL = {};
function buyLodge() {
  if (S.cash < LODGE_PRICE) { toast(`The lodge costs ${money(LODGE_PRICE)} in timber and labour.`); return; }
  S.cash -= LODGE_PRICE; S.lodge = { day: S.day }; sfx.cash(); fadeFlash();
  showCard('Trophy lodge built', 'Every record animal gets a full-body mount', 'star'); sfx.jingle([392, 523, 659, 784, 1046]);
  LODGE.dirty = true; buildLodge(); save();
}
function homeExtras() {
  if (!HOME.A) return;
  LODGE.x = HOME.A.x - 19; LODGE.z = HOME.A.z - 6; KENNEL.x = HOME.A.x - 9; KENNEL.z = HOME.A.z + 12;
  if (!KENNEL.g) {
    const g = new THREE.Group(), wood = new THREE.MeshLambertMaterial({ color: 0x8a5a34 }), roofM = new THREE.MeshLambertMaterial({ color: 0x3a4a3a });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.6), wood); box.position.y = 0.5; box.castShadow = true;
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 1.15, 0.7, 4, 1), roofM); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 1.15); roof.position.y = 1.35;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.65, 0.05), new THREE.MeshLambertMaterial({ color: 0x1a120c })); door.position.set(0, 0.36, 0.81);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.1, 10), new THREE.MeshLambertMaterial({ color: 0xb03020 })); bowl.position.set(0.9, 0.05, 1.1);
    const sign = makeLabel('KENNEL', '#f3e6c4', '#3a2a1e'); sign.position.set(0, 1.9, 0); sign.scale.set(1.6, 0.4, 1);
    g.add(box, roof, door, bowl, sign); g.position.set(KENNEL.x, groundAt(KENNEL.x, KENNEL.z), KENNEL.z); scene.add(g); KENNEL.g = g;
    colliders.push({ x: KENNEL.x, z: KENNEL.z, r: 0.9 });
  }
  placeCamMesh();
  if (S.lodge) buildLodge();
  else if (!LODGE.stake) { const st = makeLabel(`Trophy lodge site · ${money(LODGE_PRICE)}`, '#ffd34d', '#1a120c'); st.position.set(LODGE.x, groundAt(LODGE.x, LODGE.z) + 1.6, LODGE.z); st.scale.set(4, 0.5, 1); scene.add(st); LODGE.stake = st; }
}
function makeLabel(text, fg = '#fff4dc', bg = 'rgba(12,22,17,.8)') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 64; const g = c.getContext('2d');
  g.fillStyle = bg; g.beginPath(); g.roundRect ? g.roundRect(2, 2, 508, 60, 18) : g.rect(2, 2, 508, 60); g.fill();
  g.font = '700 34px system-ui, sans-serif'; g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false }));
}
const FISH_COL = { cutthroat: ['#7a8a4a', '#d04a30'], trout: ['#8aa0a0', '#d07080'], brook: ['#3a5a3a', '#e07030'], grayling: ['#6a7080', '#5a7ac0'], tiger: ['#a09050', '#3a3a20'], golden: ['#c0a030', '#d05030'], pike: ['#5a7040', '#c0c060'], bass: ['#5a6a3a', '#2a3a20'], catfish: ['#5a5048', '#8a8070'], carp: ['#a08040', '#c09050'], walleye: ['#8a8040', '#e0d8c0'], perch: ['#a0a040', '#3a4020'] };
function fishPlaque(id, kg) {
  const g = new THREE.Group(), [c1, c2] = FISH_COL[id] || ['#7a8a8a', '#c0c0c0'], L = clamp(0.45 + kg * 0.08, 0.45, 1.3);
  const board = new THREE.Mesh(new THREE.BoxGeometry(L + 0.35, 0.45 + L * 0.1, 0.05), new THREE.MeshLambertMaterial({ color: 0x5a3820 })); g.add(board);
  const m1 = new THREE.MeshLambertMaterial({ color: c1 }), m2 = new THREE.MeshLambertMaterial({ color: c2 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), m1); body.scale.set(L * 0.85, L * 0.22, 0.08); body.position.z = 0.06; g.add(body);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), m2); belly.scale.set(L * 0.6, L * 0.08, 0.06); belly.position.set(0, -L * 0.05, 0.1); g.add(belly);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(L * 0.14, L * 0.22, 3), m1); tail.rotation.z = Math.PI / 2; tail.position.set(-L * 0.52, 0, 0.06); g.add(tail);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshBasicMaterial({ color: 0x0a0a0a })); eye.position.set(L * 0.34, L * 0.03, 0.11); g.add(eye);
  const lab = makeLabel(`${(FISH.find(f => f.id === id) || { name: id }).name} · ${kg.toFixed(2)} kg`, '#f3e6c4', '#2a1a0e'); lab.scale.set(L + 0.3, 0.09, 1); lab.position.set(0, -0.2 - L * 0.04, 0.05); g.add(lab);
  return g;
}
function buildLodge() {
  if (!S.lodge || !HOME.A) return;
  const key = JSON.stringify([S.trophies.length, S.fishMounts]);
  if (LODGE.g && LODGE.key === key) return;
  if (LODGE.g) { scene.remove(LODGE.g); for (const m of LODGE.mounts || []) scene.remove(m); }
  if (LODGE.stake) { scene.remove(LODGE.stake); LODGE.stake = null; }
  LODGE.key = key; LODGE.mounts = [];
  const x = LODGE.x, z = LODGE.z, w = LODGE.w, dd = LODGE.d, y = groundAt(x, z), g = new THREE.Group(); g.position.set(x, y - 0.05, z);
  const log = new THREE.MeshLambertMaterial({ color: 0x7a4e2c }), dark = new THREE.MeshLambertMaterial({ color: 0x4a2e1a }), floorM = new THREE.MeshLambertMaterial({ color: 0x9a6a40 }), stone = new THREE.MeshLambertMaterial({ color: 0x8a8278 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.3, dd), floorM); floor.position.y = 0.15; floor.receiveShadow = true; g.add(floor);
  const wallH = 3.6, add = (sx, sy, sz, px, py, pz, m = log) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); b.position.set(px, py, pz); b.castShadow = b.receiveShadow = true; g.add(b); return b; };
  add(w, wallH, 0.35, 0, wallH / 2 + 0.3, -dd / 2); add(0.35, wallH, dd, -w / 2, wallH / 2 + 0.3, 0); add(0.35, wallH, dd, w / 2, wallH / 2 + 0.3, 0);
  add((w - 2.4) / 2, wallH, 0.35, -(w + 2.4) / 4, wallH / 2 + 0.3, dd / 2); add((w - 2.4) / 2, wallH, 0.35, (w + 2.4) / 4, wallH / 2 + 0.3, dd / 2); add(2.4, 0.9, 0.35, 0, wallH - 0.15, dd / 2);
  for (let k = 0; k < 6; k++) add(w + 0.2, 0.08, 0.42, 0, 0.6 + k * 0.6, -dd / 2, dark); // log courses
  // chimney and fireplace on the back wall
  add(2, 2.2, 0.8, w / 2 - 2, 1.4, -dd / 2 + 0.5, stone); add(1.1, 5.6, 0.9, w / 2 - 2, 3, -dd / 2 - 0.1, stone);
  const fl = new THREE.PointLight(0xff9a40, 9, 10, 1.5); fl.position.set(w / 2 - 2, 1.2, -dd / 2 + 1.4); g.add(fl);
  const lamp = new THREE.PointLight(0xffd8a0, 7, 14, 1.4); lamp.position.set(0, 3.2, 0); g.add(lamp);
  // roof: hidden when you're inside so the overhead camera can see
  const roof = new THREE.Group();
  for (const s of [1, -1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(w + 1.2, 0.22, dd / 2 / Math.cos(0.5) + 0.5), new THREE.MeshLambertMaterial({ color: 0x3a3a34 })); r.position.set(0, wallH + 0.3 + Math.tan(0.5) * dd / 4, s * dd / 4); r.rotation.x = s * 0.5; r.castShadow = true; roof.add(r); }
  g.add(roof); LODGE.roof = roof;
  const sign = makeLabel(`${(S.look.name || 'The')}'s Trophy Lodge`, '#ffd34d', '#2a1a0e'); sign.position.set(0, wallH + 0.9, dd / 2 + 0.3); sign.scale.set(4.5, 0.55, 1); g.add(sign);
  scene.add(g); LODGE.g = g;
  // colliders: walls with the door gap
  for (let t = -w / 2; t <= w / 2 + 0.01; t += 0.6) { colliders.push({ x: x + t, z: z - dd / 2, r: 0.35 }); if (Math.abs(t) > 1.3) colliders.push({ x: x + t, z: z + dd / 2, r: 0.35 }); }
  for (let t = -dd / 2; t <= dd / 2 + 0.01; t += 0.6) { colliders.push({ x: x - w / 2, z: z + t, r: 0.35 }); colliders.push({ x: x + w / 2, z: z + t, r: 0.35 }); }
  // full-body mounts: the best of each species, on log pedestals in two rows
  const best = {}; for (const t of S.trophies) if (!best[t.kind] || t.score > best[t.kind].score) best[t.kind] = t;
  const list = Object.values(best).sort((a, b) => b.score - a.score).slice(0, 10);
  list.forEach((t, i) => {
    const row = i % 2, col = i >> 1, px = x - w / 2 + 1.7 + col * 2.35, pz = z + (row ? 1.6 : -2.2), py = y + 0.3;
    const ped = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.35, 1.2), dark); ped.position.set(px, py + 0.17, pz); ped.castShadow = true; scene.add(ped); LODGE.mounts.push(ped);
    let m = null;
    if (['deer', 'elk', 'bighorn'].includes(t.kind)) { const geo = M[t.kind]; m = new THREE.Mesh(geo, MAT); m.castShadow = true; m.scale.setScalar(ANIM_S[t.kind] * (t.kind === 'elk' ? 0.78 : 1)); m.position.set(px, py + 0.35, pz); m.rotation.y = Math.PI / 2 + (row ? -0.35 : 0.35); scene.add(m); }
    else if (FSP[t.kind] && FA) { const a = FA.spawnAt(t.kind, px, pz, { mount: true, state: 'idle' }); if (a) { FA.list.splice(FA.list.indexOf(a), 1); m = a.mesh; const k = clamp(1.7 / ((FSP[t.kind].m.L || 1) + 0.3), 0.5, 1); m.scale.setScalar(k); m.position.set(px, py + 0.35, pz); m.rotation.set(0, Math.PI / 2 + (row ? -0.35 : 0.35), 0); } }
    if (m) LODGE.mounts.push(m);
    const lab = makeLabel(`${t.title} · ${t.score} · ${t.grade}`, t.grade === 'Record book' ? '#ffd34d' : '#f3e6c4', '#2a1a0e'); lab.position.set(px, py + 2.3, pz); lab.scale.set(2.2, 0.28, 1); scene.add(lab); LODGE.mounts.push(lab);
  });
  // fish plaques on the side walls
  Object.entries(S.fishMounts || {}).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([id, kg], i) => {
    const P = fishPlaque(id, kg), side = i % 2 ? 1 : -1, k = i >> 1; P.position.set(x + side * (w / 2 - 0.22), y + 2.1 + (k % 2) * 0.0, z - dd / 2 + 1.2 + k * 1.6); P.rotation.y = -side * Math.PI / 2; scene.add(P); LODGE.mounts.push(P);
  });
  // the slams board by the door
  const sl = CAR.slams().filter(s => s.have >= s.need).map(s => s.name);
  const board = makeLabel(sl.length ? `★ ${sl.join(' · ')}` : 'Slams: none yet. Check the record book.', '#ffd34d', '#1a120c'); board.position.set(x, y + 3.4, z - dd / 2 + 0.4); board.scale.set(7, 0.32, 1); scene.add(board); LODGE.mounts.push(board);
}
// ============================================================ trail cameras in the world
let tcamGroup = null;
function placeCamMesh() {
  if (tcamGroup) scene.remove(tcamGroup); tcamGroup = new THREE.Group();
  const rid = regionAt(S.p.x, S.p.z).id;
  for (const c of S.tcams || []) {
    if (c.region !== rid) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.6, 7), new THREE.MeshLambertMaterial({ color: 0x5a4030 })); post.position.set(c.x, groundAt(c.x, c.z) + 0.8, c.z);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.12), new THREE.MeshLambertMaterial({ color: 0x4a5a34 })); cam.position.set(c.x + Math.sin(c.face) * 0.13, groundAt(c.x, c.z) + 1.15, c.z + Math.cos(c.face) * 0.13); cam.rotation.y = c.face;
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), new THREE.MeshBasicMaterial({ color: 0x101010 })); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.04, 0.07); cam.add(lens);
    tcamGroup.add(post, cam);
  }
  scene.add(tcamGroup);
}
function speciesFor(rid, x, z) {
  const out = [];
  for (const sp of FSPECIES) { const w = (sp.r[rid] || 0) * seasonW(sp, rid); if (w > 0 && sp.m.p !== 'insect' && sp.cls !== 'Insect' && cat2(sp) !== 'air' && !sp.dog) out.push({ id: sp.id, w: w * (sp.t === 'night' || sp.t === 'crep' ? 1.3 : 1) * ((sp.m.L || 0.3) > 0.6 ? 1.4 : 0.6), night: sp.t === 'night' || sp.t === 'crep', herd: (sp.g || [1, 1])[1] > 2 }); }
  const b = biome(x, z);
  if (b > 0.27) out.push({ id: 'bighorn', w: 2, herd: true }); else out.push({ id: 'deer', w: 3, herd: true, night: true }, { id: b < -0.25 ? 'elk' : 'deer', w: 2.5, herd: true });
  return out;
}
const cat2 = sp => sp.b === 'soar' || sp.b === 'hawk' || sp.b === 'swallow' || sp.m.p === 'bird' && sp.b !== 'fowl' && sp.b !== 'swimmer' && sp.b !== 'hopper' && sp.b !== 'wader' ? 'air' : 'ground';
// develop one capture: stage the animal in front of the lens, light it like the hour it happened, render, stamp it
async function stageCapture(c, cap) {
  const gy = groundAt(c.x, c.z), cam = new THREE.PerspectiveCamera(62, 4 / 3, 0.1, 1200);
  cam.position.set(c.x + Math.sin(c.face) * 0.25, gy + 1.15, c.z + Math.cos(c.face) * 0.25); cam.lookAt(c.x + Math.sin(c.face) * 10, gy + 0.6, c.z + Math.cos(c.face) * 10);
  const staged = [], n = cap.n || 1;
  for (let i = 0; i < n; i++) {
    const d = rand(4.5, 9), off = rand(-1.6, 1.6), x = c.x + Math.sin(c.face) * d + Math.cos(c.face) * off, z = c.z + Math.cos(c.face) * d - Math.sin(c.face) * off, h = c.face + Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1) + rand(-0.6, 0.6);
    if (['deer', 'elk', 'bighorn'].includes(cap.sp)) { const geo = M[cap.sp === 'deer' ? (i ? 'doe' : 'deer') : cap.sp === 'elk' ? (i ? 'elk_cow' : 'elk') : (i ? 'bighorn_ewe' : 'bighorn')]; const m = new THREE.Mesh(geo, MAT); m.scale.setScalar(ANIM_S[cap.sp]); m.position.set(x, groundAt(x, z), z); m.rotation.y = h; scene.add(m); staged.push(() => scene.remove(m)); }
    else if (FA) { const a = FA.spawnAt(cap.sp, x, z, { mount: true }); if (a) { FA.list.splice(FA.list.indexOf(a), 1); a.mesh.position.set(x, groundAt(x, z), z); a.mesh.rotation.set(0, h, 0); staged.push(() => scene.remove(a.mesh)); } }
  }
  const t0 = S.time, d0 = S.day, hr = cap.h % 24, night = cap.night;
  S.time = hr + Math.random() * 0.9; updateSky(new THREE.Vector3(c.x, gy, c.z));
  const flash = new THREE.PointLight(0xffffff, night ? 60 : 0, 30, 1.2); flash.position.copy(cam.position); scene.add(flash);
  const hidden = [player, rig && rig.root].filter(Boolean).map(o => [o, o.visible]); for (const [o] of hidden) o.visible = false;
  if (tcamGroup) tcamGroup.visible = false;
  let url = null;
  try { url = grabFrame(cam, night ? 'grayscale(1) brightness(1.5) contrast(1.35)' : 'saturate(.9) contrast(1.05)', 960, ctx => {
    const W = ctx.canvas.width, H = ctx.canvas.height; ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, H - 34, W, 34);
    ctx.fillStyle = '#fff'; ctx.font = '700 18px ui-monospace, monospace'; ctx.textBaseline = 'middle';
    const temp = Math.round(SV ? SV.ambient({ season: seasonMix(Math.floor(cap.h / 24), hr), region: c.region, hour: hr, alt: gy, wx: { k: 0, snowy: false }, wind: 0 }) : 10);
    ctx.fillText(`BACKCOUNTRY TC-${c.id.toUpperCase()}   ${temp}°C   ${(cc => `${cc.mon} ${cc.dom}`)(cal(Math.floor(cap.h / 24)))}  ${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}`, 12, H - 17);
    if (night) { ctx.fillStyle = '#ff5050'; ctx.fillText('IR', W - 40, H - 17); }
  }); } finally {
    scene.remove(flash); for (const f of staged) f(); for (const [o, v] of hidden) o.visible = v; if (tcamGroup) tcamGroup.visible = true;
    S.time = t0; S.day = d0; updateSky(new THREE.Vector3(S.p.x, S.p.y, S.p.z));
  }
  await new Promise(r => setTimeout(r, 30));
  return url;
}
// render the scene from a camera and return a JPEG, with a CSS-style filter and an optional stamp
const grabCanvas = document.createElement('canvas');
function grabFrame(cam, filter, w, stamp) {
  const A = camera, keep = { p: A.position.clone(), q: A.quaternion.clone(), fov: A.fov };
  A.position.copy(cam.position); A.quaternion.copy(cam.quaternion); A.fov = cam.fov; A.updateProjectionMatrix(); A.updateMatrixWorld();
  present();
  const src = renderer.domElement, h = Math.round(w * src.height / src.width);
  grabCanvas.width = w; grabCanvas.height = h; const g = grabCanvas.getContext('2d');
  g.filter = filter || 'none'; g.drawImage(src, 0, 0, w, h); g.filter = 'none';
  if (stamp) stamp(g);
  A.position.copy(keep.p); A.quaternion.copy(keep.q); A.fov = keep.fov; A.updateProjectionMatrix();
  return grabCanvas.toDataURL('image/jpeg', 0.84);
}
// a line of sight test against the terrain, for "is it actually in the shot"
function lineOfSight(x, y, z, from) {
  const dx = x - from.x, dy = y - from.y, dz = z - from.z, d = Math.hypot(dx, dy, dz), n = Math.min(40, Math.ceil(d / 3));
  for (let i = 1; i < n; i++) { const t = i / n, px = from.x + dx * t, pz = from.z + dz * t; if (from.y + dy * t < groundAt(px, pz) - 0.2) return false; }
  return true;
}
function photoSubjects() {
  const out = [];
  if (FA) for (const a of FA.list) { if (a.state === 'hidden' || a.state === 'dive' || a.sp.dog) continue; out.push({ id: a.sp.id, name: a.sp.name, x: a.x, y: a.mesh.position.y + a.md.hitY, z: a.z, r: a.md.hitR * (a.mesh.scale.x || 1) * 1.6, bird: a.sp.m.p === 'bird', big: (a.sp.m.L || 0) > 1.3 }); }
  for (const a of animals) if (!a.mirror || a.state !== 'dead') out.push({ id: a.kind, name: { elk: a.buck ? 'Bull elk' : 'Cow elk', deer: a.buck ? 'Mule deer buck' : 'Mule deer doe', bighorn: a.buck ? 'Bighorn ram' : 'Bighorn ewe' }[a.kind], x: a.x, y: a.mesh.position.y + 1.1 * ANIM_S[a.kind], z: a.z, r: 1.4 * ANIM_S[a.kind], male: a.buck, big: true });
  return out;
}
function photoMeta(cam) {
  const c = cal(S.day), R = regionAt(S.p.x, S.p.z), v = new THREE.Vector3();
  const inFrame = (x, y, z) => { v.set(x, y, z).project(cam); return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && lineOfSight(x, y, z, cam.position); };
  return { day: S.day, date: `${c.mon} ${c.dom}, yr ${c.year} · ${String(Math.floor(S.time)).padStart(2, '0')}:${String(Math.floor(S.time % 1 * 60)).padStart(2, '0')}`, region: R.id, regionName: R.name, night: dayK < 0.3,
    snow: wx.snowy && wx.k > 0.3, fish: performance.now() - lastFishAt < 60000, golden: (S.time > 17.3 && S.time < 20.2) || (S.time > 5.4 && S.time < 7.6), ...(XT ? XT.photoFlags(cam) : {}),
    rig: !!(rig && inFrame(S.veh.x, rig.root.position.y + 1, S.veh.z)), dog: !!(DOGS && DOGS.a && inFrame(DOGS.a.x, DOGS.a.y + 0.4, DOGS.a.z)) };
}
// ============================================================ co-op: other rangers in the world
const PEERS = new Map();
const MIRROR = new Map(); // net id -> mirrored herd animal
let netSeq = 0;
function peerAvatar(q) {
  let A = PEERS.get(q.id);
  if (!A) {
    const h = new Human((x, z) => groundAt(x, z)), g = new THREE.Group(); g.add(h.root); scene.add(g);
    const tag = makeLabel(q.name, '#fff4dc'); tag.scale.set(2.4, 0.3, 1); tag.position.y = 2.35; g.add(tag);
    const truck = new THREE.Group(), bodyM = new THREE.MeshLambertMaterial({ color: 0x5a6a50 });
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(2, 1.1, 4.6), bodyM); b1.position.y = 1.1; const b2 = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.8, 2.2), bodyM); b2.position.set(0, 2, -0.3);
    truck.add(b1, b2); for (const [wx2, wz] of [[1, 1.5], [-1, 1.5], [1, -1.5], [-1, -1.5]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.35, 12), new THREE.MeshLambertMaterial({ color: 0x1a1a1a })); w.rotation.z = Math.PI / 2; w.position.set(wx2, 0.45, wz); truck.add(w); }
    const ttag = makeLabel(q.name, '#fff4dc'); ttag.scale.set(2.4, 0.3, 1); ttag.position.y = 3.2; truck.add(ttag);
    truck.visible = false; scene.add(truck);
    const torchL = new THREE.SpotLight(0xfff0d0, 0, 40, 0.5, 0.5, 1.2); torchL.position.set(0.2, 1.5, 0.3); g.add(torchL, torchL.target); torchL.target.position.set(0, 0.8, 10);
    A = { h, g, tag, truck, torchL, lookKey: '', bubble: null, bubbleT: 0, x: q.s.x, z: q.s.z, y: q.s.y }; PEERS.set(q.id, A);
  }
  return A;
}
function drawPeer(q, dt) {
  const A = peerAvatar(q), s = q.s, same = s.region === regionAt(S.p.x, S.p.z).id;
  const lk = JSON.stringify(q.look); if (lk !== A.lookKey) { A.lookKey = lk; A.h.setLook(Object.assign({}, S.look, q.look, { name: q.name })); }
  A.g.visible = same && !s.inTruck && !s.ride; A.truck.visible = same && s.inTruck;
  const k = 1 - Math.exp(-dt * 10);
  A.x = Math.abs(A.x - s.x) > 20 ? s.x : lerp(A.x, s.x, k); A.z = Math.abs(A.z - s.z) > 20 ? s.z : lerp(A.z, s.z, k); A.y = lerp(A.y, s.y, k);
  A.g.position.set(A.x, A.y, A.z); A.g.rotation.y += angDiff(A.g.rotation.y, s.f) * Math.min(1, dt * 10);
  A.truck.position.set(s.vx, s.vy || groundAt(s.vx, s.vz), s.vz); A.truck.rotation.y = s.vh;
  A.torchL.intensity = s.torch ? 50 : 0;
  if (A.g.visible) A.h.update(dt, { moving: s.sp > 0.3, run: s.sp > 5, tool: s.tool, aim: s.aim });
  if (A.bubble) { A.bubbleT -= dt; if (A.bubbleT <= 0) { A.g.remove(A.bubble); A.bubble = null; } }
}
function dropPeer(q) { const A = PEERS.get(q.id); if (!A) return; scene.remove(A.g); scene.remove(A.truck); PEERS.delete(q.id); }
const PINGS = [];
function peerPing(q, x, z, label) { PINGS.push({ x, z, c: '#5ad0ff', label: `${q.name}: ${label || 'ping'}`, until: performance.now() + 60000 }); if (PINGS.length > 6) PINGS.shift(); toast(`${q.name} pinged a spot ${Math.round(Math.hypot(x - S.p.x, z - S.p.z))} m away.`); sfx.jingle([880, 1175]); }
function peerSay(q, msg) {
  toast(`${q.name}: “${msg}”`);
  const A = q.id && PEERS.get(q.id); if (A) { if (A.bubble) A.g.remove(A.bubble); A.bubble = makeLabel(msg, '#1a1a1a', '#fff4dc'); A.bubble.scale.set(3, 0.38, 1); A.bubble.position.y = 2.9; A.g.add(A.bubble); A.bubbleT = 5; }
}
function peerShot(q, x, y, z, dx, dy, dz, gid) {
  const G = GUNS[gid] || gun();
  atPos(x, z, () => sfx.shot(G), 0.3);
  for (let k = 0; k < 6; k++) emit(x + dx * (1 + k * 0.1), y, z + dz * (1 + k * 0.1), dx * rand(1, 3), rand(0.2, 0.9), dz * rand(1, 3), 0xd8d4cc);
  if (Math.hypot(x - S.p.x, z - S.p.z) < 200) scareAll(x, z, 140);
}
// host: share the herd; guests: mirror it
function herdOut() {
  const out = [];
  for (const a of animals) { if (a.mirror) continue; if (!a.net) a.net = 'h' + (++netSeq).toString(36); out.push([a.net, a.kind, !!a.buck, +a.x.toFixed(1), +a.z.toFixed(1), +a.h.toFixed(2), a.state === 'dead' ? 'dead' : a.state === 'flee' ? 'flee' : a.state === 'bed' ? 'bed' : 'walk', a.q || 0]); if (out.length >= 24) break; }
  return out;
}
let herdShared = false;
function herdIn(list) {
  if (!list) { if (herdShared) { herdShared = false; for (const m of MIRROR.values()) { scene.remove(m.mesh); const i = animals.indexOf(m); if (i >= 0) animals.splice(i, 1); } MIRROR.clear(); } return; }
  if (!herdShared) { herdShared = true; for (const a of animals.slice()) if (!a.mirror && a.state !== 'dead') { scene.remove(a.mesh); animals.splice(animals.indexOf(a), 1); } toast('You’re hunting the host’s herds now: what they see, you see.'); }
  const seen = new Set();
  for (const [id, kind, buck, x, z, h, st, q] of list) {
    if (!ANIM_S[kind]) continue; seen.add(id);
    let a = MIRROR.get(id);
    if (!a) { const geo = kind === 'elk' ? (buck ? M.elk : M.elk_cow) : kind === 'bighorn' ? (buck ? M.bighorn : M.bighorn_ewe) : (buck ? M.deer : M.doe); const mesh = new THREE.Mesh(geo, herdMat(geo)); mesh.castShadow = true; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(ANIM_S[kind]); a = { kind, buck, mesh, x, z, y: groundAt(x, z), h, state: st, t: 99, spd: 0, bob: 0, herd: 0, mirror: true, net: id, q, tx: x, tz: z }; mesh.position.set(x, a.y, z); scene.add(mesh); animals.push(a); MIRROR.set(id, a); }
    a.tx = x; a.tz = z; a.th = h;
    if (st === 'dead' && a.state !== 'dead') { killAnimal(a); a.legal = true; }
    else if (st !== 'dead') a.netState = st;
  }
  for (const [id, a] of MIRROR) if (!seen.has(id)) { scene.remove(a.mesh); const i = animals.indexOf(a); if (i >= 0) animals.splice(i, 1); MIRROR.delete(id); }
}
function mirrorTick(dt) {
  for (const a of MIRROR.values()) {
    if (a.state === 'dead') continue;
    const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
    a.spd = lerp(a.spd, Math.min(12, d * 3), Math.min(1, dt * 4)); if (d > 30) { a.x = a.tx; a.z = a.tz; }
    else { a.x += dx * Math.min(1, dt * 4); a.z += dz * Math.min(1, dt * 4); }
    a.h += angDiff(a.h, a.th ?? a.h) * Math.min(1, dt * 6); a.y = groundAt(a.x, a.z);
    a.mesh.position.set(a.x, a.y, a.z); a.mesh.rotation.y = a.h; animateHerd(a, dt);
  }
}
// a guest's shot at a mirrored animal: show it here, send it to the host to settle
function coopHit(a, hp, t, G) {
  for (let k = 0; k < 4; k++) addSign(hp.x + rand(-0.6, 0.6), hp.z + rand(-0.6, 0.6), 'blood', 1.3);
  CO.send('hit', { a: a.net, t: Math.round(t), g: G.id || '', hx: +hp.x.toFixed(2), hy: +hp.y.toFixed(2), hz: +hp.z.toFixed(2) });
  showCard('Hit!', `${Math.round(t)} m · the host’s herd`, 'hide'); sfx.jingle([392, 523]);
}
function peerHit(q, id, t, gid, hx, hy, hz) {
  const a = animals.find(x => x.net === id && !x.mirror); if (!a || a.state === 'dead') return;
  const G = GUNS[gid] || gun(), keep = S.log.hits;
  hitAnimal(a, new THREE.Vector3(hx, hy, hz), t, G); S.log.hits = keep;
  if (a.state === 'dead') { a.legal = true; CO.send('down', { to: q.id, t: `your shot dropped the ${a.kind === 'deer' ? (a.buck ? 'buck' : 'doe') : a.kind}. It's yours to field dress.` }); toast(`${q.name} dropped a ${a.kind}!`); }
}
// a guest field-dressed one of the host's animals: take the carcass out of the herd here too
function peerTook(q, id) { const a = animals.find(x => x.net === id && !x.mirror && x.state === 'dead'); if (!a) return; scene.remove(a.mesh); animals.splice(animals.indexOf(a), 1); toast(`${q.name} field-dressed their ${a.kind === 'deer' ? (a.buck ? 'buck' : 'doe') : a.kind}.`); }
function followWorld(w, dt) {
  const mine = S.day * 24 + S.time, theirs = w.day * 24 + w.time;
  if (Math.abs(mine - theirs) > 0.5) { S.day = w.day; S.time = w.time; }
  else S.time += (theirs - mine) * Math.min(1, dt);
  if (S.wx && w.wx && WX_NAME[w.wx]) { S.wx.type = w.wx; S.wx.t = 999; }
  if (S.wind) { S.wind.dir = w.wind; S.wind.to = w.wsp; }
}
function rideWith(q) { S.p.x = q.s.vx; S.p.z = q.s.vz; S.p.y = q.s.vy + 1; player.visible = false; S.p.face = q.s.vh; }
function endRide() { S.p.x += 2.5; S.p.y = groundAt(S.p.x, S.p.z); player.visible = true; toast('You hop out.'); }
// ============================================================ markers for the map, compass and 3D beacons
function allMarkers() {
  const out = CAR ? CAR.markers().slice() : [];
  const now = performance.now(); for (let i = PINGS.length - 1; i >= 0; i--) if (PINGS[i].until < now) PINGS.splice(i, 1); else out.push(PINGS[i]);
  if (CO && CO.active) for (const q of CO.peers.values()) if (q.s && q.s.region === regionAt(S.p.x, S.p.z).id) out.push({ x: q.s.inTruck ? q.s.vx : q.s.x, z: q.s.inTruck ? q.s.vz : q.s.z, c: '#5ad0ff', label: q.name, peer: true });
  for (const c of S.tcams || []) if (c.region === regionAt(S.p.x, S.p.z).id) out.push({ x: c.x, z: c.z, c: '#a0e070', label: 'Trail camera', small: true });
  if (TOWN && TOWN.built) out.push(...TOWN.markers(), ...HAZ.markers(), ...RIV.markers(), ...HOR.markers(), ...LAND.markers());
  const gm = GUIDE && GUIDE.marker(); if (gm && regionAt(gm.x, gm.z).id === regionAt(S.p.x, S.p.z).id) out.push(gm);
  const wp = S.phone && S.phone.wp; if (wp && wp.region === regionAt(S.p.x, S.p.z).id) { if (Math.hypot(wp.x - S.p.x, wp.z - S.p.z) < 8 && !S.inTruck) { S.phone.wp = null; toast('You reached your waypoint.'); sfx.jingle([659, 880]); } else out.push({ x: wp.x, z: wp.z, c: '#ff4fd8', label: wp.label || 'Waypoint', wp: true }); }
  return out;
}
const beacons = [];
const BEACON_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
const BEACON_GEO = new THREE.CylinderGeometry(0.6, 0.6, 140, 10, 1, true);
function updateBeacons() {
  const ms = allMarkers().filter(m => !m.peer && !m.small);
  while (beacons.length < ms.length) { const b = new THREE.Mesh(BEACON_GEO, BEACON_MAT.clone()); b.renderOrder = 5; scene.add(b); beacons.push(b); }
  beacons.forEach((b, i) => {
    const m = ms[i]; if (!m) { b.visible = false; return; }
    const d = Math.hypot(m.x - S.p.x, m.z - S.p.z); b.visible = d > 12 && d < 900;
    b.position.set(m.x, groundAt(m.x, m.z) + 70, m.z); b.material.color.set(m.c); b.material.opacity = clamp(d / 200, 0.12, 0.4) * (0.8 + Math.sin(performance.now() / 400) * 0.2);
    b.scale.set(1 + d / 250, 1, 1 + d / 250);
  });
}
// ============================================================ HUD additions
let hurtVig = 0;
function hudBody() {
  if (!S.body) return;
  const B = S.body; $('hp').firstElementChild.style.width = B.hp + '%'; $('water').firstElementChild.style.width = B.water + '%';
  $('hp').classList.toggle('low', B.hp < 30); $('water').classList.toggle('low', B.water < 22);
  const chips = SV.chips(), el = $('chips'), html = chips.map(([t, c]) => `<span class="bchip ${c}">${esc(t)}</span>`).join('');
  if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  const fx = SV.fx, v = $('bodyfx'); v.style.setProperty('--red', Math.max(fx.red, hurtVig).toFixed(2)); v.style.setProperty('--haze', fx.haze.toFixed(2)); v.style.setProperty('--cold', fx.cold.toFixed(2));
  const st = $('stats'), ts = $('toasts');
  if (st && ts && !document.body.classList.contains('inshop')) { const r = st.getBoundingClientRect(); if (r.height > 0) { const top = Math.round(r.bottom + 8) + 'px'; if (ts.style.top !== top) ts.style.setProperty('top', top, 'important'); } } else if (ts && ts.style.top) ts.style.removeProperty('top');
  const xr = CAR.C.exp; $('expbar').hidden = !xr; if (xr) $('expbar').textContent = `${xr.name} · checkpoint ${Math.min(xr.i + 1, xr.pts.length)}/${xr.pts.length} · day ${S.day - xr.day0 + 1}`;
}
function packBodyHTML() {
  const B = S.body || { hp: 100, water: 100, inj: [] }, inv = S.inv;
  return `<h3>Body</h3><div class="grid">
    <div class="item">${iconHTML('fire')}<div><b>Health ${Math.round(B.hp)}%</b><small>${B.inj.length ? B.inj.map(i => esc((i.treated ? 'treated ' : '') + i.type)).join(', ') : 'No injuries'}</small></div></div>
    <div class="item">${iconHTML('can')}<div><b>Canteen ${(inv.water || 0).toFixed(1)} / ${inv.bigCanteen ? 4 : 2} L</b><small>${inv.dirty ? 'Unfiltered: boil it at a fire' : inv.filter ? 'Filter fitted' : 'Clean'} · thirst ${Math.round(B.water)}%</small></div></div>
    <div class="item">${iconHTML('star')}<div><b>First-aid kits × ${inv.firstaid || 0}</b><small>Bandage, splint, antivenom-ready</small></div></div>
    <div class="item">${iconHTML('star')}<div><b>Bear spray × ${inv.spray || 0}</b><small>${esc(keyName('yell'))} sprays within 9 m, or yells</small></div></div></div>
    <div class="row"><button class="btn" id="aDrink">Drink from canteen</button><button class="btn" id="aTreat" ${(inv.firstaid || 0) > 0 ? '' : 'disabled'}>Treat wounds</button>${(inv.tcam || 0) > 0 ? '<button class="btn" id="aCam">Strap up a trail camera here</button>' : ''}</div>`;
}
// the new tabs. Returns true when it drew the tab.
function renderNewTab(tab, body) {
  const ctx = { atStation: atStation(), rig: !!(rig && Math.hypot(S.veh.x - S.p.x, S.veh.z - S.p.z) < 40), shop: atStation(), kennel: nearKennel() || (regionAt(S.p.x, S.p.z).id === 'home' && HOME.A && Math.hypot(S.p.x - HOME.at.x, S.p.z - HOME.at.z) < 25), rerender: () => renderPanel(), close: () => closePanels() };
  if (tab === 'pack') { setTimeout(() => { const on = (id, fn) => { const el = $(id); if (el) el.onclick = () => { fn(); renderPanel(); }; }; on('aDrink', () => SV.drinkCanteen()); on('aTreat', () => SV.treat()); on('aCam', () => { closePanels(); PH.placeCam(); }); }, 0); return false; }
  if (tab === 'ranger') { CAR.renderRanger(body, ctx); return true; }
  if (tab === 'skills') { CAR.renderSkills(body); return true; }
  if (tab === 'records') { CAR.renderRecords(body); if (!S.lodge) body.insertAdjacentHTML('beforeend', `<p class="note">Build a trophy lodge at your Cedar Hollow homestead (${money(LODGE_PRICE)}) to show full-body mounts of your best animals and plaques of your biggest fish.</p>`); return true; }
  if (tab === 'dog') { DOGS.render(body, ctx); return true; }
  if (tab === 'album') { PH.renderAlbum(body, ctx); return true; }
  if (tab === 'friends') { CO.render(body, ctx); return true; }
  return false;
}
// ============================================================ setup and the per-frame tick
function initNew() {
  CAR = new Career({ S: () => S, toast, card: showCard, jingle: a => sfx.jingle(a), xpPop: msg => { const e = $('xppop'); e.textContent = msg; e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); },
    faunaIn: rid => FSPECIES.filter(sp => (sp.r[rid] || 0) > 0).map(sp => sp.id), fishIn: rid => FISH.filter(f => f.r.includes(rid)), places: rid => AREAS.filter(A => A.region === rid && A.kind !== 'cache'),
    spotIn: jobSpot, spName: id => (FSP[id] && FSP[id].name) || { elk: 'Elk', deer: 'Mule deer', bighorn: 'Bighorn sheep' }[id] || (FISH.find(f => f.id === id) || {}).name || id,
    fishName: id => (FISH.find(f => f.id === id) || { name: id }).name, region: () => regionAt(S.p.x, S.p.z).id, regionName: id => (REGIONS.find(r => r.id === id) || {}).name || '',
    despawnJob, spawnJob, nearestStation: (x, z) => { const R = regionAt(x, z), A = AREAS.filter(a => a.region === R.id && (a.kind === 'outpost' || a.kind === 'home')).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0] || AREAS[0]; return { x: A.door ? A.door.x : A.x, z: A.door ? A.door.z : A.z, name: A.name }; },
    radio: msg => { toast('📻 ' + msg); if (PHN) PHN.msg('Dispatch', msg.replace(/^Dispatch:\s*/, '')); }, click: () => sfx.click(), cashSfx: () => sfx.cash(), progress: msg => { const pr = $('xppop'); pr.textContent = msg; pr.classList.add('go'); },
    route: rid => { const pts = AREAS.filter(A => A.region === rid && A.kind !== 'cache' && A.kind !== 'gate').map(A => ({ x: A.door ? A.door.x : A.x + 6, z: A.door ? A.door.z : A.z + 6, name: A.name })); while (pts.length < 6) { const p = jobSpot(rid, 60); pts.push({ x: p.x, z: p.z, name: 'Trail marker' }); } const out = []; let cur = { x: S.p.x, z: S.p.z }; while (pts.length) { pts.sort((a, b) => Math.hypot(a.x - cur.x, a.z - cur.z) - Math.hypot(b.x - cur.x, b.z - cur.z)); cur = pts.shift(); out.push(cur); } return out; },
    fuelUsed: () => 0, pos: () => S.p,
    expEvent: () => { const r = Math.random(); if (r < 0.4) puncture(1); else if (r < 0.6 && rig) { cfg().misfire = true; rig.spec = rigSpec(rig.id); toast('The engine is stumbling: a misfire. Pop the hood when you stop.'); } else toast(['A dust devil spins across the track ahead.', 'Fresh cougar tracks in the sand by the road.', 'A washout ahead: pick your line carefully.', 'Wild horses watch you pass from a ridge.'][Math.random() * 4 | 0]); } });
  SV = new Survival({ S: () => S, toast, hurtFlash: k => { hurtVig = Math.max(hurtVig, k); }, collapse: why => { if (!collapsing) collapse(why); }, mods: () => CAR.mods, xp: (k, n) => CAR.xp(k, n), daySeconds: () => DAY_SECONDS, drip: () => addSign(S.p.x + rand(-0.3, 0.3), S.p.z + rand(-0.3, 0.3), 'blood', 0.6), gulp: () => { sfx.plop(); } });
  DOGS = new Dogs({ S: () => S, toast, card: showCard, jingle: a => sfx.jingle(a), key: k => keyName(k), FA: () => FA, ground: (x, z) => groundAt(x, z), daySeconds: () => DAY_SECONDS,
    pos: () => ({ x: S.p.x, z: S.p.z, face: S.p.face, inTruck: S.inTruck || !!(CO && CO.ride), vx: S.veh.x, vz: S.veh.z, speed: Math.hypot(S.p.vx || 0, S.p.vz || 0) }),
    whistle: () => { if (AC) { tone(2200, 0.12, 'sine', 0.05, 400); tone(2600, 0.18, 'sine', 0.05, -300, 0.14); } },
    sound: (kind, x, z) => { const v = FVOICES[kind]; if (v) atPos(x ?? S.p.x, z ?? S.p.z, () => v(AUD), 0.15); },
    ping: (x, z) => { PINGS.push({ x, z, c: '#d8b070', label: S.dog ? S.dog.name : 'Dog', until: performance.now() + 30000 }); },
    retrieved: a => { if (FA.list.includes(a) && a.state === 'dead') harvestFauna(a); }, lostTargets });
  PH = new Photo({ S: () => S, toast, card: showCard, jingle: a => sfx.jingle(a), key: k => keyName(k), pos: () => S.p, camYaw: () => S.camYaw, camera: () => camera, ground: groundAt, touch: () => I.mode === 'touch',
    grab: (cam, filter, w) => grabFrame(cam, filter, w), visible: lineOfSight, subjects: photoSubjects, meta: cam => photoMeta(cam || camera), shutter: () => { if (AC) { noiseHit(0.05, 3000, 0.2, 'highpass'); noiseHit(0.04, 2000, 0.15, 'bandpass', 2, 0.07); } },
    jobEvent: (e, d) => CAR.jobEvent(e, d), xp: (k, n) => CAR.xp(k, n), openPanel, placeCamMesh, speciesFor, stage: stageCapture, spName: id => (FSP[id] && FSP[id].name) || { elk: 'Elk', deer: 'Mule deer', bighorn: 'Bighorn sheep' }[id] || id,
    postPhoto: p => { PHN.open('feed'); PHN.go('feed', 'compose:' + p.id); },
    dateOf: d => { const c = cal(d); return `${c.mon} ${c.dom}`; }, regionName: id => (REGIONS.find(r => r.id === id) || {}).name || '', region: () => regionAt(S.p.x, S.p.z).id, click: () => sfx.click() });
  CO = new Coop({ S: () => S, pos: () => ({ x: S.p.x, y: S.p.y, z: S.p.z, face: S.p.face, speed: Math.hypot(S.p.vx || 0, S.p.vz || 0) }), toast, jingle: a => sfx.jingle(a), key: k => keyName(k),
    refresh: () => { if (!$('panel').hidden && panelTab === 'friends') renderPanel(); }, dropPeer, peerShot, peerTook, peerPost: (q, t, st) => PHN && PHN.peerPost(q.name, t, st), peerPing, peerSay, peerHit, rigId: () => (rig && rig.id) || '', rigY: () => rig ? rig.root.position.y : 0,
    region: () => regionAt(S.p.x, S.p.z).id, regionName: id => (REGIONS.find(r => r.id === id) || {}).name || '', aiming: () => !!aimState(), herdOut, herdIn, drawPeer, followWorld, rideWith, endRide,
    travelTo: (rid, x, z) => { const R = REGIONS.find(r => r.id === rid); if (R) { worldMode = 'travel'; travelTo(R); } } });
  makePhone();
  initFive();
}
// ---- the phone
const SIGNAL = { home: 3, basin: 3, salt: 2, wasatch: 1, silver: 2, redcanyon: 1 };
function phoneSignal() {
  const R = regionAt(S.p.x, S.p.z); let n = SIGNAL[R.id] ?? 2;
  if (nearOutpost() || (R.id === 'home' && HOME.A && Math.hypot(S.p.x - HOME.at.x, S.p.z - HOME.at.z) < 40)) n = 4;
  const g = groundAt(S.p.x, S.p.z), rg = baseH(R.x, R.z);
  n += g - rg > 60 ? 1 : 0; n -= g - rg < -25 ? 1 : 0; // ridgelines get a bar, canyon bottoms lose one
  if (swimming) n = 0;
  return clamp(n, 0, 4);
}
const phoneCharging = () => !!(S.inTruck || inLodge() || nearOutpost() || (regionAt(S.p.x, S.p.z).id === 'home' && HOME.A && Math.hypot(S.p.x - HOME.at.x, S.p.z - HOME.at.z) < 12));
const MAPBASE = {};
function phoneMapBase() {
  const RG = regionAt(S.p.x, S.p.z); if (MAPBASE[RG.id]) return MAPBASE[RG.id];
  const N = 420, span = RG.r * 2.1, sc = span / N, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wxp = RG.x + (x - N / 2) * sc, wzp = RG.z + (y - N / 2) * sc, o = (y * N + x) * 4;
    const hh = baseH(wxp, wzp), sl = Math.hypot(baseH(wxp + sc, wzp) - hh, baseH(wxp, wzp + sc) - hh) / sc;
    let c = ROAD_OK && roadAt(Math.floor(wxp), Math.floor(wzp)) < 4 ? 0x9a7a52 : farRGB(wxp, wzp, hh, sl, RG);
    const shade = clamp(1 + (hh - baseH(wxp - sc, wzp - sc)) * 0.025, 0.55, 1.4);
    // contour lines every 40 m
    const cont = Math.abs(((hh / 40) % 1 + 1) % 1 - 0.5) > 0.47 && sl < 2 ? 0.82 : 1;
    img.data[o] = clamp((c >> 16) * shade * cont, 0, 255); img.data[o + 1] = clamp(((c >> 8) & 255) * shade * cont, 0, 255); img.data[o + 2] = clamp((c & 255) * shade * cont, 0, 255); img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return MAPBASE[RG.id] = { canvas: cv, cx: RG.x, cz: RG.z, span, name: RG.name };
}
const MOONS = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
function phoneWeather() {
  const R = regionAt(S.p.x, S.p.z), type = (S.wx || {}).type || 'clear', W = S.wind || { dir: 0, spd: 2 };
  const temp = SV ? SV.amb : 12, deg = ((W.dir * 180 / Math.PI) + 360) % 360, windDir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];
  const m = seasonNow, outlook = [];
  for (let k = 1; k <= 3; k++) {
    const d = S.day + k, h = Math.abs(Math.sin(d * 12.9898 + R.x * 0.001) * 43758.5) % 1, cc = cal(d);
    const snow = m.winter > 0.5 && R.bio < 0.3, wet = R.bio > 0.3 ? 0.12 : 0.3;
    const nm = h < wet * (snow ? 1.6 : 1) ? (snow ? 'Snow' : h < wet * 0.3 ? 'Thunderstorms' : 'Rain') : h < 0.55 ? 'Partly cloudy' : 'Clear';
    const base = 14 - m.winter * 16 + m.summer * 12 - (R.id === 'wasatch' ? 7 : 0) + (R.id === 'redcanyon' || R.id === 'silver' ? 5 : 0);
    outlook.push({ day: `${cc.mon} ${cc.dom}`, name: nm, hi: base + 6 + h * 3, lo: base - 7 - h * 3, note: nm === 'Snow' ? 'Tracking snow' : nm === 'Clear' ? 'Glassing weather' : nm.includes('Thunder') ? 'Flash flood risk in the canyons' : nm === 'Rain' ? 'Muddy two-tracks' : 'Good all-round' });
  }
  return { temp, type, name: WX_NAME[type] || 'Clear', wind: W.spd || 0, windDir, feels: temp - (W.spd || 0) * 0.7, swing: R.bio > 0.3 ? 9 : 6, rise: 5.6, set: 18.4, moon: MOONS[Math.floor(S.day / 1.5) % 8], outlook };
}
function phoneSighting(rid) {
  const pool = FSPECIES.filter(sp => (sp.r[rid] || 0) > 0 && !sp.dog && (sp.m.L || 0) > 0.5).map(sp => ({ sp, w: sp.r[rid] * seasonW(sp, rid) * ((sp.m.L || 0.5) > 1.2 ? 2 : 1) })).filter(o => o.w > 0);
  for (const k of ['elk', 'deer', 'bighorn']) if (k !== 'bighorn' || rid === 'redcanyon' || rid === 'silver') pool.push({ sp: { id: k, name: { elk: 'Elk', deer: 'Mule deer', bighorn: 'Bighorn sheep' }[k], g: [2, 6] }, w: 3 });
  if (!pool.length) return null;
  let tot = pool.reduce((a, o) => a + o.w, 0), r = Math.random() * tot, o = pool[0]; for (const q of pool) { r -= q.w; if (r <= 0) { o = q; break; } }
  const places = AREAS.filter(A => A.region === rid && A.kind !== 'cache');
  const g = o.sp.g || [1, 1];
  return { name: o.sp.name, n: g[0] + Math.floor(Math.random() * (g[1] - g[0] + 1)), hr: [6, 7, 8, 17, 18, 19][Math.random() * 6 | 0], place: places.length ? places[Math.random() * places.length | 0].name : null };
}
function makePhone() {
  window.__xt = () => XT;
  GUIDE = new Guide({ S: () => S, area, PHN: () => PHN, CAR: () => CAR, aimState: () => aimState(), toast, card: (...a) => showCard(...a), jingle: a => sfx.jingle(a), save, key: k => keyName(k), $, place: () => placeToasts(), dirName });
  $('obj').onclick = () => { if (PHN) PHN.open('quests'); };
  XT = new Extras({ THREE, scene, camera, S: () => S, groundAt, regionAt, regions: () => REGIONS, WATER, area,
    regionName: id => (REGIONS.find(r => r.id === (id || regionAt(S.p.x, S.p.z).id)) || {}).name || '', lastKill: () => lastKillName,
    fishName: id => (FISH.find(f => f.id === id) || { name: 'fish' }).name, card: (...a) => showCard(...a), toast, jingle: a => sfx.jingle(a), click: () => sfx.click(),
    xp: (k, n) => CAR && CAR.xp(k, n), save, key: k => keyName(k), dayK: () => dayK, wx: () => wx, sunDir: () => skyU.uSun.value, moonK: () => 1 - Math.abs(Math.floor(S.day / 1.5) % 8 - 4) / 4,
    AC: () => AC, dest: () => master, noiseBuf: () => noiseBuf, tone: (...a) => tone(...a), noise: (...a) => noiseHit(...a), atPos, splash: () => sfx.splash(),
    signal: () => phoneSignal(), garages: rid => AREAS.filter(A => A.region === rid && A.kind === 'outpost').map(A => ({ x: A.door ? A.door.x : A.x, z: A.door ? A.door.z : A.z, name: A.name })),
    towTo, fuel: () => { const c = cfg(); return c && rig ? { get fuel() { return c.fuel; }, set fuel(v) { c.fuel = v; }, tank: rig.spec.tank } : null; },
    dogNear: () => !!(S.dog && DOGS && DOGS.a && Math.hypot(DOGS.a.x - S.p.x, DOGS.a.z - S.p.z) < 20), howl: () => DOGS && DOGS.a && DOGS.bark('bay'), coyote: () => atPos(S.p.x + 250, S.p.z - 180, sfx.coyote, 0.7),
    warm: n => { S.warmth = Math.min(100, S.warmth + n); }, indoors: () => !!(HOME && HOME.inside),
    weather: () => { const w = phoneWeather(), o = w.outlook[0]; return { name: w.name, temp: w.temp, wind: `${w.windDir} ${Math.round(w.wind * 3.6)} km/h`, next: `Tomorrow, ${o.name.toLowerCase()}, high of ${Math.round(o.hi)}.` }; } });
  if (S) XT.init();
  XT.buildRange(area('hq').door || area('hq'));
  PHN = new Phone({ XT: () => XT, GUIDE: () => GUIDE, S: () => S, CAR: () => CAR, PH: () => PH, toast, card: showCard, jingle: a => sfx.jingle(a), click: () => sfx.click(), cashSfx: () => sfx.cash(), key: k => keyName(k),
    region: () => regionAt(S.p.x, S.p.z).id, regionName: id => (REGIONS.find(r => r.id === id) || {}).name || '', signal: phoneSignal, charging: phoneCharging, daySeconds: () => DAY_SECONDS,
    torchFromPhone: () => false, toggleTorch: () => { if (S.inTruck) { toast('Use the rig\'s lights.'); return; } S.torch = !S.torch; sfx.click(); },
    hudBadge: () => $('phBadge'), markers: allMarkers, places: () => AREAS.filter(A => A.region === regionAt(S.p.x, S.p.z).id && (S.found[A.id] || A.kind === 'outpost' || A.kind === 'home') && A.kind !== 'cache').map(A => ({ x: A.door ? A.door.x : A.x, z: A.door ? A.door.z : A.z, name: A.name, kind: A.kind })),
    me: () => ({ x: S.inTruck ? S.veh.x : S.p.x, z: S.inTruck ? S.veh.z : S.p.z, face: S.inTruck ? S.veh.h : S.p.face }), rig: () => rig && !S.inTruck ? { x: S.veh.x, z: S.veh.z } : null,
    mapBase: phoneMapBase, openPanel, challenges: () => PHOTO_CH, isFish: id => FISH.some(f => f.id === id), sighting: phoneSighting, weather: phoneWeather, xp: (k, n) => CAR.xp(k, n),
    notify: from => { const b = $('phoneBtn'); if (b) { b.classList.remove('buzz'); void b.offsetWidth; b.classList.add('buzz'); } if (AC) { tone(1320, 0.06, 'sine', 0.035); tone(1760, 0.08, 'sine', 0.035, 0, 0.09); } if (navigator.vibrate) navigator.vibrate([30, 40, 30]); },
    coopPost: (t, st) => { if (CO && CO.active) CO.send('post', { t, s: st }); },
    dlg: spec => DLG.open(spec), save: () => save(), wearLook: () => { buildCharacter(S.look); save(); } });
  document.body.appendChild($('phoneBtn')); // above the touch layer, so it can be tapped on phones
  $('phoneBtn').onclick = () => { if (playing) PHN.toggle(); };
}
// ============================================================ increment 18: town, hazards, rivers, horses, land
let DLG = null, TOWN = null, HAZ = null, RIV = null, HOR = null, LAND = null;
function placeNear(x, z) {
  const R = regionAt(x, z); let A = null, bd = 1e9; for (const q of AREAS) if (q.region === R.id && q.kind !== 'cache') { const d = Math.hypot(q.x - x, q.z - z); if (d < bd) { bd = d; A = q; } }
  if (!A || bd < 40) return A ? `right by ${A.name}` : `in ${R.name}`;
  const deg = (Math.atan2(x - A.x, -(z - A.z)) * 180 / Math.PI + 360) % 360, dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(deg / 45) % 8];
  return `about ${bd > 950 ? (bd / 1000).toFixed(1) + ' km' : Math.round(bd / 50) * 50 + ' m'} ${dir} of ${A.name}`;
}
function passTime(h) { S.time += h; while (S.time >= 24) { S.time -= 24; S.day++; } S.hunger = Math.max(5, S.hunger - h * 2.5); }
// a herd animal with a set quality: rumoured bucks, wilderness bulls, food-plot deer
function spawnTrophy(kind, x, z, q) {
  if (!['elk', 'deer', 'bighorn'].includes(kind)) return spawnFaunaN(kind, x, z, 1);
  const g = groundAt(x, z); if (g <= WATER + 0.5) { const a = Math.random() * 6.283; x += Math.sin(a) * 30; z += Math.cos(a) * 30; }
  const herd = Math.random(), n = 1 + (Math.random() * 3 | 0);
  for (let i = 0; i < n; i++) {
    const buck = i === 0, ax = x + (i ? rand(-6, 6) : 0), az = z + (i ? rand(-6, 6) : 0);
    const geo = kind === 'elk' ? (buck ? M.elk : M.elk_cow) : kind === 'bighorn' ? (buck ? M.bighorn : M.bighorn_ewe) : (buck ? M.deer : M.doe);
    const mesh = new THREE.Mesh(geo, herdMat(geo)); mesh.castShadow = true; mesh.rotation.order = 'YXZ'; mesh.scale.setScalar(ANIM_S[kind] * (buck ? 1 + (q - 0.5) * 0.12 : 1));
    const an = { kind, buck, mesh, x: ax, z: az, y: groundAt(ax, az), h: rand(0, 6.28), state: 'graze', t: rand(1, 5), spd: 0, bob: 0, herd, q: buck ? q : undefined, big: buck && q > 0.85 };
    mesh.position.set(ax, an.y, az); scene.add(mesh); animals.push(an);
  }
}
function spawnFaunaN(id, x, z, n) { const sp = FSP[id]; if (!sp || !FA) return; for (let i = 0; i < n; i++) FA.add(sp, x + rand(-6, 6), z + rand(-6, 6), Math.random(), i % 4); }
function strandedRig() { // a rented SUV for search-and-rescue calls
  const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: [0xe8e4dc, 0x2a2a2e, 0x8a1e1e, 0x3a4a5a][Math.random() * 4 | 0] }), dark = new THREE.MeshLambertMaterial({ color: 0x1a1a1a }), glass = new THREE.MeshLambertMaterial({ color: 0x2a3a4a });
  const lo = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.75, 4.6), body); lo.position.y = 0.85; const hi = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.65, 2.7), body); hi.position.set(0, 1.55, -0.35);
  const win = new THREE.Mesh(new THREE.BoxGeometry(1.77, 0.45, 2.5), glass); win.position.set(0, 1.58, -0.35);
  g.add(lo, hi, win); for (const [x, z] of [[-0.85, 1.45], [0.85, 1.45], [-0.85, -1.45], [0.85, -1.45]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 14), dark); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); g.add(w); }
  g.traverse(o => o.castShadow = true); return g;
}
function dismountAll() { // off the horse, out of the boat (travel, collapse)
  if (HOR) { if (HOR.riding) HOR.dismount(true); HOR.despawn(); }
  if (RIV && RIV.boat) { scene.remove(RIV.boat.m); RIV.boat = null; RIV.on = false; RIV.run = null; }
  if (TOWN && TOWN.race) TOWN.endRace(false);
}
function hardwareItems() {
  const out = [...RIV.store(), ...LAND.store()];
  out.push({ label: 'Recovery strap', price: 35, note: `Pull a stuck rig out without a winch · you have ${S.inv.strap || 0}`, fn: () => { S.inv.strap = (S.inv.strap || 0) + 1; } });
  out.push({ label: 'Avalanche beacon', price: 180, note: S.inv.beacon ? 'Owned' : 'Searchers find you faster if you\'re buried', off: !!S.inv.beacon, fn: () => { S.inv.beacon = 1; } });
  out.push({ label: 'First-aid kit', price: 40, note: `For you and for rescues · you have ${S.inv.firstaid || 0}`, fn: () => { S.inv.firstaid = (S.inv.firstaid || 0) + 1; } });
  return out;
}
function initFive() {
  const E = {
    GEAR: () => GEARO,
    S: () => S, scene, get camera() { return camera; }, get player() { return player; }, groundAt, waterAt, surfaceAt, gradAt, fbm, saltK, roadAt: (x, z) => roadAt(Math.floor(x), Math.floor(z)), biome,
    rvF: (x, z) => fbm(x * 0.0016 + 77, z * 0.0016 - 31, 3, 101),
    regionAt, region: id => REGIONS.find(r => r.id === id), regionName: id => (REGIONS.find(r => r.id === id) || {}).name || '', areas: () => AREAS, area,
    toast, card: showCard, money, esc, sfx, get CAR() { return CAR; }, get PHN() { return PHN; }, get SV() { return SV; }, get MG() { return MG; }, get FA() { return FA; }, SP: FSP, Human,
    get dlg() { return DLG; }, get town() { return TOWN; }, get land() { return LAND; },
    makeBuilding, BMAT: () => BMAT || (BMAT = buildingMaterials(WORLD_U.uSkyC)), BLDS, colliders,
    dayK: () => dayK, hour: () => S.time, season: () => seasonNow, rainK: () => wx.k * (wx.snowy ? 0.3 : 1),
    wind: () => { const W = S.wind || { dir: 0, spd: 2 }; return { x: Math.sin(W.dir), z: Math.cos(W.dir), s: clamp(W.spd / 6, 0.2, 1.6) }; },
    placeNear, jobSpot, cliffSpot: rid => { const R = REGIONS.find(r => r.id === rid), c = findCliff(R.x, R.z, R.r * 0.6, 10); return c ? { x: c.x - Math.sin(c.face) * 1.5, z: c.z - Math.cos(c.face) * 1.5 } : null; },
    spawnTrophy, spawnFauna: spawnFaunaN, rigMesh: strandedRig,
    rigPos: () => ({ x: S.veh.x, z: S.veh.z }), rigStop: (x, z) => { S.veh.x = x; S.veh.z = z; VR.vf = Math.min(0, VR.vf) * 0.2 - 0.5; VR.vl = 0; }, rigShove: (dx, dz) => { S.veh.x += dx; S.veh.z += dz; },
    hasWinch: () => !!(rig && rig.spec.winch), nearestStation: (x, z) => { const R = regionAt(x, z), list = AREAS.filter(a => a.region === R.id && (a.kind === 'outpost' || a.kind === 'home' || a.kind === 'town')).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); const A = list[0]; return A ? { x: A.door ? A.door.x : A.x, z: A.door ? A.door.z : A.z, name: A.name } : null; },
    whistle: (x, z) => atPos(x, z, () => tone(2600, 0.25, 'square', 0.03, 0, 0), 0.4),
    beep: d => { if (AC) tone(1900, 0.06, 'square', clamp(0.06 - d * 0.0004, 0.01, 0.05)); },
    boom: k => { if (AC) { noiseHit(1.2, 220, 0.5 * k, 'lowpass', 0.8); noiseHit(0.3, 900, 0.15 * k, 'bandpass', 1); } },
    hoof: (spd, surf, dist) => { if (AC && dist < 60) noiseHit(0.05, surf === 'water' ? 900 : surf === 'snow' ? 500 : 260, clamp(0.12 - dist * 0.002, 0.01, 0.12) * (spd > 6 ? 1.4 : 1), 'lowpass', 1.2); },
    snowPuff, splash: (x, y, z, n, s) => splash(x, y, z, n, s), ripple: (x, z, s) => ripple(x, z, s, 1.2), dust: (x, y, z) => dustPuff(x, y + 0.2, z, 0, 0, 0xb8a07a, 1.2), shake: k => { shake = Math.max(shake, k); },
    I: () => I, useKey: () => keyName('use'), started: () => !!(CAR && CAR.C.started), ready: () => !!(area('hq') && area('hq').door), fishing: () => fish.state !== 'idle', iso,
    anim: (dt, st) => animCharacter(dt, st), hideTools: t => { rifleM.visible = false; shovelM.visible = false; rodM.visible = t === 2; },
    covered: () => S.look && (S.look.neck === 'gaiter' || S.look.neck === 'bandana' || S.look.glasses === 'goggles'),
    riding: () => !!(HOR && HOR.riding), boating: () => !!(RIV && RIV.on), storeItems: hardwareItems, home: () => HOME.A ? { x: HOME.at.x, z: HOME.at.z } : null,
    passTime, sleep: () => sleep(), toRig: () => { S.p.x = S.veh.x + 3; S.p.z = S.veh.z; S.p.y = groundAt(S.p.x, S.p.z); },
    travelPoint: (rid, x, z) => { const R = REGIONS.find(r => r.id === rid); if (R) { worldMode = 'travel'; travelTo(R, { x, z }); } },
    esc, click: () => sfx.click(), blocked: (x, z, r) => blockedByScenery(x, z, r), addSign: (x, z, k, n) => addSign(x, z, k, n),
  };
  DLG = new Dialog(E); DLG.onClose = () => {};
  TOWN = new Town(E); HAZ = new Hazards(E); RIV = new River(E); HOR = new Horses(E); LAND = new Land(E);
}
function startNew() {
  // called once a game is running: starter licences, the body, home extras
  CAR.starter(); SV.B; updateSeason(0);
  if (!S.phone) PHN.msg('Dispatch', `Welcome aboard, ${S.look.name || 'ranger'}. Your phone has the map, your jobs and your tags. Press ${keyName('phone')} or tap the phone icon any time.`);
  if (S.dog) DOGS.spawn();
}
let newT = 0, beaconT = 0, homeChecked = false;
function newTick(dt) {
  if (!CAR) return;
  if (!CAR.C.started) startNew();
  yellT -= dt; sprayNowT -= dt; hurtVig = Math.max(0, hurtVig - dt * 0.8);
  const P = I.P;
  if (P.yell) deter();
  if (P.photo) PH.open();
  if (P.dog && S.dog) DOGS.command();
  if (P.ping) { const [fx, fz] = aimDir(), x = S.p.x + fx * 40, z = S.p.z + fz * 40; PINGS.push({ x, z, c: '#ffd34d', label: 'Your ping', until: performance.now() + 60000 }); if (CO && CO.active) CO.send('ping', { x: Math.round(x), z: Math.round(z), t: 'Over here' }); sfx.click(); }
  CAR.tick(dt, { x: S.p.x, z: S.p.z, binos: !!aimState() && S.tool === 0 });
  jobsTick(dt); PHN.update(dt);
  if (TOWN) { if (!TOWN.built && area('hq').door) TOWN.build(); TOWN.update(dt); HAZ.update(dt); RIV.update(dt); HOR.update(dt); LAND.update(dt); }
  DOGS.update(dt, { x: S.p.x, z: S.p.z, face: S.p.face, inTruck: S.inTruck || !!(CO && CO.ride), vx: S.veh.x, vz: S.veh.z, speed: Math.hypot(S.p.vx || 0, S.p.vz || 0) });
  if (CO && CO.active) { CO.update(dt); mirrorTick(dt); } else if (herdShared) herdIn(null);
  newT -= dt; if (newT <= 0) { newT = 1; updateSeason(1);
    if (regionAt(S.p.x, S.p.z).id === 'home' && HOME.A) { if (!homeChecked) { homeChecked = true; homeExtras(); } if (S.lodge && LODGE.key !== JSON.stringify([S.trophies.length, S.fishMounts])) buildLodge(); }
    else if (homeChecked) homeChecked = false;
  } else { GP.sat *= 1 + seasonNow.fall * 0.08 - seasonNow.winter * 0.12 + seasonNow.spring * 0.05; }
  if (LODGE.roof) LODGE.roof.visible = !inLodge();
  beaconT -= dt; if (beaconT <= 0) { beaconT = 0.2; updateBeacons(); }
  if (tcamGroup && tcamGroup.userData.r !== regionAt(S.p.x, S.p.z).id) { tcamGroup.userData.r = regionAt(S.p.x, S.p.z).id; placeCamMesh(); }
}

// ============================================================ boot
// ---- smoothing: the Blender models are voxels; at load each model's cube faces are welded into one
// surface and relaxed with Taubin smoothing (shrink-free), then given smooth normals and blended colours.
// Pieces split by tint channel (e.g. head_S + head_H) are smoothed together so their seams stay closed.
function smoothGroup(geos, iters) {
  const key = new Map(), P = [], ids = [];
  for (const g of geos) {
    const p = g.attributes.position, a = new Int32Array(p.count);
    for (let v = 0; v < p.count; v++) {
      const x = p.getX(v), y = p.getY(v), z = p.getZ(v), k = Math.round(x * 2048) + ',' + Math.round(y * 2048) + ',' + Math.round(z * 2048);
      let id = key.get(k); if (id === undefined) { id = P.length / 3; key.set(k, id); P.push(x, y, z); }
      a[v] = id;
    }
    ids.push(a);
  }
  const n = P.length / 3, pos = new Float32Array(P), edges = new Set(), tris = [];
  geos.forEach((g, gi) => {
    const a = ids[gi], ix = g.index ? g.index.array : null, tc = ix ? ix.length / 3 : g.attributes.position.count / 3, T = [];
    for (let t = 0; t < tc; t++) {
      const v0 = a[ix ? ix[t * 3] : t * 3], v1 = a[ix ? ix[t * 3 + 1] : t * 3 + 1], v2 = a[ix ? ix[t * 3 + 2] : t * 3 + 2];
      if (v0 === v1 || v1 === v2 || v0 === v2) continue;
      T.push(v0, v1, v2);
      const L = [[v0, v1], [v1, v2], [v2, v0]].map(([p, q]) => [p, q, Math.hypot(pos[p * 3] - pos[q * 3], pos[p * 3 + 1] - pos[q * 3 + 1], pos[p * 3 + 2] - pos[q * 3 + 2])]);
      const mn = Math.min(L[0][2], L[1][2], L[2][2]);
      for (const [p, q, l] of L) if (l < mn * 1.25) edges.add(p < q ? p * n + q : q * n + p); // quad sides only, not the diagonal
    }
    tris.push(T);
  });
  const deg = new Int32Array(n + 1);
  for (const e of edges) { deg[Math.floor(e / n) + 1]++; deg[e % n + 1]++; }
  for (let v = 0; v < n; v++) deg[v + 1] += deg[v];
  const fill = deg.slice(0, n), nb = new Int32Array(deg[n]);
  for (const e of edges) { const p = Math.floor(e / n), q = e % n; nb[fill[p]++] = q; nb[fill[q]++] = p; }
  const tmp = new Float32Array(n * 3);
  const pass = f => {
    for (let v = 0; v < n; v++) {
      const s0 = deg[v], s1 = deg[v + 1]; if (s1 === s0) { tmp[v * 3] = pos[v * 3]; tmp[v * 3 + 1] = pos[v * 3 + 1]; tmp[v * 3 + 2] = pos[v * 3 + 2]; continue; }
      let x = 0, y = 0, z = 0; for (let k = s0; k < s1; k++) { const q = nb[k]; x += pos[q * 3]; y += pos[q * 3 + 1]; z += pos[q * 3 + 2]; }
      const c = s1 - s0;
      tmp[v * 3] = pos[v * 3] + f * (x / c - pos[v * 3]); tmp[v * 3 + 1] = pos[v * 3 + 1] + f * (y / c - pos[v * 3 + 1]); tmp[v * 3 + 2] = pos[v * 3 + 2] + f * (z / c - pos[v * 3 + 2]);
    }
    pos.set(tmp);
  };
  for (let it = 0; it < iters; it++) { pass(0.55); pass(-0.58); }
  const nrm = new Float32Array(n * 3);
  for (const T of tris) for (let t = 0; t < T.length; t += 3) {
    const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
    const e1x = pos[b] - pos[a], e1y = pos[b + 1] - pos[a + 1], e1z = pos[b + 2] - pos[a + 2], e2x = pos[c] - pos[a], e2y = pos[c + 1] - pos[a + 1], e2z = pos[c + 2] - pos[a + 2];
    const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) { nrm[v] += nx; nrm[v + 1] += ny; nrm[v + 2] += nz; }
  }
  return geos.map((g, gi) => {
    const a = ids[gi], cA = g.attributes.color, remap = new Map(), P2 = [], N2 = [], C2 = [], cnt = [];
    for (let v = 0; v < a.length; v++) {
      const id = a[v]; let r = remap.get(id);
      if (r === undefined) {
        r = remap.size; remap.set(id, r);
        const l = Math.hypot(nrm[id * 3], nrm[id * 3 + 1], nrm[id * 3 + 2]) || 1;
        P2.push(pos[id * 3], pos[id * 3 + 1], pos[id * 3 + 2]); N2.push(nrm[id * 3] / l, nrm[id * 3 + 1] / l, nrm[id * 3 + 2] / l); C2.push(0, 0, 0); cnt.push(0);
      }
      if (cA) { C2[r * 3] += cA.getX(v); C2[r * 3 + 1] += cA.getY(v); C2[r * 3 + 2] += cA.getZ(v); cnt[r]++; }
    }
    for (let r = 0; r < cnt.length; r++) { const c = cnt[r] || 1; C2[r * 3] /= c; C2[r * 3 + 1] /= c; C2[r * 3 + 2] /= c; if (!cA) C2[r * 3] = C2[r * 3 + 1] = C2[r * 3 + 2] = 1; }
    const T = [], ix = g.index ? g.index.array : null, tc = ix ? ix.length / 3 : a.length / 3;
    for (let t = 0; t < tc; t++) {
      const r0 = remap.get(a[ix ? ix[t * 3] : t * 3]), r1 = remap.get(a[ix ? ix[t * 3 + 1] : t * 3 + 1]), r2 = remap.get(a[ix ? ix[t * 3 + 2] : t * 3 + 2]);
      if (r0 !== r1 && r1 !== r2 && r0 !== r2) T.push(r0, r1, r2);
    }
    const ng = new THREE.BufferGeometry();
    ng.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
    ng.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3));
    ng.setAttribute('color', new THREE.Float32BufferAttribute(C2, 3));
    ng.setIndex(T); ng.computeBoundingBox(); ng.computeBoundingSphere();
    return ng;
  });
}
const SMOOTH_ORGANIC = /^(pine|spruce|aspen|juniper|pinyon|snag|stump|log|bush|sage|rabbitbrush|manzanita|cactus|grass|fern|fl_|mushroom|pebbles|rock_|redrock_|hoodoo|arch|deer|doe|elk|bighorn|fish|cairn|campfire)/;
const SMOOTH_CHAR = /^(arm|top|leg|boot|hat|hair|beard|head|pack|bandana|glasses)_/; // the old voxel outfit pieces: no longer used
function smoothModels() {
  const groups = new Map();
  for (const name of Object.keys(M)) {
    const base = name.replace(/_(P|Q|S|H|E|t|a|paint|trim)$/, '');
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push(name);
  }
  for (const [base, names] of groups) {
    if (SMOOTH_CHAR.test(base + '_') || SMOOTH_CHAR.test(names[0]) || base === 'hiker') continue;
    const it = SMOOTH_ORGANIC.test(base) ? (/^(rock|redrock|hoodoo|pebbles|arch)/.test(base) ? 8 : 6) : SMOOTH_CHAR.test(base + '_') || SMOOTH_CHAR.test(names[0]) ? 10 : /^(wheel|tent|rifle|rod)/.test(base) ? 3 : 2;
    const out = smoothGroup(names.map(nm => M[nm]), it);
    names.forEach((nm, k) => { M[nm] = out[k]; });
  }
}
async function loadAssets() {
  const bar = $('loadbar').firstElementChild, txt = $('loadtxt');
  const res = await fetch('assets.json');
  if (!res.ok) throw new Error('assets.json: HTTP ' + res.status);
  const total = +res.headers.get('Content-Length') || 0;
  const reader = res.body && res.body.getReader ? res.body.getReader() : null; const chunksIn = []; let got = 0;
  if (!reader) { const ab = new Uint8Array(await res.arrayBuffer()); chunksIn.push(ab); got = ab.length; }
  else for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    chunksIn.push(value); got += value.length;
    bar.style.width = (total ? got / total * 100 : Math.min(95, got / 32000)) + '%';
    txt.textContent = `Loading Blender models… ${(got / 1048576).toFixed(1)} MB`;
  }
  const buf = new Uint8Array(got); let o = 0; for (const p of chunksIn) { buf.set(p, o); o += p.length; }
  const text = new TextDecoder().decode(buf);
  const { glb, json } = gltfJsonToGlb(text);
  const ex = json.extras; RIGS = ex.rigs; CHARJ = ex.char;
  for (const id in RIGS) { const k = RIG_K[id] || 1, R = RIGS[id]; R.wheels = R.wheels.map(w => w.map(v => v * k)); for (const m in R.mounts) R.mounts[m] = R.mounts[m].map(v => v * k); R.width *= k; R.k = k; }
  const gltf = await new GLTFLoader().parseAsync(glb, '');
  gltf.scene.traverse(n => { if (n.isMesh) { const g = n.geometry; if (g.attributes.color_1) g.deleteAttribute('color_1'); g.computeBoundingBox(); M[n.name] = g; } });
  for (const id in RIGS) for (const part of ['_paint', '_trim']) if (M[id + part]) { M[id + part].scale(RIG_K[id] || 1, RIG_K[id] || 1, RIG_K[id] || 1); M[id + part].computeBoundingBox(); }
  const stripAntlers = (g, cut) => {
    const p = g.attributes.position, keep = [], idx = g.index ? g.index.array : null, tris = idx ? idx.length / 3 : p.count / 3;
    for (let t = 0; t < tris; t++) { const a = idx ? idx[t * 3] : t * 3, b = idx ? idx[t * 3 + 1] : t * 3 + 1, c = idx ? idx[t * 3 + 2] : t * 3 + 2; if (Math.min(p.getY(a), p.getY(b), p.getY(c)) < cut) keep.push(a, b, c); }
    const ng = g.clone(); ng.setIndex(keep); return ng;
  };
  M.doe = stripAntlers(M.deer, 17 * 0.12 - 0.01);
  M.elk_cow = stripAntlers(M.elk, 17 * 0.12 - 0.01);
  txt.textContent = 'Loading the people…';
  await loadHuman('human.json');
  txt.textContent = 'Smoothing the models…';
  await new Promise(r => setTimeout(r, 0));
  smoothModels();
  txt.textContent = 'Rolling the rigs out of the shop…';
  await loadCars();
  txt.textContent = 'Building the backcountry…';
  await new Promise(r => setTimeout(r, 30));
}
const CAR_MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
let HOME_META = null;
async function loadCars() {
  const res = await fetch('cars.json'); if (!res.ok) throw new Error('cars.json: HTTP ' + res.status);
  const { glb, json } = gltfJsonToGlb(await res.text());
  RIGS = json.extras.rigs; HOME_META = json.extras.home;
  const gltf = await new GLTFLoader().parseAsync(glb, '');
  // Blender ships these without normals (a third of the size); crease them here: smooth curves, crisp panel edges.
  gltf.scene.traverse(n => { if (n.isMesh) { let g = n.geometry; if (g.attributes.color_1) g.deleteAttribute('color_1'); g = toCreasedNormals(g, /^wheel/.test(n.name) ? 0.9 : 0.55); g.computeBoundingBox(); g.userData.car = 1; M[n.name] = g; } });
}
async function boot(hotData) {
  try { await loadAssets(); }
  catch (e) { $('loadtxt').textContent = 'Could not load the 3D models (' + (e && e.message || e) + '). Check your connection and reload.'; console.error(e); return; }
  buildWorldObjects();
  initWildlife();
  const fromHot = hotData && hotData.S && hotData.S.v ? hotData.S : null;
  const saved = fromHot || loadSave();
  applyState(saved || newState());
  streamChunks(area('hq').x, area('hq').z, true);
  $('loading').hidden = true; $('tbtnrow').hidden = false;
  $('bContinue').hidden = !saved;
  $('bContSub').textContent = `Day ${S.day} · ${money(S.cash)}`;
  if (fromHot && hotData.playing) startPlaying();
  requestAnimationFrame(t => { last = t; tick(t); });
}
function startPlaying() {
  audioInit();
  $('title').hidden = true; $('hud').hidden = false; playing = true;
  streamChunks(S.p.x, S.p.z, true);
  S.p.y = groundAt(S.p.x, S.p.z);
  renderHotbar();
  if (!S.found.hq) toast(I.mode === 'touch' ? 'Left thumb moves, drag the right side to look. Tap Act by the truck to drive.' : I.mode === 'pad' ? 'A to interact, RT to use your tool, LB/RB to switch.' : 'Click to look around. WASD to walk, E to interact, 1–5 for tools, M for the map.');
}
$('bNew').addEventListener('click', () => { const look = S.look; if (loadSave()) resetGame(); S.look = look; buildCharacter(look); openCreator('new'); });
$('bContinue').addEventListener('click', startPlaying);
$('bChar').addEventListener('click', () => openCreator('title'));
$('bSet').addEventListener('click', () => openPanel('settings'));
$('pchar').addEventListener('click', () => { $('panel').hidden = true; openCreator('pause'); });
$('pquit').addEventListener('click', () => { save(); showTitle(); });
$('pworld').addEventListener('click', () => openWorld());
$('mworld').addEventListener('click', e => { e.stopPropagation(); openWorld(); });
$('bFull').addEventListener('click', () => { const el = document.documentElement; try { const p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el); if (p && p.catch) p.catch(() => toast('Fullscreen is not available here.')); } catch (e) {} });
addEventListener('beforeunload', () => { if (playing) save(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden && playing) save();
  // stop the sound engine while the game is in the background (the screen is off or another app is open)
  if (AC) { if (document.hidden) AC.suspend().catch(() => {}); else AC.resume().catch(() => {}); }
  PERF.lastDraw = 0; last = performance.now();
});

const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S: snapshot(), playing }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data ?? {});
window.__bc = { camObj: () => camera, pick: (x, y) => { const rc = new THREE.Raycaster(); rc.setFromCamera(new THREE.Vector2(x, y), camera); const h = rc.intersectObjects(scene.children, true).find(q => q.object.isMesh && q.object.visible && q.distance > 0.2); if (!h) return null; const o = h.object, inst = INST && Object.keys(INST).find(k => INST[k] === o); return { d: +h.distance.toFixed(1), inst, name: o.name, type: o.type, parent: o.parent && (o.parent.name || o.parent.type), mat: o.material && o.material.type }; }, blds: () => BLDS, isoCam, gear: () => GEARO, perf: () => PERF, settings, V3: (x, y, z) => new THREE.Vector3(x, y, z), HUNTFX, TRACK, driveT, eng: () => eng, GP, cam: d => { camDbg = d; }, pitch: v => { S.isoPitch = v; }, look: o => { Object.assign(S.look, o); buildCharacter(S.look); renderCreator(); }, crView: a => { if (creator) { creator.yaw = S.camYaw + a; crYaw.v = creator.yaw; } }, tp: (x, z) => { S.p.x = x; S.p.z = z; S.p.y = groundAt(x, z); streamChunks(x, z, true); }, setFlood: v => { flood = v; }, swim: () => swimming, forest, clutterAt, roadAt, ROADS, snowStatic, cellBiome, INST, sceneryAt, S: () => S, M, AREAS, REGIONS, groundAt, surfaceAt, animals, chunks, wx, biome, VR, DEF, rig: () => rig, cfg, buildRig, regionAt, hitAnimal, puncture, decals, sfx, audioInit, AC: () => AC, openShop, closeShop, shopSetCat, shopPick, shopBuy, shopColor, shopRig, shop, HOME, homeTrophies, homeParked, interactions: () => interactions().map(o => o.label), toggleView, aimState, OPTICS, fp: () => fpView, I, ragdoll: (x, y, z, sx, sy, sz) => ragdoll(new THREE.Vector3(x, y, z), new THREE.Vector3(sx || 0, sy || 0, sz || 0)), ragOn, HUMAN: () => HUMAN, CL, findCliff, startClimb, cliffAhead, climbFall, startRappel, bungee, dropAhead, travel: id => { S.cash += 1000; travelTo(REGIONS.find(r => r.id === id)); }, MG: () => MG, FA: () => FA, FSP, camera, buildFire, GUNS, shoot, equip: id => { if (!S.guns.own.includes(id)) S.guns.own.push(id); equipGun(id, true); }, renderer, scene, heavy: () => { const out = {}; scene.traverseVisible(o => { if (!o.isMesh && !o.isInstancedMesh) return; const g = o.geometry, t = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1), k = o.name || (o.isInstancedMesh ? 'inst' : o.isSkinnedMesh ? 'skinned' : 'mesh') + ':' + (o.parent && o.parent.name || ''); out[k] = (out[k] || 0) + t; }); return Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + Math.round(v / 1000) + 'k'); }, INSTN: () => Object.fromEntries(Object.entries(INST).filter(([k, v]) => v.count).map(([k, v]) => [k, v.count])), addMesh: (k, x, z, s) => { const m = new THREE.Mesh(M[k], MAT); m.scale.setScalar(s || 1); m.position.set(x, groundAt(x, z), z); scene.add(m); return m.uuid; }, harvestFauna, fishFight, panFor, lightFire, tyreGame, misfireGame, gameCall: () => gameCall(callFor()),
  CAR: () => CAR, SV: () => SV, DOGS: () => DOGS, PH: () => PH, CO: () => CO, LODGE, KENNEL, iceAt, cal, seasonW, homeExtras, buildLodge, newTick: () => 0, setDay: d => { S.day = d; updateSeason(0); }, stageCapture, grabFrame, JOBX, deter, landFish, herdIn, peerHit, PINGS, PHN: () => PHN, phoneSignal, TOWN: () => TOWN, dismountAll, HAZ: () => HAZ, RIV: () => RIV, HOR: () => HOR, LAND: () => LAND, DLG: () => DLG, spawnTrophy, passTime, area, openPanel, openMap, openWorld, closePanels, toast, showCard, showBanner, setTool, NAV: () => NAV };
}
