/* SOFRA Kurye - Service Worker (cevrimdisi kabuk + bootstrap onbellegi) */
const CACHE = 'sofra-courier-v1';
const SHELL = [
  '/courier/',
  '/courier/index.html',
  '/courier/courier.css',
  '/courier/courier-i18n.js',
  '/courier/courier.js',
  '/courier/manifest.webmanifest',
  '/shared/ui.js',
  '/shared/base.css',
  '/shared/icons/icon.svg',
  '/shared/icons/icon-192.png',
  '/shared/icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API: bootstrap -> network-first + cache fallback (cevrimdisi son veri), digerleri aga
  if (url.pathname.startsWith('/api/')) {
    if (url.pathname === '/api/courier/bootstrap') {
      e.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
            return res;
          })
          .catch(() => caches.match(req))
      );
    }
    return;
  }

  // Kabuk dosyalari: cache-first, arkada tazele
  if (url.pathname.startsWith('/courier/') || url.pathname.startsWith('/shared/')) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
            return res;
          })
          .catch(() => hit || caches.match('/courier/'));
        return hit || net;
      })
    );
  }
});
