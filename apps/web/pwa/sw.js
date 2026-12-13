/**
 * Keeps the app itself so it opens without internet. Only same origin files of the build are kept.
 * Requests to Supabase (with tokens) are never touched: the data copy is made by the app, per
 * account. The build fills in the three constants below.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const ENGINE_FILES = __ENGINE_FILES__;

const APP = `tampak-app-${VERSION}`;
/** The data engine is large and its paths carry a version, so it survives app updates. */
const ENGINE = 'tampak-engine';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'no-cache' })))),
  );
});

// No skipWaiting: open tabs keep the files they started with until they are closed.
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith('tampak-app-') && name !== APP) await caches.delete(name);
      const engine = await caches.open(ENGINE);
      for (const request of await engine.keys())
        if (!ENGINE_FILES.includes(new URL(request.url).pathname)) await engine.delete(request);
      await self.clients.claim();
    })(),
  );
});

/** A missing file is answered with the app page and status 200, which must not be kept. */
const usable = (response) =>
  response.ok && !response.headers.get('content-type')?.includes('text/html');

async function engineFile(request) {
  const cache = await caches.open(ENGINE);
  // `reload` is the retry after a failed start, so it goes to the server again.
  if (request.cache !== 'reload') {
    const kept = await cache.match(request.url, { ignoreVary: true });
    if (kept) return kept;
  }
  const response = await fetch(request);
  if (usable(response)) cache.put(request.url, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('message', (event) => {
  if (event.data !== 'keep-engine') return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(ENGINE);
      for (const url of ENGINE_FILES) {
        if (await cache.match(url, { ignoreVary: true })) continue;
        const response = await fetch(url);
        if (usable(response)) await cache.put(url, response);
      }
    })().catch(() => {}),
  );
});

async function appFile(request, key) {
  const cache = await caches.open(APP);
  return (await cache.match(key, { ignoreVary: true })) ?? fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    // The newest page while online, the kept one without internet.
    event.respondWith(fetch(request).catch(() => appFile(request, '/')));
  } else if (ENGINE_FILES.includes(url.pathname)) {
    event.respondWith(engineFile(request));
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(appFile(request, url.pathname));
  }
});
