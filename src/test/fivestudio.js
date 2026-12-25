// fivestudio.js: eye-level shots of the town, its people, riding, boats, restoration, fire, dust, fireworks
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const out = process.argv[2] || '.', only = process.argv[3] ? process.argv[3].split(',') : null, run = k => !only || only.includes(k);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1200, height: 720 } });
  const errs = []; pg.on('pageerror', e => { if (!/AudioParam/.test(e.message)) errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
  await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(4500);
  await pg.addStyleTag({ content: '#photoui,#hud,#hotbar,#toasts,#card,#banner,#prompt,#phoneBtn,#racehud{display:none!important}' });
  const ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms);
  await ev(() => { __bc.MG().auto = true; __bc.S().cash = 90000; });
  // photo-mode camera around a point (the player stands there unless hide)
  const snap = async (name, x, z, yaw, dist, pitch = 0.12, fov = 50, time = 15.5, settle = 1800, fy = 1.6) => {
    await ev(([x, z, t]) => { const S = __bc.S(); S.time = t; S.wx && (S.wx.type = 'clear'); __bc.tp(x, z); }, [x, z, time]);
    await wait(settle);
    await ev(([yaw, dist, pitch, fov, fy]) => { const P = __bc.PH(); if (!P.on) P.open(); P.yaw = yaw; P.dist = dist; P.pitch = pitch; P.fov = fov; const S = __bc.S(); P.free.set(S.p.x, S.p.y + fy, S.p.z); }, [yaw, dist, pitch, fov, fy]);
    await wait(1400); await pg.screenshot({ path: `${out}/${name}.png` });
    await ev(() => __bc.PH().close());
  };
  const T = await ev(() => { const A = __bc.area('town'); return { x: A.x, z: A.z }; });
  if (run('town')) {
    await snap('s_town_wide', T.x + 4, T.z + 4, Math.PI * 0.75, 60, 0.45, 55, 10.5, 4000);
    await snap('s_street', T.x - 34, T.z + 3, Math.PI * 0.5 + 0.12, 9, 0.06, 55, 10.5, 2500);
    await snap('s_street_dusk', T.x + 24, T.z - 2, -Math.PI * 0.5 - 0.15, 10, 0.08, 55, 19.6, 2500);
    // people: pull Darla, Walt and Gus up beside you
    await ev(([x, z]) => { const Tn = __bc.TOWN(); ['darla', 'walt', 'gus', 'jo'].forEach((id, i) => { const n = Tn.folk.find(q => q.F.id === id); n.x = x + (i - 1.5) * 1.3; n.z = z + 2.2; n.path = []; n.lookYaw = Math.PI; n.face = Math.PI; n.idleT = 99; n.g.visible = true; }); }, [T.x - 4, T.z]);
    await snap('s_folk', T.x - 4, T.z - 1, 0.0, 6.5, 0.05, 45, 10.6, 1200, 1.1);
    const L = await ev(() => { const L = __bc.TOWN().lots; return { liv: L.livery.p, ar: L.arena.p }; });
    await snap('s_livery', L.ar.x - 32, L.ar.z + 14, Math.PI * 0.8, 30, 0.3, 55, 11, 2500);
  }
  if (run('ride')) {
    await ev(() => { const S = __bc.S(); S.stable = { horses: [{ name: 'Juniper', coat: 0, bond: 40, water: 1 }], mule: { name: 'Biscuit' }, active: 0 }; });
    await ev(([x, z]) => { __bc.tp(x, z); const H = __bc.HOR(); H.spawnHorse(x + 1.5, z); H.spawnMule(x - 3, z - 3); H.mount(); }, [T.x - 75, T.z + 2]);
    await wait(1500);
    await snap('s_ride', T.x - 75, T.z + 2, Math.PI * 0.5 + 0.6, 6.5, 0.12, 45, 9.5, 800, 1.6);
    await ev(() => __bc.HOR().dismount(true));
  }
  if (run('boat')) {
    const spot = await ev(() => { const R = __bc.RIV(), A = __bc.area('hq'); for (let r = 50; r < 2500; r += 25) for (let a = 0; a < 6.283; a += 0.1) { const x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r; if (R.inRiver(x, z) && Math.abs(__bc.TOWN().E.rvF(x, z)) < 0.01) return { x, z }; } return null; });
    if (spot) for (const t of ['raft', 'canoe', 'drift']) {
      await ev(([x, z, t]) => { const R = __bc.RIV(), S = __bc.S(); S.river = { boats: { raft: 1, canoe: 1, drift: 1 }, pfd: true, dry: true, runs: {}, flips: 0 }; if (R.boat) { __bc.TOWN().E.scene.remove(R.boat.m); R.boat = null; R.on = false; } __bc.tp(x, z); R.launch(t, x, z, 0.4); R.anchor = true; }, [spot.x, spot.z, t]);
      await wait(1500);
      await snap('s_' + t, spot.x, spot.z, 0.4 + Math.PI * 0.5 + 0.5, 7, 0.22, 45, 12, 600, 0.8);
    }
  }
  await ev(() => __bc.dismountAll());
  if (run('land')) {
    const A = await ev(() => { const a = __bc.area('homestead'); return { x: a.x, z: a.z, rot: a.rot || 0 }; });
    for (let st = 0; st <= 4; st++) {
      await ev(([st]) => { const S = __bc.S(); S.land = { own: { homestead: { stage: st } }, hab: {}, rentT: S.day }; __bc.LAND().show('homestead'); if (!st) { const a = __bc.area('homestead'); a.mesh.visible = true; } }, [st]);
      await snap('s_restore' + st, A.x + 5, A.z + 9, Math.PI + 0.5, 15, 0.16, 50, 15.5, 1200);
    }
  }
  await ev(() => __bc.dismountAll());
  if (run('fire')) {
    const A = await ev(() => { const a = __bc.area('hq'); return { x: a.x + 70, z: a.z - 150 }; });
    await ev(([x, z]) => { __bc.tp(x, z); const H = __bc.HAZ(); H.fire = null; H.ignite(x + 14, z + 14, false); const F = H.fire; for (let k = 0; k < 40; k++) { const c = [...F.cells.values()]; const q = c[Math.random() * c.length | 0]; H.light(q.i + (Math.random() * 3 | 0) - 1, q.j + (Math.random() * 3 | 0) - 1); } }, [A.x, A.z]);
    await wait(4000);
    console.log('fire', await ev(() => { const H = __bc.HAZ(), F = H.fire; return F && { burning: F.burning, cells: F.cells.size, fl: H.flM.count, x: Math.round(F.x - __bc.S().p.x), z: Math.round(F.z - __bc.S().p.z), rain: __bc.wx.k }; }));
    await snap('s_fire', A.x + 2, A.z + 2, Math.PI * 0.25, 16, 0.2, 55, 17.5, 3000);
  }
  if (run('fw')) {
    const Ar = await ev(() => { const A = __bc.TOWN().ARENA; return { x: A.x, z: A.z }; });
    await ev(() => { let d = __bc.S().day; while (__bc.cal(d).doy !== 40) d++; __bc.setDay(d); });
    await ev(([x, z]) => { __bc.tp(x, z); __bc.S().time = 21.5; }, [Ar.x, Ar.z + 26]);
    await wait(9000);
    for (let i = 0; i < 3; i++) { await ev(() => { const T = __bc.TOWN(); T.shell(); T.shell(); }); await wait(1300); }
    await ev(() => { const P = __bc.PH(); if (!P.on) P.open(); P.yaw = Math.PI; P.dist = 5; P.pitch = -0.38; P.fov = 70; const S = __bc.S(); P.free.set(S.p.x, S.p.y + 1.6, S.p.z); }); await wait(900);
    await pg.screenshot({ path: `${out}/s_fireworks.png` }); await ev(() => __bc.PH().close());
  }
  if (run('dust')) {
    await ev(() => __bc.travel('salt')); await wait(6000);
    await ev(() => { __bc.HAZ().dustOn = { t: 25, T: 400 }; __bc.S().time = 14; }); await wait(4000);
    await ev(() => { const P = __bc.PH(); if (!P.on) P.open(); P.yaw = Math.PI; P.dist = 7; P.pitch = 0.1; P.fov = 55; const S = __bc.S(); P.free.set(S.p.x, S.p.y + 1.5, S.p.z); }); await wait(1500);
    await pg.screenshot({ path: `${out}/s_dust.png` }); await ev(() => __bc.PH().close());
  }
  console.log(errs.length ? errs.slice(0, 10).join('\n') : 'no errors');
  await b.close();
})();
