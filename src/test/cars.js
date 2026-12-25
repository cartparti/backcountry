// Every rig, built from cars.json: a 3/4 front and a 3/4 rear view of each, near the player.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  if (await pg.isVisible('#wGo')) await pg.click('#wGo'); await pg.waitForTimeout(4000);
  const ids = (process.argv[2] || 'ridgeback,trailrunner,juniper,quattro,cruiser80,defender,cruiser70,gwagen,basin').split(',');
  for (const id of ids) {
    await pg.evaluate(id => {
      const S = __bc.S(); S.time = 12; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0;
      if (!S.garage.owned[id]) S.garage.owned[id] = JSON.parse(JSON.stringify(__bc.cfg()));
      S.garage.active = id; __bc.buildRig(); Object.assign(S.veh, { x: S.p.x + 5, z: S.p.z, h: 0.6 });
      if (window.__hood) __bc.rig().hood.rotation.x = -1.05, __bc.rig().engine.visible = true;
      __bc.cam(9); __bc.pitch(-0.3); S.camYaw = 0.6 + Math.PI * 0.85;
    }, id);
    await pg.waitForTimeout(1800);
    await pg.screenshot({ path: OUT + `/car_${id}.png` });
    await pg.evaluate(() => { __bc.S().camYaw += Math.PI * 0.9; });
    await pg.waitForTimeout(1200);
    await pg.screenshot({ path: OUT + `/car_${id}_b.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
