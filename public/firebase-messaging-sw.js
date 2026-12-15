// Fallback Firebase Cloud Messaging Service Worker
// Primary registration uses /sw.js; this file guarantees background push handling
// if any browser or SDK probes the default /firebase-messaging-sw.js path.

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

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
  const tag = data.tag || notif.tag || `ayuob-fcm-${Date.now()}`;

  const iconUrl = new URL('/icons/icon-192.png', self.location.origin).href;
  const badgeUrl = new URL('/icons/badge-monochrome.png', self.location.origin).href;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: iconUrl,
      badge: badgeUrl,
      tag,
      renotify: true,
      silent: false,
      vibrate: [220, 100, 220],
      timestamp: Date.now(),
      data: { link, type: data.type || 'system' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawLink = (event.notification.data && event.notification.data.link) || '/notifications';
  const targetUrl = new URL(rawLink, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if (new URL(client.url).origin === self.location.origin) {
          if ('focus' in client) client.focus();
          if ('navigate' in client) return client.navigate(targetUrl);
          return undefined;
        }
      }
      return self.clients.openWindow ? self.clients.openWindow(targetUrl) : undefined;
    }),
  );
});
