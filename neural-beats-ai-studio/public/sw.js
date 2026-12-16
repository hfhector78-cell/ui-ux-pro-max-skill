// Service Worker: App-Shell offline verfügbar machen (PWA/„Desktop-Installation“ über Chromium). Keine Daten-/Audio-Logik.
// Strategie: beim Installieren Startseite + deren Assets cachen; danach "Cache, dann Netz" für GET-Requests derselben Herkunft
// (außer /api – KI-Anfragen gehen nie über den Cache). Neue Version = neuer Cache-Name.
const CACHE = 'neural-beats-v1';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const base = self.registration.scope;
    const html = await (await fetch(base, { cache: 'reload' })).text();
    const urls = new Set([base, new URL('manifest.webmanifest', base).href, new URL('icon.svg', base).href]);
    for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) { const u = new URL(m[1], base); if (u.origin === location.origin) urls.add(u.href); }
    await cache.addAll([...urls]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreVary: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
      return res;
    } catch {
      if (req.mode === 'navigate') { const shell = await cache.match(self.registration.scope, { ignoreVary: true }); if (shell) return shell; }
      return new Response('Offline', { status: 503, statusText: 'Offline' });
    }
  })());
});
