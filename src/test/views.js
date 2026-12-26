const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500);
  if (process.argv[3]) await pg.screenshot({ path: OUT + '/v_creator.png' });
  await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  if (await pg.$('#wGo')) await pg.click('#wGo'); await pg.waitForTimeout(4000);
  await pg.screenshot({ path: OUT + '/v_start.png' });
  const spots = await pg.evaluate(() => {
    const B = __bc, out = {};
    const find = (R, score) => { let best = null, bs = -1e9; for (let k = 0; k < 3000; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R.r * 0.8, x = R.x + Math.cos(a) * r, z = R.z + Math.sin(a) * r; const s = score(x, z); if (s > bs) { bs = s; best = [x, z]; } } return best; };
    const slope = (x, z) => Math.hypot(B.groundAt(x + 2, z) - B.groundAt(x - 2, z), B.groundAt(x, z + 2) - B.groundAt(x, z - 2)) / 4;
    const Rs = Object.fromEntries(B.REGIONS.map(r => [r.id, r]));
    out.cliff = find(Rs.redcanyon, (x, z) => slope(x, z) > 1.2 ? 1 + Math.random() : 0);
    out.peak = find(Rs.wasatch, (x, z) => B.groundAt(x, z) + slope(x, z) * 5);
    out.shore = find(Rs.basin, (x, z) => -Math.abs(B.groundAt(x, z) - 4.5) * 3 - Math.abs(B.roadAt(Math.floor(x), Math.floor(z)) - 6) * 0.2);
    out.forest = find(Rs.wasatch, (x, z) => B.forest(Math.floor(x), Math.floor(z)) - Math.abs(B.groundAt(x, z) - 16) * 0.02);
    out.road = find(Rs.silver, (x, z) => -B.roadAt(Math.floor(x), Math.floor(z)));
    return out;
  });
  console.log(JSON.stringify(spots));
  const which = (process.argv[2] || 'cliff,peak,shore,forest,road').split(',');
  for (const k of which) {
    const [x, z] = spots[k];
    await pg.evaluate(([x, z, c]) => { __bc.tp(x + 6, z + 6); __bc.cam(c); __bc.S().time = 14; }, [x, z, +process.env.CAM || 0]);
    await pg.waitForTimeout(4000);
    await pg.screenshot({ path: OUT + `/v_${k}.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
