// Backcountry offline cache. Bump VERSION on every release: the new worker then fetches everything fresh
// and old caches are dropped.
const VERSION = 'bc-23';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'game.js', 'anim.json', 'assets.json', 'cars.json', 'human.json', 'wear.json',
  'blocky.js', 'buildings.js', 'career.js', 'cloth.js', 'coop.js', 'dlg.js', 'dogs.js', 'fauna.js', 'flora.js', 'gear.js', 'guns.js', 'hair.js', 'hazards.js',
  'horses.js', 'human.js', 'huntfx.js', 'guide.js', 'transfer.js', 'extras.js', 'land.js', 'market.js', 'minigames.js', 'padnav.js', 'phone.js', 'photo.js', 'post.js', 'river.js', 'survival.js', 'town.js',
  'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  // three.js and fonts come from CDNs at fixed versions: cache them the first time they load, so the game also starts offline
  if (u.origin !== location.origin) {
    if (!/cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.host)) return;
    e.respondWith(caches.open(VERSION + '-cdn').then(async c => { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }));
    return;
  }
  // the game's own files: served from this release's cache (fast, offline), fetched and stored if missing
  e.respondWith(caches.open(VERSION).then(async c => { const hit = await c.match(r, { ignoreSearch: true }); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; }));
});
