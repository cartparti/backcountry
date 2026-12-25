// The workshop: open it at the first garage, frame every bay, preview and buy parts, swap through every rig.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: +(process.argv[3] || 1200), height: +(process.argv[4] || 720) } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
  if (await pg.isVisible('#wGo')) await pg.click('#wGo'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { const S = __bc.S(); S.cash = 90000; const G = __bc.AREAS.find(a => a.garage); __bc.tp(G.gdoor.x, G.gdoor.z + 1); __bc.openShop(); });
  await pg.waitForTimeout(2500);
  const mode = process.argv[2] || 'all';
  if (mode === 'all' || mode === 'cats') for (const cat of ['wheels', 'susp', 'armor', 'recovery', 'body', 'drive', 'paint', 'rigs']) {
    await pg.evaluate(c => __bc.shopSetCat(c), cat); await pg.waitForTimeout(2200);
    await pg.screenshot({ path: OUT + `/shop_${cat}.png` });
  }
  if (mode === 'all' || mode === 'buy') {
    await pg.evaluate(() => { __bc.shopSetCat('armor'); __bc.shopPick('fbump', 'bull'); }); await pg.waitForTimeout(1500);
    await pg.screenshot({ path: OUT + '/shop_preview.png' });
    await pg.evaluate(() => __bc.shopBuy()); await pg.waitForTimeout(250);
    await pg.screenshot({ path: OUT + '/shop_install.png' });
    await pg.evaluate(() => { __bc.shopSetCat('wheels'); __bc.shopPick('lift', 'l6'); __bc.shopBuy(); __bc.shopPick('size', 't40'); __bc.shopBuy(); __bc.shopSetCat('body'); __bc.shopPick('roof', 'tent'); __bc.shopBuy(); __bc.shopPick('lights', 'full'); __bc.shopBuy(); __bc.shopPick('intake', 'snorkel'); __bc.shopBuy(); });
    await pg.waitForTimeout(2000);
    await pg.screenshot({ path: OUT + '/shop_built.png' });
  }
  if (mode === 'all' || mode === 'rigs') for (const k of ['trailrunner', 'juniper', 'quattro', 'cruiser80', 'defender', 'cruiser70', 'gwagen', 'basin', 'ridgeback']) {
    await pg.evaluate(k => { __bc.shopSetCat('rigs'); __bc.shopRig(k); __bc.shop.want.yaw = 0.7; __bc.shop.user = true; }, k); await pg.waitForTimeout(2600);
    await pg.screenshot({ path: OUT + `/rig_${k}.png` });
    await pg.evaluate(() => { __bc.shop.want.yaw = 0.7 + Math.PI; }); await pg.waitForTimeout(1600);
    await pg.screenshot({ path: OUT + `/rig_${k}_b.png` });
  }
  await pg.evaluate(() => __bc.closeShop()); await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/shop_after.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
