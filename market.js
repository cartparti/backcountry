// market.js: Trailhead, the phone's outdoor store. Region-tuned clothing and packs in four tiers that open up as your
// career earnings grow. Free delivery to your closet in a few game hours, or pay for the same-hour courier.
// Ordering needs a bar of signal; browsing doesn't. Bought gear is worn from here or picked in the creator.
import { MARKET, TIERS, REG, REG_OF, BY_ID, traits, outfit, advice } from './gear.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const money = v => '$' + Math.round(v).toLocaleString('en-US');
const SLOT_NAME = { top: 'Top', legs: 'Bottoms', boots: 'Footwear', hat: 'Headwear', gloves: 'Gloves', neck: 'Neck', pack: 'Pack' };
const SLOT_ICON = {
  top: '<path d="M8 3.5 4 6l-1.5 4.5 3 1.2V20.5h13V11.7l3-1.2L20 6l-4-2.5a4 4 0 0 1-8 0z"/>',
  legs: '<path d="M6.5 3.5h11l1 17h-4.5L12 9l-2 11.5H5.5z"/>',
  boots: '<path d="M7 3.5h5v8l6.5 3a2 2 0 0 1 1.5 2v3.5H4.5v-5L7 13z"/>',
  hat: '<path d="M2.5 16.5c3 1.6 16 1.6 19 0"/><path d="M6 16V11a6 6 0 0 1 12 0v5"/>',
  gloves: '<path d="M7 21v-6.5L4.5 11a1.5 1.5 0 0 1 2.3-1.9L8.5 11V5a1.4 1.4 0 0 1 2.8 0V4a1.4 1.4 0 0 1 2.8 0v1a1.4 1.4 0 0 1 2.8 0v1.5a1.4 1.4 0 0 1 2.8 0V15l-2 6z"/>',
  neck: '<path d="M4 8c5 3 11 3 16 0v4c-5 3-11 3-16 0z"/><path d="M14 13l1.5 7M10 13 8.5 20"/>',
  pack: '<rect x="5.5" y="6.5" width="13" height="14" rx="3"/><path d="M9 6.5V5a3 3 0 0 1 6 0v1.5M8.5 13h7"/>',
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SLOT_ICON[k]}</svg>`;
const hoursNow = S => S.day * 24 + S.time;
export const DELIVERY_H = 6, EXPRESS_K = 0.2;

export function tierOf(S) { let t = TIERS[0]; for (const x of TIERS) if ((S.earned || 0) >= x.need) t = x; return t; }
const nextTier = S => TIERS.find(x => (S.earned || 0) < x.need) || null;

// ---- the app's pages
export function shopHTML(ph) {
  const E = ph.E, S = E.S(), st = ph.shop || (ph.shop = { reg: 'here', slot: 'all', view: 'browse' });
  const here = REG_OF[E.region()] || 'any', reg = st.reg === 'here' ? here : st.reg;
  const T = tierOf(S), N = nextTier(S);
  const head = ph.head('Trailhead', `<span class="mk-cash">${money(S.cash)}</span>`);
  const seg = `<div class="ph-seg mk-views"><button data-mv="browse" class="${st.view === 'browse' ? 'on' : ''}">Shop</button><button data-mv="closet" class="${st.view === 'closet' ? 'on' : ''}">Your gear${Object.keys(S.closet || {}).length ? ` · ${Object.keys(S.closet).length}` : ''}</button><button data-mv="orders" class="${st.view === 'orders' ? 'on' : ''}">Orders${(S.orders || []).length ? ` · ${S.orders.length}` : ''}</button></div>`;
  if (st.view === 'closet') return head + seg + closetHTML(E, S);
  if (st.view === 'orders') return head + seg + ordersHTML(S);
  // membership: what your career earnings have unlocked so far
  const prog = N ? Math.max(0, Math.min(1, ((S.earned || 0) - T.need) / (N.need - T.need))) : 1;
  const member = `<div class="mk-tier"><div><b>${esc(T.name)} member</b><small>${N ? `${money(N.need - (S.earned || 0))} more career earnings unlocks <em>${esc(N.name)}</em> gear` : 'Every tier unlocked. Nice work.'}</small></div><i><span style="width:${(prog * 100).toFixed(1)}%"></span></i></div>`;
  const regs = [['here', `Here: ${REG[here]}`], ...Object.entries(REG).filter(([k]) => k !== here)];
  const chips = `<div class="ph-chips mk-regs">${regs.map(([k, n]) => `<button data-mr="${k}" class="${st.reg === k ? 'on' : ''}">${esc(n)}</button>`).join('')}</div>`;
  const o = outfit(S.look, S.gear), tips = reg === 'any' ? [] : advice(o, reg);
  const tip = tips.length ? `<p class="ph-note mk-advice">For ${esc(REG[reg].toLowerCase())} your outfit could use ${esc(tips.join(' and '))}.</p>` : reg !== 'any' ? `<p class="ph-note mk-advice">Your outfit already suits ${esc(REG[reg].toLowerCase())}.</p>` : '';
  const items = MARKET.filter(m => m.reg === reg).sort((a, b) => a.tier - b.tier || a.price - b.price);
  return head + seg + member + chips + tip + `<div class="mk-list">${items.map(m => card(E, S, m)).join('')}</div>` +
    `<p class="ph-note">Free delivery to your closet in ${DELIVERY_H} game hours, or the same-hour courier for ${Math.round(EXPRESS_K * 100)}% more. Orders need a bar of signal.</p>`;
}
function swatch(m) { return `<span class="mk-sw" style="background:linear-gradient(150deg,${m.c},${m.c2})">${icon(m.slot)}</span>`; }
function pills(s) { const t = traits(s); return `<div class="mk-tr">${t.up.map(x => `<i class="up">${esc(x)}</i>`).join('')}${t.dn.map(x => `<i class="dn">${esc(x)}</i>`).join('')}</div>`; }
function card(E, S, m) {
  const T = tierOf(S), locked = m.tier > T.n, own = S.closet && S.closet[m.id], wearing = own && S.gear[m.slot] === m.id && S.look[m.slot] === m.look;
  const pending = (S.orders || []).some(o => o.id === m.id), tn = TIERS[m.tier - 1];
  let act;
  if (locked) act = `<span class="mk-lock">${esc(tn.name)} · ${money(tn.need)} earned</span>`;
  else if (wearing) act = `<span class="mk-on">Wearing</span>`;
  else if (own) act = `<button class="mk-btn" data-wear="${m.id}">Wear</button>`;
  else if (pending) act = `<span class="mk-on">On its way</span>`;
  else act = `<button class="mk-btn buy" data-buy="${m.id}">${money(m.price)}</button>`;
  return `<div class="mk-card${locked ? ' locked' : ''}">${swatch(m)}<div class="mk-main"><div class="mk-top"><b>${esc(m.name)}</b><em class="t${m.tier}">${esc(tn.name)}</em></div>
    <small>${esc(SLOT_NAME[m.slot])} · ${esc(m.blurb)}</small>${pills(m.s)}</div><div class="mk-act">${act}</div></div>`;
}
function closetHTML(E, S) {
  const own = MARKET.filter(m => S.closet && S.closet[m.id]);
  if (!own.length) return `<p class="ph-note">Nothing yet. Gear you buy shows up here, and in the creator under its slot.</p>`;
  return `<div class="mk-list">${own.map(m => { const on = S.gear[m.slot] === m.id && S.look[m.slot] === m.look;
    return `<div class="mk-card">${swatch(m)}<div class="mk-main"><div class="mk-top"><b>${esc(m.name)}</b><em class="t${m.tier}">${esc(REG[m.reg])}</em></div><small>${esc(SLOT_NAME[m.slot])}</small>${pills(m.s)}</div><div class="mk-act">${on ? `<button class="mk-btn" data-off="${m.slot}">Take off</button>` : `<button class="mk-btn" data-wear="${m.id}">Wear</button>`}</div></div>`; }).join('')}</div>`;
}
function ordersHTML(S) {
  const os = S.orders || [];
  if (!os.length) return `<p class="ph-note">No orders on the way.</p>`;
  const now = hoursNow(S);
  return `<div class="mk-list">${os.map(o => { const m = BY_ID[o.id], h = Math.max(0, o.at - now);
    return `<div class="mk-card">${swatch(m)}<div class="mk-main"><div class="mk-top"><b>${esc(m.name)}</b></div><small>Arrives in ${h < 1 ? 'under an hour' : `about ${Math.ceil(h)} hour${Math.ceil(h) > 1 ? 's' : ''}`}</small></div></div>`; }).join('')}</div>`;
}

// ---- actions
export function shopAfter(ph, b) {
  const E = ph.E, S = E.S(), st = ph.shop;
  b.querySelectorAll('[data-mv]').forEach(x => x.onclick = () => { st.view = x.dataset.mv; E.click(); ph.render(); });
  b.querySelectorAll('[data-mr]').forEach(x => x.onclick = () => { st.reg = x.dataset.mr; E.click(); ph.render(); });
  b.querySelectorAll('[data-wear]').forEach(x => x.onclick = () => { wear(E, BY_ID[x.dataset.wear]); ph.render(); });
  b.querySelectorAll('[data-off]').forEach(x => x.onclick = () => { delete S.gear[x.dataset.off]; E.toast('Back to your old gear in that slot.'); E.wearLook(); ph.render(); });
  b.querySelectorAll('[data-buy]').forEach(x => x.onclick = () => checkout(ph, BY_ID[x.dataset.buy]));
}
function wear(E, m) {
  const S = E.S(); S.gear[m.slot] = m.id; S.look[m.slot] = m.look;
  const ck = { top: ['topC', 'topC2'], legs: ['legC', 'legC2'], boots: ['bootC', 'bootC2'], hat: ['hatC', 'hatC2'], gloves: ['gloveC'], neck: ['neckC'], pack: ['packC', 'packC2'] }[m.slot];
  if (ck[0]) S.look[ck[0]] = m.c; if (ck[1]) S.look[ck[1]] = m.c2;
  E.wearLook(); E.toast(`Wearing the ${m.name}.`);
}
function checkout(ph, m) {
  const E = ph.E, S = E.S();
  if (E.signal() < 1) { E.toast('No signal out here. Get to higher ground or an outpost to place the order.'); return; }
  const ex = Math.round(m.price * (1 + EXPRESS_K));
  const t = traits(m.s);
  E.dlg({
    title: m.name, sub: `Trailhead · ${TIERS[m.tier - 1].name} · ${REG[m.reg]}`,
    html: `<p>${esc(m.blurb)}</p><div class="mk-tr">${t.up.map(x => `<i class="up">${esc(x)}</i>`).join('')}${t.dn.map(x => `<i class="dn">${esc(x)}</i>`).join('')}</div><p class="mk-bal">You have ${money(S.cash)}.</p>`,
    actions: [
      { label: `Free delivery · ${money(m.price)}`, note: `In your closet in about ${DELIVERY_H} hours`, hot: true, off: S.cash < m.price, fn: () => order(ph, m, m.price, DELIVERY_H) },
      { label: `Courier · ${money(ex)}`, note: 'Wear it right now', off: S.cash < ex, fn: () => order(ph, m, ex, 0) },
    ],
  });
}
function order(ph, m, price, h) {
  const E = ph.E, S = E.S();
  if (S.cash < price) { E.toast(`Not enough cash: you need ${money(price - S.cash)} more.`); return; }
  S.cash -= price; E.cashSfx();
  if (!h) { (S.closet || (S.closet = {}))[m.id] = 1; E.toast(`The courier found you. ${m.name} is in your gear.`); wear(E, m); }
  else { (S.orders || (S.orders = [])).push({ id: m.id, at: hoursNow(S) + h }); E.toast(`Ordered: ${m.name}. It'll be in your closet in about ${h} hours.`); }
  E.save(); if (ph.on && ph.app === 'shop') ph.render();
}
// deliveries arrive while you play
export function shopTick(ph) {
  const S = ph.E.S(), os = S.orders; if (!os || !os.length) return;
  const now = hoursNow(S);
  for (const o of os.slice()) if (o.at <= now) {
    os.splice(os.indexOf(o), 1); const m = BY_ID[o.id]; if (!m) continue;
    (S.closet || (S.closet = {}))[m.id] = 1;
    ph.msg('Trailhead', `Your ${m.name} was delivered. Wear it from Trailhead's Your gear tab, or pick it in the creator.`);
    ph.E.notify && ph.E.notify('Trailhead');
    if (ph.on && ph.app === 'shop') ph.render();
  }
}
// a new tier opening up gets a message
export function tierCheck(ph) {
  const S = ph.E.S(), T = tierOf(S);
  if ((S.mkTier || 1) < T.n) { S.mkTier = T.n; ph.msg('Trailhead', `You've unlocked ${T.name} gear! Better kit for every region is waiting in the Trailhead app.`); ph.E.notify && ph.E.notify('Trailhead'); }
}
