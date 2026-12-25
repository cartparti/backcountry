// huntfeel.js: awareness builds as you walk in, the alert stare, the spooked pill, hit marker, shot card, bullet-cam replay, miss dust.
// usage: node huntfeel.js <outdir> [mobile]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const mob = process.argv[3] === 'mobile';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(mob ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 760 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.travel('basin'); }); await pg.waitForTimeout(4000);
  await pg.evaluate(() => { const S = __bc.S(); S.time = 11; S.wind = { dir: 0, spd: 0 }; });
  let n = 0; for (let i = 0; i < 30 && !n; i++) { await pg.waitForTimeout(1000); n = await pg.evaluate(() => __bc.animals.filter(a => a.state !== 'dead' && !a.mirror).length); }
  const R = { animals: n };
  // 1) walk toward a herd from ~45 m: awareness should build, then they stop and stare
  await pg.evaluate(() => { const a = __bc.animals.find(a => a.state !== 'dead' && !a.mirror), S = __bc.S(); window.__a = a; for (const b of __bc.animals) if (b.herd === a.herd) { b.state = 'graze'; b.t = 99; b.aware = 0; }
    S.p.x = a.x - 45; S.p.z = a.z; S.p.y = __bc.groundAt(S.p.x, S.p.z); S.p.face = Math.PI / 2; });
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(mob ? 2500 : 2500); await pg.keyboard.up('KeyW');
  R.walk = await pg.evaluate(() => ({ aware: +(window.__a.aware || 0).toFixed(2), state: window.__a.state, d: Math.round(Math.hypot(window.__a.x - __bc.S().p.x, window.__a.z - __bc.S().p.z)) }));
  // force the stare to check the pill and marker
  await pg.evaluate(() => { const a = window.__a, S = __bc.S(); S.p.x = a.x - 40; S.p.z = a.z; a.aware = 0.7; a.state = 'alert'; });
  await pg.waitForTimeout(900);
  R.alert = await pg.evaluate(() => ({ pill: !document.getElementById('aware').hidden && document.getElementById('aware').className, text: document.querySelector('#aware span').textContent, marks: __bc.HUNTFX.marks.size, state: window.__a.state }));
  await pg.screenshot({ path: path.join(OUT, `hf_${mob ? 'm' : 'pc'}_alert.png`) });
  // standing still lets it fade
  await pg.waitForTimeout(5000);
  R.fade = await pg.evaluate(() => ({ aware: +(window.__a.aware || 0).toFixed(2), state: window.__a.state }));
  // 2) a clean lung shot at ~90 m triggers the replay
  const shot = await pg.evaluate(() => {
    const a = window.__a, S = __bc.S(); a.state = 'graze'; a.aware = 0; a.t = 99;
    S.p.x = a.x - 90; S.p.z = a.z; S.p.y = __bc.groundAt(S.p.x, S.p.z);
    const s = { deer: 0.78, elk: 1.15, bighorn: 0.74 }[a.kind], hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
    const p = __bc.V3(a.x + hx * 0.4 * s, a.mesh.position.y + 1.15 * s, a.z + hz * 0.4 * s);
    __bc.HUNTFX.slow = 0.12; __bc.hitAnimal(a, p, 90, undefined, __bc.V3(S.p.x, S.p.y + 1.45, S.p.z));
    return { state: a.state, replay: !!__bc.HUNTFX.replay, body: document.body.className };
  });
  R.shot = shot;
  await pg.waitForTimeout(400); await pg.screenshot({ path: path.join(OUT, `hf_${mob ? 'm' : 'pc'}_replay1.png`) });
  await pg.waitForFunction(() => __bc.HUNTFX.replay && __bc.HUNTFX.replay.hit, null, { timeout: 60000 }).catch(() => {});
  await pg.waitForTimeout(300); await pg.screenshot({ path: path.join(OUT, `hf_${mob ? 'm' : 'pc'}_replay2.png`) });
  await pg.waitForFunction(() => !__bc.HUNTFX.replay, null, { timeout: 60000 }).catch(() => {}); await pg.evaluate(() => { __bc.HUNTFX.slow = 1; });
  await pg.waitForTimeout(600);
  R.cardTrace = []; for (let i = 0; i < 6; i++) { R.cardTrace.push(await pg.evaluate(() => { const c = document.getElementById('card'); return (c.hidden ? 'H:' : 'V:') + c.innerText.slice(0, 40).replace(/\n/g, '|') + (c.classList.contains('shot') ? ' [shot]' : ''); })); await pg.waitForTimeout(700); }
  R.after = await pg.evaluate(() => ({ replay: !!__bc.HUNTFX.replay, card: document.getElementById('card').hidden ? null : document.getElementById('card').innerText.replace(/\n/g, ' | '), svg: !!document.querySelector('#card .shotsvg'), dead: window.__a.state }));
  await pg.screenshot({ path: path.join(OUT, `hf_${mob ? 'm' : 'pc'}_card.png`) });
  // 3) skipping: a second kill, then a key press ends it early
  const skip = await pg.evaluate(() => { const a = __bc.animals.find(b => b.state !== 'dead' && !b.mirror); if (!a) return 'none'; const S = __bc.S(); a.state = 'graze'; S.p.x = a.x - 60; S.p.z = a.z;
    const s = { deer: 0.78, elk: 1.15, bighorn: 0.74 }[a.kind]; const hx = Math.sin(a.mesh.rotation.y), hz = Math.cos(a.mesh.rotation.y);
    __bc.hitAnimal(a, __bc.V3(a.x + hx * 0.4 * s, a.mesh.position.y + 1.15 * s, a.z + hz * 0.4 * s), 60, undefined, __bc.V3(S.p.x, S.p.y + 1.45, S.p.z)); return !!__bc.HUNTFX.replay; });
  await pg.waitForTimeout(300); await pg.keyboard.press('Space'); await pg.waitForTimeout(600);
  R.skip = { started: skip, ended: await pg.evaluate(() => !__bc.HUNTFX.replay && !document.body.classList.contains('replay')) };
  // 4) a miss kicks up dust
  R.miss = await pg.evaluate(() => { const before = __bc.dustN ? __bc.dustN() : -1; return before; });
  console.log(JSON.stringify(R));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
