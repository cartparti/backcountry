// Drives game/dev/human.html: node dev.js <script.js>, where the script exports async (pg, shot) => {}.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 420, height: 560 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').slice(0, 300)));
  pg.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver/.test(m.text()))) errs.push(m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/dev/human.html');
  try { await pg.waitForFunction(() => window.READY, null, { timeout: 120000 }); } catch (e) { console.log(errs.join('\n')); process.exit(1); }
  const shot = async name => { await pg.evaluate(() => D.shot()); await pg.screenshot({ path: `${OUT}/${name}.png` }); };
  await require(path.resolve(process.argv[2]))(pg, shot);
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
