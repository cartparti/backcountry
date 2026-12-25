// Field-guide lineup: every species of a region in a row, frozen, for close-up shots of the models.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/eco';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { __bc.travel('salt'); }); await pg.waitForTimeout(5000); await pg.evaluate(() => { __bc.tp(-6000, -2500); const S = __bc.S(); S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; }); await pg.waitForTimeout(6000);
  const groups = [["joshua","creosote","cholla","yucca","pricklypear","blackbrush","cliffrose"],["cottonwood","willow","cattail","oak","bristlecone","greasewood","pickleweed"]];
  let gi = 0;
  await pg.evaluate(() => { __bc.toggleView(); });
  for (const ids of groups) {
    await pg.evaluate(ids => {
      const S = __bc.S(); S.time = 11; __bc.FA().clear(); const H = { joshua: 3, creosote: 2.2, cholla: 1, yucca: 1.6, pricklypear: 1.2, blackbrush: 1.2, cliffrose: 2, cottonwood: 11, willow: 3.5, cattail: 1, oak: 4, bristlecone: 4.5, greasewood: 1.4, pickleweed: 1.2 };
      const W = ids.map(id => H[id]); const tot = W.reduce((a, b) => a + b, 0) + ids.length * 0.4, D = Math.max(3, tot * 0.6);
      let x = -tot / 2; ids.forEach((id, k) => { x += W[k] / 2; __bc.addMesh(id, S.p.x + x, S.p.z + D); x += W[k] / 2 + 0.4; });
      S.camYaw = Math.PI; S.camPitch = -0.16; S.p.face = 0; window.__zd = D;
    }, ids);
    await pg.waitForTimeout(2200);
    await pg.screenshot({ path: `${OUT}/flora_${gi++}.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
