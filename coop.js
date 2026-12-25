// coop.js: online co-op. Friends with the page open join a party by code and play in the same world:
// you see each other walk, drive and shoot; time and weather follow the host; the host's herds are shared
// (guests see the host's elk and deer, and a guest's hit is sent to the host to resolve); kills, catches and
// pings show up for everyone; you can ride along in a friend's rig.
// It runs entirely over the room capability's presence (absolute state, ~10 Hz) with a short ring of events,
// so nothing depends on any single message arriving. Everything heard from a peer is untrusted: numbers are
// clamped and text is only ever set with textContent.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, a, b, d = 0) => (typeof v === 'number' && isFinite(v)) ? clamp(v, a, b) : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
export const QUICK = ['Over here!', 'Game spotted!', 'Hold up', 'Nice shot!', 'Need a hand', 'Heading back to the rig', 'Camp here tonight?', 'Follow me'];
const LOOK_KEYS = ['frame', 'build', 'height', 'skin', 'eyes', 'eyeS', 'brows', 'nose', 'mouth', 'hair', 'hairC', 'beard', 'top', 'topC', 'topC2', 'legs', 'legC', 'legC2', 'boots', 'bootC', 'bootC2', 'gloves', 'gloveC', 'hat', 'hatC', 'hatC2', 'glasses', 'neck', 'neckC', 'pack', 'packC', 'packC2', 'extra'];
const COLOR = /^#[0-9a-f]{6}$/i, WORD = /^[a-z0-9_]{1,16}$/i;
function cleanLook(L) {
  const o = {}; if (!L || typeof L !== 'object') return o;
  for (const k of LOOK_KEYS) { const v = L[k]; if (typeof v === 'number' && isFinite(v)) o[k] = clamp(v, 0, 3); else if (typeof v === 'string' && (COLOR.test(v) || WORD.test(v))) o[k] = v; }
  return o;
}
// a tiny stand-in for the room capability when testing locally across tabs (BroadcastChannel)
export function mockRoom(name = 'bc-mock') {
  if (typeof BroadcastChannel === 'undefined') return null;
  const me = 'p' + Math.random().toString(36).slice(2, 8), ch = new BroadcastChannel(name), peers = new Map(), subs = new Set();
  let mine = {};
  const emit = () => subs.forEach(f => f({ peers: [...peers.values(), { peer: me, isMe: true, state: mine }], joined: [], left: [] }));
  ch.onmessage = e => { const m = e.data; if (m.bye) peers.delete(m.peer); else peers.set(m.peer, { peer: m.peer, isMe: false, state: m.state, at: Date.now() }); emit(); };
  setInterval(() => { const n = Date.now(); for (const [k, p] of peers) if (n - p.at > 5000) peers.delete(k); }, 1000);
  const api = {
    presence(patch) { mine = Object.assign({}, mine, patch); ch.postMessage({ peer: me, state: mine }); },
    onPeers(f) { subs.add(f); return () => subs.delete(f); },
    peers() { return [...peers.values(), { peer: me, isMe: true, state: mine }]; },
    async join(n) { return mockRoom(name + ':' + n); },
    leave() { ch.postMessage({ peer: me, bye: true }); ch.close(); },
    me,
  };
  return api;
}

export class Coop {
  constructor(E) { this.E = E; this.base = null; this.room = null; this.code = ''; this.peers = new Map(); this.seq = 0; this.ring = []; this.sendT = 0; this.status = 'offline'; this.ride = null; this.lastSeen = {}; }
  get active() { return !!this.room; }
  async ensure() {
    if (this.base) return this.base;
    try { if (window.__roomMock) this.base = mockRoom(window.__roomMock); else if (window.claude && window.claude.use) this.base = await window.claude.use('room'); } catch (e) { this.base = null; }
    return this.base;
  }
  newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.random() * A.length | 0]; return s; }
  async join(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (code.length < 4) { this.E.toast('A party code is 4 to 8 letters and numbers.'); return false; }
    this.status = 'connecting'; this.E.refresh();
    const base = await this.ensure();
    if (!base) { this.status = 'offline'; this.E.toast('Online play isn’t available in this view. Open the game from its claude.ai page to play with friends.'); this.E.refresh(); return false; }
    await this.leave(true);
    let r = null; try { r = await base.join('party-' + code); } catch (e) { r = null; }
    if (!r) { this.status = 'offline'; this.E.toast('Couldn’t join that party. Try again.'); this.E.refresh(); return false; }
    this.room = r; this.code = code; this.pk = Date.now() % 1e9; this.status = 'online'; this.peers.clear(); this.joinedAt = performance.now();
    this.off = r.onPeers(ev => this.onPeers(ev));
    try { const list = r.peers && r.peers(); if (list && list.then) list.then(l => this.onPeers({ peers: l })); else if (list) this.onPeers({ peers: list }); } catch (e) {}
    this.push(true);
    this.E.toast(`Joined party ${code}. Share the code with friends: they enter it in the Friends tab.`); this.E.refresh();
    return true;
  }
  async leave(quiet) {
    if (!this.room) return;
    try { this.off && this.off(); } catch (e) {}
    try { this.room.leave && await this.room.leave(); } catch (e) {}
    for (const p of this.peers.values()) this.E.dropPeer(p);
    this.peers.clear(); this.room = null; this.code = ''; this.pk = 0; this.claimed = false; this.status = 'offline'; this.ride = null;
    if (!quiet) { this.E.toast('You left the party.'); this.E.refresh(); }
  }
  // who's here: our own entry is marked isMe
  onPeers(ev) {
    const list = (ev && (ev.peers || ev.all)) || []; const seen = new Set();
    for (const p of list) {
      if (!p || p.isMe) continue; const id = str(p.peer, 64) || str(p.id, 64); if (!id) continue; seen.add(id);
      let q = this.peers.get(id); if (!q) { q = { id, s: null, last: -1, born: performance.now() }; this.peers.set(id, q); }
      const st = p.state || p.presence || p.data; if (st && typeof st === 'object') this.take(q, st);
    }
    if (ev && ev.peers) for (const [id, q] of this.peers) if (!seen.has(id)) { this.E.toast(`${q.name || 'A friend'} left the party.`); this.E.dropPeer(q); this.peers.delete(id); }
    this.E.refresh();
  }
  // a peer's state, cleaned
  take(q, st) {
    const first = !q.s, E = this.E;
    q.name = str(st.n, 20) || 'Ranger'; q.look = cleanLook(st.lk); q.host = !!st.ho;
    q.s = { x: num(st.x, -1e5, 1e5), y: num(st.y, -1e3, 5e3), z: num(st.z, -1e5, 1e5), f: num(st.f, -10, 10), sp: num(st.sp, 0, 60), tool: num(st.tl, -1, 9) | 0, inTruck: !!st.tr, rig: str(st.rg, 20), vx: num(st.vx, -1e5, 1e5), vz: num(st.vz, -1e5, 1e5), vy: num(st.vy, -1e3, 5e3), vh: num(st.vh, -10, 10), region: str(st.re, 16), torch: !!st.to, aim: !!st.am, dog: str(st.dg, 20), hp: num(st.hp, 0, 100, 100), ride: str(st.ri, 64) };
    if (st.ho && st.w) q.world = { day: num(st.w.d, 1, 1e5, 1) | 0, time: num(st.w.t, 0, 24), wx: str(st.w.x, 10), wind: num(st.w.wd, -10, 10), wsp: num(st.w.ws, 0, 20) };
    q.herd = Array.isArray(st.hd) ? st.hd.slice(0, 32).map(h => Array.isArray(h) ? [str(h[0], 12), str(h[1], 8), !!h[2], num(h[3], -1e5, 1e5), num(h[4], -1e5, 1e5), num(h[5], -10, 10), str(h[6], 8), num(h[7], 0, 1)] : null).filter(Boolean) : null;
    q.pk = num(st.pk, 0, 1e9) | 0;
    if (first) { E.toast(`${q.name} joined the party.`); E.jingle([523, 659]); }
    // events we haven't seen yet
    if (Array.isArray(st.ev)) for (const e of st.ev.slice(-12)) {
      if (!e || typeof e !== 'object') continue; const i = num(e.i, 0, 1e9) | 0; if (i <= q.last) continue; q.last = Math.max(q.last, i);
      if (first) continue; // don't replay history on join
      this.event(q, e);
    }
  }
  event(q, e) {
    const E = this.E, k = str(e.k, 12), x = num(e.x, -1e5, 1e5), z = num(e.z, -1e5, 1e5);
    if (k === 'shot') E.peerShot(q, x, num(e.y, -1e3, 5e3), z, num(e.dx, -1, 1), num(e.dy, -1, 1), num(e.dz, -1, 1), str(e.g, 16));
    else if (k === 'kill') E.toast(`${q.name}: ${str(e.t, 60)}`);
    else if (k === 'fish') E.toast(`${q.name} landed a ${str(e.t, 40)} (${num(e.kg, 0, 200).toFixed(2)} kg)!`);
    else if (k === 'ping') E.peerPing(q, x, z, str(e.t, 30));
    else if (k === 'say') E.peerSay(q, QUICK[num(e.m, 0, QUICK.length - 1) | 0]);
    else if (k === 'hit' && this.isHost()) E.peerHit(q, str(e.a, 12), num(e.t, 0, 2000), str(e.g, 16), num(e.hx, -1e5, 1e5), num(e.hy, -1e3, 5e3), num(e.hz, -1e5, 1e5));
    else if (k === 'down' && str(e.to, 64) === this.myId()) E.toast(`${q.name}: ${str(e.t, 80)}`);
    else if (k === 'took' && this.isHost() && E.peerTook) E.peerTook(q, str(e.a, 12));
    else if (k === 'post' && E.peerPost) E.peerPost(q, str(e.t, 60), num(e.s, 0, 5));
  }
  myId() { return this.room && (this.room.me || (this.room.self && this.room.self.peer)) || ''; }
  // the host: whoever's been here longest settles time, weather and herds. Ties break on the smallest id.
  // the host: whoever joined first (smallest join stamp) settles time, weather and herds
  isHost() { return !!this.room && this.claimed; }
  decideHost() { this.claimed = ![...this.peers.values()].some(q => q.s && q.pk && (q.pk < this.pk || (q.pk === this.pk && q.id < this.myId()))); }
  host() { let b = null; for (const q of this.peers.values()) if (q.s && q.pk && (!b || q.pk < b.pk)) b = q; return b && b.pk < this.pk ? b : null; }
  send(k, d = {}) { if (!this.room) return; this.ring.push(Object.assign({ i: ++this.seq, k }, d)); if (this.ring.length > 10) this.ring.shift(); this.push(true); }
  push(now) {
    if (!this.room) return;
    const E = this.E, S = E.S(), P = E.pos(), V = S.veh;
    if (!this.pk) this.pk = Date.now() % 1e9;
    this.decideHost();
    const st = { n: (S.look && S.look.name || 'Ranger').slice(0, 20), lk: this.lookCache || (this.lookCache = cleanLook(S.look)), x: +P.x.toFixed(2), y: +P.y.toFixed(2), z: +P.z.toFixed(2), f: +P.face.toFixed(3), sp: +(P.speed || 0).toFixed(2), tl: S.tool, tr: !!S.inTruck, rg: E.rigId(), vx: +V.x.toFixed(2), vz: +V.z.toFixed(2), vy: +E.rigY().toFixed(2), vh: +V.h.toFixed(3), re: E.region(), to: !!S.torch, am: !!E.aiming(), dg: S.dog ? S.dog.breed : '', hp: Math.round((S.body && S.body.hp) || 100), ri: this.ride ? this.ride.id : '', ev: this.ring, ho: this.claimed ? 1 : 0, pk: this.pk };
    if (this.claimed) { st.w = { d: S.day, t: +S.time.toFixed(3), x: (S.wx && S.wx.type) || 'clear', wd: +((S.wind && S.wind.dir) || 0).toFixed(2), ws: +((S.wind && S.wind.spd) || 0).toFixed(1) }; st.hd = E.herdOut(); }
    try { this.room.presence(st); } catch (e) {}
  }
  lookChanged() { this.lookCache = null; }
  update(dt) {
    if (!this.room) return;
    this.sendT -= dt; if (this.sendT <= 0) { this.sendT = 0.1; this.push(); }
    const E = this.E, h = this.claimed ? null : this.host();
    if (h && h.world) E.followWorld(h.world, dt);
    E.herdIn(h && h.herd && h.s && Math.hypot(h.s.x - E.pos().x, h.s.z - E.pos().z) < 260 ? h.herd : null);
    for (const q of this.peers.values()) if (q.s) E.drawPeer(q, dt);
    if (this.ride) { const q = this.peers.get(this.ride.id); if (!q || !q.s || !q.s.inTruck) { this.ride = null; E.endRide(); } else E.rideWith(q); }
  }
  startRide(q) { this.ride = { id: q.id }; this.E.toast(`Riding with ${q.name}. ${this.E.key('interact')} to hop out.`); }
  stopRide() { if (this.ride) { this.ride = null; this.E.endRide(); } }
  // ---- the Friends tab
  render(body, ctx) {
    const E = this.E, list = [...this.peers.values()].filter(q => q.s);
    const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
    body.textContent = '';
    const intro = el('p', 'note', 'Play with friends: one of you makes a party, the others enter the code. You share the world: time and weather, the host’s herds of elk, deer and sheep, and everything you shoot, catch and ping. Each of you keeps your own pack, cash and rig.');
    body.append(intro);
    if (!this.room && !window.__roomMock && !(window.claude && window.claude.use)) { body.append(el('p', 'note', 'Online parties run through the game’s claude.ai page. Open Backcountry there to play with friends.')); return; }
    if (!this.room) {
      const row = el('div', 'row');
      const mk = el('button', 'btn hot', 'Start a party'); mk.onclick = async () => { await this.join(this.newCode()); ctx.rerender(); };
      const inp = el('input'); inp.id = 'coopCode'; inp.placeholder = 'Party code'; inp.maxLength = 8; inp.autocapitalize = 'characters';
      const jn = el('button', 'btn', 'Join'); jn.onclick = async () => { await this.join(inp.value); ctx.rerender(); };
      row.append(mk, inp, jn); body.append(row);
      if (this.status === 'connecting') body.append(el('p', 'note', 'Connecting…'));
      return;
    }
    const head = el('div', 'rhead'), a = el('div'); a.append(el('b', '', `Party ${this.code}`), el('small', '', `${list.length + 1} ranger${list.length ? 's' : ''} · ${this.claimed ? 'you are the host' : 'hosted by ' + ((this.host() || {}).name || '…')}`)); head.append(a);
    const lv = el('button', 'btn', 'Leave'); lv.onclick = async () => { await this.leave(); ctx.rerender(); }; head.append(lv); body.append(head);
    body.append(el('h3', '', 'Rangers'));
    const me = el('div', 'optic on'); const md = el('div'); md.append(el('b', '', `${(E.S().look.name || 'You')} (you)`), el('small', '', E.regionName(E.region()))); me.append(md); body.append(me);
    for (const q of list) {
      const card = el('div', 'optic'), d = el('div');
      const dist = Math.round(Math.hypot(q.s.x - E.pos().x, q.s.z - E.pos().z));
      d.append(el('b', '', q.name), el('small', '', `${E.regionName(q.s.region) || 'Somewhere'} · ${q.s.region === E.region() ? dist + ' m away' : 'another region'}${q.s.inTruck ? ' · driving' : ''}${q.s.hp < 40 ? ' · hurt' : ''}`));
      const b = el('div', 'gbtns');
      if (q.s.region !== E.region()) { const go = el('button', 'btn', 'Travel to them'); go.onclick = () => { ctx.close(); E.travelTo(q.s.region, q.s.x, q.s.z); }; b.append(go); }
      else { const pg = el('button', 'btn', 'Mark on map'); pg.onclick = () => { E.peerPing(q, q.s.x, q.s.z, q.name); ctx.close(); }; b.append(pg); }
      card.append(d, b); body.append(card);
    }
    body.append(el('h3', '', 'Quick chat'));
    const qc = el('div', 'row quick'); QUICK.forEach((t, i) => { const bb = el('button', 'btn', t); bb.onclick = () => { this.send('say', { m: i }); E.peerSay({ name: 'You' }, t); }; qc.append(bb); }); body.append(qc);
    body.append(el('p', 'note', `Ping a spot for everyone: ${E.key('ping')}. Ride along: walk up to a friend’s rig and press ${E.key('interact')}.`));
  }
}
