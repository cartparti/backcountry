// HUD screenshots: desktop play, panel, title, creator, phone.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const go = async (ctxOpts, tag) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto('http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/hud_${tag}_title.png` });
    await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/hud_${tag}_creator.png` });
    await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
    await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
    await pg.evaluate(() => __bc.travel('wasatch')); await pg.waitForTimeout(7000);
    await pg.evaluate(() => { const S = __bc.S(); S.time = 15; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.hunger = 15; });
    await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/hud_${tag}_play.png` });
    await pg.keyboard.press('Digit2'); await pg.waitForTimeout(600); await pg.screenshot({ path: `${OUT}/hud_${tag}_rifle.png` });
    await pg.keyboard.press('Tab'); await pg.waitForTimeout(800); await pg.screenshot({ path: `${OUT}/hud_${tag}_pack.png` });
    await ctx.close();
  };
  await go({ viewport: { width: 1280, height: 760 } }, 'pc');
  await go({ ...devices['iPhone 13'] }, 'ph');
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
