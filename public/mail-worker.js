const bindingUrl = new URL('mail-notification-binding', self.registration.scope).href;
async function active(data) {
  if (data?.kind !== 'mail-arrival' || typeof data.account !== 'string') return false;
  const cache = await caches.open('remoteai-mail-notifications-v1');
  const record = await cache.match(bindingUrl);
  return !!record && (await record.json()).binding === data.account;
}
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => event.waitUntil((async () => {
  if (!event.data) return;
  const { title, body, data } = event.data.json();
  if (!await active(data)) return;
  await self.registration.showNotification(title, { body, data,
    tag: [data.account, data.mailbox, data.id].join('/'), icon: new URL('icon-192.png', self.registration.scope).href });
  for (const view of await self.clients.matchAll({ type: 'window' })) view.postMessage({ type: 'mail-arrived', data });
})()));
self.addEventListener('notificationclick', event => event.waitUntil((async () => {
  const data = event.notification.data;
  event.notification.close();
  if (!await active(data)) return;
  const views = await self.clients.matchAll({ type: 'window' });
  const view = views.find(item => item.url.startsWith(self.registration.scope));
  if (view) {
    view.postMessage({ type: 'mail-open', data });
    await view.focus().catch(() => undefined);
  } else {
    const target = new URL(self.registration.scope);
    target.searchParams.set('mailNotice', data.account);
    await self.clients.openWindow(target.href);
  }
})()));
