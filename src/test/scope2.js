// View button, binoculars and scopes: screenshots of each optic, first person on foot and in the driver's seat.
const { chromium } = require('playwright');
const path = require('path');
const OUT = process.argv[2] || '/tmp/claude-0/s/941083480021/scratchpad'; require('fs').mkdirSync(OUT, { recursive: true }); const PORT = process.argv[3] || 8123;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 }, serviceWorkers: 'block' });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto(`http://localhost:${PORT}/index.html`);
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.evaluate(() => navigator.serviceWorker && navigator.serviceWorker.getRegistrations().then(r => r.forEach(x => x.unregister()))); await pg.waitForTimeout(3000);
  await pg.evaluate(() => __bc.travel('wasatch')); await pg.waitForTimeout(6000);
  await pg.evaluate((H) => { const S = __bc.S(); S.time = H; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.cash = 9000; }, +(process.argv[4] || 12));
  // first person on foot
  await pg.keyboard.press('KeyV'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { const S = __bc.S(); S.camPitch = -0.05; });
  await pg.waitForTimeout(800); await pg.screenshot({ path: OUT + '/opt_fp.png' });
  console.log('fp', await pg.evaluate(() => __bc.fp()));
  // put an elk in front, 120 m away
  await pg.evaluate(() => { const S = __bc.S(); const a = __bc.spawnAnimal ? null : null; });
  const shot = async (name) => { await pg.evaluate(() => { __bc.S().camPitch = -0.04; }); await pg.mouse.move(550, 350); await pg.mouse.down({ button: 'right' }); await pg.waitForTimeout(1400); await pg.screenshot({ path: OUT + '/opt_' + name + '.png' }); const t = await pg.evaluate(() => [__bc.S().camPitch.toFixed(2), __bc.aimState(), document.getElementById('optic').getAttribute('class'), document.getElementById('rangeui').textContent]); await pg.mouse.up({ button: 'right' }); console.log(name, JSON.stringify(t)); };
  await pg.keyboard.press('Digit1'); await shot('binos8');
  await pg.keyboard.press('Digit2'); await shot('scope4');
  for (const id of ['iron', 's416', 'brf']) await pg.evaluate(id => { const S = __bc.S(); S.optics.own[id] = 1; S.optics[__bc.OPTICS[id].kind] = id; S.optics.zi[id] = __bc.OPTICS[id].z.length - 1; }, id);
  await shot('s416');
  await pg.keyboard.press('Digit1'); await shot('brf');
  await pg.evaluate(() => { const S = __bc.S(); S.optics.scope = 'iron'; }); await pg.keyboard.press('Digit2'); await shot('iron');
  // driver's seat
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2; S.p.z = S.veh.z; });
  await pg.waitForTimeout(500); await pg.keyboard.press('KeyE'); await pg.waitForTimeout(800);
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(600);
  await pg.screenshot({ path: OUT + '/opt_cab.png' }); console.log('inTruck', await pg.evaluate(() => __bc.S().inTruck));
  await pg.keyboard.press('KeyV'); await pg.waitForTimeout(1200); await pg.screenshot({ path: OUT + '/opt_back.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
