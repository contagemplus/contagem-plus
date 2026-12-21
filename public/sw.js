const CACHE_NAME = 'contagem-plus-v3';
const ASSETS_TO_CACHE = [
  '/',
  '/manifest.json',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-maskable-192.png',
];

function sanitizeNotificationPath(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    return rawUrl;
  }
  return '/';
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    })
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
  // Only handle GET requests for the same origin
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  // Ignorar rotas internas do Next.js (chunks, HMR, assets dinâmicos) e rotas de API
  if (event.request.url.includes('/_next/') || event.request.url.includes('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          // Atualiza o cache silenciosamente em background (Stale-While-Revalidate)
          if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // Offline fallback - retorna cache se existir ou resposta 503 explícita
          return (
            cachedResponse ||
            new Response('Offline e recurso não em cache', {
              status: 503,
              headers: { 'Content-Type': 'text/plain; charset=utf-8' },
            })
          );
        });

      return cachedResponse || fetchPromise;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      try {
        payload = { body: event.data.text() };
      } catch {
        payload = {};
      }
    }
  }

  const title = typeof payload.title === 'string' && payload.title.trim() ? payload.title.trim() : 'Contagem+';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const targetUrl = sanitizeNotificationPath(payload.url || (payload.data && payload.data.url));

  const options = {
    body,
    icon: typeof payload.icon === 'string' && payload.icon ? payload.icon : '/icon-192.png',
    badge: typeof payload.badge === 'string' && payload.badge ? payload.badge : '/icon-maskable-192.png',
    tag: typeof payload.tag === 'string' && payload.tag ? payload.tag : undefined,
    renotify: Boolean(payload.renotify),
    data: { url: targetUrl },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl = event.notification.data && event.notification.data.url;
  const targetPath = sanitizeNotificationPath(rawUrl);
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (windowClients) => {
      for (const client of windowClients) {
        if (!client || typeof client.url !== 'string') continue;
        if (!client.url.startsWith(self.location.origin)) continue;

        if (client.url !== targetUrl && typeof client.navigate === 'function') {
          try {
            await client.navigate(targetUrl);
          } catch {
            // Segue tentando focar a janela existente
          }
        }
        if (typeof client.focus === 'function') {
          return client.focus();
        }
      }

      if (typeof self.clients.openWindow === 'function') {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const options =
    event.oldSubscription && event.oldSubscription.options
      ? event.oldSubscription.options
      : { userVisibleOnly: true };

  event.waitUntil(
    self.registration.pushManager
      .subscribe(options)
      .then((newSubscription) => {
        const subJson = typeof newSubscription.toJSON === 'function' ? newSubscription.toJSON() : null;
        if (!subJson || !subJson.endpoint || !subJson.keys) return undefined;

        return fetch('/api/notifications/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            subscription: {
              endpoint: subJson.endpoint,
              expirationTime: subJson.expirationTime ?? null,
              keys: {
                p256dh: subJson.keys.p256dh,
                auth: subJson.keys.auth,
              },
            },
            scope: 'unidade',
            userId: 'sw-refresh',
          }),
        }).catch(() => undefined);
      })
      .catch(() => undefined)
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
