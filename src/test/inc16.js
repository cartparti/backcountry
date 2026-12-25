const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | '))); pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(4500);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; });
  const ev = (f, a) => pg.evaluate(f, a);
  const shot = async n => { await pg.waitForTimeout(400); await pg.screenshot({ path: out + '/' + n + '.png' }); };
  console.log('career', await ev(() => { const C = __bc.CAR(); return { date: C.dateStr(), permits: C.C.permits, tags: C.C.tags.map(t => t.id), deer: C.status('deer', 'm', 'basin').label, doe: C.status('deer', 'f', 'basin').label, bear: C.status('bear', null, 'wasatch').label, wolf: C.status('wolf', null, 'wasatch').label }; }));
  console.log('hud', await ev(() => ({ day: document.getElementById('day').textContent, wx: document.getElementById('wx').textContent, hp: document.getElementById('hp').firstElementChild.style.width })));
  // ranger board at the HQ door
  await ev(() => { const S = __bc.S(), A = __bc.AREAS.find(a => a.id === 'hq'); S.p.x = A.door.x; S.p.z = A.door.z; S.cash = 5000; });
  await pg.waitForTimeout(600);
  console.log('interactions', await ev(() => __bc.interactions()));
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(300); await pg.click('#ptabs [data-tab="ranger"]'); await pg.waitForTimeout(300);
  await shot('r_ranger');
  const nb = await ev(() => document.querySelectorAll('[data-jtake]').length); console.log('board jobs', nb);
  for (let i = 0; i < Math.min(3, nb); i++) { await pg.click('[data-jtake]'); await pg.waitForTimeout(150); }
  await pg.click('[data-perm="upland"]'); await pg.click('[data-tag="elk_m"]'); await pg.click('[data-apply="moose"]');
  console.log('jobs', await ev(() => __bc.CAR().C.jobs.map(j => j.type + ':' + j.title)), 'permits', await ev(() => __bc.CAR().C.permits));
  await shot('r_ranger2');
  await pg.click('#ptabs [data-tab="skills"]'); await shot('r_skills');
  await pg.click('#ptabs [data-tab="records"]'); await shot('r_records');
  await pg.click('#ptabs [data-tab="trade"]'); await pg.waitForTimeout(200);
  for (const id of ['aid', 'filter', 'spray', 'tcam', 'canteen']) await pg.click(`[data-out="${id}"]`);
  console.log('inv', await ev(() => { const v = __bc.S().inv; return { aid: v.firstaid, filter: v.filter, spray: v.spray, tcam: v.tcam, water: v.water }; }));
  await pg.click('#ptabs [data-tab="pack"]'); await shot('r_pack');
  await pg.click('#pclose'); await pg.waitForTimeout(300);
  // survival: injuries, treat
  console.log('body0', await ev(() => JSON.stringify(__bc.S().body)));
  await ev(() => { __bc.SV().hurt('cut', 1, 'test'); __bc.SV().hurt('sprain', 1); __bc.S().body.water = 15; });
  await pg.waitForTimeout(1500); await shot('r_hurt');
  console.log('chips', await ev(() => document.getElementById('chips').textContent), 'fx', await ev(() => JSON.stringify(__bc.SV().fx)));
  await ev(() => __bc.SV().treat()); await pg.keyboard.press('KeyF'); await pg.waitForTimeout(300);
  console.log('after treat', await ev(() => JSON.stringify(__bc.S().body)), 'canteen', await ev(() => __bc.S().inv.water));
  // illegal kill: doe without tag
  const kill = await ev(() => { const S = __bc.S(); const a = __bc.animals.find(x => !x.buck && x.state !== 'dead') || __bc.animals[0]; if (!a) return 'no animals'; const before = S.cash; __bc.hitAnimal(a, { x: a.x, y: a.mesh.position.y + 1, z: a.z }, 80); return { kind: a.kind, buck: a.buck, state: a.state, legal: a.legal, fine: before - S.cash }; });
  console.log('kill', kill);
  // dog
  await ev(() => { const S = __bc.S(); S.cash += 3000; __bc.DOGS().buy('gsp', 'Sadie'); });
  await pg.waitForTimeout(2500);
  console.log('dog', await ev(() => { const d = __bc.DOGS(); return { on: !!d.a, state: d.state, x: d.a && +(d.a.x - __bc.S().p.x).toFixed(1), z: d.a && +(d.a.z - __bc.S().p.z).toFixed(1) }; }));
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(500);
  console.log('dog follow', await ev(() => { const d = __bc.DOGS(); return { state: d.state, dist: +Math.hypot(d.a.x - __bc.S().p.x, d.a.z - __bc.S().p.z).toFixed(1) }; }));
  await ev(() => { const S = __bc.S(); S.camYaw = S.p.face + Math.PI + 0.6; });
  await shot('r_dog');
  // predators: grizzly on a carcass
  await ev(() => { const S = __bc.S(), FA = __bc.FA(); const c = FA.addCarcass({ x: S.p.x + 25, z: S.p.z, big: true }); c.t = 999; const g = FA.spawnAt('grizzly', S.p.x + 24, S.p.z + 1); g.feed = c; g.state = 'goto'; g.t = 999; const w = FA.spawnAt('wolf', S.p.x - 15, S.p.z + 6); });
  await pg.waitForTimeout(3000);
  console.log('grizzly', await ev(() => { const g = __bc.FA().list.find(a => a.sp.id === 'grizzly'); return g && { state: g.state, d: +Math.hypot(g.x - __bc.S().p.x, g.z - __bc.S().p.z).toFixed(1) }; }));
  await pg.keyboard.press('KeyY'); await pg.waitForTimeout(800);
  console.log('after yell', await ev(() => __bc.FA().list.filter(a => ['grizzly', 'wolf'].includes(a.sp.id)).map(a => a.sp.id + ':' + a.state)));
  await shot('r_pred');
  // night eyeshine
  await ev(() => { const S = __bc.S(); S.time = 23; S.torch = true; const w = __bc.FA().spawnAt('cougar', S.p.x + Math.sin(S.p.face) * 18, S.p.z + Math.cos(S.p.face) * 18); w.state = 'idle'; });
  await pg.waitForTimeout(1500); await shot('r_night');
  console.log('eyes', await ev(() => __bc.FA().list.filter(a => a.eyes).map(a => a.sp.id + ':' + a.eyes.visible)));
  await ev(() => { __bc.S().time = 10; });
  // photo mode
  await pg.keyboard.press('KeyP'); await pg.waitForTimeout(800); await shot('r_photo');
  await pg.click('#photoui [data-p="filter"]'); await pg.click('#photoui [data-p="shoot"]'); await pg.waitForTimeout(1200);
  await pg.click('#photoui [data-p="close"]'); await pg.waitForTimeout(300);
  // trail cam
  await ev(() => { __bc.PH().placeCam(); const c = __bc.S().tcams[0]; c.last -= 60; });
  await ev(() => __bc.PH().check(__bc.S().tcams[0]));
  await pg.waitForTimeout(3000);
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(300); await pg.click('#ptabs [data-tab="album"]'); await pg.waitForTimeout(1500); await shot('r_album');
  console.log('album', await ev(() => document.querySelectorAll('.album figure').length), 'photo', await ev(() => JSON.stringify(__bc.S().photo)));
  await pg.click('#ptabs [data-tab="friends"]'); await shot('r_friends');
  await pg.click('#pclose'); await pg.waitForTimeout(300);
  // seasons: jump to January
  await ev(() => __bc.setDay(17)); await pg.waitForTimeout(2500);
  console.log('winter', await ev(() => ({ date: __bc.CAR().dateStr(), ice: __bc.iceAt(__bc.LODGE.x || 0, 0), w: __bc.cal(__bc.S().day).season, deer: __bc.CAR().status('deer', 'm', 'basin').label, bearW: __bc.seasonW(__bc.FSP.bear, 'wasatch') })));
  await shot('r_winter');
  // home: lodge + kennel
  await ev(() => { __bc.setDay(5); __bc.travel('home'); }); await pg.waitForTimeout(5000);
  await ev(() => { const S = __bc.S(); S.trophies.push({ kind: 'elk', day: 3, region: 'x', q: 0.9, score: 370, title: '7×7 bull elk', grade: 'Record book' }, { kind: 'bear', day: 3, region: 'x', q: 0.8, score: 21, title: 'Black bear', grade: 'Record book' }, { kind: 'deer', day: 3, region: 'x', q: 0.5, score: 165, title: '4×4 mule deer buck', grade: 'Trophy class' }); S.fishMounts = { cutthroat: 2.1, pike: 8.4 }; S.cash += 3000; S.lodge = { day: 1 }; __bc.homeExtras(); __bc.buildLodge(); const L = __bc.LODGE; S.p.x = L.x; S.p.z = L.z + L.d / 2 + 4; S.camYaw = Math.PI * 0.9; });
  await pg.waitForTimeout(2500); await shot('r_lodge_out');
  await ev(() => { const S = __bc.S(), L = __bc.LODGE; S.p.x = L.x; S.p.z = L.z + 1; });
  await pg.waitForTimeout(2000); await shot('r_lodge_in');
  console.log('lodge', await ev(() => ({ mounts: __bc.LODGE.mounts.length, inter: __bc.interactions() })));
  // expedition
  await ev(() => { __bc.S().p.x = __bc.LODGE.x + 20; });
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(300); await pg.click('#ptabs [data-tab="ranger"]'); await pg.waitForTimeout(300);
  const xs = await ev(() => !!document.querySelector('[data-xstart="shakedown"]:not([disabled])')); console.log('exp startable', xs);
  if (xs) await pg.click('[data-xstart="shakedown"]'); await pg.waitForTimeout(500);
  console.log('exp', await ev(() => { const X = __bc.CAR().C.exp; return X && { n: X.pts.length, i: X.i }; }));
  await shot('r_exp');
  console.log('errors', errs.length ? errs.slice(0, 12) : 'none');
  await b.close();
})();
