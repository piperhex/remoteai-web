import { expect, test } from '@playwright/test';
import { testText } from '../../../scripts/i18n-fixture.mjs';
import { swipeUpList } from './chat-device-fixture';
import { login, navigate, screenshot } from './chat-helpers';
import { clientUpdatesFixture } from './client-updates-fixture';

test.beforeEach(async ({ page }) => {
  // The first navigation can include a cold Vite transform of the standalone Web workspace.
  page.setDefaultNavigationTimeout(90_000);
  await login(page);
  await navigate(page, '发现');
});

test('only list activations report one click and navigation works on legacy servers', async ({ page }, info) => {
  const mobile = info.project.name === 'mobile';
  const clicks: unknown[] = [];
  await page.route('**/api/v1/discovery/clicks', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.continue();
    expect(request.method()).toBe('POST');
    expect(Boolean(request.headers().authorization)).toBe(true);
    clicks.push(request.postDataJSON());
    await route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' } });
  });
  const gallery = page.locator('.discovery-page:visible');
  const card = gallery.getByRole('button', { name: '2FA', exact: true });
  const back = page.getByRole('button', { name: '返回发现', exact: true });
  if (!mobile) {
    const group = gallery.getByRole('group', { name: '2FA', exact: true });
    await group.locator('button[aria-pressed]').click();
    await page.locator('.desktop-sidebar nav').getByRole('button', { name: '2FA', exact: true }).click();
    await back.click();
    await card.click({ button: 'right' });
    await page.getByRole('menuitem').filter({ hasText: '从侧栏移除' }).click();
  }
  expect(clicks).toEqual([]);
  await screenshot(page, info, mobile ? 'web-phone-list' : 'web-desktop-list');
  const event = { card: 'totp', platform: mobile ? 'web-mobile' : 'web-desktop' };
  for (let count = 1; count <= 2; count++) {
    if (mobile) await card.tap();
    else await card.press('Enter');
    await expect(back).toBeVisible();
    await expect.poll(() => clicks).toEqual(Array(count).fill(event));
    if (count === 1) await screenshot(page, info, mobile ? 'web-phone-totp' : 'web-desktop-totp');
    await back.click();
    await expect(card).toBeVisible();
  }
  expect(clicks).toEqual([event, event]);
});

test('only a computer can start a tablet display from Discover', async ({ page }, info) => {
  const gallery = page.locator('.discovery-page:visible');
  const entry = gallery.getByRole('button', { name: '平板副屏', exact: true });
  await expect(gallery).toBeVisible();
  if (info.project.name === 'mobile') {
    await expect(entry).toHaveCount(0);
    return;
  }
  await entry.click();
  const controls = page.locator('.tablet-display');
  await expect(controls.getByRole('heading', { name: '平板副屏', exact: true })).toBeVisible();
  // Keep the same gutters on a wide screen and in a short window with a vertical scrollbar.
  for (const [width, height] of [[2048, 1104], [940, 360]]) {
    await page.setViewportSize({ width, height });
    const edges = await controls.evaluate(root => {
      const page = root.getBoundingClientRect();
      return Array.from(root.querySelectorAll('.td-content > *'), block => {
        const rect = block.getBoundingClientRect();
        return [rect.left - page.left, page.right - rect.right];
      });
    });
    expect(edges, `viewport ${width}px`).toEqual([[16, 16], [16, 16]]);
  }
  await controls.getByRole('button', { name: '返回发现', exact: true }).click();
  await expect(entry).toBeVisible();
});

test('Discover adapts the number of entries per row to the viewport', async ({ page }, info) => {
  const cards = page.locator('.discovery-list:visible .discovery-row');
  await expect(cards.first()).toBeVisible();
  const sizes = info.project.name === 'mobile' ? [[320, 2], [390, 2], [860, 2]]
    : [[861, 4], [1279, 4], [1280, 5], [1599, 5], [1600, 6], [1920, 6]];
  for (const [width, columns] of sizes) {
    await page.setViewportSize({ width, height: 900 });
    const firstRow = await cards.evaluateAll(items => {
      const tops = items.map(item => item.getBoundingClientRect().top);
      return tops.filter(top => top === tops[0]).length;
    });
    expect(firstRow, `viewport ${width}px`).toBe(columns);
  }
});

for (const theme of ['light', 'dark']) for (const fontSize of [14, 18]) {
  test(`Discover phone cards fit and scroll in ${theme} at ${fontSize}px`, async ({ page, isMobile }, info) => {
    test.skip(!isMobile, 'Phone layout only.');
    await page.setViewportSize({ width: 393, height: 810 });
    await page.evaluate(({ theme, fontSize }) => {
      localStorage.setItem('codex-switch:global-font-size', String(fontSize));
      window.dispatchEvent(new StorageEvent('storage', { key: 'codex-switch.web.theme.v1', newValue: theme }));
    }, { theme, fontSize });
    const list = page.locator('.discovery-list');
    const cards = list.getByRole('button');
    const name = `web-phone-${theme}-${fontSize}`;
    await expect(list.locator('.discovery-chevron')).toHaveCount(0);
    await expect(list.locator('.discovery-label')).toHaveText([
      '在线交流', '下载管理', '2FA', '邮箱', '笔记', '表格', '思维导图', '画板', '端口映射', '端口管理',
      '设备&远程桌面', '文件浏览', 'Webhook', 'PPT', 'SSH', 'Token 汇总',
    ]);
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate(el => el.scrollHeight === el.clientHeight)).toBe(true);
    await screenshot(page, info, name, 'initial');
    await list.getByRole('button', { name: '设备&远程桌面', exact: true }).tap();
    await expect(page.getByRole('heading', { name: '设备管理', exact: true })).toBeVisible();
    await screenshot(page, info, name + '-devices', 'initial');
    await page.getByRole('button', { name: '返回发现', exact: true }).tap();
    await expect(list.locator('.discovery-devices')).toHaveAccessibleName('设备&远程桌面');
    await page.setViewportSize({ width: 320, height: 600 });
    await expect(cards.last()).not.toBeInViewport();
    const layout = await cards.evaluateAll(items => items.map(item => {
      const card = item.getBoundingClientRect();
      const icon = item.querySelector('svg')!.getBoundingClientRect();
      const label = item.querySelector('.discovery-label')!;
      const text = label.getBoundingClientRect();
      return [card.width, icon.left - card.left, icon.width, text.left - icon.right,
        label.scrollWidth <= label.clientWidth, label.scrollHeight <= label.clientHeight, card.height >= 70,
        text.top >= card.top && text.bottom <= card.bottom];
    }));
    for (const metrics of layout) expect(metrics).toEqual([layout[0][0], 16, 32, 10, true, true, true, true]);
    expect(await list.evaluate(el => [el.getBoundingClientRect().right, el.scrollWidth === el.clientWidth,
      getComputedStyle(el, '::-webkit-scrollbar').width])).toEqual([320, true, '8px']);
    await screenshot(page, info, name + '-narrow', 'initial');
    await swipeUpList(list);
    if (await list.evaluate(el => el.scrollTop + el.clientHeight < el.scrollHeight)) await swipeUpList(list);
    await expect(cards.last()).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#discovery-title')).toBeInViewport();
    await screenshot(page, info, name + '-end', 'initial');
  });
}

test('phone cards localize Devices & Remote Desktop and keep PPT offline', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phone layout only.');
  await page.setViewportSize({ width: 320, height: 600 });
  await page.context().setOffline(true);
  const list = page.locator('.discovery-list');
  for (const language of ['en', 'ru', 'ja', 'zh']) {
    await page.evaluate(value => {
      const key = 'codex-switch.web.language.v1';
      localStorage.setItem(key, value);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }));
    }, language);
    await expect(page.locator('#discovery-title')).toHaveText(testText('client.discovery.title', {}, language));
    await expect(list.getByRole('button', { name: 'PPT', exact: true })).toHaveCount(1);
    const devices = testText('client.discovery.devicesAndRemoteDesktop', {}, language);
    const card = list.locator('.discovery-devices');
    await expect(card).toHaveAccessibleName(devices);
    await expect(card.locator('.discovery-label')).toHaveText(devices);
    expect(await card.evaluate(button => {
      const bounds = button.getBoundingClientRect();
      const text = button.querySelector('.discovery-label')!.getBoundingClientRect();
      return text.top >= bounds.top && text.bottom <= bounds.bottom && text.right <= bounds.right;
    })).toBe(true);
    await expect(list.getByRole('button')).toHaveCount(16);
    expect(await list.evaluate(el => el.scrollWidth === el.clientWidth)).toBe(true);
  }
});

test('desktop Webhook icon and unread count stay above the card label', async ({ page, isMobile }, info) => {
  test.skip(isMobile, 'Desktop card layout only.');
  const card = page.locator('.discovery-list .discovery-webhooks');
  const badge = card.locator('.lounge-nav-badge');
  await expect(card).toBeVisible();
  await expect(badge).toHaveCount(0);
  await page.route('**/api/v1/account/webhooks', route => route.fulfill({ json: { pending: 123 } }));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(badge).toHaveText('99');
  await expect(card).toHaveAttribute('aria-description', '99');
  for (const width of [861, 1280, 1600]) {
    await page.setViewportSize({ width, height: 900 });
    const label = (await card.locator('.discovery-label').boundingBox())!;
    const icon = (await card.locator('.lounge-nav-icon svg').boundingBox())!;
    const count = (await badge.boundingBox())!;
    const arrow = (await card.locator('.discovery-chevron').boundingBox())!;
    expect(Math.max(icon.y + icon.height, count.y + count.height), `viewport ${width}px`).toBeLessThan(label.y);
    expect(label.x + label.width, `viewport ${width}px`).toBeLessThan(arrow.x);
  }
  await screenshot(page, info, 'web-desktop-webhook-unread', 'initial');
});

test('large unread counts stay clear of the phone card label', async ({ page, isMobile }, info) => {
  test.skip(!isMobile, 'Phone layout only.');
  await clientUpdatesFixture(page, { mailbox: () => ({ counts: { team: 123 } }) });
  await page.setViewportSize({ width: 320, height: 600 });
  await page.evaluate(() => localStorage.setItem('codex-switch:global-font-size', '18'));
  await page.reload();
  await navigate(page, '发现');
  const card = page.locator('.discovery-list').getByRole('button', { name: '邮箱', exact: true });
  const badge = card.locator('.lounge-nav-badge');
  await expect(badge).toHaveText('99+');
  await expect(card).toHaveAttribute('aria-description', '123');
  const box = (await badge.boundingBox())!;
  expect(box.x + box.width).toBeLessThan((await card.locator('.discovery-label').boundingBox())!.x);
  expect(box.x).toBeGreaterThan((await card.boundingBox())!.x);
  await screenshot(page, info, 'web-phone-unread', 'initial');
});

test('Discover pins control desktop shortcuts and preserve phone navigation', async ({ page }, info) => {
  const gallery = page.locator('.discovery-page:visible');
  if (info.project.name === 'mobile') {
    await expect(gallery.locator('button[aria-pressed]')).toHaveCount(0);
    await expect(gallery.getByRole('button')).toHaveCount(16);
    await gallery.getByRole('button', { name: '端口映射', exact: true }).tap();
    await expect(page.getByRole('heading', { name: '端口映射' })).toBeVisible();
    await expect(page.locator('.discovery-mappings')).toContainText('网页仅预览目标地址');
    await screenshot(page, info, 'web-phone-mappings', 'initial');
    await page.getByRole('button', { name: '返回发现', exact: true }).tap();
    await expect(gallery.getByRole('button', { name: '表格', exact: true })).toBeVisible();
    await expect(gallery.getByRole('button', { name: '画板', exact: true })).toBeVisible();
    await expect(gallery.getByRole('button', { name: '端口管理', exact: true })).toBeVisible();
    await expect(gallery.getByRole('button', { name: '邮箱', exact: true })).toBeVisible();
    await gallery.getByRole('button', { name: '2FA', exact: true }).click();
    await page.getByRole('button', { name: '返回发现', exact: true }).click();
    await screenshot(page, info, 'web-phone-discover');
    return;
  }
  const sidebar = page.locator('.desktop-sidebar nav');
  const shortcut = sidebar.getByRole('button', { name: '2FA', exact: true });
  const group = gallery.getByRole('group', { name: '2FA' });
  const pin = group.locator('button[aria-pressed]');
  await expect(shortcut).toHaveCount(0);
  await pin.click();
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect(shortcut).toBeVisible();
  await screenshot(page, info, 'web-desktop-pinned');
  await page.reload();
  await navigate(page, '发现');
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await shortcut.click();
  await expect(shortcut).toHaveAttribute('aria-current', 'page');
  await page.getByRole('button', { name: '返回发现', exact: true }).click();
  await pin.press('Enter');
  await expect(pin).toHaveAttribute('aria-pressed', 'false');
  await expect(shortcut).toHaveCount(0);
  await screenshot(page, info, 'web-desktop-unpinned');

  await page.setViewportSize({ width: 980, height: 640 });
  const desktopTools = [
    '平板副屏',
    '邮箱', 'Webhook', '笔记', '表格', 'PPT 演示文稿', '思维导图', '画板', '浏览器',
    '连接手机', '端口管理', '设备', 'SSH', '2FA', '下载管理', 'Token 汇总',
  ];
  const groups = gallery.getByRole('group');
  await expect(groups).toHaveCount(desktopTools.length);
  for (const tool of await groups.all()) {
    const add = tool.getByRole('button', { name: '添加到侧栏', exact: true });
    if (await add.count()) await add.click();
  }
  await expect(gallery).toBeVisible();
  for (const name of desktopTools) {
    const tool = gallery.getByRole('group', { name, exact: true });
    await expect(tool.getByRole('button', { pressed: true })).toBeVisible();
    await expect(sidebar.getByRole('button', { name, exact: true })).toBeVisible();
  }
  await expect.poll(() => sidebar.evaluate(nav => nav.scrollHeight > nav.clientHeight)).toBe(true);
  await sidebar.hover();
  await page.mouse.wheel(0, 700);
  await expect(sidebar.getByRole('button', { name: '下载管理' })).toBeInViewport();
  await expect(page.locator('.sidebar-profile')).toBeInViewport();
});
