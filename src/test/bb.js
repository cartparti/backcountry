const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  pg.on('pageerror', e => console.log('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500);
  console.log(await pg.evaluate(() => { const M = __bc.M; const out = {}; for (const k of ['head_S', 'top_flannel_P', 'leg_jeans_P', 'rifle', 'pine']) { const g = M[k]; g.computeBoundingBox(); out[k] = [g.boundingBox.min.toArray().map(v => +v.toFixed(2)), g.boundingBox.max.toArray().map(v => +v.toFixed(2))]; } return JSON.stringify(out); }));
  await b.close();
})();
