// minigames.js: short hands-on moments, each built around its own mechanic.
//   dress    field dressing      trace the cut with a steady knife, steer clear of the organs
//   call     game calling        sing the call's pitch shape with your voice (pitch = height)
//   fight    fish fight          rod-side pressure against runs, dives and leaps, then net it
//   flycast  fly fishing         back-cast / forward-cast rhythm, mend the drift, set the hook
//   crux     climbing crux       keep your centre of gravity over your holds while you reach
//   lugs     tyre change         pump the jack, spin the nuts off, torque them on in a star
//   misfire  engine diagnosis    listen to the idle, pull plug wires to find the dead cylinder
//   weld     patch weld          ride the seam and manage heat as the plate slides past
//   fire     fire lighting       scrape sparks onto tinder, nurse the ember with breaths
//   pan      panning for silver  swirl and tilt so the sand washes out and the flakes stay
//   cook     camp skillet        flip and plate several things that cook at different speeds
// One canvas, one input model: a pointer (mouse / finger), or a stick / arrow keys moving a cursor,
// plus one action (click, tap, Space / E, gamepad A).
const W = 720, H = 405;
const C = { bg: '#14211b', bg2: '#1c3027', cream: '#f3eee2', muted: '#9aa49c', blaze: '#e9853a', gold: '#e8c46a', red: '#e0523a', green: '#69b86a', teal: '#52d6a8', blue: '#3f7fb0' };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, rand = (a, b) => a + Math.random() * (b - a);
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const DISP = '"Barlow Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif';
const grade = q => q >= 0.9 ? 'A' : q >= 0.75 ? 'B' : q >= 0.55 ? 'C' : q >= 0.35 ? 'D' : 'F';

function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function text(g, s, x, y, size = 18, col = C.cream, align = 'left', weight = 800) { g.font = `${weight} ${size}px ${DISP}`; g.fillStyle = col; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(s, x, y); }
function bar(g, x, y, w, h, v, col, label, zone) {
  rr(g, x, y, w, h, h / 2); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill();
  if (zone) { g.fillStyle = 'rgba(105,184,106,.35)'; g.fillRect(x + w * zone[0], y, w * (zone[1] - zone[0]), h); }
  rr(g, x, y, Math.max(h, w * clamp(v, 0, 1)), h, h / 2); g.fillStyle = col; g.fill();
  if (label) text(g, label, x, y - 9, 12, C.muted, 'left', 700);
}
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function segDist(px, py, ax, ay, bx, by) { const vx = bx - ax, vy = by - ay, l = vx * vx + vy * vy || 1; const t = clamp(((px - ax) * vx + (py - ay) * vy) / l, 0, 1); return [dist(px, py, ax + vx * t, ay + vy * t), t]; }
// distance from p to a polyline and the arc-length fraction of the nearest point
function polyNear(pts, px, py) {
  let best = 1e9, bu = 0, acc = 0; const L = []; let tot = 0;
  for (let i = 1; i < pts.length; i++) { const l = dist(...pts[i - 1], ...pts[i]); L.push(l); tot += l; }
  for (let i = 1; i < pts.length; i++) { const [d, t] = segDist(px, py, ...pts[i - 1], ...pts[i]); if (d < best) { best = d; bu = (acc + t * L[i - 1]) / tot; } acc += L[i - 1]; }
  return [best, bu];
}
function polyAt(pts, u) {
  let tot = 0; const L = []; for (let i = 1; i < pts.length; i++) { const l = dist(...pts[i - 1], ...pts[i]); L.push(l); tot += l; }
  let s = u * tot; for (let i = 1; i < pts.length; i++) { if (s <= L[i - 1]) { const t = s / L[i - 1]; return [lerp(pts[i - 1][0], pts[i][0], t), lerp(pts[i - 1][1], pts[i][1], t)]; } s -= L[i - 1]; }
  return pts.at(-1);
}
const curve = (pts, n = 24) => { // smooth a few control points into a polyline (Catmull-Rom)
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map(j => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3))); }
  }
  out.push(pts.at(-1)); return out;
};

// ---------------------------------------------------------------- the host
export class Minigames {
  constructor(env) {
    this.env = env; this.active = null;
    const el = document.createElement('div'); el.id = 'mg'; el.hidden = true;
    el.innerHTML = `<div id="mgBox" class="px"><div id="mgHead"><span id="mgKick"></span><h3 id="mgTitle"></h3><p id="mgHint"></p></div><canvas id="mgCv"></canvas><div id="mgFoot"><span id="mgStat"></span><button class="btn ghost" id="mgQuit">Give up</button></div></div>`;
    document.body.appendChild(el); this.el = el;
    this.cv = el.querySelector('#mgCv'); this.g = this.cv.getContext('2d');
    this.In = { x: W / 2, y: H / 2, down: false, pressed: false, released: false, sx: 0, sy: 0, mode: 'pointer', alt: false, altP: false };
    const pos = e => { const r = this.cv.getBoundingClientRect(); this.In.x = (e.clientX - r.left) / r.width * W; this.In.y = (e.clientY - r.top) / r.height * H; this.In.mode = 'pointer'; this.In.touch = e.pointerType === 'touch'; };
    this.cv.addEventListener('pointerdown', e => { e.preventDefault(); this.cv.setPointerCapture(e.pointerId); pos(e); this._down(true); });
    this.cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || this.In.down) pos(e); });
    this.cv.addEventListener('pointerup', e => { pos(e); this._down(false); });
    this.cv.addEventListener('pointercancel', () => this._down(false));
    this.keys = new Set();
    addEventListener('keydown', e => {
      if (!this.active) return;
      const k = e.code; this.keys.add(k); e.preventDefault(); e.stopPropagation();
      if ((k === 'Space' || k === 'KeyE' || k === 'Enter') && !e.repeat) this._down(true);
      if ((k === 'KeyS' || k === 'ArrowDown' || k === 'KeyQ') && !e.repeat) this.In.altP = true;
      if (k === 'Escape') this.quit();
      if (/Arrow|Key[WASD]/.test(k)) this.In.mode = 'keys';
    }, true);
    addEventListener('keyup', e => { if (!this.active) return; this.keys.delete(e.code); if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'Enter') this._down(false); e.stopPropagation(); }, true);
    el.querySelector('#mgQuit').addEventListener('click', () => this.quit());
    this.padA = false; this.padB = false; this.padX = false;
  }
  _down(v) { if (v && !this.In.down) this.In.pressed = true; if (!v && this.In.down) this.In.released = true; this.In.down = v; }
  get on() { return !!this.active; }
  run(id, opts = {}) {
    if (this.active) this.finish({ ok: false, quit: true });
    if (this.auto) return Promise.resolve({ ok: true, q: 0.8, flakes: 3, auto: true, title: 'Auto' }); // test runs skip the hands-on part
    const G = GAMES[id](opts, this.env);
    $set(this.el, '#mgKick', G.kicker || 'Skill'); $set(this.el, '#mgTitle', G.title); $set(this.el, '#mgHint', this.env.touch ? (G.hintTouch || G.hint) : G.hint);
    this.el.hidden = false; this.resize(); this.In.x = W / 2; this.In.y = H / 2; this.In.down = this.In.pressed = this.In.released = false;
    this.env.onOpen && this.env.onOpen();
    return new Promise(res => { this.active = { G, res, t: 0, endT: 0 }; });
  }
  resize() {
    const vw = Math.min(innerWidth * 0.94, 780), vh = innerHeight * (innerWidth < 600 ? 0.5 : 0.6), w = Math.min(vw, vh / H * W), dpr = Math.min(2, devicePixelRatio || 1);
    this.cv.style.width = w + 'px'; this.cv.style.height = (w * H / W) + 'px';
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(w * H / W * dpr); this.scale = this.cv.width / W;
  }
  quit() { if (!this.active) return; const G = this.active.G; G.stop && G.stop(); this.finish(Object.assign({ ok: false, quit: true, q: 0 }, G.data || {})); }
  finish(r) { const A = this.active; if (!A) return; this.active = null; this.el.hidden = true; A.G.stop && A.G.stop(); this.env.onClose && this.env.onClose(); A.res(r); }
  tick(dt) {
    const A = this.active; if (!A) return;
    const In = this.In, G = A.G;
    // gamepad and keys drive a cursor (and a stick value games can read directly)
    let sx = 0, sy = 0;
    if (this.keys.has('ArrowLeft') || this.keys.has('KeyA')) sx -= 1; if (this.keys.has('ArrowRight') || this.keys.has('KeyD')) sx += 1;
    if (this.keys.has('ArrowUp') || this.keys.has('KeyW')) sy -= 1; if (this.keys.has('ArrowDown') || this.keys.has('KeyS')) sy += 1;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of pads) if (p && p.connected) {
      const ax = p.axes[0] || 0, ay = p.axes[1] || 0; if (Math.hypot(ax, ay) > 0.18) { sx = ax; sy = ay; In.mode = 'pad'; }
      if (p.buttons[12] && p.buttons[12].pressed) sy = -1; if (p.buttons[13] && p.buttons[13].pressed) sy = 1; if (p.buttons[14] && p.buttons[14].pressed) sx = -1; if (p.buttons[15] && p.buttons[15].pressed) sx = 1;
      const a = !!(p.buttons[0] && p.buttons[0].pressed); if (a !== this.padA) { this.padA = a; this._down(a); In.mode = 'pad'; }
      const x = !!(p.buttons[2] && p.buttons[2].pressed); if (x && !this.padX) In.altP = true; this.padX = x;
      const b = !!(p.buttons[1] && p.buttons[1].pressed); if (b && !this.padB) this.quit(); this.padB = b;
      break;
    }
    In.sx = sx; In.sy = sy;
    if (In.mode !== 'pointer' && (sx || sy)) { const sp = G.cursorSpeed || 330; In.x = clamp(In.x + sx * sp * dt, 0, W); In.y = clamp(In.y + sy * sp * dt, 0, H); }
    A.t += dt;
    if (!A.endT) { G.step(dt, In, A.t); if (G.result) { A.endT = 1.7; this.env.sfx && (G.result.ok ? this.env.sfx.win() : this.env.sfx.lose()); } }
    else { A.endT -= dt; G.idle && G.idle(dt); if (A.endT <= 0 || (A.endT < 1.3 && In.pressed)) { const r = Object.assign({}, G.data || {}, G.result); this.finish(r); In.pressed = In.released = In.altP = false; return; } }
    const g = this.g; g.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    g.clearRect(0, 0, W, H);
    G.draw(g, A.t, In);
    if (In.mode !== 'pointer' && G.cursor !== false) { g.strokeStyle = C.cream; g.lineWidth = 2; g.beginPath(); g.arc(In.x, In.y, 9, 0, 6.283); g.stroke(); g.beginPath(); g.arc(In.x, In.y, 2, 0, 6.283); g.fillStyle = C.cream; g.fill(); }
    if (A.endT) { // the verdict
      const r = G.result, k = smooth((1.7 - A.endT) / 0.25);
      g.fillStyle = `rgba(8,12,10,${0.55 * k})`; g.fillRect(0, 0, W, H);
      g.globalAlpha = k; rr(g, W / 2 - 190, H / 2 - 62, 380, 124, 10); g.fillStyle = 'rgba(16,24,20,.95)'; g.fill(); g.strokeStyle = r.ok ? C.gold : C.red; g.lineWidth = 2; g.stroke();
      if (r.grade) text(g, r.grade, W / 2 - 150, H / 2, 64, r.ok ? C.gold : C.red, 'center', 900);
      text(g, r.title || (r.ok ? 'Done' : 'Failed'), W / 2 - 105, H / 2 - 18, 26, C.cream); text(g, r.line || '', W / 2 - 105, H / 2 + 16, 16, C.muted, 'left', 700);
      g.globalAlpha = 1;
    }
    $set(this.el, '#mgStat', G.stat ? G.stat() : '');
    In.pressed = In.released = false; In.altP = false;
  }
}
function $set(el, sel, s) { const n = el.querySelector(sel); if (n.textContent !== s) n.textContent = s; }

// ---------------------------------------------------------------- audio helpers (a voice that follows a pitch, noise pulses)
function voice(env, type) {
  const a = env.audio && env.audio(); if (!a) return { set() {}, stop() {} };
  const { AC, out } = a, o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain();
  o.type = type === 'yelp' ? 'triangle' : 'sawtooth'; o2.type = 'sine'; f.type = 'bandpass'; f.Q.value = type === 'bugle' ? 1.2 : 2; g.gain.value = 0;
  const g2 = AC.createGain(); g2.gain.value = type === 'bugle' ? 0.5 : 0.2;
  o.connect(f); o2.connect(g2); g2.connect(g); f.connect(g); g.connect(out); o.start(); o2.start();
  return {
    set(hz, on) { const t = AC.currentTime; o.frequency.setTargetAtTime(hz, t, 0.03); o2.frequency.setTargetAtTime(hz * 2, t, 0.03); f.frequency.setTargetAtTime(hz * 2.2, t, 0.05); g.gain.setTargetAtTime(on ? 0.11 : 0, t, on ? 0.02 : 0.05); },
    stop() { const t = AC.currentTime; g.gain.setTargetAtTime(0, t, 0.03); o.stop(t + 0.2); o2.stop(t + 0.2); },
  };
}
function pulse(env, freq, dur, gain, q = 1, type = 'lowpass') {
  const a = env.audio && env.audio(); if (!a) return; const { AC, out } = a;
  if (!env._nb) { env._nb = AC.createBuffer(1, AC.sampleRate, AC.sampleRate); const d = env._nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = AC.createBufferSource(); s.buffer = env._nb; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = AC.createGain(), t = AC.currentTime; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
function beep(env, hz, dur, gain = 0.05, type = 'sine', slide = 0) {
  const a = env.audio && env.audio(); if (!a) return; const { AC, out } = a;
  const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime; o.type = type; o.frequency.setValueAtTime(hz, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
const GAMES = {};

// ================================================================ field dressing
// The animal lies on its back. Three cuts, each a dotted line: open the belly, free the diaphragm, free the
// windpipe. Hold to cut and follow the line. A fast hand wobbles. Straying costs meat; cutting into the
// stomach, gut or bladder taints it.
GAMES.dress = (o, env) => {
  const name = o.name || 'mule deer', big = o.size || 1, hide = o.hide || '#9a7a56', belly = o.belly || '#e2cfae';
  const cx = 380, cy = 205, bl = 300 * Math.min(1.15, 0.85 + big * 0.15), bw = 120;
  const cuts = [
    { label: 'Open the belly from sternum to pelvis', pts: curve([[cx - bl * 0.3, cy - 2], [cx - bl * 0.05, cy + 4], [cx + bl * 0.2, cy - 3], [cx + bl * 0.4, cy + 2]]) },
    { label: 'Cut the diaphragm free along the ribs', pts: curve([[cx - bl * 0.22, cy - bw * 0.42], [cx - bl * 0.29, cy - bw * 0.1], [cx - bl * 0.29, cy + bw * 0.12], [cx - bl * 0.22, cy + bw * 0.42]]) },
    { label: 'Free the windpipe up the neck', pts: curve([[cx - bl * 0.33, cy], [cx - bl * 0.42, cy - 6], [cx - bl * 0.55, cy + 2]]) },
  ];
  const organs = [
    { name: 'stomach', x: cx + bl * 0.05, y: cy - 34, rx: 46, ry: 22, c: '#8aa05a' },
    { name: 'intestines', x: cx + bl * 0.18, y: cy + 34, rx: 40, ry: 20, c: '#c79a86' },
    { name: 'bladder', x: cx + bl * 0.43, y: cy + 26, rx: 14, ry: 12, c: '#d8c46a' },
    { name: 'heart', x: cx - bl * 0.36, y: cy - 30, rx: 16, ry: 14, c: '#a2343a' },
  ];
  let ci = 0, prog = 0, nicks = 0, punct = 0, wob = 0, lx = 0, ly = 0, flash = 0; const trail = [];
  const G = {
    kicker: 'Field dressing', title: `Dress the ${name}`, cursorSpeed: 210,
    hint: 'Hold the mouse button (or Space) and trace each dotted line. Slow and steady: a fast knife wobbles. Keep clear of the organs.',
    hintTouch: 'Press and drag the knife along each dotted line. Slow and steady. Keep clear of the organs.',
    data: { q: 0 },
    stat: () => `Cut ${Math.min(3, ci + 1)} of 3 · ${punct ? punct + ' punctured · ' : ''}${nicks ? Math.round(nicks) + ' nicks' : 'clean so far'}`,
    step(dt, In) {
      const v = dist(In.x, In.y, lx, ly) / Math.max(dt, 1e-3); lx = In.x; ly = In.y;
      wob = lerp(wob, clamp((v - 220) / 500, 0, 1), dt * 6); flash = Math.max(0, flash - dt);
      const kx = In.x + Math.sin(performance.now() / 37) * wob * 10, ky = In.y + Math.cos(performance.now() / 29) * wob * 10;
      G.kx = kx; G.ky = ky;
      if (!In.down || ci >= cuts.length) return;
      for (const g of organs) if (!g.hit && ((kx - g.x) / g.rx) ** 2 + ((ky - g.y) / g.ry) ** 2 < 1) { g.hit = 1; punct++; flash = 0.5; pulse(env, 300, 0.4, 0.2); env.sfx && env.sfx.bad && env.sfx.bad(); }
      const c = cuts[ci], [d, u] = polyNear(c.pts, kx, ky);
      if (u > prog - 0.03 && u < prog + 0.09 && d < 30) {
        if (u > prog) { if (d > 9) nicks += (u - prog) * (d - 9) * 0.5; prog = u; trail.push([kx, ky, d > 9]); if (Math.random() < dt * 20) pulse(env, 1800, 0.05, 0.03, 3, 'bandpass'); }
        if (prog > 0.985) { ci++; prog = 0; beep(env, 660 + ci * 110, 0.12); }
      }
      if (ci >= cuts.length) {
        const q = clamp(1 - nicks * 0.012 - punct * 0.3, 0, 1); G.data.q = q; G.data.punct = punct;
        G.result = { ok: q > 0.2, grade: grade(q), title: punct ? 'Tainted in places' : q > 0.85 ? 'Clean work' : 'Done', line: `${Math.round(q * 100)}% of the meat saved${punct ? ` · ${punct} organ${punct > 1 ? 's' : ''} cut` : ''}` };
      }
    },
    draw(g, t) {
      g.fillStyle = '#2c3a24'; g.fillRect(0, 0, W, H); // grass
      for (let i = 0; i < 90; i++) { const x = (i * 97) % W, y = (i * 53) % H; g.fillStyle = 'rgba(120,150,80,.25)'; g.fillRect(x, y, 3, 9); }
      // the animal on its back: legs up and out, head to the left
      g.fillStyle = hide;
      for (const [x, y, a] of [[-0.22, -1, -0.5], [-0.22, 1, 0.5], [0.32, -1, -0.3], [0.32, 1, 0.3]]) { g.save(); g.translate(cx + bl * x, cy + y * bw * 0.45); g.rotate(a); rr(g, -12, y < 0 ? -95 : 0, 24, 95, 9); g.fill(); g.fillStyle = '#2a2018'; rr(g, -12, y < 0 ? -105 : 85, 24, 20, 6); g.fill(); g.fillStyle = hide; g.restore(); }
      rr(g, cx - bl * 0.5, cy - bw / 2, bl, bw, 48); g.fill();
      rr(g, cx - bl * 0.72, cy - 22, bl * 0.25, 44, 18); g.fill(); // neck
      rr(g, cx - bl * 0.86, cy - 30, 70, 60, 22); g.fill(); // head
      g.fillStyle = belly; rr(g, cx - bl * 0.42, cy - bw * 0.36, bl * 0.86, bw * 0.72, 40); g.fill();
      // organs show through where the cut is open
      const open = (ci > 0 ? 1 : prog) * 1;
      for (const o2 of organs) { g.globalAlpha = 0.25 + 0.55 * open + (o2.hit ? 0.2 : 0); g.fillStyle = o2.hit ? '#5a3a20' : o2.c; g.beginPath(); g.ellipse(o2.x, o2.y, o2.rx, o2.ry, 0, 0, 6.283); g.fill(); g.globalAlpha = 1; }
      // the cuts
      cuts.forEach((c, i) => {
        g.setLineDash(i === ci ? [8, 7] : [3, 9]); g.lineWidth = i === ci ? 3 : 2; g.strokeStyle = i < ci ? 'rgba(0,0,0,0)' : i === ci ? 'rgba(255,255,255,.9)' : 'rgba(255,255,255,.3)';
        g.beginPath(); c.pts.forEach((p, k) => k ? g.lineTo(...p) : g.moveTo(...p)); g.stroke(); g.setLineDash([]);
        if (i === ci) { const [px, py] = polyAt(c.pts, prog); g.fillStyle = C.gold; g.beginPath(); g.arc(px, py, 5, 0, 6.283); g.fill(); }
      });
      g.lineWidth = 4; g.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) { if (dist(...trail[i - 1], ...trail[i]) > 30) continue; g.strokeStyle = trail[i][2] ? '#7a1a14' : '#b0242a'; g.beginPath(); g.moveTo(trail[i - 1][0], trail[i - 1][1]); g.lineTo(trail[i][0], trail[i][1]); g.stroke(); }
      // the knife
      const kx = G.kx ?? W / 2, ky = G.ky ?? H / 2;
      g.save(); g.translate(kx, ky); g.rotate(-0.7); g.fillStyle = '#d8dde0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(10, -40); g.lineTo(-3, -40); g.closePath(); g.fill(); g.fillStyle = '#5a3e28'; rr(g, -5, -72, 14, 32, 4); g.fill(); g.restore();
      if (flash) { g.fillStyle = `rgba(220,60,40,${flash * 0.5})`; g.fillRect(0, 0, W, H); }
      if (ci < cuts.length) { rr(g, 14, 12, 330, 30, 6); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(); text(g, cuts[ci].label, 26, 27, 17); }
    },
  };
  return G;
};

// ================================================================ game calling
// The call scrolls in from the right as a shape: its height is the pitch. Hold to blow and move up and down to
// follow it (pointer height, or up / down). Silence where the line breaks. A good call brings an animal in.
const CALLS = {
  bugle: { name: 'Bull elk bugle', lo: 180, hi: 1500, seg: [[0, 0.15], [0.5, 0.32], [0.75, 0.88], [1.9, 0.92], [2.35, 0.55], null, [2.7, 0.18], [2.85, 0.15], null, [3.05, 0.2], [3.2, 0.16], null, [3.4, 0.2], [3.55, 0.15]] },
  cow: { name: 'Cow elk mew', lo: 300, hi: 1100, seg: [[0, 0.45], [0.35, 0.66], [0.7, 0.38], null, [1.1, 0.48], [1.4, 0.7], [1.8, 0.35], null, [2.3, 0.45], [2.6, 0.62], [3.0, 0.36]] },
  yelp: { name: 'Hen turkey yelp', lo: 500, hi: 1600, seg: [[0, 0.75], [0.12, 0.72], [0.18, 0.35], [0.32, 0.33], null, [0.5, 0.76], [0.62, 0.72], [0.68, 0.34], [0.82, 0.32], null, [1.0, 0.78], [1.12, 0.74], [1.18, 0.35], [1.32, 0.33], null, [1.5, 0.78], [1.62, 0.75], [1.68, 0.36], [1.85, 0.32]] },
  howl: { name: 'Coyote howl', lo: 350, hi: 1400, seg: [[0, 0.4], [0.5, 0.82], [1.4, 0.78], [1.8, 0.6], null, [2.1, 0.7], [2.2, 0.9], null, [2.35, 0.72], [2.45, 0.92], null, [2.6, 0.75], [2.7, 0.95]] },
  grunt: { name: 'Buck grunt', lo: 90, hi: 400, seg: [[0, 0.3], [0.25, 0.25], null, [0.5, 0.32], [0.75, 0.24], null, [1.0, 0.34], [1.35, 0.22]] },
};
GAMES.call = (o, env) => {
  const K = CALLS[o.type] || CALLS.bugle, segs = []; let cur = [];
  for (const p of K.seg) { if (!p) { if (cur.length > 1) segs.push(cur); cur = []; } else cur.push(p); } if (cur.length > 1) segs.push(cur);
  const len = segs.at(-1).at(-1)[0], lead = 1.6, span = 3.2, playX = 210;
  const target = t => { for (const s of segs) if (t >= s[0][0] && t <= s.at(-1)[0]) { for (let i = 1; i < s.length; i++) if (t <= s[i][0]) { const k = (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0]); return lerp(s[i - 1][1], s[i][1], k); } } return null; };
  const V = voice(env, o.type); let p = 0.3, sc = 0, on = 0, bad = 0; const trace = [];
  const G = {
    kicker: 'Calling', title: K.name, cursor: false, data: { q: 0 },
    hint: 'Hold the button (or Space) to blow and move the mouse up and down (or W / S) to follow the line. Stay quiet in the gaps.',
    hintTouch: 'Hold your finger down to blow and slide up and down to follow the line. Lift off in the gaps.',
    stat: () => `${Math.round(on ? sc / on * 100 : 0)}% on the note`,
    stop: () => V.stop(),
    step(dt, In, t) {
      if (In.mode === 'pointer') p = clamp(1 - (In.y - 40) / (H - 80), 0, 1); else p = clamp(p - In.sy * dt * 1.4, 0, 1);
      const ct = t - lead, tg = target(ct), air = In.down;
      V.set(lerp(K.lo, K.hi, p) * (o.type === 'bugle' && p > 0.7 ? 1 + Math.sin(t * 40) * 0.01 : 1), air);
      if (tg !== null) { on += dt; if (air) sc += dt * clamp(1 - Math.abs(p - tg) / 0.16, 0, 1); }
      else if (air && ct > 0 && ct < len) bad += dt;
      trace.push([t, p, air]); if (trace.length > 400) trace.shift();
      if (ct > len + 0.4) { V.stop(); const q = clamp((on ? sc / on : 0) - bad * 0.25, 0, 1); G.data.q = q; G.result = { ok: q > 0.45, grade: grade(q), title: q > 0.8 ? 'Spot on' : q > 0.45 ? 'Convincing' : 'Off key', line: q > 0.45 ? 'Listen... something answered.' : 'Nothing answers. Try again later.' }; }
    },
    draw(g, t) {
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#24384a'); grd.addColorStop(1, '#3a4a30'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(0, 40 + i * (H - 80) / 4); g.lineTo(W, 40 + i * (H - 80) / 4); g.stroke(); }
      const X = tt => playX + (tt - (t - lead)) * (W - playX) / span, Y = v => 40 + (1 - v) * (H - 80);
      g.lineWidth = 18; g.lineCap = 'round'; g.lineJoin = 'round';
      for (const s of segs) { g.strokeStyle = 'rgba(232,196,106,.35)'; g.beginPath(); for (let tt = s[0][0]; tt <= s.at(-1)[0]; tt += 0.03) { const x = X(tt), y = Y(target(tt) ?? 0); tt === s[0][0] ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
      // what you've sung
      g.lineWidth = 4; g.strokeStyle = C.blaze; g.beginPath(); let pen = false;
      for (const [tt, v, a] of trace) { const x = playX - (t - tt) * (W - playX) / span; if (!a || x < 0) { pen = false; continue; } pen ? g.lineTo(x, Y(v)) : g.moveTo(x, Y(v)); pen = true; } g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(playX, 20); g.lineTo(playX, H - 20); g.stroke();
      g.fillStyle = C.cream; g.beginPath(); g.arc(playX, Y(p), 9, 0, 6.283); g.fill();
      if (t < lead) text(g, `${Math.ceil(lead - t)}`, W / 2, H / 2, 64, C.cream, 'center', 900);
    },
  };
  return G;
};

// ================================================================ fish fight
// Seen from above. The fish runs, cuts sideways, dives deep or leaps, each species in its own way. Put the
// rod to the side opposite its run to turn it and tire it. Reel while it rests. Never reel through a leap:
// drop the rod ("bow") instead. At the bank, time the net as it swims past.
const STYLES = {
  jumper: { run: 0.8, side: 1, dive: 0.4, jump: 1.2, shake: 0.3 },
  runner: { run: 1.5, side: 0.8, dive: 0.3, jump: 0.1, shake: 0.2 },
  diver: { run: 0.6, side: 0.5, dive: 1.6, jump: 0, shake: 0.3 },
  bulldog: { run: 0.5, side: 0.6, dive: 1.2, jump: 0, shake: 1 },
  shaker: { run: 0.7, side: 0.9, dive: 0.4, jump: 0.7, shake: 1.3 },
};
GAMES.fight = (o, env) => {
  const sp = o.sp || { name: 'Rainbow trout', pull: 0.8, style: 'jumper' }, kg = o.kg || 1.2, St = STYLES[sp.style] || STYLES.jumper;
  const power = sp.pull * (0.55 + Math.sqrt(kg) * 0.4);
  const ax = W / 2, ay = H - 26;
  const f = { a: -Math.PI / 2 + rand(-0.6, 0.6), r: 1, depth: 0, sta: 1, act: 'swim', t: 1.2, h: rand(0, 6), spd: 0.25, jump: 0 };
  let line = 26 + kg * 2, tension = 0.3, slip = 0, rod = 0, net = null, netTries = 3, msg = '', msgT = 0, splash = [];
  const say = m => { msg = m; msgT = 1.6; };
  const fx = () => ax + Math.cos(f.a) * f.r * 340 * (line / 50), fy = () => ay + Math.sin(f.a) * f.r * 340 * (line / 50);
  const G = {
    kicker: 'Fish on', title: `${sp.name} · ${kg.toFixed(1)} kg`, cursor: false, data: {},
    hint: 'Hold to reel. Move the mouse (or A / D) to put the rod on the side AWAY from where the fish is heading. When it leaps, let go! At the bank, press as it crosses the net.',
    hintTouch: 'Hold to reel. Slide your finger left and right to lean the rod away from the fish’s run. When it leaps, lift your finger! At the bank, tap as it crosses the net.',
    stat: () => `${Math.round(line)} m of line out`,
    step(dt, In, t) {
      rod = In.mode === 'pointer' ? clamp((In.x - ax) / 260, -1, 1) : clamp(lerp(rod, In.sx, dt * 6), -1, 1);
      msgT -= dt; for (const s of splash) s.t -= dt; splash = splash.filter(s => s.t > 0);
      if (net) { // landing: it swims to and fro past the net
        net.ph += dt * (1.6 + f.sta); const x = ax + Math.sin(net.ph) * 120;
        net.x = x; if (In.pressed) { if (Math.abs(x - ax) < 22) { G.data.kg = kg; G.result = { ok: true, grade: grade(1 - net.miss * 0.2), title: 'In the net!', line: `${sp.name}, ${kg.toFixed(2)} kg` }; return; } net.miss++; netTries--; say('Missed it! It splashes away.'); splash.push({ x, y: ay - 70, t: 0.5 }); pulse(env, 900, 0.3, 0.15); if (netTries <= 0) { net = null; line = 10; f.sta = Math.min(1, f.sta + 0.35); f.act = 'run'; f.t = 1.2; netTries = 2; } }
        return;
      }
      // the fish decides what to do next
      f.t -= dt;
      if (f.t <= 0) {
        const w = { swim: 1.2 - f.sta * 0.6, run: St.run * f.sta, side: St.side * f.sta, dive: St.dive * f.sta, jump: (St.jump * f.sta) * (line < 40 ? 1 : 0.3), shake: St.shake };
        let r = Math.random() * Object.values(w).reduce((a, b) => a + b, 0); for (const k in w) { r -= w[k]; if (r <= 0) { f.act = k; break; } }
        f.t = f.act === 'jump' ? 1.05 : f.act === 'shake' ? 0.9 : rand(1.2, 2.6) * (0.6 + f.sta * 0.6);
        f.h = f.act === 'run' ? f.a + rand(-0.4, 0.4) : f.act === 'side' ? f.a + (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 : f.a + rand(-1.4, 1.4) + Math.PI;
        if (f.act === 'jump') { f.jump = 1; splash.push({ x: fx(), y: fy(), t: 0.6 }); pulse(env, 700, 0.5, 0.25); say('It leaps! Let go!'); }
        if (f.act === 'dive') say('Diving deep!');
      }
      const away = f.act === 'run' ? 1 : f.act === 'dive' ? 0.6 : f.act === 'swim' ? -0.1 : f.act === 'side' ? 0.2 : 0;
      const lat = f.act === 'side' ? Math.sign(Math.sin(f.h - f.a)) : Math.cos(f.a) * 0.6; // which way it's cutting across
      f.depth = lerp(f.depth, f.act === 'dive' ? 1 : 0, dt * 1.5);
      // rod on the far side from its run turns the fish's head and tires it
      const lever = -rod * Math.sign(Math.cos(f.a) + lat * 0.8 + 1e-3);
      f.sta = clamp(f.sta - dt * (0.018 + Math.max(0, lever) * 0.05 + (In.down ? 0.012 : 0)) / Math.sqrt(kg) * 1.4, 0, 1);
      f.a += (lat * 0.3 - lever * 0.4) * dt * (0.5 + f.sta);
      f.a = clamp(f.a, -Math.PI + 0.25, -0.25);
      let want = (In.down ? 0.18 : 0.05) + Math.max(0, away) * power * (0.5 + f.sta * 0.7) + (f.act === 'shake' ? Math.abs(Math.sin(t * 22)) * 0.35 * power : 0) + f.depth * 0.15;
      if (f.act === 'jump') { f.jump = Math.max(0, f.jump - dt / 1.05); if (In.down) { want += 0.9; if (Math.random() < dt * 2.2) { G.result = { ok: false, grade: 'F', title: 'Thrown hook', line: 'It shook free mid-leap. Let go when they jump.' }; return; } } else want *= 0.3; }
      if (lever < -0.3) want += 0.2; // rod on the wrong side
      tension = lerp(tension, want, dt * 5);
      // the drag slips line when it's tight; a long stretch at the limit snaps it
      if (tension > 0.88) { line += dt * 6 * (tension - 0.8) * 5; slip += dt; tension = Math.min(tension, 1.02); } else slip = Math.max(0, slip - dt * 2);
      if (slip > 0.5) { G.result = { ok: false, grade: 'F', title: 'Snap!', line: 'The line parted. Ease off when it runs.' }; pulse(env, 2400, 0.2, 0.2, 4, 'bandpass'); return; }
      line += dt * Math.max(0, away) * (3 + power * 6) * (0.4 + f.sta) * (In.down ? 0.5 : 1);
      if (In.down && tension < 0.88) { line -= dt * (4.5 - f.sta * 2.5) * (f.act === 'dive' ? 0.4 : 1); if (Math.random() < dt * 14) beep(env, 1200 + Math.random() * 200, 0.02, 0.015, 'square'); }
      line = Math.max(2, line);
      if (line > 75) { G.result = { ok: false, grade: 'F', title: 'Spooled', line: 'It ran out all your line.' }; return; }
      if (line < 5 && f.sta < 0.35) { net = { ph: 0, x: ax, miss: 0 }; say('At the bank: net it as it passes!'); }
    },
    draw(g, t) {
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#173a44'); grd.addColorStop(1, '#2a5a5a'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 26; i++) { const y = (i * 37 + t * 14) % H; g.strokeStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.moveTo((i * 131) % W, y); g.lineTo((i * 131) % W + 60, y); g.stroke(); }
      g.fillStyle = '#4a5a3a'; g.fillRect(0, H - 22, W, 22); // bank
      let x, y; if (net) { x = net.x; y = ay - 70; } else { x = fx(); y = fy(); }
      const tipX = ax + rod * 120, tipY = ay - 60;
      g.strokeStyle = 'rgba(240,240,230,.8)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(tipX, tipY); g.quadraticCurveTo((tipX + x) / 2, (tipY + y) / 2 + (1 - tension) * 40, x, y); g.stroke();
      g.strokeStyle = '#3a2a1e'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(ax, ay + 10); g.lineTo(tipX, tipY); g.stroke();
      // the fish: a shadow that fades as it dives, out of the water when it jumps
      const sz = 10 + Math.sqrt(kg) * 10, j = f.jump ? Math.sin((1 - f.jump) * Math.PI) : 0;
      g.save(); g.translate(x, y - j * 60); g.rotate(f.a + Math.PI / 2 + Math.sin(t * 12) * 0.15);
      g.globalAlpha = j ? 1 : 0.85 - f.depth * 0.6; g.fillStyle = j ? '#9ab08a' : '#0c1c20';
      g.beginPath(); g.ellipse(0, 0, sz * 0.38, sz, 0, 0, 6.283); g.fill(); g.beginPath(); g.moveTo(0, sz * 0.8); g.lineTo(-sz * 0.4, sz * 1.35); g.lineTo(sz * 0.4, sz * 1.35); g.fill();
      g.restore(); g.globalAlpha = 1;
      for (const s of splash) { g.strokeStyle = `rgba(255,255,255,${s.t})`; g.lineWidth = 2; g.beginPath(); g.arc(s.x, s.y, 30 * (1 - s.t) + 8, 0, 6.283); g.stroke(); }
      if (net) { g.strokeStyle = C.gold; g.lineWidth = 4; g.beginPath(); g.ellipse(ax, ay - 70, 26, 14, 0, 0, 6.283); g.stroke(); text(g, `${netTries} tries`, ax, ay - 100, 14, C.gold, 'center'); }
      bar(g, 20, 26, 220, 12, tension, tension > 0.88 ? C.red : tension > 0.7 ? C.gold : C.teal, 'LINE TENSION', [0.35, 0.88]);
      bar(g, W - 240, 26, 220, 12, f.sta, C.blaze, 'FISH STRENGTH');
      if (f.act === 'jump' && f.jump > 0) text(g, 'LET GO!', W / 2, 60, 34, C.gold, 'center', 900);
      if (msgT > 0) text(g, msg, W / 2, 96, 18, C.cream, 'center');
    },
  };
  return G;
};

// ================================================================ fly fishing
// Side view of the river. Hold to sweep the rod back; the line unrolls behind you. Let go as it straightens
// (the tug) to shoot it forward. Each good false cast adds line. Stop casting to lay the fly down, ideally on
// the rise. Then tap to mend as the current bellies the line, and set the hook when a fish sips the fly.
GAMES.flycast = (o, env) => {
  const ax = 90, wy = 300, target = rand(330, 640), m2px = 22;
  let phase = 'cast', len = 6, back = 0, holding = false, fwd = 0, idle = 0, fly = null, drag = 0, rise = null, ripples = [], msg = 'Hold to sweep back…', msgT = 9, casts = 0, riseT = 0;
  const say = m => { msg = m; msgT = 1.8; };
  const G = {
    kicker: 'Fly fishing', title: o.where || 'Fly fishing the river', cursor: false, data: {},
    hint: 'Hold to sweep back, let go when the line goes straight behind you. Repeat to work out line. Stop to lay the fly on the rings. Then press to mend the line, and again the instant a fish sips the fly.',
    hintTouch: 'Hold to sweep back, lift when the line goes straight behind you. Repeat to work out line. Stop to lay the fly on the rings. Then tap to mend, and tap again the instant a fish sips the fly.',
    stat: () => `${Math.round(len)} m of line`,
    step(dt, In, t) {
      msgT -= dt; for (const r of ripples) r.t += dt; ripples = ripples.filter(r => r.t < 2);
      if (Math.random() < dt * 0.7) ripples.push({ x: target + rand(-14, 14), t: 0 });
      if (phase === 'cast') {
        if (In.down && !holding && fwd <= 0) { holding = true; back = 0; idle = 0; }
        if (holding) {
          back += dt / 0.75;
          if (!In.down) {
            holding = false; casts++;
            if (back < 0.62) { len = Math.max(5, len - 1.5); say('Too early: the loop collapsed.'); }
            else if (back > 1.08) { len = Math.max(5, len - 2); say('Too late: it hit the water behind you.'); pulse(env, 600, 0.2, 0.1); }
            else { len = Math.min(26, len + 3.2 * (1 - Math.abs(back - 0.85) * 2)); say(back > 0.78 && back < 0.95 ? 'Perfect loop.' : 'Good.'); beep(env, 900, 0.05, 0.03, 'sine', 600); }
            fwd = 0.55;
          }
        } else if (fwd > 0) { fwd -= dt; if (fwd <= 0) idle = 0; }
        else { idle += dt; if (idle > 0.45 && casts > 0) { // lay it down
          fly = { x: ax + 40 + len * m2px + rand(-8, 8) * (1 + Math.max(0, len - 18) * 0.2) };
          phase = 'drift'; drag = 0; riseT = rand(2, 5) / (Math.abs(fly.x - target) < 40 ? 2 : Math.abs(fly.x - target) < 90 ? 1 : 0.3); say(Math.abs(fly.x - target) < 40 ? 'Right on the rise!' : 'The fly settles.'); pulse(env, 1500, 0.1, 0.03, 2, 'bandpass'); } }
      } else if (phase === 'drift') {
        fly.x -= dt * 26; drag += dt * (0.16 + len * 0.008);
        if (In.pressed && !rise) { drag = Math.max(0, drag - 0.55); say('Mended.'); pulse(env, 900, 0.15, 0.04, 1, 'bandpass'); }
        if (drag > 1) { phase = 'cast'; casts = 0; say('Drag! The fly skates and the fish refuse. Cast again.'); }
        riseT -= dt;
        if (!rise && riseT <= 0) { rise = { t: 0 }; ripples.push({ x: fly.x, t: 0 }); pulse(env, 500, 0.25, 0.12); }
        if (rise) {
          rise.t += dt;
          if (In.pressed) { if (rise.t > 0.12 && rise.t < 0.75) { G.result = { ok: true, grade: grade(1 - Math.abs(rise.t - 0.35)), title: 'Hooked!', line: 'Fish on: now play it.' }; return; } phase = 'cast'; casts = 0; rise = null; say('Too quick: you pulled it from its mouth.'); }
          if (rise && rise.t > 0.75) { phase = 'cast'; casts = 0; rise = null; say('Too slow: it spat the fly.'); }
        }
        if (fly && fly.x < ax + 60) { phase = 'cast'; casts = 0; say('The drift is over. Cast again.'); }
      }
      if (msgT <= 0 && phase === 'cast' && !holding) { msg = casts ? 'Again, or wait to lay the fly down' : 'Hold to sweep back…'; msgT = 0.5; }
    },
    draw(g, t) {
      const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, '#9cc0c8'); grd.addColorStop(0.6, '#d8d0b0'); grd.addColorStop(0.62, '#3a6a72'); grd.addColorStop(1, '#244a52'); g.fillStyle = grd; g.fillRect(0, 0, W, H);
      g.fillStyle = '#4a6a3a'; g.beginPath(); g.moveTo(0, 210); for (let x = 0; x <= W; x += 40) g.lineTo(x, 200 - Math.sin(x * 0.02) * 20 - (x % 80 ? 10 : 30)); g.lineTo(W, wy - 52); g.lineTo(0, wy - 52); g.fill();
      for (let i = 0; i < 18; i++) { const x = (i * 53 + t * 26 * 3) % W; g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(W - x, wy - 40 + (i % 5) * 18); g.lineTo(W - x - 30, wy - 40 + (i % 5) * 18); g.stroke(); }
      g.fillStyle = '#5a4a3a'; g.fillRect(0, wy - 46, 120, H); // bank
      // angler and rod
      const hx = ax, hy = wy - 140; g.fillStyle = '#4a4a3e'; rr(g, hx - 12, hy + 50, 10, 46, 4); g.fill(); rr(g, hx + 2, hy + 50, 10, 46, 4); g.fill(); g.fillStyle = '#3a5a8a'; rr(g, hx - 14, hy, 28, 56, 8); g.fill(); g.fillStyle = '#e0b88a'; rr(g, hx - 12, hy - 26, 24, 24, 6); g.fill();
      const ang = phase === 'cast' ? (holding ? lerp(-0.3, -2.4, smooth(back)) : fwd > 0 ? lerp(-2.4, -0.4, 1 - fwd / 0.55) : -0.5) : -0.25;
      const tx = hx + Math.sin(ang + Math.PI) * -95, ty = hy + 14 - Math.cos(ang) * 95;
      g.strokeStyle = '#2a1e14'; g.lineWidth = 3; g.beginPath(); g.moveTo(hx + 10, hy + 20); g.lineTo(tx, ty); g.stroke();
      // the line: a loop unrolling behind or in front
      g.strokeStyle = '#f0e070'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx, ty);
      const L = len * m2px * 0.6;
      if (phase === 'cast' && holding) { const k = clamp(back, 0, 1.1); g.quadraticCurveTo(tx - L * 0.5 * k, ty - 30 - (1 - k) * 40, tx - L * k, ty + (k > 1 ? (k - 1) * 600 : -10 + (1 - k) * 30)); }
      else if (phase === 'cast' && fwd > 0) { const k = 1 - fwd / 0.55; g.quadraticCurveTo(tx + L * 0.5 * k, ty - 40 + k * 20, tx + L * k, ty + 10 * k); }
      else if (fly) { g.quadraticCurveTo((tx + fly.x) / 2 - drag * 60, wy - 30 + drag * 40, fly.x, wy - 40); }
      g.stroke();
      if (fly) { g.fillStyle = C.blaze; g.beginPath(); g.arc(fly.x, wy - 42, 3.5, 0, 6.283); g.fill(); }
      for (const r of ripples) { g.strokeStyle = `rgba(255,255,255,${0.6 * (1 - r.t / 2)})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(r.x, wy - 40, 6 + r.t * 24, 2 + r.t * 6, 0, 0, 6.283); g.stroke(); }
      if (phase === 'drift') bar(g, 20, 24, 200, 12, drag, drag > 0.75 ? C.red : C.teal, 'DRAG (tap to mend)');
      if (holding) bar(g, 20, 24, 200, 12, back / 1.1, back > 0.62 && back < 1.08 ? C.gold : C.muted, 'BACK CAST', [0.62 / 1.1, 1.08 / 1.1]);
      text(g, msg, W / 2, 60, 20, C.cream, 'center');
    },
  };
  return G;
};

// ================================================================ climbing crux
// The hard move. Three limbs hold you; your centre of gravity has to stay over them, inside the shaded
// triangle, while the free limb reaches for the next hold. Reaching too far swings you off ("barn door").
// Grab when you're on the hold. Your grip fades the whole time.
GAMES.crux = (o, env) => {
  const hard = o.hard || 1, S0 = 0.9 + hard * 0.1;
  // limbs: 0 left hand, 1 right hand, 2 left foot, 3 right foot; holds laid out up a face
  const holds = [[300, 220], [420, 215], [320, 330], [410, 335]];
  const route = [[3, [440, 280]], [1, [460, 150]], [2, [330, 270]], [0, [350, 120]], [3, [420, 230]], [1, [400, 80]]].slice(0, 4 + Math.round(hard));
  const L = holds.map(h => h.slice()); let mi = 0, grip = 1, barn = 0, chalk = 0, sway = 0, swayV = 0, msg = '', msgT = 0, cam = 0;
  const say = m => { msg = m; msgT = 1.6; };
  const hull = p => { const c = [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length]; return p.slice().sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); };
  const inside = (pt, poly) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const cr = (b[0] - a[0]) * (pt[1] - a[1]) - (b[1] - a[1]) * (pt[0] - a[0]); if (cr !== 0) { if (s && Math.sign(cr) !== s) return false; s = Math.sign(cr); } } return true; };
  const G = {
    kicker: 'Crux move', title: o.title || 'The crux', data: {}, cursorSpeed: 260,
    hint: 'Move the glowing limb to the next hold and press to grab. Keep the white dot (your weight) inside the shaded triangle the whole time, or you swing off.',
    hintTouch: 'Drag the glowing limb to the next hold and tap to grab. Keep the white dot (your weight) inside the shaded triangle, or you swing off.',
    stat: () => `Move ${Math.min(mi + 1, route.length)} of ${route.length}`,
    step(dt, In) {
      msgT -= dt; chalk -= dt;
      const [limb, goal] = route[mi], free = [In.x, In.y];
      L[limb] = [lerp(L[limb][0], free[0], Math.min(1, dt * 14)), lerp(L[limb][1], free[1], Math.min(1, dt * 14))];
      // keep a limb within reach of the body
      const hips = [(L[2][0] + L[3][0]) / 2, (L[2][1] + L[3][1]) / 2 - 40], sh = [(L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2 + 30];
      const anchor = limb < 2 ? sh : hips, reach = limb < 2 ? 150 : 140, dd = dist(...L[limb], ...anchor);
      if (dd > reach) { L[limb] = [anchor[0] + (L[limb][0] - anchor[0]) * reach / dd, anchor[1] + (L[limb][1] - anchor[1]) * reach / dd]; }
      // weight: mostly between hands and feet, pulled toward the reaching limb, plus a slow swing
      swayV += (-sway * 5 + Math.sin(performance.now() / 700) * 10 * hard) * dt; sway += swayV * dt; swayV *= 1 - dt * 0.8;
      const wts = [0.22, 0.22, 0.28, 0.28]; let cx = 0, cy = 0; for (let i = 0; i < 4; i++) { cx += L[i][0] * wts[i]; cy += L[i][1] * wts[i]; }
      G.cog = [cx + sway * 6, cy + 10];
      const poly = hull([0, 1, 2, 3].filter(i => i !== limb).map(i => L[i]));
      G.poly = poly;
      if (!inside(G.cog, poly)) { barn += dt; swayV += Math.sign(G.cog[0] - poly.reduce((a, q) => a + q[0], 0) / 3) * dt * 40; } else barn = Math.max(0, barn - dt * 1.5);
      grip -= dt * 0.045 * S0 * (In.down ? 0.7 : 1);
      if (In.pressed) {
        if (dist(...L[limb], ...goal) < 24) { holds[limb] = goal.slice(); L[limb] = goal.slice(); mi++; beep(env, 520 + mi * 60, 0.08, 0.05, 'triangle'); pulse(env, 2000, 0.06, 0.05, 2, 'bandpass'); grip = Math.min(1, grip + 0.12); say(['Good', 'Solid', 'Nice', 'Stuck it'][mi % 4]); }
        else if (chalk <= 0) { chalk = 4; grip = Math.min(1, grip + 0.08); say('Chalked up.'); pulse(env, 3000, 0.15, 0.03, 1, 'highpass'); }
      }
      if (mi >= route.length) { const q = clamp(grip + 0.2, 0, 1); G.data.q = q; G.result = { ok: true, grade: grade(q), title: 'Sent it!', line: 'You’re through the crux.' }; return; }
      if (barn > 0.9) { G.result = { ok: false, grade: 'F', title: 'Barn door!', line: 'You swung off the wall. The rope catches you.' }; pulse(env, 300, 0.5, 0.3); return; }
      if (grip <= 0) { G.result = { ok: false, grade: 'F', title: 'Pumped out', line: 'Your forearms gave out. The rope catches you.' }; return; }
      cam = lerp(cam, Math.min(0, G.cog[1] - 220), dt * 2);
    },
    draw(g, t) {
      g.fillStyle = '#7a5a48'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.05)'; g.beginPath(); g.ellipse((i * 113) % W, (i * 71) % H, 60, 18, (i % 7) * 0.4, 0, 6.283); g.fill(); }
      const [limb, goal] = route[Math.min(mi, route.length - 1)];
      for (const [, h] of route) { g.fillStyle = '#c9b28a'; rr(g, h[0] - 14, h[1] - 8, 28, 16, 6); g.fill(); }
      for (const h of holds) { g.fillStyle = '#c9b28a'; rr(g, h[0] - 14, h[1] - 8, 28, 16, 6); g.fill(); }
      if (mi < route.length) { g.strokeStyle = C.gold; g.lineWidth = 3; g.beginPath(); g.arc(goal[0], goal[1], 24 + Math.sin(t * 6) * 3, 0, 6.283); g.stroke(); }
      if (G.poly) { g.fillStyle = barn > 0 ? 'rgba(224,82,58,.25)' : 'rgba(105,184,106,.22)'; g.beginPath(); G.poly.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.fill(); }
      // the climber: torso between shoulders and hips, four limbs
      const sh = [(L[0][0] + L[1][0]) / 2, (L[0][1] + L[1][1]) / 2 + 34], hp = [(L[2][0] + L[3][0]) / 2, (L[2][1] + L[3][1]) / 2 - 46];
      g.lineCap = 'round'; g.strokeStyle = '#3a5a8a'; g.lineWidth = 26; g.beginPath(); g.moveTo(...sh); g.lineTo(...hp); g.stroke();
      for (let i = 0; i < 4; i++) { const root = i < 2 ? [sh[0] + (i ? 14 : -14), sh[1]] : [hp[0] + (i === 3 ? 10 : -10), hp[1]]; g.strokeStyle = i < 2 ? '#e0b88a' : '#4a4f55'; g.lineWidth = i < 2 ? 11 : 14; g.beginPath(); g.moveTo(...root); g.lineTo(...L[i]); g.stroke(); if (i === limb && mi < route.length) { g.fillStyle = C.gold; g.beginPath(); g.arc(...L[i], 10, 0, 6.283); g.fill(); } }
      g.fillStyle = '#e0b88a'; rr(g, sh[0] - 15, sh[1] - 46, 30, 30, 8); g.fill(); g.fillStyle = '#ff7a1a'; rr(g, sh[0] - 17, sh[1] - 50, 34, 16, 7); g.fill();
      if (G.cog) { g.fillStyle = '#fff'; g.beginPath(); g.arc(...G.cog, 7, 0, 6.283); g.fill(); }
      bar(g, 20, 26, 200, 12, grip, grip < 0.25 ? C.red : C.teal, 'GRIP (press off a hold to chalk)');
      if (barn > 0) bar(g, W - 220, 26, 200, 12, barn / 0.9, C.red, 'SWINGING OFF');
      if (msgT > 0) text(g, msg, W / 2, 30, 20, C.cream, 'center');
    },
  };
  return G;
};

// ================================================================ tyre change
// Pump the jack in rhythm. Spin each nut off with a circular motion. Then torque the new wheel on in a star,
// not round the circle, stopping the wrench in the green.
GAMES.lugs = (o, env) => {
  const N = o.nuts || 6, R = 82, cx = 360, cy = 210;
  const nuts = [...Array(N)].map((_, i) => ({ a: -Math.PI / 2 + i * Math.PI * 2 / N, off: 0, on: 1, q: 0 }));
  const np = n => [cx + Math.cos(n.a) * R, cy + Math.sin(n.a) * R];
  const star = (N === 6 ? [0, 3, 1, 4, 2, 5] : N === 5 ? [0, 2, 4, 1, 3] : [0, 4, 2, 6, 1, 5, 3, 7]);
  let phase = 'jack', jack = 0, jh = 0, jt = 0, cur = -1, spin = 0, lastA = null, swapT = 0, torque = 0, order = [], badOrder = 0, strip = 0, loose = 0, msg = '', msgT = 0;
  const say = m => { msg = m; msgT = 1.6; };
  const G = {
    kicker: 'Roadside repair', title: 'Change the flat', data: {},
    hint: 'Press as the jack handle bottoms out. Click a nut and circle the mouse (or roll the stick / arrows) to spin it off. Then tighten the new wheel nut by nut in a STAR, holding to torque and releasing in the green.',
    hintTouch: 'Tap as the jack handle bottoms out. Tap a nut and draw circles to spin it off. Then tighten nut by nut in a STAR: hold to torque, lift in the green.',
    stat: () => phase === 'jack' ? `Jack ${Math.round(jack * 100)}%` : phase === 'off' ? `${nuts.filter(n => n.off >= 1).length}/${N} nuts off` : phase === 'on' ? `${order.length}/${N} torqued` : '',
    step(dt, In) {
      msgT -= dt;
      if (phase === 'jack') {
        jt += dt * 2.6; jh = (Math.sin(jt * Math.PI) + 1) / 2;
        if (In.pressed) { if (jh < 0.18) { jack += 0.17; pulse(env, 160, 0.15, 0.2); } else { say('Wait for the bottom of the stroke.'); jack = Math.max(0, jack - 0.04); } }
        if (jack >= 1) { phase = 'off'; say('Wheel off the ground. Spin the nuts off.'); }
        return;
      }
      if (phase === 'off' || phase === 'on') {
        if (In.pressed) { let best = -1, bd = 40; nuts.forEach((n, i) => { const d = dist(In.x, In.y, ...np(n)); if (d < bd) { bd = d; best = i; } }); if (best >= 0) { cur = best; lastA = null; spin = 0; } }
      }
      if (phase === 'off' && cur >= 0) {
        const n = nuts[cur], [nx, ny] = np(n);
        let a; if (In.mode === 'pointer') a = Math.atan2(In.y - ny, In.x - nx); else if (In.sx || In.sy) a = Math.atan2(In.sy, In.sx); else a = null;
        if (a !== null && lastA !== null) { let d = a - lastA; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) < 1.2) { n.off = Math.min(1, n.off + Math.abs(d) / (Math.PI * 4)); if (Math.random() < Math.abs(d)) beep(env, 2200, 0.02, 0.01, 'square'); } }
        lastA = a;
        if (n.off >= 1 && n.on) { n.on = 0; cur = -1; pulse(env, 2500, 0.08, 0.06, 3, 'bandpass'); }
        if (nuts.every(n => n.off >= 1)) { phase = 'swap'; swapT = 1.2; say('Spare on. Now torque it down in a star.'); }
        return;
      }
      if (phase === 'swap') { swapT -= dt; if (swapT <= 0) { phase = 'on'; nuts.forEach(n => { n.on = 1; n.q = 0; }); cur = -1; } return; }
      if (phase === 'on') {
        if (cur >= 0 && nuts[cur].q) cur = -1;
        if (cur >= 0) {
          if (In.down) { torque += dt * 0.75; if (torque > 1.1) { torque = 0; nuts[cur].q = -1; strip++; say('Over-torqued: stripped a stud!'); pulse(env, 400, 0.3, 0.2); order.push(cur); cur = -1; } }
          if (In.released && cur >= 0) {
            if (torque < 0.25) { torque = 0; return; } // a click to pick
            const good = torque > 0.72 && torque < 0.95; nuts[cur].q = good ? 1 : 0.5; if (!good) { loose++; say(torque < 0.72 ? 'Under-torqued.' : 'A bit tight.'); }
            // star check: the right next nut is opposite-ish to the last one
            if (order.length) { const k = star.indexOf((cur - order[0] + N) % N); if (k !== order.length) { badOrder++; say('Not a star pattern: the wheel seats unevenly.'); } }
            order.push(cur); beep(env, good ? 880 : 500, 0.08, 0.05, 'triangle'); cur = -1; torque = 0;
          }
        }
        if (order.length >= N) { const q = clamp(1 - badOrder * 0.12 - strip * 0.25 - loose * 0.06, 0, 1); G.data.q = q; G.result = { ok: q > 0.3, grade: grade(q), title: q > 0.8 ? 'Wheel on, true and tight' : 'Wheel on', line: `${badOrder ? badOrder + ' out of order · ' : ''}${strip ? strip + ' stripped · ' : ''}${loose ? loose + ' off-torque' : 'all in spec'}` }; }
      }
    },
    draw(g, t) {
      g.fillStyle = '#3a3a34'; g.fillRect(0, 0, W, H); g.fillStyle = '#4a463e'; for (let i = 0; i < 30; i++) g.fillRect((i * 151) % W, (i * 89) % H, 40, 3);
      if (phase === 'jack') {
        const wy = cy - jack * 40 + 10;
        g.fillStyle = '#5a6a58'; g.beginPath(); g.moveTo(0, 40); g.lineTo(W, 40); g.lineTo(W, cy - 150 - jack * 40); g.lineTo(cx + 175, cy - 150 - jack * 40); g.arc(cx, cy - jack * 40, 175, -0.05, Math.PI + 0.05, true); g.lineTo(0, cy - 150 - jack * 40); g.closePath(); g.fill(); // fender and arch
        g.fillStyle = '#20201e'; g.beginPath(); g.ellipse(cx, 392, 150, 10, 0, 0, 6.283); g.fill(); // shadow
        g.fillStyle = '#1c1c1c'; g.beginPath(); g.arc(cx, wy, 140, 0, Math.PI * 2); g.fill();
        if (jack < 0.25) { g.fillStyle = '#1c1c1c'; g.fillRect(cx - 120, wy + 112, 240, 30); } // squashed flat on the ground
        for (let i = 0; i < 22; i++) { g.save(); g.translate(cx, wy); g.rotate(i / 22 * 6.283); g.fillStyle = '#2c2c2a'; g.fillRect(124, -9, 18, 18); g.restore(); }
        g.fillStyle = '#8a8f94'; g.beginPath(); g.arc(cx, wy, 92, 0, 6.283); g.fill(); g.fillStyle = '#6a6f74'; g.beginPath(); g.arc(cx, wy, 30, 0, 6.283); g.fill();
        for (let i = 0; i < nuts.length; i++) { const a = i / nuts.length * 6.283 - 1.57; g.fillStyle = '#c8ccd0'; g.beginPath(); g.arc(cx + Math.cos(a) * 58, wy + Math.sin(a) * 58, 8, 0, 6.283); g.fill(); }
        g.fillStyle = '#c0302a'; rr(g, cx - 40, 300 - jack * 40, 80, 70 + jack * 40, 6); g.fill();
        g.save(); g.translate(cx + 40, 330); g.rotate(-0.2 - jh * 0.9); g.fillStyle = '#ccc'; rr(g, 0, -6, 160, 12, 6); g.fill(); g.restore();
        bar(g, 20, 26, 200, 12, jack, C.teal, 'JACK HEIGHT'); text(g, jh < 0.18 ? 'NOW' : '', cx + 210, 330, 28, C.gold, 'center', 900);
        return;
      }
      const sw = phase === 'swap' ? Math.sin((1 - swapT / 1.2) * Math.PI) * 300 : 0;
      g.save(); g.translate(sw, 0);
      g.fillStyle = '#1c1c1c'; g.beginPath(); g.arc(cx, cy, 170, 0, 6.283); g.fill();
      for (let i = 0; i < 24; i++) { g.save(); g.translate(cx, cy); g.rotate(i / 24 * 6.283); g.fillStyle = '#2a2a2a'; g.fillRect(150, -10, 22, 20); g.restore(); }
      g.fillStyle = '#8a8f94'; g.beginPath(); g.arc(cx, cy, 120, 0, 6.283); g.fill(); g.fillStyle = '#6a6f74'; g.beginPath(); g.arc(cx, cy, 40, 0, 6.283); g.fill();
      nuts.forEach((n, i) => { const [x, y] = np(n); if (!n.on && phase === 'off') { g.fillStyle = '#4a4a4a'; g.beginPath(); g.arc(x, y, 8, 0, 6.283); g.fill(); return; }
        g.save(); g.translate(x, y); g.rotate(n.off * 12 + (phase === 'on' ? n.q * 3 : 0)); g.fillStyle = n.q === -1 ? C.red : n.q === 1 ? '#c8d0d8' : n.q ? C.gold : '#aab'; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(Math.cos(k * 1.047) * 15, Math.sin(k * 1.047) * 15); g.fill(); g.restore();
        if (i === cur) { g.strokeStyle = C.gold; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 24, 0, 6.283); g.stroke(); }
        if (phase === 'on' && order.includes(i)) text(g, String(order.indexOf(i) + 1), x, y - 32, 15, C.cream, 'center'); });
      g.restore();
      if (phase === 'off' && cur >= 0) bar(g, 20, 26, 200, 12, nuts[cur].off, C.teal, 'SPINNING OFF');
      if (phase === 'on') bar(g, 20, 26, 220, 14, torque / 1.1, torque > 0.95 ? C.red : torque > 0.72 ? C.green : C.gold, cur >= 0 ? 'TORQUE (hold, release in green)' : 'PICK THE NEXT NUT', [0.72 / 1.1, 0.95 / 1.1]);
      if (msgT > 0) text(g, msg, W / 2, H - 24, 18, C.cream, 'center');
    },
  };
  return G;
};

// ================================================================ engine misfire
// The engine idles rough: one cylinder is dead. Pull a plug wire and listen. A good cylinder pulled makes it
// stumble worse and the revs drop; the dead one changes nothing. Find it in as few pulls as you can, then
// fit a new plug there.
GAMES.misfire = (o, env) => {
  const N = o.cyl || 6, dead = (Math.random() * N) | 0, order = N === 6 ? [0, 3, 1, 4, 2, 5] : N === 4 ? [0, 2, 3, 1] : [0, 4, 3, 6, 5, 2, 1, 7];
  const pulled = new Set(); let pulls = 0, fireT = 0, k = 0, rpm = 780, sel = -1, msg = '', msgT = 0, guessed = false, puffs = [];
  const cpos = i => { const bank = i % 2, idx = i >> 1, n = Math.ceil(N / 2); return [230 + idx * (260 / Math.max(1, n - 1)), bank ? 280 : 150]; };
  const say = m => { msg = m; msgT = 2; };
  const G = {
    kicker: 'Under the hood', title: 'Find the misfire', data: {},
    hint: 'Click a plug wire to pull it (click again to push it back) and LISTEN. The revs and rhythm only stay the same when you pull the dead one. When you’re sure, hold the button on it to fit a new plug.',
    hintTouch: 'Tap a plug wire to pull it (tap again to push it back) and LISTEN. The rhythm only stays the same when you pull the dead one. When you’re sure, hold on it to fit a new plug.',
    stat: () => `${pulls} pull${pulls === 1 ? '' : 's'}`,
    step(dt, In) {
      msgT -= dt; for (const p of puffs) p.t -= dt; puffs = puffs.filter(p => p.t > 0);
      const live = order.filter(i => i !== dead && !pulled.has(i)).length, want = 780 - (N - 1 - live) * 150;
      rpm = lerp(rpm, want + Math.sin(performance.now() / 90) * 25, dt * 3);
      fireT -= dt;
      if (fireT <= 0) { const c = order[k % N]; k++; fireT = 60 / rpm * 2 / N * (1 + (Math.random() - 0.5) * 0.06); if (c !== dead && !pulled.has(c)) { pulse(env, 130, 0.09, 0.22, 1.2); puffs.push({ i: c, t: 0.25 }); } else pulse(env, 70, 0.05, 0.03); }
      if (In.pressed) { sel = -1; for (let i = 0; i < N; i++) if (dist(In.x, In.y, ...cpos(i)) < 34) sel = i; G.holdT = 0; }
      if (In.down && sel >= 0) { G.holdT = (G.holdT || 0) + dt; if (G.holdT > 1) { guessed = true; const ok = sel === dead; const q = ok ? clamp(1 - Math.max(0, pulls - 2) * 0.15, 0.2, 1) : 0; G.data.q = q; G.result = ok ? { ok: true, grade: grade(q), title: 'Smooth as silk', line: `Fitted a new plug in cylinder ${sel + 1}. ${pulls} pulls.` } : { ok: false, grade: 'F', title: 'Still missing', line: `Cylinder ${sel + 1} was fine. It was number ${dead + 1}.` }; return; } }
      if (In.released && sel >= 0 && (G.holdT || 0) < 0.35) { if (pulled.has(sel)) pulled.delete(sel); else { pulled.add(sel); pulls++; say(`Pulled number ${sel + 1}. Listen…`); pulse(env, 3000, 0.04, 0.06, 2, 'bandpass'); } }
      void guessed;
    },
    draw(g) {
      g.fillStyle = '#26282a'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#4a4e52'; rr(g, 190, 110, 340, 210, 16); g.fill(); g.fillStyle = '#5a5e62'; rr(g, 200, 120, 320, 50, 10); g.fill(); rr(g, 200, 258, 320, 50, 10); g.fill();
      g.fillStyle = '#8a3a2a'; rr(g, 300, 185, 120, 60, 10); g.fill(); text(g, 'V' + N, 360, 215, 22, C.cream, 'center');
      for (let i = 0; i < N; i++) {
        const [x, y] = cpos(i), p = pulled.has(i), puff = puffs.find(q => q.i === i);
        g.strokeStyle = p ? '#555' : '#c0302a'; g.lineWidth = 6; g.beginPath(); g.moveTo(360, 215); g.quadraticCurveTo((x + 360) / 2, y < 200 ? 60 : 370, x, p ? y + (y < 200 ? -30 : 30) : y); g.stroke();
        g.fillStyle = puff ? '#ffd080' : '#2a2a2a'; g.beginPath(); g.arc(x, y, 14, 0, 6.283); g.fill();
        text(g, String(i + 1), x, y + (y < 200 ? -26 : 28), 16, i === sel ? C.gold : C.muted, 'center');
        if (i === sel && (G.holdT || 0) > 0.35) { g.strokeStyle = C.gold; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 24, -1.57, -1.57 + 6.283 * Math.min(1, G.holdT)); g.stroke(); }
      }
      // tachometer
      g.strokeStyle = '#555'; g.lineWidth = 8; g.beginPath(); g.arc(620, 340, 60, Math.PI, 0); g.stroke();
      const a = Math.PI + (rpm / 1000) * Math.PI; g.strokeStyle = C.red; g.lineWidth = 3; g.beginPath(); g.moveTo(620, 340); g.lineTo(620 + Math.cos(a) * 54, 340 + Math.sin(a) * 54); g.stroke();
      text(g, `${Math.round(rpm)} rpm`, 620, 362, 16, C.cream, 'center');
      if (msgT > 0) text(g, msg, W / 2, 40, 20, C.cream, 'center');
    },
  };
  return G;
};

// ================================================================ patch weld
// The cracked plate slides past the torch. Steer the torch to stay on the seam, hold to strike the arc, and
// let go before the heat burns a hole. Too cold and the bead lies on top without fusing.
GAMES.weld = (o, env) => {
  const len = 9, seam = x => 210 + Math.sin(x * 0.011) * 50 + Math.sin(x * 0.031 + 1) * 16, tx = 250;
  let t0 = 0, heat = 0.3, ty = 210, good = 0, bad = 0, holes = 0, cold = 0; const bead = [], sparks = [];
  const G = {
    kicker: 'Workshop', title: o.title || 'Weld the crack', data: {},
    hint: 'Move up and down to keep the torch on the seam. Hold to weld; let go before the heat goes red or it burns through. Too cold and the bead won’t fuse.',
    hintTouch: 'Slide up and down to keep the torch on the seam. Hold to weld; lift off before the heat goes red. Too cold and it won’t fuse.',
    stat: () => `${Math.round(clamp(t0 / len, 0, 1) * 100)}% along`,
    step(dt, In) {
      t0 += dt; const scroll = t0 * 60;
      ty = In.mode === 'pointer' ? In.y : clamp(ty + In.sy * dt * 180, 60, H - 60);
      const sy = seam(scroll + tx), off = Math.abs(ty - sy);
      if (In.down) { heat += dt * (0.35 + 0.25 * Math.sin(t0 * 0.7) ** 2); for (let i = 0; i < 3; i++) sparks.push({ x: tx, y: ty, vx: rand(-160, 160), vy: rand(-220, -20), t: rand(0.2, 0.5) }); if (Math.random() < dt * 30) pulse(env, 3500, 0.04, 0.05, 1, 'highpass'); }
      else heat -= dt * 0.28;
      heat = clamp(heat, 0, 1.05);
      if (In.down) {
        let q;
        if (heat > 0.97) { q = 'hole'; holes++; heat = 0.6; pulse(env, 500, 0.3, 0.2); }
        else if (heat < 0.4) { q = 'cold'; cold += dt; }
        else if (off > 12) { q = 'off'; bad += dt; }
        else { q = 'good'; good += dt; }
        bead.push({ x: scroll + tx, y: ty, q });
      }
      for (const s of sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 600 * dt; }
      for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].t <= 0) sparks.splice(i, 1);
      if (t0 >= len) { const span = len * 0.8, q = clamp(good / span - holes * 0.12 - cold * 0.05, 0, 1); G.data.q = q; G.result = { ok: q > 0.35, grade: grade(q), title: q > 0.8 ? 'Stacked dimes' : q > 0.35 ? 'It’ll hold' : 'Weak weld', line: `${Math.round(good / span * 100)}% sound bead${holes ? ` · ${holes} burn-through` : ''}` }; }
    },
    draw(g, t) {
      const scroll = t0 * 60;
      g.fillStyle = '#1a1c1e'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#5a5e62'; g.fillRect(0, 50, W, H - 100);
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= W; x += 6) { const y = seam(scroll + x); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
      for (const b of bead) { const x = b.x - scroll; if (x < -10 || x > W) continue; g.fillStyle = b.q === 'good' ? '#b8b0a0' : b.q === 'cold' ? '#7a7a80' : b.q === 'hole' ? '#000' : '#8a7060'; g.beginPath(); g.arc(x, b.y, b.q === 'hole' ? 9 : 6, 0, 6.283); g.fill(); if (b.q === 'good' && x > tx - 80) { g.fillStyle = `rgba(255,140,40,${(1 - (tx - x) / 80) * 0.7})`; g.beginPath(); g.arc(x, b.y, 6, 0, 6.283); g.fill(); } }
      for (const s of sparks) { g.fillStyle = `rgba(255,220,120,${s.t * 2})`; g.fillRect(s.x, s.y, 2, 2); }
      g.fillStyle = '#2a4a6a'; g.save(); g.translate(tx, ty); g.rotate(0.5); rr(g, -8, -90, 16, 80, 6); g.fill(); g.restore();
      bar(g, 20, 26, 220, 12, heat, heat > 0.9 ? C.red : heat > 0.4 ? C.gold : C.blue, 'HEAT', [0.4, 0.9]);
    },
  };
  return G;
};

// ================================================================ fire lighting
// Drag the striker hard down the ferro rod: the sparks fly where you scrape, so aim them at the tinder. Once it
// smoulders, blow in long gentle breaths with pauses between. Feed kindling only when there's real flame.
GAMES.fire = (o, env) => {
  const tx = 360, ty = 330; let phase = 'spark', ember = 0, flame = 0, rodX = 300, drag = null, sparks = [], breath = 0, rest = 1, kindling = 0, msg = '', msgT = 0, smoke = [], wet = o.wet || 0;
  const say = m => { msg = m; msgT = 1.8; };
  const G = {
    kicker: 'Camp', title: 'Light the fire', data: {},
    hint: 'Hold and drag the striker fast DOWN the rod to throw sparks onto the tinder (keys: aim with A / D, press to strike). Then blow: hold a second or so, rest, repeat. Press S (or click the sticks) to add kindling once it flames.',
    hintTouch: 'Swipe fast DOWN the rod to throw sparks onto the tinder. Then blow: hold a second or so, rest, repeat. Tap the sticks to add kindling once it flames.',
    stat: () => phase === 'spark' ? 'Catch a spark' : `Flame ${Math.round(flame * 100)}% · kindling ${kindling}/3`,
    step(dt, In) {
      msgT -= dt;
      for (const s of sparks) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 500 * dt; if (s.y > ty - 8 && s.live) { s.live = false; if (Math.abs(s.x - tx) < 40 && phase === 'spark') ember += 0.09 * (1 - wet * 0.5); } }
      sparks = sparks.filter(s => s.t > 0);
      if (phase === 'spark') {
        if (In.mode === 'pointer') {
          if (In.pressed) drag = { x: In.x, y: In.y, t: performance.now() };
          if (In.down && drag) rodX = lerp(rodX, In.x, 0.3);
          if (In.released && drag) { const dy = In.y - drag.y, dtm = (performance.now() - drag.t) / 1000; if (dy > 40) { const sp = dy / Math.max(dtm, 0.05); strike(clamp(sp / 900, 0.2, 1.4)); } drag = null; }
        } else { rodX = clamp(rodX + In.sx * dt * 220, 160, 560); if (In.pressed) strike(rand(0.6, 1.1)); }
        ember = Math.max(0, ember - dt * 0.05);
        if (ember >= 1) { phase = 'blow'; ember = 0.5; say('It’s smouldering! Now blow gently.'); }
        return;
      }
      // blowing: long gentle breaths with rests; too long and you blow it out, too often and it starves
      if (In.down) { breath += dt; rest = 0; if (breath < 1.6) { ember += dt * 0.28 * (rest < 0.4 ? 1 : 1); } else { ember -= dt * 0.5; if (breath > 1.6 && breath < 1.7) say('Too long, catch your breath.'); } if (Math.random() < dt * 20) pulse(env, 600, 0.12, 0.03); }
      else { if (breath > 0 && breath < 0.35) { ember -= 0.08; say('Short puffs scatter it. Longer breaths.'); } breath = 0; rest += dt; ember -= dt * (0.05 + Math.max(0, rest - 3) * 0.08); }
      ember = clamp(ember, 0, 1.2);
      flame = lerp(flame, clamp((ember - 0.55) * 2.2, 0, 1) * (0.5 + kindling * 0.17), dt * 2);
      if (Math.random() < dt * 6) smoke.push({ x: tx + rand(-10, 10), y: ty - 10, t: 2 });
      for (const s of smoke) { s.t -= dt; s.y -= dt * 30; s.x += dt * 8; } smoke = smoke.filter(s => s.t > 0);
      const kin = In.altP || (In.pressed && In.mode === 'pointer' && dist(In.x, In.y, 600, 330) < 60);
      if (kin) { if (flame > 0.45) { kindling++; ember = Math.min(1.2, ember + 0.15); say(['Twigs catch.', 'Pencil sticks catch.', 'Thumb-thick sticks catch!'][kindling - 1] || ''); pulse(env, 1200, 0.3, 0.06, 1, 'bandpass'); } else { ember -= 0.35; say('Too soon: it smothers.'); } }
      if (ember <= 0) { G.result = { ok: false, grade: 'F', title: 'It went out', line: 'Start again with fresh tinder.' }; return; }
      if (kindling >= 3 && flame > 0.75) { const q = clamp(1 - wet * 0.3, 0.5, 1); G.data.q = q; G.result = { ok: true, grade: grade(q), title: 'Fire’s going', line: 'A proper campfire, lit with one rod.' }; }
    },
    draw(g, t) {
      g.fillStyle = '#1c2016'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#3a3226'; g.beginPath(); g.ellipse(tx, ty + 20, 200, 40, 0, 0, 6.283); g.fill();
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; g.fillStyle = '#6a6460'; g.beginPath(); g.ellipse(tx + Math.cos(a) * 110, ty + 10 + Math.sin(a) * 24, 26, 16, 0, 0, 6.283); g.fill(); }
      // tinder nest
      g.strokeStyle = '#a08a5a'; g.lineWidth = 2; for (let i = 0; i < 40; i++) { const a = i * 2.4; g.beginPath(); g.moveTo(tx + Math.cos(a) * 34, ty + Math.sin(a) * 8); g.lineTo(tx + Math.cos(a + 1.3) * 30, ty - 6 + Math.sin(a + 1.3) * 8); g.stroke(); }
      for (let k = 0; k < kindling; k++) for (let i = 0; i < 4; i++) { g.save(); g.translate(tx, ty - 6 - k * 6); g.rotate(i * 0.8 + k); g.fillStyle = '#6a4a2a'; g.fillRect(-40 + k * 4, -3, 80 - k * 8, 6 + k * 2); g.restore(); }
      const glow = phase === 'spark' ? ember : ember;
      if (glow > 0) { const gr = g.createRadialGradient(tx, ty - 6, 2, tx, ty - 6, 60 + flame * 80); gr.addColorStop(0, `rgba(255,170,60,${Math.min(1, glow)})`); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = gr; g.fillRect(tx - 160, ty - 200, 320, 240); }
      if (flame > 0.05) for (let i = 0; i < 6; i++) { const h = (60 + i * 8) * flame * (0.8 + Math.sin(t * 9 + i) * 0.2); g.fillStyle = i % 2 ? 'rgba(255,200,80,.85)' : 'rgba(255,120,30,.8)'; g.beginPath(); g.moveTo(tx - 24 + i * 9, ty - 6); g.quadraticCurveTo(tx - 20 + i * 8 + Math.sin(t * 7 + i) * 10, ty - h * 0.6, tx - 14 + i * 7, ty - h); g.quadraticCurveTo(tx - 8 + i * 6, ty - h * 0.5, tx - 6 + i * 6, ty - 6); g.fill(); }
      for (const s of smoke) { g.fillStyle = `rgba(200,200,200,${s.t * 0.1})`; g.beginPath(); g.arc(s.x, s.y, 10 + (2 - s.t) * 10, 0, 6.283); g.fill(); }
      for (const s of sparks) { g.fillStyle = `rgba(255,230,150,${Math.min(1, s.t * 3)})`; g.fillRect(s.x, s.y, 3, 3); }
      if (phase === 'spark') { g.fillStyle = '#3a3a3a'; rr(g, rodX - 7, 60, 14, 200, 5); g.fill(); g.fillStyle = '#6a4a2a'; rr(g, rodX - 12, 40, 24, 40, 6); g.fill(); bar(g, 20, 26, 200, 12, ember, C.blaze, 'EMBER'); }
      else { bar(g, 20, 26, 200, 12, ember / 1.2, ember < 0.3 ? C.red : C.blaze, 'EMBER'); bar(g, 20, 62, 200, 12, Math.min(1, breath / 1.6), breath > 1.3 ? C.red : C.teal, 'BREATH', [0.4 / 1.6, 1.3 / 1.6]);
        g.fillStyle = flame > 0.45 ? '#8a6a3a' : '#4a3a2a'; for (let i = 0; i < 5; i++) { g.save(); g.translate(600, 330); g.rotate(i * 0.12 - 0.2); g.fillRect(-50, -3 - i * 7, 100, 6); g.restore(); } text(g, 'KINDLING', 600, 372, 13, flame > 0.45 ? C.gold : C.muted, 'center'); }
      if (msgT > 0) text(g, msg, W / 2, 110, 20, C.cream, 'center');
    },
  };
  // strike: sparks shower from where the striker meets the rod, angled by how you scraped
  function strike(power) { for (let i = 0; i < 30 * power; i++) sparks.push({ x: rodX, y: 250, vx: rand(-80, 80) + (tx - rodX) * 0.4, vy: rand(-40, 120) * power, t: rand(0.5, 1), live: true }); pulse(env, 4000, 0.12, 0.12 * power, 1, 'highpass'); }
  return G;
};

// ================================================================ panning
// Swirl the pan (circle the mouse, roll the stick, or tap the arrows round). The water spins the light sand to
// the rim; hold the button to tilt the lip and let it wash out. Swirl too hard and the heavy flakes go too.
GAMES.pan = (o, env) => {
  const cx = 360, cy = 215, R = 150, metal = o.metal || 'silver';
  const parts = [];
  for (let i = 0; i < 170; i++) { const a = rand(0, 6.283), r = Math.sqrt(Math.random()) * R * 0.85; parts.push({ a, r, m: 1, gone: false }); }
  const nF = 3 + (Math.random() * (o.rich ? 10 : 6) | 0); for (let i = 0; i < nF; i++) parts.push({ a: rand(0, 6.283), r: rand(0, R * 0.5), m: 6, gone: false, flake: true });
  let w = 0, lastA = null, tilt = 0, time = 0, splash = [];
  const G = {
    kicker: 'Prospecting', title: `Pan for ${metal}`, data: {},
    hint: 'Circle the mouse around the pan (or roll the stick / arrows round) to swirl. Hold the button to tip the lip at the bottom and wash out the light sand. Keep the heavy flakes.',
    hintTouch: 'Draw circles around the pan with your finger to swirl. Slide down onto the lip at the bottom to tip it and wash out sand. Keep the heavy flakes.',
    stat: () => { const s = parts.filter(p => !p.flake && !p.gone).length, f = parts.filter(p => p.flake && !p.gone).length; return `Sand ${Math.round(s / 1.7)}% · flakes ${f}`; },
    step(dt, In) {
      time += dt;
      let a = null; if (In.mode === 'pointer') { if (dist(In.x, In.y, cx, cy) > 20) a = Math.atan2(In.y - cy, In.x - cx); } else if (In.sx || In.sy) a = Math.atan2(In.sy, In.sx);
      if (a !== null && lastA !== null) { let d = a - lastA; d = Math.atan2(Math.sin(d), Math.cos(d)); w = lerp(w, d / Math.max(dt, 1e-3), dt * 4); } else w = lerp(w, 0, dt * 1.5);
      lastA = a; w = clamp(w, -14, 14);
      tilt = lerp(tilt, In.down && (!In.touch || In.y > cy + R * 0.62) ? 1 : 0, dt * 4);
      if (Math.abs(w) > 1 && Math.random() < dt * 8) pulse(env, 700 + Math.abs(w) * 40, 0.2, 0.02, 1, 'bandpass');
      for (const p of parts) {
        if (p.gone) continue;
        p.a += w * dt * (p.flake ? 0.6 : 0.9);
        p.r += (w * w * 0.9 / p.m - (p.flake ? 30 : 6) - tilt * (p.flake ? 0 : -14)) * dt;
        p.r = clamp(p.r, 0, R + 10);
        // over the lip at the bottom of the pan when tilted
        const lipA = Math.PI / 2, onLip = Math.abs(Math.atan2(Math.sin(p.a - lipA), Math.cos(p.a - lipA))) < 0.8;
        if (p.r > R * 0.92 && tilt > 0.5 && onLip) { p.gone = true; splash.push({ x: cx + Math.cos(p.a) * R, y: cy + Math.sin(p.a) * R, t: 0.4 }); }
      }
      for (const s of splash) s.t -= dt; splash = splash.filter(s => s.t > 0);
      const sand = parts.filter(p => !p.flake && !p.gone).length, fl = parts.filter(p => p.flake && !p.gone).length;
      if (sand < 12 || time > 50) { const q = clamp(fl / nF - (sand > 12 ? 0.3 : 0), 0, 1); G.data.q = q; G.data.flakes = fl; G.result = { ok: fl > 0, grade: grade(q), title: fl ? `${fl} flake${fl > 1 ? 's' : ''} of ${metal}` : 'Nothing but sand', line: fl ? `You kept ${fl} of ${nF}.` : 'Swirl gentler: the heavy stuff went over the lip.' }; }
    },
    draw(g, t) {
      g.fillStyle = '#2a4a4a'; g.fillRect(0, 0, W, H); for (let i = 0; i < 20; i++) { g.strokeStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo((i * 97 + t * 30) % W, (i * 41) % H); g.lineTo((i * 97 + t * 30) % W + 50, (i * 41) % H); g.stroke(); }
      g.save(); g.translate(cx, cy); g.scale(1, 1 - tilt * 0.12); g.translate(-cx, -cy - tilt * 10);
      g.fillStyle = '#4a4a4c'; g.beginPath(); g.arc(cx, cy, R + 18, 0, 6.283); g.fill(); g.fillStyle = '#2c2c2e'; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.fill();
      for (let i = 0; i < 5; i++) { g.strokeStyle = 'rgba(255,255,255,.05)'; g.beginPath(); g.arc(cx, cy, R * (0.3 + i * 0.15), 0, 6.283); g.stroke(); }
      g.fillStyle = 'rgba(120,170,180,.25)'; g.beginPath(); g.arc(cx, cy, R, 0, 6.283); g.fill();
      for (const p of parts) { if (p.gone) continue; const x = cx + Math.cos(p.a) * p.r, y = cy + Math.sin(p.a) * p.r; g.fillStyle = p.flake ? (metal === 'gold' ? '#f0c840' : '#e8eef2') : '#a08a60'; g.fillRect(x - (p.flake ? 3 : 1.5), y - (p.flake ? 2 : 1.5), p.flake ? 6 : 3, p.flake ? 4 : 3); if (p.flake && Math.sin(t * 8 + p.a * 5) > 0.8) { g.fillStyle = '#fff'; g.fillRect(x - 1, y - 1, 2, 2); } }
      g.restore();
      for (const s of splash) { g.fillStyle = `rgba(200,230,240,${s.t * 2})`; g.beginPath(); g.arc(s.x, s.y + 10, 4, 0, 6.283); g.fill(); }
      bar(g, 20, 26, 200, 12, Math.abs(w) / 14, Math.abs(w) > 9 ? C.red : Math.abs(w) > 3 ? C.green : C.muted, 'SWIRL', [3 / 14, 9 / 14]);
      text(g, tilt > 0.5 ? 'Tipping the lip' : 'Hold to tip', cx, cy + R + 40, 16, tilt > 0.5 ? C.gold : C.muted, 'center');
    },
  };
  return G;
};

// ================================================================ camp skillet
// Everything you caught or shot goes in the pan at once, and each cooks at its own pace. Flip each piece
// when the underside turns golden, then plate it when the second side is done. Watch the smoke.
GAMES.cook = (o, env) => {
  const items = (o.items || ['steak', 'fish']).slice(0, 5).map((k, i) => ({ k, x: 0, y: 0, side: [0, 0], up: 0, plated: false, rate: k === 'fish' ? 0.15 : k === 'bird' ? 0.11 : 0.085, t0: i * 1.8, on: false }));
  const slots = [[290, 180], [430, 180], [360, 270], [270, 290], [450, 290]];
  items.forEach((it, i) => { [it.x, it.y] = slots[i]; });
  let time = 0, sizzle = 0;
  const col = d => d < 0.5 ? [196, 80, 80] : d < 0.85 ? [lerp(196, 170, (d - 0.5) / 0.35), lerp(80, 110, (d - 0.5) / 0.35), lerp(80, 60, (d - 0.5) / 0.35)] : d < 1.05 ? [150, 92, 42] : d < 1.2 ? [90, 50, 26] : [30, 22, 18];
  const G = {
    kicker: 'Camp', title: 'Cook over the fire', data: {},
    hint: 'Click a piece to flip it when its underside is golden (watch the edges). Click again once both sides are done to plate it. Different things cook at different speeds.',
    hintTouch: 'Tap a piece to flip it when its underside is golden. Tap again once both sides are done to plate it.',
    stat: () => `${items.filter(i => i.plated).length}/${items.length} plated`,
    step(dt, In) {
      time += dt; sizzle -= dt;
      for (const it of items) { if (time > it.t0 && !it.on && !it.plated) { it.on = true; pulse(env, 2600, 0.5, 0.08, 0.6, 'highpass'); } if (!it.on || it.plated) continue; it.side[1 - it.up] += dt * it.rate * (0.85 + Math.sin(time * 0.3 + it.t0) * 0.15); }
      if (sizzle <= 0 && items.some(i => i.on && !i.plated)) { sizzle = 0.18; pulse(env, 3000 + items.filter(i => i.on && !i.plated).reduce((a, i) => a + Math.max(...i.side), 0) * 800, 0.25, 0.02, 0.6, 'highpass'); }
      if (In.pressed) {
        let best = null, bd = 50; for (const it of items) { if (!it.on || it.plated) continue; const d = dist(In.x, In.y, it.x, it.y); if (d < bd) { bd = d; best = it; } }
        if (best) { if (best.side[0] > 0.7 && best.side[1] > 0.7 && best.flipped) { best.plated = true; beep(env, 700, 0.1, 0.04, 'triangle'); } else { best.up = 1 - best.up; best.flipped = true; pulse(env, 1500, 0.15, 0.06, 1, 'bandpass'); } }
      }
      if (items.every(i => i.plated) || time > 80) {
        const sc = items.map(i => i.plated ? clamp(1 - (Math.abs(i.side[0] - 0.95) + Math.abs(i.side[1] - 0.95)) * 1.5, 0, 1) : 0), q = sc.reduce((a, b) => a + b, 0) / items.length;
        G.data.q = q; G.data.burnt = items.filter(i => Math.max(...i.side) > 1.2).length;
        G.result = { ok: q > 0.3, grade: grade(q), title: q > 0.8 ? 'Camp chef' : q > 0.45 ? 'Good eating' : 'Charred', line: `${G.data.burnt ? G.data.burnt + ' burnt · ' : ''}${items.length} served` };
      }
    },
    draw(g, t) {
      g.fillStyle = '#16120e'; g.fillRect(0, 0, W, H);
      const gr = g.createRadialGradient(360, 380, 10, 360, 380, 300); gr.addColorStop(0, 'rgba(255,130,40,.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.fillStyle = '#202022'; g.beginPath(); g.arc(360, 230, 175, 0, 6.283); g.fill(); g.fillStyle = '#2c2c30'; g.beginPath(); g.arc(360, 230, 160, 0, 6.283); g.fill();
      g.fillStyle = '#202022'; rr(g, 520, 215, 190, 30, 12); g.fill();
      for (const it of items) {
        if (!it.on) continue;
        if (it.plated) { continue; }
        const down = it.side[1 - it.up], top = it.side[it.up], c = col(top), e = col(down);
        g.save(); g.translate(it.x, it.y);
        const s = it.k === 'fish' ? [54, 22] : it.k === 'bird' ? [40, 30] : [46, 34];
        g.fillStyle = `rgb(${e.map(Math.round)})`; g.beginPath(); g.ellipse(0, 0, s[0] + 4, s[1] + 4, 0, 0, 6.283); g.fill();
        g.fillStyle = `rgb(${c.map(Math.round)})`; g.beginPath(); g.ellipse(0, 0, s[0], s[1], 0, 0, 6.283); g.fill();
        if (down > 1.15) { g.fillStyle = `rgba(120,120,120,${0.2 + Math.sin(t * 5) * 0.1})`; g.beginPath(); g.arc(Math.sin(t * 2) * 10, -40 - (t * 30 % 40), 16, 0, 6.283); g.fill(); }
        g.restore();
      }
      const plated = items.filter(i => i.plated); plated.forEach((it, i) => { g.fillStyle = '#e8e4da'; g.beginPath(); g.ellipse(80, 90 + i * 60, 46, 22, 0, 0, 6.283); g.fill(); const c = col(Math.max(...it.side)); g.fillStyle = `rgb(${c.map(Math.round)})`; g.beginPath(); g.ellipse(80, 86 + i * 60, 30, 13, 0, 0, 6.283); g.fill(); });
      text(g, 'PLATE', 80, 50, 14, C.muted, 'center');
    },
  };
  return G;
};
