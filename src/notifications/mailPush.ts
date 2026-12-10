import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils';
import { requireSecureMailServer } from '../../../../shared/mailbox/client';

const route = '/api/mailbox/notifications';
const cacheName = 'remoteai-mail-notifications-v1';
const marker = () => new URL(import.meta.env.BASE_URL + 'mail-notification-binding', location.origin).href;
export const mailBinding = (scope: string) => bytesToHex(sha256(utf8ToBytes(scope)));
export const supportsMailPush = () => typeof window !== 'undefined' && window.isSecureContext
  && 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator && 'caches' in window;
export const mailWorker = () => navigator.serviceWorker.register(import.meta.env.BASE_URL + 'mail-worker.js')
  .then(() => navigator.serviceWorker.ready);
let operation = Promise.resolve();
function serialize<T>(work: () => Promise<T>) {
  const result = operation.then(work);
  operation = result.then(() => undefined, () => undefined);
  return result;
}

interface Registration { binding: string; id: string }
export async function registration() {
  const cache = await caches.open(cacheName);
  const record = await cache.match(marker());
  return record ? await record.json() as Registration : undefined;
}

export function enableMailPush(options: { worker: ServiceWorkerRegistration; key: string; scope: string;
  current: () => boolean; register: (body: object) => Promise<{ id: string }> }) {
  return serialize(async () => {
    if (!options.current()) return;
    const binding = mailBinding(options.scope);
    const decoded = Uint8Array.from(atob(options.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
    let subscription = await options.worker.pushManager.getSubscription();
    const oldKey = subscription?.options.applicationServerKey;
    if (subscription && (!oldKey || String(new Uint8Array(oldKey)) !== String(decoded))) {
      await subscription.unsubscribe();
      subscription = null;
    }
    subscription ??= await options.worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decoded });
    const web = subscription.toJSON();
    const { id } = await options.register({ binding, web: { endpoint: web.endpoint, keys: web.keys } });
    if (!options.current()) { await subscription.unsubscribe(); return; }
    await (await caches.open(cacheName)).put(marker(), new Response(JSON.stringify({ binding, id })));
  });
}

export function revokeMailPush(scope: string, session: { baseUrl: string; accessToken: string }) {
  if (!supportsMailPush()) return;
  void serialize(async () => {
    const saved = await registration();
    if (!saved || saved.binding !== mailBinding(scope)) return;
    await (await caches.open(cacheName)).delete(marker());
    const worker = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
    const sub = await worker?.pushManager.getSubscription();
    await sub?.unsubscribe().catch(() => false);
    for (const notice of await worker?.getNotifications() ?? []) {
      if (notice.data?.account === saved.binding) notice.close();
    }
    requireSecureMailServer(session.baseUrl);
    await fetch(session.baseUrl + route, { method: 'DELETE', keepalive: true, redirect: 'error',
      headers: { Authorization: 'Bearer ' + session.accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(saved) });
  }).catch(() => undefined);
}
