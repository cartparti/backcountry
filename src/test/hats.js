// hats.js: close-up renders of every hat on every hairstyle (front 3/4 and back 3/4), plus glasses and neckwear,
// so hair poking through a hat or an accessory floating off the head shows up. Writes hat_<hat>.png grids.
// usage: node hats.js <outdir> [hat,hat,...]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 900, height: 700 } }); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(2000);
  const opts = await pg.evaluate(async () => { const m = await import('./blocky.js'); return { hat: m.OPTIONS.hat.map(x => x[0]), hair: m.OPTIONS.hair.map(x => x[0]) }; });
  const hats = (ONLY || opts.hat);
  // render the head from a set of angles into data URLs, using the game's renderer and scene
  const shoot = () => pg.evaluate(async () => {
    const THREE = await import('three'); const bc = window.__bc, H = bc.HUMAN(), R = bc.renderer;
    const head = new THREE.Vector3(); H.jointWorld('head', head); head.y += 0.12;
    const yaw = H.root.parent ? H.root.parent.rotation.y : 0, cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    const out = [], sz = new THREE.Vector2(); R.getSize(sz); const pr = R.getPixelRatio();
    R.setPixelRatio(1); R.setSize(260, 260, false);
    for (const a of [0.55, Math.PI - 0.6, Math.PI / 2]) {
      const d = 1.25; cam.position.set(head.x + Math.sin(yaw + a) * d, head.y + 0.22, head.z + Math.cos(yaw + a) * d); cam.lookAt(head);
      R.render(bc.scene, cam); out.push(R.domElement.toDataURL('image/png'));
    }
    R.setPixelRatio(pr); R.setSize(sz.x, sz.y, false);
    return out;
  });
  fs.mkdirSync(OUT, { recursive: true });
  for (const hat of hats) {
    const rows = [];
    for (const hair of opts.hair) {
      await pg.evaluate(o => __bc.look(o), { hat, hair, hairC: '#c8742a', hatC: hat === 'none' ? undefined : '#3a4a5a' });
      await pg.waitForTimeout(120);
      rows.push(await shoot());
    }
    fs.writeFileSync(path.join(OUT, `hat_${hat}.json`), JSON.stringify({ hat, hair: opts.hair, rows }));
  }
  console.log(errs.length ? errs.slice(0, 5) : 'no errors');
  await b.close();
})();
