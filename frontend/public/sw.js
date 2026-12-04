// Service worker de los avisos push (V3, research V3-R4). El push llega vacío: aquí se pide a la API
// el último aviso sin leer, con la sesión de este navegador, y se muestra. No guarda páginas en
// caché ni intercepta peticiones
const GENERIC = {
  title: 'Bookia',
  body: 'Tienes avisos nuevos en Bookia.',
  link: '/notifications',
  tag: 'bookia',
};

async function latestNotice() {
  try {
    const response = await fetch('/api/notifications?unread=1&limit=1', { credentials: 'include' });
    if (!response.ok) return GENERIC;
    const [notice] = (await response.json()).items;
    if (!notice) return GENERIC;
    return { title: 'Bookia', body: notice.message, link: notice.link, tag: notice.id };
  } catch {
    return GENERIC;
  }
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  event.waitUntil(
    latestNotice().then(({ title, body, link, tag }) =>
      self.registration.showNotification(title, {
        body,
        tag,
        icon: '/favicon.svg',
        lang: 'es',
        data: { link: link ?? '/notifications' },
      }),
    ),
  );
});

// Abre el aviso en una pestaña de Bookia que ya esté abierta o en una nueva
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.link ?? '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const [tab] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!tab) return self.clients.openWindow(url.href);
      await tab.focus();
      return tab.navigate(url.href).catch(() => self.clients.openWindow(url.href));
    })(),
  );
});
