// Phone emulation with a strict content security policy (no data: fetches), as a phone's artifact viewer may apply.
const { chromium, devices } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'] });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('**/index.html', r => r.fulfill({ body: fs.readFileSync('/home/user/backcountry/game/index.html'), contentType: 'text/html',
    headers: { 'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data: blob:; connect-src 'self'" } }));
  await pg.goto('http://localhost:8123/index.html');
  try { await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 }); console.log('loaded'); }
  catch (e) { console.log('NOT loaded:', await pg.textContent('#loadtxt'), errs.slice(0,8)); await b.close(); return; }
  await pg.screenshot({ path: OUT + '/mob_title.png' });
  await pg.tap('#bNew'); await pg.waitForTimeout(1500); await pg.screenshot({ path: OUT + '/mob_creator.png' });
  await pg.tap('#crDone'); await pg.waitForTimeout(500); if (await pg.$('.kit')) await pg.tap('#crDone'); await pg.waitForTimeout(1200); if (await pg.isVisible('#wGo')) await pg.tap('#wGo'); await pg.waitForTimeout(3500);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
  await pg.screenshot({ path: OUT + '/mob_play.png' });
  for (const i of [1, 2, 4, 0]) {
    const box = await pg.locator(`#hotbar .slot[data-i="${i}"]`).boundingBox();
    await pg.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await pg.waitForTimeout(300);
    console.log(await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e.id + '.' + e.className + ' < ' + (e.parentElement && e.parentElement.id); }, [box.x + box.width / 2, box.y + box.height / 2]));
    console.log('tapped slot', i, '-> tool', await pg.evaluate(() => __bc.S().tool));
  }
  // driving on a phone: steering wheel and pedals
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; }); await pg.waitForTimeout(600);
  await pg.evaluate(() => { const S = __bc.S(); S.inTruck = true; }); await pg.waitForTimeout(800);
  const gas = await pg.locator('#pgas').boundingBox(), wh = await pg.locator('#steer').boundingBox();
  const cdp = await ctx.newCDPSession(pg);
  const tp = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const G = { x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 }, W = { x: wh.x + wh.width / 2, y: wh.y + wh.height / 2, id: 2 };
  const z0 = await pg.evaluate(() => [__bc.S().veh.x, __bc.S().veh.z, __bc.S().veh.h]);
  await tp('touchStart', [G]); await tp('touchStart', [G, W]);
  for (let k = 1; k <= 6; k++) { await tp('touchMove', [G, { ...W, x: W.x + k * 9 }]); await pg.waitForTimeout(40); }
  await pg.waitForTimeout(2500);
  await pg.screenshot({ path: OUT + '/mob_drive.png' });
  await tp('touchEnd', []);
  const z1 = await pg.evaluate(() => [__bc.S().veh.x, __bc.S().veh.z, __bc.S().veh.h, __bc.VR.vf]);
  console.log('drive moved', Math.hypot(z1[0] - z0[0], z1[1] - z0[1]).toFixed(1), 'm, turned', (z1[2] - z0[2]).toFixed(2), 'rad, speed', z1[3].toFixed(1));
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
