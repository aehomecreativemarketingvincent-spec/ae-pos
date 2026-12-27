// AE Home POS service worker.
// Online: always asks the server for the newest file (bypassing the browser's own HTTP cache), then keeps a copy.
// Offline: serves that last copy, so the app still opens.
const CACHE = 'ae-pos-v4';   // bump this number whenever you want every device to drop its old copies
const ASSETS = ['/', '/index.html', '/style.css', '/app.js', '/manifest.json', '/icon-192.png', '/icon-512.png', '/favicon.ico'];

self.addEventListener('install', e => {
  // cache each file on its own, so one missing file does not stop the rest
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(a => c.add(new Request(a, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                          // never touch POST etc.
  if (req.url.includes('script.google.com')) return;        // don't cache GAS (live data)
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const sameOrigin = url.origin === self.location.origin;
  e.respondWith(
    // same-origin files (index, app.js, css) are re-checked with the server every time
    fetch(sameOrigin ? new Request(req, { cache: 'no-cache' }) : req).then(res => {
      if (sameOrigin && res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return res;
    }).catch(() =>
      caches.match(req).then(hit => hit || (req.mode === 'navigate' ? caches.match('/index.html') : undefined))
    )
  );
});

// lets the page ask a waiting worker to take over right away
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
