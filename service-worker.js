const CACHE_NAME = 'translator-v4';
const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/guide.html',
  '/phrasebook.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

const STATIC_EXTENSIONS = /\.(js|css|png|jpg|jpeg|svg|gif|webp|woff|woff2|ttf|otf|eot|ico|json)$/i;

const isSameOriginRequest = (requestUrl) => new URL(requestUrl).origin === self.location.origin;

const isStaticAssetRequest = (requestUrl) => {
  const url = new URL(requestUrl);
  return url.pathname.startsWith('/icons/') || 
         url.pathname.startsWith('/static/') ||
         STATIC_EXTENSIONS.test(url.pathname);
};

const cacheFirst = async (request) => {
  const cachedResponse = await caches.match(request);
  if (cachedResponse) {
    return cachedResponse;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200) {
      const responseToCache = networkResponse.clone();
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, responseToCache);
    }
    return networkResponse;
  } catch (error) {
    return new Response('Offline — asset unavailable', { status: 503, statusText: 'Service Unavailable' });
  }
};

const networkFirstNavigation = async (request) => {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch (error) {
    const fallbackResponse = await caches.match(request);
    if (fallbackResponse) {
      return fallbackResponse;
    }
    return caches.match('/');
  }
};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(APP_SHELL_URLS);
    }).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || event.request.url.includes('/api/')) {
    return;
  }

  if (!isSameOriginRequest(event.request.url)) {
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(event.request));
    return;
  }

  if (isStaticAssetRequest(event.request.url)) {
    event.respondWith(cacheFirst(event.request));
  }
});
