// Docktave Web: works offline once opened. Bump VERSION with every release so phones pick up the new files.
const VERSION = 'docktave-web-0.7';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'app.js', 'themes.js', 'music.js', 'engine3d.js', 'world3d.js', 'fluid.js', 'piano.js', 'icons.js', 'analyzer-worklet.js',
  'icon-192.png', 'icon-512.png', 'maskable-512.png', 'apple-touch-icon.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first (so a new version shows up right away when online), the cache when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== self.location.origin) return;   // radio streams and the station directory go straight to the network
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
