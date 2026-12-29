import { expect, test } from '@playwright/test';
import { checkDirectoryActions, directoryComputers } from './remote-desktop-device-checks';
import { clientUpdatesFixture } from './client-updates-fixture';

test('manage computers from the web desktop directory', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  let devices = directoryComputers;
  let office = 'on';
  const commands: string[] = [];
  await page.addInitScript(() => localStorage.setItem('codex-switch.web.session.v1', JSON.stringify({
    baseUrl: location.origin, email: 'viewer@example.test', accessToken: 'fixture', refreshToken: 'fixture',
  })));
  await page.route('**/auth/me', route => route.fulfill({ json: { id: 'viewer', email: 'viewer@example.test' } }));
  await page.route('**/devices', route => route.fulfill({ json: { devices } }));
  await page.route('**/devices/providers?*', route => route.fulfill({ json: { providers: [] } }));
  await page.route('**/sync/accounts/web-summary', route => route.fulfill({ json: { accounts: [] } }));
  const publish = await clientUpdatesFixture(page, {
    mailbox: () => ({ counts: {} }),
    'screen-power': id => ({ state: id === 'office' ? office : 'off' }),
  });
  await page.route('**/api/mailbox/notifications', route => route.fulfill({ json: { enabled: false } }));
  await page.routeWebSocket('**/device-switch', socket => socket.onMessage(() =>
    socket.send(JSON.stringify({ type: 'devices-snapshot', devices }))));
  await page.route('**/devices/*/screen-power', route => {
    const id = new URL(route.request().url()).pathname.split('/').at(-2);
    expect(['office', 'studio']).toContain(id);
    expect(route.request().method()).toBe('POST');
    office = route.request().postDataJSON().action;
    commands.push(`${id}/${office}`);
    publish('screen-power');
    return route.fulfill({ status: 204 });
  });
  await page.route('**/devices/office/service-credential', route => {
    commands.push(route.request().method() + '/service');
    return route.fulfill({ status: 204 });
  });
  await page.route('**/devices/home', route => {
    commands.push(route.request().method() + '/home');
    devices = devices.filter(device => device.deviceId !== 'home');
    return route.fulfill({ status: 204 });
  });
  await page.goto('./');
  await page.locator('.desktop-sidebar nav').getByRole('button', { name: '远程桌面', exact: true }).click();
  await checkDirectoryActions(page, info, expect);
  expect(commands).toEqual(['office/off', 'office/on', 'DELETE/service', 'DELETE/home']);
});
