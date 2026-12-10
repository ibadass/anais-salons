const CACHE = /* CACHE_NAME */;
const ASSETS = /* ASSETS */;
const assetUrls = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
const home = new URL('./index.html', self.registration.scope).href;
const root = new URL('./', self.registration.scope).pathname;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('anais-salons-') && key !== CACHE).map(key => caches.delete(key))
  )));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  url.search = '';
  url.hash = '';
  const key = url.pathname === root ? home : url.href;
  if (!assetUrls.has(key)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    const response = await cache.match(key);
    return response || fetch(event.request);
  }));
});
