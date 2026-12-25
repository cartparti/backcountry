// Night showcase: flashlight on a dark stormy night, then campfires built and lit around the player.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/night'; require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.travel('basin'); }); await pg.waitForTimeout(6000);
  await pg.evaluate(() => { const S = __bc.S(); S.time = 22.8; S.tool = 0; }); await pg.waitForTimeout(2500);
  await pg.screenshot({ path: `${OUT}/dark.png` });
  await pg.keyboard.press('KeyT'); await pg.waitForTimeout(1500);
  console.log('torch', await pg.evaluate(() => __bc.S().torch));
  await pg.screenshot({ path: `${OUT}/torch.png` });
  await pg.keyboard.press('KeyT'); // off for the fire shots
  // find a flat, open spot near the player first
  await pg.evaluate(() => { const S = __bc.S(); for (let k = 0; k < 400; k++) { const x = S.p.x + (Math.random() - 0.5) * 120, z = S.p.z + (Math.random() - 0.5) * 120; let lo = 1e9, hi = -1e9; for (const [a, b] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) { const g = __bc.groundAt(x + a, z + b); lo = Math.min(lo, g); hi = Math.max(hi, g); } if (hi - lo < 0.6 && !__bc.sceneryAt?.(x, z)) { __bc.tp(x, z); return; } } });
  await pg.waitForTimeout(1500);
  for (const ang of [0, 2.1, 4.2]) { const t = await pg.evaluate(a => { const S = __bc.S(); S.p.face = a; __bc.buildFire(); return document.getElementById('toasts').innerText.split('\n').slice(-1)[0]; }, ang); console.log('build', t); await pg.waitForTimeout(900); }
  await pg.waitForTimeout(1500);
  console.log('fires', await pg.evaluate(() => JSON.stringify(__bc.S().fires.map(f => [f.lit, Math.round(f.fuel)]))));
  console.log('prompts', await pg.evaluate(() => __bc.interactions()));
  await pg.screenshot({ path: `${OUT}/fires.png` });
  console.log(errs.slice(0, 8).join('\n') || 'no errors');
  await b.close();
})();
