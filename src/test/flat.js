// Puncture a tyre, check the rig drags and pulls, then change the spare at the roadside.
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
  await pg.evaluate(() => { __bc.puncture(1); });
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 3; S.p.z = S.veh.z; __bc.cam(9); });
  await pg.waitForTimeout(2500);
  console.log('flat:', await pg.evaluate(() => __bc.cfg().flat), '| prompt:', await pg.evaluate(() => document.getElementById('prompt').innerText));
  await pg.screenshot({ path: OUT + '/f_flat.png' });
  await pg.keyboard.press('KeyE'); await pg.waitForTimeout(1500);
  console.log('after:', await pg.evaluate(() => [__bc.cfg().flat, __bc.cfg().spares]));
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
