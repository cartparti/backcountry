// UI motion, camera feel and sound checks. Shots of overlays mid-animation, the camera at speed, and an engine rev log.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/polish', tag = process.argv[2] || 'f';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const errs = [];
  const go = async (ctxOpts, dev) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(dev + ' PAGEERROR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(dev + ' CONSOLE ' + m.text().slice(0, 300)); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto(process.env.URL || 'http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.screenshot({ path: `${OUT}/${tag}_${dev}_title.png` });
    await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_creator.png` });
    await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
    await pg.evaluate(() => { document.querySelectorAll('#toasts > *').forEach(e => e.remove()); });
    // pause panel: mid-entrance, settled, mid-exit
    await pg.evaluate(() => { const e = new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }); }); 
    await pg.keyboard.down('Escape'); await pg.waitForFunction(() => !document.getElementById('panel').hasAttribute('hidden'), null, { timeout: 10000 }); await pg.keyboard.up('Escape'); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_panel_in.png` });
    await pg.waitForTimeout(500); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_panel.png` });
    const st = await pg.evaluate(() => { const p = document.getElementById('panel'); return { hidden: p.hidden, cls: p.className, op: getComputedStyle(p).opacity }; });
    await pg.evaluate(() => { document.getElementById('panel').hidden = true; }); await pg.waitForTimeout(70);
    const mid = await pg.evaluate(() => { const p = document.getElementById('panel'); return { hidden: p.hidden, attr: p.hasAttribute('hidden'), cls: p.className, op: getComputedStyle(p).opacity }; });
    await pg.screenshot({ path: `${OUT}/${tag}_${dev}_panel_out.png` });
    await pg.waitForTimeout(400);
    const end = await pg.evaluate(() => { const p = document.getElementById('panel'); return { hidden: p.hidden, attr: p.hasAttribute('hidden'), cls: p.className }; });
    console.log(dev, 'panel open', JSON.stringify(st), 'mid-exit', JSON.stringify(mid), 'after', JSON.stringify(end));
    // drive fast on the basin and log revs and camera
    await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(6000);
    await pg.evaluate(() => { const S = __bc.S(); S.time = 16.5; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; S.inTruck = true; __bc.audioInit(); });
    const gas = on => dev === 'pc' ? (on ? pg.keyboard.down('KeyW') : pg.keyboard.up('KeyW')) : pg.evaluate(on => { __bc.driveT.gas = on; }, on);
    await gas(true);
    const log = [];
    for (let i = 0; i < 12; i++) { await pg.waitForTimeout(800); log.push(await pg.evaluate(() => { const e = __bc.eng(); return e ? `${(Math.abs(__bc.VR.vf) * 3.6).toFixed(0)}km/h g${e.gear} ${e.rpm.toFixed(0)}rpm fov${__bc.GP.speedK.toFixed(2)}` : 'no audio'; })); }
    console.log(dev, 'revs', log.join(' | '));
    await pg.evaluate(() => { document.querySelectorAll('#toasts > *').forEach(e => e.remove()); ['banner', 'card'].forEach(i => document.getElementById(i).hidden = true); });
    if (dev === 'pc') await pg.keyboard.down('KeyA');
    await pg.waitForTimeout(900); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_speed.png` });
    if (dev === 'pc') await pg.keyboard.up('KeyA');
    await gas(false);
    await ctx.close();
  };
  if (process.env.DEV !== 'ph') await go({ viewport: { width: 1280, height: 720 } }, 'pc');
  if (process.env.DEV !== 'pc') await go({ ...devices['iPhone 13'] }, 'ph');
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
