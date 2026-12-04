/**
 * Service Worker — Bhoomi Art admin push notifications
 *
 * Registered only on admin pages (see components/admin/PushNotificationSetup.tsx).
 * Handles push events and shows a notification with a click-through to the
 * admin enquiries page.
 */

self.addEventListener('push', (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = { title: 'Bhoomi Art', body: event.data.text() };
  }

  const title = payload.title ?? 'Bhoomi Art';
  const options = {
    body: payload.body ?? '',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-72.png',
    tag: payload.tag ?? 'bhoomi-admin',
    data: { url: payload.url ?? '/admin/enquiries' },
    requireInteraction: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url ?? '/admin/enquiries';
  event.waitUntil(
    clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes(url) && 'focus' in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) return clients.openWindow(url);
      })
  );
});
