// xfer.js: save code + save file round trip, battery saver frame cap. usage: node xfer.js <outdir> [mobile]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const mob = process.argv[3] === 'mobile';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext(Object.assign(mob ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } }, { acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }));
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { __bc.MG().auto = true; const S = __bc.S(); S.cash = 4321; S.day = 7; });
  const R = {};
  // frame rate: normal vs battery saver vs menu open
  const fps = async () => pg.evaluate(() => new Promise(res => { const P = __bc.perf(); let n = 0, l = P.lastDraw; const t0 = performance.now(); const f = () => { if (P.lastDraw !== l) { n++; l = P.lastDraw; } if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
  R.fpsNormal = await fps();
  await pg.evaluate(() => { __bc.settings.battery = true; }); R.fpsBattery = await fps();
  await pg.evaluate(() => { __bc.settings.battery = false; });
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
  // open settings
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#ptabs button, #panel [data-tab]')].find(x => /settings/i.test(x.textContent)); if (b) b.click(); });
  await pg.waitForTimeout(400); R.fpsMenu = await fps();
  R.hasRows = await pg.evaluate(() => !!document.getElementById('sExpCode') && !!document.getElementById('sBat'));
  await pg.click('#sExpCode'); await pg.waitForTimeout(800);
  const code = await pg.evaluate(() => navigator.clipboard.readText());
  R.codeStart = code.slice(0, 4); R.codeKB = +(code.length / 1024).toFixed(1); R.msg1 = await pg.textContent('#sXferMsg');
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 8000 }).catch(() => null), pg.click('#sExpFile')]);
  let fileText = null; if (dl) { const fp = path.join(OUT, 'save.json'); await dl.saveAs(fp); fileText = fs.readFileSync(fp, 'utf8'); }
  R.file = dl ? dl.suggestedFilename() : 'none';
  await pg.screenshot({ path: path.join(OUT, `xfer_${mob ? 'm' : 'pc'}_export.png`) });
  // change the game, then paste the code back
  await pg.evaluate(() => { const S = __bc.S(); S.cash = 5; S.day = 99; });
  await pg.click('#sImpCode'); await pg.fill('#sCode', 'hello ' + code + ' there');
  await pg.click('#sCodeGo'); await pg.waitForTimeout(500); R.confirmMsg = await pg.textContent('#sXferMsg');
  await pg.screenshot({ path: path.join(OUT, `xfer_${mob ? 'm' : 'pc'}_confirm.png`) });
  await pg.click('#sCodeGo'); await pg.waitForTimeout(1500);
  R.afterCode = await pg.evaluate(() => ({ cash: __bc.S().cash, day: __bc.S().day }));
  // bad code
  await pg.click('#sImpCode'); await pg.fill('#sCode', 'BC1.abc'); await pg.click('#sCodeGo'); await pg.waitForTimeout(400); R.badMsg = await pg.textContent('#sXferMsg');
  // file import
  if (fileText) {
    await pg.evaluate(() => { const S = __bc.S(); S.cash = 9; S.day = 50; });
    const fp = path.join(OUT, 'save.json');
    await pg.setInputFiles('#sImpInput', fp); await pg.waitForTimeout(600);
    await pg.setInputFiles('#sImpInput', fp); await pg.waitForTimeout(1500);
    R.afterFile = await pg.evaluate(() => ({ cash: __bc.S().cash, day: __bc.S().day }));
  }
  console.log(JSON.stringify(R));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
