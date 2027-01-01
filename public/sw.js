// Offline shell of the app (committed, no build step writes it; registered by the shared OfflineBar).
//
// What is kept, and for how long (web.dev "Service worker caching and HTTP caching" and Chrome's
// Workbox guidance, read 2027-01-01):
// - /_next/static/: the name carries a hash of the content, so a copy is right for ever. Cache first.
// - other scripts and styles, the chat window above all: always asked for again, the copy only without
//   a network. Until 2027-01-01 they were kept for ever as well, so whoever had opened a page once
//   never got a newer chat window.
// - pictures, icons and fonts: the copy at once, and a fresh one behind it for the next time.
const VERSION = 'cv-offline-sw-v2';
const DOC_CACHE = `${VERSION}-documents`;
const ASSET_CACHE = `${VERSION}-assets`;
const MAX_ASSETS = 400;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const isHashed = (url) => url.pathname.startsWith('/_next/static/');
const isCode = (url) => /\.(?:js|css)$/.test(url.pathname);
const isMedia = (url) =>
  url.pathname.startsWith('/icons/') ||
  url.pathname.startsWith('/images/') ||
  /\.(?:woff2?|ttf|otf|png|jpg|jpeg|svg|gif|webp|ico)$/.test(url.pathname);

/** Keeps a good answer, and drops the oldest copies above MAX_ASSETS. */
async function keep(cache, request, response) {
  if (!response || response.status !== 200) return;
  await cache.put(request, response);
  const all = await cache.keys();
  await Promise.all(all.slice(0, Math.max(0, all.length - MAX_ASSETS)).map((old) => cache.delete(old)));
}

async function cacheFirst(event, request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  event.waitUntil(keep(cache, request, fresh.clone()));
  return fresh;
}

/** no-cache asks the server whether the browser's own copy is still right, and costs nothing if it is. */
async function networkFirst(event, request) {
  const cache = await caches.open(ASSET_CACHE);
  try {
    const fresh = await fetch(request, { cache: 'no-cache' });
    event.waitUntil(keep(cache, request, fresh.clone()));
    return fresh;
  } catch {
    return (await cache.match(request)) || Response.error();
  }
}

async function copyThenFresh(event, request) {
  const cache = await caches.open(ASSET_CACHE);
  const cached = await cache.match(request);
  const fresh = fetch(request).then((res) => {
    event.waitUntil(keep(cache, request, res.clone()));
    return res;
  });
  if (!cached) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return cached;
}

const OFFLINE =
  '<!doctype html><meta charset="utf-8"><title>Offline</title><body style="font-family:system-ui;padding:2rem">You are offline. Open this page again when your connection is back.</body>';

async function page(request) {
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.status === 200 && fresh.type === 'basic') {
      (await caches.open(DOC_CACHE)).put(request, fresh.clone());
    }
    return fresh;
  } catch {
    const cache = await caches.open(DOC_CACHE);
    const exact = await cache.match(request, { ignoreSearch: true });
    if (exact) return exact;
    const any = (await cache.keys())[0];
    if (any) return cache.match(any);
    return new Response(OFFLINE, { headers: { 'Content-Type': 'text/html' }, status: 200 });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (isHashed(url)) event.respondWith(cacheFirst(event, request));
  else if (isCode(url)) event.respondWith(networkFirst(event, request));
  else if (isMedia(url)) event.respondWith(copyThenFresh(event, request));
});
