// Wind HUD, scent detection from downwind, and the scope rangefinder.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1200); await pg.click('#wGo'); await pg.waitForTimeout(3000);
  for (let i = 0; i < 20; i++) { await pg.waitForTimeout(1000); if (await pg.evaluate(() => __bc.animals.filter(a => a.state !== 'dead').length)) break; }
  // put the player 30 m upwind of a grazing animal, wind blowing toward it
  const r = await pg.evaluate(() => {
    const a = __bc.animals.find(a => a.state !== 'dead'), S = __bc.S();
    S.wind = { dir: 0, spd: 4, to: 4, t: 99, turn: 0 };
    a.state = 'graze'; a.t = 99; S.p.x = a.x; S.p.z = a.z - 30; S.p.y = __bc.groundAt(S.p.x, S.p.z);
    window.__wa = a; return a.kind;
  });
  for (let i = 0; i < 4; i++) { await pg.waitForTimeout(1000); console.log(await pg.evaluate(() => { const a = window.__wa, S = __bc.S(); return JSON.stringify({ st: a.state, sm: a.smell, d: Math.hypot(a.x - S.p.x, a.z - S.p.z), inT: S.inTruck, tower: S.onTower, paused: document.querySelector('.panel:not([hidden])') ? 1 : 0 }); })); }
  console.log('downwind animal state:', await pg.evaluate(() => window.__wa.state), '| hud:', await pg.evaluate(() => document.getElementById('wtext').textContent));
  await pg.screenshot({ path: OUT + '/w_hud.png' });
  // scope at the animal
  await pg.keyboard.press('Digit2'); await pg.waitForTimeout(300);
  await pg.mouse.move(550, 350); await pg.mouse.down({ button: 'right' }); await pg.waitForTimeout(1500);
  console.log('range:', await pg.evaluate(() => [document.getElementById('rangeui').hidden, document.getElementById('rangeui').textContent]));
  await pg.screenshot({ path: OUT + '/w_scope.png' });
  await pg.mouse.up({ button: 'right' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
