// The build injects only public application assets. Never cache user data.
const root = self.registration.scope
const prefix = 'bobby-bulk:' + root + ':'
const current = prefix + '__VERSION__'
const assets = new Set((["__ASSETS__"]).map(path => new URL(path, root).href))

self.addEventListener('install', event => {
  event.waitUntil(caches.open(current).then(cache =>
    cache.addAll([...assets].map(url => new Request(url, { cache: 'reload' })))))
})

// Let open sessions finish before replacing the app and retiring old assets.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== current) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  if (event.request.mode === 'navigate') url.search = ''
  const key = url.href === root ? root + 'index.html' : url.href
  if (!assets.has(key)) return
  event.respondWith(caches.open(current).then(async cache =>
    (await cache.match(key)) ?? fetch(event.request)))
})
