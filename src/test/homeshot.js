// The home cabin with the player beside it, from overhead and from eye height.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  pg.on('pageerror', e => console.log('PAGEERROR', e.message));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
  await pg.evaluate(() => { __bc.MG().auto = true; const S = __bc.S(); S.time = 11; const H = __bc.HOME; __bc.tp(H.at.x + 7, H.at.z + 9); S.p.face = Math.PI; S.camYaw = 0.5; });
  await pg.waitForTimeout(3000); await pg.screenshot({ path: '/tmp/claude-0/s/941083480021/scratchpad/home_over.png' });
  await pg.evaluate(() => { __bc.toggleView(); const S = __bc.S(); __bc.tp(__bc.HOME.at.x + 5, __bc.HOME.at.z + 14); S.camYaw = 0.35; S.camPitch = 0.05; });
  await pg.waitForTimeout(2500); await pg.screenshot({ path: '/tmp/claude-0/s/941083480021/scratchpad/home_eye.png' });
  console.log(JSON.stringify(await pg.evaluate(() => { const g = __bc.groundAt(__bc.HOME.at.x, __bc.HOME.at.z); return { ground: g, cabY: __bc.HOME.cabin.position.y }; })));
  await b.close();
})();
