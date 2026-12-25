// five.js: the town, hazards and rescue, rivers and boats, horses and wilderness, land restoration.
// node five.js <outdir> [m]
const { chromium, devices } = require('playwright'); const path = require('path');
(async () => {
  const out = process.argv[2] || '.', mobile = process.argv[3] === 'm', only = process.argv[4] || '';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(mobile ? { ...devices['iPhone 13'], deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 760 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' | ')));
  pg.on('console', m => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 200)); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => __bc.travel('basin')); await pg.waitForTimeout(4500);
  await pg.evaluate(() => { if (__bc.MG()) __bc.MG().auto = true; __bc.S().cash = 50000; });
  const pre = mobile ? 'fm_' : 'f_', shot = async n => { await pg.waitForTimeout(400); await pg.screenshot({ path: `${out}/${pre}${n}.png` }); };
  const ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms);
  const tp = async (x, z, face) => { await ev(([x, z, f]) => { __bc.tp(x, z); if (f !== undefined) __bc.S().p.face = f; }, [x, z, face]); await wait(1500); };
  const closeDlg = async () => { await ev(() => __bc.DLG() && __bc.DLG().close()); };
  const log = (...a) => console.log(...a);
  const run = k => !only || only.split(',').includes(k);

  // ---------------- the town
  if (run('town')) {
    const T = await ev(() => { const A = __bc.area('town'); return { x: A.x, z: A.z }; });
    await tp(T.x - 6, T.z + 2, Math.PI); await ev(() => { __bc.S().time = 10; }); await wait(2500);
    log('town built', await ev(() => __bc.TOWN().built), 'folk', await ev(() => __bc.TOWN().folk.map(n => n.F.id + ':' + n.place + (n.g.visible ? '' : '(away)')).join(' ')));
    await shot('town');
    // walk into the diner
    const dd = await ev(() => { const L = __bc.TOWN().lots.diner; return L.door; });
    await tp(dd.x, dd.z + 1.5, Math.PI); log('prompts at diner', await ev(() => __bc.interactions().slice(0, 4).join(' | ')));
    await ev(() => __bc.TOWN().shop('diner')); await shot('diner');
    await ev(() => { const b = document.querySelector('#dlg footer .btn:nth-child(2)'); b && b.click(); }); log('after breakfast hunger', await ev(() => __bc.S().hunger));
    await closeDlg();
    // talk to someone close by
    await ev(() => { const T = __bc.TOWN(), n = T.folk.find(q => q.F.id === 'darla'); n.x = __bc.S().p.x + 1.2; n.z = __bc.S().p.z + 0.5; n.path = []; T.friend('darla', 40); }); await wait(600);
    await ev(() => { const T = __bc.TOWN(); T.talk(T.folk.find(q => q.F.id === 'darla')); }); await shot('talk'); await closeDlg();
    await ev(() => { const T = __bc.TOWN(); T.friend('walt', 40); T.rumor(T.folk.find(q => q.F.id === 'walt')); }); await shot('rumor'); await closeDlg();
    log('rumors', await ev(() => JSON.stringify(__bc.TOWN().T.rumors.map(r => [r.type, r.region, Math.round(r.x), Math.round(r.z)]))));
    await ev(() => __bc.TOWN().board()); await shot('board'); await closeDlg();
    await ev(() => __bc.TOWN().shop('hardware')); await shot('hardware'); await closeDlg();
    await ev(() => __bc.LAND().office()); await shot('office'); await closeDlg();
    // evening on the Fourth: fireworks over the rodeo grounds
    await ev(() => { let d = __bc.S().day; while (__bc.cal(d).doy !== 40) d++; __bc.setDay(d); __bc.S().time = 21.3; const A = __bc.TOWN().ARENA; __bc.tp(A.x - 20, A.z + 10); __bc.S().p.face = 2.4; __bc.S().camYaw = 0; });
    await wait(6000); log('fireworks particles', await ev(() => __bc.TOWN().fwP.length), 'party', await ev(() => __bc.TOWN().eventOn('july4')));
    await shot('fireworks');
    // derby: a fish during the derby counts
    await ev(() => { let d = __bc.S().day; while (__bc.cal(d).doy !== 36) d++; __bc.setDay(d); __bc.S().time = 11; __bc.TOWN().onFish(3.2); });
    log('derby', await ev(() => JSON.stringify(__bc.TOWN().T.ev.derby)));
    await ev(() => { let d = __bc.S().day; while (__bc.cal(d).doy !== 38) d++; __bc.setDay(d); }); await wait(1500);
    log('results', await ev(() => JSON.stringify(__bc.TOWN().T.results)));
  }
  // ---------------- horses
  await ev(() => __bc.dismountAll());
  if (run('horse')) {
    await ev(() => { const S = __bc.S(); S.time = 9; S.stable = { horses: [{ name: 'Juniper', coat: 0, bond: 30, water: 1 }], mule: { name: 'Biscuit' }, active: 0 }; });
    const T = await ev(() => { const A = __bc.area('town'); return { x: A.x, z: A.z }; });
    await tp(T.x - 40, T.z + 4, 0);
    await ev(() => __bc.HOR().whistle()); await wait(9000);
    log('horse near', await ev(() => { const h = __bc.HOR().horse, S = __bc.S(); return h && Math.round(Math.hypot(h.x - S.p.x, h.z - S.p.z)); }));
    await ev(() => { const h = __bc.HOR().horse, S = __bc.S(); h.x = S.p.x + 1.5; h.z = S.p.z; }); await wait(300);
    log('horse prompts', await ev(() => __bc.interactions().slice(0, 3).join(' | ')));
    await ev(() => __bc.HOR().mount()); await wait(500);
    await pg.keyboard.down('KeyW'); await wait(2500); await pg.keyboard.down('ShiftLeft'); await wait(2500);
    log('riding', await ev(() => { const H = __bc.HOR(); return { riding: H.riding, spd: +H.horse.spd.toFixed(1), gait: H.gaitName, stam: +H.stam.toFixed(2) }; }));
    await shot('ride'); await pg.keyboard.up('ShiftLeft'); await pg.keyboard.up('KeyW'); await wait(1500); await shot('ride_stop');
    // the barrel race in the arena
    await ev(() => { const A = __bc.TOWN().ARENA, H = __bc.HOR(); H.horse.x = A.x - 24; H.horse.z = A.z; }); await wait(400);
    log('race prompt', await ev(() => __bc.interactions().join(' | ')));
    await ev(() => { __bc.TOWN().startRace("rodeo"); __bc.TOWN().race.t = 0.5; }); await wait(1500);
    await ev(() => { const T = __bc.TOWN(), R = T.race; R.done = [true, true, true]; const H = __bc.HOR(); H.horse.x = T.ARENA.x - 23; });
    await wait(300); await shot('barrels'); log('pb', await ev(() => JSON.stringify(__bc.TOWN().T.pb)));
    await ev(() => __bc.HOR().dismount()); await wait(300);
    // wilderness
    log('zones', await ev(() => __bc.HOR().zones.map(z => z.region + ':' + Math.round(z.r)).join(' ')));
    await ev(() => __bc.HOR().livery()); await shot('livery'); await closeDlg();
  }
  // ---------------- the river
  await ev(() => __bc.dismountAll());
  if (run('river')) {
    await ev(() => { const S = __bc.S(); S.time = 11; S.river = { boats: { raft: true, canoe: true, drift: true }, pfd: true, dry: true, runs: {}, flips: 0 }; });
    const spot = await ev(() => { const R = __bc.RIV(), A = __bc.area('hq'); for (let r = 50; r < 2500; r += 25) for (let a = 0; a < 6.283; a += 0.1) { const x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r; if (R.inRiver(x, z) && Math.abs(__bc.TOWN().E.rvF(x, z)) < 0.01) return { x, z }; } return null; });
    log('river spot', JSON.stringify(spot));
    if (spot) {
      await tp(spot.x, spot.z, 0); await wait(1500);
      await ev(() => { const R = __bc.RIV(), S = __bc.S(); R.launch('raft', S.p.x, S.p.z); }); await wait(500);
      await pg.keyboard.down('KeyW'); await wait(4000); await pg.keyboard.up('KeyW');
      log('boat', await ev(() => { const b = __bc.RIV().boat; return { on: __bc.RIV().on, x: Math.round(b.x), z: Math.round(b.z), v: +Math.hypot(b.vx, b.vz).toFixed(2), roll: +b.roll.toFixed(2), run: __bc.RIV().run && __bc.RIV().run.name }; }));
      await shot('raft');
      await ev(() => { const R = __bc.RIV(); __bc.TOWN().E.scene.remove(R.boat.m); R.boat = null; R.on = false; R.launch('drift', __bc.S().p.x, __bc.S().p.z); }); await wait(2000); await shot('drift');
      await ev(() => { const R = __bc.RIV(); R.boat.roll = 1.2; }); await wait(800);
      log('after flip', await ev(() => ({ on: __bc.RIV().on, flipped: __bc.RIV().boat && __bc.RIV().boat.flipped, swim: __bc.swim() })));
      await shot('flip');
      await ev(() => { const R = __bc.RIV(); R.rightBoat(); }); await wait(500);
      await ev(() => { const R = __bc.RIV(); __bc.TOWN().E.scene.remove(R.boat.m); R.boat = null; R.on = false; R.launch('canoe', __bc.S().p.x, __bc.S().p.z); }); await wait(2000); await shot('canoe');
    }
  }
  // ---------------- hazards and rescue
  await ev(() => __bc.dismountAll());
  if (run('haz')) {
    await ev(() => { const S = __bc.S(); S.time = 14; S.inv.firstaid = 2; });
    const A = await ev(() => { const A = __bc.area('hq'); return { x: A.x, z: A.z }; });
    await tp(A.x + 60, A.z - 140, 0);
    await ev(() => { const S = __bc.S(); __bc.HAZ().ignite(S.p.x + 40, S.p.z + 40, true); }); await wait(9000);
    log('fire', await ev(() => { const F = __bc.HAZ().fire; return F && { burning: F.burning, cells: F.cells.size }; }), 'calls', await ev(() => __bc.HAZ().H.calls.map(c => c.type + ':' + c.stage).join(' ')));
    await ev(() => { __bc.S().camYaw = Math.PI * 1.25; }); await shot('fire');
    await ev(() => __bc.HAZ().fireLine());
    // a climber call: spawn and treat
    await ev(() => { const H = __bc.HAZ(), S = __bc.S(); const c = H.addCall('climber', 'basin', S.p.x - 30, S.p.z - 10, 'Injured climber', 'test'); H.spawn(c); }); await wait(600);
    const c = await ev(() => { const c = __bc.HAZ().H.calls.at(-1); return { x: c.x, z: c.z }; });
    await tp(c.x + 1.5, c.z, -Math.PI / 2); log('rescue prompts', await ev(() => __bc.interactions().slice(0, 3).join(' | ')));
    await ev(() => __bc.HAZ().treat(__bc.HAZ().H.calls.at(-1))); await wait(400);
    await ev(() => { const S = __bc.S(); S.p.x += 6; }); await wait(2500); await shot('rescue');
    await ev(() => { const st = __bc.TOWN().E.nearestStation(__bc.S().p.x, __bc.S().p.z); __bc.HAZ().follower.x = st.x; __bc.HAZ().follower.z = st.z; }); await wait(600);
    log('rescues', await ev(() => __bc.S().log.rescues), 'cash', await ev(() => __bc.S().cash));
    // avalanche + dust
    await ev(() => __bc.HAZ().bury('test')); await wait(300); await shot('buried');
    for (let i = 0; i < 18; i++) await ev(() => __bc.HAZ().dig1());
    await wait(500); log('dug out', await ev(() => !__bc.HAZ().buried));
    await ev(() => { __bc.HAZ().dustOn = { t: 30, T: 200 }; }); await wait(2500); await shot('dust'); await ev(() => { __bc.HAZ().dustOn = null; __bc.HAZ().dust = 0; });
  }
  // ---------------- land
  await ev(() => __bc.dismountAll());
  if (run('land')) {
    await ev(() => { const S = __bc.S(); S.time = 12; S.land = { own: { homestead: { stage: 0 } }, hab: {}, rentT: S.day }; Object.assign(S.inv, { lumber: 30, roofing: 6, hwkit: 6 }); });
    const A = await ev(() => { const A = __bc.area('homestead'); return { x: A.x, z: A.z }; });
    await tp(A.x + 9, A.z + 12, Math.PI * 1.2); await ev(() => { __bc.S().camYaw = Math.PI * 0.25; }); await shot('ruin');
    for (let i = 0; i < 4; i++) { await ev(() => __bc.LAND().work('homestead')); await ev(() => document.querySelector('#dlg footer .btn').click()); await wait(800); if (i === 1) await shot('restore2'); }
    log('stage', await ev(() => __bc.S().land.own.homestead.stage), 'prompts', await ev(() => __bc.interactions().slice(0, 5).join(' | ')));
    await shot('restored');
  }
  log(errs.length ? errs.slice(0, 12).join('\n') : 'no errors');
  await b.close();
})();
