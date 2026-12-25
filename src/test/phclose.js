// phclose.js: the phone's close button and tap-outside, on touch screens (landscape and portrait). usage: node phclose.js <outdir>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [tag, vp] of [['land', { width: 844, height: 390 }], ['port', { width: 390, height: 844 }], ['small', { width: 667, height: 375 }]]) {
    const pg = await b.newPage({ viewport: vp, hasTouch: true, isMobile: true }); const errs = [];
    pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
    await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
    await pg.tap('#bNew'); await pg.waitForTimeout(1200); await pg.tap('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.tap('#crDone'); await pg.waitForTimeout(4000);
    await pg.evaluate(() => { __bc.MG().auto = true; });
    const on = () => pg.evaluate(() => document.body.classList.contains('phoneon'));
    const r = {};
    await pg.evaluate(() => __bc.PHN().open('home')); await pg.waitForTimeout(700);
    await pg.screenshot({ path: path.join(OUT, `ph_${tag}.png`) });
    const bx = await pg.$eval('.ph-x', e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
    r.xInView = bx[0] >= 0 && bx[1] >= 0 && bx[0] + bx[2] <= innerWidthOf(vp) && bx[1] + bx[3] <= vp.height; r.xBox = bx;
    await pg.tap('.ph-x'); await pg.waitForTimeout(500); r.xCloses = !(await on());
    await pg.evaluate(() => __bc.PHN().open('map')); await pg.waitForTimeout(600);
    await pg.tap('.ph-x'); await pg.waitForTimeout(500); r.xClosesFromApp = !(await on());
    await pg.evaluate(() => __bc.PHN().open('home')); await pg.waitForTimeout(600);
    await pg.touchscreen.tap(8, vp.height / 2); await pg.waitForTimeout(500); r.outsideCloses = !(await on());
    r.shadeGone = await pg.evaluate(() => document.getElementById('phShade').hidden);
    console.log(tag, JSON.stringify(r), errs.length ? errs.slice(0, 3) : 'no errors'); await pg.close();
  }
  await b.close();
})();
function innerWidthOf(vp) { return vp.width; }
