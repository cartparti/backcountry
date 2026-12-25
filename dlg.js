// dlg.js: one shared modal for shop counters, conversations, notice boards and permits.
// dialog({ title, sub, icon, html, actions: [{ label, fn, hot, off, note, keep }] }) -> closes on Escape or a button
// (a button with keep: true runs and leaves the dialog open, e.g. buying one of several things).
export class Dialog {
  constructor(E) {
    this.E = E; this.on = false;
    const d = this.el = document.createElement('div'); d.id = 'dlg'; d.hidden = true; document.body.appendChild(d);
    d.addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
      const a = this.acts[+b.dataset.a]; if (!a) return;
      E.click && E.click();
      if (!a.keep) this.close();
      a.fn && a.fn();
      if (a.keep && this.on && this.last) this.open(typeof this.last === 'function' ? this.last() : this.last, true);
    });
    d.addEventListener('pointerdown', e => { if (e.target === d) this.close(); });
  }
  // spec may be a function so a "keep" button can redraw with fresh numbers
  open(spec, redraw) {
    if (!redraw) this.last = spec;
    const s = typeof spec === 'function' ? spec() : spec, esc = this.E.esc;
    this.acts = s.actions || [];
    this.el.innerHTML = `<div class="dlg-card glass" role="dialog" aria-label="${esc(s.title)}">
      <header>${s.icon ? `<i class="dlg-ic">${s.icon}</i>` : ''}<div><h2>${esc(s.title)}</h2>${s.sub ? `<p>${esc(s.sub)}</p>` : ''}</div><button class="dlg-x" data-a="-1" aria-label="Close">✕</button></header>
      <div class="dlg-body">${s.html || ''}</div>
      ${this.acts.length ? `<footer>${this.acts.map((a, i) => `<button class="btn${a.hot ? ' hot' : ''}" data-a="${i}" ${a.off ? 'disabled' : ''}>${esc(a.label)}${a.note ? `<small>${esc(a.note)}</small>` : ''}</button>`).join('')}</footer>` : ''}
    </div>`;
    this.el.querySelector('.dlg-x').onclick = () => this.close();
    this.el.hidden = false; this.on = true; document.body.classList.add('dlgon');
  }
  close() { if (!this.on) return; this.el.hidden = true; this.on = false; this.last = null; document.body.classList.remove('dlgon'); this.onClose && this.onClose(); }
}
