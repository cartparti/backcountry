// Character creator shots: full body and face portrait for a few looks, phone and desktop.
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/char', tag = process.argv[2] || 'c';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const errs = [];
  const go = async (ctxOpts, dev) => {
    const ctx = await b.newContext(ctxOpts); const pg = await ctx.newPage();
    pg.on('pageerror', e => errs.push(dev + ' PAGEERROR ' + e.message));
    pg.on('console', m => { if (m.type() === 'error') errs.push(dev + ' CONSOLE ' + m.text().slice(0, 300)); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.goto(process.env.URL || 'http://localhost:8123/index.html');
    await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
    await pg.click('#bNew'); await pg.waitForTimeout(2500);
    await pg.screenshot({ path: `${OUT}/${tag}_${dev}_0.png` });
    const looks = JSON.parse(process.env.LOOKS || '[{}]');
    for (let i = 0; i < looks.length; i++) {
      await pg.evaluate(o => { Object.assign(__bc.S().look, o); __bc.look({}); }, looks[i]);
      if (process.env.BODYTAB) await pg.evaluate(t => { const b = document.querySelectorAll('[data-crtab]')[t]; b && b.click(); }, +process.env.BODYTAB);
      await pg.waitForTimeout(1200);
      await pg.screenshot({ path: `${OUT}/${tag}_${dev}_body${i}.png` });
      const tab = t => pg.evaluate(t => { const b = document.querySelectorAll('[data-crtab]')[t]; b && b.click(); }, t);
      await tab(+(process.env.FACETAB || 1)); await pg.waitForTimeout(1600); await pg.screenshot({ path: `${OUT}/${tag}_${dev}_face${i}.png` }); await tab(+(process.env.BODYTAB || 0)); await pg.waitForTimeout(600);
    }
    await ctx.close();
  };
  if (process.env.DEV !== 'ph') await go({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: +(process.env.DPR || 1) }, 'pc');
  if (process.env.DEV !== 'pc') await go({ ...devices['iPhone 13'] }, 'ph');
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
