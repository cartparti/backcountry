const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(2500 + 2500);
  // swim in the reservoir
  await pg.evaluate(() => { const S = __bc.S(); S.time = 11; S.p.x = 60; S.p.z = -50; S.camYaw = 0.8; });
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW');
  await pg.waitForTimeout(300);
  console.log('swim', await pg.evaluate(() => ({ swim: __bc.swim(), y: __bc.S().p.y, warm: __bc.S().warmth, soaked: __bc.S().soaked })));
  await pg.screenshot({ path: OUT + '/p_swim.png' });
  // rig into the shallows
  await pg.evaluate(() => { const S = __bc.S(); S.veh.x = 40; S.veh.z = -36; S.veh.h = Math.atan2(64 - 40, -58 + 36); S.inTruck = true; S.p.x = 40; S.p.z = -36; });
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(3000);
  await pg.screenshot({ path: OUT + '/p_ford.png' });
  await pg.keyboard.up('KeyW');
  console.log('ford', await pg.evaluate(() => ({ surf: __bc.VR.surf, status: __bc.VR.status, vf: __bc.VR.vf })));
  // desert flash flood in a storm
  await pg.evaluate(() => { const S = __bc.S(); S.inTruck = false; S.p.x = 200; S.p.z = 140; S.veh.x = 205; S.veh.z = 140; S.wx = { type: 'storm', t: 300 }; S.wet = 0.9; __bc.setFlood(0.8); S.time = 15; });
  await pg.waitForTimeout(5000);
  await pg.screenshot({ path: OUT + '/p_flood.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
