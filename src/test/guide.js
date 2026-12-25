// guide.js: the First Season guide on a new save: steps advance, pay, show a pinned objective, a beacon; skip works.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const mob = process.argv[3] === 'mobile';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(mob ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { __bc.MG().auto = true; });
  const st = () => pg.evaluate(() => ({ g: JSON.stringify(__bc.S().guide), cash: __bc.S().cash, obj: document.getElementById('obj').hidden ? null : document.getElementById('obj').innerText.replace(/\n/g, ' | ') }));
  const R = { start: await st() };
  await pg.screenshot({ path: path.join(OUT, `g_${mob ? 'm' : 'pc'}_start.png`) });
  // 1: walk to the truck
  await pg.evaluate(() => { const S = __bc.S(); S.p.x = S.veh.x + 3; S.p.z = S.veh.z + 3; }); await pg.waitForTimeout(2500);
  R.s1 = await st();
  // 2, 3: phone, then its Tags app
  await pg.evaluate(() => __bc.PHN().open('home')); await pg.waitForTimeout(2500); R.s2 = await st();
  await pg.evaluate(() => __bc.PHN().go('tags')); await pg.waitForTimeout(2500); R.s3 = await st();
  await pg.evaluate(() => __bc.PHN().go('quests')); await pg.waitForTimeout(1200);
  R.questCard = await pg.evaluate(() => { const q = document.querySelector('.ph-quest.guide'); return q ? q.innerText.replace(/\n/g, ' | ') : null; });
  await pg.screenshot({ path: path.join(OUT, `g_${mob ? 'm' : 'pc'}_phone.png`) });
  await pg.evaluate(() => __bc.PHN().close()); await pg.waitForTimeout(1500);
  // 4: drive 300 m (fake the odometer), 5: binoculars
  await pg.evaluate(() => { __bc.S().log.km += 0.35; }); await pg.waitForTimeout(2500); R.s4 = await st();
  await pg.screenshot({ path: path.join(OUT, `g_${mob ? 'm' : 'pc'}_play.png`) });
  // skip
  await pg.evaluate(() => { __bc.PHN().open('quests'); }); await pg.waitForTimeout(800);
  await pg.click('[data-gskip]'); await pg.waitForTimeout(800);
  await pg.evaluate(() => __bc.PHN().close()); await pg.waitForTimeout(1000); R.skipped = await st();
  console.log(JSON.stringify(R));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
