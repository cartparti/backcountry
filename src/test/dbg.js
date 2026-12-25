const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 800, height: 500 } });
  pg.on('pageerror', e => console.log('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1000); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1000); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(2000 + 2500);
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = 60; S.p.z = -50; });
  for (let i = 0; i < 5; i++) { await pg.waitForTimeout(400); console.log(await pg.evaluate(() => JSON.stringify({ y: __bc.S().p.y, g: __bc.groundAt(60, -50), s: __bc.surfaceAt(60, -50), swim: __bc.swim() }))); }
  await b.close();
})();
