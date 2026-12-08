const V = 'tournav-2.1.7';
const SHELL = ['./', 'index.html', 'app.js', 'i18n.js', 'sync.js', 'style.css', 'lib/maplibre-gl.js', 'lib/maplibre-gl.css', 'icon-192.png', 'apple-touch-icon.png', 'tours/tour2-rendsburg.smarttour'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => {
    if (res.ok && /\/lib\//.test(u.pathname)) { const cp = res.clone(); caches.open(V).then(c => c.put(e.request, cp)); }
    return res;
  })));
});
