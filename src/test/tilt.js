const { chromium } = require('playwright'); const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/tilt';
// Camera tilt: from overhead down to eye level and up toward the sky, keeping the player in frame; truck and portrait too.
(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 620 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.travel('wasatch'); }); await pg.waitForTimeout(8000);
  for (const p of [-0.86, -0.3, 0.1, 0.45]) {
    await pg.evaluate(v => { __bc.pitch(v); }, p); await pg.waitForTimeout(4000);
    console.log(p, await pg.evaluate(() => { const S = __bc.S(), c = __bc.camObj(); const v = __bc.V3(S.p.x, S.p.y + 1, S.p.z).project(c); return { scr: [+v.x.toFixed(2), +v.y.toFixed(2)], camH: +(c.position.y - __bc.groundAt(c.position.x, c.position.z)).toFixed(1), d: +c.position.distanceTo(__bc.V3(S.p.x, S.p.y, S.p.z)).toFixed(1) }; }));
    await pg.screenshot({ path: `${OUT}/p${p}.png` });
  }
  await pg.evaluate(() => { const S = __bc.S(); S.inTruck = true; S.p.x = S.veh.x; S.p.z = S.veh.z; __bc.pitch(0.45); }); await pg.waitForTimeout(5000);
  await pg.screenshot({ path: `${OUT}/truck.png` });
  await pg.setViewportSize({ width: 390, height: 760 }); await pg.evaluate(() => { const S = __bc.S(); S.inTruck = false; S.p.x = S.veh.x + 7; S.p.y = __bc.groundAt(S.p.x, S.p.z); __bc.pitch(0.3); }); await pg.waitForTimeout(4000);
  await pg.screenshot({ path: `${OUT}/portrait.png` });
  console.log('PORT', await pg.evaluate(() => { const S = __bc.S(), c = __bc.camObj(), ic = __bc.isoCam; const near = __bc.blds().map(g => [g.userData.meta && g.userData.meta.type, Math.hypot(g.position.x - S.p.x, g.position.z - S.p.z) | 0]).sort((a, b) => a[1] - b[1]).slice(0, 3);
    return { p: [S.p.x | 0, S.p.y | 0, S.p.z | 0], cam: [c.position.x | 0, c.position.y | 0, c.position.z | 0], dist: ic.dist, occ: ic.occ, pitch: S.isoPitch, near, inTruck: S.inTruck, fp: document.body.className }; }));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
