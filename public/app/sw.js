/* SOFRA Musteri Uygulamasi - Service Worker (cevrimdisi kabuk + hizli acilis) */
const CACHE = 'sofra-app-v1';
const SHELL = [
  '/app/', '/app/index.html', '/app/app.css', '/app/i18n.js', '/app/app.js', '/app/manifest.webmanifest',
  '/shared/base.css', '/shared/ui.js', '/shared/icons/icon.svg', '/shared/icons/icon-192.png', '/shared/icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // API: once ag, yoksa onbellek (cevrimdisi son gorunen veri)
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/app/otp' || url.pathname === '/api/app/auth') return; // POST, asagida ele alinmaz
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  // Statik: once onbellek, arkada guncelle (stale-while-revalidate)
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
        return res;
      }).catch(() => cached);
      return cached || net;
    })
  );
});
