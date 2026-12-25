// kit.js: a new save's starter kit step: pick a truck and a rifle, check they are what you start with. usage: node kit.js <outdir> [mobile]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const mob = process.argv[3] === 'mobile';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(mob ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200);
  const t1 = await pg.textContent('#crDone'); await pg.click('#crDone'); await pg.waitForTimeout(600);
  const cards = await pg.$$eval('.kit', e => e.length);
  await pg.screenshot({ path: path.join(OUT, `kit_${mob ? 'mobile' : 'pc'}.png`) });
  // back and forward again keeps the step working
  await pg.click('#crRand'); await pg.waitForTimeout(300); const backOk = await pg.$$eval('.kit', e => e.length) === 0;
  await pg.click('#crDone'); await pg.waitForTimeout(300);
  await pg.click('.kit[data-id="juniper"]'); await pg.click('.kit[data-id="l3030"]'); await pg.waitForTimeout(200);
  const t2 = await pg.textContent('#crDone'); await pg.click('#crDone'); await pg.waitForTimeout(4000);
  const st = await pg.evaluate(() => { const S = __bc.S(); return { rig: S.garage.active, owned: Object.keys(S.garage.owned), guns: S.guns }; });
  console.log(JSON.stringify({ t1, cards, backOk, t2, st }));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
