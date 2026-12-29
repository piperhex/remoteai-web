import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ClientUpdatesConnection, clientUpdatesUrl } from '../../../shared/realtime/clientUpdates';
import { AccountUsageUpdates } from '../../../shared/realtime/accountUsage';
import { registerCloudScreenPower, subscribeScreenPower } from '../../../shared/remote-desktop/screenPowerUpdates';

class Socket {
  static opened: Socket[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  onerror?: () => void;
  send = vi.fn();
  close = vi.fn();
  constructor(readonly url: string) { Socket.opened.push(this); }
  receive(value: unknown) { this.onmessage?.({ data: JSON.stringify(value) }); }
  frames() { return this.send.mock.calls.map(([frame]) => JSON.parse(frame)); }
  ready() { this.onopen?.(); this.receive({ type: 'ready', topics: ['directories', 'mailbox', 'web-accounts'] }); }
}

const connections: ClientUpdatesConnection[] = [];
function start(options: Partial<ConstructorParameters<typeof ClientUpdatesConnection>[0]> = {}) {
  const snapshot = vi.fn();
  const fallback = vi.fn();
  const connection = new ClientUpdatesConnection({
    baseUrl: 'https://example.test/prefix/?q=secret#ignored', topics: ['web-accounts', 'directories', 'mailbox'],
    credentials: () => ({ accessToken: 'token', usageRefreshSeconds: 3600, usageDeviceId: 'device', after: {} }),
    snapshot, fallback, ...options,
  });
  connections.push(connection);
  connection.start();
  return { connection, snapshot, fallback, socket: Socket.opened.at(-1)! };
}

beforeEach(() => { vi.useFakeTimers(); Socket.opened = []; vi.stubGlobal('WebSocket', Socket); });
afterEach(() => {
  connections.splice(0).forEach(item => item.stop());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('opens a scoped screen subscription only while the device menu is active', () => {
  const receive = vi.fn();
  const fallback = vi.fn();
  const unregister = registerCloudScreenPower({ baseUrl: 'https://example.test', accessToken: () => 'session',
    recoverAuthentication: async () => {} });
  expect(Socket.opened).toHaveLength(0);
  const close = subscribeScreenPower('screen', receive, fallback);
  const socket = Socket.opened[0];
  socket.onopen?.();
  expect(socket.frames()).toEqual([{ type: 'subscribe', topics: ['screen-power'], accessToken: 'session',
    deviceId: 'screen' }]);
  socket.receive({ type: 'ready', topics: ['screen-power'] });
  socket.receive({ type: 'snapshot', topic: 'screen-power', data: { state: 'on' } });
  expect(receive).toHaveBeenCalledWith('on');
  close();
  unregister();
  expect(socket.close).toHaveBeenCalledOnce();
  expect(fallback).not.toHaveBeenCalled();
});

it('sends subscription parameters only in the first frame and accepts only negotiated topics', async () => {
  const { socket, snapshot, fallback } = start();
  const update = { type: 'snapshot', topic: 'web-accounts', data: { accounts: [] } };
  socket.receive(update);
  socket.ready();
  expect(socket.url).toBe('wss://example.test/prefix/api/v1/client-updates');
  expect(socket.frames()).toEqual([{ type: 'subscribe', topics: ['web-accounts', 'directories', 'mailbox'],
    accessToken: 'token', usageRefreshSeconds: 3600, usageDeviceId: 'device', after: {} }]);
  socket.receive({ ...update, topic: 'native-accounts' });
  socket.receive(update);
  expect(snapshot).toHaveBeenCalledExactlyOnceWith('web-accounts', update.data, expect.any(Function));
  for (let i = 0; i < 150; i++) {
    await vi.advanceTimersByTimeAsync(25_000);
    socket.receive({ type: 'pong' });
  }
  expect(socket.frames().slice(1).every(frame => frame.type === 'ping')).toBe(true);
  expect(socket.send).toHaveBeenCalledTimes(151);
  expect(fallback).not.toHaveBeenCalled();
  expect(Socket.opened).toHaveLength(1);
});

it('does not send mail cursors to an insecure host or let unknown redirects inject URL credentials', () => {
  const { socket, snapshot } = start({ baseUrl: 'http://remote.test/path' });
  socket.ready();
  expect(socket.frames()[0].topics).not.toContain('mailbox');
  expect(socket.frames()[0]).not.toHaveProperty('after');
  socket.receive({ type: 'snapshot', topic: 'mailbox', data: { counts: {} } });
  expect(snapshot).not.toHaveBeenCalled();
  expect(() => clientUpdatesUrl('https://name:password@host')).toThrow();
});

it('recovers a rejected token and discards stale acknowledgements, without polling after disconnect', async () => {
  let token = 'expired';
  const recover = vi.fn(async () => { token = 'new'; });
  const { connection, socket, snapshot, fallback } = start({
    credentials: () => ({ accessToken: token }), recoverAuthentication: recover,
  });
  socket.onopen?.();
  socket.onerror?.();
  socket.onclose?.({ code: 4001 });
  await vi.advanceTimersByTimeAsync(1100);
  expect(recover).toHaveBeenCalledExactlyOnceWith('expired');
  const renewed = Socket.opened.at(-1)!;
  renewed.ready();
  expect(renewed.frames()[0]).toMatchObject({ accessToken: 'new' });
  renewed.receive({ type: 'snapshot', topic: 'mailbox', data: { counts: {} } });
  const ack = snapshot.mock.calls[0][2];
  ack({ work: '1.3' });
  expect(renewed.frames()[1]).toEqual({ type: 'mailbox-ack', after: { work: '1.3' } });
  const stale = renewed.onmessage!;
  renewed.onclose?.({ code: 1006 });
  connection.retryNow();
  const replacement = Socket.opened.at(-1)!;
  replacement.ready();
  ack({ work: '1.4' });
  stale({ data: JSON.stringify({ type: 'snapshot', topic: 'mailbox', data: { counts: {} } }) });
  expect(snapshot).toHaveBeenCalledOnce();
  expect(replacement.send).toHaveBeenCalledOnce();
  connection.stop();
  await vi.advanceTimersByTimeAsync(120_000);
  expect(fallback).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('uses a single startup fallback and reconnects after a missing heartbeat response', async () => {
  const { connection, socket, fallback } = start();
  socket.onclose?.({ code: 1006 });
  connection.retryNow();
  Socket.opened.at(-1)?.onclose?.({ code: 1006 });
  connection.retryNow();
  const live = Socket.opened.at(-1)!;
  live.ready();
  await vi.advanceTimersByTimeAsync(41_000);
  expect(live.close).toHaveBeenCalledOnce();
  expect(Socket.opened).toHaveLength(4);
  expect(fallback).toHaveBeenCalledOnce();
});

it.each([1008, 4001, 4002, 4003, 4008])('does not downgrade a protocol rejection (%i) to HTTP', async code => {
  const { socket, fallback } = start();
  socket.onclose?.({ code });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(fallback).not.toHaveBeenCalled();
});

it('applies early and partial usage snapshots without reverting newer usage or replacing account metadata', () => {
  const updates = new AccountUsageUpdates();
  const now = { plan: 'plus', fetchedAt: '2026-03-03T00:00:00Z' };
  const older = { plan: 'free', fetchedAt: '2026-02-02T00:00:00Z' };
  updates.receive({ accounts: [{ id: 'first', usage: now }] });
  updates.receive({ accounts: [{ id: 'first', usage: older }] });
  const first = { id: 'first', plan: 'free', note: 'existing', usage: older };
  const second = { ...first, id: 'second' };
  expect(updates.apply([first, second])).toEqual([{ ...first, plan: 'plus', usage: now }, second]);
  const manual = { ...first, usage: { fetchedAt: '2026-04-04T00:00:00Z' } };
  expect(updates.apply([manual])).toEqual([manual]);
});
