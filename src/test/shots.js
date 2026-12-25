// Polish screenshots: the same places and times of day on desktop and phone. node shots.js <tag> [regions]
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/polish';
const tag = process.argv[2] || 'x', only = process.argv[3];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const go = async (ctxOpts, dev, plan) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto('http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
    for (const [reg, times] of plan) {
      if (only && !only.split(',').includes(reg)) continue;
      await pg.evaluate(r => __bc.travel(r), reg); await pg.waitForTimeout(6000);
      for (const t of times) {
        await pg.evaluate(t => { const S = __bc.S(); S.time = t; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; S.wet = 0; document.querySelectorAll('#toasts > *').forEach(e => e.remove()); ['banner', 'card'].forEach(i => document.getElementById(i).hidden = true); }, t);
        await pg.waitForTimeout(1800);
        await pg.screenshot({ path: `${OUT}/${tag}_${dev}_${reg}_${String(t).replace('.', '')}.png` });
      }
    }
    if (dev === 'pc') { const fps = await pg.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); })); console.log(dev, 'fps (swiftshader)', fps.toFixed(1)); }
    await ctx.close();
  };
  const PL = process.env.PLAN ? JSON.parse(process.env.PLAN) : null;
  if (process.env.DEV !== 'ph') await go({ viewport: { width: 1280, height: 720 } }, 'pc', PL || [['wasatch', [6.8, 12, 17.2, 18.4, 23]], ['redcanyon', [12, 17.2]]]);
  if (process.env.DEV !== 'pc') await go({ ...devices['iPhone 13'] }, 'ph', PL || [['wasatch', [17.2, 23]], ['redcanyon', [12]]]);
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
