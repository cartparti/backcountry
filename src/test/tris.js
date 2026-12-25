// Triangles and draw calls per frame, overhead vs scoped, plus the busiest instance types.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; });
  await pg.evaluate(r => __bc.travel(r), process.env.REG || 'wasatch'); await pg.waitForTimeout(7000);
  const grab = () => pg.evaluate(() => new Promise(r => { const R = __bc.renderer; R.info.autoReset = false; R.info.reset(); requestAnimationFrame(() => requestAnimationFrame(() => { const i = R.info.render; const o = { tris: i.triangles, calls: i.calls, inst: __bc.INSTN(), heavy: __bc.heavy() }; R.info.autoReset = true; r(o); })); }));
  const show = (n, o) => console.log(n, 'tris', o.tris, 'calls', o.calls, JSON.stringify(Object.entries(o.inst).sort((a, b) => b[1] - a[1]).slice(0, 8)), '\n   ', o.heavy.join(' | '));
  show('overhead', await grab());
  await pg.evaluate(() => { const S = __bc.S(); S.tool = 1; S.camPitch = 0; window.__dbgAim = true; });
  await pg.waitForTimeout(2500); show('scoped', await grab());
  await pg.evaluate(() => { window.__dbgAim = false; __bc.toggleView(); __bc.S().camPitch = 0; }); await pg.waitForTimeout(2500); show('firstperson', await grab());
  await b.close();
})();
