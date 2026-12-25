// CPU profile: N seconds of play in a given state (AIM=1 scoped, default overhead), self time by function.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(r => __bc.travel(r), process.env.REG || 'wasatch'); await pg.waitForTimeout(6000);
  if (process.env.AIM) await pg.evaluate(() => { const S = __bc.S(); S.tool = 1; __bc.I.aim = true; window.__forceAim = setInterval(() => { __bc.I.aim = true; S.camYaw += 0.01; }, 16); });
  await pg.waitForTimeout(1500);
  const cdp = await pg.context().newCDPSession(pg);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start');
  const f0 = await pg.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 4000) requestAnimationFrame(f); else r(n / 4); }; requestAnimationFrame(f); }));
  const { profile } = await cdp.send('Profiler.stop');
  const dt = {}; const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const tot = profile.samples.length; const cnt = {};
  for (const s of profile.samples) cnt[s] = (cnt[s] || 0) + 1;
  for (const [id, c] of Object.entries(cnt)) { const n = byId.get(+id), cf = n.callFrame, k = `${cf.functionName || '(anon)'} ${cf.url.split('/').pop()}:${cf.lineNumber + 1}`; dt[k] = (dt[k] || 0) + c; }
  console.log('fps', f0, 'aim', !!process.env.AIM, 'state', await pg.evaluate(() => __bc.aimState()));
  Object.entries(dt).sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, c]) => console.log((c / tot * 100).toFixed(1) + '%', k));
  await b.close();
})();
