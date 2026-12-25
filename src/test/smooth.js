const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); });
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  const t0 = Date.now();
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  console.log('loaded in', Date.now() - t0);
  await pg.screenshot({ path: OUT + '/s_title.png' });
  await pg.click('#bNew'); await pg.waitForTimeout(2000);
  await pg.screenshot({ path: OUT + '/s_creator.png' });
  await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.click('#wGo'); await pg.waitForTimeout(5000);
  await pg.evaluate(() => { __bc.S().time = 11; });
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/s_basin.png' });
  for (const reg of (process.argv[2] || 'wasatch,redcanyon').split(',')) {
    await pg.evaluate(() => document.getElementById('pworld').click());
    await pg.waitForTimeout(800);
    await pg.click(`[data-reg="${reg}"]`); await pg.click('#wGo'); await pg.waitForTimeout(6000);
    await pg.evaluate(() => { __bc.S().time = 13; });
    await pg.waitForTimeout(1500);
    await pg.screenshot({ path: OUT + `/s_${reg}.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
