const CACHE_VERSION = 'ayuob-os-v5';
const PRECACHE_URLS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/badge-monochrome.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(PRECACHE_URLS.map((u) => cache.add(u))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)));
      if (self.registration.navigationPreload) {
        try {
          await self.registration.navigationPreload.enable();
        } catch {
          // Non-fatal on browsers without navigationPreload
        }
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

async function fetchNavigationWithRetry(event) {
  const { request } = event;
  try {
    const preload = await event.preloadResponse;
    if (preload) return preload;
    return await fetch(request);
  } catch {
    // Transient socket reset, cold start, or redirect blip: retry cleanly once before assuming offline
    await new Promise((resolve) => setTimeout(resolve, 350));
    try {
      return await fetch(request.url, {
        method: 'GET',
        credentials: 'same-origin',
        redirect: 'follow',
        cache: 'no-store',
      });
    } catch {
      // Confirm whether server is genuinely unreachable
      try {
        const probe = await fetch('/health', { cache: 'no-store' });
        if (probe && probe.ok) {
          return await fetch(request.url, {
            method: 'GET',
            credentials: 'same-origin',
            redirect: 'follow',
            cache: 'no-store',
          });
        }
      } catch {
        // Truly offline / unreachable
      }

      const cached = await caches.match('/offline.html');
      if (cached) {
        const body = await cached.text();
        return new Response(body, {
          status: 503,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
          },
        });
      }
      return new Response('Offline', {
        status: 503,
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
      });
    }
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (Supabase, Firebase, CDNs) or backend API endpoints
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname === '/health') return;

  // Navigation requests: resilient network-first with retry & health probe before showing offline page
  if (request.mode === 'navigate') {
    event.respondWith(fetchNavigationWithRetry(event));
    return;
  }

  // Immutable static assets: stale-while-revalidate (always returns a valid Response)
  if (
    url.pathname.startsWith('/_astro/') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname.startsWith('/images/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg'
  ) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        const networkPromise = fetch(request)
          .then((response) => {
            if (response && response.ok && response.type === 'basic') {
              const copy = response.clone();
              void caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkPromise);
          return cached;
        }
        const fresh = await networkPromise;
        if (fresh) return fresh;
        return new Response('', { status: 504, statusText: 'Gateway Timeout' });
      })(),
    );
  }
});

// Firebase Cloud Messaging & Web Push background notification handler
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      notification: {
        title: 'AYUOB OS',
        body: event.data ? event.data.text() : 'You have a new reminder.',
      },
    };
  }

  const notif = payload.notification || {};
  const data = payload.data || {};
  const title = notif.title || data.title || 'AYUOB OS';
  const body = notif.body || data.body || 'Open AYUOB OS to check your update.';
  const link = data.link || (payload.fcmOptions && payload.fcmOptions.link) || '/notifications';
  const alertType = data.type || 'system';
  const tag = data.tag || notif.tag || `ayuob-${alertType}-${Date.now()}`;

  const iconUrl = new URL('/icons/icon-192.png', self.location.origin).href;
  const badgeUrl = new URL('/icons/badge-monochrome.png', self.location.origin).href;

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, {
        body,
        icon: iconUrl,
        badge: badgeUrl,
        tag,
        renotify: true,
        silent: false,
        requireInteraction: false,
        vibrate: [220, 100, 220],
        timestamp: Date.now(),
        data: { link, type: alertType },
        actions: [
          { action: 'open', title: 'Open AYUOB OS' },
          { action: 'dismiss', title: 'Dismiss' },
        ],
      });

      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        client.postMessage({ type: 'AYUOB_PUSH_RECEIVED', title, body, link, alertType });
      }
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const rawLink = (event.notification.data && event.notification.data.link) || '/notifications';
  const targetUrl = new URL(rawLink, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windowClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        if (new URL(client.url).origin === self.location.origin) {
          if ('focus' in client) await client.focus();
          if ('navigate' in client) {
            try {
              await client.navigate(targetUrl);
            } catch {
              // Ignore if client cannot navigate
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })(),
  );
});
