const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + e.stack));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/f_body.png' });
  const looks = JSON.parse(process.argv[2] || '[{}]');
  let n = 0;
  for (const lk of looks) {
    await pg.evaluate(o => { Object.assign(__bc.S().look, o); }, lk);
    await pg.click('[data-crtab="hair"]'); // re-renders and rebuilds via a chip click below
    await pg.evaluate(() => { const c = document.querySelector('#crBody [data-k="hairC"].on') || document.querySelector('#crBody [data-k="hairC"]'); c.click(); });
    await pg.waitForTimeout(2200);
    await pg.screenshot({ path: OUT + `/f_${n}.png` });
    await pg.click('[data-r="1"]'); await pg.click('[data-r="1"]'); await pg.waitForTimeout(1300);
    await pg.screenshot({ path: OUT + `/f_${n}s.png` });
    await pg.click('[data-r="-1"]'); await pg.click('[data-r="-1"]');
    n++;
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
