/* STMZ Kinetic service worker — v7
   Network-first for app code and styles so a deploy is visible immediately.
   Cache is an offline safety net, never the first source for mutable assets. */
const CACHE = 'stmz-v26';

self.addEventListener('install', e => { /* activate after the user chooses Update now */ });
self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return;                          // never cache API
  if (url.origin !== self.location.origin) return;                       // never cache cross-origin

  // Network-first for every mutable first-party asset (latest code wins).
  // The previous cache-first CSS path was the source of stale-looking deploys.
  if (req.destination === 'document' || ['.js','.html','.css','.svg'].some(ext => url.pathname.endsWith(ext)) || url.pathname === '/' || url.pathname.endsWith('manifest.json')) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        const cache = await caches.open(CACHE);
        cache.put(req, fresh.clone()).catch(()=>{});
        return fresh;
      } catch {
        const hit = await caches.match(req);
        return hit || new Response('Offline', { status: 503 });
      }
    })());
    return;
  }
  // Images and other immutable media may use the cache first.
  e.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        // Only cache successful, basic-type responses
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(()=>{});
        }
        return res;
      }).catch(() => new Response('', { status: 204 })); // silent fail on offline
    })
  );
});
