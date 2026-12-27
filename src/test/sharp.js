// Sharpness on an iPhone-sized screen (3x): renders a phone landscape frame and a 2x crop of the middle.
const { chromium } = require('playwright'); const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/sharp', tag = process.argv[2] || 'a';
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.tap('#bNew'); await pg.waitForTimeout(1200); await pg.tap('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.tap('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; const S = __bc.S(); S.time = 11; __bc.travel('wasatch'); }); await pg.waitForTimeout(9000);
  await pg.evaluate(() => { const st = __bc.settings; st.autoRes = false; __bc.pitch(-0.5); dispatchEvent(new Event('resize')); }); await pg.waitForTimeout(6000);
  console.log(await pg.evaluate(() => { const c = document.getElementById('cv'); return { buf: [c.width, c.height], css: [c.clientWidth, c.clientHeight], dpr: devicePixelRatio }; }));
  await pg.screenshot({ path: `${OUT}/${tag}.png` });
  console.log('PICK', await pg.evaluate(() => [[-0.6, 0.2], [-0.75, -0.2], [0.7, 0.1]].map(([x, y]) => __bc.pick(x, y))));
  await pg.screenshot({ path: `${OUT}/${tag}_crop.png`, clip: { x: 300, y: 120, width: 240, height: 150 } });
  console.log(errs.length ? errs.slice(0, 4) : 'no errors'); await b.close();
})();
