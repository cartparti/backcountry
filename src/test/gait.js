// Gaits: a herd elk walking and galloping (vertex-shader legs) and a fauna quadruped, close up over several frames.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/gait'; require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1000, height: 640 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.travel('wasatch'); }); await pg.waitForTimeout(6000);
  // spawn: wait for a herd, pull one elk/deer beside the player, pin it walking then running across the view
  await pg.waitForFunction(() => __bc.animals.length > 0, null, { timeout: 60000 });
  const info = await pg.evaluate(() => { const S = __bc.S(), a = __bc.animals[0]; S.onTower = true; a.x = S.p.x + 6; a.z = S.p.z - 2; a.y = __bc.groundAt(a.x, a.z); a.state = 'walk'; a.t = 1e9; a.h = Math.PI / 2 + 3.14; a.mesh.rotation.y = a.h; __bc.cam(9); S.camYaw = 0; __bc.pitch(-0.25); window.__pin = a; return { kind: a.kind, legs: a.mesh.geometry.userData.legs }; });
  console.log('animal', JSON.stringify(info));
  const fs = require('fs');
  const shots = async (tag, n, gap, who = '__pin') => { for (let i = 0; i < n; i++) { await pg.waitForTimeout(gap);
    const url = await pg.evaluate(who => { const a = window[who], c = __bc.camera, R = __bc.renderer, m = a.mesh, h = m.rotation.y, sz = (a.sp && a.sp.m && a.sp.m.L) ? a.sp.m.L * 1.2 + 1 : 4.5;
      const keep = [c.position.clone(), c.quaternion.clone(), c.fov]; c.fov = 40; c.updateProjectionMatrix();
      c.position.set(m.position.x + Math.cos(h) * sz, m.position.y + sz * 0.25, m.position.z - Math.sin(h) * sz); c.lookAt(m.position.x, m.position.y + sz * 0.18, m.position.z);
      R.render(__bc.scene, c); const u = R.domElement.toDataURL('image/png'); c.position.copy(keep[0]); c.quaternion.copy(keep[1]); c.fov = keep[2]; c.updateProjectionMatrix(); return u; }, who);
    fs.writeFileSync(`${OUT}/${tag}${i}.png`, Buffer.from(url.split(',')[1], 'base64')); } };
  await pg.waitForTimeout(1500); await shots('walk', 4, 180);
  await pg.evaluate(() => { const a = window.__pin; a.state = 'flee'; a.t = 1e9; });
  await pg.waitForTimeout(1500); await shots('run', 4, 70);
  // a fauna quadruped (largest one nearby) walking and running
  const fk = await pg.evaluate(() => { const FA = __bc.FA(), S = __bc.S(); const q = FA.list ? FA.list : FA.A || []; const arr = (Array.isArray(q) ? q : []).filter(a => a.sp.m.p === 'quad' && a.state !== 'dead').sort((a, b) => (b.sp.m.L || 0) - (a.sp.m.L || 0)); const a = arr[0]; if (!a) return 'none: ' + Object.keys(FA).join(','); window.__fa = a; a.x = S.p.x - 8; a.z = S.p.z + 3; a.state = 'walk'; a.t = 1e9; return a.sp.id; });
  console.log('fauna', fk);
  if (!fk.startsWith('none')) { await pg.waitForTimeout(800); await shots('fwalk', 4, 150, '__fa'); await pg.evaluate(() => { const a = window.__fa; a.state = 'flee'; a.t = 1e9; }); await pg.waitForTimeout(1200); await shots('frun', 4, 60, '__fa'); }
  console.log('uA', await pg.evaluate(() => window.__pin.mesh.material.userData.u.uA.value.toFixed(2)));
  console.log(errs.slice(0, 8).join('\n') || 'no errors');
  await b.close();
})();
