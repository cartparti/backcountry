// eye-level "studio" shots of every building and vehicle, with the player for scale
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const out = process.argv[2] || '.';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1200, height: 720 } });
  const errs = []; pg.on('pageerror', e => { if (!/AudioParam/.test(e.message)) errs.push(e.message); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 120000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1500); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(2500);
  await pg.addStyleTag({ content: '#photoui,#hud,#hotbar,#toasts,#card,#banner,#prompt,#phoneBtn{display:none!important}' });
  const ev = (f, a) => pg.evaluate(f, a);
  const snap = async (name, x, z, yaw, dist, pitch = 0.12, fov = 50) => {
    await ev(([x, z]) => { const S = __bc.S(); S.time = 15.5; S.wx && (S.wx.type = 'clear'); __bc.tp(x, z); }, [x, z]);
    await pg.waitForTimeout(1800);
    await ev(([yaw, dist, pitch, fov]) => { const P = __bc.PH(); if (!P.on) P.open(); P.yaw = yaw; P.dist = dist; P.pitch = pitch; P.fov = fov; const S = __bc.S(); P.free.set(S.p.x, S.p.y + 1.6, S.p.z); }, [yaw, dist, pitch, fov]);
    await pg.waitForTimeout(1400); await pg.screenshot({ path: `${out}/${name}.png` });
    await ev(() => __bc.PH().close());
  };
  const A = id => ev(id => { const a = __bc.AREAS.find(a => a.id === id); return { x: a.x, z: a.z, rot: a.rot || 0, door: a.door, pad: a.pad, gdoor: a.gdoor }; }, id);
  let a = await A('hq');
  if (!process.argv[3]) {
  await snap('hq', a.door.x + 1.5, a.door.z + 3, Math.PI + 0.5, 18);
  await snap('hq_garage', a.gdoor.x - 2, a.gdoor.z + 3, Math.PI - 0.4, 16);
  for (const id of ['homestead', 'dock']) { a = await A(id); await snap(id, a.x + 3, a.z + 5, Math.PI + 0.6, 13); }
  await ev(() => __bc.travel('wasatch')); await pg.waitForTimeout(5000);
  for (const id of ['lodge', 'tower', 'snowcabin']) { a = await A(id); await snap(id, (a.door || a).x + 2, (a.door || a).z + 5, Math.PI + 0.5, id === 'tower' ? 30 : 17, id === 'tower' ? 0.75 : 0.12); }
  await ev(() => __bc.travel('redcanyon')); await pg.waitForTimeout(5000);
  a = await A('slickrock'); await snap('slickrock', a.door.x + 2, a.door.z + 4, Math.PI + 0.5, 18);
  await ev(() => __bc.travel('silver')); await pg.waitForTimeout(5000);
  for (const id of ['mine', 'ghost1']) { a = await A(id); await snap(id, a.x + 3, a.z + 6, Math.PI + 0.4, 15); }
  await ev(() => __bc.travel('salt')); await pg.waitForTimeout(5000);
  a = await A('saltpost'); await snap('saltpost', a.door.x + 2, a.door.z + 4, Math.PI + 0.5, 18);
  } else { await ev(() => __bc.travel('salt')); await pg.waitForTimeout(5000); a = await A('saltpost'); }
  // every rig on the salt flats, side-on with the player beside it, in its own factory paint
  const PAINT = { ridgeback: '#c49a5a', trailrunner: '#4d6152', juniper: '#3f6a46', quattro: '#a2262a', cruiser80: '#33473a', defender: '#5a6e7a', cruiser70: '#d6d1c2', gwagen: '#4a5340', basin: '#b4532a' };
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  for (const id of Object.keys(PAINT)) {
    if (only && !only.includes(id)) continue;
    await ev(([id, paint]) => { const S = __bc.S(); if (!S.garage.owned[id]) S.garage.owned[id] = JSON.parse(JSON.stringify(S.garage.owned[S.garage.active])); S.garage.owned[id].paint = paint; S.garage.active = id; __bc.buildRig(); }, [id, PAINT[id]]);
    const px = a.x - 30, pz = a.z + 30;
    await ev(([x, z]) => { const S = __bc.S(); Object.assign(S.veh, { x, z, h: Math.PI / 2 }); }, [px, pz]);
    await snap('car_' + id, px - 1.5, pz + 2.4, Math.PI - 0.55, 8.5, 0.12, 45);
  }
  if (!only) {
    await ev(() => __bc.travel('home')); await pg.waitForTimeout(6000);
    const H = await ev(() => ({ x: __bc.HOME.at.x, z: __bc.HOME.at.z }));
    await snap('home', H.x + 2, H.z + 8, Math.PI + 0.3, 24, 0.18);
  }
  console.log('errors', errs.length ? errs.slice(0, 6) : 'none');
  await b.close();
})();
