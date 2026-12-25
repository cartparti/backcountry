// gear.js test: clothing stats change survival, speed, stealth and soaking; the creator shows each item's upsides and downsides.
// usage: node gear.js <outdir> [mobile]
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
  await pg.click('[data-crtab="clothes"]'); await pg.waitForTimeout(300);
  await pg.click('[data-k="top"][data-v="parka"]'); await pg.waitForTimeout(300);
  const parkaTraits = await pg.$$eval('#crTraits i', is => is.map(i => i.className + ':' + i.textContent));
  await pg.screenshot({ path: path.join(OUT, `gear_creator_${mob ? 'mobile' : 'pc'}.png`) });
  await pg.click('#crDone'); await pg.waitForTimeout(300); await pg.click('#crDone'); await pg.waitForTimeout(4000);
  await pg.evaluate(() => { __bc.MG().auto = true; });
  // felt temperature in the desert at 3 pm in summer: parka vs tee, then shade from a sun hat
  const felt = look => pg.evaluate(async look => { Object.assign(__bc.S().look, look); await new Promise(r => setTimeout(r, 400)); return Math.round(__bc.SV().felt); }, look);
  await pg.evaluate(() => { __bc.travel('silver'); }); await pg.waitForTimeout(6000);
  await pg.evaluate(() => { const S = __bc.S(); S.time = 15; });
  const r = {};
  r.feltParka = await felt({ top: 'parka', legs: 'jeans', hat: 'none' });
  r.feltTee = await felt({ top: 'tee', legs: 'shorts', hat: 'none' });
  r.feltTeeSunhat = await felt({ top: 'tee', legs: 'shorts', hat: 'sunhat' });
  r.gearCamo = await pg.evaluate(() => { Object.assign(__bc.S().look, { top: 'camo', legs: 'camo', boots: 'moccasins' }); return __bc.GEARO ? null : null; });
  r.stats = await pg.evaluate(async () => { const S = __bc.S(); Object.assign(S.look, { top: 'camo', legs: 'camo', boots: 'moccasins' }); await new Promise(r => setTimeout(r, 300)); const a = __bc.gear(); Object.assign(S.look, { top: 'shell', legs: 'jeans', boots: 'runners' }); await new Promise(r => setTimeout(r, 300)); const c = __bc.gear(); return { camoSense: +a.sense.toFixed(2), shellSense: +c.sense.toFixed(2), shellRain: c.rain, runnersDry: c.dry }; });
  // market gear overrides the base item while it's the look you wear
  r.market = await pg.evaluate(async () => { const S = __bc.S(); S.closet.downparka = 1; S.gear.top = 'downparka'; S.look.top = 'parka'; await new Promise(r => setTimeout(r, 300)); const w1 = __bc.gear().warm; S.look.top = 'tee'; await new Promise(r => setTimeout(r, 300)); const w2 = __bc.gear().warm; return { withDown: w1, afterChangingTop: w2 }; });
  r.earned = await pg.evaluate(async () => { const S = __bc.S(), e0 = S.earned; S.cash += 500; await new Promise(r => setTimeout(r, 300)); S.cash -= 200; await new Promise(r => setTimeout(r, 300)); return S.earned - e0; });
  console.log(JSON.stringify({ parkaTraits, ...r }));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
