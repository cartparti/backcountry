// Ecosystems: visit every region, let the wildlife spawn, list what's around, close-ups of the models.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/eco';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(4000);
  const regions = (process.env.REG || 'home,basin,wasatch,salt,redcanyon,silver').split(',');
  for (const id of regions) {
    await pg.evaluate(id => { __bc.travel(id); }, id);
    await pg.waitForTimeout(5000);
    await pg.evaluate(() => { const S = __bc.S(); S.time = +(process_time = 10); S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; }).catch(() => {});
    await pg.evaluate(() => { const S = __bc.S(); S.time = 10; });
    await pg.waitForTimeout(9000);
    const info = await pg.evaluate(() => { const F = __bc.FA(), S = __bc.S(); const c = {}; for (const a of F.list) c[a.sp.id] = (c[a.sp.id] || 0) + 1; return { region: __bc.regionAt(S.p.x, S.p.z).id, n: F.list.length, c, seen: Object.keys(S.log.seen || {}).length }; });
    console.log(id, JSON.stringify(info));
    await pg.screenshot({ path: `${OUT}/r_${id}.png` });
    await pg.evaluate(() => { const S = __bc.S(); S.time = 21.5; });
    await pg.waitForTimeout(6000);
    const night = await pg.evaluate(() => { const F = __bc.FA(); const c = {}; for (const a of F.list) c[a.sp.id] = (c[a.sp.id] || 0) + 1; return c; });
    console.log(id, 'night', JSON.stringify(night));
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
