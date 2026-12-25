// Field-guide lineup: every species of a region in a row, frozen, for close-up shots of the models.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/eco';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(3000);
  await pg.evaluate(() => { __bc.travel('salt'); }); await pg.waitForTimeout(5000); await pg.evaluate(() => { __bc.tp(-6000, -2500); const S = __bc.S(); S.wx = { type: 'clear', t: 9999 }; __bc.wx.k = 0; }); await pg.waitForTimeout(6000);
  const groups = JSON.parse(process.env.GROUPS || '[["pronghorn","bison","horse","moose","goat","bear","cougar"],["coyote","redfox","kitfox","badger","bobcat","ringtail","jackrabbit","cottontail","snowshoe","prairiedog","marmot","pika"],["rocksquirrel","redsquirrel","antsquirrel","skunk","raccoon","beaver","porcupine","tortoise","gila","chuckwalla","collared","hornedlizard","whiptail","sideblotched","tarantula"],["sagegrouse","duskygrouse","ptarmigan","turkey","chukar","quail","roadrunner","burrowingowl","hornedowl","mallard","goose","pelican"],["goldeneagle","baldeagle","redtail","raven","vulture","peregrine","osprey","gull","jay","nutcracker","magpie","bluebird","meadowlark","bat","swallowtail"],["gbrattler","fadedrattler","mojaverattler","gophersnake"]]');
  let gi = 0;
  await pg.evaluate(() => { __bc.toggleView(); });
  for (const ids of groups) {
    await pg.evaluate(ids => {
      const F = __bc.FA(), S = __bc.S(); S.time = 11; F.clear(); F.update = () => {};
      const W = ids.map(id => { const sp = __bc.FSP[id]; return Math.max(0.35, (sp.m.span || 0) * 0.55, (sp.m.L || 0.3) * 1.15); });
      const tot = W.reduce((a, b) => a + b, 0) + ids.length * 0.2, D = Math.max(2.0, tot * 0.62);
      let x = -tot / 2;
      ids.forEach((id, k) => {
        const sp = __bc.FSP[id]; x += W[k] / 2;
        const a = F.add(sp, S.p.x + x, S.p.z + D, 99, 0); x += W[k] / 2 + 0.2;
        a.h = -Math.PI / 2 - 0.45; a.mesh.rotation.set(0, a.h, 0); a.state = 'idle'; a.spd = 0; a.ph = 1.2;
        const air = sp.hab === 'air' || sp.b === 'bat' || sp.b === 'flutter'; a.alt = air ? 1.0 : 0; a.fly = air ? 1 : 0;
        a.y = __bc.groundAt(a.x, a.z); a.mesh.position.set(a.x, a.y + a.alt, a.z); F.pose(a, 0.016);
        if (air) { a.B.wl.rotation.set(0, 0, 0.12); a.B.wr.rotation.set(0, 0, -0.12); a.mesh.rotation.z = 0; }
      });
      S.camYaw = Math.PI; S.camPitch = -0.16; S.p.face = 0; window.__zd = D;
    }, ids);
    await pg.waitForTimeout(2200);
    await pg.screenshot({ path: `${OUT}/zoo_${gi++}.png` });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
