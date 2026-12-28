'use strict';

/**
 * Art'reo — service worker.
 * Les pages privées (Cache-Control: private/no-store) ne sont jamais mises en cache.
 */

const VERSION = 'artreo-v10';
const CACHE = `artreo-static-${VERSION}`;
const OFFLINE_URL = '/hors-ligne';

const PRECACHE = [
  '/css/app.css?v=5',
  '/css/fonts.css',
  '/manifest.webmanifest',
  '/icons/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

const STATIC_PREFIXES = ['/css/', '/js/', '/fonts/', '/icons/', '/art/', '/uploads/'];

const isStatic = (url) => STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));

const isCacheable = (response) => {
  if (!response || !response.ok) return false;
  const control = response.headers.get('Cache-Control') || '';
  return !/private|no-store/i.test(control);
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(PRECACHE.map((url) => cache.add(url)));
      try {
        await cache.add(new Request(OFFLINE_URL, { credentials: 'omit' }));
      } catch {
        /* page hors ligne indisponible */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

const networkFirst = async (request) => {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    const offline = await cache.match(OFFLINE_URL);
    if (offline) return offline;
    return new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Hors ligne</title><body style="font-family:Georgia,serif;background:#F2E9DA;color:#191310;display:grid;place-items:center;min-height:100svh;margin:0"><p>Hors ligne — Art’reo</p></body>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }
};

const staleWhileRevalidate = async (request) => {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (isCacheable(response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  // Le JS de l'application doit toujours être récupéré frais (pas de cache SW)
  // pour que les correctifs soient pris en compte immédiatement.
  if (url.pathname === '/js/app.js') {
    event.respondWith(fetch(request));
    return;
  }

  if (isStatic(url)) {
    event.respondWith(staleWhileRevalidate(request));
  }
});
