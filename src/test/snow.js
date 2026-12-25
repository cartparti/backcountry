const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 800, height: 500 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1000);
  // find a deep-snow spot
  const spot = await pg.evaluate(() => { __bc.S().snowExtra = 0.9; __bc.S().wx = { type: 'clear', t: 9999 }; let best = null; for (let x = -200; x < 0; x += 3) for (let z = -200; z < 0; z += 3) { const s = __bc.surfaceAt(x, z); if (s.snow > 0.65 && s.g < 24) { let ok = true; for (let t = 0; t < 30; t += 2) { const q = __bc.surfaceAt(x, z + t); if (Math.abs(q.g - s.g) > 2 || q.snow < 0.55 || q.g >= 24) { ok = false; break; } for (let a = -3; a <= 3; a++) if (__bc.sceneryAt(Math.floor(x + a), Math.floor(z + t)) || __bc.sceneryAt(Math.floor(x + a), Math.floor(z + t + 1))) ok = false; if (!ok) break; } if (ok) return [x, z, s.snow]; } } return best; });
  console.log('spot', spot);
  const trial = async (label, parts, air) => {
    await pg.evaluate(([x, z, parts, air]) => { const S = __bc.S(), c = __bc.cfg(); Object.assign(c.parts, { tread: 'at', size: 'stock', lift: 'l0', diff: 'open', rim: 'steel' }, parts); c.air = air; c.lock = true; c.fuel = 100; __bc.DEF.clear(); __bc.buildRig(); S.veh.x = x; S.veh.z = z; S.veh.h = 0; __bc.VR.vf = 0; __bc.VR.stuckT = 0; S.inTruck = true; S.p.x = x; S.p.z = z; }, [spot[0], spot[1], parts, air]);
    await pg.waitForTimeout(800);
    await pg.keyboard.down('KeyW'); const log=[]; for(let i=0;i<8;i++){await pg.waitForTimeout(1000); log.push(await pg.evaluate(()=>{const V=__bc.VR,S=__bc.S(),q=__bc.surfaceAt(S.veh.x,S.veh.z);return V.vf.toFixed(1)+':'+V.status+':'+V.surf+':res'+V.res.toFixed(1)+':snow'+q.snow.toFixed(2)+':g'+q.g+':z'+S.veh.z.toFixed(1)+':in'+S.inTruck;}));} await pg.keyboard.up('KeyW'); console.log(log.join(' '));
    const r = await pg.evaluate(([x, z]) => ({ d: Math.hypot(__bc.S().veh.x - x, __bc.S().veh.z - z).toFixed(1), st: __bc.VR.status, surf: __bc.VR.surf, sp: __bc.rig().spec.float.toFixed(2) }), spot);
    console.log(label, JSON.stringify(r));
  };
  await trial('stock', {}, 'road');
  await trial('snow tyres 35 aired', { tread: 'snow', size: 't35', lift: 'l2' }, 'trail');
  await trial('full build', { tread: 'snow', size: 't40', lift: 'l6', diff: 'full', rim: 'bead' }, 'low');
  // recovery: stuck stock rig with boards, then a winch
  await trial('stock again', { boards: 'boards' }, 'road');
  await pg.evaluate(() => { const S = __bc.S(); S.inTruck = false; S.p.x = S.veh.x + 2.5; });
  await pg.waitForTimeout(400); console.log('prompt', await pg.evaluate(() => document.getElementById('prompt').textContent));
  await pg.keyboard.press('KeyE'); await pg.waitForTimeout(300);
  await pg.evaluate(() => { const S = __bc.S(); S.inTruck = true; });
  const z0 = await pg.evaluate(() => __bc.S().veh.z);
  await pg.keyboard.down('KeyW'); await pg.waitForTimeout(3000); await pg.keyboard.up('KeyW');
  console.log('boards moved', (await pg.evaluate(() => __bc.S().veh.z)) - z0, await pg.evaluate(() => __bc.VR.status));
  await pg.evaluate(([x, z]) => { const S = __bc.S(), c = __bc.cfg(); Object.assign(c.parts, { fbump: 'steel', winch: 'w16', boards: 'none' }); __bc.DEF.clear(); __bc.buildRig(); S.veh.x = x; S.veh.z = z; S.veh.h = 0; S.inTruck = true; }, spot);
  await pg.waitForTimeout(500); await pg.keyboard.press('KeyG'); await pg.waitForTimeout(200);
  console.log('winch', await pg.evaluate(() => JSON.stringify(__bc.VR.winch)), await pg.evaluate(() => [...document.querySelectorAll('.toast')].map(t => t.textContent)[0]));
  const z1 = await pg.evaluate(() => __bc.S().veh.z);
  await pg.waitForTimeout(4000);
  console.log('winched', await pg.evaluate(() => { const S = __bc.S(); return [S.veh.x.toFixed(1), S.veh.z.toFixed(1), __bc.VR.status]; }), 'from z', z1.toFixed(1));
  console.log(errs.join('\n') || 'no page errors');
  await b.close();
})();
