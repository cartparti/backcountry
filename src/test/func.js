const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(2000 + 2500);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
  const st = () => pg.evaluate(() => { const S = __bc.S(), c = __bc.cfg(); return { inTruck: S.inTruck, x: +S.veh.x.toFixed(1), z: +S.veh.z.toFixed(1), fuel: +c.fuel.toFixed(2), cash: S.cash, mag: S.guns.mag[S.guns.cur], camp: !!S.camp, prompt: document.getElementById('prompt').textContent, status: __bc.VR.status, surf: __bc.VR.surf }; });
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; });
  await pg.waitForTimeout(800); console.log('near rig', await st());
  await pg.keyboard.press('KeyE'); await pg.waitForTimeout(500);
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW');
  console.log('after drive', await st());
  await pg.keyboard.press('Space'); await pg.waitForTimeout(1500);
  // garage: drive is at the pad? teleport rig to pad, open garage, buy parts
  await pg.evaluate(() => { const S = __bc.S(), A = __bc.AREAS.find(a => a.id === 'hq'); S.veh.x = A.pad.x; S.veh.z = A.pad.z; S.inTruck = false; S.p.x = A.gdoor.x; S.p.z = A.gdoor.z + 1; S.cash = 30000; });
  await pg.waitForTimeout(600); console.log('at garage', await st());
  await pg.keyboard.press('KeyE'); await pg.waitForTimeout(500);
  // the workshop: pick a bay, tap a part (it previews on the rig), then Buy & fit
  const buy = async (cat, slot, id) => { await pg.click(`#shopCats [data-cat="${cat}"]`); await pg.click(`#shopList .part[data-slot="${slot}"][data-id="${id}"]`); await pg.waitForTimeout(150); if (await pg.isVisible('#shopConfirm')) await pg.click('#shopBuy'); await pg.waitForTimeout(150); };
  await buy('susp', 'lift', 'l35'); await buy('wheels', 'size', 't37'); await buy('wheels', 'tread', 'mt'); await buy('wheels', 'rim', 'bead');
  await buy('armor', 'fbump', 'bull'); await buy('recovery', 'winch', 'w12'); await buy('armor', 'rbump', 'carrier'); await buy('armor', 'sliders', 'tube'); await buy('armor', 'skid', 'steel');
  await buy('body', 'kit', 'trail'); await buy('body', 'roof', 'basket'); await buy('body', 'lights', 'full'); await buy('recovery', 'boards', 'boards');
  await buy('drive', 'diff', 'full'); await buy('drive', 'intake', 'snorkel');
  const sw = async (kind, col) => { await pg.click(`#shopList .sw[data-kind="${kind}"][data-col="${col}"]`); await pg.waitForTimeout(150); if (await pg.isVisible('#shopConfirm')) await pg.click('#shopBuy'); };
  await pg.click('#shopCats [data-cat="paint"]'); await sw('paint', '#ff7a1a'); await sw('accent', '#262626'); await sw('rim', '#9a7440');
  console.log('parts', await pg.evaluate(() => JSON.stringify(__bc.cfg().parts)), 'cash', await pg.evaluate(() => __bc.S().cash), 'spec', await pg.evaluate(() => { const s = __bc.rig().spec; return { clear: s.clear.toFixed(2), armor: s.armor.toFixed(2), cans: s.cans, lockers: s.lockers }; }));
  await pg.screenshot({ path: process.argv[2] + '/f_garage.png' });
  await pg.click('#shopClose'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const S = __bc.S(); S.camYaw = S.veh.h + 2.4; S.camPitch = -0.2; S.p.x = S.veh.x + 5; S.p.z = S.veh.z + 5; });
  await pg.waitForTimeout(1200); await pg.screenshot({ path: process.argv[2] + '/f_rig.png' });
  // rig tab: air down
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2.8; S.p.z = S.veh.z; });
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(300); await pg.click('#ptabs [data-tab="rig"]'); await pg.click('[data-air="low"]'); await pg.waitForTimeout(200);
  console.log('air', await pg.evaluate(() => __bc.cfg().air));
  await pg.click('#pclose'); await pg.waitForTimeout(300);
  await pg.keyboard.press('Digit2'); await pg.waitForTimeout(300);
  await pg.mouse.click(550, 350); await pg.waitForTimeout(600);
  console.log('after shot', await st());
  await pg.keyboard.press('Digit4'); await pg.waitForTimeout(200);
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = 23; S.p.z = 20; });
  for (const yaw of [0, 1.5, 3, 4.5]) { await pg.evaluate(y => { __bc.S().camYaw = y; }, yaw); await pg.keyboard.press('Space'); await pg.waitForTimeout(300); if ((await st()).camp) break; }
  console.log('camp', await st(), await pg.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent).slice(0, 3)));
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
