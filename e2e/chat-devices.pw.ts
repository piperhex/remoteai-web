import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { checkHostDisconnects, checkRetainedPhone, chooseLaptop, computers, connectedTo, devicePicker,
  provideComputers, swipeUpList }
  from './chat-device-fixture';
import { createRequire } from 'node:module';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { checkAccountPhoneMenu, checkDeviceLinks, checkHostPickerAlignment, checkPickerCaret, checkUnlinkedDevice,
  openDeviceDisconnect, scrollPicker, waitForPicker } from '../../../shared/testing/phonePicker.mts';
import { dragSheet } from './sheet-drag';
import { connect, fixtureUrl, login, navigate, openChatList, openChatSettings, operationCount,
  screenshot, send, settled, state } from './chat-helpers';

const { androidDeviceFixtures }: typeof import('../../../shared/testing/remoteComputers') =
  createRequire(import.meta.url)('../../../shared/testing/remoteComputers');

const STORAGE_PREFIX = 'codex-switch.web.last-connected-device.v1';
const COMPUTER = 'computer';
const LAPTOP = 'laptop';

async function rememberedComputer(page: Page) {
  return page.evaluate((prefix) => {
    const session = JSON.parse(localStorage.getItem('codex-switch.web.session.v1') ?? '{}');
    const key = `${prefix}.${encodeURIComponent(`${session.baseUrl}|${session.email.toLowerCase()}`)}`;
    return localStorage.getItem(key);
  }, STORAGE_PREFIX);
}

async function chooseComputer(page: Page) {
  await page.getByRole('button', { name: '选择电脑', exact: true }).click();
  await page.getByRole('button', { name: '我的工作电脑 在线', exact: true }).click();
}

test.beforeEach(async ({ request, page }) => {
  // On a cold standalone build Vite may still be compiling the first navigation.
  page.setDefaultNavigationTimeout(90_000);
  await request.post(`${fixtureUrl}/test/reset`);
});

for (const mode of ['light', 'dark'] as const) for (const fontSize of [14, 18]) {
  test(`mobile computer picker updates presence in place (${mode}, ${fontSize}px)`, async ({ page }, info) => {
    test.skip(info.project.name !== 'mobile');
    await page.emulateMedia({ colorScheme: mode });
    await page.addInitScript(size => localStorage.setItem('codex-switch:global-font-size', String(size)), fontSize);
    const [spare, workstation, laptop] = computers();
    let devices = [{ ...spare, name: '备用电脑' }, workstation, laptop,
      ...['Studio', 'Desktop', 'Build-PC'].map(name => ({ ...workstation, name, deviceId: name }))]
      .map((device, i) => ({ ...device, ipAddress: `192.0.2.${i + 1}` }));
    const publish = await provideComputers(page, () => devices);
    await login(page);
    await connect(page);
    await openChatSettings(page);
    await page.getByRole('button', { name: '切换电脑', exact: true }).click();
    const sheet = page.locator('.mobile-popup.chat-device-picker');
    await expect(sheet.getByRole('group', { name: '选择电脑' })).toBeVisible();
    await expect(sheet.locator('.sheet-header, .sheet-close')).toHaveCount(0);
    const names = sheet.locator('.computer-identity strong');
    await expect(names).toHaveText([workstation.name, laptop.name, 'Studio', 'Desktop', 'Build-PC', '备用电脑']);
    const viewport = sheet.locator('.adaptive-sheet-content');
    expect(await viewport.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    for (const [presence, channel] of [['online', 1], ['offline', 0]] as const) {
      const status = sheet.locator(`[data-presence="${presence}"]`).first();
      const dot = await status.evaluate(el => {
        const style = getComputedStyle(el, '::before');
        return { size: parseFloat(style.width), color: style.backgroundColor };
      });
      expect(dot.size).toBeGreaterThan(0);
      await expect(status).toHaveCSS('color', dot.color);
      const channels = dot.color.match(/\d+/g)!.map(Number);
      expect(channels[channel]).toBeGreaterThan(channels[1 - channel]);
    }
    await screenshot(page, info, `mobile-web-${mode}-${fontSize}-fits`);
    devices = [...devices.map(device => ({ ...device, online: device.deviceId !== LAPTOP })),
      ...Array.from({ length: 18 }, (_, i) => ({ ...devices[1], name: `工作电脑 ${i + 1}`, deviceId: `pc-${i}` }))];
    publish();
    await expect(names.last()).toHaveText(laptop.name);
    await expect(names.first()).toHaveText(workstation.name);
    await expect(names.nth(1)).toHaveText('备用电脑');
    expect(await viewport.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    await expect(async () => {
      await swipeUpList(viewport);
      await expect(names.last()).toBeInViewport({ timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await screenshot(page, info, `mobile-web-${mode}-${fontSize}-last`);
    await dragSheet(page, 180);
    await expect(sheet).toHaveCount(0);
    await page.getByRole('button', { name: '切换电脑', exact: true }).click();
    await expect(sheet).toBeVisible();
    await page.touchscreen.tap(16, 32);
    await expect(sheet).toHaveCount(0);
  });
}

async function checkPhoneDrafts(page: Page, request: APIRequestContext,
  capture: (name: string) => Promise<unknown>) {
  const draft = page.getByRole('textbox', { name: '聊天消息' });
  const open = page.getByRole('button', { name: '选择电脑', exact: true });
  const offline = async () => {
    await open.click();
    await page.getByRole('button', { name: '为 备用手机 选择操作电脑' }).click();
    await page.getByRole('button', { name: '我的工作电脑 在线' }).click();
    await connectedTo(page, '备用手机 · 我的工作电脑');
  };
  await draft.fill('普通电脑草稿');
  await offline();
  await expect(draft).toHaveValue('');
  await send(page, '手机草稿');
  await expect(page.getByText(/手机已离线，可查看历史对话/).first()).toBeVisible();
  await expect(draft).toHaveValue('手机草稿');
  await capture('offline');
  await chooseComputer(page);
  await connectedTo(page, '我的工作电脑');
  await expect(draft).toHaveValue('普通电脑草稿');
  await offline();
  await expect(draft).toHaveValue('手机草稿');
  await capture('draft');
  expect(await operationCount(request, 'start')).toBe(0);
  expect(await operationCount(request, 'send')).toBe(0);
  await chooseComputer(page);
  await connectedTo(page, '我的工作电脑');
  await draft.fill('');
}

const phoneTest = test.extend({ launchOptions: testBrowserLaunchOptions({ args: ['--enable-caret-browsing'] }) });
for (const mode of ['light', 'dark'] as const) {
  phoneTest(`device links release only the chosen AgentHub connection in ${mode}`, async ({ page, request }, info) => {
    const mobile = info.project.name === 'mobile';
    await page.emulateMedia({ colorScheme: mode });
    if (mode === 'dark') {
      await page.addInitScript(() => localStorage.setItem('codex-switch:global-font-size', '18'));
      if (!mobile) await page.setViewportSize({ width: 950, height: 780 });
    }
    const reset = await request.post(`${fixtureUrl}/test/reset`, { data: { phoneChats: true, transportVersion: 2 } });
    expect(reset.ok()).toBe(true);
    const [spare, host, laptop] = computers();
    const phones = androidDeviceFixtures.map(item => ({ ...host, ...item }));
    const publish = await provideComputers(page, () => [host, { ...laptop, platform: 'darwin' }, spare, ...phones]);
    await login(page);
    await connect(page);
    await connectedTo(page, host.name);
    const capture = (label: string) => screenshot(page, info, `${info.project.name}-${mode}-${label}`, 'initial');
    const { open, sheet, workstation, other, phone } = devicePicker(page);
    await open.click();
    await waitForPicker(workstation);
    await checkDeviceLinks(sheet, [host.name]);
    await expect(phone).toHaveAttribute('data-device-link', 'false');
    await checkUnlinkedDevice(other);
    await capture('devices');
    await phone.click();
    await workstation.click();
    await connectedTo(page, 'Pixel 9 · 我的工作电脑');
    await open.click();
    await waitForPicker(phone);
    await checkDeviceLinks(sheet, ['Pixel 9', host.name]);
    await capture('connected');
    await checkRetainedPhone(page, mobile, capture, online => { host.online = online; publish(); });
    const detach = await openDeviceDisconnect(phone, mobile ? 'touch' : 'click');
    await capture('phone-menu');
    await detach.click();
    await connectedTo(page, host.name);
    await checkHostDisconnects(page, request, mobile, capture);
  });
}

phoneTest.describe('device picker', () => {
  const cases = [{ font: 14, transportVersion: 2 }, { font: 18, transportVersion: 1 }];
  for (const mode of ['light', 'dark'] as const) for (const { font, transportVersion } of cases) {
    phoneTest(`phone workspace scopes web history ${mode} ${font}`, async ({ page, request }, info) => {
      const reset = await request.post(`${fixtureUrl}/test/reset`, { data: { phoneChats: true, transportVersion } });
      expect(reset.ok()).toBe(true);
      const mobile = info.project.name === 'mobile';
      await page.emulateMedia({ colorScheme: mode });
      if (!mobile && font > 14) await page.setViewportSize({ width: 950, height: 780 });
      await page.addInitScript(size => localStorage.setItem('codex-switch:global-font-size', String(size)), font);
      const [spare, host, laptop] = computers();
      const phones = androidDeviceFixtures.map(item => ({ ...host, ...item }));
      let devices = [host, { ...laptop, platform: 'darwin' }, { ...spare, name: '备用电脑' }, ...phones];
      const publish = await provideComputers(page, () => devices);
      await login(page);
      await connect(page);
      await connectedTo(page, host.name);
      const capture = (label: string) => screenshot(page, info, 'web-' + info.project.name + '-' + label, 'initial');
      const open = page.getByRole('button', { name: '选择电脑', exact: true });
      const exerciseSend = mode === 'light' && font === 14;
      if (exerciseSend) await checkPhoneDrafts(page, request, capture);
      if (mobile) {
        await openChatSettings(page);
        await page.getByRole('button', { name: '切换电脑', exact: true }).click();
      } else await open.click();
      const sheet = page.locator('.chat-device-picker:visible');
      const pixel = sheet.getByRole('button', { name: '为 Pixel 9 选择操作电脑' });
      await waitForPicker(pixel);
      await capture('devices');
      if (!mobile) await checkPickerCaret(pixel, sheet.getByRole('textbox', { name: '搜索电脑或手机' }));
      await pixel.click();
      const back = sheet.getByRole('button', { name: '返回', exact: true });
      await expect(back).toBeVisible();
      await expect(sheet.getByRole('button', { name: /备用电脑 离线/ })).toBeDisabled();
      await expect(sheet.getByRole('button', { name: /选择操作电脑/ })).toHaveCount(0);
      await capture('operators');
      await back.click();
      await pixel.click();
      devices = devices.concat(Array.from({ length: 22 }, (_, index) =>
        ({ ...host, name: '工作电脑 ' + (index + 1), deviceId: 'pc-' + index })));
      publish();
      const last = sheet.getByRole('button', { name: /工作电脑 22 在线/ });
      await expect(last).toBeAttached();
      if (mobile) {
        const viewport = sheet.locator('.adaptive-sheet-content');
        await expect(async () => {
          await swipeUpList(viewport);
          await expect(last).toBeInViewport({ timeout: 500 });
        }).toPass({ timeout: 12_000 });
      } else {
        await scrollPicker(page, sheet.locator('.ant-modal-body'));
        await expect(last).toBeInViewport();
      }
      await capture('overflow');
      devices = devices.slice(0, 3 + phones.length);
      publish();
      await sheet.getByRole('button', { name: '我的工作电脑 在线' }).click();
      await connectedTo(page, 'Pixel 9 · 我的工作电脑');
      if (mobile) await capture('chat');
      await openChatList(page);
      await expect(page.getByText('Pixel 9 · 设备记录', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('随身手机 · 设备记录', { exact: true })).toHaveCount(0);
      await capture('history');
      if (mobile) {
        await page.getByText('Pixel 9 · 设备记录', { exact: true }).first().click();
        await expect(page.getByText('帮我整理今天的工作计划。').first()).toBeVisible();
        await capture('conversation');
        await open.click();
        await waitForPicker(pixel);
        await expect(pixel).toHaveAttribute('aria-pressed', 'true');
        await capture('selected');
        await sheet.getByRole('button', { name: /为 随身手机 选择操作电脑/ }).click();
        await sheet.getByRole('button', { name: '我的工作电脑 在线' }).click();
      } else {
        await page.getByRole('button', { name: /^切换主机：/ }).click();
        const menu = page.getByRole('menu', { name: '主机列表' });
        await waitForPicker(menu.getByRole('menuitem', { name: /为 随身手机 选择操作电脑/ }));
        await checkHostPickerAlignment(menu);
        await capture('host-menu');
        await scrollPicker(page, menu);
        await capture('host-last');
        await menu.getByRole('menuitem', { name: /为 随身手机 选择操作电脑/ }).click();
        const operators = page.getByRole('menu', { name: '选择操作电脑' });
        await expect(operators.getByRole('menuitemradio', { name: /备用电脑/ })).toBeDisabled();
        await capture('host-operators');
        await operators.getByRole('menuitemradio', { name: /我的工作电脑/ }).click();
      }
      await connectedTo(page, '随身手机 · 我的工作电脑');
      await openChatList(page);
      await expect(page.getByText('随身手机 · 设备记录', { exact: true }).first()).toBeVisible();
      await expect(page.getByText('Pixel 9 · 设备记录', { exact: true })).toHaveCount(0);
      await capture('second');
      if (mobile) await page.getByText('随身手机 · 设备记录', { exact: true }).first().click();
      if (exerciseSend) {
        devices = devices.filter(item => item.deviceId !== host.deviceId);
        publish();
        await expect(open).toHaveText('选择电脑，开始聊天');
        await expect(page.getByText('随身手机 · 设备记录', { exact: true })).toHaveCount(0);
        devices.unshift(host);
        publish();
        await connectedTo(page, '随身手机 · 我的工作电脑');
        await send(page, '查询手机电量');
        await settled(page);
        await capture('sent');
      }
      await open.click();
      await sheet.getByRole('button', { name: '我的工作电脑 在线' }).click();
      await connectedTo(page, host.name);
      await openChatList(page);
      await expect(page.getByText(/ · 设备记录$/)).toHaveCount(0);
      await expect(page.getByText('手机新聊天', { exact: true })).toHaveCount(0);
      await expect(page.getByText('移动端聊天体验', { exact: true }).first()).toBeVisible();
      await capture('ordinary');
      if (!mobile) {
        await page.getByRole('button', { name: /^切换主机：/ }).click();
        const menu = page.getByRole('menu', { name: '主机列表' });
        await waitForPicker(menu.getByRole('menuitem', { name: /为 随身手机 选择操作电脑/ }));
        // Removing the host above releases its original phone bindings, even when its drafts survive.
        await checkDeviceLinks(menu, exerciseSend ? ['随身手机', host.name] : ['随身手机', 'Pixel 9', host.name]);
        await capture('retained-phones');
        await page.keyboard.press('Escape');
        await checkAccountPhoneMenu(page, capture);
      }
      const { operations } = await state(request);
      // Reconnecting the same operator and switching back must never replay a pending send.
      expect(operations.filter(item => item.operation === 'start'))
        .toMatchObject(exerciseSend ? [{ phone: { deviceId: 'phone-basic', name: '随身手机' } }] : []);
      expect(operations.filter(item => item.operation === 'send'))
        .toMatchObject(exerciseSend ? [{ text: '查询手机电量' }] : []);
      const requests = operations.filter(item => item.operation === 'chatDirectory');
      expect(requests.map(item => (item.query as { phoneId?: string }).phoneId))
        .toEqual(expect.arrayContaining(['phone-adb', 'phone-basic', undefined]));
    });
  }
});

test('account management follows the computer selected in chat', async ({ page }) => {
  await provideComputers(page, computers);
  await login(page);
  await connect(page);
  await chooseLaptop(page);
  await connectedTo(page, '另一台电脑');
  await navigate(page, '账号');
  const selected = page.locator('.accounts-device-selector');
  await expect(selected).toContainText('另一台电脑');
  await navigate(page, '聊天');
  await chooseComputer(page);
  await connectedTo(page, '我的工作电脑');
  await navigate(page, '账号');
  await expect(selected).toContainText('我的工作电脑');
});

test('mobile device management opens another desktop without changing the selected chat computer',
  async ({ page, request }, info) => {
    test.skip(info.project.name !== 'mobile');
    await provideComputers(page, computers);
    await login(page);
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await navigate(page, '设备');
    await page.getByRole('button', { name: '另一台电脑 的更多操作' }).click();
    await page.getByRole('button', { name: '远程桌面', exact: true }).click();
    const desktop = page.getByRole('dialog', { name: '远程桌面', exact: true });
    await expect(desktop).toBeVisible();
    await expect.poll(async () => (await state(request)).connectedMobiles).toBe(2);
    await desktop.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(desktop).toHaveCount(0);
    await expect(page.getByRole('heading', { name: '设备管理', exact: true })).toBeVisible();
    await navigate(page, '聊天');
    await connectedTo(page, '我的工作电脑');
  });

test('desktop computer search keeps its query while refreshing and recovers after a failed refresh',
  async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The search bar belongs to the desktop picker.');
    await provideComputers(page, computers);
    await login(page);
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await page.getByRole('button', { name: '选择电脑', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '选择电脑', exact: true });
    const search = dialog.getByRole('textbox', { name: '搜索主机', exact: true });
    const refresh = dialog.getByRole('button', { name: '刷新主机列表', exact: true });
    await search.fill('另一台');
    await expect(dialog.getByRole('button', { name: '我的工作电脑 在线', exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: '另一台电脑 在线', exact: true })).toBeVisible();
    let release = () => {};
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/devices', async route => {
      await pending;
      await route.fulfill({ status: 503, json: { message: 'Fixture refresh unavailable' } });
    });
    await refresh.click();
    await expect(refresh).toBeDisabled();
    await search.fill('工作');
    await expect(dialog.getByRole('button', { name: '我的工作电脑 在线', exact: true })).toBeVisible();
    release();
    await expect(dialog.getByRole('alert')).toHaveText('暂时无法读取电脑列表，请重试。');
    await expect(refresh).toBeEnabled();
    const devices = computers().map(device => device.deviceId === COMPUTER
      ? { ...device, name: '工作电脑已更新' } : device);
    await page.route('**/devices', route => route.fulfill({ json: { devices } }));
    await refresh.click();
    await expect(dialog.getByRole('button', { name: '工作电脑已更新 在线', exact: true })).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect(search).toHaveValue('工作');
    await expect(refresh).toBeEnabled();
    await expect(refresh).toHaveText('');
    await search.fill('');
    await screenshot(page, info, 'computer-search-footer');
  });

for (const transport of ['P2P', 'Relay']) {
  test(`retains both device sessions, conversation and drafts over ${transport}`, async ({ page, request }, info) => {
    if (transport === 'Relay') await page.addInitScript(() => {
      window.RTCPeerConnection = class {
        constructor() { throw new Error('Direct transport disabled for the relay regression'); }
      } as unknown as typeof RTCPeerConnection;
    });
    await provideComputers(page, computers);
    await login(page);
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await openChatList(page);
    await page.getByRole('button', { name: '移动端聊天体验', exact: true }).click();
    await expect(page.getByText('帮我整理今天的工作计划。')).toBeVisible();
    const input = page.getByRole('textbox', { name: '聊天消息' });
    await input.fill('工作电脑的草稿');
    await chooseLaptop(page);
    await connectedTo(page, '另一台电脑');
    await expect(input).toHaveValue('');
    await input.fill('另一台电脑的草稿');
    await expect.poll(async () => (await state(request)).connectedMobiles).toBe(2);
    const connections = (await state(request)).mobileConnections;
    const lists = await operationCount(request, 'list');
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await chooseComputer(page);
      await connectedTo(page, '我的工作电脑');
      await expect(input).toHaveValue('工作电脑的草稿');
      await expect(page.getByRole('heading', { name: '移动端聊天体验', exact: true })).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: transport })).toBeVisible();
      await chooseLaptop(page);
      await connectedTo(page, '另一台电脑');
      await expect(input).toHaveValue('另一台电脑的草稿');
    }
    expect((await state(request)).mobileConnections).toBe(connections);
    expect(await operationCount(request, 'list')).toBe(lists);
    await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
    await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'start' } });
    await request.post(`${fixtureUrl}/test/sidebar`, { data: { action: 'complete' } });
    await expect.poll(async () => (await state(request)).sidebar.readState['demo-chat']?.unread).toBe(true);
    await chooseComputer(page);
    await expect(input).toHaveValue('工作电脑的草稿');
    await expect.poll(async () => (await state(request)).sidebar.readState['demo-chat']?.unread).toBe(false);
    expect((await state(request)).mobileConnections).toBe(connections);
    await screenshot(page, info, `retained-devices-${transport}`);
  });
}

test('releases removed device sessions and closes every connection on logout', async ({ page, request }) => {
  let devices = computers();
  const publish = await provideComputers(page, () => devices);
  await login(page);
  await connect(page);
  await connectedTo(page, '我的工作电脑');
  await chooseLaptop(page);
  await connectedTo(page, '另一台电脑');
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(2);
  devices = devices.filter(device => device.deviceId !== COMPUTER);
  publish();
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(1);
  devices = computers();
  publish();
  await chooseComputer(page);
  await connectedTo(page, '我的工作电脑');
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(2);
  await navigate(page, '设置');
  await page.getByRole('button', { name: '退出登录', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: '退出登录', exact: true }).click();
  await expect.poll(async () => (await state(request)).connectedMobiles).toBe(0);
});

test('remembers the first successful connection and restores a manually chosen computer after reload',
  async ({ page }) => {
    await provideComputers(page, computers);
    await login(page);
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await expect.poll(() => rememberedComputer(page)).toBe(COMPUTER);
    await chooseLaptop(page);
    await connectedTo(page, '另一台电脑');
    await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
    await page.reload();
    await connect(page);
    await connectedTo(page, '另一台电脑');
    await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
  });

for (const unavailable of ['offline', 'removed'] as const) {
  test(`connects to the first online computer when the remembered computer is ${unavailable}`, async ({ page }) => {
    let devices = computers();
    await provideComputers(page, () => devices);
    await login(page);
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await chooseLaptop(page);
    await connectedTo(page, '另一台电脑');
    await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
    devices = unavailable === 'removed' ? devices.filter((device) => device.deviceId !== LAPTOP)
      : devices.map((device) => ({ ...device, online: device.deviceId === COMPUTER }));
    await page.reload();
    await connect(page);
    await connectedTo(page, '我的工作电脑');
    await expect.poll(() => rememberedComputer(page)).toBe(COMPUTER);
  });
}

test('keeps the remembered computer when no computers are online and restores it when available', async ({ page }) => {
  let devices = computers();
  await provideComputers(page, () => devices);
  await login(page);
  await connect(page);
  await connectedTo(page, '我的工作电脑');
  await chooseLaptop(page);
  await connectedTo(page, '另一台电脑');
  await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
  devices = devices.map((device) => ({ ...device, online: false }));
  await page.reload();
  await connect(page);
  await expect(page.getByRole('button', { name: '选择电脑', exact: true })).toHaveText('选择电脑，开始聊天');
  expect(await rememberedComputer(page)).toBe(LAPTOP);
  devices = computers();
  await page.reload();
  await connect(page);
  await connectedTo(page, '另一台电脑');
});

test('only updates the remembered computer after a successful connection', async ({ page }) => {
  let rejectConnection = true;
  await provideComputers(page, computers);
  await page.routeWebSocket('**/device-chat', (socket) => {
    if (!rejectConnection) { socket.connectToServer(); return; }
    socket.onMessage(() => socket.close({ code: 4004, reason: 'Unavailable test computer' }));
  });
  await login(page);
  await connect(page);
  await expect(page.getByRole('status')).toHaveText('连接未完成');
  expect(await rememberedComputer(page)).toBeNull();
  rejectConnection = false;
  await connectedTo(page, '我的工作电脑');
  await expect.poll(() => rememberedComputer(page)).toBe(COMPUTER);
  rejectConnection = true;
  await chooseLaptop(page);
  await expect(page.getByRole('status')).toHaveText('连接未完成');
  expect(await rememberedComputer(page)).toBe(COMPUTER);
  rejectConnection = false;
  await page.reload();
  await connect(page);
  await connectedTo(page, '我的工作电脑');
});

test('keeps computer preferences separate for each account', async ({ page }) => {
  await provideComputers(page, computers);
  await login(page);
  await connect(page);
  await connectedTo(page, '我的工作电脑');
  await chooseLaptop(page);
  await connectedTo(page, '另一台电脑');
  await expect.poll(() => rememberedComputer(page)).toBe(LAPTOP);
  await page.evaluate(() => {
    const key = 'codex-switch.web.session.v1';
    const session = JSON.parse(localStorage.getItem(key) ?? '{}');
    localStorage.setItem(key, JSON.stringify({ ...session, email: 'another@example.test' }));
  });
  await page.reload();
  await connect(page);
  await connectedTo(page, '我的工作电脑');
  await expect.poll(() => rememberedComputer(page)).toBe(COMPUTER);
  const preferences = await page.evaluate((prefix) => Object.keys(localStorage)
    .filter((key) => key.startsWith(prefix)).map((key) => localStorage.getItem(key)), STORAGE_PREFIX);
  expect(preferences.sort()).toEqual([COMPUTER, LAPTOP].sort());
});
