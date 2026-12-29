import { expect, test, type Page } from '@playwright/test';
import { navigate } from './chat-helpers';
import { testText } from '../../../scripts/i18n-fixture.mjs';
import { testBrowserLaunchOptions } from '../../../scripts/test-browser.mjs';
import { desktopDiscoveryEntries, webDiscoveryEntries } from '../src/discovery/tools';

async function pullToSyncCodes(page: Page) {
  const bounds = (await page.locator('.verification-page').boundingBox())!;
  const start = { x: bounds.x + bounds.width / 2, y: bounds.y + 100 };
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let step = 1; step <= 10; step++) {
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove',
        touchPoints: [{ x: start.x, y: start.y + step * 23 }] });
    }
    await expect(page.getByText(testText('client.app.releaseToSync'), { exact: true })).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await touch.detach(); }
}

async function closeSheet(page: Page) {
  const back = page.getByRole('button', { name: '返回上一层', exact: true });
  if (await back.isVisible()) await back.click();
  else await page.locator('.ant-modal-close:visible, .sheet-close[aria-label="关闭"]:visible').click();
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  for (const selector of ['.adaptive-sheet-content', '.account-details', '.verification-card',
    '.device-bottom-sheet .ant-drawer-body']) {
    const fits = await page.locator(selector).evaluateAll(nodes =>
      nodes.every(node => node.scrollWidth <= node.clientWidth + 1));
    expect(fits).toBe(true);
  }
}

async function openDeviceModel(page: Page) {
  await page.locator('.device-card').filter({ hasText: '我的工作电脑' }).locator('.device-card-main').click();
  const modelAction = page.getByRole('button', { name: '切换模型', exact: true });
  if (await page.locator('.device-menu-trigger').count() === 0) {
    await modelAction.click();
    // Wait for the action sheet to release focus before interacting with the model drawer.
    await expect(page.locator('.device-bottom-sheet .device-action')).toHaveCount(0);
    await expect(page.getByRole('group', { name: '切换目标' })).toBeInViewport({ ratio: 1 });
  }
}

test.beforeEach(async ({ page, request }) => {
  await request.post('http://127.0.0.1:1491/test/reset');
  await page.goto('./');
  await page.getByRole('textbox', { name: '邮箱', exact: true }).fill('review@example.test');
  await page.getByRole('textbox', { name: '密码', exact: true }).fill('local-review');
  await page.getByRole('button', { name: '登录并查看' }).click();
  await page.getByRole('button', { name: '同意并登录' }).click();
  await expect(page.locator('.app-shell')).toBeVisible();
  await expect(page.getByText('欢迎回来', { exact: true })).toBeVisible();
  await expect(page.getByText('欢迎回来', { exact: true })).toBeHidden();
});

test('revokes unattended access only after confirmation and keeps the prompt compact', async ({ page }, info) => {
  let requests = 0;
  await page.route('**/devices/sample-pc/service-credential', async route => {
    expect(route.request().method()).toBe('DELETE');
    requests += 1;
    await route.fulfill({ status: 204 });
  });
  await navigate(page, '设备');
  const openPrompt = async () => {
    await page.getByRole('button', { name: '我的工作电脑 的更多操作' }).click();
    await page.getByRole('menuitem', { name: '撤销无人值守授权' })
      .or(page.getByRole('button', { name: '撤销无人值守授权', exact: true })).click();
    await expect(page.getByText('撤销无人值守授权？', { exact: true })).toBeVisible();
    await expect(page.getByRole('menu')).toBeHidden();
  };
  await openPrompt();
  const width = await page.locator('.adm-dialog-body').evaluate(element => element.getBoundingClientRect().width);
  expect(width).toBeLessThanOrEqual(400);
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('revoke-unattended.png') });
  await page.getByRole('button', { name: '取消', exact: true }).click();
  expect(requests).toBe(0);
  await openPrompt();
  await page.getByRole('button', { name: '撤销授权', exact: true }).click();
  await expect(page.getByText('无人值守授权已撤销', { exact: true })).toBeVisible();
  expect(requests).toBe(1);
});

test('account overview, private details, 2FA, and nested sheets', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await navigate(page, '账号');
  await expect(page.locator('.account-row')).toHaveCount(4);
  await expect(page.locator('.account-row').first()).not.toContainText('alex@example.test');
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('accounts.png') });
  await page.getByRole('button', { name: '显示账号邮箱' }).click();
  await expect(page.locator('.account-row').first()).toContainText('alex@example.test');
  await page.getByRole('button', { name: 'alex@example.test 的账号信息' }).click();
  await expect(page.getByRole('button', { name: '复制当前验证码', exact: true })).toHaveText(/\d{6}/);
  await expect(page.locator('.account-info-row').filter({ hasText: '到期时间' })).toContainText('2027-10-01');
  await page.screenshot({ path: info.outputPath('account-details-top.png') });
  await expect(page.locator('.account-info-row').filter({ hasText: '密码' })).not.toContainText('sample-password');
  await page.getByRole('button', { name: '显示密码', exact: true }).click();
  await expect(page.locator('.account-info-row').filter({ hasText: '密码' })).toContainText('sample-password');
  await page.getByRole('button', { name: '隐藏密码', exact: true }).click();
  await page.screenshot({ path: info.outputPath('account-details.png') });
  await page.getByRole('button', { name: '查看完整备注' }).click();
  await expect(page.locator('.account-full-note')).toContainText('完整内容');
  await closeSheet(page);
  await page.getByRole('button', { name: '查看重置卡详情' }).click();
  await expect(page.locator('.reset-credit-summary')).toContainText('1 张');
  await page.getByRole('button', { name: '使用重置卡', exact: true }).click();
  await expect(page.getByText('确认使用重置卡？')).toBeVisible();
  await page.getByText('取消', { exact: true }).click();
  await expect(page.locator('.reset-credit-summary')).toContainText('1 张');
  await closeSheet(page);
  await page.getByRole('button', { name: '编辑账号信息' }).click();
  await expect(page.getByRole('button', { name: '保存账号信息' })).toBeVisible();
  await closeSheet(page);
  await expect(page.getByRole('button', { name: '复制当前验证码', exact: true })).toBeVisible();
  await noOverflow(page);
  expect(errors).toEqual([]);
});

test('2FA search, sorting, eight digits, editing and failed clipboard', async ({ page }, info) => {
  await navigate(page, '发现');
  const navigation = page.locator(info.project.name === 'desktop' ? '.desktop-sidebar nav' : '.mobile-tabbar');
  await expect(navigation.getByText('设备', { exact: true })).toHaveCount(0);
  await expect(navigation.getByText('2FA', { exact: true })).toHaveCount(0);
  const tools = info.project.name === 'desktop' ? desktopDiscoveryEntries
    : webDiscoveryEntries.filter(entry => entry.page !== 'browser');
  await expect(page.locator('.discovery-row')).toHaveText(tools.map(entry => testText(entry.label)));
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('discover.png') });
  const devices = testText(info.project.name === 'desktop'
    ? 'client.app.devices' : 'client.discovery.devicesAndRemoteDesktop');
  await page.locator('.discovery-list').getByRole('button', { name: devices, exact: true }).click();
  await expect(page.locator('.devices-page')).toBeVisible();
  await page.getByRole('button', { name: '返回发现', exact: true }).click();
  await expect(page.getByRole('heading', { name: '发现', exact: true })).toBeVisible();
  await navigate(page, '2FA');
  if (info.project.name === 'desktop') await expect(navigation.locator('.active')).toHaveText('发现');
  else await expect(navigation.getByRole('tab', { selected: true })).toHaveAccessibleName('发现');
  await page.getByRole('button', { name: '返回发现', exact: true }).click();
  await expect(page.getByRole('heading', { name: '发现', exact: true })).toBeVisible();
  await navigate(page, '2FA');
  if (info.project.name === 'desktop') {
    await page.getByRole('button', { name: '同步 2FA 密钥', exact: true }).click();
  } else await pullToSyncCodes(page);
  await expect(page.locator('.verification-card')).toHaveCount(3);
  await expect(page.getByRole('button', { name: '复制 AWS 验证码', exact: true })).toContainText(/\d{4} \d{4}/);
  await page.getByRole('textbox', { name: '搜索服务名称或账号' }).fill('review-1');
  await expect(page.locator('.verification-card')).toHaveCount(1);
  await expect(page.locator('.verification-card h2')).toHaveText('OpenAI');
  await page.getByRole('textbox', { name: '搜索服务名称或账号' }).fill('missing');
  await expect(page.getByText('没有找到匹配的账号')).toBeVisible();
  await page.getByRole('textbox', { name: '搜索服务名称或账号' }).fill('');
  await page.getByRole('button', { name: '验证码排序' }).click();
  await page.getByRole('menuitem', { name: '按服务名称' }).click();
  await expect(page.locator('.verification-card h2').first()).toHaveText('AWS');
  await page.getByRole('heading', { name: '2FA 验证码' }).click();
  await expect(page.getByText('已获取云端 2FA 密钥', { exact: true })).toBeHidden();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('totp.png') });
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async () => { throw new Error('denied'); } },
    });
    const exec = document.execCommand.bind(document);
    document.execCommand = (command, ...args) => command === 'copy' ? false : exec(command, ...args);
  });
  await page.getByRole('button', { name: '复制 AWS 验证码', exact: true }).click();
  await expect(page.getByText('复制失败，请重试')).toBeVisible();
  await page.getByRole('button', { name: '管理 AWS 的 2FA 密钥' }).click();
  await page.getByRole('menuitem', { name: '编辑密钥' }).click();
  await expect(page.getByRole('textbox', { name: '服务名称', exact: true })).toHaveValue('AWS');
  await expect(page.getByRole('button', { name: testText('client.totpBinding.official') })).toBeVisible();
  await page.getByRole('button', { name: /^保\s*存$/ }).click();
  await expect(page.getByRole('textbox', { name: '服务名称', exact: true })).toBeHidden();
  await expect(page.getByRole('button', { name: '复制 AWS 验证码', exact: true })).toContainText(/\d{4} \d{4}/);
});

async function addPendingKey(page: Page, mobile: boolean, secret: string) {
  await navigate(page, '2FA');
  if (mobile) await page.locator('.verification-add').click();
  await page.getByText(testText('client.app.addManually'), { exact: true }).filter({ visible: true }).click();
  await page.getByRole('button', { name: testText('client.totpBinding.official') }).click();
  await page.locator('#totp-account').fill('fixture@example.test');
  await page.locator('#totp-secret').fill(secret);
  await page.getByRole('button', { name: /^保\s*存$/ }).click();
  await expect(page.getByText(testText('client.totpBinding.pending'), { exact: true })).toBeVisible();
}

async function expectBindingDecision(page: Page, bound: boolean) {
  await expect(page.locator('.verification-card')).toHaveCount(1);
  const badge = page.locator('.verification-binding');
  if (bound) await expect(badge).toHaveText(testText('client.totpBinding.bound'));
  else await expect(badge).toHaveCount(0);
  await expect(page.getByText(testText('client.totpBinding.title'), { exact: true })).toHaveCount(0);
}

for (const fallback of ['unknown_topic', 'unreachable']) {
  test(`manual OAuth status on ${fallback} servers only checks on request`, async ({ page, request }, info) => {
    await navigate(page, '账号');
    const setup = 'http://127.0.0.1:1491/test/oauth';
    await request.post(setup, { data: { fallback } });
    const status = async () => (await request.get(setup)).json();
    await page.clock.install();
    await page.locator('.official-account-add').click();
    await page.getByRole('menuitem', { name: 'Codex', exact: true }).click();
    await page.getByText(testText('client.app.chatgptAuthorization'), { exact: true }).click();
    const check = page.getByRole('button', { name: testText('client.accounts.refreshStatus'), exact: true });
    await expect(page.locator('.oauth-code-value')).toHaveText('TEST-ONLY');
    if (fallback === 'unreachable') {
      await expect.poll(status).toMatchObject({ subscriptions: 1 });
      await page.clock.fastForward(16_000);
    }
    await expect(check).toBeVisible();
    await expect(page.locator('.oauth-import-panel p')).toHaveText(testText('client.app.waitingForAuthorization'));
    if (fallback === 'unreachable') await page.evaluate(() => {
      localStorage.setItem('codex-switch:global-font-size', '20');
      window.dispatchEvent(new Event('codex-switch:gui-appearance-changed'));
    });
    await noOverflow(page);
    for (let i = 0; i < 6; i++) await page.clock.fastForward(25_000);
    expect(await status()).toEqual({ fallback, subscriptions: 1, checks: 0 });
    await check.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath('oauth-manual.png'), animations: 'disabled' });
    const pending = page.waitForResponse('**/sync/accounts/oauth/test/poll');
    await check.click();
    expect(await (await pending).json()).toEqual({ status: 'pending' });
    await expect(check).toBeEnabled();
    await page.clock.fastForward(15_000);
    expect(await status()).toMatchObject({ checks: 1 });
    await check.click();
    await expect(page.locator('.oauth-code-value')).toHaveCount(0);
    await expect(page.locator('.account-row-meter')).toHaveCount(5);
    expect(await status()).toEqual({ fallback, subscriptions: 1, checks: 2 });
  });
}

for (const bind of [true, false]) {
  const decision = bind ? 'bind' : 'keep separate';
  test(`2FA after ChatGPT authorization remembers “${decision}” across reloads`, async ({ page, request }, info) => {
    const mobile = info.project.name !== 'desktop';
    let polls = 0;
    let writes = 0;
    let reads = 0;
    page.on('request', req => {
      if (req.url().endsWith('/sync/accounts/oauth/test/poll')) polls++;
      if (req.method() === 'GET' && req.url().endsWith('/new-codex/details')) reads++;
      if (req.method() === 'PATCH' && req.url().endsWith('/details')) writes++;
    });
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    const initial = await page.evaluate(() => performance.timeOrigin);
    await addPendingKey(page, mobile, secret);
    await navigate(page, '账号');
    await page.locator('.official-account-add').click();
    await page.getByRole('menuitem', { name: 'Codex', exact: true }).click();
    await page.getByText(testText('client.app.chatgptAuthorization'), { exact: true }).click();
    await expect(page.locator('.oauth-code-value')).toHaveText('TEST-ONLY');
    const title = page.getByText(testText('client.totpBinding.title'), { exact: true });
    await expect(title).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.oauth-code-value')).toHaveCount(0);
    expect(writes).toBe(0);
    const name = testText(bind ? 'client.totpBinding.confirm' : 'client.totpBinding.keep');
    await page.getByRole('button', { name, exact: true }).click();
    await expect(title).toHaveCount(0);
    await navigate(page, mobile ? '发现' : '2FA');
    await expectBindingDecision(page, bind);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(initial);

    const previousReads = reads;
    const refreshed = page.waitForEvent('websocket', socket => socket.url().endsWith('/api/v1/client-updates'));
    await page.reload();
    await refreshed;
    await navigate(page, '2FA');
    await expectBindingDecision(page, bind);
    if (!bind) expect(reads).toBe(previousReads);
    expect(polls).toBe(0);
    expect(writes).toBe(bind ? 1 : 0);
    const details = await request.get('http://127.0.0.1:1491/sync/accounts/new-codex/details');
    expect(await details.json()).toMatchObject({
      email: 'fixture@example.test', note: 'Original', expiresAt: '2030-01-01',
      privateDetails: { alias: 'Example', password: 'demo', phoneNumber: '123', totpSecret: bind ? secret : '' },
    });
  });
}

const caretTest = test.extend({ launchOptions: testBrowserLaunchOptions({
  args: ['--enable-caret-browsing', '--blink-settings=caretBrowsingEnabled=true'],
}) });
caretTest('settings search filters desktop rows and leaves phone settings intact', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop');
  await navigate(page, '设置');
  const search = page.locator('.desktop-topbar').getByRole('searchbox');
  const rows = page.locator('.settings-page .settings-row:visible');
  const capture = (state: string) => page.screenshot({
    path: info.outputPath(`web-desktop-${state}.png`), animations: 'disabled', caret: 'initial',
  });
  await expect(search).toBeVisible();
  await expect(search).not.toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await expect(rows.first()).toHaveCSS('caret-color', 'rgba(0, 0, 0, 0)');
  await capture('light');
  const total = await rows.count();
  await search.fill('  字号  ');
  await expect(rows).toHaveCount(1);
  await capture('light-match');
  await rows.first().click();
  await expect(page.getByRole('slider')).toBeVisible();
  await closeSheet(page);
  await search.press('Escape');
  await expect(rows).toHaveCount(total);
  await search.fill('语言');
  await page.locator('.settings-page .interface-language-select').click();
  await page.getByRole('option', { name: 'English', exact: true }).click();
  await expect(search).toHaveAttribute('placeholder', 'Search setting names or keywords');
  await search.fill('FONT size');
  await expect(rows).toHaveText([/Global font size/]);
  await search.press('Escape');
  await page.locator('.settings-page .interface-language-select').click();
  await page.getByRole('option', { name: '简体中文', exact: true }).click();
  await page.setViewportSize({ width: 930, height: 800 });
  await page.evaluate(() => {
    localStorage.setItem('codex-switch:global-font-size', '20');
    window.dispatchEvent(new Event('codex-switch:gui-appearance-changed'));
  });
  await page.getByText('暗黑', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await noOverflow(page);
  await capture('dark-narrow');
  await search.fill('刷新 用量');
  await expect(rows).toHaveText([/自动刷新用量/]);
  await capture('dark-match');
  await search.fill('not-a-setting-777');
  await expect(page.getByText('未找到相关配置')).toBeVisible();
  await capture('dark-empty');
  await page.locator('.desktop-topbar').getByRole('button', { name: '清除搜索' }).click();
  await expect(rows).toHaveCount(total);
  await search.fill('无法匹配');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(search).toHaveCount(0);
  await expect(page.getByRole('button', { name: /自动刷新用量/ })).toBeVisible();
});

test('grouped settings, persisted interval, shared sync and about', async ({ page }, info) => {
  const totpLabel = testText(info.project.name === 'desktop'
    ? 'client.app.2faKeys' : 'client.settings.twoFactorKeyCloudSync');
  await navigate(page, '设置');
  await page.screenshot({ path: info.outputPath('settings.png') });
  await page.getByRole('button', { name: /自动刷新用量/ }).click();
  await page.getByRole('textbox', { name: '刷新间隔（分钟）' }).fill('0');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('1 到 1440');
  await page.getByRole('textbox', { name: '刷新间隔（分钟）' }).fill('15');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page.getByRole('button', { name: /自动刷新用量/ })).toContainText('15 分钟');
  await page.getByRole('button', { name: `${totpLabel} ${testText('client.settings.off')}`, exact: true }).click();
  await page.getByRole('switch', { name: '云端同步' }).click();
  await closeSheet(page);
  await expect(page.getByRole('button', { name: `${totpLabel} ${testText('client.settings.on')}`, exact: true }))
    .toBeVisible();
  await page.getByRole('button', { name: /关于 Remote AI/ }).click();
  await expect(page.getByText('Web 浏览器')).toBeVisible();
  await expect(page.locator('.settings-link')).toHaveAttribute('href', 'https://github.com/piperhex/remoteai-web');
  await expect(page.locator('.adm-toast-main')).toBeHidden();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('about.png') });
  await page.getByRole('button', { name: '返回设置' }).click();
  await page.getByRole('button', { name: '修改密码', exact: true }).click();
  await page.getByRole('textbox', { name: '新密码', exact: true }).fill('draft-password');
  await closeSheet(page);
  await page.getByRole('button', { name: '修改密码', exact: true }).click();
  await expect(page.getByRole('textbox', { name: '新密码', exact: true })).toHaveValue('');
  await closeSheet(page);
  await navigate(page, '2FA');
  await expect(page.locator('.verification-card')).toHaveCount(3);
  await page.reload();
  await navigate(page, '设置');
  await expect(page.getByRole('button', { name: /自动刷新用量/ })).toContainText('15 分钟');
});

test('slow refresh stays responsive and only one refresh runs', async ({ page }) => {
  await navigate(page, '账号');
  let calls = 0;
  let release: () => void = () => undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/sync/accounts/web-summary', async route => {
    calls += 1;
    await pending;
    await route.continue();
  });
  try {
    await page.getByRole('button', { name: '批量刷新用量' }).click();
    await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeDisabled();
    await navigate(page, '设置');
    await page.getByRole('button', { name: /关于 Remote AI/ }).click();
    await expect(page.getByText('Web 浏览器')).toBeVisible();
    expect(calls).toBe(1);
  } finally { release(); }
});

test('device model targets keep their selections separate', async ({ page }, info) => {
  await navigate(page, '设备');
  const open = () => openDeviceModel(page);
  await open();
  await expect(page.getByRole('button', { name: '代理接口模型', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /alex@example.test 官方模型/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /工作分组 同时启用/ })).toBeVisible();
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  await expect(page.getByRole('group', { name: '切换目标' })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: /studio@example.test 官方模型/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /工作分组 同时启用/ })).toHaveCount(0);
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('gui-model-switch.png'), animations: 'disabled' });
  const guiRequest = page.waitForRequest('**/devices/sample-pc/gui-provider');
  await page.getByRole('button', { name: /测试 Provider test-model/ }).click();
  expect((await guiRequest).postDataJSON()).toEqual({ providerId: 'provider-1' });
  await expect(page.getByText('Codex GUI 模型已切换', { exact: true })).toBeVisible();
  await open();
  await expect(page.getByRole('button', { name: /alex@example.test 官方模型/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  await expect(page.getByRole('button', { name: /测试 Provider test-model/ })).toBeDisabled();
  const accountRequest = page.waitForRequest('**/devices/sample-pc/gui-account');
  await page.getByRole('button', { name: /studio@example.test 官方模型/ }).click();
  expect((await accountRequest).postDataJSON()).toEqual({ accountId: 'account-1' });
  await open();
  const proxyRequest = page.waitForRequest('**/devices/sample-pc/provider');
  await page.getByRole('button', { name: /测试 Provider test-model/ }).click();
  await proxyRequest;
  await open();
  await expect(page.getByRole('button', { name: /测试 Provider test-model/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  await expect(page.getByRole('button', { name: /studio@example.test 官方模型/ })).toBeDisabled();
});

test('pending GUI switch prevents duplicate actions and a failure preserves the selection', async ({ page }) => {
  await navigate(page, '设备');
  await openDeviceModel(page);
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  let calls = 0;
  let release: () => void = () => undefined;
  const pending = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/devices/sample-pc/gui-provider', async route => {
    calls += 1;
    await pending;
    await route.fulfill({ status: 409, json: { message: '此账户已不可用，请重新选择。' } });
  });
  try {
    await page.getByRole('button', { name: /测试 Provider test-model/ }).click();
    await expect(page.getByRole('button', { name: '代理接口模型', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: /alex@example.test 官方模型/ })).toBeDisabled();
    await expect(page.getByText('切换中', { exact: true })).toBeVisible();
    expect(calls).toBe(1);
    await noOverflow(page);
  } finally { release(); }
  await expect(page.getByText('此账户已不可用，请重新选择。', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /测试 Provider test-model/ })).toBeEnabled();
  await expect(page.getByRole('button', { name: /studio@example.test 官方模型/ })).toBeDisabled();
});

test('aggregate selections keep GUI and proxy targets independent', async ({ page }, info) => {
  await navigate(page, '设备');
  const open = () => openDeviceModel(page);
  await open();
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  const guiRequest = page.waitForRequest('**/devices/sample-pc/gui-aggregate');
  await page.getByRole('button', { name: /聚合测试 public-model/ }).click();
  expect((await guiRequest).postDataJSON()).toEqual({ aggregateId: 'route-1' });
  await open();
  await expect(page.getByRole('button', { name: /alex@example.test 官方模型/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).click();
  await expect(page.getByRole('button', { name: /聚合测试 public-model/ })).toBeDisabled();
  await page.getByRole('button', { name: '代理接口模型', exact: true }).click();
  const proxyRequest = page.waitForRequest('**/devices/sample-pc/aggregate');
  await page.getByRole('button', { name: /聚合测试 public-model/ }).click();
  expect((await proxyRequest).postDataJSON()).toEqual({ aggregateId: 'route-1' });
  await open();
  await expect(page.getByRole('button', { name: /聚合测试 public-model/ })).toBeDisabled();
  await page.getByRole('button', { name: /聚合测试 public-model/ }).scrollIntoViewIfNeeded();
  await expect(page.getByText('代理接口模型已切换', { exact: true })).toBeHidden();
  await noOverflow(page);
  await page.screenshot({ path: info.outputPath('aggregate-model-selection.png'), animations: 'disabled' });
});

test('mobile device cards open actions before the model drawer', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop');
  if (info.project.name === 'narrow') {
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  }
  await navigate(page, '设备');
  const trigger = page.getByRole('button', { name: '我的工作电脑 的更多操作' });
  const modelAction = page.getByRole('button', { name: '切换模型', exact: true });
  await expect(page.locator('.device-menu-trigger')).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('device-cards.png'), animations: 'disabled' });
  await trigger.tap();
  await expect(modelAction).toBeEnabled();
  await expect(page.getByRole('button', { name: '代理接口模型', exact: true })).toBeHidden();
  await page.screenshot({ path: info.outputPath('device-actions.png'), animations: 'disabled' });
  await modelAction.tap();
  await expect(page.getByRole('button', { name: '代理接口模型', exact: true })).toBeVisible();
  await expect(modelAction).toBeHidden();
  await page.screenshot({ path: info.outputPath('device-model-proxy.png'), animations: 'disabled' });
  await page.getByRole('button', { name: 'Codex GUI 模型', exact: true }).tap();
  await expect(page.getByRole('group', { name: '切换目标' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('device-model-gui.png'), animations: 'disabled' });
  await page.getByRole('button', { name: '返回上一层', exact: true }).tap();
  await expect(modelAction).toBeVisible();
  await page.getByRole('button', { name: '关闭', exact: true }).tap();
  await page.getByRole('button', { name: '备用电脑 的更多操作' }).tap();
  await expect(modelAction).toBeDisabled();
  await expect(page.getByRole('button', { name: '删除设备', exact: true })).toBeEnabled();
  await page.screenshot({ path: info.outputPath('device-actions-offline.png'), animations: 'disabled' });
});
