// Ragdoll: a hard fall, a bail-out from a moving rig, getting back up; walking on a slope (feet roll), recoil.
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
  await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(6000);
  await pg.evaluate(() => { const S = __bc.S(); S.time = 12; S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; __bc.wx.c = 0; __bc.cam(7); __bc.pitch(-0.5); });
  const st = () => pg.evaluate(() => { const H = __bc.HUMAN(), S = __bc.S(); const R = H.rag; return { on: __bc.ragOn(), t: R ? +R.t.toFixed(2) : null, still: R ? +R.still.toFixed(2) : null, p: [S.p.x.toFixed(1), S.p.y.toFixed(1), S.p.z.toFixed(1)], hipsY: H.B.hips.position.y.toFixed(2) }; });
  // 1. a shove: thrown forward and spinning
  await pg.evaluate(() => { const S = __bc.S(); __bc.ragdoll(Math.sin(S.p.face) * 5, 4, Math.cos(S.p.face) * 5, 3, 0, 1); });
  const until = async t => { for (let k = 0; k < 200; k++) { const r = await pg.evaluate(() => __bc.HUMAN().rag ? __bc.HUMAN().rag.t : 99); if (r >= t) return; await pg.waitForTimeout(60); } };
  const done = async () => { for (let k = 0; k < 400; k++) { if (!(await pg.evaluate(() => __bc.ragOn()))) return; await pg.waitForTimeout(100); } };
  for (const [i, t] of [[1, 0.15], [2, 0.4], [3, 0.75], [4, 1.4]]) { await until(t); await pg.screenshot({ path: OUT + `/rag_${i}.png` }); console.log(i, JSON.stringify(await st())); }
  await done(); await pg.waitForTimeout(300); console.log('after', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/rag_up.png' });
  // 2. a fall from 8 m
  await pg.evaluate(() => { const S = __bc.S(); S.p.y += 8; });
  for (let k = 0; k < 100 && !(await pg.evaluate(() => __bc.ragOn())); k++) await pg.waitForTimeout(50);
  await until(0.5); console.log('fall', JSON.stringify(await st())); await pg.screenshot({ path: OUT + '/rag_fall.png' });
  await done(); console.log('fall after', JSON.stringify(await st()));
  // 3. bail out of the rig at speed
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 2.5; S.p.z = S.veh.z; });
  await pg.waitForTimeout(400); await pg.keyboard.press('KeyE'); await pg.waitForTimeout(500);
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(3500);
  console.log('speed', await pg.evaluate(() => __bc.VR.vf.toFixed(1)));
  await pg.evaluate(() => { if (Math.abs(__bc.VR.vf) < 8) __bc.VR.vf = 11; });
  await pg.keyboard.press('KeyE'); await pg.keyboard.up('KeyW');
  await until(0.3); await pg.screenshot({ path: OUT + '/rag_bail.png' }); console.log('bail', JSON.stringify(await st()));
  await until(1.2); await pg.screenshot({ path: OUT + '/rag_bail2.png' });
  await done(); console.log('bail after', JSON.stringify(await st()));
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
