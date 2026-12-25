// padtest.js: drives every menu with a fake gamepad (Steam Deck layout) and checks the highlight, A, B, LB/RB and sliders.
const { chromium } = require('playwright'); const path = require('path');
const OUT = process.argv[2] || '.';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(() => {
    const mk = () => ({ index: 0, id: 'Steam Deck', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    window.__pad = mk(); navigator.getGamepads = () => [window.__pad];
  });
  const pg = await ctx.newPage(); const errs = [];
  pg.on('pageerror', e => { if (!/AudioParam/.test(e.message)) errs.push(e.message); });
  await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
  await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
  const ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms);
  // hold a button long enough for a frame or two under the software renderer, then let go
  const press = async (i, ms = 260) => { await ev(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await wait(ms); await ev(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await wait(ms); };
  const cur = () => ev(() => { const e = document.querySelector('.padfocus'); return e ? (e.id || e.dataset.tab || e.dataset.go || e.textContent.trim().replace(/\s+/g, ' ').slice(0, 30)) : null; });
  const ok = [], bad = []; const check = (name, c, info) => (c ? ok : bad).push(name + (info !== undefined ? ' [' + JSON.stringify(info) + ']' : ''));
  const A = 0, B = 1, LB = 4, RB = 5, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
  await press(DOWN); // wakes pad mode
  let f = await cur(); check('title starts on New expedition', f === 'bNew', f);
  const f0 = f; await press(DOWN); f = await cur(); check('title down moves', f && f !== f0, [f0, f]);
  await press(UP); f = await cur(); check('title up returns', f === f0, f);
  // land on New expedition and press A
  for (let i = 0; i < 4 && (await cur()) !== 'bNew'; i++) await press(UP);
  check('focus New expedition', (await cur()) === 'bNew', await cur());
  await press(A); await wait(1500);
  check('creator open', await ev(() => !document.getElementById('creator').hidden));
  f = await cur(); check('creator highlight', !!f, f);
  await press(RB); await wait(300); const tab1 = await ev(() => document.querySelector('#crTabs .on') && document.querySelector('#crTabs .on').textContent);
  check('RB switches creator tab', /face/i.test(tab1 || ''), tab1);
  await press(LB); await wait(300);
  // walk the highlight down into the body and press a chip
  for (let i = 0; i < 3; i++) await press(DOWN);
  f = await cur(); check('creator body reachable', !!f, f);
  await pg.screenshot({ path: OUT + '/pad_creator.png' });
  // go to Start expedition
  await ev(() => { const n = window.__navSet; });
  for (let i = 0; i < 25 && (await cur()) !== 'crDone'; i++) await press(DOWN);
  if ((await cur()) !== 'crDone') for (let i = 0; i < 4 && (await cur()) !== 'crDone'; i++) await press(RIGHT);
  check('reach Next: starter kit', (await cur()) === 'crDone', await cur());
  await press(A); await wait(700);
  check('starter kit shows', await ev(() => document.querySelectorAll('.kit').length === 6));
  check('a kit card has the pad highlight', await ev(() => !!(document.querySelector('.padfocus') && document.querySelector('.padfocus').closest('.kit'))), await cur());
  await press(B); await wait(500);
  check('B goes back to the look', await ev(() => document.querySelectorAll('.kit').length === 0 && document.getElementById('crDone').textContent.startsWith('Next')));
  for (let i = 0; i < 25 && (await cur()) !== 'crDone'; i++) await press(DOWN);
  if ((await cur()) !== 'crDone') for (let i = 0; i < 4 && (await cur()) !== 'crDone'; i++) await press(RIGHT);
  await press(A); await wait(700);
  await press(DOWN); await press(A); await wait(300);
  const pick = await ev(() => document.querySelector('.kit.on[data-kit=rig]').dataset.id);
  check('pad picks another truck', pick !== 'ridgeback', pick);
  for (let i = 0; i < 25 && (await cur()) !== 'crDone'; i++) await press(DOWN);
  if ((await cur()) !== 'crDone') for (let i = 0; i < 4 && (await cur()) !== 'crDone'; i++) await press(RIGHT);
  check('reach Start expedition', (await cur()) === 'crDone', await cur());
  await press(A); await wait(1500);
  if (await ev(() => !document.getElementById('world').hidden)) { await pg.screenshot({ path: OUT + '/pad_world.png' }); f = await cur(); check('world highlight', !!f, f); for (let i = 0; i < 12 && (await cur()) !== 'wGo'; i++) await press(DOWN); await press(A); }
  await wait(4000);
  await ev(() => { __bc.MG().auto = true; });
  check('playing, no menu nav', await ev(() => !document.querySelector('.padfocus')));
  // Start opens the journal; RB/LB walk tabs; B closes
  await press(9); await wait(600);
  check('journal opens on Start', await ev(() => !document.getElementById('panel').hidden));
  const t0 = await ev(() => document.querySelector('#ptabs .on').dataset.tab);
  await press(RB); await wait(300); const t1 = await ev(() => document.querySelector('#ptabs .on').dataset.tab);
  await press(RB); await wait(300); const t2 = await ev(() => document.querySelector('#ptabs .on').dataset.tab);
  check('RB walks journal tabs', t0 !== t1 && t1 !== t2, [t0, t1, t2]);
  await press(LB); await wait(300); check('LB walks back', (await ev(() => document.querySelector('#ptabs .on').dataset.tab)) === t1);
  // settings tab: a slider moves with left/right
  await ev(() => __bc.openPanel('settings')); await wait(400);
  let sl = null; for (let i = 0; i < 14; i++) { const t = await ev(() => { const e = document.querySelector('.padfocus'); return e && e.tagName === 'INPUT' && e.type === 'range' ? e.value : null; }); if (t !== null) { sl = t; break; } await press(DOWN); }
  if (sl !== null) { await press(RIGHT); const v2 = await ev(() => document.querySelector('.padfocus').value); check('slider moves right', +v2 > +sl, [sl, v2]); }
  else check('slider reachable', false);
  await pg.screenshot({ path: OUT + '/pad_settings.png' });
  await press(B); await wait(600);
  check('B closes journal', await ev(() => document.getElementById('panel').hidden));
  // a town dialog: A buys, B closes
  await ev(() => { const A = __bc.area('town'); __bc.tp(A.x, A.z); }); await wait(2500);
  await ev(() => __bc.TOWN().shop('diner')); await wait(500);
  f = await cur(); check('dialog highlight', !!f, f);
  await pg.screenshot({ path: OUT + '/pad_dialog.png' });
  const h0 = await ev(() => __bc.S().cash);
  await press(A); await wait(500);
  check('A buys in dialog', (await ev(() => __bc.S().cash)) < h0, [h0, await ev(() => __bc.S().cash)]);
  if (await ev(() => __bc.DLG().on)) await press(B); await wait(400);
  check('dialog closed', await ev(() => !__bc.DLG().on));
  // the phone: open, move, A opens an app, B goes home then closes
  await ev(() => __bc.PHN().open('home')); await wait(600);
  f = await cur(); check('phone highlight', !!f, f);
  await press(RIGHT); await press(A); await wait(500);
  const app = await ev(() => __bc.PHN().app); check('A opens phone app', app && app !== 'home', app);
  await pg.screenshot({ path: OUT + '/pad_phone.png' });
  await press(B); await wait(400); check('B back to home screen', (await ev(() => __bc.PHN().app)) === 'home');
  await press(B); await wait(500); check('B closes phone', await ev(() => !__bc.PHN().on));
  // the garage: highlight lands in the parts list, RB changes category, B drives out
  await ev(() => __bc.openShop()); await wait(2500);
  f = await cur(); check('garage highlight', !!f, f);
  const c0 = await ev(() => { const o = document.querySelector('#shopCats .on'); return o && o.textContent; });
  await press(RB); await wait(400); const c1 = await ev(() => { const o = document.querySelector('#shopCats .on'); return o && o.textContent; });
  check('RB changes garage category', c0 !== c1, [c0, c1]);
  await pg.screenshot({ path: OUT + '/pad_garage.png' });
  await press(B); await wait(800); check('B leaves garage', await ev(() => !__bc.shop.on));
  // hints visible only in menus
  check('hint bar hidden in play', await ev(() => document.getElementById('padhints').hidden));
  console.log('PASS', ok.length, '\n ' + ok.join('\n '));
  console.log('FAIL', bad.length, '\n ' + bad.join('\n '));
  console.log(errs.length ? 'ERRORS\n' + errs.slice(0, 8).join('\n') : 'no errors');
  await b.close();
})();
