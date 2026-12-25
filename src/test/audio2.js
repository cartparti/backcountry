// audio2.js: soundscape pass smoke test: terrain echoes in a canyon, cab muffling, regional voices, thunder.
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2000);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.audioInit(); __bc.travel('redcanyon'); }); await pg.waitForTimeout(5000);
  const R = {};
  R.shot = await pg.evaluate(() => { try { __bc.sfx.shot(__bc.gun ? __bc.gun() : null); __bc.sfx.thunder(0.9); __bc.sfx.thunder(0.1); return 'ok'; } catch (e) { return e.message; } });
  await pg.waitForTimeout(3000);
  R.ctx = await pg.evaluate(() => __bc.AC() && __bc.AC().state);
  console.log(JSON.stringify(R)); console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
