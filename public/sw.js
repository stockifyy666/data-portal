// Stockifyy service worker: makes the portal installable and shows a calm page when offline.
//
// It deliberately caches NO market data: every page and every /api call goes straight to the
// network, exactly as in the browser. So prices are never stale, no extra Capital Stake calls
// are made, and no licensed data is stored on users' devices. Only the offline page and the
// app icons are cached.
const CACHE = 'stockifyy-shell-v1'
const SHELL = ['/offline.html', '/icons/icon-192.png', '/icons/icon-512.png']

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// Only page loads are handled: try the network, fall back to the offline page if it fails.
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')))
})
