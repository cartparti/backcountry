// Walk, run and aim with a close camera, to check the skinned human's motion in the world.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1200); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(3000 + 2500);
  await pg.evaluate(() => { __bc.cam(7); const S = __bc.S(); S.time = 13; });
  await pg.waitForTimeout(1500); await pg.screenshot({ path: OUT + '/m_idle.png' });
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(1300); await pg.screenshot({ path: OUT + '/m_walk.png' });
  await pg.keyboard.down('ShiftLeft'); await pg.waitForTimeout(1300); await pg.screenshot({ path: OUT + '/m_run.png' });
  await pg.keyboard.up('ShiftLeft'); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(800);
  await pg.keyboard.press('Digit2'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const ev = new MouseEvent('mousedown', { button: 2, bubbles: true }); document.querySelector('canvas').dispatchEvent(ev); });
  await pg.mouse.move(550, 350); await pg.mouse.down({ button: 'right' }); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/m_aim.png' });
  await pg.mouse.up({ button: 'right' });
  // next to the truck
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 3.2; S.p.z = S.veh.z + 1; __bc.cam(13); });
  await pg.waitForTimeout(2000); await pg.screenshot({ path: OUT + '/m_truck.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
