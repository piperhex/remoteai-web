// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearBrowserMailboxCache, mailboxCacheScope } from '../../../shared/mailbox/browserCache';
import { authorizedFetch, getActiveSession, refreshSession, setActiveSession, webMailboxScope } from './api';
import type { AuthSession } from './types';

vi.mock('../../../shared/mailbox/browserCache', async importOriginal => ({
  ...await importOriginal<typeof import('../../../shared/mailbox/browserCache')>(),
  clearBrowserMailboxCache: vi.fn(async () => {}),
}));

const key = 'codex-switch.web.session.v1';
const alice: AuthSession = {
  baseUrl: 'https://mail.example.test', email: 'alice@example.test',
  refreshToken: 'example-refresh', accessToken: 'example-access',
};

function storageEvent(storageKey: string | null, newValue: string | null) {
  window.dispatchEvent(new StorageEvent('storage', { key: storageKey, newValue, storageArea: localStorage }));
}

beforeEach(() => {
  vi.clearAllMocks();
  setActiveSession(alice);
});
afterEach(() => { setActiveSession(null); vi.unstubAllGlobals(); });

it('uses the persisted owner ID or a namespaced legacy email and keeps the cache across token rotation', async () => {
  const scope = webMailboxScope(alice);
  expect(scope).toBe(mailboxCacheScope(alice.baseUrl, 'email:alice@example.test'));
  expect(webMailboxScope({ ...alice, email: 'ALICE@example.test' })).toBe(scope);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ accessToken: 'rotated', refreshToken: 'rotated' })));
  await refreshSession();
  expect(clearBrowserMailboxCache).not.toHaveBeenCalled();
  const named = { ...alice, profile: { id: 'owner-id', email: alice.email, role: 'user' } };
  setActiveSession(named);
  expect(webMailboxScope(named)).toBe(mailboxCacheScope(alice.baseUrl, named.profile.id));
  expect(clearBrowserMailboxCache).toHaveBeenCalledExactlyOnceWith(scope);
  setActiveSession({ ...named, email: 'new-address@example.test' });
  expect(clearBrowserMailboxCache).toHaveBeenCalledTimes(1);
  setActiveSession(null);
  expect(clearBrowserMailboxCache).toHaveBeenLastCalledWith(webMailboxScope(named));
});

it('revokes the old account across tabs without overwriting the replacement login', () => {
  const other = { ...alice, email: 'bob@example.test' };
  localStorage.setItem(key, JSON.stringify(other));
  storageEvent(key, JSON.stringify(other));
  expect(getActiveSession()).toBeNull();
  expect(clearBrowserMailboxCache).toHaveBeenCalledExactlyOnceWith(webMailboxScope(alice));
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(other);
});

it('retries a binary attachment after token rotation and consumes the successful body once', async () => {
  const bytes = new Uint8Array([0, 255, 13, 10, 128]);
  const path = '/api/mailbox/accounts/a/messages/1.3/attachments/2?folder=INBOX';
  const fetcher = vi.fn(async (url: string, init: RequestInit) => {
    if (url.endsWith('/auth/refresh')) return Response.json({ accessToken: 'new-token', refreshToken: 'new-refresh' });
    expect(url).toBe(alice.baseUrl + path);
    return new Headers(init.headers).get('authorization') === 'Bearer new-token'
      ? new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })
      : new Response(null, { status: 401 });
  });
  vi.stubGlobal('fetch', fetcher);
  const received: Uint8Array[] = [];
  const result = await authorizedFetch(path, {}, session => expect(webMailboxScope(session)).toBe(webMailboxScope(alice)),
    async (url, init) => {
      const response = await fetch(url, init);
      if (response.status === 200) received.push(new Uint8Array(await response.arrayBuffer()));
      return response;
    });
  expect(result.status).toBe(200);
  expect(fetcher).toHaveBeenCalledTimes(3);
  expect(received).toEqual([bytes]);
});

it('keeps a pending refresh from restoring a session before the other tab’s logout event is delivered', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => {
    localStorage.removeItem(key);
    return Response.json({ accessToken: 'rotated', refreshToken: 'rotated' });
  }));
  await expect(refreshSession()).rejects.toThrow();
  expect(getActiveSession()).toBeNull();
  expect(localStorage.getItem(key)).toBeNull();
  expect(clearBrowserMailboxCache).toHaveBeenCalledExactlyOnceWith(webMailboxScope(alice));
});

it('ignores stale logout events and unrelated storage changes, then honors an actual logout in another tab', () => {
  storageEvent(key, null);
  expect(getActiveSession()).toBe(alice);
  localStorage.removeItem(key);
  storageEvent('theme', null);
  expect(clearBrowserMailboxCache).not.toHaveBeenCalled();
  storageEvent(null, null);
  expect(getActiveSession()).toBeNull();
  expect(clearBrowserMailboxCache).toHaveBeenCalledExactlyOnceWith(webMailboxScope(alice));
});
