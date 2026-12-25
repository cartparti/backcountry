// Vehicle polish shots: paint at golden hour, a muddy rig, dust while driving, lamps at night.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/polish', tag = process.argv[2] || 'v';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const go = async (ctxOpts, dev) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 300)); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto(process.env.URL || 'http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
    const clean = () => pg.evaluate(() => { document.querySelectorAll('#toasts > *').forEach(e => e.remove()); ['banner', 'card'].forEach(i => document.getElementById(i).hidden = true); });
    const setT = t => pg.evaluate(t => { const S = __bc.S(); S.time = t; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.wet = 0; }, t);
    await pg.evaluate(r => __bc.travel(r), process.env.REG || 'basin'); await pg.waitForTimeout(6000);
    await setT(17.0);
    await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; S.inTruck = true; });
    await pg.waitForTimeout(1500); await clean(); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_parked.png` });
    // drive: hold gas (keyboard on desktop, gas pedal state on phone)
    const gas = on => dev === 'pc' ? (on ? pg.keyboard.down('KeyW') : pg.keyboard.up('KeyW')) : pg.evaluate(on => __bc.driveT && (__bc.driveT.gas = on), on);
    await gas(true); await pg.waitForTimeout(dev === 'pc' ? 6000 : 8000); await clean(); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_drive.png` });
    await gas(false);
    await pg.evaluate(() => { __bc.cfg().dirt = 0.75; }); await pg.waitForTimeout(1500); await clean(); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_mud.png` });
    await setT(22.5); await pg.evaluate(() => { __bc.cfg().dirt = 0.2; }); await pg.waitForTimeout(1500); await clean(); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_night.png` });
    await ctx.close();
  };
  if (process.env.DEV !== 'ph') await go({ viewport: { width: 1280, height: 720 } }, 'pc');
  if (process.env.DEV !== 'pc') await go({ ...devices['iPhone 13'] }, 'ph');
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
