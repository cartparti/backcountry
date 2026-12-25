const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const OUT = process.argv[2] || '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => {
    const rel = r.request().url().split('three@0.170.0/')[1];
    r.fulfill({ path: path.join(__dirname, 'node_modules/three', rel), contentType: 'application/javascript' });
  });
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: OUT + '/t_title.png' });
  await pg.click('#bNew');
  await pg.waitForTimeout(2500);
  await pg.screenshot({ path: OUT + '/t_start.png' });
  const shots = JSON.parse(process.argv[3] || '[]');
  for (const s of shots) {
    await pg.evaluate(s.js);
    await pg.waitForTimeout(s.wait || 4000);
    await pg.screenshot({ path: OUT + '/t_' + s.name + '.png' });
  }
  const info = await pg.evaluate(() => { const B = window.__bc; return { areas: B.AREAS.map(p => [p.id, p.x | 0, p.z | 0, p.h, B.groundAt(p.x, p.z)]), chunks: B.chunks.size, animals: B.animals.length, S: { p: B.S().p, veh: B.S().veh } }; });
  console.log(JSON.stringify(info));
  console.log(errs.slice(0, 15).join('\n'));
  await b.close();
})();
