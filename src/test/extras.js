// extras.js test: Logbook tabs, rockhounding, sheds, the range, ground blind, sky (meteor, Milky Way, rainbow), radio, harmonica, tow, release
const { chromium, devices } = require('playwright'); const path = require('path');
const OUT = process.argv[2] || path.join(__dirname, 'out_extras'); require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  for (const mob of [false, true]) {
    const ctx = await b.newContext(mob ? { ...devices['iPhone 13'], viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 760 } });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push('CON ' + m.text()); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
    await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
    await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2000);
    await pg.evaluate(() => { __bc.MG().auto = true; __bc.audioInit(); __bc.S().guide.on = false; });
    const R = {}, tag = mob ? 'm' : 'pc', shot = n => pg.screenshot({ path: path.join(OUT, `${tag}_${n}.png`) });
    R.init = await pg.evaluate(() => { const X = __xt(), S = __bc.S(); return { xt: !!S.xt, daily: S.xt.daily.list.map(i => i.id), range: !!X.range }; });
    // Logbook tabs
    for (const t of ['today', 'badges', 'explore', 'journal', 'kit']) { await pg.evaluate(t => { const P = __bc.PHN(); if (!P.on) P.open('log'); P.go('log', t); }, t); await pg.waitForTimeout(700); await shot('log_' + t); }
    R.logHTML = await pg.evaluate(() => document.querySelector('.app-log') ? document.querySelector('.app-log').innerText.slice(0, 160).replace(/\n/g, ' | ') : null);
    await pg.evaluate(() => __bc.PHN().close()); await pg.waitForTimeout(500);
    // rockhounding in red canyon
    await pg.evaluate(() => __bc.travel('redcanyon')); await pg.waitForTimeout(4500);
    R.rock = await pg.evaluate(async () => {
      const X = __xt(), S = __bc.S(), Rg = __bc.regionAt(S.p.x, S.p.z), sp = X.spotsFor(Rg).filter(f => f.kind === 'rock');
      const f = sp.sort((a, b) => Math.hypot(a.x - S.p.x, a.z - S.p.z) - Math.hypot(b.x - S.p.x, b.z - S.p.z))[0];
      __bc.tp(f.x + 1.2, f.z + 0.6); X.findT = 0; return { n: sp.length, f: f.type };
    });
    await pg.waitForTimeout(2500);
    R.rockPrompt = await pg.evaluate(() => __bc.interactions().filter(l => /Pick up/.test(l)));
    await shot('rock');
    await pg.evaluate(() => { const X = __xt(); if (X.near) X.pickUp(X.near); }); await pg.waitForTimeout(3500);
    R.rockLog = await pg.evaluate(() => ({ log: __bc.S().xt.rockLog, ach: Object.keys(__bc.S().xt.ach) }));
    // sky: night, clear
    await pg.evaluate(() => { const S = __bc.S(); S.time = 23; S.wx = Object.assign(S.wx || {}, { type: 'clear', t: 9999 }); __bc.wx.c = 0; __bc.wx.k = 0; }); await pg.waitForTimeout(3000);
    await pg.evaluate(() => { const X = __xt(); for (let i = 0; i < 3; i++) X.spawnMeteor(); __bc.S().camYaw += 0; }); await pg.waitForTimeout(250);
    R.sky = await pg.evaluate(() => ({ milky: +__xt().milky.material.opacity.toFixed(2), meteors: __xt().meteors.filter(m => m.l.visible).length }));
    await shot('night');
    // rainbow at 17:30 after rain
    await pg.evaluate(() => { const S = __bc.S(), X = __xt(); S.time = 17.3; __bc.wx.k = 0; __bc.wx.c = 0.2; X.rain = 30; }); await pg.waitForTimeout(5000);
    await pg.evaluate(() => { const X = __xt(), s = X.E.sunDir(); __bc.S().camYaw = Math.atan2(-s.x, -s.z); }); await pg.waitForTimeout(5000);
    R.rainbow = await pg.evaluate(() => ({ k: +__xt().rbK.toFixed(2), n: __bc.S().xt.rainbows, sunY: +__xt().E.sunDir().y.toFixed(2) }));
    await shot('rainbow');
    // radio + harmonica + release
    R.audio = await pg.evaluate(async () => {
      const X = __xt(), S = __bc.S(); try {
        S.inTruck = true; X.radioToggle(); for (let i = 0; i < 20; i++) X.radioTick(); X.radioToggle(); X.radioToggle(); X.radioToggle(); S.inTruck = false;
        X.tuneUntil = 0; X.playTune();
        S.inv.fish.push({ sp: 'trout', kg: 1.2 }); X.onCatch('trout', 1.2); const can = X.canRelease(); X.release();
        return { ok: true, can, fish: S.inv.fish.length, rel: S.xt.released, tunes: S.xt.tunes };
      } catch (e) { return e.message + e.stack; }
    });
    // range
    await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(4500);
    R.range = await pg.evaluate(() => {
      const X = __xt(), rg = X.range, S = __bc.S(), b = rg.bench; __bc.tp(b.x, b.z);
      const P = rg.plates[1], o = __bc.V3(b.x, __bc.groundAt(b.x, b.z) + 1.5, b.z), dir = __bc.V3(P.x - o.x, P.y - o.y, P.z - o.z).normalize();
      const h = X.rayTarget(o, dir, 400, null); if (h) X.hitTarget(h, 850);
      S.camYaw = Math.atan2(-(P.x - b.x), -(P.z - b.z));
      return { hit: !!h, d: h && h.P.d, hits: S.xt.range.hits, plates: rg.plates.map(p => [p.d, +(p.y - __bc.groundAt(p.x, p.z)).toFixed(1)]) };
    });
    await pg.waitForTimeout(3000); await shot('range');
    R.rangeLabels = await pg.evaluate(() => __bc.interactions());
    // blind
    R.blind = await pg.evaluate(() => { const X = __xt(), S = __bc.S(); S.inv.blind = 1; X.setBlind(); return { set: !!S.xt.blind, inside: X.inBlind(), k: X.senseK(false) }; });
    await pg.waitForTimeout(800); await pg.evaluate(() => { __bc.S().p.x += 4; }); await pg.waitForTimeout(1500); await shot('blind');
    // tow
    R.tow = await pg.evaluate(async () => { const S = __bc.S(), X = __xt(); S.cash += 5000; const q = X.towQuote(); const before = { x: S.veh.x, z: S.veh.z }; S.veh.x += 300; X.tow(); await new Promise(r => setTimeout(r, 4000)); return { q: q && q.A.name, moved: Math.hypot(S.veh.x - before.x - 300, S.veh.z - before.z) > 1, tows: S.xt.tows }; });
    // logbook after
    await pg.evaluate(() => { __bc.PHN().open('log'); __bc.PHN().go('log', 'journal'); }); await pg.waitForTimeout(800); await shot('journal2');
    await pg.evaluate(() => __bc.PHN().go('log', 'badges')); await pg.waitForTimeout(600); await shot('badges2');
    await pg.evaluate(() => __bc.PHN().close());
    R.journal = await pg.evaluate(() => __bc.S().xt.jr.map(j => j.txt));
    console.log(tag, JSON.stringify(R)); console.log(tag, errs.length ? errs.slice(0, 6) : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
