// market.js test: the Trailhead phone store. Tiers by career earnings, region filter, buying (free delivery and courier),
// deliveries arriving, wearing bought gear, no signal. usage: node market.js <outdir> [mobile|port]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const mode = process.argv[3] || 'pc';
const VP = { pc: { viewport: { width: 1280, height: 760 } }, mobile: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, port: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } }[mode];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await b.newPage(VP); const errs = [];
  pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  await pg.click('#bNew'); await pg.waitForTimeout(1200); await pg.click('#crDone'); await pg.waitForTimeout(300); await pg.click('#crDone'); await pg.waitForTimeout(4000);
  await pg.evaluate(() => { __bc.MG().auto = true; });
  const tap = async sel => { await pg.click(sel); await pg.waitForTimeout(300); };
  const r = {};
  await pg.evaluate(() => __bc.PHN().open('home')); await pg.waitForTimeout(600);
  r.dockHasShop = !!(await pg.$('.ph-dock [data-go="shop"]'));
  await tap('.ph-dock [data-go="shop"]'); await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(OUT, `mk_shop_${mode}.png`) });
  r.cards = await pg.$$eval('.mk-card', c => c.length); r.locked = await pg.$$eval('.mk-card.locked', c => c.length);
  r.regionChip = await pg.$eval('.mk-regs .on', e => e.textContent);
  // buy a tier-1 item with free delivery
  await pg.evaluate(() => { __bc.S().cash = 5000; __bc.PHN().render(); }); await pg.waitForTimeout(200);
  const first = await pg.$eval('[data-buy]', e => e.dataset.buy); r.bought = first;
  await tap(`[data-buy="${first}"]`); r.dlg = await pg.$eval('#dlg h2', e => e.textContent);
  await pg.screenshot({ path: path.join(OUT, `mk_dlg_${mode}.png`) });
  await tap('#dlg [data-a="0"]');
  r.order = await pg.evaluate(() => ({ orders: __bc.S().orders.length, cash: __bc.S().cash }));
  // time passes: the order arrives, a message comes in
  await pg.evaluate(() => { __bc.PHN().close(); __bc.S().time += 7; }); await pg.waitForTimeout(3000); await pg.evaluate(() => __bc.PHN().open('shop')); await pg.waitForTimeout(500);
  r.arrived = await pg.evaluate(id => ({ inCloset: !!__bc.S().closet[id], orders: __bc.S().orders.length, msg: __bc.PHN().P.msgs[0].from }), first);
  // wear it from Your gear
  await tap('[data-mv="closet"]'); await tap(`[data-wear="${first}"]`);
  r.wearing = await pg.evaluate(id => { const S = __bc.S(), m = id; return S.gear && Object.values(S.gear).includes(m); }, first);
  // earn money: a tier unlocks with a message, and higher tiers become buyable
  await pg.evaluate(() => { __bc.PHN().close(); const S = __bc.S(); S.cash += 26000; }); await pg.waitForTimeout(3500); await pg.evaluate(() => __bc.PHN().open('shop')); await pg.waitForTimeout(500);
  r.tier = await pg.evaluate(() => ({ earned: __bc.S().earned, mk: __bc.S().mkTier, msg: __bc.PHN().P.msgs[0].text.slice(0, 40) }));
  await tap('[data-mv="browse"]'); await tap('.mk-regs [data-mr="alpine"]');
  r.alpineLocked = await pg.$$eval('.mk-card.locked', c => c.length);
  // courier: wear immediately
  const pro = await pg.$eval('[data-buy]', e => e.dataset.buy);
  await tap(`[data-buy="${pro}"]`); await tap('#dlg [data-a="1"]');
  r.courier = await pg.evaluate(id => ({ inCloset: !!__bc.S().closet[id], wearing: Object.values(__bc.S().gear).includes(id) }), pro);
  await pg.screenshot({ path: path.join(OUT, `mk_alpine_${mode}.png`) });
  // no signal: ordering refused
  await pg.evaluate(() => { window.__sig = __bc.PHN().E.signal; __bc.PHN().E.signal = () => 0; });
  const nx = await pg.$('[data-buy]'); if (nx) { const c0 = await pg.evaluate(() => __bc.S().cash); await nx.click(); await pg.waitForTimeout(300); r.noSignalBlocked = !(await pg.isVisible('#dlg')) && c0 === await pg.evaluate(() => __bc.S().cash); }
  console.log(mode, JSON.stringify(r)); console.log(errs.length ? errs.slice(0, 5) : 'no errors'); await b.close();
})();
