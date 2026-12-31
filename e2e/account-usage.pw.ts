import { expect, test, type APIRequestContext } from '@playwright/test';
import { navigate } from './chat-helpers';

const fixture = 'http://127.0.0.1:1491';
const FIXTURE_READ_RETRIES = 2;
type Operation = { deviceId: string; accountId: string; action: string };
const operations = async (request: APIRequestContext): Promise<Operation[]> =>
  (await request.get(`${fixture}/test/usage`, { maxRetries: FIXTURE_READ_RETRIES })).json();

test.beforeEach(async ({ page, request }) => {
  await request.post(`${fixture}/test/reset`);
  await page.goto('./');
  await page.getByRole('textbox', { name: '邮箱', exact: true }).fill('review@example.test');
  await page.getByRole('textbox', { name: '密码', exact: true }).fill('local-review');
  await page.getByRole('button', { name: '登录并查看' }).click();
  await page.getByRole('button', { name: '同意并登录' }).click();
  await expect(page.locator('.app-shell')).toBeVisible();
  await expect(page.getByText('欢迎回来', { exact: true })).toBeHidden();
  await navigate(page, '账号');
  await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeEnabled();
  expect(await operations(request)).toHaveLength(0);
});

test('loads cached usage on login and session restore without refreshing the PC', async ({ page, request }) => {
  await expect(page.locator('.account-row-meter b').first()).toHaveText('57%');
  const updatedAt = page.locator('.accounts-updated');
  await expect(updatedAt).not.toContainText('未刷新');
  const cachedTime = await updatedAt.innerText();
  await page.reload();
  await navigate(page, '账号');
  await expect(page.locator('.account-row-meter b').first()).toHaveText('57%');
  await expect(updatedAt).toHaveText(cachedTime);
  await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeEnabled();
  expect(await operations(request)).toHaveLength(0);
});

test('restores a session without cached usage without refreshing the PC', async ({ page, request }) => {
  await request.post(`${fixture}/test/push-usage`, { data: { remainingPercent: null } });
  await page.reload();
  await navigate(page, '账号');
  await expect(page.locator('.account-row-meter b')).toHaveText(['--', '--', '--', '--']);
  await expect(page.locator('.accounts-updated')).toContainText('未刷新');
  await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeEnabled();
  expect(await operations(request)).toHaveLength(0);
});

test('sends the configured interval once and renders pushed usage without periodic requests', async ({ page, request }, info) => {
  const reads: string[] = [];
  const pendingReads: string[] = [];
  await page.route('**/api/v1/account/webhooks', async route => {
    if (route.request().postDataJSON()?.action !== 'pending') return route.fallback();
    pendingReads.push(route.request().url());
    await route.fulfill({ json: { pending: 0 } });
  });
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    if (['/sync/accounts/web-summary', '/auth/me', '/devices', '/devices/providers', '/api/mailbox/unread']
      .includes(path)) reads.push(path);
  });
  await page.clock.install();
  await page.evaluate(() => localStorage.setItem('codex-switch.web.refresh-minutes.v1', '2'));
  await page.reload();
  await navigate(page, '账号');
  await expect(page.locator('.account-row-meter b').first()).toHaveText('57%');
  await expect.poll(async () => (await request.get(`${fixture}/test/subscription`)).json())
    .toMatchObject({ usageRefreshSeconds: 120 });
  await expect.poll(() => pendingReads.length).toBeGreaterThan(0);
  const initialPending = pendingReads.length;
  for (let index = 0; index < 6; index++) await page.clock.fastForward(25_000);
  expect(await operations(request)).toHaveLength(0);
  await request.post(`${fixture}/test/push-usage`, { data: { remainingPercent: 64 } });
  await expect(page.locator('.account-row-meter b').first()).toHaveText('64%');
  expect(await operations(request)).toHaveLength(0);
  expect(reads).toEqual([]);
  expect(pendingReads).toHaveLength(initialPending);
  await page.screenshot({ path: info.outputPath('pushed-account-usage.png') });
});

test('refreshes all and individual usage on the PC without calling server usage APIs', async ({ page, request }, info) => {
  let serverUsageCalls = 0;
  await page.route('**/sync/accounts/*/usage', route => { serverUsageCalls++; return route.abort(); });
  await page.getByRole('button', { name: '批量刷新用量' }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(4);
  await expect(page.locator('.account-row-meter b').first()).toHaveText('64%');
  expect((await operations(request)).every(item => item.deviceId === 'sample-pc' && item.action === 'refresh')).toBe(true);
  const banner = page.locator('.accounts-overview');
  const background = await banner.evaluate(node => getComputedStyle(node).backgroundImage);
  if ((page.viewportSize()?.width ?? 0) <= 860) {
    expect(background).toBe('none');
    await expect(page.locator('.account-switch').first()).toBeHidden();
  } else {
    expect(background).toContain('linear-gradient');
    await expect(page.locator('.account-switch').first()).toBeVisible();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('account-overview.png') });
  await page.locator('.account-row-main').first().click();
  await page.getByRole('button', { name: '刷新账号用量', exact: true }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(5);
  expect((await operations(request)).at(-1)?.accountId).toBe('account-0');
  expect(serverUsageCalls).toBe(0);
});

test('uses the chat computer and falls back to the first online computer when it goes offline', async ({ page, request }) => {
  const { devices } = await (await request.get(`${fixture}/devices`)).json();
  const second = { ...devices[0], deviceId: 'second-pc', name: '第二台电脑' };
  await request.post(`${fixture}/test/devices`, { data: [devices[1], devices[0], second] });
  await navigate(page, '聊天');
  await page.getByRole('button', { name: '选择电脑', exact: true }).click();
  await page.getByRole('button', { name: '第二台电脑 在线', exact: true }).click();
  await expect(page.locator('.chat-connection-name:visible')).toHaveText('第二台电脑');
  await navigate(page, '账号');
  await page.getByRole('button', { name: '批量刷新用量' }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(4);
  expect((await operations(request)).every(item => item.deviceId === 'second-pc')).toBe(true);
  await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeEnabled();
  await request.post(`${fixture}/test/usage`, { data: {} });
  await request.post(`${fixture}/test/devices`, { data: [devices[1], devices[0], { ...second, online: false }] });
  await page.getByRole('button', { name: '消耗额度', exact: true }).click();
  await expect(page.locator('.quota-consumption-notice')).toContainText('我的工作电脑');
  await page.getByRole('button', { name: '消耗所选 4 个账号', exact: true }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(4);
  expect((await operations(request)).every(item => item.deviceId === 'sample-pc' && item.action === 'consume')).toBe(true);
  await expect(page.locator('.account-row-meter b').first()).toHaveText('42%');
});

test('confirms selected accounts, keeps partial results, and does not repeat consumption', async ({ page, request }, info) => {
  await request.post(`${fixture}/test/usage`, { data: { failure: 'account-1', refreshFailure: 'account-2' } });
  await page.getByRole('button', { name: '消耗额度', exact: true }).click();
  await expect(page.locator('.quota-consumption-notice')).toContainText('此操作会产生真实用量');
  expect((await operations(request)).length).toBe(0);
  await page.getByRole('checkbox', { name: '取消全选' }).click();
  await expect(page.getByRole('button', { name: '请先选择账号' })).toBeDisabled();
  const checkboxes = page.locator('.quota-consumption-list').getByRole('checkbox');
  for (const index of [0, 1, 2]) await checkboxes.nth(index).click();
  await page.screenshot({ path: info.outputPath('quota-selection.png') });
  expect(await page.locator('.quota-consumption-notice').evaluate(node => node.getBoundingClientRect().width))
    .toBeLessThanOrEqual(400);
  await page.getByRole('button', { name: '消耗所选 3 个账号' }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(3);
  await expect(page.locator('.quota-consumption')).toBeHidden();
  await expect(page.locator('.account-row-meter b').first()).toHaveText('42%');
  await expect(page.locator('.account-row').nth(1)).toContainText('电脑未确认额度消耗完成');
  await expect(page.locator('.account-row').nth(2)).toContainText('额度已消耗，但用量刷新失败');
  await page.getByRole('button', { name: '批量刷新用量' }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(7);
  expect((await operations(request)).filter(item => item.action === 'consume')).toHaveLength(3);
});

test('keeps navigation responsive and prevents overlapping PC operations', async ({ page, request }) => {
  await request.post(`${fixture}/test/usage`, { data: { delay: 2500 } });
  await page.getByRole('button', { name: '批量刷新用量' }).click();
  await expect.poll(async () => (await operations(request)).length).toBe(4);
  await expect(page.getByRole('button', { name: '批量刷新用量' })).toBeDisabled();
  await expect(page.getByRole('button', { name: '消耗额度', exact: true })).toBeDisabled();
  await navigate(page, '设置');
  await page.getByRole('button', { name: /关于 Remote AI/ }).click();
  await expect(page.getByText('Web 浏览器')).toBeVisible();
  expect(await operations(request)).toHaveLength(4);
});

test('reports unavailable computers without issuing quota commands', async ({ page, request }) => {
  const { devices } = await (await request.get(`${fixture}/devices`)).json();
  await request.post(`${fixture}/test/devices`, { data: devices.map((device: object) => ({ ...device, online: false })) });
  await page.getByRole('button', { name: '消耗额度', exact: true }).click();
  await expect(page.getByText('暂无在线电脑，请先在电脑上打开 Remote AI。', { exact: true })).toBeVisible();
  expect(await operations(request)).toHaveLength(0);
  await request.post(`${fixture}/test/devices`, { data: [{ ...devices[0], capabilities: [] }] });
  await page.getByRole('button', { name: '批量刷新用量' }).click();
  await expect(page.getByText('请先更新电脑上的 Remote AI，再操作账号用量。', { exact: true })).toBeVisible();
  expect(await operations(request)).toHaveLength(0);
});

test('groups phone account actions by task and keeps the account cards compact', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 860, 'Phone account overview');
  const insets = await page.locator('.page-body.accounts-page').evaluate(node => {
    const style = getComputedStyle(node);
    return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
  });
  expect(insets).toEqual(['20px', '16px', '34px', '16px']);
  await expect(page.locator('.accounts-compact header .official-account-add')).toContainText('添加账户');
  await expect(page.locator('.accounts-totals > span')).toHaveText(['4 个账号', '1 台在线设备']);
  await expect(page.locator('.accounts-summary .accounts-updated')).toHaveText(/\d{2}:\d{2} 更新/);
  await expect(page.locator('.account-default-source').first()).toBeHidden();
  const controls = page.locator('.accounts-controls button');
  await expect(controls).toHaveText(['我的工作电脑', '消耗额度', '批量刷新用量']);
  const rows = await controls.evaluateAll(items => items.map(item => Math.round(item.getBoundingClientRect().top)));
  expect(new Set(rows).size).toBe(1);
  const tracks = await page.locator('.account-row-meter .quota-track').evaluateAll(items =>
    items.map(item => Math.round(item.getBoundingClientRect().right)));
  expect(new Set(tracks).size).toBe(1);
  const firstCard = page.locator('.account-row').first();
  const bounds = await firstCard.boundingBox();
  expect(bounds?.x).toBe(16);
  expect(bounds?.y).toBeLessThan(160);
  expect(bounds?.height).toBeLessThan(120);
  await controls.first().click();
  await page.getByRole('option', { name: '我的工作电脑' }).click();
  await expect(controls.first()).toHaveAttribute('aria-expanded', 'false');
});

test('keeps long words intact in phone usage actions', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) > 860, 'Phone account overview');
  const labels = page.locator('.accounts-controls .adm-button > span > span');
  for (const language of ['en', 'ru']) {
    await page.evaluate(value => {
      const key = 'codex-switch.web.language.v1';
      localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
    }, language);
    await expect(labels.first()).toContainText(language === 'en' ? 'Consume' : 'Израсходовать');
    const split = await labels.evaluateAll(items => items.flatMap(item => {
      const text = item.firstChild!;
      return Array.from(text.textContent!.matchAll(/\S+/g)).filter(match => {
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        return range.getClientRects().length > 1;
      }).map(match => match[0]);
    }));
    expect(split).toEqual([]);
  }
});

test('keeps both manual usage actions inside their buttons as text grows', async ({ page }, info) => {
  const actions = page.locator('.accounts-overview-actions').getByRole('button');
  await expect(actions).toHaveCount(2);
  const mobile = (page.viewportSize()?.width ?? 0) <= 860;
  for (const size of mobile ? [14, 19, 24] : [14]) {
    await page.evaluate(value => {
      localStorage.setItem('codex-switch:global-font-size', String(value));
      window.dispatchEvent(new Event('storage'));
    }, size);
    await expect.poll(() => page.evaluate(() =>
      Number(getComputedStyle(document.documentElement).getPropertyValue('--app-font-scale')))).toBeCloseTo(size / 14);
    const fits = await actions.evaluateAll(buttons => buttons.map(button => {
      const box = button.getBoundingClientRect();
      return [button.querySelector('svg'), button.querySelector('span > span')].every(item => {
        if (!item) return false;
        const rect = item.getBoundingClientRect();
        return rect.width > 0 && rect.left >= box.left && rect.right <= box.right &&
          rect.top >= box.top && rect.bottom <= box.bottom && item.scrollWidth <= item.clientWidth + 1;
      });
    }));
    expect(fits).toEqual([true, true]);
    if (mobile) {
      const overview = page.locator('.accounts-compact');
      expect(await overview.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
      const labels = overview.locator('.accounts-totals > span, .accounts-overview-actions button > span > span');
      const singleLine = await labels.evaluateAll(items => items.map(item => {
        const line = parseFloat(getComputedStyle(item).lineHeight);
        const icon = item.querySelector('svg')?.getBoundingClientRect().height ?? 0;
        return item.getBoundingClientRect().height <= Math.max(line, icon) + 1;
      }));
      expect(singleLine).toEqual([true, true, true, true]);
      const selector = await overview.getByRole('combobox').boundingBox();
      const consume = await actions.first().boundingBox();
      if (size > 14) expect(selector!.y + selector!.height).toBeLessThan(consume!.y);
      await expect(overview.getByRole('button', { name: '显示账号邮箱' })).toBeInViewport();
    }
    await page.screenshot({ path: info.outputPath(`account-actions-${size}.png`), animations: 'disabled' });
  }
});
