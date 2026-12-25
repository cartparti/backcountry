// Cedar Hollow: a new game starts at home. Yard overview, inside the cabin (roof off), trophy wall, the garage, the gate.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(5000);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
  const where = () => pg.evaluate(() => { const S = __bc.S(); return { region: __bc.regionAt(S.p.x, S.p.z).id, p: [Math.round(S.p.x), Math.round(S.p.z)], prompts: __bc.interactions() }; });
  console.log('start', JSON.stringify(await where()));
  await pg.evaluate(() => { const S = __bc.S(); S.time = 12; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.cash = 50000;
    S.garage.owned.trailrunner = JSON.parse(JSON.stringify(S.garage.owned.ridgeback)); S.garage.owned.trailrunner.paint = '#4d6152';
    S.garage.owned.gwagen = JSON.parse(JSON.stringify(S.garage.owned.ridgeback)); S.garage.owned.gwagen.paint = '#4a5340'; __bc.homeParked();
    S.trophies = [{ kind: 'elk', score: 352, title: '6×6 bull elk', grade: 'Trophy class', q: 0.8, day: 3, region: 'Elkhorn High Country' }, { kind: 'deer', score: 171, title: '4×4 mule deer buck', grade: 'Trophy class', q: 0.6, day: 2, region: 'Juniper Basin' }, { kind: 'bighorn', score: 183, title: '38-inch bighorn ram', grade: 'Record book', q: 0.9, day: 5, region: 'Red Canyon Country' }];
    __bc.homeTrophies(); __bc.cam(40); __bc.pitch(-0.7); });
  await pg.waitForTimeout(2500); await pg.screenshot({ path: OUT + '/home_yard.png' });
  await pg.evaluate(() => { __bc.cam(0); __bc.pitch(-0.86); const H = __bc.HOME; const S = __bc.S(); S.p.x = H.at.x; S.p.z = H.at.z + 0.6; });
  await pg.waitForTimeout(2500); await pg.screenshot({ path: OUT + '/home_inside.png' });
  console.log('inside', JSON.stringify(await where()));
  await pg.evaluate(() => { const H = __bc.HOME; const S = __bc.S(); S.p.x = H.at.x; S.p.z = H.at.z - 1.6; S.camYaw = 0; __bc.cam(7); __bc.pitch(-0.35); });
  await pg.waitForTimeout(2000); await pg.screenshot({ path: OUT + '/home_trophies.png' });
  console.log('fire', JSON.stringify(await where()));
  await pg.evaluate(() => { __bc.cam(0); __bc.pitch(-0.86); const S = __bc.S(); const H = __bc.HOME, F = __bc.HOME; S.p.x = H.at.x - 3.75; S.p.z = H.at.z - 2.1; });
  await pg.waitForTimeout(800); console.log('bed', JSON.stringify(await where()));
  await pg.evaluate(() => { const A = __bc.AREAS.find(a => a.id === 'home'); const S = __bc.S(); S.p.x = A.gdoor.x; S.p.z = A.gdoor.z; });
  await pg.waitForTimeout(800); console.log('garage', JSON.stringify(await where()));
  await pg.evaluate(() => { const A = __bc.AREAS.find(a => a.id === 'home_gate'); __bc.tp(A.x, A.z + 2); });
  await pg.waitForTimeout(2000); console.log('gate', JSON.stringify(await where())); await pg.screenshot({ path: OUT + '/home_gate.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
