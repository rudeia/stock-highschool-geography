// Only the public, versioned app shell is stored. No navigation URL,
// classroom code, authorization header or API response is a cache key.
const version = '__VERSION__';
const cacheName = 'market-classroom-static-v1';
const documentPath = '/index.html';
const lifetime = 60 * 60 * 1000;

async function prime() {
  const response = await fetch(documentPath, {
    credentials: 'omit', redirect: 'error', cache: 'no-cache',
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return;
  const html = await response.clone().text();
  if (!html.includes(`<meta name="classroom-version" content="${version}">`)) return;
  const cache = await caches.open(cacheName);
  await cache.put(documentPath, response);
}

self.addEventListener('install', event => {
  event.waitUntil(prime());
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function cachedShell() {
  try {
    const cache = await caches.open(cacheName);
    const shell = await cache.match(documentPath);
    const age = Date.now() - Date.parse(shell?.headers.get('date'));
    if (shell && age >= 0 && age < lifetime) return shell;
  } catch {
    // A browser that disallows cache storage can load the public page normally.
  }
  return null;
}

// Refill once on a later class, even when the release is unchanged.
self.addEventListener('message', event => {
  if (event.data !== 'start-classroom' || !event.source || new URL(event.source.url).origin !== self.location.origin) return;
  event.waitUntil(cachedShell().then(shell => shell ? undefined : prime()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== '/') return;
  const view = url.searchParams.get('view');
  if (![null, 'host-login', 'guest', 'display', 'market'].includes(view)) return;
  if ([...url.searchParams.keys()].some(k => !['view', 'resume', 'classroom'].includes(k))) return;
  event.respondWith(cachedShell().then(shell => shell || fetch(request)));
});
