import { expect, test, type Locator } from '@playwright/test';
import { connect, fixtureUrl, login, navigate, operationCount, screenshot, state } from './chat-helpers';
import { testText } from '../../../scripts/i18n-fixture.mjs';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { computers, devicePicker, provideComputers } from './chat-device-fixture';
import { openDeviceDisconnect, waitForPicker } from '../../../shared/testing/phonePicker.mts';
import { mockDiscoverySshStore } from './discovery-ssh-store';

// Starting both the host and Web Vite fixtures from cold caches can take longer than a warm navigation.
test.use({ navigationTimeout: 90_000, launchOptions: testBrowserLaunchOptions({
  args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
  ignoreDefaultArgs: ['--hide-scrollbars'],
}) });

async function waitForSshSheet(item: Locator) {
  await waitForPicker(item);
  // The mobile spring updates transforms directly and can outlive CSS transitions.
  await expect.poll(() => item.evaluate(element =>
    Math.abs(element.closest('.ssh-discovery-sheet')!.getBoundingClientRect().bottom - innerHeight))).toBeLessThan(1);
}

async function swipeToLast(list: Locator) {
  const page = list.page();
  const bounds = await list.evaluate(el => ({ overflow: el.scrollHeight > el.clientHeight,
    width: getComputedStyle(el, '::-webkit-scrollbar').width,
    inset: el.closest('.ssh-discovery-sheet')!.getBoundingClientRect().right - el.getBoundingClientRect().right }));
  expect(bounds).toEqual({ overflow: true, width: '8px', inset: 0 });
  // Lift the finger at rest so the next tap is not consumed by inertial scrolling.
  const rect = (await list.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  try {
    const point = (phase: number) => ({ x: rect.x + rect.width / 2, y: rect.y + rect.height * (0.85 - 0.7 * phase) });
    for (let swipe = 0; swipe < 10; swipe++) {
      if (await list.evaluate(el => el.scrollHeight - el.clientHeight - el.scrollTop <= 1)) break;
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] });
      for (let step = 1; step <= 8; step++) {
        await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(step / 8)] });
      }
      await page.waitForTimeout(180);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  } finally { await touch.detach(); }
  await expect(list.getByRole('button').last()).toBeInViewport({ ratio: 1 });
}

test('desktop sidebar opens saved SSH sessions independently of the chat terminal', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop', 'Desktop sidebar');
  await request.post(fixtureUrl + '/test/reset');
  const store = await mockDiscoverySshStore(page, [{ id: 'dev', name: '开发服务器', host: 'dev.example.test',
    port: 22, username: 'dev', auth: 'password', revision: 1, fingerprint: 'SHA256:fixture' }]);
  store.secrets.set('dev', { password: 'fixture-password' });
  await provideComputers(page, computers);
  await login(page); await connect(page);
  const nav = page.locator('.desktop-sidebar nav');
  await nav.getByRole('button', { name: 'SSH', exact: true }).click();
  const workspace = page.getByRole('region', { name: 'SSH', exact: true });
  await expect(workspace.locator('.ssh-profile-card')).toBeEnabled({ timeout: 25_000 });
  await screenshot(page, info, 'web-desktop-ssh-sidebar');
  await workspace.locator('.ssh-profile-card').click();
  const picker = page.getByRole('menu', { name: testText('client.settings.chooseAComputer') });
  await expect(picker).toBeVisible();
  await expect(page.locator('.ant-dropdown:visible')).not.toHaveClass(/-(?:appear|enter)(?:\s|$|-)/);
  await screenshot(page, info, 'web-desktop-ssh-device-picker');
  const otherComputer = { name: '另一台电脑 Windows 在线', exact: true };
  await picker.getByRole('menuitem', otherComputer).click();
  await expect(workspace.getByRole('tab').locator('small')).toHaveText('另一台电脑 Windows', { timeout: 25_000 });
  await expect(workspace.locator('.xterm-rows:visible')).toContainText('SSH ready');
  await expect(workspace.locator('.sshw-files:visible')).toBeVisible();
  await expect(workspace.getByRole('alert').filter({ hasText: 'plugin:event|listen' })).toHaveCount(0);
  // Older connected computers can keep serving a terminal without reporting host metrics.
  await expect(workspace.locator('.sshm-status')).toHaveText(testText('client.conversationWorkspace.unavailable'));
  const rail = workspace.locator('.sshw-rail');
  const divider = rail.getByRole('separator', { name: testText('client.ssh.files'), exact: true });
  await divider.hover();
  const width = await rail.evaluate(element => element.clientWidth);
  const bounds = await divider.boundingBox();
  if (!bounds) throw new Error('Missing SSH sidebar divider');
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2 + 100, bounds.y + bounds.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => rail.evaluate(element => element.clientWidth)).toBe(width + 100);
  await screenshot(page, info, 'web-desktop-ssh-resized');
  await workspace.locator('.sshw-switch').getByRole('button', { name: '已保存的连接' }).click();
  await expect(workspace.locator('.ssh-profile-card')).toBeVisible();
  await screenshot(page, info, 'web-desktop-ssh-connected');
  await workspace.locator('.ssh-profile-card').click({ button: 'right' });
  const items = page.getByRole('menuitem');
  await expect(items).toHaveText(['引用到 Agent Hub', '编辑', '移除']);
  await page.getByRole('menuitem', { name: '编辑', exact: true }).click();
  const editor = page.getByRole('dialog');
  await expect(editor.getByLabel('IP 或主机名', { exact: true })).toHaveValue('dev.example.test');
  await editor.getByRole('button', { name: '取消', exact: true }).click();
  await workspace.getByRole('button', { name: '终端连接选项' }).click();
  await expect(items.first()).toHaveText('新建 SSH 连接');
  await expect(items.nth(1)).toContainText('开发服务器');
  await expect(page.locator('.ant-dropdown:visible')).not.toHaveClass(/-(?:appear|enter)(?:\s|$|-)/);
  await screenshot(page, info, 'web-desktop-ssh-session-menu');
  await items.nth(1).click();
  const secondComputer = page.getByRole('menuitem', otherComputer);
  await secondComputer.click({ trial: true });
  await expect(secondComputer).toBeInViewport({ ratio: 1 });
  await screenshot(page, info, 'web-desktop-ssh-session-computers');
  await items.first().click();
  await expect(editor.getByLabel('IP 或主机名', { exact: true })).toHaveValue('');
  await editor.getByRole('button', { name: '取消', exact: true }).click();
  await navigate(page, '聊天');
  await expect(page.getByRole('button', { name: '选择电脑', exact: true })).toContainText('我的工作电脑');
  await nav.getByRole('button', { name: 'SSH', exact: true }).click();
  await expect(workspace.locator('.xterm-rows:visible')).toContainText('SSH ready');
  await workspace.getByRole('button', { name: '关闭终端 1', exact: true }).click();
  await expect(workspace.getByRole('tab')).toHaveCount(0);
  expect(await operationCount(request, 'guiTerminalOpen')).toBe(0);
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(1);

  // A finished SSH launch must not automatically reopen a host released from the Agent Hub picker.
  await navigate(page, '聊天');
  const { open, workstation, other } = devicePicker(page);
  await open.click();
  const clients = () => state(request).then(result => result.connectedMobiles);
  await expect.poll(clients).toBe(2);
  await (await openDeviceDisconnect(other, 'click')).click();
  await expect.poll(clients).toBe(1);
  await expect(other).toHaveAttribute('data-device-link', 'false');
  await expect(workstation).toHaveAttribute('data-device-link', 'true');
});

test('mobile Discover chooses a computer per SSH launch and keeps chat', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'mobile', 'Mobile discovery entry');
  await request.post(`${fixtureUrl}/test/reset`);
  const profiles = Array.from({ length: 12 }, (_, index) => ({
    id: `saved-${index}`, name: index ? `备份服务器 ${index}` : '开发服务器', host: `server-${index}.test`,
    port: 22, username: 'dev', auth: 'password', fingerprint: 'SHA256:fixture', revision: 1,
  }));
  let mode = 'saved';
  let credentials = 0;
  await provideComputers(page, computers);
  await page.route('**/sync/ssh-profiles**', async route => {
    if (route.request().url().endsWith('/credentials')) {
      credentials++;
      await route.fulfill({ json: { credentials: { password: 'fixture-password' } } }); return;
    }
    await route.fulfill(mode === 'error' ? { status: 503, json: { message: 'client.ssh.loadFailed' } }
      : { json: mode === 'empty' ? [] : profiles });
  });
  await login(page); await connect(page);
  const draft = page.getByRole('textbox', { name: '聊天消息' });
  await draft.fill('保留聊天草稿');
  await navigate(page, '发现');
  await screenshot(page, info, 'web-mobile-light-discover');
  await page.locator('.discovery-list').getByRole('button', { name: 'SSH', exact: true }).click();
  const list = page.locator('.discovery-ssh-page');
  await expect(list.locator('.discovery-ssh-connection')).toHaveCount(12);
  await expect(list.locator('.discovery-ssh-connection').first()).toBeEnabled();
  await expect(list.getByRole('heading', { name: 'SSH', exact: true })).toBeVisible();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#ededed');
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', {
    key: 'codex-switch.web.theme.v1', newValue: 'light',
  })));
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#ededed');
  await expect(list.locator('.discovery-ssh-device')).toHaveCount(0);
  await screenshot(page, info, 'web-mobile-light-ssh-list');
  await list.getByRole('button', { name: /备份服务器 11 / }).scrollIntoViewIfNeeded();
  await expect(list.getByRole('button', { name: /备份服务器 11 / })).toBeInViewport();
  const profile = list.getByRole('button', { name: /开发服务器 / });
  await profile.tap();
  const picker = page.getByRole('dialog', { name: '选择设备' });
  const other = picker.getByRole('button', { name: '另一台电脑 在线' });
  await waitForSshSheet(other);
  await expect(picker.getByRole('button', { name: '离线电脑 离线' })).toBeDisabled();
  await screenshot(page, info, 'web-mobile-light-ssh-picker', 'initial');
  await page.touchscreen.tap(12, 20);
  await expect(picker).toBeHidden();
  expect(credentials).toBe(0);
  expect(await operationCount(request, 'guiTerminalSshProbe')).toBe(0);
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(0);
  await profile.tap();
  await other.tap();
  const terminal = page.getByRole('dialog', { name: '远程终端', exact: true });
  await expect(terminal).toBeVisible({ timeout: 25_000 });
  await expect(terminal.locator('.chat-terminal-device')).toHaveText('另一台电脑');
  await expect(terminal.locator('.xterm-rows')).toContainText('SSH ready');
  expect(await operationCount(request, 'guiTerminalOpen')).toBe(0);
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(1);
  await page.locator('.xterm-helper-textarea').fill('echo discovery');
  await expect.poll(async () => (await state(request)).operations.filter(op => op.operation === 'guiTerminalWrite')
    .map(op => op.data).join('')).toContain('echo discovery');
  await screenshot(page, info, 'web-mobile-light-ssh-terminal');
  await terminal.getByRole('button', { name: '收起终端', exact: true }).click();
  await expect(terminal).toBeHidden();
  const previous = list.getByRole('button', { name: /终端.*另一台电脑/ });
  await previous.click();
  await terminal.getByRole('button', { name: '终端连接选项' }).tap();
  const saved = page.getByRole('dialog', { name: '已保存的连接' });
  const fromTerminal = saved.getByRole('button', { name: '开发服务器' });
  await waitForSshSheet(fromTerminal);
  await screenshot(page, info, 'web-mobile-light-ssh-terminal-menu', 'initial');
  await fromTerminal.tap();
  await waitForSshSheet(other);
  await screenshot(page, info, 'web-mobile-light-ssh-terminal-picker', 'initial');
  expect(credentials).toBe(1);
  await picker.getByRole('button', { name: '我的工作电脑 在线' }).click();
  // The outgoing drawer can still be in the accessibility tree during the closing animation.
  await expect(terminal.locator('.chat-terminal-device')).toHaveText(['我的工作电脑']);
  await expect(terminal.locator('.xterm-rows:visible')).toContainText('SSH ready');
  await terminal.getByRole('button', { name: '收起终端', exact: true }).click();
  await expect(terminal).toBeHidden();
  await expect(list.locator('.discovery-ssh-terminal')).toHaveCount(2);
  await previous.click();
  await expect(terminal.locator('.chat-terminal-device')).toHaveText('另一台电脑');
  await terminal.getByRole('button', { name: '收起终端', exact: true }).click();
  await expect(terminal).toBeHidden();
  expect(await operationCount(request, 'guiTerminalOpen')).toBe(0);
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(2);
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', {
    key: 'codex-switch.web.theme.v1', newValue: 'dark',
  })));
  await screenshot(page, info, 'web-mobile-dark-ssh-list');
  mode = 'empty'; await list.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(list.getByText('还没有保存的连接', { exact: true })).toBeVisible();
  await screenshot(page, info, 'web-mobile-dark-ssh-empty');
  mode = 'error'; await list.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(list.getByRole('alert')).toBeVisible();
  await screenshot(page, info, 'web-mobile-dark-ssh-error');
  mode = 'saved'; await list.getByRole('button', { name: '刷新', exact: true }).click();
  await expect(list.locator('.discovery-ssh-connection')).toHaveCount(12);
  await list.getByRole('button', { name: '返回发现', exact: true }).click();
  await expect(page.locator('.discovery-list')).toBeVisible();
  await navigate(page, '聊天'); await expect(draft).toHaveValue('保留聊天草稿');
});

test('saved connections stay visible without a computer and copy switches offline', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'mobile', 'Mobile discovery entry');
  await request.post(`${fixtureUrl}/test/reset`);
  await page.setViewportSize({ width: 360, height: 740 });
  let entries: ReturnType<typeof computers> = [];
  await provideComputers(page, () => entries);
  const store = await mockDiscoverySshStore(page, [{ id: 'offline',
    name: '已保存的服务器', host: 'saved.test', port: 22, username: 'dev', auth: 'password', revision: 1 }]);
  await login(page); await navigate(page, '发现');
  await page.locator('.discovery-list').getByRole('button', { name: 'SSH', exact: true }).click();
  const list = page.locator('.discovery-ssh-page');
  await expect(list.getByRole('button', { name: /已保存的服务器 / })).toBeEnabled();
  await list.getByRole('button', { name: '新建', exact: true }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('连接名称（可选）', { exact: true }).fill('新建服务器');
  await editor.getByLabel('IP 或主机名', { exact: true }).fill('new.test');
  await editor.getByLabel('用户名', { exact: true }).fill('dev');
  await screenshot(page, info, 'web-mobile-360-light-ssh-create');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(list.locator('.discovery-ssh-connection')).toHaveCount(2);
  expect(store.profiles.find(value => value.host === 'new.test')?.username).toBe('dev');
  await list.getByRole('button', { name: '编辑 新建服务器', exact: true }).click();
  await editor.getByLabel('连接名称（可选）', { exact: true }).fill('重命名服务器');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toBeHidden();
  await expect(list.getByRole('button', { name: '编辑 重命名服务器', exact: true })).toBeVisible();
  await page.context().setOffline(true);
  for (const language of ['en', 'ja', 'ru', 'zh']) {
    await page.evaluate(value => {
      localStorage.setItem('codex-switch.web.language.v1', value);
      window.dispatchEvent(new StorageEvent('storage', { key: 'codex-switch.web.language.v1' }));
    }, language);
    await expect(list.getByText(testText('client.discovery.sshComputerHint', {}, language))).toBeVisible();
    await expect(list.getByRole('button', { name: testText('client.ssh.editConnection',
      { name: '重命名服务器' }, language), exact: true })).toBeVisible();
  }
  await list.getByRole('button', { name: /已保存的服务器 / }).click();
  const picker = page.locator('.ssh-device-picker');
  await waitForSshSheet(picker.getByText(testText('client.app.signInWithTheSameAccountOnYourComputerTo')));
  await screenshot(page, info, 'web-mobile-360-light-ssh-offline');
  await page.context().setOffline(false);
  entries = computers();
  await picker.getByRole('button', { name: '刷新设备列表' }).tap();
  await expect(picker.getByRole('button', { name: '另一台电脑 在线' })).toBeEnabled();
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(0);
  await picker.getByRole('button', { name: testText('client.projectBrowser.close'), exact: true }).click();
  await list.getByRole('button', { name: '返回发现', exact: true }).click();
  await expect(page.locator('.discovery-list')).toBeVisible();
});

test('mobile Discover edits credentials safely and keeps failed saves retryable', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'mobile', 'Mobile discovery editor');
  await request.post(`${fixtureUrl}/test/reset`);
  const store = await mockDiscoverySshStore(page, ['password', 'key'].map(auth => ({
    id: auth, name: auth === 'password' ? '密码服务器' : '私钥服务器', host: `${auth}.test`, port: 22,
    username: 'dev', auth: auth as 'password' | 'key', revision: 1, fingerprint: 'SHA256:fixture',
  })));
  store.secrets.set('password', { password: 'fixture-password' });
  store.secrets.set('key', { privateKey: 'fixture-key', passphrase: 'fixture-passphrase' });
  await login(page); await connect(page); await navigate(page, '发现');
  await page.locator('.discovery-list').getByRole('button', { name: 'SSH', exact: true }).click();
  const list = page.locator('.discovery-ssh-page');
  const editor = page.getByRole('dialog');
  await list.getByRole('button', { name: '编辑 密码服务器', exact: true }).click();
  await expect(editor.getByLabel('IP 或主机名', { exact: true })).toHaveValue('password.test');
  await expect(editor.getByLabel('密码', { exact: true })).toHaveValue('');
  await editor.getByLabel('连接名称（可选）', { exact: true }).fill('取消的修改');
  await editor.getByRole('button', { name: '取消', exact: true }).click();
  expect(store.writes).toHaveLength(0);
  await list.getByRole('button', { name: '编辑 密码服务器', exact: true }).click();
  await editor.getByLabel('连接名称（可选）', { exact: true }).fill('更新的密码服务器');
  await screenshot(page, info, 'web-mobile-light-ssh-edit');
  store.failSave = true;
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor.getByRole('alert')).toContainText('连接配置未能保存到账号');
  const alertBox = await editor.getByRole('alert').boundingBox();
  const actionBox = await editor.locator('.ssh-dialog-actions').boundingBox();
  expect(alertBox).toBeTruthy(); expect(actionBox).toBeTruthy();
  expect(alertBox!.y + alertBox!.height).toBeLessThanOrEqual(actionBox!.y);
  await expect(editor.getByLabel('连接名称（可选）', { exact: true })).toHaveValue('更新的密码服务器');
  await screenshot(page, info, 'web-mobile-light-ssh-save-error');
  store.failSave = false;
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toBeHidden();
  expect(store.writes[0].credentials).toBeUndefined();
  expect(store.secrets.get('password')).toEqual({ password: 'fixture-password' });
  await page.evaluate(() => window.dispatchEvent(new StorageEvent('storage', {
    key: 'codex-switch.web.theme.v1', newValue: 'dark',
  })));
  await list.getByRole('button', { name: '编辑 私钥服务器', exact: true }).click();
  await expect(editor.getByLabel('私钥', { exact: true })).toHaveValue('');
  await editor.getByLabel('连接名称（可选）', { exact: true }).fill('更新的私钥服务器');
  await screenshot(page, info, 'web-mobile-dark-ssh-edit-key');
  await editor.getByRole('button', { name: '保存', exact: true }).click();
  await expect(editor).toBeHidden();
  expect(store.writes[1].credentials).toBeUndefined();
  expect(store.secrets.get('key')).toEqual({ privateKey: 'fixture-key', passphrase: 'fixture-passphrase' });
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(0);
  for (const name of ['更新的密码服务器', '更新的私钥服务器']) {
    await list.locator('.discovery-ssh-connection').filter({ hasText: name }).click();
    await page.locator('.ssh-device-list button:enabled').first().click();
    const terminal = page.getByRole('dialog', { name: '远程终端', exact: true });
    await expect(terminal.locator('.xterm-rows:visible')).toContainText('SSH ready');
    await terminal.getByRole('button', { name: '收起终端', exact: true }).click();
  }
  expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(2);
  await screenshot(page, info, 'web-mobile-dark-ssh-updated-list');
});

for (const mode of ['light', 'dark']) for (const font of [14, 18]) {
  test(`mobile SSH devices, search, refresh and overflow (${mode}, ${font}px)`, async ({ page, request }, info) => {
    test.skip(info.project.name !== 'mobile');
    await request.post(`${fixtureUrl}/test/reset`);
    await page.setViewportSize({ width: 360, height: 740 });
    await page.addInitScript(({ mode, font }) => {
      localStorage.setItem('codex-switch:global-font-size', String(font));
      localStorage.setItem('codex-switch.web.theme.v1', mode);
    }, { mode, font });
    const store = await mockDiscoverySshStore(page, [{ id: 'ssh', name: '开发服务器', host: 'server.test',
      port: 22, username: 'dev', auth: 'password', revision: 1, fingerprint: 'SHA256:fixture' }]);
    store.secrets.set('ssh', { password: 'fixture-password' });
    let entries = computers().map(device => device.deviceId === 'laptop'
      ? { ...device, platform: 'darwin', ipAddress: '192.0.2.24' } : device);
    await provideComputers(page, () => entries);
    await login(page); await connect(page); await navigate(page, '发现');
    await page.locator('.discovery-list').getByRole('button', { name: 'SSH', exact: true }).tap();
    await page.locator('.discovery-ssh-connection').tap();
    const picker = page.locator('.ssh-device-picker');
    const list = picker.locator('.ssh-device-list');
    const names = list.locator('strong');
    await waitForSshSheet(names.first());
    await expect(names).toHaveText(['我的工作电脑', '另一台电脑', '离线电脑']);
    expect(await list.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    const field = picker.getByRole('textbox');
    await expect(list.getByRole('button').first()).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    await expect(field).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
    const capture = (state: string) => screenshot(page, info, `web-mobile-${mode}-${font}-ssh-${state}`, 'initial');
    await capture('devices');
    await field.fill('not-in-list');
    await expect(list.getByText(testText('client.workspaceSettings.noMatchingComputers'))).toBeVisible();
    await field.fill('192.0.2.24');
    await expect(names).toHaveText(['另一台电脑']);
    await expect(list.getByRole('button')).toHaveAccessibleDescription('macOS · 192.0.2.24');
    await field.fill('另一台');
    await expect(names).toHaveText(['另一台电脑']);
    await capture('search');
    await field.clear();
    entries = [...entries, ...Array.from({ length: 20 }, (_, i) => ({
      ...entries[1], deviceId: 'test-' + i, name: '测试电脑 ' + (i + 1), platform: 'Linux',
    }))];
    await picker.getByRole('button', { name: '刷新设备列表' }).tap();
    await expect(names).toHaveCount(23);
    await swipeToLast(list);
    await capture('last');
    await picker.locator('.sheet-close').tap();
    await expect(picker).toBeHidden();
    expect(store.writes).toHaveLength(0);
    expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(0);

    await page.locator('.discovery-ssh-connection').tap();
    await picker.getByRole('button', { name: '我的工作电脑 在线' }).tap();
    const terminal = page.getByRole('dialog', { name: '远程终端', exact: true });
    await expect(terminal.locator('.xterm-rows')).toContainText('SSH ready');
    await terminal.getByRole('button', { name: '终端连接选项' }).tap();
    const menu = page.locator('.ssh-profile-picker');
    const profiles = menu.locator('.discovery-ssh-menu-list');
    await waitForSshSheet(profiles.getByRole('button', { name: '开发服务器' }));
    expect(await profiles.evaluate(el => el.scrollHeight <= el.clientHeight)).toBe(true);
    await capture('short-menu');
    store.profiles.push(...Array.from({ length: 14 }, (_, i) => ({
      ...store.profiles[0], id: 'backup-' + i, name: '备份服务器 ' + (i + 1),
    })));
    await profiles.getByRole('button', { name: '刷新', exact: true }).tap();
    await expect(profiles.getByRole('button', { name: '备份服务器 14' })).toBeVisible();
    await expect.poll(() => profiles.evaluate(el => el.clientHeight / innerHeight)).toBeGreaterThan(0.5);
    await swipeToLast(profiles);
    await capture('menu-last');
    await menu.locator('.sheet-close').tap();
    await expect(menu).toBeHidden();
    await expect(terminal.locator('.chat-terminal-device')).toHaveText('我的工作电脑');
    expect(await operationCount(request, 'guiTerminalOpen')).toBe(0);
    expect(await operationCount(request, 'guiTerminalSshOpen')).toBe(1);
  });
}
