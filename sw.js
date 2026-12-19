// Service worker: makes the whole arcade work offline.
// Strategy: serve from cache instantly, refresh the cache quietly in the background.
// New game files are picked up automatically when the player is online; no version bumps needed.
const CACHE = 'pocket-arcade-v1';
const CORE = [
  './',
  './games.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './games/orbit-hop/'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pocket-arcade-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// The home page sends the list of games so new ones are cached for offline without editing this file.
self.addEventListener('message', (e) => {
  const d = e.data;
  if (!d || d.type !== 'cache' || !Array.isArray(d.urls)) return;
  const source = e.source;
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(d.urls.map((u) => c.add(u).catch(() => {}))))
      .then(() => { if (source) source.postMessage({ type: 'cached' }); })
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: true });
    const network = fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      })
      .catch(() => null);

    if (cached) {
      e.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    if (req.mode === 'navigate') {
      const home = await cache.match('./');
      if (home) return home;
    }
    return Response.error();
  })());
});
