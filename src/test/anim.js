// Mocap check: filmstrips of idle, walk, run and creep with a close camera.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 700, height: 600 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') errs.push(m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.screenshot({ path: OUT + '/a_creator.png' });
  await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(6000);
  await pg.addStyleTag({ content: '#banner,#card,#prompt,#toasts{display:none!important}' });
  await pg.evaluate(() => { const S = __bc.S(); __bc.tp(S.p.x + 60, S.p.z + 45); __bc.cam(4.2); __bc.pitch(0.22); S.time = 13; S.wx = { type: 'clear', t: 9999 }; });
  const strip = async (tag, n) => { for (let i = 0; i < n; i++) { await pg.screenshot({ path: `${OUT}/a_${tag}${i}.png`, clip: { x: 200, y: 120, width: 300, height: 360 } }); await pg.waitForTimeout(120); } };
  await pg.waitForTimeout(1500); await strip('idle', 2);
  await pg.keyboard.down('KeyD'); await pg.waitForTimeout(1500); await strip('walk', 6);
  await pg.keyboard.down('ShiftLeft'); await pg.waitForTimeout(1500); await strip('run', 6);
  await pg.keyboard.up('ShiftLeft'); await pg.keyboard.press('Digit2'); await pg.mouse.move(350, 300); await pg.mouse.down({ button: 'right' }); await pg.waitForTimeout(1200); await strip('creep', 6); await pg.mouse.up({ button: 'right' });
  await pg.keyboard.up('ShiftLeft'); await pg.keyboard.up('KeyD');
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
