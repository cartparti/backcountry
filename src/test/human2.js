// Character close-ups: sets a look through the creator, then shoots the head (front, side, back) and the whole body.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + e.stack));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200);
  const looks = JSON.parse(process.argv[2] || '[{}]'), views = (process.argv[3] || 'body,head,side').split(',');
  let n = 0;
  for (const lk of looks) {
    const t0 = Date.now();
    await pg.evaluate(o => __bc.look(o), lk);
    const ms = Date.now() - t0;
    for (const v of views) {
      if (v === 'body') { await pg.click('[data-crtab="body"]'); await pg.evaluate(() => __bc.crView(0)); }
      else { await pg.click('[data-crtab="hair"]'); await pg.evaluate(a => __bc.crView(a), v === 'side' ? Math.PI / 2 : v === 'back' ? Math.PI : v === 'q' ? 0.6 : 0); }
      await pg.waitForTimeout(1400);
      await pg.screenshot({ path: OUT + `/h${n}_${v}.png`, clip: v === 'body' ? { x: 0, y: 0, width: 820, height: 800 } : { x: 180, y: 150, width: 500, height: 500 } });
    }
    console.log('look', n, 'build ms', ms);
    n++;
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
