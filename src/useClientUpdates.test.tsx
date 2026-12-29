// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { setActiveSession, fetchDashboardData } from './api';
import { useAppSelector } from './hooks';
import { accountDeviceSelected, store } from './store';
import { useClientUpdates } from './useClientUpdates';
import { clientUpdateSnapshot, subscribeClientUpdate } from '../../../shared/realtime/topicStore';
import { saveRefreshMinutes } from './settings/refreshInterval';

vi.mock('./api', async () => ({
  ...await vi.importActual<typeof import('./api')>('./api'), fetchDashboardData: vi.fn(),
}));
vi.mock('./notifications/mailPush', () => ({ revokeMailPush: vi.fn() }));
const session = { baseUrl: 'https://test.example', accessToken: 'one', refreshToken: 'refresh', email: 'user@local' };
const profile = { id: 'user', email: session.email, role: 'user' };
const account = { id: 'a', plan: 'free', usage: { fetchedAt: '2026-01-01T00:00:00Z' } };
const newer = { id: 'a', usage: { fetchedAt: '2026-02-01T00:00:00Z', plan: 'plus' } };

class Socket {
  static opened: Socket[] = [];
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: (event: { code: number }) => void;
  send = vi.fn();
  close = vi.fn();
  constructor() { Socket.opened.push(this); }
  ready() {
    this.onopen?.();
    const input = JSON.parse(this.send.mock.calls[0][0]);
    this.onmessage?.({ data: JSON.stringify({ type: 'ready', topics: input.topics }) });
    return input;
  }
  receive(topic: string, data: unknown) {
    this.onmessage?.({ data: JSON.stringify({ type: 'snapshot', topic, data }) });
  }
}

function App() {
  useClientUpdates(useAppSelector(state => state.auth.session));
  return null;
}
let root: Root;
beforeEach(async () => {
  vi.useFakeTimers(); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('WebSocket', Socket); Socket.opened = [];
  localStorage.clear();
  vi.mocked(fetchDashboardData).mockReset();
  setActiveSession(session);
  root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Provider store={store}><App /></Provider>));
});
afterEach(async () => {
  await act(async () => root.unmount());
  setActiveSession(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('hydrates Redux from pushed snapshots, keeps newer usage and invalidates the previous account', async () => {
  const socket = Socket.opened[0];
  expect(socket.ready()).toMatchObject({ accessToken: 'one', usageRefreshSeconds: 1800 });
  await act(async () => {
    socket.receive('account-usage', { accounts: [newer] });
    socket.receive('web-accounts', { accounts: [account] });
    socket.receive('profile', profile);
    socket.receive('account-usage', { accounts: [account] });
    await vi.advanceTimersByTimeAsync(20_000);
  });
  expect(store.getState().data).toMatchObject({ accounts: [{ id: 'a', plan: 'plus', usage: newer.usage }],
    loading: false, profile });
  expect(socket.send).toHaveBeenCalledOnce();
  expect(fetchDashboardData).not.toHaveBeenCalled();
  const late = socket.onmessage!;
  await act(async () => setActiveSession({ ...session, accessToken: 'two', email: 'another@local' }));
  expect(socket.close).toHaveBeenCalledOnce();
  expect(Socket.opened.at(-1)!.ready().accessToken).toBe('two');
  late({ data: JSON.stringify({ type: 'snapshot', topic: 'web-accounts', data: { accounts: [account] } }) });
  expect(store.getState().data.accounts).toEqual([]);
});

it('changes the server schedule and selected computer by resubscribing without a dashboard request', async () => {
  Socket.opened[0].ready();
  await act(async () => { saveRefreshMinutes(15); });
  expect(Socket.opened.at(-1)!.ready().usageRefreshSeconds).toBe(900);
  await act(async () => { store.dispatch(accountDeviceSelected('pc')); });
  expect(Socket.opened.at(-1)!.ready()).toMatchObject({ usageDeviceId: 'pc', usageRefreshSeconds: 900 });
  expect(fetchDashboardData).not.toHaveBeenCalled();
});

it('does a one-time bootstrap on a legacy server and never schedules another GET', async () => {
  vi.mocked(fetchDashboardData).mockResolvedValue({ accounts: [], providers: [], devices: [], phones: [], profile });
  await act(async () => {
    Socket.opened[0].onclose?.({ code: 1006 });
    await vi.advanceTimersByTimeAsync(180_000);
  });
  expect(fetchDashboardData).toHaveBeenCalledOnce();
  expect(store.getState().data.profile).toEqual(profile);
});

it('isolates a missing mapping topic from authorization failures and dashboard bootstrap', () => {
  const socket = Socket.opened[0];
  socket.onopen?.();
  const topic = 'port-mappings';
  const send = (frame: unknown) => socket.onmessage?.({ data: JSON.stringify(frame) });
  const missing = { type: 'error', topic, code: 'unknown_topic' };
  send(missing);
  send({ type: 'ready', topics: ['web-accounts', 'releases'] });
  for (const code of ['forbidden', 'unauthorized', 'unavailable']) send({ ...missing, code });
  expect(clientUpdateSnapshot(topic)).toBeUndefined();
  const received = vi.fn();
  const stop = subscribeClientUpdate(topic, received);
  try {
    send(missing);
    socket.receive('releases', { desktop: [] });
    send(missing);
    expect(received).toHaveBeenCalledExactlyOnceWith(null);
    expect(clientUpdateSnapshot(topic)).toBeNull();
    expect(clientUpdateSnapshot('unavailable')).toBeUndefined();
    expect(fetchDashboardData).not.toHaveBeenCalled();
  } finally { stop(); }
});
