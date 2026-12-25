// padnav.js: gamepad (Steam Deck, Xbox, PlayStation) navigation for every menu.
// Whenever a menu is open, the D-pad or left stick moves a highlight between the things you can press,
// A presses, B goes back, LB/RB switch tabs, the right stick scrolls, and sliders move with left/right.
// The game asks `active` each frame and leaves its own gamepad actions alone while it is true.
const ROOTS = [ // topmost first: [selector, how B goes back]
  ['#dlg', 'dlg'], ['#phone', 'phone'], ['#shop', 'shop'], ['#panel', 'panel'], ['#bigmap', 'bigmap'], ['#world', 'world'], ['#creator', 'creator'], ['#title', 'title'],
];
const PICK = 'button, [data-a], [data-go], [data-mi], [data-tab], [data-i], .chip, .part, .sw, .tab, .wpin, input, select, a[href], [tabindex="0"]';
export class PadNav {
  constructor(E) {
    this.E = E; this.active = false; this.root = null; this.cur = null; this.prev = []; this.rep = 0; this.dir = null; this.lastRoot = null;
    const st = document.createElement('style');
    st.textContent = `.padfocus{outline:3px solid #fff!important;outline-offset:3px!important;box-shadow:0 0 0 7px rgba(120,200,255,.45),0 0 22px rgba(120,200,255,.5)!important;position:relative;z-index:1;filter:brightness(1.12)}
#padhints{position:fixed;left:calc(14px + env(safe-area-inset-left));bottom:calc(10px + env(safe-area-inset-bottom));display:flex;gap:16px;padding:7px 14px;border-radius:999px;background:rgba(14,16,18,.82);color:#f3ead8;font:600 13px/1 Inter,system-ui,sans-serif;z-index:9999;pointer-events:none;letter-spacing:.02em;box-shadow:0 4px 18px rgba(0,0,0,.35)}
#padhints[hidden]{display:none}#padhints b{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 5px;margin-right:6px;border-radius:11px;background:#f3ead8;color:#15181a;font-size:12px}
#padhints b.a{background:#5fbf6a;color:#0d1a0f}#padhints b.b{background:#e2604f;color:#1f0b08}`;
    document.head.appendChild(st);
    const h = this.hints = document.createElement('div'); h.id = 'padhints'; h.hidden = true; document.body.appendChild(h);
  }
  vis(el) {
    if (!el || !el.isConnected || el.hidden) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) { if (e.hidden) return false; const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } // opacity is ignored: menus fade in from 0
    const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2;
  }
  findRoot() {
    if (this.E.minigame && this.E.minigame()) return null; // minigames read the pad themselves
    for (const [sel, kind] of ROOTS) { const el = document.querySelector(sel); if (el && this.vis(el) && (kind !== 'phone' || document.body.classList.contains('phoneon')) && (kind !== 'shop' || document.body.classList.contains('inshop'))) return { el, kind }; }
    return null;
  }
  items() {
    const R = this.root.el, all = [...R.querySelectorAll(PICK)];
    // anything else with a pointer cursor counts as pressable (cards, rows, app icons)
    for (const e of R.querySelectorAll('*')) if (!all.includes(e) && getComputedStyle(e).cursor === 'pointer' && !(e.parentElement && getComputedStyle(e.parentElement).cursor === 'pointer')) all.push(e);
    return all.filter(e => !e.disabled && !e.closest('[data-nopad]') && this.vis(e) && !all.some(o => o !== e && o.contains(e) && o.tagName === 'BUTTON'))
      .filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth || this.scroller(e); });
  }
  scroller(el) { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)) return e; } return null; }
  setCur(el) {
    if (this.cur) this.cur.classList.remove('padfocus');
    this.cur = el; if (!el) return;
    el.classList.add('padfocus'); try { el.focus({ preventScroll: true }); } catch (e) { }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  first(list) {
    // a hot/primary button, then the selected tab's content, then the top-left item
    const by = id => list.find(e => e.id === id);
    const topLeft = l => l.slice().sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return (x.top - y.top) * 3 + (x.left - y.left); })[0];
    const k = this.root && this.root.kind;
    if (k === 'panel') { const inBody = list.filter(e => e.closest('#pbody')); return topLeft(inBody) || list.find(e => e.classList.contains('on')) || topLeft(list); }
    if (k === 'shop') { const parts = list.filter(e => e.closest('#shopList')); return parts.find(e => e.classList.contains('on')) || parts[0] || topLeft(list); }
    if (k === 'dlg') { const acts = list.filter(e => e.closest('footer')); return acts.find(e => e.classList.contains('hot')) || acts[0] || topLeft(list); }
    return by('bContinue') || by('bNew') || by('wGo') || list.find(e => e.classList.contains('hot')) || by('crDone') || list.slice().sort((a, b) => { const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(); return (x.top - y.top) * 3 + (x.left - y.left); })[0];
  }
  move(dx, dy) {
    const list = this.items(); if (!list.length) return;
    if (!this.cur || !list.includes(this.cur)) { this.setCur(this.first(list)); return; }
    const a = this.cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = 1e9;
    for (const e of list) {
      if (e === this.cur) continue;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      // distance along the pressed direction must be positive; edges count so wide rows line up
      const along = dx ? (dx > 0 ? r.left - a.right + 1 : a.left - r.right + 1) : (dy > 0 ? r.top - a.bottom + 1 : a.top - r.bottom + 1);
      const fwd = dx ? (x - ax) * dx : (y - ay) * dy; if (fwd <= 2 || along < -Math.min(a.width, a.height) * 0.5) continue;
      const side = dx ? Math.max(0, Math.max(r.top - a.bottom, a.top - r.bottom)) : Math.max(0, Math.max(r.left - a.right, a.left - r.right));
      const off = dx ? Math.abs(y - ay) : Math.abs(x - ax);
      const sc = Math.max(0, along) + side * 4 + off * 0.35;
      if (sc < bs) { bs = sc; best = e; }
    }
    if (best) { this.setCur(best); this.E.tick && this.E.tick(); }
    else { const sc = this.scroller(this.cur); if (sc) sc.scrollBy({ top: dy * 120, left: dx * 120 }); }
  }
  press() {
    const el = this.cur; if (!el || !el.isConnected) { this.move(0, 0); return; }
    if (el.tagName === 'INPUT' && (el.type === 'checkbox' || el.type === 'radio')) { el.click(); return; }
    if (el.tagName === 'INPUT' || el.tagName === 'SELECT') { el.focus(); return; }
    // pointer-driven handlers first, then click
    for (const t of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerType: 'mouse' }));
    el.click();
  }
  slide(el, d) {
    if (el.tagName === 'SELECT') { el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + d)); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    if (el.tagName === 'INPUT' && el.type === 'range') { const st = +el.step || (el.max - el.min) / 20; el.value = Math.max(+el.min, Math.min(+el.max, +el.value + d * st)); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    return false;
  }
  back() {
    const k = this.root.kind, E = this.E;
    if (k === 'dlg') E.closeDlg();
    else if (k === 'phone') E.phoneBack();
    else if (k === 'shop') E.closeShop();
    else if (k === 'panel' || k === 'bigmap' || k === 'world') E.closePanels();
    else if (k === 'creator' && document.querySelector('#crTabs .kitTitle')) document.getElementById('crRand').click(); // starter kit: B goes back to the look
  }
  tab(d) {
    const R = this.root.el;
    const bar = R.querySelector('#ptabs, #crTabs, #shopCats, .ph-tabs, [role=tablist]'); if (!bar) return;
    const tabs = [...bar.querySelectorAll('button, [data-tab]')].filter(e => this.vis(e)); if (!tabs.length) return;
    let i = tabs.findIndex(e => e.classList.contains('on') || e.classList.contains('sel') || e.getAttribute('aria-selected') === 'true'); if (i < 0) i = 0;
    const n = tabs[(i + d + tabs.length) % tabs.length]; n.click(); this.E.tick && this.E.tick();
    n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    setTimeout(() => { const list = this.items(); const on = list.find(e => e.classList.contains('on') && bar.contains(e)); this.setCur(on || this.first(list)); }, 30);
  }
  // called every frame with the first connected gamepad (or none)
  tick(dt, gp) {
    const root = this.findRoot();
    const was = this.active;
    this.active = !!(root && gp && this.E.padMode());
    document.body.classList.toggle('padnav', this.active && root.kind !== 'title');
    if (!this.active) { if (this.cur) this.setCur(null); this.hints.hidden = true; this.lastRoot = null; if (gp) this.prev = gp.buttons.map(b => b.pressed || b.value > 0.4); return; }
    this.root = root;
    const btn = i => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.4));
    const tp = i => btn(i) && !this.prev[i];
    if (!was) { this.prev = gp.buttons.map((b, i) => btn(i)); this.wake = true; } // a press that opened the menu shouldn't also act inside it
    // root changed (dialog opened, tab redrawn): pick a sensible start
    if (this.lastRoot !== root.el || !this.cur || !this.cur.isConnected || !root.el.contains(this.cur)) { this.lastRoot = root.el; const list = this.items(); this.setCur(list.length ? this.first(list) : null); }
    else if (!this.cur.classList.contains('padfocus')) this.cur.classList.add('padfocus');
    { const ae = document.activeElement; // follow focus that the game moves itself (a new step, a re-rendered list)
      if (ae && ae !== this.lastAE && ae !== this.cur && ae !== document.body && root.el.contains(ae) && ae.matches('button, input, select, a, [tabindex]')) this.setCur(ae);
      this.lastAE = ae; }
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
    let dx = btn(15) ? 1 : btn(14) ? -1 : Math.abs(ax) > 0.55 && Math.abs(ax) > Math.abs(ay) ? Math.sign(ax) : 0;
    let dy = btn(13) ? 1 : btn(12) ? -1 : Math.abs(ay) > 0.55 && Math.abs(ay) >= Math.abs(ax) ? Math.sign(ay) : 0;
    const d = dx || dy ? dx + ',' + dy : null;
    if (this.wake) { this.wake = false; this.dir = d; this.rep = 0.38; }
    else if (d !== this.dir) { this.dir = d; this.rep = 0.38; if (d) this.step(dx, dy); }
    else if (d) { this.rep -= dt; if (this.rep <= 0) { this.rep = 0.11; this.step(dx, dy); } }
    if (tp(0)) this.press();
    if (tp(1)) this.back();
    if (tp(4)) this.tab(-1);
    if (tp(5)) this.tab(1);
    // right stick scrolls whatever the highlight sits in
    const ry = gp.axes[3] || 0; if (Math.abs(ry) > 0.2 && root.kind !== 'shop') { const sc = (this.cur && this.scroller(this.cur)) || root.el.querySelector('.dlg-body, #pbody, .ph-body, #shopList'); if (sc) sc.scrollTop += ry * 900 * dt; }
    this.prev = gp.buttons.map((b, i) => btn(i));
    const hasTabs = !!root.el.querySelector('#ptabs, #crTabs, #shopCats');
    this.hints.innerHTML = `<span><b class="a">A</b>Select</span><span><b class="b">B</b>Back</span>${hasTabs ? '<span><b>LB</b><b>RB</b>Tabs</span>' : ''}`;
    this.hints.hidden = root.kind === 'title';
  }
  step(dx, dy) { if (this.cur && dx && this.slide(this.cur, dx)) return; this.move(dx, dy); }
}
