// Guns: buy, swap, fire, reload each gun; the Guns and Trade tabs; the gun in hand up close.
const { chromium } = require('playwright');
const path = require('path');
const OUT = '/tmp/claude-0/s/941083480021/scratchpad/guns'; require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; pg.on('pageerror', e => errs.push('PAGEERROR ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join('/home/user/backcountry/test/node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 240000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); if (await pg.$('.kit')) await pg.click('#crDone'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { __bc.MG().auto = true; __bc.travel('basin'); }); await pg.waitForTimeout(5000);
  // at the ranger station counter
  const res = await pg.evaluate(async () => {
    const S = __bc.S(), A = __bc.AREAS.find(a => a.id === 'hq'); __bc.tp(A.door.x, A.door.z + 1); S.cash = 20000; S.tool = 1;
    const out = [];
    S.inv.hides = 3; S.inv.antlers = 1; S.inv.venison = 4; S.inv.fish = [{ sp: 'trout', kg: 1.4 }, { sp: 'carp', kg: 4.1 }];
    return { cur: S.guns.cur, mag: S.guns.mag, ammo: S.guns.ammo };
  });
  console.log('start', JSON.stringify(res));
  await pg.keyboard.press('Tab'); await pg.waitForTimeout(500);
  await pg.evaluate(() => document.querySelector('#ptabs button[data-tab="trade"]').click()); await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${OUT}/trade.png` });
  const cash0 = await pg.evaluate(() => __bc.S().cash);
  await pg.click('[data-s1="hides"]'); await pg.waitForTimeout(200); await pg.click('[data-sf="1"]'); await pg.waitForTimeout(200);
  console.log('sold one hide + carp', await pg.evaluate(c => ({ gained: __bc.S().cash - c, hides: __bc.S().inv.hides, fish: __bc.S().inv.fish.length }), cash0));
  await pg.evaluate(() => document.querySelector('#ptabs button[data-tab="guns"]').click()); await pg.waitForTimeout(400);
  for (const id of ['r243', 'r300', 'l3030', 'l4570', 'a223', 'r22', 'sg12', 'sx20', 'm50', 'p44']) { const bt = await pg.$(`[data-gbuy="${id}"]`); if (bt) { await bt.click(); await pg.waitForTimeout(120); } }
  await pg.screenshot({ path: `${OUT}/gunstab.png`, fullPage: false });
  console.log('owned', await pg.evaluate(() => __bc.S().guns.own.join(',')));
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
  // fire every gun twice and reload
  const fired = await pg.evaluate(async () => {
    const S = __bc.S(), o = []; const sleep = ms => new Promise(r => setTimeout(r, ms));
    for (const id of S.guns.own) {
      __bc.equip(id); S.tool = 1; const m0 = S.guns.mag[id];
      __bc.shoot(); __bc.equip(id); __bc.shoot(); await sleep(150);
      o.push(`${id} ${m0}->${S.guns.mag[id]}`);
    }
    return o.join(' | ');
  });
  console.log('fired', fired);
  // gun in hand close-up, first person, a few guns
  for (const id of ['r3006', 'l3030', 'sg12', 'p44', 'm50']) {
    await pg.evaluate(id => { __bc.equip(id); const S = __bc.S(); S.tool = 1; __bc.cam(5); S.camYaw = S.p.face + Math.PI * 0.55; __bc.pitch(-0.3); }, id);
    await pg.waitForTimeout(900); await pg.screenshot({ path: `${OUT}/hand_${id}.png`, clip: { x: 340, y: 160, width: 600, height: 400 } });
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
})();
