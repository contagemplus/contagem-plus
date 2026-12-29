const CACHE_VERSION = 'v4';
const SHELL_CACHE = `contagem-plus-shell-${CACHE_VERSION}`;
const STATIC_CACHE = `contagem-plus-static-${CACHE_VERSION}`;
const ACTIVE_CACHES = [SHELL_CACHE, STATIC_CACHE];

const PRECACHE_ASSETS = [
  '/offline.html',
  '/manifest.json',
  '/sw-bootstrap.js',
  '/favicon.svg',
  '/favicon.ico',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-maskable-192.png',
  '/icon-maskable-512.png',
  '/icon-badge-96.png',
  '/icons/notifications/birthday.png',
  '/icons/notifications/attendance-reminder.png',
  '/icons/notifications/attendance-pending.png',
  '/icons/notifications/attendance-done.png',
  '/icons/notifications/stake-bell.png',
  '/icons/notifications/unit-bell.png',
  '/apple-touch-icon.png',
  '/fonts/material-symbols-outlined.woff2',
];

const FORBIDDEN_CACHE_PREFIXES = [
  '/api/',
  '/auth/',
  '/confirmar-presenca/',
  '/convite/',
  '/redefinir-senha/',
];

const SAFE_APP_SHELL_EXACT = new Set(['/', '/login', '/esqueci-senha', '/unidade', '/estaca']);
const SENSITIVE_QUERY_PARAM_RE = /token|secret|key|auth|password|code|invite/i;

function isForbiddenCachePath(pathname) {
  if (typeof pathname !== 'string') return true;
  if (pathname === '/sw.js') return true;
  return FORBIDDEN_CACHE_PREFIXES.some(
    (prefix) => pathname === prefix.slice(0, -1) || pathname.startsWith(prefix)
  );
}

function isSafeAppShellPath(pathname) {
  if (typeof pathname !== 'string' || isForbiddenCachePath(pathname)) return false;
  if (SAFE_APP_SHELL_EXACT.has(pathname)) return true;
  return pathname.startsWith('/unidade/') || pathname.startsWith('/estaca/');
}

function hasSensitiveQueryParam(url) {
  for (const key of url.searchParams.keys()) {
    if (SENSITIVE_QUERY_PARAM_RE.test(key)) return true;
  }
  return false;
}

function isImmutableStaticAsset(pathname) {
  if (typeof pathname !== 'string') return false;
  if (pathname.startsWith('/_next/static/')) return true;
  if (pathname.startsWith('/fonts/')) return true;
  if (pathname.startsWith('/icons/')) return true;
  if (pathname.startsWith('/icon-')) return true;
  if (pathname.startsWith('/favicon.')) return true;
  return (
    pathname === '/apple-touch-icon.png' ||
    pathname === '/manifest.json' ||
    pathname === '/offline.html' ||
    pathname === '/sw-bootstrap.js'
  );
}

function isSafeResponseToCache(response) {
  if (!response || response.status !== 200 || response.type !== 'basic') {
    return false;
  }
  const cacheControl = (response.headers.get('Cache-Control') || '').toLowerCase();
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) {
    return false;
  }
  return true;
}

function sanitizeNotificationPath(rawUrl) {
  if (typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')) {
    return rawUrl;
  }
  return '/';
}

function sanitizeNotificationAssetPath(rawPath, fallback) {
  if (typeof rawPath === 'string' && rawPath.startsWith('/') && !rawPath.startsWith('//')) {
    return rawPath;
  }
  return fallback;
}

function sanitizeNotificationText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return cleaned.slice(0, maxLen).trim();
}

async function handleStaticAsset(request) {
  const staticCache = await caches.open(STATIC_CACHE);
  const cached = await staticCache.match(request);
  if (cached) {
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (isSafeResponseToCache(networkResponse)) {
      await staticCache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return new Response('Recurso indisponível offline', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleNavigationRequest(request, url) {
  const shellCache = await caches.open(SHELL_CACHE);
  const canonicalRequest = new Request(url.pathname, { method: 'GET' });

  try {
    const networkResponse = await fetch(request);
    // Rotas autenticadas do Contagem+ são shells "use client" sem dados pessoais no HTML SSR;
    // Next.js marca rotas dinâmicas ([id]) com private/no-store por padrão, por isso usamos
    // allowlist explícita de rotas de app shell e bloqueio de query params sensíveis.
    if (
      networkResponse &&
      networkResponse.status === 200 &&
      networkResponse.type === 'basic' &&
      isSafeAppShellPath(url.pathname) &&
      !hasSensitiveQueryParam(url)
    ) {
      await shellCache.put(canonicalRequest, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const cachedRoute = await shellCache.match(canonicalRequest);
    if (cachedRoute) {
      return cachedRoute;
    }

    const staticCache = await caches.open(STATIC_CACHE);
    const offlineFallback =
      (await staticCache.match('/offline.html')) || (await caches.match('/offline.html'));
    if (offlineFallback) {
      return offlineFallback;
    }

    return new Response(
      '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Sem conexão — Contagem+</title></head><body><h1>Sem conexão com a internet</h1><p>Tente novamente quando a conexão retornar.</p></body></html>',
      {
        status: 503,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      }
    );
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_ASSETS);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            if (!ACTIVE_CACHES.includes(cacheName)) {
              return caches.delete(cacheName);
            }
            return undefined;
          })
        );
      })
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.location.origin)) {
    return;
  }

  let url;
  try {
    url = new URL(event.request.url);
  } catch {
    return;
  }

  if (isForbiddenCachePath(url.pathname)) {
    return;
  }

  if (url.pathname.startsWith('/_next/image') || url.pathname.startsWith('/_next/data')) {
    return;
  }

  if (isImmutableStaticAsset(url.pathname)) {
    event.respondWith(handleStaticAsset(event.request));
    return;
  }

  if (event.request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(event.request, url));
  }
});

const NOTIFICATION_THEME_ICONS = {
  birthday: '/icons/notifications/birthday.png',
  attendance_reminder: '/icons/notifications/attendance-reminder.png',
  attendance_pending: '/icons/notifications/attendance-pending.png',
  attendance_done: '/icons/notifications/attendance-done.png',
  stake_bell: '/icons/notifications/stake-bell.png',
  unit_bell: '/icons/notifications/unit-bell.png',
};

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

  const title = sanitizeNotificationText(payload.title, 120) || 'Contagem+';
  const body = sanitizeNotificationText(payload.body, 240);
  const targetUrl = sanitizeNotificationPath(payload.url || (payload.data && payload.data.url));
  const tag = sanitizeNotificationText(payload.tag, 120) || undefined;
  const themeIcon =
    typeof payload.theme === 'string' && NOTIFICATION_THEME_ICONS[payload.theme]
      ? NOTIFICATION_THEME_ICONS[payload.theme]
      : '/icon-192.png';

  const options = {
    body,
    icon: sanitizeNotificationAssetPath(payload.icon, themeIcon),
    badge: sanitizeNotificationAssetPath(payload.badge, '/icon-badge-96.png'),
    tag,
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
          credentials: 'same-origin',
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
          }),
        }).catch(() => undefined);
      })
      .catch(() => undefined)
  );
});

self.addEventListener('message', (event) => {
  if (!event.data || typeof event.data.type !== 'string') return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  if (event.data.type === 'CLEAR_SHELL_CACHE') {
    event.waitUntil(
      caches.delete(SHELL_CACHE).then(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ ok: true });
        }
      })
    );
    return;
  }

  if (event.data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      Promise.all([caches.delete(SHELL_CACHE), caches.delete(STATIC_CACHE)]).then(() => {
        if (event.ports && event.ports[0]) {
          event.ports[0].postMessage({ ok: true });
        }
      })
    );
  }
});
