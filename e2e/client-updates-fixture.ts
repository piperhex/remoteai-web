import type { Page, WebSocketRoute } from '@playwright/test';

type Topic = 'web-accounts' | 'mailbox' | 'screen-power';
type Subscription = { topics: Topic[]; deviceId?: string };
type Sources = Partial<Record<Topic, (deviceId?: string) => object>>;

/** Exercise the actual browser connection, including independent per-device subscriptions. */
export async function clientUpdatesFixture(page: Page, sources: Sources) {
  const values: Sources = { 'web-accounts': () => ({ accounts: [] }), ...sources };
  const listeners = new Map<WebSocketRoute, Subscription>();
  const send = (peer: WebSocketRoute, topic: Topic, deviceId?: string) => {
    peer.send(JSON.stringify({ type: 'snapshot', topic, data: values[topic]?.(deviceId) }));
  };
  await page.routeWebSocket(/\/api\/v1\/client-updates$/, socket => {
    socket.onClose(() => { listeners.delete(socket); });
    socket.onMessage(raw => {
      const frame = JSON.parse(raw.toString()) as Subscription & { type: string };
      if (frame.type === 'ping') { socket.send(JSON.stringify({ type: 'pong' })); return; }
      if (frame.type !== 'subscribe') return;
      const topics = frame.topics.filter(topic => Object.hasOwn(values, topic));
      listeners.set(socket, { topics, deviceId: frame.deviceId });
      socket.send(JSON.stringify({ type: 'ready', topics }));
      for (const topic of topics) send(socket, topic, frame.deviceId);
    });
  });
  return (topic: Topic) => {
    for (const [peer, subscription] of listeners) {
      if (subscription.topics.includes(topic)) send(peer, topic, subscription.deviceId);
    }
  };
}
