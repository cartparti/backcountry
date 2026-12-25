// walk.js: the player walking, running, turning and stopping, filmed from the side in frame strips,
// plus the measured speed and step rate. usage: node walk.js <outdir>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 900, height: 600 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3500);
  await pg.evaluate(() => { __bc.MG().auto = true; const S = __bc.S(); __bc.tp(S.p.x - 60, S.p.z + 70); S.camYaw = 0; S.p.face = Math.PI; }); await pg.waitForTimeout(2500);
  console.log('leg', await pg.evaluate(() => { const B = __bc.HUMAN().B; return (B.shinL.userData.rest.length() + B.footL.userData.rest.length()).toFixed(3); }));
  const frame = () => pg.evaluate(async () => {
    const THREE = await import('three'); const bc = window.__bc, S = bc.S(), R = bc.renderer, H = bc.HUMAN();
    const cam = new THREE.PerspectiveCamera(32, 1.4, 0.1, 200), f = S.p.face, d = 4.6;
    cam.position.set(S.p.x + Math.cos(f) * d, S.p.y + 1.1, S.p.z - Math.sin(f) * d); cam.lookAt(S.p.x, S.p.y + 0.85, S.p.z);
    const sz = new THREE.Vector2(); R.getSize(sz); const pr = R.getPixelRatio(); R.setPixelRatio(1); R.setSize(280, 200, false);
    const pl = H.root; let top = pl; while (top.parent && top.parent !== bc.scene) top = top.parent; const hid = [];
    for (const o of bc.scene.children) if (o !== top && o.visible && !o.isLight) { o.visible = false; hid.push(o); }
    const bg = bc.scene.background; bc.scene.background = new THREE.Color(0x9ab0a0);
    R.render(bc.scene, cam); bc.scene.background = bg; for (const o of hid) o.visible = true; const u = R.domElement.toDataURL('image/jpeg', 0.8); R.setPixelRatio(pr); R.setSize(sz.x, sz.y, false);
    return { u, sp: Math.hypot(S.p.vx || 0, S.p.vz || 0), ph: H.phase, face: S.p.face };
  });
  const strip = async (tag, n, gap) => { const fr = []; for (let i = 0; i < n; i++) { await pg.waitForTimeout(gap); fr.push(await frame()); } return { tag, fr }; };
  const out = [];
  await pg.keyboard.down('KeyW'); out.push(await strip('start walking', 8, 90)); await pg.waitForTimeout(1500);
  out.push(await strip('walking', 8, 90));
  await pg.keyboard.down('ShiftLeft'); out.push(await strip('into a run', 8, 90)); await pg.waitForTimeout(1500);
  out.push(await strip('running', 8, 90));
  await pg.keyboard.down('KeyD'); out.push(await strip('turning while running', 8, 90)); await pg.keyboard.up('KeyD');
  await pg.keyboard.up('ShiftLeft'); await pg.keyboard.up('KeyW'); out.push(await strip('stopping', 8, 90));
  fs.writeFileSync(path.join(OUT, 'walk.json'), JSON.stringify(out));
  for (const s of out) console.log(s.tag.padEnd(22), 'speed', s.fr.map(f => f.sp.toFixed(1)).join(' '));
  console.log(errs.length ? errs.slice(0, 5) : 'no errors');
  await b.close();
})();
