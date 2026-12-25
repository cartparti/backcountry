// huntfx.js: making a hunt readable.
//  - awareness: a pill that says who has noticed you and how close they are to bolting, "!" over animals that are staring
//  - spooked: what gave you away (scent, noise, movement, the truck)
//  - shot feedback: a hit marker where the bullet landed, and a shot-placement diagram for the result card
//  - replay: a short slow-motion bullet cam on a good shot (tap or any key skips)
import * as THREE from 'three';

const NAME = { deer: 'A mule deer', elk: 'An elk', bighorn: 'A bighorn' };
const HERD = { deer: 'The deer', elk: 'The elk', bighorn: 'The bighorn' };
const SHORT = { 'caught your scent': 'smelled you', 'heard you running': 'heard you', 'saw you move': 'saw you', 'heard the engine': 'heard the truck' };
const KIND = { deer: 'Deer', elk: 'Elk', bighorn: 'Bighorn' };
const easeOut = t => 1 - Math.pow(1 - t, 2.2);

function markTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,14,6,.72)'; g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fill();
  g.lineWidth = 4; g.strokeStyle = '#ffc24a'; g.stroke();
  g.fillStyle = '#ffc24a'; g.fillRect(28.5, 14, 7, 24); g.beginPath(); g.arc(32, 47, 4.2, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class HuntFX {
  constructor({ scene, camera, $ }) {
    this.scene = scene; this.camera = camera; this.$ = $;
    this.spook = null; this.marks = new Map(); this.slow = 1; // slow: test hook to stretch the replay this.tex = null; this.replay = null; this.skip = false;
    this.v = new THREE.Vector3();
    const skip = () => { if (this.replay) this.skip = true; };
    addEventListener('keydown', e => { if (!e.repeat) skip(); }, true); addEventListener('pointerdown', skip, true);
  }

  // ---- awareness pill and "!" markers. list: big-game animals; P: player position; hOf(a): marker height
  update(dt, list, P, hOf) {
    let top = null, topA = 0;
    for (const a of list) {
      const watching = a.state === 'alert' && a.aware > 0;
      let m = this.marks.get(a);
      if (watching && !m) {
        if (!this.tex) this.tex = markTex();
        m = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, depthTest: false, transparent: true, sizeAttenuation: false }));
        m.renderOrder = 10; m.scale.setScalar(0.045); this.scene.add(m); this.marks.set(a, m);
      }
      if (m) {
        if (!watching || a.state === 'dead' || !a.mesh.parent) { this.scene.remove(m); m.material.dispose(); this.marks.delete(a); }
        else { m.visible = true; m.position.set(a.mesh.position.x, a.mesh.position.y + hOf(a), a.mesh.position.z); m.material.opacity = Math.min(1, 0.35 + a.aware); m.scale.setScalar(0.036 + a.aware * 0.016); }
      }
      if (a.state === 'dead' || a.state === 'flee' || a.state === 'bed' || !(a.aware > 0.08)) continue;
      if (Math.hypot(a.x - P.x, a.z - P.z) > 220) continue;
      if (a.aware > topA) { topA = a.aware; top = a; }
    }
    const el = this.$('aware'); if (!el) return;
    const now = performance.now(), sp = this.spook && now - this.spook.at < 3800 ? this.spook : null;
    let txt = '', sh = '', cls = '';
    if (sp) { txt = `${HERD[sp.kind] || 'They'} bolted: they ${sp.why}`; sh = `Bolted: ${SHORT[sp.why] || sp.why}`; cls = 'spook'; topA = 1; }
    else if (top && topA > 0.4) { txt = `${NAME[top.kind] || 'An animal'} is staring at you. Freeze!`; sh = `${KIND[top.kind] || 'It'} staring · freeze`; cls = 'alert'; }
    else if (top) { txt = `${NAME[top.kind] || 'An animal'} senses something`; sh = `${KIND[top.kind] || 'Something'} senses you`; cls = 'sense'; }
    if (!txt) { if (!el.hidden) el.hidden = true; return; }
    if (el.hidden) el.hidden = false;
    if (el.dataset.c !== cls) { el.dataset.c = cls; el.className = cls; }
    const sEl = el.querySelector('.full'), shEl = el.querySelector('.sh'); if (sEl.textContent !== txt) { sEl.textContent = txt; shEl.textContent = sh; }
    el.querySelector('em').style.width = Math.round(topA * 100) + '%';
  }
  clearMarks() { for (const m of this.marks.values()) { this.scene.remove(m); m.material.dispose(); } this.marks.clear(); }

  // ---- a hit marker where the bullet landed. kind: 'kill' | 'wound' | 'small'
  hitMarker(p, kind) {
    const el = this.$('hitmk'); if (!el) return;
    this.v.copy(p).project(this.camera);
    if (this.v.z > 1 || Math.abs(this.v.x) > 1.05 || Math.abs(this.v.y) > 1.05) return;
    el.style.left = ((this.v.x + 1) / 2 * 100) + '%'; el.style.top = ((1 - this.v.y) / 2 * 100) + '%';
    el.className = ''; void el.offsetWidth; el.className = 'on ' + kind; el.hidden = false;
    clearTimeout(this._hm); this._hm = setTimeout(() => { el.hidden = true; el.className = ''; }, 900);
  }

  // ---- shot placement: side view of the animal with the vitals, and a dot where it hit (f forward, u up: body units)
  shotSVG(f, u, part) {
    const x = Math.max(8, Math.min(192, 100 + f * 60)), y = Math.max(6, Math.min(114, 110 - u * 45));
    const good = part === 'heart' || part === 'lungs' || part === 'neck';
    return `<svg class="shotsvg" viewBox="0 0 200 120" aria-hidden="true">
      <g fill="rgba(255,240,215,.2)" stroke="rgba(255,240,215,.8)" stroke-width="1.6" stroke-linejoin="round">
        <path d="M58 50 Q60 41 76 41 L120 42 Q132 42 136 48 L150 24 Q153 17 160 18 L171 23 Q174 27 169 31 L160 33 L146 62 Q142 74 132 77 L128 110 L121 110 L118 80 L80 80 L74 110 L67 110 L66 80 Q56 76 55 64 Q50 60 52 54 Z"/>
      </g>
      <ellipse cx="124" cy="58" rx="12" ry="10" fill="rgba(95,220,170,.22)" stroke="#5fdcaa" stroke-width="1.2"/>
      <circle cx="121" cy="73" r="5" fill="rgba(95,220,170,.3)" stroke="#5fdcaa" stroke-width="1.2"/>
      <ellipse cx="103" cy="63" rx="8" ry="9" fill="rgba(255,190,90,.14)" stroke="rgba(255,190,90,.6)" stroke-width="1" stroke-dasharray="3 2"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" fill="none" stroke="${good ? '#fff' : '#ffb19c'}" stroke-width="1.6"/>
      <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${good ? '#ff3b30' : '#ff8a6a'}"/>
    </svg>`;
  }

  // ---- slow-motion bullet cam. o: { from, to, mesh, pre: {p, r}, post: {p, r} }
  startReplay(o) {
    const dist = o.from.distanceTo(o.to);
    const dir = o.to.clone().sub(o.from).normalize();
    const side = new THREE.Vector3(dir.z, 0, -dir.x).normalize();
    if (!this.bullet) {
      const g = new THREE.CylinderGeometry(0.002, 0.011, 0.05, 12).rotateX(Math.PI / 2); // a pointed spitzer, a little oversized to read
      this.bullet = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd08a4a, metalness: 0.85, roughness: 0.25, emissive: 0x3a1a08 }));
      const tg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, -1], 3));
      this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.35 }));
      this.bullet.add(this.trail);
    }
    this.bullet.position.copy(o.from); this.bullet.lookAt(o.to); this.scene.add(this.bullet);
    o.mesh.position.copy(o.pre.p); o.mesh.rotation.copy(o.pre.r);
    for (const m of this.marks.values()) m.visible = false;
    this.replay = Object.assign(o, { t0: performance.now(), fly: Math.min(1.9, Math.max(1.0, dist / 220)), hold: 1.3, dir, side, dist, hit: false });
    this.skip = false; this.fov = this.camera.fov; this.camera.fov = 48; this.camera.updateProjectionMatrix();
    document.body.classList.add('replay'); this.$('replay').hidden = false;
  }
  // returns true while the replay owns the camera
  replayTick(now, pads) {
    const R = this.replay; if (!R) return false;
    if (pads) for (const p of pads) if (p && p.buttons.some(b => b.pressed)) { if (R.padFree) this.skip = true; } else if (p) R.padFree = true;
    if (R.padFree === undefined) R.padFree = !(pads && [...pads].some(p => p && p.buttons.some(b => b.pressed)));
    const t = (now - R.t0) / 1000 * this.slow, cam = this.camera;
    if (t < R.fly && !this.skip) {
      const s = easeOut(t / R.fly), bp = R.from.clone().lerp(R.to, s);
      this.bullet.position.copy(bp);
      this.trail.scale.z = Math.min(6, 0.5 + s * R.dist * 0.04);
      cam.position.copy(bp).addScaledVector(R.dir, -0.55).addScaledVector(R.side, 0.12).add(this.v.set(0, 0.07, 0));
      cam.lookAt(bp.clone().addScaledVector(R.dir, 6));
      return true;
    }
    if (!R.hit) { R.hit = true; R.tHit = t; this.scene.remove(this.bullet); if (R.onImpact) R.onImpact(); }
    const h = t - R.tHit;
    if (h < R.hold && !this.skip) {
      const k = Math.min(1, h / 0.45);
      R.mesh.position.lerpVectors(R.pre.p, R.post.p, k);
      R.mesh.rotation.set(R.pre.r.x + (R.post.r.x - R.pre.r.x) * k, R.pre.r.y + (R.post.r.y - R.pre.r.y) * k, R.pre.r.z + (R.post.r.z - R.pre.r.z) * k);
      const ang = h * 0.35, c = R.to;
      cam.position.set(c.x, c.y, c.z).addScaledVector(R.side, 4.2 * Math.cos(ang)).addScaledVector(R.dir, -4.2 * Math.sin(ang) - 1.5).add(this.v.set(0, 1.1, 0));
      cam.lookAt(c);
      return true;
    }
    this.endReplay(); return false;
  }
  endReplay() {
    const R = this.replay; if (!R) return;
    if (!R.hit && R.onImpact) R.onImpact();
    R.mesh.position.copy(R.post.p); R.mesh.rotation.copy(R.post.r);
    if (this.bullet) this.scene.remove(this.bullet);
    this.replay = null; this.skip = false; this.camera.fov = this.fov; this.camera.updateProjectionMatrix();
    document.body.classList.remove('replay'); this.$('replay').hidden = true;
    if (R.onEnd) R.onEnd();
  }
}
