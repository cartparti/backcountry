// Climbing: find a cliff, climb with quickdraws, fall on the rope, lower; rappel; bungee.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; }); // minigames resolve instantly in tests
  await pg.evaluate(() => __bc.travel('redcanyon')); await pg.waitForTimeout(6000);
  const c = await pg.evaluate(() => { const S = __bc.S(); S.time = 12; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; const R = __bc.regionAt(S.p.x, S.p.z); return __bc.findCliff(S.p.x, S.p.z, 500, 12); });
  console.log('cliff', JSON.stringify(c));
  if (!c) { await b.close(); return; }
  await pg.evaluate(c => { __bc.tp(c.x, c.z); const S = __bc.S(); S.p.face = c.face; S.camYaw = c.face + Math.PI; __bc.cam(11); __bc.pitch(-0.35); }, c);
  await pg.waitForTimeout(2500);
  console.log('prompts', JSON.stringify(await pg.evaluate(() => __bc.interactions())));
  const st = () => pg.evaluate(() => { const C = __bc.CL, S = __bc.S(); return { on: C.on, hang: C.hang, rap: C.rappel, stam: +C.stam.toFixed(2), n: C.anchors.length, rag: __bc.ragOn(), y: +S.p.y.toFixed(1), prompt: __bc.interactions()[0] }; });
  await pg.evaluate(() => { const w = __bc.cliffAhead(); if (w) __bc.startClimb(w); });
  await pg.keyboard.down('KeyW');
  for (let i = 0; i < 3; i++) { await pg.waitForTimeout(2200); await pg.mouse.click(500, 320); }
  await pg.keyboard.up('KeyW'); await pg.waitForTimeout(300);
  console.log('climbed', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/climb_1.png' });
  await pg.evaluate(() => { __bc.cam(6); __bc.pitch(-0.2); }); await pg.waitForTimeout(800); await pg.screenshot({ path: OUT + '/climb_close.png' });
  await pg.evaluate(() => __bc.climbFall('Test fall.'));
  await pg.waitForTimeout(1500); console.log('fall', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/climb_fall.png' });
  await pg.waitForTimeout(4000); console.log('hang', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/climb_hang.png' });
  await pg.mouse.click(500, 320);
  const free = async () => { for (let k = 0; k < 300; k++) { if (!(await pg.evaluate(() => __bc.ragOn()))) return; await pg.waitForTimeout(150); } };
  await free(); console.log('lowered', JSON.stringify(await st()));
  const edge = async () => pg.evaluate(c => { const S = __bc.S(); __bc.tp(c.top.x, c.top.z); S.p.face = c.face + Math.PI; S.camYaw = c.face; const fx = Math.sin(S.p.face), fz = Math.cos(S.p.face);
    for (let i = 0; i < 80 && __bc.dropAhead() < 10; i++) { S.p.x += fx * 0.3; S.p.z += fz * 0.3; S.p.y = __bc.groundAt(S.p.x, S.p.z); } return __bc.dropAhead(); }, c);
  // rappel + bungee from the top
  console.log('edge drop', await edge()); await pg.waitForTimeout(1500); console.log('top prompts', JSON.stringify(await pg.evaluate(() => [__bc.dropAhead().toFixed(1), __bc.interactions()])));
  await pg.evaluate(() => __bc.startRappel(true)); await pg.keyboard.down('KeyS'); await pg.waitForTimeout(1500);
  console.log('rappel', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/climb_rappel.png' });
  for (let k = 0; k < 60 && (await pg.evaluate(() => __bc.CL.on)); k++) await pg.waitForTimeout(300); await pg.keyboard.up('KeyS'); console.log('rappel end', JSON.stringify(await st()));
  await free(); await edge(); await pg.waitForTimeout(1200);
  await pg.evaluate(() => __bc.bungee(Math.max(20, __bc.dropAhead())));
  await pg.waitForTimeout(2500); await pg.screenshot({ path: OUT + '/climb_bungee.png' }); console.log('bungee', JSON.stringify(await st()));
  await pg.waitForTimeout(3000); await pg.screenshot({ path: OUT + '/climb_bungee2.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
