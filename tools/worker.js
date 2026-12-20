// Installed as a whole. Leave existing clients on their complete version until closed.
const root = self.registration.scope;
const prefix = 'jabbity-' + root + '-';
const cacheKey = prefix + VERSION;
const files = new Set(ASSETS.map(file => new URL(file, root).href));
self.addEventListener('install', event => event.waitUntil(
  caches.open(cacheKey).then(cache => cache.addAll([...files].map(url => new Request(url, {cache:'reload'}))))
));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(prefix) && k !== cacheKey) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(root)) return;
  url.search = '';
  if (url.href === root) url.pathname += 'index.html';
  if (!files.has(url.href)) return;
  event.respondWith(caches.open(cacheKey).then(cache => cache.match(url.href)).then(hit => hit || fetch(event.request)));
});
