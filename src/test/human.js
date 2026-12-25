const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + e.stack));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  const t0 = Date.now();
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  console.log('loaded', Date.now() - t0);
  await pg.click('#bNew'); await pg.waitForTimeout(2500);
  await pg.screenshot({ path: OUT + '/h_front.png' });
  for (const [i, r] of [[1, 2], [2, 2]]) { await pg.click(`[data-r="1"]`); await pg.click(`[data-r="1"]`); await pg.waitForTimeout(1200); await pg.screenshot({ path: OUT + `/h_rot${i}.png` }); }
  const looks = (process.argv[2] || '').split(';').filter(Boolean);
  let n = 0;
  for (const lk of looks) {
    await pg.evaluate(o => { const L = __bc.S().look; Object.assign(L, JSON.parse(o)); document.querySelector('#crRand') && 0; }, lk);
    await pg.click('[data-crtab="body"]');
    await pg.evaluate(() => document.querySelector('[data-k="build"][data-v="1"]').click());
    await pg.waitForTimeout(2000);
    await pg.screenshot({ path: OUT + `/h_look${n++}.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
