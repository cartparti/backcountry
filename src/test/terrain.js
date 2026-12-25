// Terrain polish shots: relief under a low sun, footprints and tyre ruts on dry ground, wet ground and puddles.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/polish', tag = process.argv[2] || 't';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const go = async (ctxOpts, dev) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto('http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
    const clean = () => pg.evaluate(() => { document.querySelectorAll('#toasts > *').forEach(e => e.remove()); ['banner', 'card'].forEach(i => document.getElementById(i).hidden = true); });
    const setT = (t, wet) => pg.evaluate(([t, wet]) => { const S = __bc.S(); S.time = t; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.wet = wet; }, [t, wet]);
    for (const reg of ['redcanyon', 'basin']) {
      await pg.evaluate(r => __bc.travel(r), reg); await pg.waitForTimeout(6000);
      await setT(16.8, 0);
      if (dev === 'pc') { // walk a loop to leave prints
        for (const k of ['KeyW', 'KeyD', 'KeyS']) { await pg.keyboard.down(k); await pg.waitForTimeout(1300); await pg.keyboard.up(k); }
      }
      await clean(); await pg.waitForTimeout(800); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_${reg}_dry.png` });
      await setT(12, 0.95); await clean(); await pg.waitForTimeout(1200); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_${reg}_wet.png` });
    }
    if (dev === 'pc') { // drive a curve on dry ground and look back at the ruts
      await setT(16.8, 0);
      await pg.evaluate(() => __bc.travel('redcanyon')); await pg.waitForTimeout(5000); await setT(16.8, 0);
      await pg.evaluate(() => { const S = __bc.S(); S.veh.x = S.p.x + 6; S.veh.z = S.p.z; S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; S.inTruck = true; });
      await pg.keyboard.down('KeyW'); await pg.waitForTimeout(5000); await pg.keyboard.down('KeyA'); await pg.waitForTimeout(3000); await pg.keyboard.up('KeyA'); await pg.waitForTimeout(800); await pg.keyboard.up('KeyW');
      await pg.keyboard.down('Space'); await pg.waitForTimeout(1500); await pg.keyboard.up('Space');
      await clean(); await pg.waitForTimeout(500); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_ruts.png` });
    }
    await ctx.close();
  };
  if (process.env.DEV !== 'ph') await go({ viewport: { width: 1280, height: 720 } }, 'pc');
  if (process.env.DEV !== 'pc') await go({ ...devices['iPhone 13'] }, 'ph');
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
