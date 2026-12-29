// Erst das Netz, sonst die gespeicherte Kopie: Neue Versionen kommen sofort an,
// und ohne Internet läuft die App trotzdem.
const CACHE = 'dart-scorer';
const DATEIEN = ['./', 'style.css', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png',
  'js/app.js', 'js/spiel.js', 'js/checkout.js', 'js/scheibe.js', 'js/ansage.js', 'js/speicher.js',
  'js/geometrie.js', 'js/kamera.js', 'js/strom.js', 'js/auto.js', 'js/waechter.js', 'js/erkennung.js',
  'js/fotos.js', 'js/zip.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const antwort = await fetch(e.request.url, { cache: 'no-cache' });
      if (antwort.ok) c.put(e.request.url, antwort.clone());
      return antwort;
    } catch {
      return await c.match(e.request.url, { ignoreSearch: true }) ?? Response.error();
    }
  })());
});
