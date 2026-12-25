// uiaudit.js: drives every HUD state and menu on several screens and reports layout problems.
// node uiaudit.js <out> [profile,profile] [state,state]
// Profiles: phoneL (iPhone landscape), phoneP (iPhone portrait), se (small phone landscape), deck (Steam Deck 1280x800, gamepad), pc (1440x900)
// Checks, per state: buttons covered by something else (the button under its own centre is not the button),
// interactive things off-screen, text clipped by its box, tap targets under 40 px on touch, text under 11 px,
// HUD widgets overlapping each other, low text contrast on solid backgrounds.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const OUT = process.argv[2] || '.';
const PROF = {
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  phoneP: { viewport: { width: 390, height: 750 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  se: { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  deck: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, pad: true },
  pc: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const only = process.argv[3] ? process.argv[3].split(',') : Object.keys(PROF);
const onlyS = process.argv[4] ? process.argv[4].split(',') : null;

// runs in the page: collect problems for the current screen
function audit() {
  const vw = innerWidth, vh = innerHeight, out = [];
  const vis = el => { if (!el.isConnected) return false; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05 || e.hidden) return false; } const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1; };
  const name = el => { let n = el.tagName.toLowerCase(); if (el.id) n += '#' + el.id; else if (el.className && typeof el.className === 'string') n += '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.'); const t = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 28); let p = el.parentElement, pid = ''; while (p && !pid) { pid = p.id; p = p.parentElement; } return n + (pid ? ' in #' + pid : '') + (t ? ` "${t}"` : ''); };
  const touch = document.body.classList.contains('touch');
  const modal = ['#dlg', '#mg', '#phone', '#panel', '#bigmap', '#world', '#creator'].map(q => document.querySelector(q)).find(e => e && vis(e) && (e.id !== 'phone' || document.body.classList.contains('phoneon')));
  const inScope = el => !modal || modal.contains(el);
  // clipped by a scrolling ancestor? then off-screen is fine (it scrolls)
  const scroller = el => { for (let e = el.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)) return e; } return null; };
  const clickables = [...document.querySelectorAll('button, [data-a], .slot, .chip, .tab, .part, .sw, a, input, select, [role=button], .wpin, .ph-app, .app')].filter(vis).filter(inScope);
  for (const el of clickables) {
    const r = el.getBoundingClientRect();
    const sc = scroller(el);
    const box = sc ? sc.getBoundingClientRect() : { left: 0, top: 0, right: vw, bottom: vh };
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    if (cx < box.left || cx > box.right || cy < box.top || cy > box.bottom) { if (!sc) out.push(['offscreen', name(el), [r.left | 0, r.top | 0, r.width | 0, r.height | 0]]); continue; }
    if (!sc && (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)) out.push(['partly-offscreen', name(el), [r.left | 0, r.top | 0, r.right | 0, r.bottom | 0]]);
    if (getComputedStyle(el).pointerEvents === 'none') continue;
    const h = document.elementFromPoint(Math.min(vw - 1, Math.max(0, cx)), Math.min(vh - 1, Math.max(0, cy)));
    if (h && h !== el && !el.contains(h) && !h.contains(el)) out.push(['covered', name(el), 'by ' + name(h)]);
    if (touch && Math.min(r.width, r.height) < 40 && !el.closest('#tbtnrow') && !(el.tagName === 'INPUT' && el.type === 'range') && !el.matches('.ph-home')) out.push(['small-tap', name(el), [r.width | 0, r.height | 0]]);
  }
  // text: too small, clipped
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); const seen = new Set();
  while (walker.nextNode()) {
    const t = walker.currentNode; if (!t.nodeValue.trim()) continue; const el = t.parentElement; if (!el || seen.has(el) || !vis(el) || !inScope(el)) continue; seen.add(el);
    if (el.closest('canvas, svg, #loading, #pworld, .ph-clock-sm')) continue;
    const s = getComputedStyle(el), fs = parseFloat(s.fontSize);
    if (fs < 11 && !el.closest('#tip')) out.push(['tiny-text', name(el), fs + 'px']);
    // clipped: the text box wider/taller than an overflow:hidden ancestor box
    const rg = document.createRange(); rg.selectNodeContents(t); const tr = rg.getBoundingClientRect(); if (!tr.width) continue;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const es = getComputedStyle(e); if (/(auto|scroll)/.test(es.overflowX + es.overflowY)) break; if (!/(hidden|clip)/.test(es.overflowX + es.overflowY)) continue;
      if (es.textOverflow === 'ellipsis' && e === el) break;
      const er = e.getBoundingClientRect();
      if (tr.right > er.right + 2 || tr.left < er.left - 2 || tr.bottom > er.bottom + 2 || tr.top < er.top - 2) { if (!/(auto|scroll)/.test(es.overflowY)) out.push(['clipped', name(el), 'in ' + name(e)]); }
      break;
    }
    if (tr.right > vw + 1 || tr.left < -1 || tr.bottom > vh + 1) { if (!scroller(el)) out.push(['text-offscreen', name(el), [tr.left | 0, tr.top | 0, tr.right | 0, tr.bottom | 0]]); }
    // contrast against a solid background
    let bg = null; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; const m = c.match(/[\d.]+/g); if (m && (m[3] === undefined || +m[3] > 0.75)) { bg = m.map(Number); break; } if (getComputedStyle(e).backgroundImage !== 'none') break; }
    const fg = s.color.match(/[\d.]+/g).map(Number);
    if (bg && (fg[3] === undefined || fg[3] > 0.5)) {
      const L = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const a = L(fg), b = L(bg), cr = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (cr < (fs >= 18 ? 3 : 4.5)) out.push(['contrast', name(el), cr.toFixed(2)]);
    }
  }
  // HUD widgets overlapping one another (fixed things that are not full-screen layers)
  const W = [...document.querySelectorAll('body *')].filter(e => { const s = getComputedStyle(e); if (s.position !== 'fixed' && !(s.position === 'absolute' && e.parentElement && ['hud', 'touch', 'vhud', 'tbtns'].includes(e.parentElement.id))) return false; if (!vis(e)) return false; const r = e.getBoundingClientRect(); if (r.width * r.height > vw * vh * 0.45) return false; if (/zone$/.test(e.id) || e.id === 'xhair' || e.id === 'fade' || e.id === 'vig' || e.id === 'gVig') return false; return true; });
  const wid = modal ? [] : W.filter(e => !W.some(o => o !== e && o.contains(e)));
  for (let i = 0; i < wid.length; i++) for (let j = i + 1; j < wid.length; j++) {
    const a = wid[i].getBoundingClientRect(), b = wid[j].getBoundingClientRect();
    const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left), iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (ix > 3 && iy > 3) out.push(['overlap', name(wid[i]), name(wid[j]) + ` ${ix | 0}x${iy | 0}`]);
  }
  return { out, widgets: wid.map(e => { const r = e.getBoundingClientRect(); return [name(e).slice(0, 40), r.left | 0, r.top | 0, r.width | 0, r.height | 0]; }) };
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const report = {};
  for (const pk of only) {
    const P = PROF[pk]; const ctx = await b.newContext({ viewport: P.viewport, deviceScaleFactor: P.deviceScaleFactor, isMobile: !!P.isMobile, hasTouch: !!P.hasTouch });
    if (P.pad) await ctx.addInitScript(() => {
      // a fake gamepad that the test drives through window.__pad
      const mk = () => ({ index: 0, id: 'Steam Deck', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
      window.__pad = mk(); navigator.getGamepads = () => [window.__pad];
      window.__press = async (i, ms = 90) => { const p = window.__pad; p.buttons[i] = { pressed: true, value: 1 }; await new Promise(r => setTimeout(r, ms)); p.buttons[i] = { pressed: false, value: 0 }; await new Promise(r => setTimeout(r, ms)); };
      window.__axis = (i, v) => { window.__pad.axes[i] = v; };
    });
    const pg = await ctx.newPage(); const errs = [];
    pg.on('pageerror', e => { if (!/AudioParam/.test(e.message)) errs.push(e.message); });
    await pg.route('https://cdn.jsdelivr.net/npm/three@0.170.0/**', r => r.fulfill({ path: path.join(__dirname, 'node_modules/three', r.request().url().split('three@0.170.0/')[1]), contentType: 'application/javascript' }));
    await pg.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
    await pg.goto('http://localhost:8123/index.html'); await pg.waitForSelector('#tbtnrow:not([hidden])', { timeout: 180000 });
    const ev = (f, a) => pg.evaluate(f, a), wait = ms => pg.waitForTimeout(ms);
    const R = report[pk] = {};
    const shot = async (st, prep) => {
      if (onlyS && !onlyS.includes(st)) return;
      try { if (prep) await prep(); } catch (e) { R[st] = { error: String(e).slice(0, 200) }; return; }
      await wait(450);
      const a = await ev(audit); R[st] = a.out; R[st + ':widgets'] = a.widgets;
      await pg.screenshot({ path: `${OUT}/ua_${pk}_${st}.png` });
    };
    const reset = async () => { await ev(() => { const B = __bc; B.DLG() && B.DLG().close(); B.PHN() && B.PHN().close(); B.closePanels && B.closePanels(); if (B.shop.on) B.closeShop(); }); await wait(300); };
    if (P.pad) await ev(() => __axis(0, 0.5)), await wait(200), await ev(() => __axis(0, 0));
    await shot('title');
    await pg.click('#bNew'); await wait(1500);
    await shot('creator');
    for (const t of ['1', '2', '3', '4']) await shot('creator' + t, async () => { const tabs = await pg.$$('#crTabs button'); if (tabs[+t]) await tabs[+t].click(); else throw 'no tab'; });
    await pg.click('#crDone'); await pg.waitForTimeout(400); if (await pg.$('.kit')) { await shot('kit'); await pg.click('#crDone'); } await wait(1200);
    if (await pg.isVisible('#world')) { await shot('worldstart'); const go = await pg.$('#wGo'); if (go) await go.click(); }
    await wait(3500);
    await ev(() => { __bc.MG().auto = true; __bc.S().cash = 42000; __bc.S().time = 11; });
    await shot('hud');
    await shot('hud_busy', async () => { await ev(() => { const B = __bc; B.toast('Bull elk bugling to the north-east, 400 m'); B.toast('+$1,250 · Fishing Derby, 1st place'); B.toast('Weather: thunderstorms building this afternoon'); B.showBanner({ name: 'Juniper Basin', blurb: 'Sagebrush flats and cottonwood creeks under the Wasatch.' }); B.showCard('Skill up', 'Tracking 4: blood trails glow longer.', 'star'); B.setTool(1); }); });
    await wait(4000);
    await shot('hunt', async () => { await ev(() => { const B = __bc; B.HUNTFX.spook = { herd: -1, at: performance.now() + 1e6, why: 'heard you running', kind: 'elk' }; B.showCard('Double-lung shot', 'Bull elk · 312 m · Clean, ethical kill.', 'hide', B.HUNTFX.shotSVG(0.4, 1.15, 'lungs')); B.setTool(1); }); await wait(1200); });
    await ev(() => { __bc.HUNTFX.spook = null; });
    for (const tab of ['pack', 'log', 'guide', 'places', 'ranger', 'skills', 'records', 'guns', 'optics', 'trophies', 'album', 'friends', 'controls', 'settings']) await shot('panel_' + tab, async () => { await reset(); await ev(t => __bc.openPanel(t), tab); });
    await shot('bigmap', async () => { await reset(); await ev(() => __bc.openMap()); });
    await shot('world', async () => { await reset(); await ev(() => __bc.openWorld('travel')); });
    for (const app of ['home', 'map', 'quests', 'tags', 'camera', 'feed', 'msgs', 'weather', 'ranger', 'shop']) await shot('phone_' + app, async () => { await reset(); await ev(a => __bc.PHN().open(a), app); await wait(400); });
    for (const sub of ['today', 'badges', 'explore', 'journal', 'kit']) await shot('phone_log_' + sub, async () => { await reset(); await ev(t => { __bc.PHN().open('log'); __bc.PHN().go('log', t); }, sub); await wait(400); });
    await shot('bigtext', async () => { await reset(); await ev(() => { const B = __bc; document.body.classList.add('bigtext'); B.toast('Bull elk bugling to the north-east, 400 m'); B.toast('Daily challenge done: Land 2 fish · +$120'); B.S().guide = { i: 3, b: null, on: true }; }); await wait(900); });
    await ev(() => { document.body.classList.remove('bigtext'); __bc.S().guide.on = false; });
    // town counters and people
    const T = await ev(() => { const A = __bc.area('town'); return { x: A.x, z: A.z }; });
    await reset(); await ev(([x, z]) => { __bc.tp(x, z); }, [T.x, T.z]); await wait(2500);
    for (const id of ['diner', 'hardware', 'saloon', 'processor', 'taxidermy', 'church']) await shot('dlg_' + id, async () => { await reset(); await ev(i => __bc.TOWN().shop(i), id); });
    await shot('dlg_talk', async () => { await reset(); await ev(() => { const T = __bc.TOWN(); T.talk(T.folk[0]); }); });
    await shot('dlg_board', async () => { await reset(); await ev(() => __bc.TOWN().board()); });
    await shot('dlg_office', async () => { await reset(); await ev(() => __bc.LAND().office()); });
    await shot('dlg_livery', async () => { await reset(); await ev(() => __bc.HOR().livery()); });
    await reset();
    await shot('drive', async () => { await ev(() => { const S = __bc.S(); __bc.tp(S.veh.x + 3, S.veh.z); }); await wait(800); await ev(() => { __bc.S().inTruck = true; }); await wait(1200); });
    await ev(() => { __bc.S().inTruck = false; }); await wait(600);
    await shot('ride', async () => { await ev(() => { const S = __bc.S(); S.stable = { horses: [{ name: 'Juniper', coat: 0, bond: 40, water: 1 }], mule: null, active: 0 }; const H = __bc.HOR(); H.spawnHorse(S.p.x + 1.5, S.p.z); H.mount(); }); await wait(1200); });
    await ev(() => __bc.dismountAll());
    await shot('race', async () => { await ev(() => { const T = __bc.TOWN(); T.startRace && T.startRace('barrel'); }); await wait(600); });
    await ev(() => __bc.dismountAll());
    await shot('boat', async () => { await ev(() => { const R = __bc.RIV(), A = __bc.area('hq'); let sp = null; for (let r = 50; r < 2500 && !sp; r += 25) for (let a = 0; a < 6.283; a += 0.1) { const x = A.x + Math.sin(a) * r, z = A.z + Math.cos(a) * r; if (R.inRiver(x, z)) { sp = { x, z }; break; } } const S = __bc.S(); S.river = { boats: { raft: 1 }, pfd: true, dry: true, runs: {}, flips: 0 }; __bc.tp(sp.x, sp.z); R.launch('raft', sp.x, sp.z, 0); }); await wait(1500); });
    await ev(() => __bc.dismountAll());
    await shot('fish', async () => { await ev(() => { __bc.setTool(2); }); await wait(300); });
    await shot('scope', async () => { await ev(() => { __bc.setTool(1); __bc.I.aim = true; }); await wait(500); });
    await shot('buried', async () => { await ev(() => { const H = __bc.HAZ(); H.bury && H.bury(); }); await wait(500); });
    await ev(() => { const H = __bc.HAZ(); H.unbury && H.unbury(); });
    await shot('minigame', async () => { await ev(() => { __bc.MG().auto = false; __bc.tyreGame && __bc.tyreGame(); }); await wait(800); });
    await ev(() => { __bc.MG().auto = true; const M = __bc.MG(); if (M.on) M.quit(); });
    await shot('shop', async () => { await reset(); await ev(() => __bc.openShop()); await wait(2500); });
    R.errors = errs;
    await ctx.close();
  }
  fs.writeFileSync(`${OUT}/uiaudit.json`, JSON.stringify(report, null, 1));
  // summary
  for (const [pk, R] of Object.entries(report)) {
    console.log('==', pk, 'errors:', R.errors.length ? R.errors.slice(0, 3) : 'none');
    for (const [st, v] of Object.entries(R)) { if (st.endsWith(':widgets') || st === 'errors') continue; if (!Array.isArray(v)) { console.log(' ', st, v); continue; } if (v.length) console.log(' ', st, v.length, JSON.stringify(v.slice(0, 40))); }
  }
  await b.close();
})();
