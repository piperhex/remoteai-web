// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { fetchRemoteDevices, parseDeviceStatusMessage, setActiveSession } from '../api';

it('recognizes account webhook events without copying message content or a routing target', () => {
  for (const type of ['webhook-message', 'webhook-changed']) {
    const input = JSON.stringify({ type, deviceId: 'other', message: 'private' });
    expect(parseDeviceStatusMessage(input)).toEqual({ type });
  }
});

afterEach(() => {
  setActiveSession(null);
  vi.unstubAllGlobals();
});

it('keeps Android command targets out of desktop refreshes and subscriptions', async () => {
  const phone = { deviceId: 'android', name: 'Phone', platform: 'Android', online: true };
  setActiveSession({ baseUrl: 'https://example.test', email: 'test@example.test',
    accessToken: 'test', refreshToken: 'test' });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ devices: [phone] }))));
  expect(await fetchRemoteDevices()).toEqual([]);
  expect(parseDeviceStatusMessage(JSON.stringify({ type: 'devices-snapshot', devices: [phone] })))
    .toEqual({ type: 'devices-snapshot', devices: [] });
  expect(parseDeviceStatusMessage(JSON.stringify({ type: 'device-online', device: phone }))).toBeNull();
});

it('keeps the same display capabilities through refresh, subscription and reconnection', async () => {
  const capabilities = ['screen-power', 'screen-power-status'];
  const device = { deviceId: 'pc', name: 'PC', platform: 'Windows', online: true,
    lastSeenAt: '2026-10-23T00:00:00Z', capabilities: [...capabilities, 'unrecognized', null] };
  setActiveSession({ baseUrl: 'https://example.test', email: 'test@example.test',
    accessToken: 'test', refreshToken: 'test' });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ devices: [device] }))));

  const devices = await fetchRemoteDevices();
  expect(devices[0].capabilities).toEqual(capabilities);
  expect(parseDeviceStatusMessage(JSON.stringify({ type: 'devices-snapshot', devices: [device] })))
    .toEqual({ type: 'devices-snapshot', devices });
  expect(parseDeviceStatusMessage(JSON.stringify({ type: 'device-online', device })))
    .toEqual({ type: 'device-online', device: devices[0] });
});
