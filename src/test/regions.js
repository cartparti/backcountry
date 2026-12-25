// Visit every region: timing of world build, travel, and screenshots from the play camera and a high view.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  const t0 = Date.now();
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  console.log('boot ms', Date.now() - t0);
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/r_world.png' });
  if (await pg.isVisible('#wGo')) await pg.click('#wGo'); await pg.waitForTimeout(4000);
  const only = (process.argv[2] || 'basin,wasatch,salt,redcanyon,silver').split(',');
  for (const id of only) {
    const t = await pg.evaluate(id => { const R = __bc.REGIONS.find(r => r.id === id); const t = performance.now(); const a = __bc.AREAS.find(a => a.region === id && a.kind === 'outpost') || __bc.AREAS.find(a => a.region === id); __bc.tp(a.x + 12, a.z + 12); const S = __bc.S(); S.time = 12; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.wet = 0; return Math.round(performance.now() - t); }, id);
    await pg.waitForTimeout(3500);
    await pg.screenshot({ path: OUT + `/r_${id}.png` });
    await pg.evaluate(() => { __bc.S().camYaw += 2; __bc.pitch(-0.3); __bc.cam(30); });
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: OUT + `/r_${id}_far.png` });
    await pg.evaluate(() => { __bc.cam(700); __bc.pitch(-0.75); });
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: OUT + `/r_${id}_top.png` });
    await pg.evaluate(() => { __bc.cam(0); __bc.pitch(-0.86); });
    console.log(id, 'tp ms', t);
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
