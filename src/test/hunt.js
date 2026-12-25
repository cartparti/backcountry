// Wound an animal (gut shot), watch it run and leave a blood trail, then check it beds and expires; exercise the audio.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const pg = await b.newPage({ viewport: { width: 1100, height: 700 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1200); await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(3000 + 2500);
  await pg.evaluate(() => { __bc.audioInit(); const S = __bc.S(); S.time = 13; for (const k of ['shot', 'bugle', 'owl', 'coyote', 'chirp', 'reload']) __bc.sfx[k](); __bc.sfx.step('snow'); __bc.sfx.step('mud'); });
  // wait for herds to spawn
  let info;
  for (let i = 0; i < 75; i++) {
    await pg.waitForTimeout(1000);
    info = await pg.evaluate(() => __bc.animals.filter(a => a.state !== 'dead').length);
    if (info) break;
  }
  console.log('animals', info);
  const r = await pg.evaluate(() => {
    const a = __bc.animals.find(a => a.state !== 'dead'), S = __bc.S();
    S.p.x = a.x - 14; S.p.z = a.z; S.p.y = __bc.groundAt(S.p.x, S.p.z);
    const s = { deer: 0.78, elk: 1.15, bighorn: 0.74 }[a.kind], hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
    const p = { x: a.x - hx * 0.5 * s, y: a.mesh.position.y + 1.0 * s, z: a.z - hz * 0.5 * s };
    __bc.hitAnimal(a, p, 14);
    window.__wa = a; window.__hx = a.x; window.__hz = a.z;
    return { kind: a.kind, wound: a.wound && a.wound.type, state: a.state, card: document.getElementById('card').innerText };
  });
  console.log(JSON.stringify(r));
  await pg.waitForTimeout(9000);
  const r2 = await pg.evaluate(() => { const a = window.__wa; __bc.cam(9); const S = __bc.S(); S.p.x = window.__hx; S.p.z = window.__hz; return { state: a.state, decals: __bc.decals.count, d: Math.hypot(a.x - S.p.x, a.z - S.p.z) }; });
  console.log(JSON.stringify(r2));
  await pg.waitForTimeout(1500); await pg.screenshot({ path: OUT + '/h_trail.png' });
  const r3 = await pg.evaluate(() => { const a = window.__wa; if (a.wound) a.wound.t = 0.05; return 1; });
  await pg.waitForTimeout(1000);
  const r4 = await pg.evaluate(() => { const a = window.__wa; return { state: a.state, ctx: __bc.AC() && __bc.AC().state }; });
  console.log(JSON.stringify(r4));
  await pg.screenshot({ path: OUT + '/h_dead.png' });
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
