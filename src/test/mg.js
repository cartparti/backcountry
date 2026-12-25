// Minigames: open each one, drive it with scripted input for a moment, screenshot it (PC or phone).
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/mg', DEV = process.env.DEV || 'pc';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(DEV === 'ph' ? { ...devices['iPhone 13'], viewport: { width: 844, height: 390 } } : { viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3500);
  const games = (process.env.G || 'dress,call,fight,flycast,crux,lugs,misfire,weld,fire,pan,cook').split(',');
  const opts = { dress: { name: 'mule deer buck' }, call: { type: 'bugle' }, fight: { sp: { name: 'Rainbow trout', pull: 0.8, style: 'jumper' }, kg: 1.8 }, flycast: {}, crux: { hard: 1 }, lugs: { nuts: 6 }, misfire: { cyl: 6 }, weld: {}, fire: {}, pan: { metal: 'silver', rich: 1 }, cook: { items: ['steak', 'steak', 'fish'] } };
  for (const g of games) {
    await pg.evaluate(([g, o]) => { window.__mgres = null; __bc.MG().run(g, o).then(r => window.__mgres = r); }, [g, opts[g]]);
    await pg.waitForTimeout(400);
    const box = await pg.locator('#mgCv').boundingBox(), X = f => box.x + f * box.width, Y = f => box.y + f * box.height;
    // scripted play, a few seconds of each
    if (g === 'dress') { await pg.mouse.move(X(0.38), Y(0.5)); await pg.mouse.down(); for (let i = 0; i <= 40; i++) { await pg.mouse.move(X(0.38 + i * 0.0068), Y(0.5 + Math.sin(i * 0.3) * 0.01)); await pg.waitForTimeout(30); } await pg.mouse.up(); }
    if (g === 'call') { await pg.waitForTimeout(1700); await pg.mouse.move(X(0.4), Y(0.8)); await pg.mouse.down(); for (let i = 0; i < 30; i++) { await pg.mouse.move(X(0.4), Y(0.8 - i * 0.022)); await pg.waitForTimeout(40); } }
    if (g === 'fight') { await pg.mouse.move(X(0.65), Y(0.6)); await pg.mouse.down(); await pg.waitForTimeout(1800); }
    if (g === 'flycast') { await pg.mouse.move(X(0.5), Y(0.5)); await pg.mouse.down(); await pg.waitForTimeout(500); }
    if (g === 'crux') { await pg.mouse.move(X(0.56), Y(0.72)); await pg.waitForTimeout(500); }
    if (g === 'lugs') { for (let i = 0; i < 4; i++) { await pg.waitForTimeout(300); await pg.mouse.click(X(0.8), Y(0.8)); } }
    if (g === 'misfire') { await pg.mouse.click(X(0.32), Y(0.37)); await pg.waitForTimeout(800); }
    if (g === 'weld') { await pg.mouse.move(X(0.35), Y(0.52)); await pg.mouse.down(); await pg.waitForTimeout(1500); }
    if (g === 'fire') { for (let k = 0; k < 3; k++) { await pg.mouse.move(X(0.42), Y(0.2)); await pg.mouse.down(); await pg.mouse.move(X(0.45), Y(0.62), { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(120); } }
    if (g === 'pan') { for (let i = 0; i < 50; i++) { const a = i * 0.45; await pg.mouse.move(X(0.5 + Math.cos(a) * 0.15), Y(0.53 + Math.sin(a) * 0.26)); await pg.waitForTimeout(25); } }
    if (g === 'cook') { await pg.waitForTimeout(2500); }
    await pg.screenshot({ path: `${OUT}/${g}_${DEV}.png` });
    await pg.mouse.up();
    await pg.evaluate(() => __bc.MG().quit()); await pg.waitForTimeout(300);
    console.log(g, JSON.stringify(await pg.evaluate(() => window.__mgres)));
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
