// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Toast } from 'antd-mobile';
import { getSessionEpoch, pollAccountOAuth, startAccountOAuth } from '../api';
import { useAccountAuthorization } from './useAccountAuthorization';

vi.mock('../api', () => ({ startAccountOAuth: vi.fn(), getSessionEpoch: vi.fn(), pollAccountOAuth: vi.fn(),
  getActiveSession: () => ({ baseUrl: 'https://example.test', accessToken: 'current' }),
  refreshSession: vi.fn() }));
vi.mock('antd-mobile', () => ({ Toast: { show: vi.fn() } }));

const auth = { sessionId: 'a', interval: 2, userCode: 'demo', verificationUrl: 'https://example.test', expiresIn: 600 };
const start = vi.mocked(startAccountOAuth);
const poll = vi.mocked(pollAccountOAuth);
class Socket {
  static opened: Socket[] = [];
  send = vi.fn();
  close = vi.fn();
  onopen?: () => void;
  onclose?: (event: { code: number }) => void;
  onmessage?: (event: { data: string }) => void;
  constructor() { Socket.opened.push(this); }
  connect() {
    this.onopen?.();
    this.onmessage?.({ data: JSON.stringify({ type: 'ready', topics: ['oauth'] }) });
  }
  unsupported() {
    this.onopen?.();
    this.onmessage?.({ data: JSON.stringify({ type: 'ready', topics: [] }) });
    this.onmessage?.({ data: JSON.stringify({ type: 'error', topic: 'oauth', code: 'unknown_topic' }) });
  }
  result(status: string) {
    this.onmessage?.({ data: JSON.stringify({ type: 'snapshot', topic: 'oauth', data: { status } }) });
  }
}
const actions = () => ({ onAdded: vi.fn(async () => {}), onClose: vi.fn() });
let callbacks: ReturnType<typeof actions>;
let root: Root;
let sheet: ReturnType<typeof useAccountAuthorization>;

function Probe(props: Parameters<typeof useAccountAuthorization>[0]) {
  sheet = useAccountAuthorization(props);
  return null;
}

async function render(open = true) {
  await act(async () => root.render(<Probe open={open} {...callbacks} />));
}

async function advance(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  callbacks = actions();
  root = createRoot(document.createElement('div'));
  start.mockResolvedValue(auth);
  vi.mocked(getSessionEpoch).mockReturnValue(1);
  Socket.opened = [];
  vi.stubGlobal('WebSocket', Socket);
  await render();
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

it('keeps one subscription through rerenders and handles completion exactly once without polling', async () => {
  await act(async () => { await Promise.all([sheet.beginOAuth(), sheet.beginOAuth()]); });
  expect(start).toHaveBeenCalledOnce();
  const socket = Socket.opened[0];
  socket.connect();
  expect(JSON.parse(socket.send.mock.calls[0][0])).toEqual({ type: 'subscribe', topics: ['oauth'],
    sessionId: 'a', embedded: false, accessToken: 'current' });
  socket.result('pending');
  const previous = callbacks;
  callbacks = actions();
  await render();
  await advance(12_000);
  expect(Socket.opened).toHaveLength(1);
  expect(socket.send).toHaveBeenCalledOnce();
  expect(poll).not.toHaveBeenCalled();
  expect(sheet.manual).toBeNull();
  await act(async () => { socket.result('complete'); socket.result('complete'); });
  expect(previous.onAdded).not.toHaveBeenCalled();
  expect(callbacks.onClose).toHaveBeenCalledOnce();
  expect(callbacks.onAdded).toHaveBeenCalledOnce();
  expect(Toast.show).toHaveBeenCalledOnce();
  expect(sheet.oauth).toBeNull();
  expect(socket.close).toHaveBeenCalledOnce();
});

it.each(['unsupported', 'unreachable'])('checks %s servers only on user action and serializes checks', async mode => {
  await act(async () => sheet.beginOAuth());
  const socket = Socket.opened[0];
  await act(async () => mode === 'unsupported' ? socket.unsupported() : socket.onclose?.({ code: 1006 }));
  expect(sheet.manual?.busy).toBe(false);
  await advance(150_000);
  expect(poll).not.toHaveBeenCalled();
  expect(Socket.opened).toHaveLength(1);
  let respond!: (value: Awaited<ReturnType<typeof pollAccountOAuth>>) => void;
  poll.mockReturnValueOnce(new Promise(resolve => { respond = resolve; }));
  const check = sheet.manual!.run;
  await act(async () => { void check(); void check(); });
  expect(sheet.manual?.busy).toBe(true);
  expect(poll).toHaveBeenCalledOnce();
  expect(poll).toHaveBeenCalledWith(auth.sessionId);
  await act(async () => respond({ status: 'pending' }));
  expect(sheet.manual?.busy).toBe(false);
  await advance(15_000);
  expect(poll).toHaveBeenCalledOnce();
  poll.mockResolvedValueOnce({ status: 'complete' });
  await act(async () => check());
  await act(async () => check());
  expect(poll).toHaveBeenCalledTimes(2);
  expect(sheet.oauth).toBeNull();
  expect(sheet.manual).toBeNull();
  expect(callbacks.onAdded).toHaveBeenCalledOnce();
  expect(callbacks.onClose).toHaveBeenCalledOnce();
});

it.each(['dismissed', 'replaced', 'expired'])('ignores a late manual result when %s', async reason => {
  await act(async () => sheet.beginOAuth());
  await act(async () => Socket.opened[0].unsupported());
  const check = sheet.manual!.run;
  let complete!: (result: { status: 'complete' }) => void;
  poll.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  await act(async () => { void check(); });
  if (reason === 'dismissed') await render(false);
  if (reason === 'replaced') vi.mocked(getSessionEpoch).mockReturnValue(2);
  if (reason === 'expired') await advance(auth.expiresIn * 1000);
  await act(async () => complete({ status: 'complete' }));
  await act(async () => check());
  expect(poll).toHaveBeenCalledOnce();
  expect(callbacks.onAdded).not.toHaveBeenCalled();
  expect(callbacks.onClose).not.toHaveBeenCalled();
  expect(Toast.show).toHaveBeenCalledTimes(reason === 'expired' ? 1 : 0);
});

it('keeps the manual check available after a network error but respects a failed result', async () => {
  await act(async () => sheet.beginOAuth());
  await act(async () => Socket.opened[0].unsupported());
  poll.mockRejectedValueOnce(new Error('offline'));
  await act(async () => sheet.manual!.run());
  expect(Toast.show).toHaveBeenCalledWith({ icon: 'fail', content: 'offline' });
  expect(sheet.manual?.busy).toBe(false);
  poll.mockResolvedValueOnce({ status: 'failed', message: 'rejected' });
  await act(async () => sheet.manual!.run());
  expect(Toast.show).toHaveBeenCalledWith({ icon: 'fail', content: 'rejected' });
  expect(sheet.manual).toBeNull();
  expect(sheet.oauth).toBeNull();
  expect(callbacks.onAdded).not.toHaveBeenCalled();
});

it('discards a late start when the sheet has been closed and opened again', async () => {
  let respond!: (value: typeof auth) => void;
  start.mockReturnValueOnce(new Promise(resolve => { respond = resolve; }));
  await act(async () => { void sheet.beginOAuth(); });
  expect(sheet.busy).toBe(true);
  await render(false);
  await render();
  expect(sheet.busy).toBe(false);
  start.mockResolvedValueOnce({ ...auth, sessionId: 'new' });
  await act(async () => sheet.beginOAuth());
  await act(async () => respond(auth));
  expect(sheet.oauth?.sessionId).toBe('new');
  expect(Socket.opened).toHaveLength(1);
  Socket.opened[0].connect();
  expect(JSON.parse(Socket.opened[0].send.mock.calls[0][0])).toMatchObject({ sessionId: 'new' });
});

it('ignores a completed login after dismissal without refreshing or triggering a binding', async () => {
  await act(async () => sheet.beginOAuth());
  const socket = Socket.opened[0];
  socket.connect();
  const late = socket.onmessage!;
  await render(false);
  await render();
  late({ data: JSON.stringify({ type: 'snapshot', topic: 'oauth', data: { status: 'complete' } }) });
  await advance(6000);
  expect(socket.close).toHaveBeenCalledOnce();
  expect(callbacks.onClose).not.toHaveBeenCalled();
  expect(callbacks.onAdded).not.toHaveBeenCalled();
  expect(Toast.show).not.toHaveBeenCalled();
});

it('stops on failure, allows a fresh attempt and clears its timer on dismissal', async () => {
  await act(async () => sheet.beginOAuth());
  Socket.opened[0].connect();
  await act(async () => Socket.opened[0].result('failed'));
  await advance(6000);
  expect(sheet.oauth).toBeNull();
  expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ icon: 'fail' }));
  expect(Socket.opened[0].close).toHaveBeenCalledOnce();
  await act(async () => sheet.beginOAuth());
  await render(false);
  await advance(6000);
  expect(Socket.opened).toHaveLength(2);
  expect(Socket.opened[1].close).toHaveBeenCalledOnce();
  expect(callbacks.onAdded).not.toHaveBeenCalled();
});
